'use strict';

// System audio loopback capture and low-lag beat detection for Ducky.
// Uses Electron's display media loopback (no audio recorded or saved),
// tracks bass energy + spectral flux into a tempo/phase-locking beat clock,
// and keeps dancing across short quiet gaps (5s grace period).

window.DuckyMusic = (function () {
  const GRACE_SECONDS = 5.0;          // grace during soft/quiet song passages
  const SILENCE_STOP_SECONDS = 0.65;  // fast stop when audio is completely muted/paused
  const MAX_RETRIES = 3;
  const RETRY_DELAYS_MS = [2000, 5000, 10000];
  const HISTORY_LEN = 43; // ~0.7-1.4s rolling window depending on fps
  const IOI_LEN = 8;

  function createMusicEngine(onStatusChange) {
    let enabled = true;
    let demoMode = false;
    let paused = false;

    let status = 'quiet'; // 'listening' | 'quiet' | 'off' | 'no-permission'
    let stream = null;
    let audioCtx = null;
    let sourceNode = null;
    let analyser = null;

    let retryCount = 0;
    let retryTimer = null;
    let captureInProgress = false;

    // Pre-allocated FFT buffers (zero allocation in update loop!)
    let freqData = null;
    let prevFreq = null;
    let binCount = 0;

    // Rolling histories (fixed-size typed arrays)
    const bassHist = new Float32Array(HISTORY_LEN);
    const fluxHist = new Float32Array(HISTORY_LEN);
    let histIdx = 0;
    let histFilled = 0;

    // Beat clock state
    const ioiHist = new Float32Array(IOI_LEN);
    let ioiIdx = 0;
    let ioiCount = 0;

    let beatPeriod = 0.484; // ~124 BPM default lock
    let beatPhase = 0;      // 0..1 within current beat
    let lastOnsetTime = -10;
    let lastSoundTime = -10;
    let lastNonZeroTime = -10;
    let totalTime = 0;
    let isMusicPlaying = false;
    let demoBeatCount = 0;
    let realBeatCount = 0;

    // Reusable result object (zero allocation per frame!)
    const frameOut = {
      active: false,
      beat: false,
      bassHit: false,
      bassStrength: 0,
      beatPhase: 0,
      beatIndex: 0,
      energy: 0
    };

    function setStatus(next) {
      if (next !== status) {
        status = next;
        if (typeof onStatusChange === 'function') {
          onStatusChange(status);
        }
      }
    }

    function teardownAudio() {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (sourceNode) {
        try { sourceNode.disconnect(); } catch {}
        sourceNode = null;
      }
      if (analyser) {
        try { analyser.disconnect(); } catch {}
        analyser = null;
      }
      if (audioCtx) {
        try { audioCtx.close(); } catch {}
        audioCtx = null;
      }
      if (stream) {
        try {
          stream.getTracks().forEach(t => t.stop());
        } catch {}
        stream = null;
      }
      freqData = null;
      prevFreq = null;
      binCount = 0;
    }

    async function startCapture() {
      if (!enabled || paused || demoMode || captureInProgress || audioCtx) return;
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        setStatus('no-permission');
        return;
      }

      captureInProgress = true;
      try {
        const media = await navigator.mediaDevices.getDisplayMedia({
          audio: true,
          video: true
        });

        // Immediately stop the video track; only loopback audio is used.
        const videoTracks = media.getVideoTracks();
        for (let i = 0; i < videoTracks.length; i++) {
          videoTracks[i].stop();
          media.removeTrack(videoTracks[i]);
        }

        const audioTracks = media.getAudioTracks();
        if (!audioTracks || audioTracks.length === 0) {
          throw new Error('No loopback audio track returned');
        }

        // If disabled/paused while awaiting capture, clean up immediately
        if (!enabled || paused || demoMode) {
          audioTracks.forEach(t => t.stop());
          captureInProgress = false;
          return;
        }

        stream = media;
        audioCtx = new AudioContext({ latencyHint: 'interactive' });
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }

        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512; // small FFT for low lag
        analyser.smoothingTimeConstant = 0;

        sourceNode = audioCtx.createMediaStreamSource(stream);
        sourceNode.connect(analyser);

        binCount = analyser.frequencyBinCount;
        freqData = new Uint8Array(binCount);
        prevFreq = new Uint8Array(binCount);
        histIdx = 0;
        histFilled = 0;
        retryCount = 0;

        audioTracks[0].addEventListener('ended', () => {
          teardownAudio();
          if (enabled && !paused && !demoMode) {
            scheduleRetry();
          }
        });

        setStatus('quiet');
      } catch (_err) {
        teardownAudio();
        scheduleRetry();
      } finally {
        captureInProgress = false;
      }
    }

    function scheduleRetry() {
      if (!enabled || paused || demoMode) return;
      if (retryCount >= MAX_RETRIES) {
        setStatus('no-permission');
        return;
      }
      const waitMs = RETRY_DELAYS_MS[Math.min(retryCount, RETRY_DELAYS_MS.length - 1)];
      retryCount++;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        startCapture();
      }, waitMs);
    }

    function configure(opts) {
      const nextEnabled = opts.danceToMusic !== undefined ? !!opts.danceToMusic : enabled;
      const nextDemo = opts.demoDance !== undefined ? !!opts.demoDance : demoMode;
      const nextPaused = opts.paused !== undefined ? !!opts.paused : paused;

      const needsCaptureStart = nextEnabled && !nextDemo && !nextPaused && !audioCtx && !captureInProgress && retryCount === 0;
      const changed = nextEnabled !== enabled || nextDemo !== demoMode || nextPaused !== paused;
      enabled = nextEnabled;
      demoMode = nextDemo;
      paused = nextPaused;

      if (!changed && !needsCaptureStart) return;

      if (paused) {
        teardownAudio();
        isMusicPlaying = false;
        return;
      }

      if (demoMode) {
        teardownAudio();
        beatPeriod = 0.484; // steady ~124 BPM
        beatPhase = 0;
        demoBeatCount = 0;
        isMusicPlaying = true;
        setStatus('listening');
        return;
      }

      if (!enabled) {
        teardownAudio();
        lastSoundTime = -10;
        lastNonZeroTime = -10;
        isMusicPlaying = false;
        setStatus('off');
        return;
      }

      // Music listening enabled (or switched off Demo dance back to live music)
      lastSoundTime = -10;
      lastNonZeroTime = -10;
      isMusicPlaying = false;
      retryCount = 0;
      setStatus('quiet');
      startCapture();
    }

    function recordIOI(dtOnset) {
      // Fold half/double-time intervals into comfortable dance tempo (78..168 BPM)
      let p = dtOnset;
      while (p < 0.355) p *= 2;
      while (p > 0.77) p *= 0.5;
      if (p < 0.34 || p > 0.80) return;

      ioiHist[ioiIdx] = p;
      ioiIdx = (ioiIdx + 1) % IOI_LEN;
      if (ioiCount < IOI_LEN) ioiCount++;

      // Median-trimmed average for stable tempo lock
      let sum = 0;
      let count = 0;
      for (let i = 0; i < ioiCount; i++) {
        const v = ioiHist[i];
        if (Math.abs(v - p) < 0.14 || ioiCount < 4) {
          sum += v;
          count++;
        }
      }
      if (count > 0) {
        const target = sum / count;
        beatPeriod = beatPeriod * 0.82 + target * 0.18;
      }
    }

    function update(dt) {
      totalTime += dt;
      frameOut.beat = false;
      frameOut.bassHit = false;
      frameOut.bassStrength = 0;
      frameOut.energy = 0;

      if (paused) {
        frameOut.active = false;
        return frameOut;
      }

      // Built-in Demo dance clock (no music needed!)
      if (demoMode) {
        beatPhase += dt / beatPeriod;
        if (beatPhase >= 1) {
          beatPhase -= Math.floor(beatPhase);
          demoBeatCount++;
          frameOut.beat = true;
          if (demoBeatCount % 4 === 1) {
            frameOut.bassHit = true;
            frameOut.bassStrength = 0.92;
          }
        }
        frameOut.active = true;
        frameOut.beatPhase = beatPhase;
        frameOut.beatIndex = demoBeatCount;
        frameOut.energy = 0.72;
        return frameOut;
      }

      if (!enabled || !analyser || !freqData) {
        frameOut.active = false;
        return frameOut;
      }

      analyser.getByteFrequencyData(freqData);

      // Compute overall energy, bass band energy (kicks), and positive spectral flux
      let totalSum = 0;
      let bassSum = 0;
      let fluxSum = 0;

      // At 48kHz / 512 FFT -> ~93.75 Hz per bin. Bass kicks live in bins 0..4 (~0..375Hz)
      const bassEnd = Math.min(5, binCount);
      const fluxEnd = Math.min(64, binCount);

      for (let i = 0; i < binCount; i++) {
        const v = freqData[i];
        totalSum += v;
        if (i < bassEnd) bassSum += v;
        if (i < fluxEnd) {
          const diff = v - prevFreq[i];
          if (diff > 0) fluxSum += diff;
        }
        prevFreq[i] = v;
      }

      const avgEnergy = totalSum / (binCount * 255);
      const bassEnergy = bassSum / (bassEnd * 255);
      const fluxEnergy = fluxSum / (fluxEnd * 255);

      // Rolling average for adaptive onset detection
      let meanBass = 0;
      let meanFlux = 0;
      const denom = Math.max(1, histFilled);
      for (let i = 0; i < histFilled; i++) {
        meanBass += bassHist[i];
        meanFlux += fluxHist[i];
      }
      meanBass /= denom;
      meanFlux /= denom;

      bassHist[histIdx] = bassEnergy;
      fluxHist[histIdx] = fluxEnergy;
      histIdx = (histIdx + 1) % HISTORY_LEN;
      if (histFilled < HISTORY_LEN) histFilled++;

      // Music presence detection:
      // - Keep dancing through soft quiet gaps inside a song (5s grace while faint audio exists)
      // - Stop quickly (~0.65s) when playback is truly paused/stopped (complete digital silence)
      if (avgEnergy > 0.0025 || bassEnergy > 0.005) {
        lastNonZeroTime = totalTime;
      }
      if (avgEnergy > 0.018 || bassEnergy > 0.065) {
        lastSoundTime = totalTime;
      }
      const inQuietGrace = (totalTime - lastSoundTime) <= GRACE_SECONDS;
      const isCompleteSilence = (totalTime - lastNonZeroTime) > SILENCE_STOP_SECONDS;
      const playingNow = inQuietGrace && !isCompleteSilence;
      if (playingNow !== isMusicPlaying) {
        isMusicPlaying = playingNow;
        setStatus(isMusicPlaying ? 'listening' : 'quiet');
      }

      frameOut.active = isMusicPlaying;
      frameOut.energy = avgEnergy;

      if (!isMusicPlaying) {
        frameOut.beatPhase = beatPhase;
        frameOut.beatIndex = realBeatCount;
        return frameOut;
      }

      // Detect onset from bass spike OR spectral flux spike
      const bassRatio = meanBass > 0.005 ? bassEnergy / meanBass : 0;
      const fluxRatio = meanFlux > 0.003 ? fluxEnergy / meanFlux : 0;
      const minGap = beatPeriod * 0.45;
      const strongKick = bassEnergy > 0.24 && bassRatio > 1.38;
      const fluxOnset = fluxEnergy > 0.045 && fluxRatio > 1.55;

      let onsetDetected = false;
      if ((strongKick || fluxOnset) && (totalTime - lastOnsetTime) >= minGap) {
        const dtOnset = totalTime - lastOnsetTime;
        lastOnsetTime = totalTime;
        onsetDetected = true;
        if (dtOnset < 2.0) {
          recordIOI(dtOnset);
        }

        // Gentle phase-lock pull toward beat boundary (0 or 1)
        if (beatPhase > 0.5) {
          beatPhase += (1.0 - beatPhase) * 0.35;
        } else {
          beatPhase -= beatPhase * 0.35;
        }
      }

      // Advance beat clock steadily even through quiet kicks or busy passages
      beatPhase += dt / beatPeriod;
      if (beatPhase >= 1.0) {
        beatPhase -= Math.floor(beatPhase);
        realBeatCount++;
        frameOut.beat = true;
      }

      if (strongKick && (onsetDetected || frameOut.beat)) {
        frameOut.bassHit = true;
        frameOut.bassStrength = Math.min(1, (bassEnergy - 0.18) * 2.2);
      }

      frameOut.beatPhase = beatPhase;
      frameOut.beatIndex = realBeatCount;
      return frameOut;
    }

    function destroy() {
      teardownAudio();
    }

    return {
      configure,
      update,
      destroy,
      startCapture
    };
  }

  return {
    createMusicEngine
  };
})();

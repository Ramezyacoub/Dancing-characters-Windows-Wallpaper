'use strict';

// Original 150 BPM 8-bit chiptune soundtrack and arcade sound effects for Ducky - Feeding Frenzy.
// Built purely with Web Audio API: square wave lead, triangle bass, noise drums.

window.DuckyChip = (function () {
  const BPM = 150;
  const STEP_SEC = 60 / BPM / 2; // eighth-note step = 0.20s at 150 BPM

  // MIDI note number to frequency (Hz)
  function midiFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  // Original upbeat 64-step (4-bar) aquatic arcade melody in C major / A minor
  // 0 = rest
  const LEAD_SEQ = [
    // Bar 1 (C major - playful duck bounce)
    72, 0, 76, 79, 84, 0, 79, 76,
    74, 76, 79, 0, 76, 0, 72, 0,
    // Bar 2 (F major -> G major)
    77, 0, 81, 84, 81, 0, 77, 74,
    79, 0, 83, 86, 83, 0, 79, 0,
    // Bar 3 (A minor -> D minor sparkle)
    81, 0, 84, 88, 84, 0, 81, 79,
    77, 79, 81, 0, 77, 0, 74, 0,
    // Bar 4 (G7 -> C resolve turnaround)
    79, 81, 83, 86, 88, 0, 86, 83,
    84, 0, 79, 0, 72, 0, 0, 0
  ];

  // Bouncy 64-step triangle bassline
  const BASS_SEQ = [
    48, 0, 55, 0, 48, 0, 55, 52,
    48, 0, 55, 0, 52, 0, 48, 0,
    53, 0, 60, 0, 53, 0, 57, 0,
    55, 0, 62, 0, 55, 0, 59, 0,
    57, 0, 64, 0, 57, 0, 60, 0,
    50, 0, 57, 0, 50, 0, 53, 0,
    55, 0, 59, 0, 62, 0, 55, 53,
    48, 0, 55, 0, 48, 0, 55, 0
  ];

  // Drum pattern: K = kick, S = snare, H = hi-hat, . = rest
  const DRUM_SEQ = [
    'K', 'H', 'S', 'H', 'K', 'K', 'S', 'H',
    'K', 'H', 'S', 'H', 'K', 'H', 'S', 'S'
  ];

  function createChipEngine() {
    let ctx = null;
    let masterGain = null;
    let musicGain = null;
    let sfxGain = null;
    let noiseBuffer = null;

    let muted = false;
    let playing = false;
    let timer = null;
    let stepIdx = 0;
    let nextNoteTime = 0;

    function ensureContext() {
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: 'interactive' });
        masterGain = ctx.createGain();
        masterGain.gain.value = muted ? 0 : 0.36;
        masterGain.connect(ctx.destination);

        musicGain = ctx.createGain();
        musicGain.gain.value = 0.55;
        musicGain.connect(masterGain);

        sfxGain = ctx.createGain();
        sfxGain.gain.value = 0.9;
        sfxGain.connect(masterGain);

        // Pre-build 0.25s white noise buffer for crisp 8-bit drums
        const len = Math.floor(ctx.sampleRate * 0.25);
        noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          ch[i] = Math.random() * 2 - 1;
        }
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    }

    function playSquareLead(freq, time, dur) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.16, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      osc.connect(gain);
      gain.connect(musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.01);
    }

    function playTriangleBass(freq, time, dur) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(0.32, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
      osc.connect(gain);
      gain.connect(musicGain);
      osc.start(time);
      osc.stop(time + dur + 0.01);
    }

    function playDrum(kind, time) {
      if (kind === 'K') {
        // Punchy 8-bit kick
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(145, time);
        osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);
        gain.gain.setValueAtTime(0.34, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
        osc.connect(gain);
        gain.connect(musicGain);
        osc.start(time);
        osc.stop(time + 0.12);
      } else if (kind === 'S') {
        // Noise snare
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1800;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.18, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.095);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(musicGain);
        src.start(time);
        src.stop(time + 0.10);
      } else if (kind === 'H') {
        // Crisp noise hi-hat
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 6500;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.08, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.035);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(musicGain);
        src.start(time);
        src.stop(time + 0.04);
      }
    }

    function scheduler() {
      if (!playing || !ctx) return;
      const lookahead = 0.12;
      while (nextNoteTime < ctx.currentTime + lookahead) {
        const leadNote = LEAD_SEQ[stepIdx % LEAD_SEQ.length];
        const bassNote = BASS_SEQ[stepIdx % BASS_SEQ.length];
        const drum = DRUM_SEQ[stepIdx % DRUM_SEQ.length];

        if (leadNote > 0) {
          playSquareLead(midiFreq(leadNote), nextNoteTime, STEP_SEC * 0.88);
        }
        if (bassNote > 0) {
          playTriangleBass(midiFreq(bassNote), nextNoteTime, STEP_SEC * 0.95);
        }
        if (drum !== '.') {
          playDrum(drum, nextNoteTime);
        }

        stepIdx = (stepIdx + 1) % LEAD_SEQ.length;
        nextNoteTime += STEP_SEC;
      }
    }

    function startMusic() {
      ensureContext();
      if (playing) return;
      playing = true;
      stepIdx = 0;
      nextNoteTime = ctx.currentTime + 0.05;
      timer = setInterval(scheduler, 35);
    }

    function stopMusic() {
      playing = false;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }

    function toggleMute() {
      muted = !muted;
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.36, ctx.currentTime, 0.015);
      }
      return muted;
    }

    // SFX: happy slurp/eat blip
    function playEat() {
      ensureContext();
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(980, t + 0.085);
      gain.gain.setValueAtTime(0.20, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.10);
      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.11);
    }

    // SFX: level up / grow fanfare arpeggio
    function playGrow() {
      ensureContext();
      const t = ctx.currentTime;
      const notes = [60, 64, 67, 72, 76, 79];
      for (let i = 0; i < notes.length; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        const nt = t + i * 0.055;
        osc.frequency.setValueAtTime(midiFreq(notes[i]), nt);
        gain.gain.setValueAtTime(0.20, nt);
        gain.gain.exponentialRampToValueAtTime(0.001, nt + 0.12);
        osc.connect(gain);
        gain.connect(sfxGain);
        osc.start(nt);
        osc.stop(nt + 0.13);
      }
    }

    // SFX: hurt buzz
    function playHurt() {
      ensureContext();
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.linearRampToValueAtTime(75, t + 0.24);
      gain.gain.setValueAtTime(0.26, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(sfxGain);
      osc.start(t);
      osc.stop(t + 0.27);
    }

    // SFX: classic 8-bit game over descent
    function playGameOver() {
      ensureContext();
      const t = ctx.currentTime;
      const notes = [67, 65, 64, 60, 55];
      for (let i = 0; i < notes.length; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        const nt = t + i * 0.14;
        const dur = i === notes.length - 1 ? 0.36 : 0.13;
        osc.frequency.setValueAtTime(midiFreq(notes[i]), nt);
        gain.gain.setValueAtTime(0.22, nt);
        gain.gain.exponentialRampToValueAtTime(0.001, nt + dur);
        osc.connect(gain);
        gain.connect(sfxGain);
        osc.start(nt);
        osc.stop(nt + dur + 0.02);
      }
    }

    function destroy() {
      stopMusic();
      if (ctx) {
        try { ctx.close(); } catch {}
        ctx = null;
      }
    }

    return {
      startMusic,
      stopMusic,
      toggleMute,
      isMuted: () => muted,
      playEat,
      playGrow,
      playHurt,
      playGameOver,
      destroy
    };
  }

  return {
    createChipEngine
  };
})();

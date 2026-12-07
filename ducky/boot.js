'use strict';

const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const KEY_FILES = [
  'package.json',
  'main.js',
  'preload.js',
  'index.html',
  'scene.js',
  'duck.js',
  'mouse.js',
  'mouse-scene.js',
  'mouse-world.js',
  'music.js',
  'pond.js',
  'game.html',
  'game.js',
  'chip.js'
];

function parseVersion(ver) {
  if (typeof ver !== 'string') return [0, 0, 0];
  const parts = ver.trim().replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function compareVersions(a, b) {
  const va = parseVersion(a);
  const vb = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    if (va[i] > vb[i]) return 1;
    if (va[i] < vb[i]) return -1;
  }
  return 0;
}

function readPackageJson(dir) {
  try {
    const raw = fs.readFileSync(path.join(dir, 'package.json'), 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function hasAllKeyFiles(dir) {
  for (const file of KEY_FILES) {
    if (!fs.existsSync(path.join(dir, file))) {
      return false;
    }
  }
  return true;
}

function boot() {
  const builtInRoot = __dirname;
  const builtInPkg = readPackageJson(builtInRoot) || { name: 'ducky', version: '1.0.0' };
  const userDataDir = app.getPath('userData');
  const updateRoot = path.join(userDataDir, 'code');
  const badFlagPath = path.join(userDataDir, 'bad-update.json');

  let badVersion = null;
  try {
    if (fs.existsSync(badFlagPath)) {
      badVersion = JSON.parse(fs.readFileSync(badFlagPath, 'utf8')).version || null;
    }
  } catch {
    badVersion = null;
  }

  let useUpdate = false;
  let updatePkg = null;

  if (fs.existsSync(updateRoot) && hasAllKeyFiles(updateRoot)) {
    updatePkg = readPackageJson(updateRoot);
    if (
      updatePkg &&
      updatePkg.name === builtInPkg.name &&
      updatePkg.version !== badVersion &&
      compareVersions(updatePkg.version, builtInPkg.version) > 0
    ) {
      useUpdate = true;
    }
  }

  if (useUpdate) {
    try {
      const mod = require(path.join(updateRoot, 'main.js'));
      if (typeof mod.start === 'function') {
        mod.start({
          appRoot: updateRoot,
          builtInRoot,
          version: updatePkg.version,
          appName: builtInPkg.name,
          isUpdated: true
        });
        return;
      }
      throw new Error('Updated main.js missing start() export');
    } catch (err) {
      // Mark this update version as broken and fall back cleanly to built-in code.
      try {
        fs.writeFileSync(badFlagPath, JSON.stringify({
          version: updatePkg ? updatePkg.version : 'unknown',
          error: String(err && err.stack ? err.stack : err),
          timestamp: new Date().toISOString()
        }, null, 2));
      } catch {
        // ignore write failure
      }
    }
  }

  const builtInMod = require(path.join(builtInRoot, 'main.js'));
  builtInMod.start({
    appRoot: builtInRoot,
    builtInRoot,
    version: builtInPkg.version,
    appName: builtInPkg.name,
    isUpdated: false
  });
}

boot();

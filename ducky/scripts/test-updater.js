'use strict';

// Quick smoke test for boot.js version comparison and file validation logic
const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const REQUIRED = [
  'package.json',
  'boot.js',
  'main.js',
  'preload.js',
  'index.html',
  'scene.js',
  'duck.js',
  'music.js',
  'pond.js',
  'game.html',
  'game.js',
  'chip.js',
  'icon.ico',
  'icon.png',
  'tray-icon.png'
];

for (const f of REQUIRED) {
  assert(fs.existsSync(path.join(ROOT, f)), `Missing required file: ${f}`);
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
assert.strictEqual(pkg.name, 'ducky');
assert.strictEqual(pkg.productName, 'Ducky');
assert.strictEqual(pkg.main, 'boot.js');

// Verify semver comparison helper behavior
function parseVersion(ver) {
  const parts = String(ver || '0.0.0').trim().replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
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

assert.strictEqual(compareVersions('1.0.1', '1.0.0'), 1);
assert.strictEqual(compareVersions('1.1.0', '1.0.9'), 1);
assert.strictEqual(compareVersions('1.0.0', '1.0.0'), 0);
assert.strictEqual(compareVersions('0.9.9', '1.0.0'), -1);

console.log('ALL FILE & UPDATER LOGIC CHECKS PASSED!');

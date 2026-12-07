'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Allow-listed IPC channels only (contextIsolation: true, nodeIntegration: false)
const SEND_CHANNELS = new Set([
  'pond:heartbeat',
  'music:status',
  'app:log',
  'game:quit',
  'game:save-best'
]);

const INVOKE_CHANNELS = new Set([
  'pond:get-state',
  'game:get-best',
  'game:get-settings'
]);

const ON_CHANNELS = new Set([
  'pond:cursor',
  'pond:settings',
  'pond:feed',
  'pond:demo-dance',
  'pond:power',
  'pond:game-active',
  'pond:force-move'
]);

function safeOn(channel, callback) {
  if (!ON_CHANNELS.has(channel) || typeof callback !== 'function') {
    return () => {};
  }
  const wrapped = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

function safeSend(channel, payload) {
  if (!SEND_CHANNELS.has(channel)) return;
  ipcRenderer.send(channel, payload);
}

function safeInvoke(channel, payload) {
  if (!INVOKE_CHANNELS.has(channel)) {
    return Promise.reject(new Error('Disallowed IPC channel'));
  }
  return ipcRenderer.invoke(channel, payload);
}

contextBridge.exposeInMainWorld('duckyAPI', {
  // Pond
  getInitialState: () => safeInvoke('pond:get-state'),
  sendHeartbeat: (stats) => safeSend('pond:heartbeat', stats),
  reportMusicStatus: (status) => safeSend('music:status', status),
  log: (msg) => safeSend('app:log', String(msg)),
  onCursor: (cb) => safeOn('pond:cursor', cb),
  onSettings: (cb) => safeOn('pond:settings', cb),
  onFeed: (cb) => safeOn('pond:feed', cb),
  onDemoDance: (cb) => safeOn('pond:demo-dance', cb),
  onPowerState: (cb) => safeOn('pond:power', cb),
  onGameActive: (cb) => safeOn('pond:game-active', cb),
  onForceMove: (cb) => safeOn('pond:force-move', cb),

  // Feeding Frenzy game
  quitGame: () => safeSend('game:quit'),
  getBestScore: () => safeInvoke('game:get-best'),
  saveBestScore: (score) => safeSend('game:save-best', score),
  getGameSettings: () => safeInvoke('game:get-settings')
});

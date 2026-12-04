const { contextBridge, ipcRenderer } = require('electron');
const invoke = channel => async (...args) => {
  const result = await ipcRenderer.invoke(channel, ...args);
  if (!result.ok) throw new Error(result.error);
  return result.data;
};
contextBridge.exposeInMainWorld('keySaverDesktop', {
  readVault: invoke('vault:read'),
  writeVault: invoke('vault:write'),
  decryptLegacy: invoke('vault:decrypt-legacy'),
  copySecret: invoke('clipboard:copy'),
  exportBackup: invoke('backup:export'),
  openBackup: invoke('backup:open'),
});

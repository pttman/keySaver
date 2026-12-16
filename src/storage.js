// Keep browser storage independent. The native app only accepts local commands.
const tauri = globalThis.window?.__TAURI__;
async function invoke(command, args) {
  try { return await tauri.core.invoke(command, args); }
  catch (message) { throw new Error(String(message)); }
}

export const desktop = tauri ? {
  readVault: () => invoke('read_vault'),
  writeVault: data => invoke('write_vault', data),
  decryptLegacy: data => invoke('decrypt_legacy', data),
  copySecret: secret => invoke('copy_secret', { secret }),
  openBackup: () => invoke('open_backup'),
  exportBackup: text => invoke('export_backup', { text, date: new Date().toLocaleDateString('sv-SE') }),
  window: tauri.window.getCurrentWindow(),
} : null;

let cached = null;
let readError = null;

export async function initializeStorage() {
  if (!desktop) return;
  try { cached = await desktop.readVault(); }
  catch (error) { readError = error; }
}

export const vaultStorage = {
  getItem(key) {
    if (!desktop) return localStorage.getItem(key);
    if (readError) throw readError;
    return cached;
  },
  async setItem(key, next) {
    if (!desktop) { localStorage.setItem(key, next); return; }
    await desktop.writeVault({ original: cached, next });
    cached = next;
    readError = null;
  },
};

// The browser and desktop share the same encrypted envelope. Desktop writes
// happen in the main process, with a compare-and-swap check and atomic backup.
export const desktop = typeof window !== 'undefined' ? window.keySaverDesktop : null;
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

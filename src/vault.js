import { validateGroups } from './model.js';
import { desktop } from './storage.js';
import { migrateDesktopEntries } from './legacy.js';

export const STORAGE_KEY = 'keysaver.vault.v1';
const ITERATIONS = 600000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encode(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(binary);
}
function decode(value) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}
export function validateEnvelope(value) {
  if (desktop && value?.app === 'keySaver' && value.version === 1 && value.kdf === 'scrypt') {
    if (!['salt', 'iv', 'tag', 'data'].every(k => typeof value[k] === 'string') || value.data.length > 14000000) throw new Error('备份文件不完整或已损坏');
    return value;
  }
  if (!value || value.format !== 'keysaver' || value.version !== 1 || value.kdf !== 'PBKDF2-SHA256' ||
    !Number.isInteger(value.iterations) || value.iterations < 100000 || value.iterations > 1000000 ||
    !['salt', 'iv', 'ciphertext'].every(k => typeof value[k] === 'string') || value.ciphertext.length > 14000000) {
    throw new Error('这不是有效的 keySaver 加密备份文件');
  }
  try {
    if (decode(value.salt).length !== 16 || decode(value.iv).length !== 12 || decode(value.ciphertext).length < 16) throw new Error();
  } catch { throw new Error('备份文件不完整或已损坏'); }
  return value;
}
export function validatePayload(value) {
  if (!value || !Array.isArray(value.entries) || value.entries.length > 10000) throw new Error('保险库内容格式有误');
  const ids = new Set();
  for (const entry of value.entries) {
    if (!entry || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id) ||
      !['name', 'secret', 'provider', 'category', 'environment', 'notes', 'url', 'createdAt'].every(k => typeof entry[k] === 'string') ||
      !entry.name.trim() || !entry.secret.trim() || !Array.isArray(entry.tags) || !entry.tags.every(t => typeof t === 'string') ||
      typeof entry.favorite !== 'boolean' || !['active', 'archived', 'deleted'].includes(entry.status) ||
      !Number.isFinite(Date.parse(entry.createdAt)) ||
      (entry.expiresAt && (typeof entry.expiresAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(entry.expiresAt) || !Number.isFinite(Date.parse(entry.expiresAt)))) ||
      (entry.lastUsedAt && (typeof entry.lastUsedAt !== 'string' || !Number.isFinite(Date.parse(entry.lastUsedAt))))) throw new Error('保险库中的密钥记录格式有误');
    ids.add(entry.id);
  }
  return validateGroups(value);
}
async function derive(password, salt, iterations) {
  if (!globalThis.crypto?.subtle) throw new Error('请通过 localhost 或 HTTPS 打开 keySaver，以启用浏览器加密功能');
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function sealVault(payload, key, base) {
  validatePayload(payload);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(JSON.stringify(payload))));
  return { format: 'keysaver', version: 1, kdf: 'PBKDF2-SHA256', iterations: base.iterations, salt: base.salt, iv: encode(iv), ciphertext: encode(ciphertext) };
}
export async function createVault(password, payload = { groups: [], entries: [], createdAt: new Date().toISOString() }, legacyMigration = false) {
  if (password.length < (legacyMigration ? 6 : 8)) throw new Error('主密码至少需要 8 个字符');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(password, salt, ITERATIONS);
  const envelope = await sealVault(payload, key, { salt: encode(salt), iterations: ITERATIONS });
  return { key, payload, envelope };
}
export async function unlockVault(password, envelope) {
  validateEnvelope(envelope);
  if (desktop && envelope.app === 'keySaver') {
    const records = await desktop.decryptLegacy({ envelope, password });
    return createVault(password, validatePayload(migrateDesktopEntries(records)), true);
  }
  const key = await derive(password, decode(envelope.salt), envelope.iterations);
  let plaintext;
  try {
    plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(envelope.iv) }, key, decode(envelope.ciphertext));
  } catch { throw new Error('主密码不正确，或加密文件已损坏'); }
  const payload = validatePayload(JSON.parse(decoder.decode(plaintext)));
  return { key, payload, envelope };
}

export function expiryState(entry, now = new Date()) {
  if (!entry.expiresAt) return 'normal';
  const days = (new Date(entry.expiresAt + 'T23:59:59').getTime() - now.getTime()) / 86400000;
  return days < 0 ? 'expired' : days <= 7 ? 'soon' : 'normal';
}

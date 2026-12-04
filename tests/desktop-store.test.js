import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import store from '../desktop/encrypted-store.cjs';
import { createVault } from '../src/vault.js';

function legacyBlob(password, records) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(password, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(records)), cipher.final()]);
  return { app: 'keySaver', version: 1, kdf: 'scrypt', salt: salt.toString('base64'), iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
}
export { legacyBlob };
test('atomic desktop storage rejects stale writes and preserves original legacy and rolling backups', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keysaver-store-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'vault.json');
  const legacy = legacyBlob('old123', [{ id: 'old', name: '旧配置', key: 'sk-previous-secret' }]);
  fs.writeFileSync(file, JSON.stringify(legacy, null, 2));
  const original = store.readEncrypted(file);
  const { envelope } = await createVault('new-password');
  const next = JSON.stringify(envelope);
  assert.throws(() => store.writeEncrypted(file, { original: null, next }), /已更改/);
  store.writeEncrypted(file, { original, next });
  assert.deepEqual(JSON.parse(fs.readFileSync(`${file}.legacy.bak`)), legacy);
  assert.deepEqual(JSON.parse(fs.readFileSync(`${file}.bak`)), legacy);
  assert.equal(store.readEncrypted(file), next);
  store.writeEncrypted(file, { original: next, next });
  assert.deepEqual(JSON.parse(fs.readFileSync(`${file}.legacy.bak`)), legacy);
  assert.equal(fs.readFileSync(`${file}.bak`, 'utf8'), next);
  assert(!fs.readFileSync(file, 'utf8').includes('sk-previous-secret'));
});
test('old scrypt files decrypt without changing the original and retain single-key records', () => {
  const envelope = legacyBlob('old123', [{ id: 'old', name: '旧配置', key: 'sk-private-old' }]);
  assert.throws(() => store.decryptLegacy({ envelope, password: 'wrong' }), /主密码错误/);
  assert.deepEqual(store.decryptLegacy({ envelope, password: 'old123' }), [{ id: 'old', name: '旧配置', keys: [{ label: '', value: 'sk-private-old' }] }]);
  assert.equal(typeof envelope.data, 'string');
});

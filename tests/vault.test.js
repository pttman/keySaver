import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVault, unlockVault, sealVault, validateEnvelope, expiryState } from '../src/vault.js';

const entry = { id: 'test-id', name: '私人 API 密钥', secret: 'sk-test-do-not-store-plaintext', provider: 'openai', category: 'AI 模型', environment: '开发环境', notes: '中文备注', tags: ['项目'], favorite: true, status: 'active', url: '', createdAt: '2026-12-04T01:00:00.000Z', expiresAt: '', lastUsedAt: null };

test('encrypts and restores Unicode records without plaintext in persisted envelope', async () => {
  const vault = await createVault('test-主密码-123', { entries: [entry] });
  assert.equal(JSON.stringify(vault.envelope).includes(entry.secret), false);
  assert.equal(JSON.stringify(vault.envelope).includes(entry.name), false);
  assert.equal(vault.key.extractable, false);
  const unlocked = await unlockVault('test-主密码-123', vault.envelope);
  assert.deepEqual(unlocked.payload.entries, [entry]);
  const updated = await sealVault(unlocked.payload, unlocked.key, unlocked.envelope);
  assert.notEqual(updated.iv, unlocked.envelope.iv);
  assert.notEqual(updated.ciphertext, unlocked.envelope.ciphertext);
});
test('rejects wrong passwords and modified ciphertext', async () => {
  const { envelope } = await createVault('password-123');
  await assert.rejects(unlockVault('wrong-password', envelope), /主密码不正确/);
  const tampered = { ...envelope, ciphertext: (envelope.ciphertext[0] === 'A' ? 'B' : 'A') + envelope.ciphertext.slice(1) };
  await assert.rejects(unlockVault('password-123', tampered), /主密码不正确/);
});
test('uses a fresh salt per vault and rejects malformed backups or weak setup passwords', async () => {
  const a = await createVault('password-123');
  const b = await createVault('password-123');
  assert.notEqual(a.envelope.salt, b.envelope.salt);
  assert.throws(() => validateEnvelope({ ...a.envelope, iterations: 999999999 }), /不是有效/);
  assert.throws(() => validateEnvelope({ ...a.envelope, iv: 'broken' }), /损坏/);
  await assert.rejects(createVault('123'), /至少/);
});
test('large vaults round trip without base64 call-stack overflow', async () => {
  const entries = Array.from({ length: 100 }, (_, i) => ({ ...entry, id: String(i), notes: '长备注'.repeat(500) }));
  const { envelope } = await createVault('password-123', { entries });
  const restored = await unlockVault('password-123', envelope);
  assert.deepEqual(restored.payload.entries, entries);
});
test('classifies expiration at the end of the specified local day', () => {
  const now = new Date('2026-12-04T12:00:00');
  assert.equal(expiryState({ expiresAt: '' }, now), 'normal');
  assert.equal(expiryState({ expiresAt: '2026-12-03' }, now), 'expired');
  assert.equal(expiryState({ expiresAt: '2026-12-04' }, now), 'soon');
  assert.equal(expiryState({ expiresAt: '2026-12-09' }, now), 'soon');
  assert.equal(expiryState({ expiresAt: '2026-12-20' }, now), 'normal');
});

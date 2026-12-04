import { test } from 'node:test';
import assert from 'node:assert/strict';
import { migrateDesktopEntries, mergePayloads } from '../src/legacy.js';
import { validatePayload } from '../src/vault.js';

test('desktop records migrate to panels and retain every key name, secret and metadata', () => {
  const old = [{ id: 'old-openai', name: 'OpenAI 工作配置', platform: 'https://api.example.com', note: '重要备注', tags: ['项目', 'AI'],
    expires: '2027-02-03', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-02-01T00:00:00Z',
    keys: [{ label: '主密钥', value: 'sk-private-one' }, { label: '备用', value: 'sk-private-two' }, { label: '', value: 'sk-private-three' }] }];
  const migrated = validatePayload(migrateDesktopEntries(old));
  assert.equal(migrated.groups.length, 1);
  assert.equal(migrated.groups[0].name, old[0].name);
  assert.equal(migrated.groups[0].baseUrl, old[0].platform);
  assert.equal(migrated.groups[0].provider, 'openai');
  assert.deepEqual(migrated.entries.map(e => e.name), ['主密钥', '备用', 'Key 3']);
  assert.deepEqual(migrated.entries.map(e => e.secret), old[0].keys.map(k => k.value));
  assert.deepEqual(migrated.entries[0].tags, old[0].tags);
  assert.equal(migrated.entries[0].notes, old[0].note);
  assert.equal(migrated.entries[0].expiresAt, old[0].expires);
  assert.deepEqual(migrateDesktopEntries(old), migrated);
});
test('backup merge is idempotent and keeps newer records and unrelated keys', () => {
  const old = { groups: [{ id: 'g', name: '旧配置', createdAt: '2026-01-01' }], entries: [{ id: 'e', name: '旧密钥', createdAt: '2026-01-01' }] };
  const current = { groups: [{ ...old.groups[0], name: '新配置', updatedAt: '2026-03-01' }], entries: [{ ...old.entries[0], name: '新密钥', updatedAt: '2026-03-01' }, { id: 'separate', createdAt: '2026-02-01' }] };
  assert.deepEqual(mergePayloads(current, old), current);
  assert.deepEqual(mergePayloads(current, current), current);
});

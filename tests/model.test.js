import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePayload, selectGroups, validateGroups } from '../src/model.js';
import { createVault, unlockVault } from '../src/vault.js';

const group = { id: 'g1', name: '配置一', provider: 'openai', category: 'AI 模型', baseUrl: '', favorite: false, status: 'active', createdAt: '2026-12-04T01:00:00Z' };
const entry = { id: 'key1', groupId: 'g1', name: '密钥一', secret: 'secret-123', provider: 'openai', category: 'AI 模型', environment: '开发环境', notes: '', tags: [], url: '', favorite: false, status: 'active', createdAt: '2026-12-04T01:00:00Z', lastUsedAt: null, expiresAt: '' };

test('legacy migration preserves every record and is stable on subsequent loads', () => {
  const { groupId, ...old } = entry;
  const original = { entries: [old, { ...old, id: 'key2', status: 'deleted' }] };
  const migrated = normalizePayload(original);
  assert.equal(migrated.groups.length, 1); assert.equal(migrated.entries.length, 2);
  assert.deepEqual(migrated.entries.map(({ groupId, ...record }) => record), original.entries);
  assert.deepEqual(normalizePayload(migrated), migrated);
  assert.equal(original.groups, undefined);
});
test('groups and multiple named keys are included in authenticated encryption', async () => {
  const payload = { groups: [group], entries: [entry, { ...entry, id: 'key2', name: '密钥二' }] };
  const { envelope } = await createVault('test-password', payload);
  const restored = await unlockVault('test-password', envelope);
  assert.deepEqual(restored.payload, payload);
  assert.equal(JSON.stringify(envelope).includes(group.name), false);
});
test('invalid and dangling group references are rejected', () => {
  assert.throws(() => validateGroups({ groups: [group, group], entries: [] }), /配置板块/);
  assert.throws(() => validateGroups({ groups: [group], entries: [{ ...entry, groupId: 'missing' }] }), /不存在/);
});
test('searching a single key returns only its parent and matching keys', () => {
  const selected = selectGroups([group], [entry, { ...entry, id: 'key2', name: '备用' }], { query: '备用' });
  assert.equal(selected.length, 1); assert.deepEqual(selected[0].keys.map(e => e.id), ['key2']);
  assert.equal(selectGroups([group], [entry], { query: '不存在' }).length, 0);
});
test('empty configurations remain visible and archived/deleted groups retain children', () => {
  assert.equal(selectGroups([group], []).length, 1);
  assert.equal(selectGroups([{ ...group, status: 'archived' }], [entry]).length, 0);
  assert.equal(selectGroups([{ ...group, status: 'archived' }], [entry], { nav: 'archived' })[0].keys.length, 1);
  assert.equal(selectGroups([{ ...group, status: 'deleted' }], [entry], { nav: 'trash' })[0].keys.length, 1);
  assert.equal(selectGroups([group], [entry, { ...entry, id: 'key2', status: 'deleted' }])[0].keys.length, 1);
});
test('configuration favorites include all keys, key favorites include just the matching keys', () => {
  const entries = [entry, { ...entry, id: 'key2', favorite: true }];
  assert.equal(selectGroups([{ ...group, favorite: true }], entries, { nav: 'favorites' })[0].keys.length, 2);
  assert.equal(selectGroups([group], entries, { nav: 'favorites' })[0].keys.length, 1);
});

test('simplified views include old archived data without changing metadata or exposing trash', () => {
  const archived = { ...group, status: 'archived', favorite: true };
  const keys = [
    { ...entry, status: 'archived', lastUsedAt: '2026-12-04T02:00:00Z' },
    { ...entry, id: 'deleted-key', status: 'deleted' },
  ];
  const before = JSON.stringify({ groups: [archived], entries: keys });
  assert.deepEqual(selectGroups([archived], keys, { includeArchived: true })[0].keys.map(e => e.id), ['key1']);
  assert.equal(selectGroups([archived], [], { includeArchived: true }).length, 1);
  assert.equal(selectGroups([archived], keys, { includeArchived: true, nav: 'recent' })[0].keys.length, 1);
  assert.equal(selectGroups([archived], keys, { includeArchived: true, query: '不存在' }).length, 0);
  assert.equal(selectGroups([archived], keys, { includeArchived: true, nav: 'trash' })[0].keys[0].id, 'deleted-key');
  assert.equal(JSON.stringify({ groups: [archived], entries: keys }), before);
});

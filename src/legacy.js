import { PROVIDERS } from './data.js';

// One old desktop record becomes one configuration; every named key is kept.
export function migrateDesktopEntries(records) {
  if (!Array.isArray(records) || records.length > 10000) throw new Error('旧版保险库格式有误');
  const groups = [], entries = [];
  for (const [recordIndex, record] of records.entries()) {
    if (!record || typeof record.name !== 'string' || !Array.isArray(record.keys)) throw new Error('旧版密钥记录格式有误');
    const hint = `${record.platform || ''} ${record.name}`.toLowerCase();
    const provider = PROVIDERS.find(p => p.id !== 'custom' && (hint.includes(p.id) || hint.includes(p.name.toLowerCase()))) || PROVIDERS.at(-1);
    const id = typeof record.id === 'string' && record.id ? record.id : `desktop-legacy-${recordIndex}`;
    const createdAt = Number.isFinite(Date.parse(record.createdAt)) ? record.createdAt : new Date(0).toISOString();
    const updatedAt = Number.isFinite(Date.parse(record.updatedAt)) ? record.updatedAt : createdAt;
    const baseUrl = /^https?:\/\//i.test(record.platform || '') ? record.platform : '';
    groups.push({ id, name: record.name.trim() || '未命名配置', provider: provider.id, category: provider.category, baseUrl, createdAt, updatedAt, favorite: false, status: 'active' });
    for (const [index, key] of record.keys.entries()) {
      if (!key || typeof key.value !== 'string' || !key.value.trim()) throw new Error('旧版密钥内容有误');
      entries.push({ id: `${id}:key:${index}`, groupId: id, name: String(key.label || '').trim() || `Key ${index + 1}`, secret: key.value,
        provider: provider.id, category: provider.category, environment: '开发环境', notes: String(record.note || ''),
        tags: Array.isArray(record.tags) ? record.tags.map(String) : [], expiresAt: record.expires || '', url: '',
        favorite: false, status: 'active', lastUsedAt: null, createdAt, updatedAt });
    }
  }
  return { groups, entries, createdAt: groups[0]?.createdAt || new Date(0).toISOString() };
}

export function mergePayloads(current, incoming) {
  const merge = (a, b) => {
    const records = new Map(a.map(record => [record.id, record]));
    for (const record of b) {
      const previous = records.get(record.id);
      if (!previous || Date.parse(record.updatedAt || record.createdAt) > Date.parse(previous.updatedAt || previous.createdAt)) records.set(record.id, record);
    }
    return [...records.values()];
  };
  return { ...current, groups: merge(current.groups, incoming.groups), entries: merge(current.entries, incoming.entries) };
}

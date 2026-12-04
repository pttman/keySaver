export function validateGroups(payload) {
  if (payload.groups === undefined) return payload;
  if (!Array.isArray(payload.groups) || payload.groups.length > 10000) throw new Error('配置板块格式有误');
  const ids = new Set();
  for (const group of payload.groups) {
    if (!group || typeof group.id !== 'string' || !group.id || ids.has(group.id) ||
      !['name', 'provider', 'category', 'baseUrl', 'createdAt'].every(k => typeof group[k] === 'string') ||
      !group.name.trim() || typeof group.favorite !== 'boolean' || !['active', 'archived', 'deleted'].includes(group.status) ||
      !Number.isFinite(Date.parse(group.createdAt))) throw new Error('配置板块格式有误');
    ids.add(group.id);
  }
  for (const entry of payload.entries) {
    if (typeof entry.groupId !== 'string' || !ids.has(entry.groupId)) throw new Error('密钥所属配置不存在');
  }
  return payload;
}

// Older encrypted backups stored a flat list. Group them deterministically without
// removing or renaming any keys, including archived and deleted records.
export function normalizePayload(payload) {
  if (payload.groups !== undefined) return payload;
  const groups = [];
  const byProvider = new Map();
  const names = { openai: 'OpenAI', anthropic: 'Anthropic', gemini: 'Google AI', github: 'GitHub', vercel: 'Vercel', supabase: 'Supabase', deepseek: 'DeepSeek', cloudflare: 'Cloudflare', custom: '其他服务' };
  const entries = payload.entries.map(entry => {
    let group = byProvider.get(entry.provider);
    if (!group) {
      group = { id: `legacy-${entry.provider}`, name: names[entry.provider] || entry.provider, provider: entry.provider, category: entry.category, baseUrl: '', favorite: false, status: 'active', createdAt: entry.createdAt };
      groups.push(group);
      byProvider.set(entry.provider, group);
    }
    return { ...entry, groupId: group.id };
  });
  return { ...payload, groups, entries };
}

export function selectGroups(groups, entries, { nav = 'all', category = '全部密钥', query = '', environment = '全部环境', sort = 'created', isExpiring = () => false, includeArchived = false } = {}) {
  const term = query.trim().toLocaleLowerCase();
  const isVisible = item => item.status === 'active' || (includeArchived && item.status === 'archived');
  const result = [];
  for (const group of groups) {
    if (category !== '全部密钥' && group.category !== category) continue;
    const children = entries.filter(e => e.groupId === group.id);
    let keys;
    if (nav === 'trash') keys = group.status === 'deleted' ? children : children.filter(e => e.status === 'deleted');
    else if (nav === 'archived') {
      if (group.status === 'deleted') continue;
      keys = children.filter(e => group.status === 'archived' ? e.status !== 'deleted' : e.status === 'archived');
    } else {
      if (!isVisible(group)) continue;
      keys = children.filter(isVisible);
      if (nav === 'favorites' && !group.favorite) keys = keys.filter(e => e.favorite);
      if (nav === 'recent') keys = keys.filter(e => e.lastUsedAt);
      if (nav === 'expiring') keys = keys.filter(isExpiring);
    }
    const keepEmpty = (nav === 'all' && isVisible(group)) || (nav === 'favorites' && group.favorite && isVisible(group)) || (nav === 'trash' && group.status === 'deleted') || (nav === 'archived' && group.status === 'archived');
    if (!keys.length && !keepEmpty) continue;
    if (environment !== '全部环境') keys = keys.filter(e => e.environment === environment);
    const groupMatch = [group.name, group.provider, group.baseUrl, group.category].join(' ').toLocaleLowerCase().includes(term);
    if (term && !groupMatch) keys = keys.filter(e => [e.name, e.notes, ...e.tags].join(' ').toLocaleLowerCase().includes(term));
    if (!keys.length && (!keepEmpty || environment !== '全部环境' || (term && !groupMatch) || children.some(isVisible))) continue;
    keys.sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'used' || nav === 'recent' ? new Date(b.lastUsedAt || 0) - new Date(a.lastUsedAt || 0) : new Date(a.createdAt) - new Date(b.createdAt));
    result.push({ ...group, keys });
  }
  return result.sort((a, b) => sort === 'name' ? a.name.localeCompare(b.name) : sort === 'used' || nav === 'recent' ? Math.max(0, ...b.keys.map(e => Date.parse(e.lastUsedAt) || 0)) - Math.max(0, ...a.keys.map(e => Date.parse(e.lastUsedAt) || 0)) : new Date(b.createdAt) - new Date(a.createdAt));
}

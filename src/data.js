const daysAgo = days => new Date(Date.now() - days * 86400000).toISOString();
const daysAhead = days => new Date(Date.now() + days * 86400000).toLocaleDateString('sv-SE');
export const PROVIDERS = [
  { id: 'openai', name: 'OpenAI', mark: '◉', color: '#253d34', bg: '#e9efeb', category: 'AI 模型', url: 'https://platform.openai.com/api-keys' },
  { id: 'anthropic', name: 'Anthropic', mark: 'AⅠ', color: '#775d4c', bg: '#f2e8df', category: 'AI 模型', url: 'https://console.anthropic.com/' },
  { id: 'gemini', name: 'Google AI', mark: '✦', color: '#5687d7', bg: '#edf2fc', category: 'AI 模型', url: 'https://aistudio.google.com/apikey' },
  { id: 'github', name: 'GitHub', mark: 'github', color: '#24262a', bg: '#f0f0f2', category: '开发工具', url: 'https://github.com/settings/tokens' },
  { id: 'vercel', name: 'Vercel', mark: '▲', color: '#25272a', bg: '#f0f0f2', category: '开发工具', url: 'https://vercel.com/account/settings/tokens' },
  { id: 'supabase', name: 'Supabase', mark: 'ϟ', color: '#32966c', bg: '#e9f5ee', category: '云服务', url: 'https://supabase.com/dashboard' },
  { id: 'deepseek', name: 'DeepSeek', mark: '≈', color: '#4e79cf', bg: '#eaf1fc', category: 'AI 模型', url: 'https://platform.deepseek.com/api_keys' },
  { id: 'cloudflare', name: 'Cloudflare', mark: 'cloud', color: '#e48a3c', bg: '#fff1e5', category: '云服务', url: 'https://dash.cloudflare.com/profile/api-tokens' },
  { id: 'custom', name: '其他服务', mark: '⌘', color: '#737c8c', bg: '#eff1f5', category: '其他', url: '' },
];
export const CATEGORIES = ['全部密钥', 'AI 模型', '开发工具', '云服务', '其他'];
const demoConfigs = [
  ['openai', 'OpenAI', 'https://api.openai.com/v1', ['个人开发', '生产环境', '备用密钥']],
  ['anthropic', 'Anthropic', 'https://api.anthropic.com', ['Claude 项目', '团队共享']],
  ['gemini', 'Google AI', 'https://generativelanguage.googleapis.com', ['Gemini 开发', '多模态实验']],
  ['github', 'GitHub', 'https://api.github.com', ['个人访问令牌', 'CI / CD']],
  ['supabase', 'Supabase', 'https://example.supabase.co', ['主数据库', '测试项目']],
  ['cloudflare', 'Cloudflare', 'https://api.cloudflare.com/client/v4', ['DNS 管理']],
];
export const DEMO_PAYLOAD = {
  groups: demoConfigs.map(([provider, name, baseUrl], i) => ({ id: `config-${provider}`, name, baseUrl, provider, category: PROVIDERS.find(p => p.id === provider).category, favorite: i < 2, status: 'active', createdAt: daysAgo(i + 2) })),
  entries: demoConfigs.flatMap(([provider, , , names], i) => names.map((name, j) => ({
    id: `key-${provider}-${j}`, groupId: `config-${provider}`, name, provider,
    secret: `demo-not-a-valid-key-${provider}-${i}${j}7a9f`, category: PROVIDERS.find(p => p.id === provider).category,
    environment: j === 1 || i === 5 ? '生产环境' : '开发环境', favorite: false, tags: [], notes: '',
    status: 'active', url: PROVIDERS.find(p => p.id === provider).url, createdAt: daysAgo(i + 2 - j / 10),
    lastUsedAt: i < 2 ? daysAgo(i) : null, expiresAt: i === 3 && j === 0 ? daysAhead(5) : '',
  }))),
};

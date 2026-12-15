import React, { useEffect, useRef, useState } from 'react';
import { X, Eye, EyeOff, Plus, Trash2, ChevronDown, KeyRound, Waves } from 'lucide-react';
import { PROVIDERS } from './data';

export function IconButton({ label, children, className = '', ...props }) {
  return <button type="button" className={`icon-button ${className}`} aria-label={label} title={label} {...props}>{children}</button>;
}

const symbols = {
  openai: <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
    {Array.from({ length: 6 }, (_, i) => <path key={i} transform={`rotate(${60*i} 16 16)`} d="M16 22 10.8 19V9.6a6.9 6.9 0 0 1 13.1-3"/>)}
  </g>,
  anthropic: <path d="M1 26 9 6h5.6l8 20h-5l-1.65-4.4h-8.3L6 26Zm8.2-8.5h5.2l-2.6-7Zm8-11.5h5l8.1 20h-5Z" fillRule="evenodd"/>,
  gemini: <path d="M16 0C17.5 9 23 14.5 32 16 23 17.5 17.5 23 16 32 14.5 23 9 17.5 0 16 9 14.5 14.5 9 16 0"/>,
  github: <path transform="scale(1.333)" d="M12 .7a11.6 11.6 0 0 0-3.67 22.6c.58.1.79-.25.79-.56v-2.2c-3.24.7-3.92-1.38-3.92-1.38-.53-1.35-1.3-1.7-1.3-1.7-1.05-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.04 1.8 2.74 1.27 3.4.98.1-.75.4-1.26.74-1.55-2.58-.3-5.3-1.3-5.3-5.74 0-1.27.46-2.31 1.2-3.12-.12-.3-.52-1.48.12-3.08 0 0 .97-.31 3.2 1.2a11.1 11.1 0 0 1 5.82 0c2.22-1.51 3.2-1.2 3.2-1.2.63 1.6.23 2.78.11 3.08.75.81 1.2 1.85 1.2 3.12 0 4.45-2.72 5.44-5.32 5.73.42.36.8 1.07.8 2.16v3.21c0 .31.2.67.8.56A11.6 11.6 0 0 0 12 .7Z"/>,
  supabase: <><path d="M16 18H3a1.4 1.4 0 0 1-1-2.3L14 1.4A1.4 1.4 0 0 1 16.5 2Z"/><path opacity=".72" d="M16 14h13a1.4 1.4 0 0 1 1 2.3L18 30.6a1.4 1.4 0 0 1-2.5-.6Z"/></>,
  cloudflare: <><path d="M1 23v-3h17l-9-1h10l2.4-4A8.4 8.4 0 0 0 5 14.6a3.6 3.6 0 0 0-4 4.2v.5H0V23Z"/><path fill="#ffba51" d="M21 19.5h7l-6.6-.8 1.4-4c5-.5 8.8 3.2 9.2 8.3H20Z"/></>,
  vercel: <path d="M16 3 31 29H1Z"/>,
};

export function ProviderIcon({ provider }) {
  const id = PROVIDERS.find(p => p.id === provider)?.id || 'custom';
  return <span className={`provider-icon provider-${id}`} aria-hidden="true">
    {symbols[id] ? <svg viewBox="0 0 32 32" fill="currentColor">{symbols[id]}</svg>
      : id === 'deepseek' ? <Waves/> : <KeyRound/>}
  </span>;
}

export function Modal({ title, children, onClose, wide = false }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    const selector = 'button:not([disabled]), input:not([disabled]), select, textarea, a[href], summary';
    (ref.current.querySelector('input, select, textarea') || ref.current.querySelector(selector))?.focus();
    const handler = e => {
      if (e.key === 'Escape') closeRef.current();
      if (e.key !== 'Tab') return;
      const items = [...ref.current.querySelectorAll(selector)].filter(el => el.offsetParent !== null);
      if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items.at(-1)?.focus(); }
      else if (!e.shiftKey && document.activeElement === items.at(-1)) { e.preventDefault(); items[0]?.focus(); }
    };
    document.addEventListener('keydown', handler);
    return () => { document.removeEventListener('keydown', handler); previous?.focus(); };
  }, []);
  return <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}><section ref={ref} className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
    <div className="modal-heading"><h2>{title}</h2><IconButton label="关闭弹窗" onClick={onClose}><X size={18}/></IconButton></div>{children}
  </section></div>;
}

export function SecretInput({ label = 'API Key', value, onChange, required = true }) {
  const [visible, setVisible] = useState(false);
  return <label>{label}<div className="password-field"><input aria-label={label} type={visible ? 'text' : 'password'} autoComplete="off" spellCheck="false" maxLength={16384} required={required} value={value} onChange={onChange} placeholder="sk-…"/><IconButton label={visible ? `隐藏输入的 ${label}` : `显示输入的 ${label}`} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={16}/> : <Eye size={16}/>}</IconButton></div></label>;
}

export function GroupForm({ group, busy, error, onSave, onClose }) {
  const [form, setForm] = useState(group || { name: '', provider: 'openai', category: 'AI 模型', baseUrl: '' });
  const [keys, setKeys] = useState([{ id: crypto.randomUUID(), name: '', secret: '' }]);
  const change = (field, value) => setForm(f => ({ ...f, [field]: value }));
  const changeKey = (id, field, value) => setKeys(items => items.map(k => k.id === id ? { ...k, [field]: value } : k));
  return <Modal title={group ? '编辑配置' : '新建配置'} onClose={onClose} wide><form onSubmit={e => { e.preventDefault(); onSave({ ...form, name: form.name.trim(), baseUrl: form.baseUrl.trim() }, keys.filter(k => k.name.trim() || k.secret.trim()).map(k => ({ ...k, name: k.name.trim(), secret: k.secret.trim() }))); }}>
    <div className="form-row"><label>配置名称<input required maxLength={80} placeholder="例如：OpenAI" value={form.name} onChange={e => change('name', e.target.value)}/></label><label>服务商<select value={form.provider} onChange={e => { const p = PROVIDERS.find(p => p.id === e.target.value); setForm(f => ({ ...f, provider: p.id, category: p.category })); }}>{PROVIDERS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>
    <label>Base URL <small>可选</small><input type="url" maxLength={2000} placeholder="https://api.example.com/v1" value={form.baseUrl} onChange={e => change('baseUrl', e.target.value)}/></label>
    {!group && <div className="initial-keys"><div className="form-section-heading"><span>API Keys</span><button type="button" className="text-button" onClick={() => setKeys(items => [...items, { id: crypto.randomUUID(), name: '', secret: '' }])}><Plus size={14}/>添加一条</button></div>
      {keys.map((key, index) => <div className="initial-key" key={key.id}><div className="initial-key-index">{String(index + 1).padStart(2, '0')}</div><div className="initial-key-fields"><label>密钥名称 {index + 1}<input required={!!key.secret} maxLength={80} placeholder="例如：个人开发" value={key.name} onChange={e => changeKey(key.id, 'name', e.target.value)}/></label><SecretInput label={`API Key ${index + 1}`} required={!!key.name} value={key.secret} onChange={e => changeKey(key.id, 'secret', e.target.value)}/></div><IconButton label={`移除第 ${index + 1} 条密钥`} disabled={keys.length === 1 && !key.name && !key.secret} onClick={() => setKeys(items => items.length === 1 ? [{ id: crypto.randomUUID(), name: '', secret: '' }] : items.filter(k => k.id !== key.id))}><Trash2 size={15}/></IconButton></div>)}
    </div>}
    {error && <p className="error-message" role="alert">{error}</p>}<div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>取消</button><button className="button primary" disabled={busy}>{busy ? '保存中…' : group ? '保存配置' : '创建配置'}</button></div>
  </form></Modal>;
}

export function KeyForm({ entry, groupId, groups, busy, error, onSave, onClose }) {
  const [form, setForm] = useState(entry || { groupId, name: '', secret: '', environment: '开发环境', tags: [], notes: '', expiresAt: '', url: '', favorite: false });
  const [tags, setTags] = useState(form.tags.join(', '));
  const change = (field, value) => setForm(f => ({ ...f, [field]: value }));
  const available = groups.filter(g => g.status !== 'deleted' || g.id === form.groupId);
  return <Modal title={entry ? '编辑密钥' : '添加密钥'} onClose={onClose}><form onSubmit={e => { e.preventDefault(); onSave({ ...form, name: form.name.trim(), secret: form.secret.trim(), tags: [...new Set(tags.split(/[,，]/).map(t => t.trim()).filter(Boolean))].slice(0, 8) }); }}>
    <label>所属配置<select value={form.groupId} onChange={e => change('groupId', e.target.value)}>{available.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
    <label>密钥名称<input required maxLength={80} placeholder="例如：生产环境 / 个人开发" value={form.name} onChange={e => change('name', e.target.value)}/></label>
    <SecretInput value={form.secret} onChange={e => change('secret', e.target.value)}/>
    <label>使用环境<select value={form.environment} onChange={e => change('environment', e.target.value)}>{['开发环境', '生产环境', '测试环境'].map(e => <option key={e}>{e}</option>)}</select></label>
    <details className="advanced-fields" open={entry ? true : undefined}><summary>更多选项<ChevronDown size={14}/></summary><div className="advanced-content">
      <label>标签 <small>用逗号分隔</small><input maxLength={200} placeholder="项目, 团队" value={tags} onChange={e => setTags(e.target.value)}/></label>
      <div className="form-row"><label>管理地址<input type="url" maxLength={2000} placeholder="https://…" value={form.url} onChange={e => change('url', e.target.value)}/></label><label>到期日期<input type="date" value={form.expiresAt} onChange={e => change('expiresAt', e.target.value)}/></label></div>
      <label>备注<textarea rows={2} maxLength={2000} value={form.notes} onChange={e => change('notes', e.target.value)}/></label>
    </div></details>
    {error && <p className="error-message" role="alert">{error}</p>}<div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>取消</button><button className="button primary" disabled={busy}>{busy ? '保存中…' : entry ? '保存修改' : '保存密钥'}</button></div>
  </form></Modal>;
}

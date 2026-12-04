import React, { useEffect, useRef, useState } from 'react';
import { X, Eye, EyeOff, Plus, Trash2, ChevronDown, Github, Cloud, KeyRound } from 'lucide-react';
import { PROVIDERS } from './data';

export function IconButton({ label, children, className = '', ...props }) {
  return <button type="button" className={`icon-button ${className}`} aria-label={label} title={label} {...props}>{children}</button>;
}

export function ProviderIcon({ provider }) {
  const p = PROVIDERS.find(p => p.id === provider) || PROVIDERS.at(-1);
  return <span className={`provider-icon provider-${p.id}`}>{p.mark === 'github' ? <Github size={23}/> : p.mark === 'cloud' ? <Cloud size={24} fill="currentColor"/> : p.id === 'custom' ? <KeyRound size={22}/> : <span>{p.mark}</span>}</span>;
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

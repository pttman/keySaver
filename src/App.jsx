import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KeyRound, Search, Plus, Clock3, Trash2, Settings2, CircleHelp, ChevronDown, ArrowUpRight, ArrowDownToLine, ArrowUpFromLine, ShieldCheck, LockKeyhole, X, Copy, Check, Eye, EyeOff, MoreHorizontal, Pencil, RotateCcw, FolderKey, CheckCircle2, ExternalLink, LayoutGrid, Waves, Pause, List, Layers, ArrowDownWideNarrow, SlidersHorizontal, EllipsisVertical, Minus, Square } from 'lucide-react';
import { STORAGE_KEY, createVault, unlockVault, sealVault, validateEnvelope, expiryState } from './vault';
import { normalizePayload, selectGroups } from './model';
import { DEMO_PAYLOAD, PROVIDERS } from './data';
import { IconButton, ProviderIcon, Modal, GroupForm, KeyForm } from './components';
import { desktop, vaultStorage } from './storage';
import { mergePayloads } from './legacy';
import './theme.css';
import './fresh.css';
import { Wave, VaultMark } from './VaultArt';

const DEMO_PREFIX = { github: 'ghp_', gemini: 'AIza', anthropic: 'sk-ant-', openai: 'sk-', supabase: 'eyJ' };
const NAV = [['all', Layers, '全部配置'], ['recent', Clock3, '最近使用'], ['trash', Trash2, '回收站']];
const getInitialVault = () => {
  try { const raw = vaultStorage.getItem(STORAGE_KEY); return { envelope: raw ? validateEnvelope(JSON.parse(raw)) : null, error: '' }; }
  catch { return { envelope: null, error: '本地数据无法读取，请从加密备份恢复。原始数据已保留。' }; }
};
const newEntry = (data, group) => ({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), status: 'active', lastUsedAt: null, favorite: false, environment: '开发环境', tags: [], notes: '', url: '', expiresAt: '', ...data, name: data.name.trim(), secret: data.secret.trim(), provider: group.provider, category: group.category, groupId: group.id });

export default function App() {
  const [initial] = useState(getInitialVault);
  const [envelope, setEnvelope] = useState(initial.envelope);
  const [payload, setPayload] = useState(null);
  const [cryptoKey, setCryptoKey] = useState(null);
  const [storageError, setStorageError] = useState(initial.error);
  const [nav, setNav] = useState('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('created');
  const [environment, setEnvironment] = useState('全部环境');
  const [modal, setModal] = useState(null);
  const [editing, setEditing] = useState(null);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [revealed, setRevealed] = useState(null);
  const [copied, setCopied] = useState(null);
  const [menu, setMenu] = useState(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [imported, setImported] = useState(null);
  const [pending, setPending] = useState(null);
  const [ack, setAck] = useState(false);
  const [motion, setMotion] = useState(() => { try { return localStorage.getItem('keysaver.motion') !== 'off'; } catch { return true; } });
  const [listView, setListView] = useState(() => {
    try { return localStorage.getItem('keysaver.view') === 'list'; } catch { return false; }
  });
  const changeView = list => {
    setListView(list);
    try { localStorage.setItem('keysaver.view', list ? 'list' : 'grid'); } catch {}
  };
  const [pageHidden, setPageHidden] = useState(document.hidden);
  const searchRef = useRef(null);
  const fileRef = useRef(null);
  const sessionVersion = useRef(0);
  const demo = !envelope && !storageError;
  const locked = !!envelope && !cryptoKey;
  const { groups = [], entries = [] } = demo ? DEMO_PAYLOAD : payload || {};

  const openModal = name => { setError(''); setPassword(''); setConfirmation(''); setNewPassword(''); setAck(false); setModal(name); setMenu(null); };
  const closeModal = () => { if (busy) return; setModal(null); setEditing(null); setSelectedGroup(null); setImported(null); setError(''); setPassword(''); setConfirmation(''); setNewPassword(''); setPending(null); };
  const lock = () => { sessionVersion.current += 1; setCryptoKey(null); setPayload(null); setRevealed(null); setModal(null); setEditing(null); setSelectedGroup(null); setPassword(''); setConfirmation(''); setNewPassword(''); setMenu(null); };
  const requireVault = action => { if (demo) { openModal('setup'); setPending(true); } else if (!locked) action(); };
  const setPage = page => { setNav(page); setQuery(''); setEnvironment('全部环境'); };
  const toggleMotion = () => { setMotion(value => { try { localStorage.setItem('keysaver.motion', value ? 'off' : 'on'); } catch {} return !value; }); };

  useEffect(() => {
    const changed = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', changed);
    return () => document.removeEventListener('visibilitychange', changed);
  }, []);

  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(''), 3500); return () => clearTimeout(timer); }, [toast]);
  useEffect(() => { if (!revealed) return; const timer = setTimeout(() => setRevealed(null), 15000); return () => clearTimeout(timer); }, [revealed]);
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(null), 2000); return () => clearTimeout(timer); }, [copied]);
  useEffect(() => {
    const keys = e => { if (!modal && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus(); } if (e.key === 'Escape') { setMenu(null); } };
    const click = () => setMenu(null);
    window.addEventListener('keydown', keys); window.addEventListener('click', click);
    return () => { window.removeEventListener('keydown', keys); window.removeEventListener('click', click); };
  }, [modal]);
  useEffect(() => {
    const changed = e => { if (e.key !== STORAGE_KEY) return; lock(); const next = getInitialVault(); setEnvelope(next.envelope); setStorageError(next.error); setToast('保险库已在其他页面更新，请重新解锁'); };
    window.addEventListener('storage', changed); return () => window.removeEventListener('storage', changed);
  }, []);
  useEffect(() => {
    if (!cryptoKey) return;
    let timer;
    const reset = () => { clearTimeout(timer); timer = setTimeout(() => { lock(); setToast('闲置 5 分钟，已自动锁定'); }, 300000); };
    const hide = () => { if (document.hidden) setRevealed(null); };
    reset(); const events = ['pointerdown', 'keydown', 'touchstart']; events.forEach(e => window.addEventListener(e, reset)); document.addEventListener('visibilitychange', hide);
    return () => { clearTimeout(timer); events.forEach(e => window.removeEventListener(e, reset)); document.removeEventListener('visibilitychange', hide); };
  }, [cryptoKey]);

  const writeEnvelope = async value => { await vaultStorage.setItem(STORAGE_KEY, JSON.stringify(value)); setEnvelope(value); };
  const savePayload = async next => {
    if (!cryptoKey || !payload) throw new Error('请先解锁保险库');
    const version = sessionVersion.current;
    const original = vaultStorage.getItem(STORAGE_KEY);
    if (original !== JSON.stringify(envelope)) { lock(); throw new Error('数据已更改，请重新解锁'); }
    const sealed = await sealVault(next, cryptoKey, envelope);
    if (version !== sessionVersion.current) throw new Error('保险库已锁定，请重新解锁');
    if (vaultStorage.getItem(STORAGE_KEY) !== original) { lock(); throw new Error('数据已更改，请重新解锁'); }
    await writeEnvelope(sealed);
    if (version !== sessionVersion.current) throw new Error('保险库已锁定，请重新解锁');
    setPayload(next);
  };
  const mutate = async (next, message) => {
    if (busy) return false;
    setBusy(true);
    try { await savePayload(next); if (message) setToast(message); return true; }
    catch (e) { setToast(e.message); return false; }
    finally { setBusy(false); setMenu(null); }
  };
  const changeEntry = (entry, changes, message) => requireVault(() => mutate({ ...payload, entries: entries.map(e => e.id === entry.id ? { ...e, ...changes, updatedAt: new Date().toISOString() } : e) }, message));
  const changeGroup = (group, changes, message) => requireVault(() => mutate({ ...payload, groups: groups.map(g => g.id === group.id ? { ...g, ...changes, updatedAt: new Date().toISOString() } : g) }, message));
  const newGroup = () => requireVault(() => { setEditing(null); openModal('group'); });
  const addKey = group => requireVault(() => { setEditing(null); setSelectedGroup(group.id); openModal('key'); });
  const editKey = entry => requireVault(() => { setEditing(entry); setSelectedGroup(entry.groupId); openModal('key'); });
  const editGroup = group => requireVault(() => { setEditing(groups.find(g => g.id === group.id)); openModal('group'); });
  const saveGroup = async (data, initialKeys) => {
    setBusy(true); setError('');
    try {
      if (!data.name) throw new Error('请输入配置名称');
      if (initialKeys.some(k => !k.name || !k.secret)) throw new Error('每条密钥都需要名称和 API Key');
      const group = editing ? { ...editing, ...data, updatedAt: new Date().toISOString() } : { ...data, id: crypto.randomUUID(), favorite: false, status: 'active', createdAt: new Date().toISOString() };
      const nextGroups = editing ? groups.map(g => g.id === group.id ? group : g) : [...groups, group];
      const nextEntries = editing ? entries.map(e => e.groupId === group.id ? { ...e, provider: group.provider, category: group.category } : e) : [...entries, ...initialKeys.map(k => newEntry({ name: k.name, secret: k.secret }, group))];
      await savePayload({ ...payload, groups: nextGroups, entries: nextEntries }); setModal(null); setEditing(null); setToast(editing ? '配置已更新' : '配置已创建');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const saveKey = async data => {
    setBusy(true); setError('');
    try {
      const group = groups.find(g => g.id === data.groupId);
      if (!group || group.status === 'deleted') throw new Error('请选择有效的配置');
      const entry = newEntry(editing ? { ...editing, ...data, updatedAt: new Date().toISOString() } : data, group);
      const next = editing ? entries.map(e => e.id === editing.id ? entry : e) : [...entries, entry];
      await savePayload({ ...payload, entries: next }); setModal(null); setEditing(null); setToast(editing ? '密钥已更新' : '密钥已保存');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const authenticate = async e => {
    e.preventDefault(); setBusy(true); setError('');
    const version = sessionVersion.current;
    try {
      const original = vaultStorage.getItem(STORAGE_KEY);
      if ((modal === 'setup' || modal === 'settings') && (modal === 'setup' ? password : newPassword) !== confirmation) throw new Error('两次输入的密码不一致');
      let result;
      if (modal === 'setup') {
        if (storageError || original) throw new Error('已存在保险库，请刷新后解锁');
        result = await createVault(password);
      } else if (modal === 'settings') { await unlockVault(password, envelope); result = await createVault(newPassword, payload); }
      else result = await unlockVault(password, imported || envelope);
      const merging = desktop && modal === 'import' && cryptoKey && payload;
      if (merging) {
        const combined = mergePayloads(payload, normalizePayload(result.payload));
        result = { key: cryptoKey, payload: combined, envelope: await sealVault(combined, cryptoKey, envelope) };
      }
      if (version !== sessionVersion.current || vaultStorage.getItem(STORAGE_KEY) !== original) throw new Error('保险库已更新，请重新操作');
      await writeEnvelope(result.envelope);
      if (version !== sessionVersion.current) throw new Error('保险库已锁定，请重新解锁');
      setCryptoKey(result.key); setPayload(normalizePayload(result.payload)); setStorageError(''); setPassword(''); setConfirmation(''); setNewPassword(''); setImported(null); setModal(pending ? 'group' : null); setPending(null); setPage('all');
      setToast(merging ? '备份已合并' : modal === 'setup' ? '保险库已创建' : modal === 'settings' ? '主密码已更新，请重新导出备份' : '已解锁');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const copy = async entry => {
    if (demo) { setToast('演示密钥不可使用，请先创建保险库'); return; }
    try { if (desktop) await desktop.copySecret(entry.secret); else await navigator.clipboard.writeText(entry.secret); setCopied(entry.id); setToast(desktop ? '已复制，30 秒后清理剪贴板' : '密钥已复制'); changeEntry(entry, { lastUsedAt: new Date().toISOString() }); }
    catch { setToast('无法访问剪贴板，请显示密钥后手动复制'); }
  };
  const exportBackup = async () => {
    if (demo) { openModal('setup'); return; }
    if (desktop) {
      try { if (await desktop.exportBackup(JSON.stringify(envelope, null, 2))) setToast('加密备份已导出'); }
      catch (e) { setToast(e.message); }
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = `keySaver-backup-${new Date().toLocaleDateString('sv-SE')}.keysaver.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setToast('加密备份已导出');
  };
  const importFile = async e => {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
    try { if (file.size > 15000000) throw new Error('文件大小不能超过 15 MB'); const data = validateEnvelope(JSON.parse(await file.text())); openModal('import'); setImported(data); }
    catch (e) { setToast(e instanceof SyntaxError ? '请选择有效的加密备份' : e.message); }
  };
  const chooseBackup = async () => {
    if (!desktop) { fileRef.current.click(); return; }
    try {
      const text = await desktop.openBackup();
      if (text === null) return;
      const data = validateEnvelope(JSON.parse(text)); openModal('import'); setImported(data);
    } catch (e) { setToast(e instanceof SyntaxError ? '请选择有效的加密备份' : e.message); }
  };
  const permanentDelete = async () => {
    const isGroup = modal === 'delete-group';
    const success = await mutate({ ...payload, groups: isGroup ? groups.filter(g => g.id !== editing.id) : groups, entries: entries.filter(e => isGroup ? e.groupId !== editing.id : e.id !== editing.id) }, isGroup ? '配置已永久删除' : '密钥已永久删除');
    if (success) { setModal(null); setEditing(null); }
  };
  const visible = useMemo(() => selectGroups(groups, entries, { nav, query, environment, sort, includeArchived: true }), [groups, entries, nav, query, environment, sort]);
  const visibleCount = visible.reduce((sum, g) => sum + g.keys.length, 0);
  const title = ({ all: '密钥保险库', recent: '最近使用', trash: '回收站' })[nav];

  const toggleMenu = (event, id) => { event.stopPropagation(); setMenu(menu === id ? null : id); };
  const groupMenu = group => <div className="dropdown-menu" onClick={e => e.stopPropagation()}>{group.status === 'deleted' ? <><button onClick={() => changeGroup(group, { status: 'active' }, '配置已恢复')}><RotateCcw size={14}/>恢复配置</button><button className="danger" onClick={() => { setEditing(group); openModal('delete-group'); }}><Trash2 size={14}/>永久删除配置</button></> : <><button onClick={() => editGroup(group)}><Pencil size={14}/>编辑配置</button><div className="menu-divider"/><button className="danger" onClick={() => changeGroup(group, { status: 'deleted' }, '配置已移至回收站')}><Trash2 size={14}/>删除配置</button></>}</div>;
  const keyMenu = (entry, group) => <div className="dropdown-menu" onClick={e => e.stopPropagation()}>{entry.status === 'deleted' || group.status === 'deleted' ? <>{group.status !== 'deleted' && <button onClick={() => changeEntry(entry, { status: 'active' }, '密钥已恢复')}><RotateCcw size={14}/>恢复密钥</button>}<button className="danger" onClick={() => { setEditing(entry); openModal('delete-key'); }}><Trash2 size={14}/>永久删除密钥</button></> : <><button onClick={() => editKey(entry)}><Pencil size={14}/>编辑密钥</button>{entry.url && /^https?:\/\//i.test(entry.url) && <a href={entry.url} target="_blank" rel="noreferrer"><ExternalLink size={14}/>管理后台</a>}<div className="menu-divider"/><button className="danger" onClick={() => changeEntry(entry, { status: 'deleted' }, '密钥已移至回收站')}><Trash2 size={14}/>删除密钥</button></>}</div>;

  return <div className={`app-shell ${desktop ? 'desktop-app' : ''}`}>
    <input className="hidden-input" ref={fileRef} type="file" accept=".json,.keysaver" aria-label="导入加密备份" onChange={importFile}/>
      <header className="topbar" data-tauri-drag-region="deep">
        <div className="wordmark"><VaultMark/><span>keySaver</span></div>
        <nav className="main-nav" aria-label="主要导航">{NAV.map(([id, Icon, label]) => <button className={`nav-item ${nav === id ? 'active' : ''}`} aria-current={nav === id ? 'page' : undefined} disabled={locked || !!storageError} key={id} onClick={() => setPage(id)}><Icon size={16}/><span>{label}</span></button>)}</nav>
        <div className="topbar-actions">
          <IconButton label="导入备份" onClick={chooseBackup}><ArrowUpFromLine size={17}/></IconButton>
          <IconButton label="导出备份" onClick={exportBackup} disabled={locked || !!storageError}><ArrowDownToLine size={17}/></IconButton>
          <span className="topbar-divider"/>
          <IconButton label={motion ? '暂停动态背景' : '开启动态背景'} aria-pressed={motion} onClick={toggleMotion}>{motion ? <Pause size={16}/> : <Waves size={17}/>}</IconButton>
          <IconButton label="帮助" onClick={() => openModal('help')}><CircleHelp size={17}/></IconButton>
          <IconButton label="设置" disabled={locked || !!storageError} onClick={() => requireVault(() => openModal('settings'))}><Settings2 size={17}/></IconButton>
          {demo ? <button className="demo-setup" aria-label="创建我的保险库" onClick={() => openModal('setup')}><LockKeyhole size={15}/>创建保险库</button> : <IconButton className="lock-button" label="锁定保险库" disabled={locked || !!storageError} onClick={lock}><LockKeyhole size={17}/></IconButton>}
        </div>
        {desktop && <div className="window-controls">
          <IconButton label="最小化" onClick={() => desktop.window.minimize()}><Minus size={16}/></IconButton>
          <IconButton label="最大化或还原" onClick={() => desktop.window.toggleMaximize()}><Square size={13}/></IconButton>
          <IconButton label="关闭窗口" onClick={() => desktop.window.close()}><X size={17}/></IconButton>
        </div>}
      </header>
    <div className="main-shell">
      <Wave paused={!motion || pageHidden}/>
      {locked || storageError ? <main className="locked-main"><span className="locked-icon"><LockKeyhole size={29}/></span><h1>{storageError ? '保险库需要恢复' : '解锁保险库'}</h1>{storageError ? <p>{storageError}</p> : <form className="unlock-form" onSubmit={authenticate}><label className="sr-only" htmlFor="unlock-password">主密码</label><input id="unlock-password" required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="输入主密码" autoFocus/>{error && <p className="error-message" role="alert">{error}</p>}<button className="button primary" disabled={busy}>{busy ? '解锁中…' : '解锁保险库'}</button></form>}<button className="text-button" onClick={chooseBackup}>从加密备份恢复<ArrowUpRight size={13}/></button></main> : <main className="content">
        <header className="collection-meta">
          <div className="collection-title">
            <h1>{title}</h1>
            {demo ? <span className="demo-label">演示空间</span>
              : <button className="security-label" onClick={() => openModal('security')}><ShieldCheck size={14}/>本地加密</button>}
          </div>
          <div className="totals"><Layers size={15}/><span>{visible.length} 个配置</span><i/><KeyRound size={15}/><span>{visibleCount} 把密钥</span></div>
        </header>
        <div className="toolbar">
          <div className="search-field">
            <Search size={18}/>
            <input ref={searchRef} aria-label="搜索配置和密钥" value={query} onChange={e => setQuery(e.target.value)} placeholder="搜索配置、密钥或标签…"/>
            {query ? <IconButton label="清除搜索" onClick={() => { setQuery(''); searchRef.current?.focus(); }}><X size={15}/></IconButton> : <kbd>Ctrl K</kbd>}
          </div>
          <div className="select-field">
            <SlidersHorizontal size={16}/>
            <select aria-label="使用环境筛选" value={environment} onChange={e => setEnvironment(e.target.value)}>
              {['全部环境', '开发环境', '生产环境', '测试环境'].map(e => <option key={e}>{e}</option>)}
            </select>
            <ChevronDown size={14}/>
          </div>
          <div className="select-field sort-select">
            <ArrowDownWideNarrow size={17}/>
            <select aria-label="配置排序" value={sort} onChange={e => setSort(e.target.value)}>
              <option value="created">最近添加</option><option value="name">名称排序</option><option value="used">最近使用</option>
            </select>
            <ChevronDown size={14}/>
          </div>
          <div className="view-switch" role="group" aria-label="显示方式">
            <IconButton label="卡片视图" aria-pressed={!listView} onClick={() => changeView(false)}><LayoutGrid size={17}/></IconButton>
            <IconButton label="列表视图" aria-pressed={listView} onClick={() => changeView(true)}><List size={19}/></IconButton>
          </div>
          <button className="button primary new-config" onClick={newGroup}><Plus size={18}/>新建配置</button>
        </div>
        {visible.length ? <section className={listView ? "config-grid list-view" : "config-grid"} aria-label="配置板块">{visible.map(group => <article className={`config-card tone-${group.provider}`} key={group.id} aria-label={`${group.name} 配置`}>
          <header className="config-header">
            <ProviderIcon provider={group.provider}/>
            <div className="config-title"><h2 title={group.name}>{group.name}</h2><p title={group.baseUrl}>{group.baseUrl ? group.baseUrl.replace(/^https?:\/\//, '').replace(/\/$/, '') : PROVIDERS.find(p => p.id === group.provider)?.name || '自定义服务'}</p></div>
            <div className="menu-wrap"><IconButton label={`配置操作 ${group.name}`} onClick={e => toggleMenu(e, `group-${group.id}`)} aria-expanded={menu === `group-${group.id}`}><MoreHorizontal size={18}/></IconButton>{menu === `group-${group.id}` && groupMenu(group)}</div>
          </header>
          <div className="config-body">{group.keys.length ? group.keys.map(entry => {
            const expiry = expiryState(entry);
            const isVisible = revealed === entry.id;
            const isCopied = copied === entry.id;
            const prefix = demo ? DEMO_PREFIX[entry.provider] : entry.secret.length > 12 ? entry.secret.slice(0, 3) : '';
            const menuId = `key-${entry.id}`;
            return <div className="key-row" key={entry.id}>
              <div className="key-label">
                <h3 title={entry.name}>{entry.name}</h3>
                <span className={`environment-label ${entry.environment === '生产环境' ? 'production' : entry.environment === '测试环境' ? 'testing' : ''}`}>
                  {entry.environment.replace('环境', '')}
                </span>
                {expiry !== 'normal' && <span className="expiry-label" title={entry.expiresAt}>{expiry === 'expired' ? '已过期' : '即将到期'}</span>}
              </div>
              <div className="secret-field">
                <span className={`secret-text ${isVisible ? 'visible' : ''}`}>
                  {isVisible ? entry.secret : <>{prefix}<span className="secret-dots">••••••••••••</span></>}
                </span>
              </div>
              <div className="key-actions">
                <IconButton label={`${isVisible ? '隐藏' : '显示'} ${entry.name} 密钥`} onClick={() => setRevealed(isVisible ? null : entry.id)}>
                  {isVisible ? <EyeOff size={17}/> : <Eye size={17}/>}
                </IconButton>
                <button type="button" className={`copy-button ${isCopied ? 'copied' : ''}`} title={isCopied ? "已复制" : "复制密钥"} aria-label={`复制 ${entry.name} 密钥`} disabled={busy} onClick={() => copy(entry)}>
                  {isCopied ? <Check size={14}/> : <Copy size={16}/>}<span>{isCopied ? '已复制' : '复制'}</span>
                </button>
                <div className="menu-wrap">
                  <IconButton label={`密钥操作 ${entry.name}`} onClick={e => toggleMenu(e, menuId)} aria-expanded={menu === menuId}><EllipsisVertical size={16}/></IconButton>
                  {menu === menuId && keyMenu(entry, group)}
                </div>
              </div>
            </div>;
          }) : <button className="empty-config" disabled={group.status === 'deleted' || nav !== 'all'} onClick={() => addKey(group)}><KeyRound size={23}/><span>暂无密钥</span>{group.status !== 'deleted' && nav === 'all' && <span className="empty-config-add">添加第一把<Plus size={13}/></span>}</button>}</div>
          <footer className="config-controls">
            <span className="group-key-count"><KeyRound size={14}/>{group.keys.length} 把密钥</span>
            {group.status === 'deleted' ? <button className="card-add" onClick={() => changeGroup(group, { status: 'active' }, '配置已恢复')}><RotateCcw size={14}/>恢复配置</button> : nav !== 'trash' && <button className="card-add" aria-label={`添加密钥到 ${group.name}`} onClick={() => addKey(group)}><Plus size={15}/>添加密钥</button>}
          </footer>
        </article>)}</section> : <div className="empty-state"><FolderKey size={33} strokeWidth={1.3}/><h2>{query || environment !== '全部环境' ? '没有匹配的配置或密钥' : nav === 'trash' ? '回收站为空' : nav === 'recent' ? '暂无使用记录' : '暂无配置'}</h2>{query || environment !== '全部环境' ? <button className="button secondary" onClick={() => setPage(nav)}>清除筛选</button> : nav === 'all' && <button className="button secondary" onClick={newGroup}><Plus size={15}/>创建第一个配置</button>}</div>}
      </main>}
    </div>
    {modal === 'group' && <GroupForm group={editing} busy={busy} error={error} onSave={saveGroup} onClose={closeModal}/>}
    {modal === 'key' && <KeyForm entry={editing} groupId={selectedGroup} groups={groups} busy={busy} error={error} onSave={saveKey} onClose={closeModal}/>}
    {['setup', 'settings', 'import'].includes(modal) && <Modal title={modal === 'setup' ? '创建保险库' : modal === 'settings' ? '修改主密码' : '恢复加密备份'} onClose={closeModal}><form onSubmit={authenticate}><label>{modal === 'setup' ? '设置主密码' : modal === 'settings' ? '当前主密码' : '备份的主密码'}<input required type="password" minLength={modal === 'setup' ? 8 : undefined} maxLength={256} autoComplete={modal === 'setup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={modal === 'setup' ? '至少 8 个字符' : '输入主密码'}/></label>{modal === 'settings' && <label>新主密码<input required type="password" minLength={8} maxLength={256} autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)}/></label>}{modal !== 'import' && <label>确认{modal === 'settings' ? '新' : ''}主密码<input required type="password" autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)}/></label>}{modal === 'setup' && <div className="info-box"><ShieldCheck size={16}/><p>{desktop ? '主密码无法找回，请妥善保管并定期备份。' : '主密码无法找回。请定期导出备份，清理浏览器数据会删除本地保险库。'}</p></div>}{modal === 'settings' && <div className="info-box"><p>修改后请重新导出备份，旧备份仍使用旧密码。</p></div>}{modal === 'import' && envelope && !(desktop && cryptoKey) && <label className="checkbox-label"><input required type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)}/><span>我已备份当前数据，确认替换当前保险库。</span></label>}{error && <p className="error-message" role="alert">{error}</p>}<button className="button primary full-width" disabled={busy}>{busy ? '处理中…' : modal === 'setup' ? '创建保险库' : modal === 'settings' ? '更新主密码' : desktop && cryptoKey ? '解锁并合并备份' : '解锁并恢复备份'}</button></form></Modal>}
    {['delete-key', 'delete-group'].includes(modal) && <Modal title={modal === 'delete-group' ? '永久删除配置？' : '永久删除密钥？'} onClose={closeModal}><p className="delete-description">{editing?.name}{modal === 'delete-group' ? ` 及其 ${entries.filter(e => e.groupId === editing?.id).length} 把密钥` : ''}将被永久移除，无法恢复。</p><div className="modal-actions"><button className="button secondary" onClick={closeModal}>取消</button><button className="button danger-button" disabled={busy} onClick={permanentDelete}>永久删除</button></div></Modal>}
    {['help', 'security'].includes(modal) && <Modal title={modal === 'help' ? '使用帮助' : '本地加密'} onClose={closeModal}><div className="help-items">{modal === 'help' ? <><p><strong>配置板块</strong>一个配置可保存多条具名密钥，支持分别复制、编辑和移动。</p><p><strong>快速查找</strong>Ctrl / ⌘ + K，搜索配置、密钥名称、标签和备注。</p><p><strong>备份</strong>导出加密备份，可在其他设备或浏览器导入。兼容旧版备份。</p></> : <><p><strong>AES-256-GCM</strong>{desktop ? '配置与密钥加密保存在本机文件，主密码不存储。' : '密钥与配置仅加密保存在当前浏览器，主密码不存储。'}</p><p><strong>自动保护</strong>密钥显示 15 秒后隐藏，闲置 5 分钟后锁定。</p><p><strong>由你保管</strong>{desktop ? '主密码无法找回，请定期备份。剪贴板 30 秒后自动清理。' : '主密码无法找回，请定期备份。复制的密钥会留在系统剪贴板。'}</p></>}</div></Modal>}
    {toast && <div className="toast" role="status"><CheckCircle2 size={17}/><span>{toast}</span><IconButton label="关闭提示" onClick={() => setToast('')}><X size={14}/></IconButton></div>}
  </div>;
}

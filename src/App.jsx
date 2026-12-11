import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from './api'
import { placeStatus } from './utils'
import Login from './components/Login'
import GroupPage from './components/GroupPage'
import MapView from './components/MapView'
import ListView from './components/ListView'
import Filters from './components/Filters'
import PlaceForm from './components/PlaceForm'
import PlaceDetail from './components/PlaceDetail'

const EMPTY_FILTER = { q: '', category: '', tag: '', price: '', status: 'all' }

// 邀請連結 #/join/邀請碼：先記下來，登入完成後再加入
const joinMatch = location.hash.match(/#\/join\/([\w-]+)/)
if (joinMatch) { localStorage.setItem('pendingJoin', joinMatch[1]); history.replaceState(null, '', location.pathname + location.search) }

export default function App() {
  const [user, setUser] = useState(undefined)
  const [groups, setGroups] = useState([])
  const [groupId, setGroupId] = useState(() => localStorage.getItem('currentGroup'))
  const [tab, setTab] = useState('map')
  const [places, setPlaces] = useState([])
  const [categories, setCategories] = useState([])
  const [members, setMembers] = useState([])
  const [filter, setFilter] = useState(EMPTY_FILTER)
  const [selectedId, setSelectedId] = useState(null)
  const [editing, setEditing] = useState(null)
  const [toast, setToast] = useState('')

  const flash = useCallback(msg => { setToast(msg); setTimeout(() => setToast(''), 2500) }, [])

  const loadUser = useCallback(async () => setUser(await api.getUser()), [])
  useEffect(() => { loadUser(); return api.onAuthChange(loadUser) }, [loadUser])

  const loadGroups = useCallback(async () => {
    const gs = await api.listGroups()
    setGroups(gs)
    return gs
  }, [])

  // 登入後：處理邀請連結，載入群組
  useEffect(() => {
    if (!user) return
    ;(async () => {
      const code = localStorage.getItem('pendingJoin')
      if (code) {
        localStorage.removeItem('pendingJoin')
        try { const g = await api.joinGroup(code); setGroupId(g.id); setTab('map'); flash(`已加入「${g.name}」`) }
        catch (e) { flash(e.message) }
      }
      const gs = await loadGroups()
      setGroupId(id => (gs.some(g => g.id === id) ? id : gs[0]?.id || null))
    })()
  }, [user, loadGroups, flash])

  useEffect(() => { if (groupId) localStorage.setItem('currentGroup', groupId) }, [groupId])

  const loadGroupData = useCallback(async () => {
    if (!groupId) return
    const [ps, cs, ms] = await Promise.all([api.listPlaces(groupId), api.listCategories(groupId), api.listMembers(groupId)])
    setPlaces(ps); setCategories(cs); setMembers(ms)
  }, [groupId])

  useEffect(() => {
    setPlaces([]); setFilter(EMPTY_FILTER); setSelectedId(null)
    loadGroupData()
    if (!groupId) return
    return api.subscribe(groupId, () => loadGroupData())
  }, [groupId, loadGroupData])

  const group = groups.find(g => g.id === groupId)
  const catMap = useMemo(() => Object.fromEntries(categories.map(c => [c.id, c])), [categories])
  const allTags = useMemo(() => [...new Set(places.flatMap(p => p.tags || []))].sort(), [places])
  const memberName = useMemo(() => Object.fromEntries(members.map(m => [m.user_id, m.user_id === user?.id ? '我' : m.display_name])), [members, user])

  const filtered = useMemo(() => {
    const q = filter.q.trim().toLowerCase()
    return places.filter(p => {
      const st = placeStatus(p)
      if (filter.category && p.category_id !== filter.category) return false
      if (filter.tag && !(p.tags || []).includes(filter.tag)) return false
      if (filter.price && p.price_level !== +filter.price) return false
      if (filter.status === 'want' && st.eaten) return false
      if (filter.status === 'eaten' && !st.eaten) return false
      if (['good', 'ok', 'bad'].includes(filter.status) && st.verdict !== filter.status) return false
      if (q && ![p.name, p.address, p.note, ...(p.tags || []), ...(p.must_try || []), ...(p.avoid || [])].join(' ').toLowerCase().includes(q)) return false
      return true
    })
  }, [places, filter])

  const selected = places.find(p => p.id === selectedId)

  if (user === undefined) return <div className="splash">🍜</div>
  if (!user) return <Login onDone={loadUser} />

  const save = async p => {
    try { await api.savePlace({ ...p, group_id: groupId }); setEditing(null); await loadGroupData(); flash('已儲存') }
    catch (e) { flash('儲存失敗：' + e.message) }
  }

  return (
    <div className="app">
      <header className="topbar">
        <select className="group-select" value={groupId || ''} onChange={e => e.target.value === '__new' ? setTab('group') : setGroupId(e.target.value)}>
          {!groups.length && <option value="">還沒有群組</option>}
          {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          <option value="__new">＋ 建立或加入群組</option>
        </select>
        {api.mode === 'local' && <span className="badge">試玩模式</span>}
      </header>

      {tab !== 'group' && group && (
        <Filters filter={filter} setFilter={setFilter} categories={categories} tags={allTags} count={filtered.length} total={places.length} />
      )}

      <main className="content">
        {tab === 'group' || !group ? (
          <GroupPage user={user} group={group} groups={groups} members={members} categories={categories}
            onChanged={async gid => { const gs = await loadGroups(); if (gid !== undefined) setGroupId(gid ?? gs[0]?.id ?? null); await loadGroupData() }}
            onSelect={id => { setGroupId(id); setTab('map') }} onUser={loadUser} flash={flash} />
        ) : tab === 'map' ? (
          <MapView places={filtered} catMap={catMap} onSelect={p => setSelectedId(p.id)} />
        ) : (
          <ListView places={filtered} catMap={catMap} onSelect={p => setSelectedId(p.id)} />
        )}
      </main>

      {group && tab !== 'group' && (
        <button className="fab" onClick={() => setEditing({})} aria-label="新增地點">＋</button>
      )}

      <nav className="tabbar">
        <button className={tab === 'map' ? 'on' : ''} onClick={() => setTab('map')}><span>🗺️</span>地圖</button>
        <button className={tab === 'list' ? 'on' : ''} onClick={() => setTab('list')}><span>📋</span>清單</button>
        <button className={tab === 'group' ? 'on' : ''} onClick={() => setTab('group')}><span>👥</span>群組</button>
      </nav>

      {selected && !editing && (
        <PlaceDetail place={selected} cat={catMap[selected.category_id]} user={user} isAdmin={group?.role === 'admin'} memberName={memberName}
          onClose={() => setSelectedId(null)} onEdit={() => setEditing(selected)}
          onChanged={loadGroupData} flash={flash} />
      )}
      {editing && (
        <PlaceForm initial={editing} categories={categories} tags={allTags} groupId={groupId}
          onCancel={() => setEditing(null)} onSave={save}
          onAddCategory={async (name, emoji) => { const c = await api.addCategory(groupId, name, emoji); await loadGroupData(); return c }} />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

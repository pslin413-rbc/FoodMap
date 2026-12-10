import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { api } from '../api'
import { inviteLink } from '../utils'
import { THEMES, applyTheme, savedTheme } from '../theme'

export default function GroupPage({ user, group, groups, members, categories, onChanged, onSelect, onUser, flash }) {
  const [newName, setNewName] = useState('')
  const [code, setCode] = useState('')
  const [showQR, setShowQR] = useState(false)
  const [catName, setCatName] = useState('')
  const [catEmoji, setCatEmoji] = useState('🍽️')
  const [nick, setNick] = useState(user.display_name)
  const [theme, setTheme] = useState(savedTheme)
  const isAdmin = group?.role === 'admin'

  const run = fn => async e => { e?.preventDefault?.(); try { await fn() } catch (err) { flash(err.message) } }

  const create = run(async () => {
    if (!newName.trim()) return
    const g = await api.createGroup(newName.trim()); setNewName('')
    await onChanged(g.id); onSelect(g.id); flash(`已建立「${g.name}」`)
  })
  const join = run(async () => {
    const c = (code.match(/join\/([\w-]+)/)?.[1] || code).trim()
    if (!c) return
    const g = await api.joinGroup(c); setCode('')
    await onChanged(g.id); onSelect(g.id); flash(`已加入「${g.name}」`)
  })
  const link = group && inviteLink(group.invite_code)
  const share = run(async () => {
    if (navigator.share) await navigator.share({ title: `加入「${group.name}」美食地圖`, url: link }).catch(() => {})
    else { await navigator.clipboard.writeText(link); flash('已複製邀請連結') }
  })
  const copy = run(async () => { await navigator.clipboard.writeText(link); flash('已複製邀請連結') })
  const reset = run(async () => {
    if (!confirm('重設後舊的邀請連結會失效，確定嗎？')) return
    await api.resetInvite(group.id); await onChanged(); flash('已產生新的邀請連結')
  })
  const rename = run(async () => {
    const n = prompt('群組名稱', group.name); if (!n?.trim()) return
    await api.renameGroup(group.id, n.trim()); await onChanged()
  })
  const leave = run(async () => {
    if (!confirm(`確定要離開「${group.name}」嗎？`)) return
    await api.leaveGroup(group.id); await onChanged(null)
  })
  const del = run(async () => {
    if (!confirm(`刪除「${group.name}」會一併刪除所有收藏，確定嗎？`)) return
    await api.deleteGroup(group.id); await onChanged(null)
  })
  const kick = m => run(async () => {
    if (!confirm(`把 ${m.display_name} 移出群組？`)) return
    await api.removeMember(group.id, m.user_id); await onChanged()
  })
  const addCat = run(async () => {
    if (!catName.trim()) return
    await api.addCategory(group.id, catName.trim(), catEmoji || '🍽️'); setCatName(''); await onChanged(); flash('已新增分類')
  })
  const saveNick = run(async () => { await api.updateProfile(nick.trim()); await onUser(); await onChanged(); flash('已更新暱稱') })

  return (
    <div className="page">
      {group && (
        <section className="card">
          <div className="row between">
            <h2>{group.name}</h2>
            {isAdmin && <button className="btn small ghost" onClick={rename}>改名</button>}
          </div>
          <h3>邀請朋友</h3>
          <div className="row wrap">
            <button className="btn" onClick={share}>分享邀請連結</button>
            <button className="btn ghost" onClick={copy}>複製</button>
            <button className="btn ghost" onClick={() => setShowQR(s => !s)}>{showQR ? '收起' : 'QR Code'}</button>
          </div>
          {showQR && <div className="qr"><QRCodeSVG value={link} size={200} /><p className="muted small">讓朋友用手機相機掃描</p></div>}
          {isAdmin && <button className="link" onClick={reset}>重設邀請連結</button>}

          <h3>成員（{members.length}）</h3>
          <ul className="members">
            {members.map(m => (
              <li key={m.user_id}>
                <span>{m.user_id === user.id ? `${m.display_name}（我）` : m.display_name}</span>
                <span className="muted small">{m.role === 'admin' ? '管理者' : '成員'}</span>
                {isAdmin && m.user_id !== user.id && <button className="link danger" onClick={kick(m)}>移除</button>}
              </li>
            ))}
          </ul>

          <h3>自訂分類</h3>
          <div className="chips">
            {categories.filter(c => c.group_id).map(c => <span key={c.id} className="chip">{c.emoji} {c.name}</span>)}
            {!categories.some(c => c.group_id) && <span className="muted small">還沒有自訂分類，預設已有義大利麵、Pizza、漢堡、拉麵等</span>}
          </div>
          <form className="row" onSubmit={addCat}>
            <input className="emoji-input" value={catEmoji} onChange={e => setCatEmoji(e.target.value)} maxLength={4} />
            <input value={catName} onChange={e => setCatName(e.target.value)} placeholder="例如：牛肉麵" />
            <button className="btn small">新增</button>
          </form>

          <div className="row wrap danger-zone">
            <button className="btn small ghost" onClick={leave}>離開群組</button>
            {isAdmin && <button className="btn small danger" onClick={del}>刪除群組</button>}
          </div>
        </section>
      )}

      {groups.length > 1 && (
        <section className="card">
          <h3>我的群組</h3>
          <ul className="members">
            {groups.map(g => (
              <li key={g.id}>
                <button className="link" onClick={() => onSelect(g.id)}>{g.name}</button>
                {g.id === group?.id && <span className="muted small">目前</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h3>建立新群組</h3>
        <form className="row" onSubmit={create}>
          <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="例如：吃貨小隊、家人聚餐" />
          <button className="btn small">建立</button>
        </form>
        <h3>用邀請連結加入</h3>
        <form className="row" onSubmit={join}>
          <input value={code} onChange={e => setCode(e.target.value)} placeholder="貼上邀請連結或邀請碼" />
          <button className="btn small">加入</button>
        </form>
      </section>

      <section className="card">
        <h3>主題風格</h3>
        <div className="theme-grid">
          {THEMES.map(t => (
            <button key={t.id} className={'theme-opt' + (theme === t.id ? ' on' : '')} onClick={() => setTheme(applyTheme(t.id))}>
              <span className="swatch">{t.colors.map(c => <i key={c} style={{ background: c }} />)}</span>
              {t.name}
            </button>
          ))}
        </div>
        <p className="muted small">只會改變你這台裝置的顯示</p>
      </section>

      <section className="card">
        <h3>我的暱稱</h3>
        <form className="row" onSubmit={saveNick}>
          <input value={nick} onChange={e => setNick(e.target.value)} />
          <button className="btn small">儲存</button>
        </form>
        <p className="muted small">{user.email}</p>
        <button className="btn small ghost" onClick={async () => { await api.signOut(); location.reload() }}>
          {api.mode === 'local' ? '清除試玩資料' : '登出'}
        </button>
      </section>
    </div>
  )
}

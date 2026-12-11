import { useMemo, useState } from 'react'
import { api } from '../api'
import Photos from './Photos'
import { VERDICTS, PRICES, placeStatus, navUrl, openStatus } from '../utils'

const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }

export default function PlaceDetail({ place, cat, user, isAdmin, memberName, onClose, onEdit, onChanged, flash }) {
  const mine = place.reviews?.find(r => r.user_id === user.id)
  const others = (place.reviews || []).filter(r => r.user_id !== user.id)
  const st = placeStatus(place)
  const [editing, setEditing] = useState(false)
  const [showHours, setShowHours] = useState(false)
  const hours = useMemo(() => openStatus(place.opening_hours), [place.opening_hours])
  const [rv, setRv] = useState({ verdict: mine?.verdict || 'good', comment: mine?.comment || '', visited_at: mine?.visited_at || today() })

  const visits = [...(place.visits || [])].sort((a, b) => b.visited_at.localeCompare(a.visited_at))
  const myVisits = visits.filter(v => v.user_id === user.id)
  const [visitDate, setVisitDate] = useState(today())
  const [addingVisit, setAddingVisit] = useState(false)
  const [showVisits, setShowVisits] = useState(false)

  const saveReview = async () => {
    try {
      await api.saveReview(place, rv)
      if (!mine && !myVisits.length) await api.addVisit(place, rv.visited_at)
      setEditing(false); await onChanged(); flash('已記錄吃過')
    } catch (e) { flash(e.message) }
  }
  const addVisit = async () => {
    try { await api.addVisit(place, visitDate); setAddingVisit(false); await onChanged(); flash(`已記錄，你去過 ${myVisits.length + 1} 次了`) } catch (e) { flash(e.message) }
  }
  const deleteVisit = async v => {
    if (!confirm(`刪除 ${v.visited_at} 這次的紀錄？`)) return
    try { await api.deleteVisit(v.id); await onChanged() } catch (e) { flash(e.message) }
  }
  const removeReview = async () => {
    if (myVisits.length && !confirm('改回沒吃過會一併刪除你的造訪紀錄，確定嗎？')) return
    try {
      await api.deleteReview(place.id)
      for (const v of myVisits) await api.deleteVisit(v.id)
      setEditing(false); await onChanged()
    } catch (e) { flash(e.message) }
  }
  const voters = (place.votes || []).map(v => v.user_id)
  const voted = voters.includes(user.id)
  const toggleVote = async () => {
    try { await api.setVote(place, !voted); await onChanged() } catch (e) { flash(e.message) }
  }
  const remove = async () => {
    if (!confirm(`刪除「${place.name}」？`)) return
    try { await api.deletePlace(place.id); onClose(); await onChanged(); flash('已刪除') } catch (e) { flash(e.message) }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()}>
        <div className="sheet-head">
          <button className="link" onClick={onClose}>關閉</button>
          <b />
          <button className="link strong" onClick={onEdit}>編輯</button>
        </div>
        <div className="sheet-body">
          <div className="detail-title">
            <span className="big-emoji">{cat?.emoji || '🍽️'}</span>
            <div>
              <h2>{place.name}</h2>
              <div className="muted small">{[cat?.name || '未分類', PRICES[place.price_level] && `${PRICES[place.price_level].label}（${PRICES[place.price_level].hint}）`].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          <div className="row wrap">
            {st.eaten
              ? <span className="status" style={{ background: VERDICTS[st.verdict].color }}>{VERDICTS[st.verdict].emoji} 吃過・{VERDICTS[st.verdict].label}</span>
              : <span className="status want">還沒吃過</span>}
            {st.eaten && <span className="muted small">😋 {st.counts.good}　😐 {st.counts.ok}　👎 {st.counts.bad}</span>}
            {!!visits.length && <span className="muted small">・大家共去過 {visits.length} 次</span>}
          </div>
          {place.address && <p>📍 {place.address}</p>}
          {(hours || place.google_rating) && (
            <div className="hours">
              {hours && <button className={'link hours-status ' + (hours.open ? 'open' : 'closed')} onClick={() => setShowHours(s => !s)}>🕒 {hours.text} {showHours ? '▴' : '▾'}</button>}
              {place.google_rating && <span className="muted small">Google ⭐ {place.google_rating}</span>}
            </div>
          )}
          {showHours && !!place.opening_hours?.weekday?.length && (
            <ul className="week">{place.opening_hours.weekday.map(d => <li key={d}>{d}</li>)}</ul>
          )}
          {!!place.tags?.length && <div className="chips">{place.tags.map(t => <span key={t} className="chip">#{t}</span>)}</div>}
          {!!place.must_try?.length && (
            <div className="dish good"><b>👍 必點</b><div className="chips">{place.must_try.map(t => <span key={t} className="chip on good">{t}</span>)}</div></div>
          )}
          {!!place.avoid?.length && (
            <div className="dish bad"><b>💣 雷品項</b><div className="chips">{place.avoid.map(t => <span key={t} className="chip on bad">{t}</span>)}</div></div>
          )}
          {place.note && <div className="note">{place.note}</div>}

          {!st.eaten && (
            <div className="vote-box">
              <button className={'btn vote' + (voted ? ' on' : '')} onClick={toggleVote}>🙋 {voted ? '我想吃！' : '我也想吃'}<b>{voters.length}</b></button>
              {!!voters.length && <span className="muted small">{voters.map(u => memberName[u] || '成員').join('、')} 想吃</span>}
            </div>
          )}

          <div className="row wrap">
            <a className="btn" href={navUrl(place)} target="_blank" rel="noreferrer">🧭 導航</a>
            {place.url && <a className="btn ghost" href={place.url} target="_blank" rel="noreferrer">🔗 開啟連結</a>}
          </div>

          <h3>我的評價</h3>
          {mine && !editing ? (
            <div className="review mine">
              <div className="row between">
                <b style={{ color: VERDICTS[mine.verdict].color }}>{VERDICTS[mine.verdict].emoji} {VERDICTS[mine.verdict].label}</b>
                <span className="muted small">我去過 <b className="visit-count">{myVisits.length || 1}</b> 次</span>
              </div>
              {mine.comment && <p>{mine.comment}</p>}
              {addingVisit ? (
                <div className="row visit-add">
                  <input type="date" value={visitDate} onChange={e => setVisitDate(e.target.value)} />
                  <button className="btn small" onClick={addVisit}>記錄</button>
                  <button className="link" onClick={() => setAddingVisit(false)}>取消</button>
                </div>
              ) : (
                <div className="row between">
                  <button className="btn small ghost" onClick={() => { setVisitDate(today()); setAddingVisit(true) }}>＋ 又去了一次</button>
                  <button className="link" onClick={() => setEditing(true)}>修改評價</button>
                </div>
              )}
            </div>
          ) : editing || !mine ? (
            editing ? (
              <div className="review-form">
                <div className="verdicts">
                  {Object.entries(VERDICTS).map(([k, v]) => (
                    <button key={k} className={'verdict' + (rv.verdict === k ? ' on' : '')} style={{ '--c': v.color }}
                      onClick={() => setRv(r => ({ ...r, verdict: k }))}><span>{v.emoji}</span>{v.label}</button>
                  ))}
                </div>
                <textarea rows={2} value={rv.comment} onChange={e => setRv(r => ({ ...r, comment: e.target.value }))} placeholder="必點、雷品項、心得…" />
                {!mine && (<>
                  <label>吃的日期</label>
                  <input type="date" value={rv.visited_at} onChange={e => setRv(r => ({ ...r, visited_at: e.target.value }))} />
                </>)}
                <div className="row">
                  <button className="btn" onClick={saveReview}>儲存</button>
                  <button className="btn ghost" onClick={() => setEditing(false)}>取消</button>
                  {mine && <button className="link danger" onClick={removeReview}>改回沒吃過</button>}
                </div>
              </div>
            ) : (
              <button className="btn big" onClick={() => setEditing(true)}>✅ 我吃過了！</button>
            )
          ) : null}

          <Photos place={place} user={user} isAdmin={isAdmin} memberName={memberName} onChanged={onChanged} flash={flash} />

          {!!others.length && <h3>大家的評價</h3>}
          {others.map(r => (
            <div key={r.user_id} className="review">
              <div className="row between">
                <span><b>{memberName[r.user_id] || '成員'}</b>　<span style={{ color: VERDICTS[r.verdict].color }}>{VERDICTS[r.verdict].emoji} {VERDICTS[r.verdict].label}</span></span>
                <span className="muted small">{r.visited_at}</span>
              </div>
              {r.comment && <p>{r.comment}</p>}
            </div>
          ))}

          {!!visits.length && (
            <>
              <button className="link visits-toggle" onClick={() => setShowVisits(x => !x)}>
                📅 造訪紀錄（共 {visits.length} 次）{showVisits ? '▴' : '▾'}
              </button>
              {showVisits && (
                <ul className="visits">
                  {visits.map(v => (
                    <li key={v.id}>
                      <span>{v.visited_at}</span>
                      <span className="muted">{memberName[v.user_id] || '成員'}</span>
                      {v.user_id === user.id && <button className="link danger" onClick={() => deleteVisit(v)}>刪除</button>}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          <p className="muted small">由 {memberName[place.created_by] || '成員'} 新增</p>
          <button className="link danger" onClick={remove}>刪除這個地點</button>
        </div>
      </div>
    </div>
  )
}

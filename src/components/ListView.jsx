import { useMemo, useState } from 'react'
import { placeStatus, VERDICTS, PRICES, distanceKm, fmtDist, getPosition, openStatus } from '../utils'

export default function ListView({ places, catMap, onSelect }) {
  const [sort, setSort] = useState('new')
  const [me, setMe] = useState(null)
  const [pick, setPick] = useState(null)

  const sorted = useMemo(() => {
    const arr = places.map(p => ({ p, d: me && p.lat != null ? distanceKm(me, p) : null }))
    if (sort === 'near') arr.sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9))
    if (sort === 'visits') arr.sort((a, b) => (b.p.visits?.length || 0) - (a.p.visits?.length || 0))
    if (sort === 'votes') arr.sort((a, b) => (b.p.votes?.length || 0) - (a.p.votes?.length || 0))
    if (sort === 'name') arr.sort((a, b) => a.p.name.localeCompare(b.p.name, 'zh-Hant'))
    return arr
  }, [places, sort, me])

  const chooseNear = async () => {
    try { setMe(await getPosition()); setSort('near') } catch (e) { alert(e.message) }
  }
  const random = () => {
    if (!places.length) return
    let next
    do { next = places[Math.floor(Math.random() * places.length)] } while (places.length > 1 && next.id === pick?.id)
    setPick(next)
  }

  return (
    <div className="page list">
      <div className="row between">
        <div className="row">
          <button className={'pill' + (sort === 'new' ? ' on' : '')} onClick={() => setSort('new')}>最新</button>
          <button className={'pill' + (sort === 'near' ? ' on' : '')} onClick={chooseNear}>離我最近</button>
          <button className={'pill' + (sort === 'votes' ? ' on' : '')} onClick={() => setSort('votes')}>最多人想吃</button>
          <button className={'pill' + (sort === 'visits' ? ' on' : '')} onClick={() => setSort('visits')}>最常去</button>
          <button className={'pill' + (sort === 'name' ? ' on' : '')} onClick={() => setSort('name')}>店名</button>
        </div>
        <button className="pill accent" onClick={random}>🎲 今天吃什麼</button>
      </div>

      {pick && (
        <div className="card pick" onClick={() => onSelect(pick)}>
          <span className="muted small">就決定是你了！（點我看詳情，再按一次骰子換一家）</span>
          <b>{catMap[pick.category_id]?.emoji} {pick.name}</b>
        </div>
      )}

      {!sorted.length && <p className="empty">還沒有符合的地點，按右下角 ＋ 新增第一家吧！</p>}
      {sorted.map(({ p, d }) => {
        const st = placeStatus(p), cat = catMap[p.category_id]
        return (
          <div key={p.id} className="item" onClick={() => onSelect(p)}>
            <div className="item-icon">{cat?.emoji || '🍽️'}</div>
            <div className="item-body">
              <div className="row between">
                <b>{p.name}</b>
                {st.eaten
                  ? <span className="status" style={{ background: VERDICTS[st.verdict].color }}>{VERDICTS[st.verdict].emoji} {VERDICTS[st.verdict].label}</span>
                  : <span className="status want">想吃</span>}
              </div>
              <div className="muted small">{[!!p.visits?.length && `去過 ${p.visits.length} 次`, !!p.votes?.length && `🙋 ${p.votes.length}`, !!p.place_photos?.length && `📷 ${p.place_photos.length}`, cat?.name, PRICES[p.price_level]?.label, d != null && fmtDist(d), p.address].filter(Boolean).join(' · ')}</div>
              {!!p.tags?.length && <div className="chips">{p.tags.map(t => <span key={t} className="chip">#{t}</span>)}</div>}
              {(() => { const h = openStatus(p.opening_hours); return h && <div className={'small hours-status ' + (h.open ? 'open' : 'closed')}>🕒 {h.text}</div> })()}
              {!!p.must_try?.length && <div className="note-preview">👍 {p.must_try.join('、')}</div>}
              {p.note && <div className="note-preview">{p.note}</div>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet'
import { getPosition, parseGoogleMapsUrl, guessCategory } from '../utils'
import { api } from '../api'
import { pinIcon } from './MapView'
import ChipInput from './ChipInput'
import { PRICES } from '../utils'

const TAIPEI = { lat: 25.0418, lng: 121.5440 }

function Picker({ pos, setPos }) {
  useMapEvents({ click: e => setPos({ lat: e.latlng.lat, lng: e.latlng.lng }) })
  return pos ? <Marker position={[pos.lat, pos.lng]} icon={pinIcon('📌', '#ff6b35')} draggable
    eventHandlers={{ dragend: e => { const l = e.target.getLatLng(); setPos({ lat: l.lat, lng: l.lng }) } }} /> : null
}
function Recenter({ pos }) {
  const map = useMap()
  const key = pos ? pos.lat.toFixed(5) + ',' + pos.lng.toFixed(5) : ''
  useEffect(() => {
    if (pos && !map.getBounds().pad(-0.2).contains([pos.lat, pos.lng])) map.setView([pos.lat, pos.lng], Math.max(map.getZoom(), 16))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return null
}

export default function PlaceForm({ initial, categories, tags: allTags, onCancel, onSave, onAddCategory }) {
  const [f, setF] = useState({ name: '', address: '', lat: null, lng: null, category_id: '', tags: [], must_try: [], avoid: [], price_level: null, note: '', url: '', ...initial })
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [searchNote, setSearchNote] = useState('')
  const [tagInput, setTagInput] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setF(x => ({ ...x, [k]: v }))
  const pos = f.lat != null ? { lat: f.lat, lng: f.lng } : null
  const setPos = p => setF(x => ({ ...x, lat: p.lat, lng: p.lng }))

  const search = async () => {
    const text = q.trim(); if (!text) return
    setErr('')
    const g = parseGoogleMapsUrl(text)
    if (g) {
      setF(x => ({ ...x, name: x.name || g.name || '', url: x.url || text, ...(g.lat != null ? { lat: g.lat, lng: g.lng } : {}) }))
      if (g.lat == null) setErr('這個連結沒有座標，請在下方地圖點選位置')
      setQ(''); return
    }
    if (/^https?:\/\//.test(text)) { setErr('短網址抓不到位置：請先在瀏覽器打開它，再複製網址列的完整網址；或直接搜尋店名'); return }
    setSearching(true)
    try {
      const { results: r, reason } = await api.searchPlaces(text, pos)
      setResults(r)
      if (!r.length) setErr('找不到，換個關鍵字或直接在地圖上點')
      setSearchNote(reason ? `⚠️ Google 搜尋沒成功（${reason}），下面是 OpenStreetMap 的結果` : '')
    }
    catch (e) { setErr(e.message) } finally { setSearching(false) }
  }
  const choose = r => {
    setF(x => ({
      ...x, name: x.name || r.name, address: r.address, lat: r.lat, lng: r.lng,
      ...(r.google_place_id ? {
        google_place_id: r.google_place_id, google_rating: r.google_rating, opening_hours: r.opening_hours,
        price_level: x.price_level || r.price_level || null, url: x.url || r.url,
        category_id: x.category_id || guessCategory(`${r.name} ${r.type}`, categories)
      } : {})
    }))
    setResults([]); setQ('')
  }
  const here = async () => { try { setPos(await getPosition()) } catch (e) { setErr(e.message) } }

  const addTag = t => {
    t = t.trim().replace(/^#/, '')
    if (t && !f.tags.includes(t)) set('tags', [...f.tags, t])
    setTagInput('')
  }
  const newCategory = async () => {
    const name = prompt('新分類名稱（例如：牛肉麵）'); if (!name?.trim()) return
    const emoji = prompt('代表圖示（一個 emoji）', '🍽️') || '🍽️'
    try { const c = await onAddCategory(name.trim(), emoji.trim()); set('category_id', c.id) } catch (e) { setErr(e.message) }
  }
  const submit = async e => {
    e.preventDefault()
    if (!f.name.trim()) return setErr('請填店名')
    if (tagInput.trim()) f.tags = [...new Set([...f.tags, tagInput.trim()])]
    setBusy(true)
    await onSave({ ...f, name: f.name.trim(), category_id: f.category_id || null })
    setBusy(false)
  }

  return (
    <div className="sheet-backdrop" onClick={onCancel}>
      <form className="sheet" onClick={e => e.stopPropagation()} onSubmit={submit}>
        <div className="sheet-head">
          <button type="button" className="link" onClick={onCancel}>取消</button>
          <b>{f.id ? '編輯地點' : '新增地點'}</b>
          <button className="link strong" disabled={busy}>儲存</button>
        </div>
        <div className="sheet-body">
          <label>找地點</label>
          <div className="row">
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="搜尋店名/地址，或貼上 Google Maps 連結"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); search() } }} />
            <button type="button" className="btn small" onClick={search} disabled={searching}>{searching ? '…' : '搜尋'}</button>
          </div>
          {searchNote && <p className="error small">{searchNote}</p>}
          {!!results.length && (
            <ul className="results">
              {results.map((r, i) => (
                <li key={i} onClick={() => choose(r)}>
                  <b>{r.name}</b>
                  {(r.google_rating || r.type) && <span className="small">{[r.google_rating && `⭐ ${r.google_rating}${r.google_rating_count ? `（${r.google_rating_count}）` : ''}`, r.type].filter(Boolean).join(' · ')}</span>}
                  <span className="muted small">{r.address}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="picker">
            <MapContainer center={pos ? [pos.lat, pos.lng] : [TAIPEI.lat, TAIPEI.lng]} zoom={pos ? 16 : 13} className="picker-map">
              <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              <Picker pos={pos} setPos={setPos} />
              <Recenter pos={pos} />
            </MapContainer>
            <button type="button" className="map-btn" onClick={here}>📍</button>
          </div>
          <p className="muted small">{pos ? '可拖曳圖釘微調位置' : '點地圖放上圖釘，或按 📍 用目前位置'}</p>

          <label>店名 *</label>
          <input value={f.name} onChange={e => set('name', e.target.value)} required />
          <label>地址</label>
          <input value={f.address} onChange={e => set('address', e.target.value)} />

          <label>分類</label>
          <div className="cat-grid">
            {categories.map(c => (
              <button type="button" key={c.id} className={'cat' + (f.category_id === c.id ? ' on' : '')}
                onClick={() => set('category_id', f.category_id === c.id ? '' : c.id)}>
                <span>{c.emoji}</span>{c.name}
              </button>
            ))}
            <button type="button" className="cat add" onClick={newCategory}><span>＋</span>新增</button>
          </div>

          <label>標籤</label>
          <div className="chips">
            {f.tags.map(t => <span key={t} className="chip on" onClick={() => set('tags', f.tags.filter(x => x !== t))}>#{t} ✕</span>)}
          </div>
          <input value={tagInput} onChange={e => setTagInput(e.target.value)} placeholder="輸入後按 Enter，例如：約會、平價、要排隊"
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(tagInput) } }} />
          {!!allTags.filter(t => !f.tags.includes(t)).length && (
            <div className="chips">
              {allTags.filter(t => !f.tags.includes(t)).map(t => <span key={t} className="chip" onClick={() => addTag(t)}>+ {t}</span>)}
            </div>
          )}

          <label>價位（每人）</label>
          <div className="price-row">
            {Object.entries(PRICES).map(([k, v]) => (
              <button type="button" key={k} className={'price' + (f.price_level === +k ? ' on' : '')}
                onClick={() => set('price_level', f.price_level === +k ? null : +k)}>
                <b>{v.label}</b><span>{v.hint}</span>
              </button>
            ))}
          </div>

          <label>👍 必點</label>
          <ChipInput value={f.must_try || []} onChange={v => set('must_try', v)} placeholder="輸入品項後按 Enter，例如：青醬蛤蜊麵" tone="good" />
          <label>💣 雷品項</label>
          <ChipInput value={f.avoid || []} onChange={v => set('avoid', v)} placeholder="不推薦的品項" tone="bad" />

          <label>備註</label>
          <textarea rows={3} value={f.note} onChange={e => set('note', e.target.value)} placeholder="必點、營業時間、要訂位…" />
          <label>連結</label>
          <input value={f.url} onChange={e => set('url', e.target.value)} placeholder="Google Maps、IG、官網" />
          {err && <p className="error">{err}</p>}
        </div>
      </form>
    </div>
  )
}

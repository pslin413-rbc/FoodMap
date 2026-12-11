import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { compressImage } from '../utils'

export default function Photos({ place, user, isAdmin, memberName, onChanged, flash }) {
  const photos = [...(place.place_photos || [])].sort((a, b) => b.created_at.localeCompare(a.created_at))
  const [urls, setUrls] = useState({})
  const [busy, setBusy] = useState(0)
  const [view, setView] = useState(null)
  const input = useRef()
  const key = photos.map(p => p.path).join('|')

  useEffect(() => {
    const need = photos.map(p => p.path).filter(p => !urls[p])
    if (need.length) api.photoUrls(need).then(u => setUrls(x => ({ ...x, ...u }))).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const upload = async e => {
    const files = [...e.target.files]; e.target.value = ''
    if (!files.length) return
    setBusy(files.length)
    let ok = 0
    for (const f of files) {
      try { await api.uploadPhoto(place, await compressImage(f)); ok++ } catch (err) { flash('上傳失敗：' + err.message) }
      setBusy(n => n - 1)
    }
    await onChanged()
    if (ok) flash(`已上傳 ${ok} 張照片`)
  }
  const remove = async p => {
    if (!confirm('刪除這張照片？')) return
    try { await api.deletePhoto(p); setView(null); await onChanged() } catch (err) { flash(err.message) }
  }

  return (
    <>
      <div className="row between"><h3>照片{photos.length ? `（${photos.length}）` : ''}</h3>
        <button className="link" onClick={() => input.current.click()} disabled={!!busy}>{busy ? `上傳中…（剩 ${busy} 張）` : '＋ 加照片'}</button>
      </div>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={upload} />
      {photos.length ? (
        <div className="photo-strip">
          {photos.map(p => (
            <button key={p.id} className="thumb" onClick={() => setView(p)} style={urls[p.path] ? { backgroundImage: `url("${urls[p.path]}")` } : undefined} aria-label="看照片" />
          ))}
        </div>
      ) : <p className="muted small">還沒有照片，拍張菜色或菜單吧！</p>}

      {view && (
        <div className="viewer" onClick={() => setView(null)}>
          {urls[view.path] && <img src={urls[view.path]} alt="" />}
          <div className="viewer-bar" onClick={e => e.stopPropagation()}>
            <span className="small">{memberName[view.user_id] || '成員'}・{view.created_at.slice(0, 10)}</span>
            <span className="row">
              {(view.user_id === user.id || isAdmin) && <button className="link danger" onClick={() => remove(view)}>刪除</button>}
              <button className="link" onClick={() => setView(null)}>關閉</button>
            </span>
          </div>
        </div>
      )}
    </>
  )
}

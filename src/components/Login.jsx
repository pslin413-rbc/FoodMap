import { useState } from 'react'
import { api } from '../api'

export default function Login({ onDone }) {
  const local = api.mode === 'local'
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')

  const submit = async e => {
    e.preventDefault()
    setBusy(true); setErr(''); setInfo('')
    try {
      if (local) { await api.signIn(name.trim()); return onDone() }
      if (mode === 'login') { await api.signIn(email.trim(), password); return onDone() }
      const r = await api.signUp(email.trim(), password, name.trim())
      if (r.needConfirm) { setInfo('註冊成功！請到信箱點開確認信的連結，再回到這裡登入。'); setMode('login') }
      else onDone()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <div className="login">
      <div className="login-logo">🍜</div>
      <h1>美食地圖</h1>
      <p className="muted">和朋友一起收藏想吃、吃過的餐廳</p>
      <form className="card" onSubmit={submit}>
        {!local && (
          <div className="row tabs-2">
            <button type="button" className={'pill' + (mode === 'login' ? ' on' : '')} onClick={() => setMode('login')}>登入</button>
            <button type="button" className={'pill' + (mode === 'signup' ? ' on' : '')} onClick={() => setMode('signup')}>註冊</button>
          </div>
        )}
        {(local || mode === 'signup') && (<>
          <label>暱稱</label>
          <input required={local} value={name} onChange={e => setName(e.target.value)} placeholder="例如：小明" autoFocus={local} />
        </>)}
        {!local && (<>
          <label>Email</label>
          <input type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
          <label>密碼</label>
          <input type="password" required minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password} onChange={e => setPassword(e.target.value)} placeholder="至少 6 個字" />
        </>)}
        <button className="btn" disabled={busy}>{local ? '開始使用' : mode === 'login' ? '登入' : '註冊'}</button>
        {local && <p className="muted small">目前是試玩模式，資料只存在這台裝置。設定雲端資料庫後就能和朋友同步。</p>}
        {info && <p className="small">{info}</p>}
        {err && <p className="error">{err}</p>}
      </form>
    </div>
  )
}

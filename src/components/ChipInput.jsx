import { useState } from 'react'

// 輸入後按 Enter 變成一顆顆的標籤；點標籤可刪除
export default function ChipInput({ value, onChange, placeholder, suggestions = [], prefix = '', tone = '' }) {
  const [text, setText] = useState('')
  const add = t => {
    t = t.trim().replace(/^#/, '')
    if (t && !value.includes(t)) onChange([...value, t])
    setText('')
  }
  const rest = suggestions.filter(t => !value.includes(t))
  return (
    <>
      {!!value.length && (
        <div className="chips">
          {value.map(t => <span key={t} className={'chip on ' + tone} onClick={() => onChange(value.filter(x => x !== t))}>{prefix}{t} ✕</span>)}
        </div>
      )}
      <input value={text} onChange={e => setText(e.target.value)} placeholder={placeholder}
        onBlur={() => text.trim() && add(text)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ',' || e.key === '，') { e.preventDefault(); add(text) } }} />
      {!!rest.length && <div className="chips">{rest.map(t => <span key={t} className="chip" onClick={() => add(t)}>+ {t}</span>)}</div>}
    </>
  )
}

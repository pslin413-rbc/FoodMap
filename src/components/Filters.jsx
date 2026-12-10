import { PRICES } from '../utils'

const STATUS = [['all', '全部'], ['want', '想吃'], ['eaten', '吃過'], ['good', '😋 好吃'], ['ok', '😐 普通'], ['bad', '👎 不好吃']]

export default function Filters({ filter, setFilter, categories, tags, count, total }) {
  const set = (k, v) => setFilter(f => ({ ...f, [k]: v }))
  const active = filter.category || filter.tag || filter.price || filter.status !== 'all' || filter.q
  return (
    <div className="filters">
      <input className="search" type="search" value={filter.q} onChange={e => set('q', e.target.value)} placeholder="🔍 搜尋店名、地址、備註、標籤" />
      <div className="filter-row">
        {STATUS.map(([k, l]) => (
          <button key={k} className={'pill' + (filter.status === k ? ' on' : '')} onClick={() => set('status', k)}>{l}</button>
        ))}
      </div>
      <div className="filter-row">
        <select value={filter.category} onChange={e => set('category', e.target.value)} className={filter.category ? 'on' : ''}>
          <option value="">所有分類</option>
          {categories.map(c => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
        </select>
        <select value={filter.tag} onChange={e => set('tag', e.target.value)} className={filter.tag ? 'on' : ''}>
          <option value="">所有標籤</option>
          {tags.map(t => <option key={t} value={t}>#{t}</option>)}
        </select>
        <select value={filter.price} onChange={e => set('price', e.target.value)} className={filter.price ? 'on' : ''}>
          <option value="">所有價位</option>
          {Object.entries(PRICES).map(([k, v]) => <option key={k} value={k}>{v.label} {v.hint}</option>)}
        </select>
        {active && <button className="pill" onClick={() => setFilter({ q: '', category: '', tag: '', price: '', status: 'all' })}>清除</button>}
        <span className="muted small count">{count}/{total}</span>
      </div>
    </div>
  )
}

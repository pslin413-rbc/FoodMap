export const THEMES = [
  { id: 'orange', name: '活力橘', colors: ['#ff6b35', '#fff0e8', '#fff8f3'] },
  { id: 'matcha', name: '抹茶綠', colors: ['#4f8a3c', '#eaf3e4', '#f6f8f1'] },
  { id: 'navy', name: '海軍藍', colors: ['#1f4e8c', '#e6eef9', '#f3f6fa'] },
  { id: 'sakura', name: '櫻花粉', colors: ['#e0607e', '#fde9ee', '#fff6f8'] },
  { id: 'grape', name: '葡萄紫', colors: ['#7b4fc9', '#f0e9fb', '#f8f5fd'] },
  { id: 'mono', name: '極簡黑白', colors: ['#222222', '#ececec', '#f7f7f5'] },
  { id: 'dark', name: '深色模式', colors: ['#ff8a5c', '#1e1e1e', '#121212'] }
]

export function applyTheme(id) {
  const t = THEMES.find(x => x.id === id) || THEMES[0]
  if (t.id === 'orange') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = t.id
  const bar = t.id === 'dark' ? '#1e1e1e' : t.colors[0]
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar)
  document.documentElement.style.background = document.body.style.background = t.id === 'dark' ? '#121212' : t.colors[2]
  localStorage.setItem('foodmap-theme', t.id)
  return t.id
}

export const savedTheme = () => localStorage.getItem('foodmap-theme') || 'dark'

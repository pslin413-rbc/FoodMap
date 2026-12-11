export const VERDICTS = {
  good: { label: '好吃', emoji: '😋', color: '#2a9d5c' },
  ok: { label: '普通', emoji: '😐', color: '#e0a100' },
  bad: { label: '不好吃', emoji: '👎', color: '#d64545' }
}

// 地點的整體狀態：還沒人吃過 → want；吃過 → 多數決的評價
export function placeStatus(p) {
  const rs = p.reviews || []
  if (!rs.length) return { eaten: false, verdict: null, counts: { good: 0, ok: 0, bad: 0 } }
  const counts = { good: 0, ok: 0, bad: 0 }
  rs.forEach(r => counts[r.verdict]++)
  const verdict = ['good', 'ok', 'bad'].reduce((a, b) => (counts[b] > counts[a] ? b : a), 'good')
  return { eaten: true, verdict, counts }
}

export function distanceKm(a, b) {
  const R = 6371, rad = x => (x * Math.PI) / 180
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export const fmtDist = km => (km < 1 ? Math.round(km * 1000) + ' 公尺' : km.toFixed(1) + ' 公里')

// 從 Google Maps 網址抓出店名與座標（完整網址才有，maps.app.goo.gl 短網址要先在瀏覽器打開一次）
export function parseGoogleMapsUrl(text) {
  const s = decodeURIComponent(text || '')
  let lat, lng, name
  let m = s.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || s.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ||
    s.match(/[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/)
  if (m) { lat = +m[1]; lng = +m[2] }
  const n = s.match(/\/place\/([^/@]+)/)
  if (n) name = n[1].replace(/\+/g, ' ')
  return lat != null || name ? { lat, lng, name } : null
}

// 用 OpenStreetMap 的免費地址搜尋
export async function geocode(q, near) {
  const params = new URLSearchParams({ q, format: 'json', limit: '6', 'accept-language': 'zh-TW', addressdetails: '0', countrycodes: 'tw' })
  if (near) params.set('viewbox', [near.lng - 0.3, near.lat + 0.3, near.lng + 0.3, near.lat - 0.3].join(','))
  const res = await fetch('https://nominatim.openstreetmap.org/search?' + params)
  if (!res.ok) throw new Error('搜尋失敗')
  const rows = await res.json()
  return rows.map(r => ({ name: r.name || r.display_name.split(',')[0], address: r.display_name, lat: +r.lat, lng: +r.lon }))
}

export function navUrl(p) {
  if (p.lat != null) return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + ' ' + p.address)}`
}

export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('這個瀏覽器不支援定位'))
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => reject(new Error('無法取得目前位置，請確認已允許定位')),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    )
  })
}

export const inviteLink = code => `${location.origin}${location.pathname}#/join/${code}`

export const PRICES = { 1: { label: '$', hint: '200 以下' }, 2: { label: '$$', hint: '200–500' }, 3: { label: '$$$', hint: '500–1000' }, 4: { label: '$$$$', hint: '1000 以上' } }

// 依 Google 的營業時段判斷現在有沒有開
export function openStatus(h, now = new Date()) {
  const periods = h?.periods
  if (!periods?.length) return null
  if (periods.length === 1 && !periods[0].close) return { open: true, text: '24 小時營業' }
  const W = 7 * 1440
  const m = now.getDay() * 1440 + now.getHours() * 60 + now.getMinutes()
  const toM = t => t.day * 1440 + t.hour * 60 + (t.minute || 0)
  let nextOpen = null
  for (const p of periods) {
    if (!p.open || !p.close) continue
    const o = toM(p.open)
    let c = toM(p.close); if (c <= o) c += W
    const mm = m < o ? m + W : m
    if ((m >= o && m < c) || (mm >= o && mm < c)) {
      const left = (m >= o ? c - m : c - mm)
      const ct = `${String(p.close.hour).padStart(2, '0')}:${String(p.close.minute || 0).padStart(2, '0')}`
      return { open: true, text: left <= 60 ? `營業中・${ct} 打烊（快關了）` : `營業中・${ct} 打烊` }
    }
    const until = (o - m + W) % W
    if (nextOpen == null || until < nextOpen.until) nextOpen = { until, p }
  }
  const todayHas = periods.some(p => p.open?.day === now.getDay())
  if (!nextOpen) return { open: false, text: '休息中' }
  const t = nextOpen.p.open
  const time = `${String(t.hour).padStart(2, '0')}:${String(t.minute || 0).padStart(2, '0')}`
  const days = ['日', '一', '二', '三', '四', '五', '六']
  const when = nextOpen.until < 1440 && t.day === now.getDay() ? `今天 ${time}` : `週${days[t.day]} ${time}`
  return { open: false, text: (todayHas ? '休息中' : '今天公休') + `・${when} 開門` }
}

const CAT_HINTS = [
  ['義大利麵', /義大利|pasta|義式/i], ['Pizza', /pizza|披薩|比薩/i], ['漢堡', /漢堡|burger/i], ['拉麵', /拉麵|ramen/i],
  ['壽司/日料', /壽司|日本|日式|丼|sushi|居酒屋|japanese/i], ['火鍋', /火鍋|鍋物|涮涮|麻辣鍋|hot ?pot/i],
  ['燒肉/燒烤', /燒肉|燒烤|烤肉|bbq|牛排|steak/i], ['早午餐', /早午餐|brunch|早餐/i], ['咖啡廳', /咖啡|cafe|coffee/i],
  ['甜點', /甜點|蛋糕|dessert|bakery|麵包|冰/i], ['飲料', /飲料|茶|tea|手搖|juice/i], ['韓式', /韓|korean/i],
  ['東南亞', /泰|越南|印度|南洋|thai|vietnam|indian/i], ['素食', /素食|蔬食|vegetarian|vegan/i], ['小吃', /小吃|麵線|滷肉飯|牛肉麵|夜市|餃|包子/i]
]
export function guessCategory(text, categories) {
  for (const [name, re] of CAT_HINTS) if (re.test(text)) return categories.find(c => c.name === name)?.id || ''
  return ''
}

// 上傳前把照片縮小成最長邊 1600px 的 JPEG，省流量也省空間
export async function compressImage(file, max = 1600, quality = 0.82) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null)
  const src = bmp || await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file) })
  const w = src.width, h = src.height, k = Math.min(1, max / Math.max(w, h))
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k)
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height)
  return new Promise(res => c.toBlob(res, 'image/jpeg', quality))
}

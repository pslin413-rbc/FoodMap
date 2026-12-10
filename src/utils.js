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
  const params = new URLSearchParams({ q, format: 'json', limit: '6', 'accept-language': 'zh-TW', addressdetails: '0' })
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

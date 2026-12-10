// Supabase Edge Function：代替網頁查 Google 地圖上的店家，API key 存在 Supabase 的 Secrets 裡不會外流
// 二選一設定 Secret：
//   SEARCHAPI_KEY          → 用 SearchApi.io 的 google_maps 搜尋
//   GOOGLE_PLACES_API_KEY  → 用 Google 官方 Places API (New)

import { createClient } from 'npm:@supabase/supabase-js@2'

const corsFor = (req: Request) => ({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': req.headers.get('Access-Control-Request-Headers') ||
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
})

type Time = { day: number; hour: number; minute: number }
type Period = { open: Time; close?: Time }
type Place = {
  google_place_id: string | null; name: string; address: string; lat?: number; lng?: number
  price_level: number | null; google_rating: number | null; google_rating_count: number | null
  type: string; url: string; opening_hours: { periods: Period[]; weekday: string[] } | null
}

// ---------- SearchApi.io ----------

const DAY_KEYS: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  '星期日': 0, '星期一': 1, '星期二': 2, '星期三': 3, '星期四': 4, '星期五': 5, '星期六': 6,
  '週日': 0, '週一': 1, '週二': 2, '週三': 3, '週四': 4, '週五': 5, '週六': 6
}
const DAY_NAMES = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

// 解析單一時間，例如 "11 AM"、"9:30 PM"、"下午9:00"、"21:30"、"中午12點"
function parseTime(s: string): { h: number; m: number; mer: 'am' | 'pm' | null } | null {
  s = s.trim().replace(/\s+/g, ' ')
  const mm = s.match(/(\d{1,2})(?:[:：點](\d{2}))?/)
  if (!mm) return null
  let mer: 'am' | 'pm' | null = null
  if (/pm|下午|晚上|傍晚/i.test(s)) mer = 'pm'
  else if (/am|上午|早上|凌晨|清晨/i.test(s)) mer = 'am'
  else if (/中午/.test(s)) mer = 'pm'
  return { h: +mm[1], m: mm[2] ? +mm[2] : 0, mer }
}
const to24 = (t: { h: number; mer: 'am' | 'pm' | null }) =>
  t.mer === 'pm' ? (t.h % 12) + 12 : t.mer === 'am' ? t.h % 12 : t.h

export function parseOpenHours(open: Record<string, string> | undefined): { periods: Period[]; weekday: string[] } | null {
  if (!open || typeof open !== 'object') return null
  const periods: Period[] = []
  const weekday: string[] = []
  const entries = Object.entries(open)
    .map(([k, v]) => [DAY_KEYS[k.toLowerCase().trim()], String(v)] as [number, string])
    .filter(([d]) => d !== undefined)
    .sort((a, b) => ((a[0] + 6) % 7) - ((b[0] + 6) % 7))
  if (!entries.length) return null
  for (const [day, text] of entries) {
    weekday.push(`${DAY_NAMES[day]}: ${text}`)
    if (/24\s*hours|24\s*小時/i.test(text)) {
      periods.push({ open: { day, hour: 0, minute: 0 }, close: { day: (day + 1) % 7, hour: 0, minute: 0 } })
      continue
    }
    if (/closed|休息|公休/i.test(text)) continue
    for (const range of text.split(/[,，、;]/)) {
      const parts = range.split(/\s*[–\-~〜至到]\s*/)
      if (parts.length < 2) continue
      const a = parseTime(parts[0]), b = parseTime(parts[1])
      if (!a || !b) continue
      if (!a.mer && b.mer && /AM|PM|上午|下午|晚上|凌晨|早上|中午/i.test(range)) {
        // "5–9 PM" 這種前半沒寫上下午：跟後半一樣，若會比結束晚就改成上午
        a.mer = b.mer
        if (to24(a) > to24(b)) a.mer = b.mer === 'pm' ? 'am' : 'pm'
      }
      const oh = to24(a), ch = to24(b)
      const closeDay = ch * 60 + b.m <= oh * 60 + a.m ? (day + 1) % 7 : day
      periods.push({ open: { day, hour: oh, minute: a.m }, close: { day: closeDay, hour: ch % 24, minute: b.m } })
    }
  }
  return { periods, weekday }
}

// "$$" → 2；"$200–400" / "NT$200-400" → 依每人金額換算
export function parsePrice(price?: string): number | null {
  if (!price) return null
  const nums = (price.replace(/,/g, '').match(/\d+/g) || []).map(Number)
  if (nums.length) {
    const avg = nums.length > 1 ? (nums[0] + nums[1]) / 2 : nums[0]
    return avg < 200 ? 1 : avg < 500 ? 2 : avg < 1000 ? 3 : 4
  }
  const n = (price.match(/[$＄]/g) || []).length
  return n >= 1 && n <= 4 ? n : null
}

async function viaSearchApi(key: string, q: string, lat?: number, lng?: number): Promise<Place[]> {
  const params = new URLSearchParams({ engine: 'google_maps', q, hl: 'zh-TW', gl: 'tw' })
  if (typeof lat === 'number' && typeof lng === 'number') params.set('ll', `@${lat},${lng},13z`)
  const res = await fetch('https://www.searchapi.io/api/v1/search?' + params, { headers: { Authorization: `Bearer ${key}` } })
  const data = await res.json()
  if (!res.ok || data.error) throw new Error(data.error || 'SearchApi 搜尋失敗')
  const list = data.local_results || (data.place_result ? [data.place_result] : [])
  return list.slice(0, 6).map((p: any) => ({
    google_place_id: p.place_id || null,
    name: p.title || '',
    address: p.address || '',
    lat: p.gps_coordinates?.latitude,
    lng: p.gps_coordinates?.longitude,
    price_level: parsePrice(p.price),
    google_rating: p.rating ?? null,
    google_rating_count: p.reviews ?? null,
    type: p.type || '',
    url: p.place_id ? `https://www.google.com/maps/place/?q=place_id:${p.place_id}` : (p.website || ''),
    opening_hours: parseOpenHours(p.open_hours)
  }))
}

// ---------- Google Places API (New) ----------

const FIELDS = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.location', 'places.priceLevel',
  'places.rating', 'places.userRatingCount', 'places.regularOpeningHours', 'places.googleMapsUri', 'places.primaryTypeDisplayName'
].join(',')
const PRICE: Record<string, number> = {
  PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4
}

async function viaGoogle(key: string, q: string, lat?: number, lng?: number): Promise<Place[]> {
  const body: Record<string, unknown> = { textQuery: q, languageCode: 'zh-TW', regionCode: 'TW', pageSize: 6 }
  if (typeof lat === 'number' && typeof lng === 'number') {
    body.locationBias = { circle: { center: { latitude: lat, longitude: lng }, radius: 30000 } }
  }
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
    body: JSON.stringify(body)
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data?.error?.message || 'Google 搜尋失敗')
  return (data.places || []).map((p: any) => ({
    google_place_id: p.id,
    name: p.displayName?.text || '',
    address: p.formattedAddress || '',
    lat: p.location?.latitude,
    lng: p.location?.longitude,
    price_level: PRICE[p.priceLevel] || null,
    google_rating: p.rating ?? null,
    google_rating_count: p.userRatingCount ?? null,
    type: p.primaryTypeDisplayName?.text || '',
    url: p.googleMapsUri || '',
    opening_hours: p.regularOpeningHours
      ? { periods: p.regularOpeningHours.periods || [], weekday: p.regularOpeningHours.weekdayDescriptions || [] }
      : null
  }))
}

// ---------- 入口 ----------

Deno.serve(async req => {
  const cors = corsFor(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

  // 只讓登入的使用者使用，避免額度被別人用掉
  const auth = req.headers.get('Authorization') || ''
  const url = Deno.env.get('SUPABASE_URL'), anon = Deno.env.get('SUPABASE_ANON_KEY')
  if (url && anon) {
    const sb = createClient(url, anon, { global: { headers: { Authorization: auth } } })
    const { data } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ''))
    if (!data?.user) return json({ error: '請先登入' }, 401)
  }

  const { q, lat, lng } = await req.json().catch(() => ({}))
  if (!q || typeof q !== 'string' || q.length > 120) return json({ error: '請輸入搜尋文字' }, 400)

  const searchApiKey = Deno.env.get('SEARCHAPI_KEY')
  const googleKey = Deno.env.get('GOOGLE_PLACES_API_KEY')
  try {
    if (searchApiKey) return json({ places: await viaSearchApi(searchApiKey, q, lat, lng) })
    if (googleKey) return json({ places: await viaGoogle(googleKey, q, lat, lng) })
    return json({ error: '還沒設定 SEARCHAPI_KEY 或 GOOGLE_PLACES_API_KEY' }, 500)
  } catch (e) {
    return json({ error: (e as Error).message }, 502)
  }
})

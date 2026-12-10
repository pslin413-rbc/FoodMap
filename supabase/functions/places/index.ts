// Supabase Edge Function：代替網頁向 Google Places API 查店家，API key 存在 Supabase 的 Secrets 裡不會外流
// 需要的 Secret：GOOGLE_PLACES_API_KEY

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
}

const FIELDS = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.location', 'places.priceLevel',
  'places.rating', 'places.userRatingCount', 'places.regularOpeningHours', 'places.googleMapsUri', 'places.primaryTypeDisplayName'
].join(',')

const PRICE: Record<string, number> = {
  PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

  const key = Deno.env.get('GOOGLE_PLACES_API_KEY')
  if (!key) return json({ error: 'GOOGLE_PLACES_API_KEY 尚未設定' }, 500)

  const { q, lat, lng } = await req.json().catch(() => ({}))
  if (!q || typeof q !== 'string' || q.length > 120) return json({ error: '請輸入搜尋文字' }, 400)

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
  if (!res.ok) return json({ error: data?.error?.message || 'Google 搜尋失敗' }, 502)

  const places = (data.places || []).map((p: any) => ({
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
  return json({ places })
})

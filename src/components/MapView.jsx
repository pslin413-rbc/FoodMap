import { useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, Marker, useMap, CircleMarker } from 'react-leaflet'
import L from 'leaflet'
import { placeStatus, VERDICTS, getPosition } from '../utils'

const TAIPEI = [25.0418, 121.5440]

export function pinIcon(emoji, color) {
  return L.divIcon({
    className: 'pin-wrap',
    html: `<div class="pin" style="border-color:${color}"><span>${emoji}</span></div>`,
    iconSize: [38, 44], iconAnchor: [19, 42]
  })
}

function FitBounds({ places }) {
  const map = useMap()
  const key = places.map(p => p.id).join()
  useEffect(() => {
    const pts = places.filter(p => p.lat != null).map(p => [p.lat, p.lng])
    if (pts.length === 1) map.setView(pts[0], 16)
    else if (pts.length > 1) map.fitBounds(pts, { padding: [40, 40], maxZoom: 16 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return null
}

function LocateButton({ setMe }) {
  const map = useMap()
  return (
    <button className="map-btn" onClick={async () => {
      try { const p = await getPosition(); setMe(p); map.setView([p.lat, p.lng], 16) } catch (e) { alert(e.message) }
    }} aria-label="我的位置">📍</button>
  )
}

export default function MapView({ places, catMap, onSelect }) {
  const [me, setMe] = useState(null)
  const located = places.filter(p => p.lat != null)
  const icons = useMemo(() => Object.fromEntries(located.map(p => {
    const st = placeStatus(p)
    const color = st.eaten ? VERDICTS[st.verdict].color : '#9aa0a6'
    return [p.id, pinIcon(catMap[p.category_id]?.emoji || '🍽️', color)]
  })), [located, catMap])

  return (
    <div className="map-wrap">
      <MapContainer center={TAIPEI} zoom={13} className="map" zoomControl={false}>
        <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <FitBounds places={located} />
        {located.map(p => (
          <Marker key={p.id} position={[p.lat, p.lng]} icon={icons[p.id]} eventHandlers={{ click: () => onSelect(p) }} />
        ))}
        {me && <CircleMarker center={[me.lat, me.lng]} radius={8} pathOptions={{ color: '#fff', weight: 3, fillColor: '#1a73e8', fillOpacity: 1 }} />}
        <LocateButton setMe={setMe} />
      </MapContainer>
      <div className="legend">
        <span><i style={{ background: '#9aa0a6' }} />想吃</span>
        <span><i style={{ background: VERDICTS.good.color }} />好吃</span>
        <span><i style={{ background: VERDICTS.ok.color }} />普通</span>
        <span><i style={{ background: VERDICTS.bad.color }} />不好吃</span>
      </div>
      {places.length > located.length && <div className="map-note">{places.length - located.length} 家沒有座標，請到清單查看</div>}
    </div>
  )
}

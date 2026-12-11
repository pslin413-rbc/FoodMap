// 試玩模式：沒有設定 Supabase 時，資料存在這台裝置的 localStorage
import { DEFAULT_CATEGORIES } from './defaults'
import { geocode } from '../utils'

const KEY = 'foodmap-demo-v1'
const uuid = () => crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)
const code = () => Math.random().toString(16).slice(2, 14)

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null } catch { return null }
}

export function createLocalApi() {
  let db = load() || { user: null, groups: [], members: [], categories: [], places: [], reviews: [], votes: [], photos: [], visits: [] }
  db.votes ||= []; db.photos ||= []; db.visits ||= []
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { throw new Error('試玩模式的儲存空間滿了，照片請少放幾張') }
  }
  const listeners = new Set()
  const notify = () => listeners.forEach(f => f())
  const me = () => db.user?.id

  return {
    mode: 'local',
    async getUser() { return db.user },
    onAuthChange() { return () => {} },
    async signIn(name) {
      db.user = { id: uuid(), email: '', display_name: name || '我' }
      save()
    },
    async signOut() { localStorage.removeItem(KEY); db = load() || { user: null, groups: [], members: [], categories: [], places: [], reviews: [], votes: [], photos: [], visits: [] } },
    async updateProfile(display_name) { db.user.display_name = display_name; save() },

    async listGroups() {
      return db.members.filter(m => m.user_id === me())
        .map(m => ({ ...db.groups.find(g => g.id === m.group_id), role: m.role }))
        .filter(g => g.id)
    },
    async createGroup(name) {
      const g = { id: uuid(), name, invite_code: code(), created_by: me(), created_at: new Date().toISOString() }
      db.groups.push(g); db.members.push({ group_id: g.id, user_id: me(), role: 'admin' }); save()
      return g
    },
    async joinGroup(c) {
      const g = db.groups.find(g => g.invite_code === c)
      if (!g) throw new Error('試玩模式的資料只在這台裝置上，邀請連結要在設定雲端資料庫後才能跨裝置使用')
      if (!db.members.some(m => m.group_id === g.id && m.user_id === me())) db.members.push({ group_id: g.id, user_id: me(), role: 'member' })
      save(); return g
    },
    async renameGroup(id, name) { db.groups.find(g => g.id === id).name = name; save() },
    async resetInvite(id) { const g = db.groups.find(g => g.id === id); g.invite_code = code(); save(); return g.invite_code },
    async leaveGroup(id) { db.members = db.members.filter(m => !(m.group_id === id && m.user_id === me())); save() },
    async deleteGroup(id) {
      db.groups = db.groups.filter(g => g.id !== id); db.members = db.members.filter(m => m.group_id !== id)
      db.places = db.places.filter(p => p.group_id !== id); db.reviews = db.reviews.filter(r => r.group_id !== id); save()
    },
    async listMembers(gid) {
      return db.members.filter(m => m.group_id === gid).map(m => ({ ...m, display_name: m.user_id === me() ? db.user.display_name : '成員' }))
    },
    async removeMember(gid, uid) { db.members = db.members.filter(m => !(m.group_id === gid && m.user_id === uid)); save() },

    async listCategories(gid) {
      return [...DEFAULT_CATEGORIES, ...db.categories.filter(c => c.group_id === gid)].sort((a, b) => a.sort - b.sort)
    },
    async addCategory(gid, name, emoji) {
      const c = { id: uuid(), group_id: gid, name, emoji, sort: 100 }
      db.categories.push(c); save(); notify(); return c
    },

    async listPlaces(gid) {
      return db.places.filter(p => p.group_id === gid)
        .map(p => ({ ...p, reviews: db.reviews.filter(r => r.place_id === p.id), votes: db.votes.filter(v => v.place_id === p.id), place_photos: db.photos.filter(f => f.place_id === p.id), visits: db.visits.filter(v => v.place_id === p.id) }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
    async savePlace(p) {
      const { reviews, ...row } = p
      if (row.id) {
        const i = db.places.findIndex(x => x.id === row.id)
        db.places[i] = { ...db.places[i], ...row, updated_at: new Date().toISOString() }
      } else {
        db.places.push({ ...row, id: uuid(), created_by: me(), created_at: new Date().toISOString() })
      }
      save(); notify()
    },
    async deletePlace(id) { db.places = db.places.filter(p => p.id !== id); db.reviews = db.reviews.filter(r => r.place_id !== id); db.visits = db.visits.filter(v => v.place_id !== id); save(); notify() },
    async saveReview(place, r) {
      db.reviews = db.reviews.filter(x => !(x.place_id === place.id && x.user_id === me()))
      db.reviews.push({ place_id: place.id, group_id: place.group_id, user_id: me(), ...r, updated_at: new Date().toISOString() })
      save(); notify()
    },
    async deleteReview(placeId) { db.reviews = db.reviews.filter(x => !(x.place_id === placeId && x.user_id === me())); save(); notify() },

    async searchPlaces(q, near) { return { source: 'osm', results: await geocode(q, near) } },

    async addVisit(place, visited_at) {
      db.visits.push({ id: uuid(), place_id: place.id, group_id: place.group_id, user_id: me(), visited_at }); save(); notify()
    },
    async deleteVisit(id) { db.visits = db.visits.filter(v => v.id !== id); save(); notify() },
    async setVote(place, on) {
      db.votes = db.votes.filter(v => !(v.place_id === place.id && v.user_id === me()))
      if (on) db.votes.push({ place_id: place.id, group_id: place.group_id, user_id: me() })
      save(); notify()
    },
    async uploadPhoto(place, blob) {
      const dataUrl = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob) })
      db.photos.push({ id: uuid(), place_id: place.id, group_id: place.group_id, user_id: me(), path: dataUrl, created_at: new Date().toISOString() })
      try { save() } catch (e) { db.photos.pop(); throw e }
      notify()
    },
    async photoUrls(paths) { return Object.fromEntries(paths.map(p => [p, p])) },
    async deletePhoto(photo) { db.photos = db.photos.filter(f => f.id !== photo.id); save(); notify() },

    subscribe(gid, cb) { listeners.add(cb); return () => listeners.delete(cb) }
  }
}

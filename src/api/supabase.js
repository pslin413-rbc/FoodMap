import { geocode } from '../utils'
import { createClient } from '@supabase/supabase-js'

export function createSupabaseApi(url, key) {
  const sb = createClient(url, key)
  const uid = async () => (await sb.auth.getUser()).data.user?.id
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data }

  return {
    mode: 'cloud',
    async getUser() {
      const { data } = await sb.auth.getSession()
      const u = data.session?.user
      if (!u) return null
      const p = await sb.from('profiles').select('display_name').eq('id', u.id).maybeSingle()
      let display_name = p.data?.display_name || u.email.split('@')[0]
      const wanted = u.user_metadata?.display_name
      // 註冊時填的暱稱：第一次登入時寫進 profile
      if (wanted && display_name === u.email.split('@')[0] && wanted !== display_name) {
        await sb.from('profiles').update({ display_name: wanted }).eq('id', u.id)
        display_name = wanted
      }
      return { id: u.id, email: u.email, display_name }
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(() => cb())
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw new Error(/invalid/i.test(error.message) ? 'Email 或密碼錯誤' : /confirm/i.test(error.message) ? '請先點開確認信裡的連結，再回來登入' : error.message)
    },
    async signUp(email, password, name) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname, data: { display_name: name } } })
      if (error) throw new Error(/already/i.test(error.message) ? '這個 Email 已經註冊過，請直接登入' : /password/i.test(error.message) ? '密碼至少要 6 個字' : error.message)
      if (data.session && name) await sb.from('profiles').update({ display_name: name }).eq('id', data.user.id)
      return { needConfirm: !data.session }
    },
    async signOut() { await sb.auth.signOut() },
    async updateProfile(display_name) {
      ok(await sb.from('profiles').update({ display_name }).eq('id', await uid()))
    },

    async listGroups() {
      const me = await uid()
      const rows = ok(await sb.from('group_members').select('role, groups(*)').eq('user_id', me))
      return rows.filter(r => r.groups).map(r => ({ ...r.groups, role: r.role }))
    },
    async createGroup(name) { return ok(await sb.rpc('create_group', { group_name: name })) },
    async joinGroup(code) { return ok(await sb.rpc('join_group', { code })) },
    async renameGroup(id, name) { ok(await sb.from('groups').update({ name }).eq('id', id)) },
    async resetInvite(id) { return ok(await sb.rpc('reset_invite', { gid: id })) },
    async leaveGroup(id) { ok(await sb.from('group_members').delete().eq('group_id', id).eq('user_id', await uid())) },
    async deleteGroup(id) { ok(await sb.from('groups').delete().eq('id', id)) },
    async listMembers(gid) {
      const rows = ok(await sb.from('group_members').select('user_id, role, profiles(display_name)').eq('group_id', gid))
      return rows.map(r => ({ user_id: r.user_id, role: r.role, display_name: r.profiles?.display_name || '成員' }))
    },
    async removeMember(gid, userId) { ok(await sb.from('group_members').delete().eq('group_id', gid).eq('user_id', userId)) },

    async listCategories(gid) {
      return ok(await sb.from('categories').select('*').or(`group_id.is.null,group_id.eq.${gid}`).order('sort').order('created_at'))
    },
    async addCategory(gid, name, emoji) {
      return ok(await sb.from('categories').insert({ group_id: gid, name, emoji }).select().single())
    },

    async listPlaces(gid) {
      return ok(await sb.from('places').select('*, reviews(*)').eq('group_id', gid).order('created_at', { ascending: false }))
    },
    async savePlace(p) {
      const row = { group_id: p.group_id, name: p.name, address: p.address, lat: p.lat, lng: p.lng, category_id: p.category_id, tags: p.tags, note: p.note, url: p.url, price_level: p.price_level || null, must_try: p.must_try || [], avoid: p.avoid || [], google_place_id: p.google_place_id || null, google_rating: p.google_rating ?? null, opening_hours: p.opening_hours || null }
      if (p.id) return ok(await sb.from('places').update({ ...row, updated_at: new Date().toISOString() }).eq('id', p.id).select().single())
      return ok(await sb.from('places').insert({ ...row, created_by: await uid() }).select().single())
    },
    async deletePlace(id) { ok(await sb.from('places').delete().eq('id', id)) },
    async saveReview(place, r) {
      ok(await sb.from('reviews').upsert({ place_id: place.id, group_id: place.group_id, user_id: await uid(), verdict: r.verdict, comment: r.comment, visited_at: r.visited_at, updated_at: new Date().toISOString() }))
    },
    async deleteReview(placeId) { ok(await sb.from('reviews').delete().eq('place_id', placeId).eq('user_id', await uid())) },

    // 先用 Google 地圖（透過 Edge Function），還沒設定好就退回 OpenStreetMap
    async searchPlaces(q, near) {
      let reason = ''
      try {
        const { data, error } = await sb.functions.invoke('places', { body: { q, lat: near?.lat, lng: near?.lng } })
        if (!error && data?.places) return { source: 'google', results: data.places }
        reason = data?.error || error?.message || '未知錯誤'
        if (error?.context?.json) { const b = await error.context.json().catch(() => null); if (b?.error) reason = b.error }
        if (error?.context?.status) reason = `${error.context.status} ${reason}`
      } catch (e) { reason = e.message }
      return { source: 'osm', reason, results: await geocode(q, near) }
    },

    subscribe(gid, cb) {
      const ch = sb.channel('g-' + gid)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'places', filter: `group_id=eq.${gid}` }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'reviews', filter: `group_id=eq.${gid}` }, cb)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'categories', filter: `group_id=eq.${gid}` }, cb)
        .subscribe()
      return () => sb.removeChannel(ch)
    }
  }
}

import { createSupabaseApi } from './supabase'
import { createLocalApi } from './local'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const api = url && key ? createSupabaseApi(url, key) : createLocalApi()

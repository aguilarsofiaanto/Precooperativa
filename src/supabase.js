import { createClient } from '@supabase/supabase-js'

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://amzcfusglctfotiyzwbh.supabase.co'
export const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_lmwR36rpcdOOZdF-knEHgg_qg3DLH5t'

export const supabase = createClient(supabaseUrl, supabaseKey)

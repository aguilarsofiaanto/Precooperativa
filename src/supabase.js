
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://amzcfusglctfotiyzwbh.supabase.co'

const supabaseKey = 'sb_publishable_lmwR36rpcdOOZdF-knEHgg_qg3DLH5t'

export const supabase = createClient(
  supabaseUrl,
  supabaseKey
)

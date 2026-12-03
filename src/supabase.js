
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY

const configurado =
  typeof supabaseUrl === 'string' &&
  /^https?:\/\//.test(supabaseUrl) &&
  typeof supabaseKey === 'string' &&
  supabaseKey.length > 20

export const supabase = configurado
  ? createClient(supabaseUrl, supabaseKey)
  : null

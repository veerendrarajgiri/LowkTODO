// Supabase configuration for Lowk cloud sync.
// Note: the anon/publishable key is safe to expose in a static client app
// when Row Level Security (RLS) policies restrict `lowk_state` to `auth.uid() = user_id`.
window.LOWK_SUPABASE_CONFIG = {
  SUPABASE_URL: 'https://mnhbbmxgplxynsqbpazz.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_fdQvl6q8xZgUgktloduBRQ_QKz9C7jV',
  TABLE: 'lowk_state',
  MAX_WALLPAPER_BYTES: 950 * 1024
};

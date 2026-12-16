import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;

function readEnvValue(raw: string | undefined): string {
  return typeof raw === 'string' ? raw.trim() : '';
}

/**
 * Returns true when both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured
 * (supports both modern `sb_publishable_...` keys and legacy JWT `anon` keys).
 * Safely guards offline/solo execution so the app never crashes when env vars are missing.
 */
export function isOnlineConfigured(): boolean {
  const url = readEnvValue(import.meta.env.VITE_SUPABASE_URL);
  const key = readEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY);
  if (!url || !key) return false;
  if (!/^https?:\/\//i.test(url)) return false;
  if (url.includes('your-project') || key.includes('your-anon-key')) return false;
  // Accept both modern sb_publishable_ keys and legacy eyJ... anon keys
  if (key.length < 16) return false;
  return true;
}

/**
 * Lazy singleton Supabase client configured strictly for ephemeral Realtime
 * Broadcast & Presence (zero database writes, 15 events/sec rate limit).
 * Returns null gracefully when online env vars are not configured.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isOnlineConfigured()) {
    return null;
  }

  if (!cachedClient) {
    const url = readEnvValue(import.meta.env.VITE_SUPABASE_URL);
    const anonKey = readEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY);

    cachedClient = createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 15,
        },
      },
    });
  }

  return cachedClient;
}

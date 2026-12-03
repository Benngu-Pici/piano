const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const publishableKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

function config() {
  if (!url || !publishableKey) return null;
  try {
    const host = new URL(url);
    if (
      host.protocol !== 'https:' &&
      host.hostname !== 'localhost' &&
      host.hostname !== '127.0.0.1'
    )
      return null;
  } catch {
    return null;
  }
  if (publishableKey.startsWith('sb_secret_')) return null;
  if (!publishableKey.startsWith('sb_publishable_')) {
    try {
      const segment = publishableKey.split('.')[1] ?? '';
      const claims = JSON.parse(atob(segment.replace(/-/g, '+').replace(/_/g, '/'))) as {
        role?: string;
      };
      if (claims.role !== 'anon') return null;
    } catch {
      return null;
    }
  }
  return { url, publishableKey };
}

export const syncConfig = config();

import { createClient, type Session } from '@supabase/supabase-js';
import { syncConfig } from './config';
import { syncProgress } from './progress';

const client = syncConfig
  ? createClient(syncConfig.url, syncConfig.publishableKey, {
      auth: { flowType: 'pkce' },
    })
  : null;

interface CloudState {
  session: Session | null;
  phase: 'loading' | 'idle' | 'syncing' | 'offline' | 'error';
  lastSync: number | null;
  error: string | null;
}

let state: CloudState = {
  session: null,
  phase: client ? 'loading' : 'idle',
  lastSync: null,
  error: null,
};
let inFlight = false;
const listeners = new Set<() => void>();
const set = (patch: Partial<CloudState>) => {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
};

export const getCloudState = () => state;
export function subscribeCloud(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function errorMessage(error: unknown) {
  return error && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : 'Không thể kết nối Supabase.';
}

export async function syncNow() {
  const userId = state.session?.user.id;
  if (!client || !userId || inFlight) return;
  if (!navigator.onLine) {
    set({ phase: 'offline', error: null });
    return;
  }
  inFlight = true;
  set({ phase: 'syncing', error: null });
  try {
    await syncProgress(client, userId);
    if (state.session?.user.id === userId) set({ phase: 'idle', lastSync: Date.now() });
  } catch (error) {
    if (state.session?.user.id === userId)
      set({ phase: navigator.onLine ? 'error' : 'offline', error: errorMessage(error) });
  } finally {
    inFlight = false;
  }
}

export function startCloudSync() {
  if (!client) return () => {};
  let queued: number | undefined;
  const { data } = client.auth.onAuthStateChange((event, session) => {
    const sameAccount = state.session?.user.id === session?.user.id;
    if (sameAccount && event !== 'INITIAL_SESSION') {
      set({ session });
      return;
    }
    set({ session, phase: 'idle', error: null, lastSync: sameAccount ? state.lastSync : null });
    window.clearTimeout(queued);
    if (session) queued = window.setTimeout(() => void syncNow(), 0);
  });
  const sync = () => {
    void syncNow();
  };
  const offline = () => {
    if (state.session) set({ phase: 'offline' });
  };
  const interval = window.setInterval(sync, 30_000);
  window.addEventListener('online', sync);
  window.addEventListener('offline', offline);
  window.addEventListener('focus', sync);
  return () => {
    data.subscription.unsubscribe();
    window.clearTimeout(queued);
    window.clearInterval(interval);
    window.removeEventListener('online', sync);
    window.removeEventListener('offline', offline);
    window.removeEventListener('focus', sync);
  };
}

export async function sendSignIn(email: string) {
  if (!client) throw new Error('Supabase chưa được cấu hình.');
  const redirect = new URL(import.meta.env.BASE_URL, location.origin).href;
  const { error } = await client.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirect },
  });
  if (error) throw new Error(error.message);
}

export async function signOut() {
  if (!client) return;
  const { error } = await client.auth.signOut({ scope: 'local' });
  if (error) throw new Error(error.message);
}

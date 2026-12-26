import { createClient } from '@supabase/supabase-js';

import { loadLong, saveLong } from '@/storage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** `npm run online` turns this on. Without it the app runs on its made-up data and never uses the internet. */
export const online = process.env.EXPO_PUBLIC_ONLINE === '1' && !!url && !!key;

if (key?.startsWith('sb_secret_')) throw new Error('This is the secret key. The app may only have the publishable one.');

export const SESSION_KEY = 'nestly.session';

export const server = online
  ? createClient(url!, key!, {
      auth: {
        storageKey: SESSION_KEY,
        storage: { getItem: loadLong, setItem: saveLong, removeItem: (name) => saveLong(name, null) },
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

// Runs on Supabase, in Deno. The gate phone calls it once a visitor is saved, and a committee phone once bills or a notice are sent.
import { sendAlerts, type Settings } from './alert.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-retry-count',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const named = (list: string, older: string) => JSON.parse(Deno.env.get(list) ?? '{}').default ?? Deno.env.get(older) ?? '';

function settings(): Settings | null {
  const firebase = Deno.env.get('FIREBASE_KEY'); // The service account file, in base64.
  if (!firebase) return null;
  return {
    url: Deno.env.get('SUPABASE_URL')!,
    publishableKey: named('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'),
    secretKey: named('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'),
    firebase: JSON.parse(atob(firebase)),
  };
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return Response.json({ sent: 0 }, { status: 405, headers: cors });
  try {
    const ready = settings();
    if (!ready) throw new Error('FIREBASE_KEY is not set');
    const ask = (await request.json().catch(() => null)) ?? {};
    const { status, sent } = await sendAlerts(ask, request.headers.get('Authorization'), ready);
    return Response.json({ sent }, { status, headers: cors });
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Unknown problem');
    return Response.json({ sent: 0 }, { status: 500, headers: cors });
  }
});

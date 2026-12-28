// Tells phones that someone is at the gate, that daily help came or left, or that a bill or notice is new, through Google's Firebase. index.ts runs it online; the tests run it in Node.
import words from './words.json' with { type: 'json' };

export type Settings = {
  url: string;
  publishableKey: string;
  secretKey: string;
  /** Firebase's service account. */
  firebase: { project_id: string; client_email: string; private_key: string };
};
type Phone = { token: string; language: string };
/** `answer`: the home said it before they came. */
type Visit = Phone & { name: string; reason: string; company?: string | null; plate?: string | null; answer?: string | null };
/** `gone`: they have just left. */
type Help = Phone & { name: string; gone: boolean };
/** Both dates are for bills only. */
type News = Phone & { month: string | null; due_by: string | null };
/** What the caller has just saved: a visit, a helper's coming or going, a notice, or the bills of a month, such as `2027-01-01`. */
export type Ask = { visit?: unknown; helper?: unknown; notice?: unknown; bills?: unknown };
type Fetch = typeof fetch;

/** After this the guard is already calling the flat, so a late alert would only confuse. */
const KEEP_TRYING = '120s';
/** A bill or a notice still matters to a phone that was off for a weekend. */
const KEEP_TRYING_NEWS = '259200s';
/** Phones told at the same moment. */
const AT_ONCE = 50;

const say = (language: string, phrase: string, ...values: string[]) => {
  const words_ = (words as Record<string, Record<string, string>>)[phrase];
  return (words_?.[language] ?? phrase).replace(/\{(\d)\}/g, (_, i) => values[Number(i)]);
};

/** Nobody needs to know an hour later that the cook has come. */
const KEEP_TRYING_HELP = '1800s';

export function visitMessage(visit: string, { token, language, name, reason, company, plate, answer }: Visit) {
  const why = company ? say(language, 'Delivery: {0}', say(language, company)) : plate ? say(language, 'Cab, number ending {0}', plate) : say(language, reason);
  return {
    message: {
      token,
      notification: {
        title: say(language, !answer ? 'Someone is at the gate' : reason === 'Cab' ? 'Your cab is here' : 'Your delivery is here'),
        body: answer ? `${why}. ${say(language, answer === 'gate' ? 'The guard keeps it for you.' : 'The guard lets them in, as you asked.')}` : reason === 'Repair' ? say(language, '{0}, for a repair', name) : say(language, '{0}, {1}', name, why),
      },
      data: { visit },
      android: { priority: 'HIGH', ttl: KEEP_TRYING, notification: { channel_id: 'visitors', tag: visit } },
    },
  };
}

export function helpMessage(visit: string, { token, language, name, gone }: Help) {
  return {
    message: {
      token,
      notification: { title: say(language, gone ? '{0} has left.' : '{0} has come in.', name), body: say(language, 'Daily help') },
      data: { help: visit },
      // The same tag for both, so that "has left" takes the place of "has come in".
      android: { priority: 'HIGH', ttl: KEEP_TRYING_HELP, notification: { channel_id: 'help', tag: `help-${visit}` } },
    },
  };
}

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** `2027-01-31` becomes "31 January", or "January" without its day. */
const dayOf = (language: string, date: string, withDay = true) => {
  const [, month, day] = date.split('-').map(Number);
  return say(language, `{0} ${months[month - 1]}`, withDay ? String(day) : '').trim();
};

/** Never an amount or the notice's own words: others may see the phone, and a notice can be taken down. */
export function newsMessage(kind: 'bill' | 'notice', id: string, { token, language, month, due_by }: News) {
  return {
    message: {
      token,
      notification:
        kind === 'bill'
          ? { title: say(language, 'Your bill for {0} is here', dayOf(language, month!, false)), body: say(language, 'To be paid by {0}.', dayOf(language, due_by!)) }
          : { title: say(language, 'New notice from the committee'), body: say(language, 'Open Nestly to read it.') },
      data: { news: kind },
      // The app knows its bills and notices in the phone's tray by this tag (src/phone-alerts.ts).
      android: { priority: 'HIGH', ttl: KEEP_TRYING_NEWS, notification: { channel_id: 'news', tag: `news-${id}` } },
    },
  };
}

const base64url = (data: string | ArrayBuffer) =>
  btoa(typeof data === 'string' ? data : String.fromCharCode(...new Uint8Array(data))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

let pass: { token: string; until: number } | null = null;

/** A pass for sending, which Google gives for an hour in return for a note signed with the service account's key. */
async function googlePass({ client_email, private_key }: Settings['firebase'], get: Fetch) {
  if (pass && pass.until > Date.now()) return pass.token;
  const now = Math.floor(Date.now() / 1000);
  const audience = 'https://oauth2.googleapis.com/token';
  const note = [{ alg: 'RS256', typ: 'JWT' }, { iss: client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: audience, iat: now, exp: now + 3600 }].map((part) => base64url(JSON.stringify(part))).join('.');
  const der = Uint8Array.from(atob(private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = base64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(note)));
  const answer = await get(audience, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${note}.${signature}` }) });
  if (!answer.ok) throw new Error(`Google refused the Firebase key: ${answer.status}`);
  const { access_token, expires_in } = await answer.json();
  pass = { token: access_token, until: Date.now() + (expires_in - 120) * 1000 };
  return pass.token;
}

const isId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value);
const isMonth = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])-01$/.test(value);

/** Sends the alerts for what was just saved. `caller` is the signed-in phone that asks: it must be able to see that itself. */
export async function sendAlerts(ask: Ask, caller: string | null, { url, publishableKey, secretKey, firebase }: Settings, get: Fetch = fetch): Promise<{ status: number; sent: number }> {
  const looksFor = isId(ask.visit) ? `visits?id=eq.${ask.visit}&select=id` : isId(ask.helper) ? `helper_visits?id=eq.${ask.helper}&select=id` : isId(ask.notice) ? `notices?id=eq.${ask.notice}&select=id` : isMonth(ask.bills) ? `bills?month=eq.${ask.bills}&select=id&limit=1` : null;
  if (!looksFor) return { status: 400, sent: 0 };
  if (!caller) return { status: 401, sent: 0 };
  const seen = await get(`${url}/rest/v1/${looksFor}`, { headers: { apikey: publishableKey, Authorization: caller } });
  const [found]: { id: string }[] = seen.ok ? await seen.json() : [];
  if (!found) return { status: 403, sent: 0 };

  const act = (action: string, body: unknown) =>
    get(`${url}/rest/v1/rpc/${action}`, { method: 'POST', headers: { apikey: secretKey, Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const take = async (action: string, body: unknown) => {
    const taken = await act(action, body);
    if (!taken.ok) throw new Error(`${action}: ${taken.status}`);
    return taken.json();
  };
  // Asked for before the phones are taken, as each thing gives them only once.
  const google = await googlePass(firebase, get);
  let messages: { message: { token: string } }[];
  if (isId(ask.visit)) messages = ((await take('take_alerts', { p_visit: ask.visit })) as Visit[]).map((phone) => visitMessage(found.id, phone));
  else if (isId(ask.helper)) messages = ((await take('take_helper_alerts', { p_visit: found.id })) as Help[]).map((phone) => helpMessage(found.id, phone));
  else {
    const kind = isId(ask.notice) ? 'notice' : 'bill';
    messages = ((await take('take_news_alerts', { p_kind: kind, p_id: found.id })) as News[]).map((phone) => newsMessage(kind, found.id, phone));
  }

  const gone: string[] = [];
  let sent = 0;
  const tell = async (message: (typeof messages)[number]) => {
    const answer = await get(`https://fcm.googleapis.com/v1/projects/${firebase.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${google}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
    }).catch(() => null);
    if (answer?.ok) return void sent++;
    const problem = await answer?.json().catch(() => null);
    const code = problem?.error?.details?.find((d: { errorCode?: string }) => d.errorCode)?.errorCode;
    if (code === 'UNREGISTERED') gone.push(message.message.token);
    // Never the phone's address or anyone's name: these lines are kept.
    else console.error(`Google did not take an alert: ${answer?.status ?? 'no answer'} ${code ?? ''}`);
  };
  for (let i = 0; i < messages.length; i += AT_ONCE) await Promise.all(messages.slice(i, i + AT_ONCE).map(tell));
  if (gone.length) await act('drop_alert_phones', { p_tokens: gone });
  return { status: 200, sent };
}

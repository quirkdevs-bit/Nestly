// The server part that sends alerts, with stand-ins for the database and for Google.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { test } from 'node:test';

import { helpMessage, newsMessage, sendAlerts, visitMessage } from '../functions/alert/alert.ts';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const settings = { url: 'https://db.test', publishableKey: 'pub', secretKey: 'sec', firebase: { project_id: 'nestly-test', client_email: 'x@y', private_key: privateKey } };
const visit = '92350d3f-32cc-4cb7-bc7b-cd4e7cd46a08';
const phone = (token, language = 'en', reason = 'Delivery') => ({ token, language, name: 'Arun', reason });

const world = ({ sees = true, phones = [], google = () => [200, {}] } = {}) => {
  const calls = [];
  const get = async (url, options = {}) => {
    const body = options.body instanceof URLSearchParams ? options.body : options.body && JSON.parse(options.body);
    calls.push({ url: String(url), headers: options.headers, body });
    const say = (status, answer) => new Response(JSON.stringify(answer), { status });
    if (/\/(visits|helper_visits|notices|bills)\?/.test(url)) return say(200, sees ? [{ id: visit }] : []);
    if (url.includes('oauth2')) return say(200, { access_token: 'pass', expires_in: 3600 });
    if (/take_(news_|helper_)?alerts$/.test(url)) return say(200, phones);
    if (url.includes('fcm')) return say(...google(body.message.token));
    return new Response(null, { status: 204 });
  };
  return { calls, get, to: (part) => calls.filter((c) => c.url.includes(part)) };
};

test('Every phone of the flat is told, in its own language', async () => {
  const w = world({ phones: [phone('a'), phone('b', 'hi')] });
  assert.deepEqual(await sendAlerts({ visit }, 'Bearer gate', settings, w.get), { status: 200, sent: 2 });
  const [first, second] = w.to('fcm').map((c) => c.body.message);
  assert.deepEqual(first.notification, { title: 'Someone is at the gate', body: 'Arun, Delivery' });
  assert.match(second.notification.title, /[\u0900-\u097f]/);
  assert.match(second.notification.body, /^Arun, [\u0900-\u097f]/);
  assert.equal(w.to('nestly-test/messages:send').length, 2);
});

test('Someone who cannot see the visit cannot set off an alert, and the secret key is never used for them', async () => {
  const w = world({ sees: false, phones: [phone('a')] });
  assert.equal((await sendAlerts({ visit }, 'Bearer stranger', settings, w.get)).status, 403);
  assert.equal((await sendAlerts({ visit }, null, settings, w.get)).status, 401);
  assert.equal((await sendAlerts({ visit: `${visit}&or=1` }, 'Bearer gate', settings, w.get)).status, 400);
  assert.equal(w.calls.length, 1);
  assert.deepEqual(w.calls[0].headers, { apikey: 'pub', Authorization: 'Bearer stranger' });
});

test('A phone without the app is forgotten; one failure does not stop the others', async () => {
  const problem = (errorCode) => ({ error: { details: [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode }] } });
  const w = world({ phones: [phone('gone'), phone('busy'), phone('good')], google: (t) => (t === 'gone' ? [404, problem('UNREGISTERED')] : t === 'busy' ? [503, problem('UNAVAILABLE')] : [200, {}]) });
  assert.equal((await sendAlerts({ visit }, 'Bearer gate', settings, w.get)).sent, 1);
  assert.deepEqual(w.to('drop_alert_phones').map((c) => c.body), [{ p_tokens: ['gone'] }]);
});

test('Every reason has words in all four languages', () => {
  for (const reason of ['Guest', 'Delivery', 'Repair', 'Cab'])
    for (const language of ['en', 'as', 'bn', 'hi']) {
      const { title, body } = visitMessage(visit, phone('a', language, reason)).message.notification;
      assert.ok(body.includes('Arun') && !/\{\d\}/.test(title + body), `${language} ${reason}`);
      if (language !== 'en') assert.ok(!/[a-z]/i.test(title + body.replace('Arun', '')), `${language} ${reason}: ${body}`);
    }
});

const news = (token, language = 'en') => ({ token, language, month: '2027-01-01', due_by: '2027-01-31' });

test('Everyone is told of a bill or a notice, without its amount or words', async () => {
  const w = world({ phones: Array.from({ length: 120 }, (_, i) => news(`p${i}`)) });
  assert.deepEqual(await sendAlerts({ bills: '2027-01-01' }, 'Bearer committee', settings, w.get), { status: 200, sent: 120 });
  assert.match(w.calls[0].url, /bills\?month=eq\.2027-01-01&select=id&limit=1$/);
  assert.equal(w.calls[0].headers.Authorization, 'Bearer committee');
  assert.deepEqual(w.to('take_news_alerts').map((c) => c.body), [{ p_kind: 'bill', p_id: visit }]);
  const { notification, data, android } = w.to('fcm')[0].body.message;
  assert.deepEqual(notification, { title: 'Your bill for January is here', body: 'To be paid by 31 January.' });
  assert.deepEqual(data, { news: 'bill' });
  assert.equal(android.notification.tag, `news-${visit}`);
  assert.equal(new Set(w.to('fcm').map((c) => c.body.message.token)).size, 120);

  const n = world({ phones: [{ token: 'a', language: 'en', month: null, due_by: null }] });
  assert.equal((await sendAlerts({ notice: visit }, 'Bearer committee', settings, n.get)).sent, 1);
  assert.deepEqual(n.to('take_news_alerts').map((c) => c.body), [{ p_kind: 'notice', p_id: visit }]);
  assert.deepEqual(n.to('fcm')[0].body.message.data, { news: 'notice' });
});

test('Nothing else can be asked for, and only by someone who can see it', async () => {
  const w = world({ sees: false, phones: [news('a')] });
  for (const ask of [{}, { bills: '2027-13-01' }, { bills: '2027-01-01&limit=9' }, { notice: 'x' }, { notice: null }]) assert.equal((await sendAlerts(ask, 'Bearer x', settings, w.get)).status, 400);
  assert.equal(w.calls.length, 0);
  for (const ask of [{ bills: '2027-01-01' }, { notice: visit }]) {
    assert.equal((await sendAlerts(ask, 'Bearer stranger', settings, w.get)).status, 403);
    assert.equal((await sendAlerts(ask, null, settings, w.get)).status, 401);
  }
  assert.equal(w.to('rpc').length, 0);
});

test('Bills and notices have words in all four languages, for every month', () => {
  for (const language of ['en', 'as', 'bn', 'hi'])
    for (let month = 1; month <= 12; month++)
      for (const kind of ['bill', 'notice']) {
        const two = String(month).padStart(2, '0');
        const { title, body } = newsMessage(kind, visit, { token: 'a', language, month: `2027-${two}-01`, due_by: `2027-${two}-28` }).message.notification;
        assert.ok(!/\{\d\}|undefined/.test(title + body), `${language} ${two} ${title} ${body}`);
        if (kind === 'bill') assert.ok(body.includes('28') && !title.includes('28'));
        if (language !== 'en') assert.ok(!/[a-z]/i.test((title + body).replace('Nestly', '')), `${language} ${two}: ${title} ${body}`);
      }
});

test('The company or the cab’s number is in the alert, and what was expected says so', () => {
  const say = (part) => visitMessage(visit, { ...phone('a'), ...part }).message.notification;
  assert.deepEqual(say({ company: 'Amazon' }), { title: 'Someone is at the gate', body: 'Arun, Delivery: Amazon' });
  assert.deepEqual(say({ company: 'Amazon', answer: 'gate' }), { title: 'Your delivery is here', body: 'Delivery: Amazon. The guard keeps it for you.' });
  assert.deepEqual(say({ reason: 'Cab', plate: '4821', answer: 'in' }), { title: 'Your cab is here', body: 'Cab, number ending 4821. The guard lets them in, as you asked.' });
  for (const language of ['as', 'bn', 'hi'])
    for (const answer of [null, 'in', 'gate'])
      for (const why of [...['Amazon', 'Flipkart', 'Meesho', 'Swiggy', 'Zomato', 'Blinkit', 'Courier or post'].map((company) => ({ company })), { reason: 'Cab', plate: '4821' }]) {
        const { title, body } = say({ language, answer, ...why });
        assert.ok(!/[a-z]|\{\d\}/i.test((title + body).replace('Arun', '')), `${language}: ${title} ${body}`);
      }
});

test('A home is told that its helper came, then left, under one tag', async () => {
  const w = world({ phones: [{ token: 'a', language: 'en', name: 'Lakshmi', gone: false }] });
  assert.deepEqual(await sendAlerts({ helper: visit }, 'Bearer gate', settings, w.get), { status: 200, sent: 1 });
  assert.match(w.calls[0].url, /helper_visits\?id=eq\..*&select=id$/);
  assert.deepEqual(w.to('take_helper_alerts').map((c) => c.body), [{ p_visit: visit }]);
  const { notification, data, android } = w.to('fcm')[0].body.message;
  assert.deepEqual([notification, data], [{ title: 'Lakshmi has come in.', body: 'Daily help' }, { help: visit }]);
  const left = helpMessage(visit, { token: 'a', language: 'hi', name: 'Lakshmi', gone: true }).message;
  assert.equal(left.android.notification.tag, android.notification.tag);
  assert.match(left.notification.title, /^Lakshmi [\u0900-\u097f]/);
  assert.equal((await sendAlerts({ helper: visit }, 'Bearer stranger', settings, world({ sees: false }).get)).status, 403);
});

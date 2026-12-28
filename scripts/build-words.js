// Turns docs/02-wording.csv (the one list of all wording) into src/i18n/words.json.
// Run `npm run words` after any change to the list.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');

function parseCsv(text) {
  const rows = [[]];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') {
      rows[rows.length - 1].push(cell);
      cell = '';
      if (c === '\n') rows.push([]);
    } else if (c !== '\r') cell += c;
  }
  if (cell || rows[rows.length - 1].length) rows[rows.length - 1].push(cell);
  return rows.filter((row) => row.length > 1);
}

const placeholders = (s) => [...new Set(s.match(/\{\d\}/g) ?? [])];

function buildWords(csv) {
  const words = {};
  for (const [, english, assamese, bengali, hindi] of parseCsv(csv.replace(/^\uFEFF/, '')).slice(1)) {
    if (words[english]) throw new Error(`Listed twice: ${english}`);
    if (!assamese || !bengali || !hindi) throw new Error(`Translation missing: ${english}`);
    for (const translation of [assamese, bengali, hindi]) {
      const extra = placeholders(translation).filter((p) => !english.includes(p));
      if (extra.length) throw new Error(`${extra} is not in the English: ${english}`);
    }
    words[english] = { as: assamese, bn: bengali, hi: hindi };
  }
  return words;
}

/** What an alert says. The server part that sends alerts keeps its own small copy. */
const alertPhrases = ['Someone is at the gate', '{0}, for a repair', '{0}, {1}', 'Guest', 'Delivery', 'Cab', 'Delivery: {0}', 'Cab, number ending {0}', 'Amazon', 'Flipkart', 'Meesho', 'Swiggy', 'Zomato', 'Blinkit', 'Courier or post', 'Your delivery is here', 'Your cab is here', 'The guard lets them in, as you asked.', 'The guard keeps it for you.',
  '{0} has come in.', '{0} has left.', 'Daily help', 'Your bill for {0} is here', 'To be paid by {0}.', 'New notice from the committee', 'Open Nestly to read it.',
  ...['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((month) => `{0} ${month}`)];

module.exports = { buildWords };

if (require.main === module) {
  const words = buildWords(fs.readFileSync(path.join(root, 'docs/02-wording.csv'), 'utf8'));
  fs.writeFileSync(path.join(root, 'src/i18n/words.json'), JSON.stringify(words, null, 1) + '\n');
  const forAlerts = Object.fromEntries(alertPhrases.map((phrase) => [phrase, words[phrase]]));
  if (Object.values(forAlerts).includes(undefined)) throw new Error('A phrase used in alerts is missing');
  fs.writeFileSync(path.join(root, 'supabase/functions/alert/words.json'), JSON.stringify(forAlerts, null, 1) + '\n');
  console.log(`${Object.keys(words).length} phrases written`);
}

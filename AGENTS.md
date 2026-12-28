# Nestly: notes for coding agents

Read README.md and docs/01-plan-to-mvp.md first.

- Expo SDK 58. APIs change every release: check https://docs.expo.dev/versions/v58.0.0/ before using one. Install packages with `npx expo install`.
- `ios/` and `android/` are generated. Configure them through `app.json`; `app.config.js` only adds Firebase's file when it is there.
- Many users are elderly. One question per screen, worded buttons, text 18 or larger, nothing hidden behind an icon.
- Every visible phrase goes through `t()` and is a row in docs/02-wording.csv in all four languages (English, Assamese, Bengali, Hindi). Run `npm run words` after editing it. Names people typed are never translated. Digits stay 0-9.
- Three roles only: resident, committee, guard. Access is decided in `src/session.tsx` and enforced by the guards in `src/app/_layout.tsx`. Once there is a server, the database must enforce the same rules, as set out in "Data and access rules" (linked in README.md).
- The app runs on made-up data, or online with `npm run online`. Online, open a screen only once it is connected (docs/03-server.md).
- Screens get data only through functions in `src/data`. Sample data must be made up.
- The database is in `supabase/migrations`; read docs/03-server.md first. The app never writes to a table, only calls actions. A new table needs row rules and a test. One that holds a name or phone number also needs a line in the nightly erasing. The files dated 20261225 to 20261229120000 are on the live project: never edit them, only add new ones.
- Before finishing: `npm test`, `npm run typecheck`, `npm run lint`.

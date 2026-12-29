# The server and database

The database is on a Supabase project in Mumbai since 26 December 2026, holding two made-up societies: Green View and Palm Court. Sign-in, the resident's home, reporting a payment, the receipt, the committee's home, payment checks and "Not fully paid" list, the gate, phone alerts, notices, broken things, safety, the community hall, expenses, the expense report, monthly statements, people, paying back credit, monthly bills, setting up a new society, and guards are connected. More than one flat for a person is not. Everything else still runs on the app's own made-up data. The rules it follows are in "Data and access rules" (linked in README.md).

## What is here

| Place | What it holds |
|---|---|
| `supabase/migrations/` | The files that build the database in order: tables, who can read what, then the actions for people, money, the gate, shared things and photos, then phone alerts and later additions |
| `supabase/config.jsonc` | Settings for the Supabase command line, as it made them. Nothing in it is sent unless someone runs `config push`, which we don't use |
| `supabase/made-up-society.sql` | One made-up society, Green View, for trying the app online |
| `supabase/made-up-new-society.sql` | A second one, Palm Court, handed over but not set up yet |
| `supabase/tests/rules.mjs` | The tests, run with `npm run test:db` |
| `supabase/tests/world.mjs` | Two made-up societies and a small Postgres that runs inside Node. No Docker or account is needed |

## How it works

- **Reading:** the app reads tables, and row rules decide what comes back.
- **Changing:** the app can't write to any table. It calls an action, such as `check_payment`, which checks the rule first. A refusal is one short code, such as `own_flat`, which the app will turn into words.
- **Who you are:** worked out from the confirmed phone number on every request, so a changed number or a move-out closes access at once. The sign-in itself must still stand and must have been made with a code sent to the phone, so signing a lost phone out also closes it at once.
- **A second yes:** see "Second yes, lost phones and limits" below.
- **Money:** whole paise. The app uses rupees today, so it must convert.
- **Joining the committee:** once a society is open, `set_committee` and `add_person` only ask. `answer_committee` needs a member from another flat than the one who asked. For the same reason, nobody else can change a committee member's phone number: they leave the committee first, and join again. Once a society is open, two members who share no flat must stay, so nobody can be left alone.
- **Credit when someone moves out:** it is held for whoever paid it, unless someone who lived with them then is still in the flat. The next resident never gets it. A committee member from another flat records when it is paid back, and it then counts as money spent.
- **Adding a table:** turn on row security, write its rule in the same migration, and add a test. The tests fail for a table left open.

## Running the app online

```bash
npm run online
```

It opens at http://localhost:8082. Use 9800000001 (Sarah), 9800000002 (Anita) or 9800000003 (the gate phone) with the code 123456. `npm run web` still runs the made-up version, without the internet.

- The project's address and publishable key are in `.env.local`, which git ignores. On another computer, make it again with `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- `src/server.ts` makes the connection, `src/data/online.ts` holds everything the app asks, and `src/online-session.tsx` is the online session.
- Online, `accessFor` in `src/session.tsx` opens only what is connected, so made-up data is never shown as real. To connect a part: add its questions to `online.ts`, supply them in the online session, open its access, and add tests to `online-test.tsx`.
- While the app is open, everything is read again every minute, after every change it sends, and when it comes back to the front. A home looks for a visitor every 5 seconds. The gate reads its visitors every 3 seconds while a flat is being asked, and every 15 seconds otherwise. Nothing is read while the app is in the background.
- The gate is in `src/data/online-gate.ts` (what it asks the server) and `src/online-gate.ts` (what the gate phone remembers). The guard's 60 seconds count from this phone's clock.
- A restarted gate phone asks for the guard's PIN again. The server keeps the last shift open until it is ended or the next one starts.
- After 60 seconds without an answer the guard sees one number to call. On a phone this opens the dialler with the number filled in; the guard starts the call. The test numbers may belong to real people, so don't call them.
- The server shows a guest code once. The phone that made it keeps it until the day ends or the person signs out; other phones of the same home don't show it. It can be cancelled there until the guest has come in.
- **A wrong answer about a visitor:** the flat calls the gate, and the guard changes it under "A flat changed its answer" (`src/app/visit-change.tsx`). The app offers this for 30 minutes after an answer, and never for a guest with a code. The first answer in the app stands; only the guard can change it.
- **Daily help** (`20261227140000_daily_help.sql`, on the project since 27 December 2026): a flat adds a maid, cook, driver or other daily helper once (`src/app/helper-*.tsx`). The guard lets them in and out with one tap under "Daily help" (`src/app/gate-helpers.tsx`), and the flat sees the days and times.
  - **The helper says yes first** (`20261229210000_helper_says_yes.sql`, on the project since 29 December 2026): the first time they come after a flat adds them, the guard asks whether they work for that flat (`helper_homes.works_here`). Until they say yes, the flat sees no days and gets no messages, and afterwards only days from then on. Those already on a list are asked too.
    - After a no they are not let in as daily help for that flat, and the flat can't add them again for 7 days. Each no tells the flat that they came, so it must not be able to ask every day. The guard can undo an answer for an hour.
    - It must be on the project before an app with this question goes out. An older gate app doesn't ask, so it can't let in someone who has not said yes to any flat: update gate phones straight after.
  - One phone number is one person in a society, whoever they work for. Each flat writes its own name for them and sees only that. The guard sees names and flats, never the number. The committee sees none of it, not even in the record of changes, and helpers are not in the daily visitor counts.
  - An entry ends when the flat takes them off, or when nobody who lived in the flat when it was added still does. New people in a flat start with an empty list.
  - The times are the gate's. Someone who works for two flats shows the same times to both, and the screen says so.
  - A guard who forgets an exit doesn't block the next day: after 16 hours the person no longer counts as inside. A wrong tap can be undone for an hour. A flat sees 90 days at most.
  - **Messages when they come and leave** (`20261228140000_who_is_coming.sql`, on the project since 28 December 2026): each home turns them on for each person (`helper_homes.tell`), off at the start. The gate phone asks for the message 10 seconds after the tap, so that Undo is in time. A gate phone that is closed within those seconds sends none.
  - Not built: days off, wages, and blocking someone for the whole society. Tell the lawyer, and put it in the privacy notice.
- **Parcels** (`20261227150000_parcels.sql`, on the project since 27 December 2026): for a delivery the flat can also answer "Leave it at the gate", in the app or when the guard calls. The delivery person doesn't go in, and the guard keeps the parcel.
  - There is no new table: the visit's answer is `gate`, and its `left_at` is when the parcel was collected. The guard sees it under "Parcels to collect" (`src/app/gate.tsx`), however old, until it is ticked off. The flat sees it on its home and under `src/app/parcels.tsx`, for 90 days at most.
  - The guard ticks it off, or the flat taps "I have it" if the guard forgot. Either can be undone for an hour.
  - An older copy of the app on a gate phone shows this answer as "Do not let in", so update gate phones first.
  - Not built: a photo or number of the parcel, a reminder for one that stays, and an alert when it arrives after a phone call.
- **I am moving out** (`20261229150000_moving_out.sql`, on the project since 28 December 2026): `move_outs` holds who leaves which flat, alone or with everyone at home, the last day and a UPI ID. The home and the committee read it (`src/data/online-moving.ts`). It must be on the project before an app with these screens goes out, because the home page reads it.
  - `ask_to_move` takes one open request a flat, from someone who lives there. `cancel_move` is for anyone at home. `close_move` is for a committee member from another flat, not before the last day.
  - Closing ends only that home for someone who has another. With no other, it is the same as `end_person`, which now also closes a request that was still open.
  - It is erased after 1 year, with its copies in the record of changes.
- **Fire safety** (`20261229120000_fire_safety.sql`, on the project since 28 December 2026): `safety_items` takes three more kinds, and `society_settings.fire_not_needed` holds the parts that the committee says the building doesn't need. A part with something on the list can't be marked as not needed, and adding something takes the mark away. Where the society stands is worked out in `src/data/safety.ts`, not stored.
- **Water** (`20261229090000_water.sql`, on the project since 28 December 2026): `water_times` are the committee's usual times, `water_supplies` is each time it came. Everyone in the society reads both, the gate phone only during a shift. Only a guard on shift writes when it came (`src/data/online-water.ts`).
  - Water that is running is not written down twice, so two gates make one entry. Without a "stopped" it no longer counts as running after 12 hours. Either tap can be undone for an hour.
  - Neither table holds a name, so neither is in the nightly erasing. The record of changes knows which gate did it.
- **Who is coming** (`20261228140000_who_is_coming.sql`, on the project since 28 December 2026): the guard adds the company of a delivery or the last 4 digits of a cab's number (`visits.company`, `visits.plate`), and a home can say beforehand what to do with one (`src/app/coming-*.tsx`, `expected_visits`).
  - `log_visit` looks for one that fits the flat, the day and the company or number, and answers at once with `answered_how = 'told'`. Each is used once. It counts only while the person who said it still lives there.
  - The gate can't read `expected_visits`, and neither can the committee, not even in the record of changes. So a guard can't tell someone at the gate which name to give. But a company is not proof: anyone can say "Amazon". The home is told by an alert each time, and the page says that the guard won't ask.
  - A home can add 20 a day. The same company or number again changes the answer instead.
  - An older copy of the app still works, without the new questions.
- **Privacy page** (`20261227170000_consent.sql`, on the project since 27 December 2026): after signing in, nothing opens until the person agrees (`src/app/consent.tsx`). Guards agree one by one, after their secret number. The text is in `src/data/privacy.ts` and docs/04-privacy.md.
  - `consents` keeps who, which version, the language and when. A row can be closed, never changed or removed, not even with the master key.
  - A change of wording needs a higher `PRIVACY_VERSION`; a test fails until it has one. Everyone is then asked again.
  - "I no longer agree" is on the same page, under Language, then Privacy. It erases the alerts and the emergency number at once and signs them out. The committee sees "Stopped using Nestly" in People or Guards.
  - The app does the asking. The database doesn't refuse someone who hasn't agreed: what it would give them is only what they may see anyway.
- **Erasing after 1 year** (`20261228090000_erase.sql`, on the project since 28 December 2026): Supabase's timer (`pg_cron`) runs `private.erase_old()` every night at 3. What goes and what stays is in docs/04-privacy.md.
  - It is all or nothing, and a missed night is made up for by the next.
  - The record of changes still can't be changed, not even with the master key. Its lock opens only for copies of what is due to go.
  - A new table that holds a name or phone number needs a line in `erase_old()`, and in `copy_goes()` if its changes are recorded.
  - To see that it ran: `select * from private.erasings order by at desc limit 7`. It holds numbers only. If a night is missing, `cron.job_run_details` says why.
- **Emergency** (`20261227160000_emergency.sql`, on the project since 27 December 2026): a button on every resident's home opens "Who do you want to call?" (`src/app/emergency.tsx`) with the guard, one family member and 112. Opening it calls nobody, and each call opens the phone's dialler, where the person still presses call.
  - The family member is each person's own choice. Nobody else can read it, and it isn't kept in the record of changes. It is erased when the person moves out.
  - The phone keeps its own copy of the numbers (`src/data/emergency.ts`), so that the same buttons are there when the app opens without internet. Signing out removes it.
  - The app waits at most 6 seconds for the server when it opens (`src/online-session.tsx`), because renewing a sign-in without internet can take half a minute. After that the emergency calls are shown, and the home screen follows if the answer still comes.
  - Not built: an alarm on the gate phone. It could come late or not at all, and people might rely on it.
- **Calls:** "Call the guard" and "Call" the secretary open the phone's dialler with the real number (`src/use-call.ts`). The guard's is the first gate's phone, the secretary's the longest-serving committee member. A browser shows the number instead.
- **Who came to my home** (`src/app/who-came.tsx`, read by `src/data/online-arrivals.ts`) shows a flat its visitors and daily help of the last 90 days. The row rules were there already: only people who live in the flat, and only from the day they moved in. It is asked for when the screen opens, not every minute. A helper taken off the list disappears from it.
- **Visitors each day** (`src/app/visitor-days.tsx`) shows the committee how many came on each of the last 14 days, from `visit_counts`. It is asked for when the screen opens, not every minute.
- **A wrong answer about a payment:** "Checked payments" in Committee work (`src/app/checked.tsx`) lists the answers of the last 60 days that still stand, never the member's own flat's. `correct_payment` adds a second record with the opposite answer and keeps the first. A receipt whose payment was withdrawn is no longer shown to the flat; if the money is found after all, a new receipt with a new number goes out at once. When the flat has a newer payment waiting, that one must be checked first. The answer can't change once the money has been paid back.
- **Another amount in the bank than the flat reported** (`src/components/bank-amount.tsx`), in whole rupees: `check_payment` gets `p_amount`, and the receipt and the dues use it. More than is due counts for the next bill. For an answer already given, the app turns it to "missing" and then to "found" with the new amount, so the flat gets a new receipt; if the connection drops in between, trying again goes on from there.
- **WhatsApp:** the guest code, the receipt, asking family to pay, the committee's reminder and the message to a new society open WhatsApp with the words written, in the language of the person sending (`src/use-whatsapp.ts`, `src/whatsapp.ts`). Nestly sends nothing itself: the person taps Send in WhatsApp. A reminder opens the chat of someone in that flat (`whoToRemind`: whoever lives there before an owner elsewhere, family last); for the others the person chooses who gets it. Without WhatsApp, the phone's own list of ways to send opens. "Reminder opened" means WhatsApp was opened, not that the message was sent. On made-up data the buttons only say what would happen. The test numbers may belong to real people, so never tap Send to them.
- Notices, broken things, safety, the hall and expenses are in `src/data/online-shared.ts`. A new notice or answer shows on other phones within a minute. A new notice also sends a phone alert; the others don't.
- A report's photo goes to the private `problems` store under society, flat and a random name. Only that flat and the committee can open it, with a link that lasts an hour. JPEG, PNG and WebP up to 10 MB.
- If the server's answer to a notice or report is lost, sending it again first looks whether it arrived, so nothing goes out twice.
- **Hall:** a resident gets only the day and time of other flats' bookings. If the answer to a request is lost, asking again finds the person's own request instead of saying "taken".
- **Expenses:** bills go to the private `bills` store. The server decides who sees the accounts: `month_totals` gives nothing to anyone else, and the app then hides them. `20261227090000_expenses.sql` adds Plumbing and Gardening and allows an expense without a bill. It was sent to the project on 26 December 2026.
- **Expense report:** `src/app/expense-report.tsx`, made into a PDF on the phone by `src/share-page.ts`. In a browser the print window opens instead. It leaves out cancelled expenses.
- **Monthly statements:** the server adds up the next statement (`draft_statement`), for the committee only. Publishing sends the closing balance that the member compared with the bank. If an expense or payment changed meanwhile, the server refuses and the app shows the new figures. If the answer is lost, publishing again finds the member's own statement instead of making a second one. The first month is the one in which the bank balance is written, so its statement can be made from the 1st of the next month.
- **People:** in `src/data/online-people.ts`, for the committee only. The server decides whether a number is taken, who may answer a request to join, and how much must be paid back to someone who left. If an answer is lost, asking for the same person again makes no second request. Someone with more than one flat can't be moved out in the app, because that would close all their flats.
- **Monthly bills:** `send_bills(month, amount)` bills every flat once. If the amount in the settings is no longer the one the member looked at, nothing is sent. The app offers a month from the 20th of the month before, and a missed month until it ends. `20261227100000_monthly_bills.sql` adds this action and makes `my_dues` count unpaid months as earlier dues. It is on the project.
- **Setting up a new society:** in `src/data/online-setup.ts`. The Nestly team hands a society over with `hand_over_society`, which only the server's own key can call. Until it opens, only its first person gets in; anyone else on its list is told that Nestly is not open for them yet. Each guard gets a 4-digit secret number when they are added. The server keeps it scrambled, so it can be replaced but not read. A removed guard can't be put back with Undo for the same reason. `20261227110000_setup.sql` lets a member take back their answer about an old due, and makes the list wait for a new check after a guard is added or taken off. It is on the project.
- **Guards:** under Committee work, `src/app/guards.tsx`. The committee adds a guard with a secret number, gives a new one, or takes a guard off the list. Taking one off ends their shift, and the gate phone goes back to "Who is on duty?" within 15 seconds. A new number doesn't end a shift, and also lifts the 15-minute wait after wrong tries. The gate phone's own list is read again every minute, when a shift ends, and when a shift can't start.
- **Faster reading:** `20261227120000_faster_reads.sql` changes how the row rules are asked, not who sees what. Without it, every bill of every society is checked one by one, which took 2.7 seconds with 240 bills. A new row rule should ask `flat_id in (select flat_id from private.my_flats())` before `private.mine(...)`. It is on the project.
- **To try it online:** Palm Court was loaded on 26 December 2026 with the command below. It was set up, opened and billed the same day, so to try the setup again another made-up society is needed. Under Authentication, Sign In / Providers, Phone, add `919800000004=123456` and `919800000103=123456` to the test numbers. Farida (9800000004) sets the society up and puts Rekha on the committee; Rekha (9800000103) confirms the UPI ID.

  ```bash
  npx supabase@3.8.0 db query --remote -f supabase/made-up-new-society.sql
  ```

- To try the gate and a home side by side, open http://localhost:8082 and http://127.0.0.1:8082 in two tabs. Each keeps its own sign-in.
- A receipt goes out when the member answers the next payment or leaves the checking screen. If the phone is switched off first, the server gives it after 5 minutes.
- A flat reminded in the last 7 days shows "Reminder opened" to the whole committee, so two members don't both remind it.

### On an iPhone

- **Today, free:** with `npm run online` running and the iPhone on the same Wi-Fi, open `http://` + this computer's Wi-Fi address + `:8082` in Safari. `ipconfig getifaddr en0` prints the address. Share, then Add to Home Screen, gives it an icon. It gets no alerts and stops when the computer does.
- **An installable app from a link:** needs the paid Apple Developer Program. Either TestFlight, or a build for iPhones registered one by one. Without Xcode, Expo's cloud can make the build. Alerts on iPhone then still have to be written.

## Creating the project (done by a person, about once)

Steps 1 to 8 are done; 5 to 8 were sent from the command line on 26 December 2026. Step 9 was done the same day.

Use made-up data only. Real residents wait for what docs/04-privacy.md lists as missing, the security review and the lawyer's answers.

1. Create an account and a project at supabase.com. Choose the region **South Asia (Mumbai)**; it can't be changed later. Keep the database password in a password manager. The free plan is enough for now. It pauses after a week without use and has no automatic backups.
2. In the Data API settings, turn off **Automatically expose new tables**. Do this before sending the database.
3. In this folder, sign in and connect to the project. Pick it from the list.

   ```bash
   npx supabase@3.8.0 login
   ```

   ```bash
   npx supabase@3.8.0 link
   ```

4. Look at what would be sent, then send it. Without `--remote` these commands use a database on this computer, not the project.

   ```bash
   npx supabase@3.8.0 db push --remote --dry-run
   ```

   ```bash
   npx supabase@3.8.0 db push --remote
   ```

5. Under Authentication, Hooks, set **Before User Created** to the function `private.before_user_created`. A number on no list then gets no account.
6. Under Authentication, Sign In / Providers, open **Phone** and turn it on. It needs a message provider even for test numbers. The word `placeholder` in each box is enough: no real message can then be sent.
7. On the same page, fill **Test Phone Numbers and OTPs** with made-up numbers and fixed codes: country code, no plus sign, commas between (`919800000002=123456`). **Test OTPs Valid Until** is required. Anyone who knows a test number and its code can sign in as that person, so remove them before real residents join.
8. On the same page, turn off **Email**. Nestly signs in by phone only.
9. Load the made-up society. It stops without changing anything if the project already has a society.

   ```bash
   npx supabase@3.8.0 db query --remote -f supabase/made-up-society.sql
   ```

The app needs only the project's address and its **publishable** key. The **secret** key skips every rule: never put it in the app, this folder, or a chat.

## Phone alerts

Online since 26 December 2026; all six steps below are done. Tried on the virtual Android phone: an alert arrived within seconds with Nestly closed, in English and Hindi, a tap opened the visitor, and nothing arrived after signing out. On 27 December notice alerts were tried there too: with Nestly closed and open, and next to a visitor's alert. A bill's alert has only been tested on this computer. Not yet tried on a real phone.

**If no alerts go out,** look for `FIREBASE_KEY is not set` in the server's log: `npx supabase@3.8.0 logs --remote --service functions`. It happened on 28 December 2026, when the key had been replaced by an empty value. Steps 3 and 4 below put it back.

When a guard saves a visitor, the gate phone calls `supabase/functions/alert`. It checks that the caller can see that visit, asks the database for the phones of the people living in the flat, and sends each an alert through Google's Firebase in that phone's language.

- A visitor's alert goes once, within 2 minutes, and never after an answer.
- **Bills and notices** (`20261227130000_news_alerts.sql`, on the project since 27 December 2026): the committee phone calls the same sender after sending. Everyone in the society is told, owners who live elsewhere too, but not the sender. A bill's alert goes only to flats that owe something. Each notice, and each month's bills, is told once and only within an hour of sending. If the committee phone loses the internet right after sending, no alert goes; the bill or notice is still on every home screen.
- A bill's alert has no amount and a notice's alert has no words from it: others may see the phone, and a notice can be taken down. A tap opens home for a bill, and Notices for a notice. Opening Nestly takes both out of the phone's tray.
- **Daily help** (on the project since 28 December 2026): a third kind, only for homes that asked for it. It says that the person has come in or left, once each. A tap opens home.
- A delivery or cab that the home said was coming sends an alert too, saying what the guard does.
- The phone's own settings show three kinds, "Visitors at the gate", "Bills and notices" and "Daily help", and each can be turned off there.
- A tap opens the visitor who has waited longest. If two wait at once, that may not be the one in the alert.
- If an alert fails, nothing else changes: the guard calls the flat after 60 seconds.
- Phones are kept in `private.alert_phones`, which no app user can read. Signing out, moving out or a new number removes them. A person keeps their newest 5 phones.
- The visitor's name passes through Google and shows on the phone. Tell the lawyer and put it in the privacy notice.
- Android only. An iPhone needs a paid Apple Developer account and a different way of sending. Browsers and Expo Go get no alerts.
- The words come from docs/02-wording.csv. `npm run words` also writes the small copy that the server uses; deploy again after changing them.

Steps 1 to 4 are for a person, about once:

1. At https://console.firebase.google.com create a project. Google Analytics is not needed. The free plan covers alerts and needs no card.
2. In the project, add an Android app with the package name `com.nestly.app`. Download `google-services.json` and put it in this folder. Skip the other steps the page shows. Git ignores the file.
3. Open Project settings, Service accounts, and choose Generate new private key. This file is a secret: leave it in Downloads, and never put it in this folder or a chat.
4. Give the key to the server. Put the file's real name in place of `KEY-FILE`, then delete the file. The command sends nothing if it can't find the file; without that check it would replace a working key with an empty one. If the key ever leaks, delete it in the same place in Firebase, make a new one and repeat this step.

   ```bash
   test -s ~/Downloads/KEY-FILE.json && npx supabase@3.8.0 secrets set FIREBASE_KEY="$(base64 -i ~/Downloads/KEY-FILE.json)"
   ```

5. Send the database file, then the sender. Repeat the second command after changing the sender or its words.

   ```bash
   npx supabase@3.8.0 db push --remote
   ```

   ```bash
   npx supabase@3.8.0 functions deploy alert --use-api
   ```

6. Build the online app for a phone with `npm run apk:online`. Alerts need a new build, because `google-services.json` goes inside the app.

## Second yes, lost phones and limits

`20261229180000_security.sql`. On the project since 29 December 2026. It must be there before an app with these screens goes out, because the committee's page reads `list_asks`.

- **Someone new, another flat for someone, and a new number** for another person or a gate phone: once a society is open, `add_person`, `add_home`, `change_phone` and `change_gate_phone` only write a request in `list_asks`. `answer_list` needs a member from another flat than the one who asked. Before opening, and for a member's own number, it is done at once.
  - Asking for the same again is asking once. A newer number takes the place of the last. A request ends when either person leaves, and any member can take it back (`take_back_list`).
  - The name and number are kept only while it waits. Who asked and who answered goes after 1 year, with the nightly erasing.
  - Someone added for the committee needs two answers: one to be added, then one to join.
  - A home sees who was added to it for 7 days, with a way to call the secretary.
- **Lost phones:** `sign_out_phones` closes someone's phones, by themself or by one committee member. `sign_out_gate` does the same for a gate phone and ends its shift. Both are in the record of changes. The number still works, so a stolen SIM card must be blocked by the phone company.
- **A committee that can always answer:** two members who share no flat must stay. If a society has fewer already, the Nestly team has to help. Taking a third member off still needs only one member.
- **Limits:** a flat sends at most 20 reports and 40 photos a day and holds 3 hall bookings to come. A society adds at most 100 bill photos a day. Names and words are no longer than the app lets anyone type.
- **At the gate:** a visitor can be answered for 24 hours. The guard gets a number to call only after the flat has had its minute.
- **Photos** are made anew on the phone before they are sent, so the place where they were taken is not in them (`src/photo.ts`).

## Not built yet

- Connecting the rest of the committee's work, and the rest of what residents have
- Working without internet at the gate. The app says that it can't reach the server, and the guard can try again
- Choosing between flats, for someone who has two. They see the one they live in
- Real code messages. India needs the sender and message text registered first, and each message costs money
- Alerts on iPhones, and alerts about safety dates, broken things, the hall and payments
- Meetings, vendor links, consent, data requests and support visits, so tests 14 and 16 are waiting
- App screens for changing someone's name or kind of home once a society is open. The database is ready for them
- A message to the old number when a number changes, and a code to the new one before it is saved

## To check on the real project

- Checked on 26 December 2026: the tables, rules, actions and permissions online are the same as in the tested copy, and someone who isn't signed in can't read any table or call an action.
- The tests run on Postgres 19 inside Node, with small stand-ins for Supabase's sign-in and photo storage. Repeat them once on the real project.
- Checked on 26 December 2026: a number on no list is refused with `not_listed` before any message is tried, so strangers can't run up a message bill. Email sign-up is refused too.
- The three test numbers stop working only after 10 years. Remove them before real residents join.

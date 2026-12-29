# Nestly

One app for a residential society: residents, committee and guards, each with their own sign-in level.
The plan is in [docs/01-plan-to-mvp.md](docs/01-plan-to-mvp.md). The database is online, and `npm run online` runs the parts of the app that are connected to it: see [docs/03-server.md](docs/03-server.md). What people are told about their data, and what is still missing before real residents, is in [docs/04-privacy.md](docs/04-privacy.md).

| Document | What it answers |
|---|---|
| [Requirements](https://claude.ai/artifact/Kic8B5rUQPoeAL8uY11JHW) | What the first version must do, and how far each part is |
| [User journeys](https://claude.ai/artifact/BfCWeLmeAk7CiL8qipMi2w) | What each person does, step by step |
| [Data and access rules](https://claude.ai/artifact/3j7skBeq2Uq6csNirthbuR) | What is stored, who can see or change it, and the tests that prove it |
| [Design guide](https://claude.ai/artifact/SwCVDbykM2P9tGnaVqSfiX) | Colours, type, components, wording rules and real screens |

These four links are private until their owner shares them. If the design guide and `src/theme.ts` differ, the code is right; correct the guide.

Everything runs on made-up data for now. No message is sent and no money moves. No one is phoned either, but online the gate and "Call the resident" on a report open the phone's dialler with a number filled in.

## Run it

```bash
npm install
```

```bash
npm run web
```

To open it on a phone, install Expo Go from the phone's app store, run the command below, and scan the code it shows. The phone and the computer must be on the same Wi-Fi.

```bash
npm start
```

| Sample sign-in | Who |
|---|---|
| 9800000001 | Resident, with a visitor at the gate |
| 9800000002 | Committee member, who is also a resident |
| 9800000003 | Gate phone. Pick a guard, then PIN 1234. Guest code 482913. Block A says yes, B says no, C does not answer. C-204 has said beforehand: Swiggy may come in, keep Amazon at the gate, let in cab 4821, once each |
| 9800000004 | First person of a new society, Palm Court. Checks the flats, UPI ID and people, then opens it to everyone |
| 9800000005 | Tenant. Sees no Society accounts until the committee turns them on |
| 9800000102 | A Palm Court neighbour. Works once the society is open; choose them for the committee to confirm the UPI ID |
| 9800000103 | Rekha in A-103, who has earlier dues. Shows a bill once the first bills are sent |

The message code is always 123456.

- **Community hall:** it starts off. Sign in as 9800000002, open Committee, Committee work, App settings, and turn it on. Then sign in as 9800000001 to ask for a day.
- **Safety:** the same committee sign-in starts with one fire extinguisher past its date and one close to it.
- **Fire safety:** as 9800000001 open Safety, then Fire safety, to see where the society stands. As 9800000002 open it under Committee work to write a date, or to say that a part is not needed.
- **Something is broken:** report it as 9800000001, answer it as 9800000002 under Broken things, then sign back in to see the answer.
- **Who came to my home:** as 9800000001 answer the visitor at the gate, then open it from the home page.
- **A delivery or cab is coming:** as 9800000001 open I am expecting someone. On made-up data the gate only knows C-204's: as 9800000003 log a Swiggy delivery for C-204 and the answer is there at once.
- **Water:** as 9800000003 tap Water has come, then sign in as 9800000001 and open Water on the home page. The usual times are changed as 9800000002, under Committee work, Water.
- **A helper who is new to a flat:** as 9800000003 open Daily help and tap Came for Jonali. The guard first asks her whether she works for A-301.
- **Messages about daily help:** as 9800000001 open Daily help, then Lakshmi. Real messages need the online app on a phone.
- **Notices:** write one as 9800000002 under Committee work, then see it on the home page as 9800000001.
- **Accounts for tenants:** sign in as 9800000005 and see that Society accounts is missing. Turn it on as 9800000002 under Committee work, App settings, then sign in as 9800000005 again.
- **Moving in:** as 9800000002 open Committee work, People, Add a person. Put them in A-301, which owes ₹5,000, with any 10-digit number starting with 6 to 9 that is not used here. Sign in as 9800000200 (Mr Das) and agree under New people and numbers. Then sign in with the new number to see what a new resident sees.
- **Joining the committee:** as 9800000002 open Committee work, People, Dev, and choose Put on the committee. Sign out, sign in as 9800000200 (Mr Das) and answer under New committee members. Dev's number is 9800000202.
- **A new phone number:** as 9800000002 open Committee work, People, Meera, and choose Change phone number. Agree as 9800000200, under New people and numbers. The old number, 9800000205, then stops working. For Mr Das, who is on the committee, that person has to leave the committee first.
- **A lost phone:** under Language, I lost a phone. For someone else, as 9800000002 open People, then the person. For the gate, open Guards, then Phone at Gate 1. On made-up data nothing is signed out.
- **I am moving out:** as 9800000202 (Dev, B-104, ₹500 credit) tap Language, then I am moving out. Choose everyone at home and today. Then confirm it as 9800000002, under Moving out in the Committee view, and see where to pay him back. 9800000202 and 9800000203 can no longer sign in.
- **Moving out, recorded by the committee:** as 9800000002 open Committee work, People, and move out Omar (A-102), who has ₹1,000 credit. It then waits under Money to pay back. Omar's number, 9800000201, can no longer sign in.
- **Society accounts:** add an expense as 9800000002 under Committee work, then open its bill as 9800000001. The Expense report there can be sent as a PDF from a phone, or printed from a browser.
- **Monthly statement:** as 9800000002 open Committee work, then Monthly statements, and publish November. 9800000001 then sees it under Society accounts.
- **Signing out keeps** the hall, safety, water, broken things, notices, expenses, statements, people who moved out and Palm Court data. Closing or reloading the app clears it.

## Builds without Expo's cloud

`npm run android` and `npm run ios` build on your own computer, with no monthly limit.

- **Android:** needs Java 17 and the Android SDK. Android Studio is not needed.
- **iPhone:** needs a Mac with Xcode.

### Android, on this Mac

Java 17 is installed through Homebrew, and the SDK is in `~/Library/Android/sdk`. Tell each new terminal where they are:

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home ANDROID_HOME=~/Library/Android/sdk
```

Start the virtual phone and leave it running:

```bash
$ANDROID_HOME/emulator/emulator -avd Nestly_Phone
```

In a second terminal, after the same `export` line, build and open the app. Changes to the code then show at once:

```bash
npm run android
```

To make an app file (APK) for a real phone:

```bash
npm run apk
```

`npm run apk:online` makes the same file connected to the server.

The file is `android/app/build/outputs/apk/release/app-release.apk`. Without Nestly's own key it is signed with a public test key, and the build says so: that file is for trying out only.

### Nestly's own signing key

Make it once, yourself, before the app goes to residents:

```bash
sh scripts/make-signing-key.sh
```

It puts the key and its password in `~/Nestly-key`, outside this folder. Copy that folder to two safe places. Whoever has it can make an app that phones accept as Nestly; without it, nobody can update the app. From then on `npm run apk` and `npm run apk:online` use it by themselves (`plugins/signing-key.js`). A phone that has a copy signed with the test key must uninstall it once.

## Change the wording

All wording is in [docs/02-wording.csv](docs/02-wording.csv). Edit the Assamese, Bengali or Hindi column, then run `npm run words`.
The app doesn't read the "Reviewer correction" column; copy accepted corrections into the language column.
Hindi letters need their own fonts, so screens take `Text` from `src/components/text.tsx`, not from React Native.

## Where things are

| Folder | What |
|---|---|
| `src/app` | Screens, one file each. `_layout.tsx` decides which sign-in can open which |
| `src/session.tsx` | Who is signed in, and what each role can open |
| `src/data/hall.ts`, `safety.ts`, `problems.ts`, `notices.ts`, `expenses.ts`, `statements.ts`, `water.ts`, `moving.ts` | Rules for hall bookings, safety dates, broken things, notices, expenses, statements, water and moving out |
| `src/data/list-asks.ts` | The second yes for new people and numbers |
| `src/data/extras.ts` | The made-up data for those |
| `src/data/sample.ts` | The made-up data. Supabase replaces it |
| `src/components` | Shared buttons, lists and drawings |
| `src/i18n` | Languages |

## Checks

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run lint
```

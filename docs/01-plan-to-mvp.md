# Nestly: plan to MVP

22 December 2026 · Draft for review

## 1. Summary

**Promise:** dues are collected on time, and residents can see where every rupee went.

**Reference customer:** a complex of about 100 families in Guwahati, run by a volunteer committee.

**Recommendations**

| Topic | Recommendation |
|---|---|
| MVP | 11 capabilities (section 5): 10 cut from the 34 "must-haves" in the requirements PDF, plus visitor access |
| Platform | One Expo (React Native) codebase for Android, iOS and web |
| Backend | Supabase, hosted in Mumbai. Free while building, $25 a month once real resident data goes in |
| First release | Pilot with 1 society, then 3, before any stranger society |
| Visitor and gate access | In the MVP, by your decision on 22 December 2026, as a small version: log, approve, exit. The PDF had deferred it |

**Three findings that change the plan**

1. **The Assam Apartments Act, 2006 has been repealed**, so the app must not be designed around it (section 4).
2. **₹4,000 a year per society barely covers running costs at 10 societies** (section 7).
3. **India's main data protection duties start in mid-May 2027**, probably during the pilot. Privacy work belongs in the MVP.

## 2. Top 20 problems (business analyst view)

The ranking is a judgement based on the PDF, the mockups and how often each problem affects a 100-family complex. It has not been tested with residents or committees yet; step 1 in section 8 covers that.

**Release key:** MVP = first pilot. R2 = before selling to societies we don't know. Later = after about 20 societies.

| # | Problem today | Who feels it | What the app does | Release |
|---|---|---|---|---|
| 1 | Dues are paid late and the secretary has to chase people | Management | Raises bills automatically, shows who owes what, prepares reminders | MVP |
| 2 | Residents don't know how their money is spent | Residents | "Where your money went" page with bill photos | MVP |
| 3 | Payments can't be matched to flats; receipts are missing | Both | Records the UPI reference; the treasurer confirms; a receipt is issued | MVP |
| 4 | Accounts live in registers and personal Excel files | Management | Simple cash book with categories and a running balance | MVP |
| 5 | Complaints get lost in WhatsApp groups | Residents | Complaint with photo, owner, due date and status | MVP |
| 6 | Important notices are buried in chat | Residents | Notice board with pinned and urgent notices | MVP |
| 7 | The list of owners, tenants and contacts is out of date | Management | Flat and resident register | MVP |
| 8 | Meetings are poorly announced and decisions forgotten | Both | Meeting calendar with agenda, RSVP and uploaded minutes | MVP |
| 9 | In an emergency nobody knows whom to call | Residents | One-tap call to the guardhouse; emergency directory | MVP |
| 10 | Vendors get work by phone and nobody tracks it | Management, 3rd parties | Job link the vendor opens to see and update one job | MVP |
| 11 | One person can approve spending alone, which causes disputes | Both | Second approval above a limit the society sets | R2 |
| 12 | Fire, lift and tank service dates are missed | Management | Safety dates with alerts, brought forward on 25 December 2026. The fire certificate's date was added on 28 December 2026; photos of certificates stay in R2 | MVP |
| 13 | Records disappear when the committee changes | Management | Document store and handover pack | R2 |
| 14 | Year-end audit takes weeks of paperwork | Management | Excel and PDF export for the auditor | R2 |
| 15 | Older residents struggle with English and small text | Residents | English, Assamese, Bengali and Hindi, with large text throughout | MVP |
| 16 | Water tanker cost and quantity are disputed | Both | Tanker log with cost per flat | R2 |
| 17 | Nobody is sure which guard is on duty | Residents | Guard roster and "on duty now" widget | R2 |
| 18 | Visitor and delivery entry is uncontrolled | Residents, guards | Guard logs the visitor; the resident approves or refuses | MVP |
| 19 | Clubhouse and parking bookings clash | Residents | Community hall booking, brought forward on 25 December 2026. Parking stays later | MVP |
| 20 | Reliable plumbers and electricians are hard to find | Residents | "Trusted local pros" list | Later |

## 3. Areas of the app and who can do what

One app, with the area decided by the person's role. A person can hold more than one role: a treasurer is also a resident.

| Area | Who | Can do | Must not see |
|---|---|---|---|
| **Resident** | Owners, tenants, family paying from elsewhere | See and pay own dues, view spending, raise complaints, read notices, RSVP to meetings, call the guard | Other flats' dues; hidden phone numbers |
| **Management** | Secretary, treasurer, committee members | Bill, confirm payments, record expenses, assign complaints, publish notices and meetings | Other societies |
| **3rd party: vendor** | Plumbers, lift and tank contractors | Open a job link, see that job only, update its status, add a photo | Resident lists, dues, accounts |
| **3rd party: guard** | Guards at the gate | Log visitors, request approval, record exits, check guest codes, call a flat | Dues, accounts, complaints, full resident profiles |
| **Admin (us)** | Nestly team, web only | Set up societies, name each society's first committee member, import residents, watch usage, support | Resident data, unless support access is switched on; each access is logged and visible to the committee |

In the MVP, vendors use an expiring web link, not an account, so a plumber doesn't have to install an app. Guards use the app on one shared gate phone, signed in to that gate. Each guard picks their name and enters a PIN at the start of a shift, so every entry shows who made it. Tenants see their own bills by default; each society decides whether they see full accounts.

**Decided 23 December 2026: the MVP has three simple roles.** They are resident, committee and guard. Fine-grained control comes later.

- Every committee member can do all committee work, including money. Titles such as secretary and treasurer are only labels.
- **One exception, decided 23 December 2026:** a new UPI ID needs two committee members. One enters it and another confirms it. Until then, residents keep paying to the old one. This includes a society's first UPI ID, so the first bills wait for it.
- **Decided 24 December 2026:** the committee sees only how many visitors came each day, not who visited which flat. Committee members still see their own flat's visitors.
- **Decided 24 December 2026:** when a flat pays more than it owes, the extra stays as credit and comes off its next bill.
- **Decided 25 December 2026:** when a society joins, unpaid dues from before come in as one opening amount per flat. The committee checks every amount before the first bills go out.
- **Decided 24 December 2026:** if a flat answers neither the app nor the guard's phone call, the visitor stays outside.
- The first person we name for a society sets it up and is a committee member. They choose the other committee members and guards. There is no separate super admin yet.
- At least one person must always stay on the committee.
- Two protections stay from day one, because they are hard to add later: people see only their own flat's dues and their own society, enforced in the database; and every money or role change records who did it.

**What each sign-in can do in the MVP**

| Function | Resident | Committee | Guard |
|---|---|---|---|
| Pay own maintenance, see own receipts | Yes | Yes, for their own flat | No |
| See society spending | Yes | Yes | No |
| Report a problem and follow it | Own reports | All reports, and assigns them | No |
| Read notices | Yes | Yes, and writes them | No |
| Approve a visitor, make a guest code | Own flat | Own flat | No |
| Log visitors, check guest codes, record exits | No | No | Yes |
| See past visitors | Own flat | Own flat, plus daily counts for the society | Last 24 hours |
| See who has not paid, send reminders | No | Yes | No |
| See payments waiting to be checked | No | Yes | No |
| Check payments, record expenses, raise bills | No | Yes | No |
| Add people and choose their role | No | Yes | No |

A committee member is a resident first, so they sign in once and get both views. These limits must be enforced in the database, not only by hiding buttons.

### After the MVP: detailed role rules

The decisions below stand, but are not built in the MVP.

**Decided 22 December 2026: only the treasurer handles money.** Other committee members can see it but not change it. Any committee member can send a payment reminder.

**Decided 22 December 2026: the secretary approves a stand-in treasurer.** Proposed details:

- The treasurer or the secretary names a committee member and sets a start and end date. Access ends by itself on the end date, and the secretary can end it sooner.
- The secretary cannot approve themselves. If the secretary is to be the stand-in, another committee member approves.
- The whole committee is told when a stand-in starts and ends.
- The treasurer keeps their own access. Every action is recorded under the name of the person who did it.

**Decided 22 December 2026: the secretary confirms the treasurer's own maintenance payment.** Nobody confirms their own payment. The same applies to a stand-in treasurer's own payment; if the secretary is the stand-in, the treasurer or another committee member confirms it (proposed). This is the only exception to "only the treasurer".

**Decided 23 December 2026: each society has a super admin.** We name one person when the society joins. They act as secretary at first and give out the first roles. They can then hand the secretary role to someone else and stay on as super admin. The super admin has limits: some secretary and treasurer work is closed to them. The exact split below is proposed.

| Function | Super admin | Secretary | Treasurer |
|---|---|---|---|
| Give out and remove roles | Yes | Confirms each change after the first handover | No |
| Correct flats and residents, manage the gate phone and guard PINs | Yes | Yes | No |
| Assign complaints, publish notices and meetings | No | Yes | Yes |
| See individual flats' dues and payments | No | Yes | Yes |
| Check payments, record expenses, raise bills | No | No | Yes |
| Confirm the treasurer's own payment | No | Yes | No |
| Approve a stand-in treasurer | No | Yes | No |
| Change the society's UPI ID or bank details | No | Confirms the change | Enters the change |

Proposed details:

- Super admin and secretary are two separate roles that one person can hold at the start. While they hold both, they can do what the secretary can. On handover, the secretary powers move to the new person at once and the super admin keeps only the first column.
- The super admin can never be the treasurer or a stand-in treasurer. Otherwise the person who gives out roles could also give themselves the money.
- If the super admin is also a resident, they keep the normal resident view of their own flat.
- They sign in by phone number like everyone else. We also record an email address, used only to recover access.
- Every role change is recorded, and the whole committee is told.
- There is always exactly one super admin. If they leave or lose access, we name a replacement only on a written request from the committee.

**Decided 23 December 2026: after the first handover, the secretary confirms each role change.** During setup, the super admin gives out roles freely. Proposed details:

- A change to the secretary's own role is confirmed by another committee member, never by the super admin.
- A change takes effect only once it is confirmed. Until then the old roles stay in place.
- If nobody on the committee can confirm, we step in only on a written request from the committee.

## 4. Rules and regulations

This is product research, not legal advice. A Guwahati lawyer and a CA should confirm it before the first paying society.

| Area | What we found | What the app must do |
|---|---|---|
| **Apartment law** | The Assam Apartments (Construction and Transfer of Ownership) Act, 2006 is on the state's official repealed list, repealed by the Assam Repealing Act, 2022 [1][2] | Cite no section of it. Keep quorum, notice period, late fees and voting rules as settings each society fills in from its own bye-laws |
| **RERA** | Assam RERA has accepted that a flat owners' association can file complaints [3] | Store the society's registration details and documents. Don't show "RERA Confirmed" unless someone has really checked |
| **Data protection (DPDP)** | Rules notified 14 November 2025. Most duties start 18 months later, in mid-May 2027. They include a clear consent notice, telling people about breaches without delay, and answering data requests within 90 days [4][5] | Consent screen at first login, access and deletion requests, breach plan, logs kept for at least a year |
| **Children's data** | Needs verifiable consent from a parent or guardian [4] | Don't collect names or details of anyone under 18 |
| **Visitor data** | Visitors' names, numbers and photos are personal data too, so the DPDP duties above are likely to apply | Collect name, flat, purpose and phone number only. No ID numbers and no photos. Show a notice at the gate. Hide entries from the app after 90 days and erase them after 1 year (proposed; the data rules appear to require a year, so a lawyer must confirm) |
| **GST on maintenance** | 18% applies only if a member pays more than ₹7,500 a month **and** the society's turnover is over ₹20 lakh a year. It then applies to the full amount [6] | Warn the treasurer when both limits are crossed. Leave GST invoices for later |
| **UPI** | "Collect" requests are being withdrawn; QR and payment links that open the UPI app are the supported route [7] | Use QR and payment links only. Money goes straight to the society's bank account |
| **SMS** | Every sender must complete DLT registration [8] | Allow time for this before SMS login goes live |

**For the lawyer:** which law new Guwahati associations now register under, who counts as responsible for resident data (us or the society), whether online notices and votes are valid, how long visitor entries may be kept, and how unpaid dues can be recovered.

**Not researched yet:** Assam fire certificate, lift and security-agency rules. Until then, the committee types each safety date itself, and the app says nothing about what the law requires.

## 5. MVP scope (product owner view)

**Goal:** one real society completes a full monthly cycle, from bill to payment to published statement, without a parallel Excel file.

| # | Capability | Done when |
|---|---|---|
| 1 | Login and roles | A resident logs in by phone OTP and sees only their flat. An automated test proves they cannot read another flat's or society's data |
| 2 | Society setup | Our team adds blocks and flats, imports 100 flats from Excel and names the first committee member. Bad rows are listed with the reason. That person checks the flats, enters the UPI ID and chooses the committee and guards. Old unpaid dues come in as one amount per flat. Before the first bills go out, the committee checks those amounts and a second member confirms the UPI ID |
| 3 | Maintenance billing | The treasurer raises one month's bills for every flat in one action, fixed or per square foot. Running it twice does not bill twice |
| 4 | Pay and confirm | The resident pays by UPI and submits the reference number. It shows "Awaiting confirmation" until the treasurer confirms, then a receipt appears. Part payments work, and any extra comes off the next bill |
| 5 | Dues dashboard | Totals by society and block match the flat-level list exactly. The treasurer can send a reminder on WhatsApp |
| 6 | Expenses and statement | An expense needs an amount, category and bill photo. The monthly statement shows opening balance, income, expenses and closing balance |
| 7 | Complaints and job links | A complaint moves through Open, Assigned, Fixed and Closed. A vendor can update only the job in their link |
| 8 | Notices and meetings | Management publishes a notice or a one-off or repeating meeting. Residents get a push alert, can RSVP, and can open the minutes |
| 9 | Directory and emergency call | One tap opens the phone dialler with the guardhouse number |
| 10 | Privacy and audit trail | Consent is recorded. Every bill, payment and expense change keeps who, when, and the old and new values. Nothing is silently deleted |
| 11 | Visitor access | The guard logs a visitor in under 30 seconds. The resident gets an alert and taps Approve or Refuse. With no answer in 60 seconds, the guard is prompted to call the flat and records the answer. A resident can create a one-day guest code. Entry and exit times are saved, and entries made without internet sync later |

**Visitor access stays small.** It leaves out ID scanning, face recognition, number-plate cameras, gate hardware and delivery-company links. Daily help was left out at first and added on 27 December 2026.

**Out of the MVP:** online voting, late fees, in-app subscription billing, booking of anything besides the community hall, vendor marketplace, customisable widgets, automated WhatsApp messages, and a full SOS system.

**Pilot success measures** (proposed targets)

- 70% of flats have logged in or opened a payment link in the first month
- 80% of the month's dues recorded in the app
- Statement published within 5 days of month end
- 90% of visitors logged in the app, checked against the paper register for one week
- Treasurer spends less time on accounts than before, by their own estimate

## 6. Gaps between the brief, PDF and mockups

| Gap | Proposed resolution |
|---|---|
| Your brief needs iOS; the PDF says Android only | Both, from one codebase |
| Your brief includes access; the PDF defers it | In the MVP, small version. Needs a gate phone and guard training |
| There is no mockup for the gate or for visitor approval | Design both in step 2 |
| Your brief includes meetings; the PDF only has AGM tools, later | Simple scheduling and minutes in the MVP; voting later |
| Your brief needs a 3rd-party area; the PDF has no such persona | Job links in the MVP |
| The PDF says Assamese at launch, then schedules it for months 4–6 | Decided 22 December 2026: English, Assamese and Bengali for everyone in the MVP. Hindi added 25 December 2026. More languages later |
| The PDF lets the resident or secretary mark a payment as paid | Residents can only submit; the treasurer confirms. Otherwise dues can be marked paid with no money received |
| Fees mockup: "18 families remaining", but the blocks add up to 21 (3 + 10 + 8) | Calculate every total from flat-level data |
| Fees mockup: percentages mix money and flats. Block C is 83% by flats but 82% by money | Always use money, and label it |
| Home mockup: guards on duty, with photos | R2. It needs someone to maintain a roster, and guards' consent for photos |
| Setup mockup: societies set themselves up and appear "Verified" | Our team does setup in the MVP; no automatic "Verified" badge |

The visual style works well: large text, plain words and one clear action per screen. Keep it. Two setup mockups were identical, so there are three distinct screens so far. The payment screen matters most and has not been designed yet.

## 7. Platform and cost

### Recommended stack

| Part | Choice | Why |
|---|---|---|
| Android, iOS and web | **Expo (React Native) with TypeScript** | One codebase. The web version also serves WhatsApp links, vendor job links and our admin panel |
| Database, login, files | **Supabase**, Mumbai region | Standard Postgres suits billing data, and access rules sit in the database. It can be moved elsewhere later |
| App builds | On our own Mac, with Android Studio and Xcode | Free and unlimited. Expo's cloud is a backup: 15 Android and 15 iOS builds a month free [9] |
| Push alerts | Expo push service | No charge per message |
| WhatsApp | Share links the treasurer taps to send | Free, and needs no business API |

**Decided 23 December 2026: React Native with Expo.** The options compared:

| Option | One codebase for Android and iOS | Fit for Nestly |
|---|---|---|
| **React Native with Expo** | Yes, and web | Best fit. The same code also serves the WhatsApp payment links, vendor links and our admin page |
| Flutter | Yes, and web | Good second choice. Its web pages are a weaker fit for links opened on cheap phones |
| Kotlin with Compose Multiplatform | Yes. iOS has been stable since May 2025; web is still in beta [13] | Good if the team already knows Kotlin well. The web links would need separate work |
| Fully native (Kotlin and Swift) | No, two apps | Best phone integration, but close to double the work. Nothing in the MVP needs it |

Check on a cheap Android phone early: gate alerts arriving while the phone is locked, UPI links opening the payment app, and entries made without internet. If one of these falls short, that part alone can be written in Kotlin inside the Expo app.

Firebase's database suits linked billing records less well than Supabase, and its SMS login is quoted at about $0.07 per message in India, against ₹0.18–0.25 from local providers [8].

### Cost by stage

| Stage | What you pay |
|---|---|
| Build and demo with made-up data | **₹0**, using free plans and test phone numbers |
| Android release | $25 once |
| iOS testing and release | $99 a year. Apple has no free way to share the app with pilot users |
| Real resident data | $25 a month for Supabase Pro |
| Login SMS | About ₹0.25 each |
| Gate phone | One Android phone with mobile data per gate, paid for by the society. Get a local quote; the pilot can use a spare phone |

**Don't put real data on Supabase's free plan.** It has no automatic backups and pauses after a week without use [10]. The PDF requires daily backups, which start on Pro.

**Google Play timing:** new personal developer accounts must run a closed test with 12 testers for 14 days before release [11]. The pilot society can supply the testers.

### Does ₹4,000 a year work?

| At 10 paying societies | Per year |
|---|---|
| Income (10 × ₹4,000) | ₹40,000 |
| Supabase Pro ($300) and Apple ($99), at an assumed ₹90 per dollar | about ₹35,900 |
| **Left for SMS, domain, tax, legal advice and support** | **about ₹4,100** |

The 3-month free trial makes the first year worse. ₹4,000 is about ₹3.30 per flat per month for 100 flats. Automated WhatsApp would cost more: 10 messages a month to 100 flats is about ₹1,400 a year per society at the reported ₹0.115 each [12], a third of the fee.

**Proposal:** keep the pilot free, then test ₹10 per flat per month (₹12,000 a year for 100 flats). Published competitor prices are inconsistent, roughly ₹3–25 per flat per month, so get real quotes first.

## 8. From plan to MVP

| Step | Output | Move on when |
|---|---|---|
| 1. Validate | Interviews with 3 committees, 10 residents and 3 guards; lawyer and CA questions sent | The top 10 problems hold up, and one society agrees to pilot |
| 2. Design | Clickable screens for pay, confirm, statement, complaint, gate entry and visitor approval | 5 people, including 2 older residents, can pay without help; 2 guards can log a visitor without help |
| 3. Foundation | App skeleton, roles, society setup, import, audit trail | Data separation tests pass |
| 4. Money | Billing, payment, dues, expenses, statement | A made-up 120-flat society balances to the rupee |
| 5. Community | Complaints, job links, notices, meetings, directory | Checks 1–10 pass on Android and iOS |
| 6. Gate | Guard screen, approvals, guest codes, offline entry | Check 11 passes on a cheap Android phone with the internet switched off and on |
| 7. Pilot | Security review, Supabase Pro, guard training, one live society. Billing goes live first, the gate second | One full monthly cycle is complete and the measures are reviewed |

Steps 1, 2 and 3 can overlap. Registering a business, DLT and store accounts involve outside approvals, so start them during step 1.

**Step 3 progress (23 December 2026):** the app skeleton is in this folder; [README](../README.md) says how to run it. Built, on made-up data: sign-in, the three roles, the four languages, the resident's home, answering a visitor at the gate, making a one-day guest code, paying maintenance and seeing the last receipt, the committee's payment checks and "Not fully paid" list with reminders, the committee's home screen, and the guard's gate: logging a visitor, waiting for the flat or phoning it, checking a guest code and recording exits. The flat's reply is made up on the gate phone, and a code made by a resident does not reach the gate. Committee answers and gate entries last until sign-out or a restart, and do not reach the resident yet; both need the server. If someone leaves the payment app without saying what happened, home asks "Did the payment go through?" and does not ask for money again. No payment app opens yet; that needs the society's real UPI ID. The app builds on our own Mac and runs on a virtual Android 16 phone; it has not been tried on a real phone. Its Android ID, `com.nestly.app`, can change until the first Play Store upload, not after. Everything else opens a "not ready yet" screen. Still to do in this step: Supabase with its access rules, society setup, resident import and the audit trail.

**Society setup progress (25 December 2026):** built on made-up data. The first person checks the flats, writes the UPI ID, chooses the committee and guards, then opens the society to everyone. A committee member from another flat confirms the UPI ID, and the committee checks each old due; nobody checks their own flat's. Any committee member then sends the first month's bills, and each flat sees its bill with any earlier dues on a separate line. Every flat pays the same amount. Residents report that they have paid, a committee member from another flat checks it against the bank, and a receipt follows or the flat is told it was not found. Not built: our team's import from Excel, the bills of later months, amounts per square foot or per flat, part payments and overpayments, changing people after opening, and guard PINs and the gate phone for a new society.

**Optional features (25 December 2026):** the committee turns them on in App settings, and residents see nothing of one that is off. The first is the community hall: residents see which times are taken, without names, and ask for a morning, evening or whole day up to the end of the month after next. A request holds its time until a committee member from another flat answers. Not built: billing the hall charge, and closing the hall for repairs.

**Safety (25 December 2026):** everyone gets emergency numbers, what to do in a fire, and the dates of safety checks. The whole committee is alerted inside the app from 30 days before a date until the new date is written. Not built: alerts on a locked phone and to the Nestly team, both of which need the server, and photos of certificates.

**Something is broken (25 December 2026):** a resident says what is broken and where, adds words or a photo, and sends it. The committee sees every report with unanswered ones first, and says someone is coming or it is fixed. The flat sees each answer on its home page and can say it is still broken. Not built: voice messages, sending a job to a vendor, alerts on a locked phone, and telling other flats that a shared problem is already reported. Before photos are uploaded, the location hidden inside each one must be removed.

**Notices (25 December 2026):** any committee member writes one, reads it once more and sends it to every flat. It stays on each person's home page until they open it, and comes after a visitor at the gate or money due. The committee can take one down; the record of it stays. It is not translated. Not built: alerts on a locked phone, urgent or pinned notices, and notices for one block.

**Society accounts (25 December 2026):** the committee adds an expense with its amount, what it was for, the day it was paid and a photo of the bill. Everyone sees this month and the two before it: maintenance received, money spent, and each expense with its bill. An expense is never deleted; it can be cancelled with a reason, and then stays in the list uncounted. Any one committee member can add an expense alone, until the second approval planned for R2. Not built: correcting an expense without cancelling it.

**Monthly statement (25 December 2026):** the committee writes the bank balance once, for the start of the first month. After a month ends, a committee member adds any other money received as one amount, such as bank interest, compares the closing balance with the bank, and publishes. Everyone then sees the opening balance, money in, money out and closing balance. A published statement never changes; a later correction is carried into the next one. One member can publish alone. Not built: telling residents that a statement is out, credit held for flats, several kinds of other income in one month, and a printed or PDF copy.

**Database (25 December 2026):** the tables, access rules and actions for everything built so far are written and tested on this computer. 20 of the 22 tests in “Data and access rules” pass; the other two wait for vendor links and support visits. On 26 December 2026 it was put on a Supabase project in Mumbai, holding one made-up society. The app signs in to it and shows a resident's bill, takes their payment report, lets a committee member from another flat check it, and shows the receipt. The gate is connected too: guard shifts, visitors, the resident's answer, guest codes and exits, with open screens updating by themselves. Android phones get an alert for a visitor even when Nestly is closed; it is tried on a virtual phone, not yet on a real one. The rest is not connected yet. See docs/03-server.md.

**Notices and broken things online (26 December 2026):** both work on the server for residents and the committee, with private photos. Tried with two people side by side, and a photo from the virtual Android phone. A new notice sends a phone alert since 27 December 2026; a broken thing does not yet.

**Safety, the hall and expenses online (26 December 2026):** all three work on the server for residents and the committee. The committee records each expense with its kind, amount, day and a photo of the bill. Plumbing and Gardening are new kinds. An expense can be saved without a bill, and then says "No bill" to everyone who sees the accounts.

**Expense report (26 December 2026):** one month's total, the total for each kind and every expense, on screen and as a PDF to send on WhatsApp or print, in the reader's language. It shows the last three months, like Society accounts. The monthly statement, with bank balances, is separate.

**Monthly statements online (26 December 2026):** the committee writes the bank balance, compares each month with the bank and publishes it. Owners read it under Society accounts. Publishing on the live project can first be tried from 1 January 2027, because a month must be over.

**People online (26 December 2026):** the committee sees everyone, adds a person, changes a phone number, records that someone moved out, asks for a new committee member, gives the second yes, and writes down credit paid back.

**Monthly bills (26 December 2026):** from the 20th, the committee's home says it is time for the next month's bills. A member looks at the amount for each flat and the total, changes it if needed, and sends them all at once. Every flat is billed the same amount, due by the end of the month. What a flat still owes shows as earlier dues, and money paid ahead comes off by itself. A sent bill can't be changed.

**Setting up a new society, online (26 December 2026):** the first person checks the flats, writes the UPI ID and checks the committee and guards, then opens Nestly to everyone. After that a member from another flat confirms the UPI ID, the old dues are checked, and the first bills go out. Adding a guard now asks for a 4-digit secret number, which the guard writes at the gate.

**Guards in an open society (27 December 2026):** the committee adds a guard with a 4-digit secret number, gives a new one if it is forgotten, and takes a guard off the list, which ends their shift. Two guards can't have the same name, because the gate phone shows only names.

**Putting a wrong answer right (27 December 2026):** a resident who tapped the wrong answer about a visitor calls the guard, who changes it. A guest code can be cancelled until it is used. The buttons to call the guard and the secretary now ring them.

**Visitor counts and payment corrections (27 December 2026):** the committee sees how many visitors came each day, never who or to which flat. A wrong answer about a payment can be put right for 60 days, by any member from another flat; both answers stay on record.

**The amount that reached the bank (27 December 2026):** when the bank shows another amount than the flat reported, the committee writes the real one. The receipt and what is still due follow it.

**WhatsApp messages (27 December 2026):** every WhatsApp button now opens WhatsApp with the message written: a guest's gate code, a receipt, asking family to pay (amount, date and the society's UPI ID), a kind reminder for dues, and telling a new society about Nestly. The person reads it and taps Send themselves, so it costs nothing.

**Alerts for bills and notices (27 December 2026):** Android phones with alerts on are told when a bill or a notice arrives, owners who live elsewhere too. The alert never shows an amount or the notice's words. On the project and tried on the virtual phone with notices; the first bill alert goes out with the next bills.

**Accounts for tenants (25 December 2026):** decided: each society chooses, starting at no. Everyone on the list is an owner, a tenant or family. The committee can show the accounts to tenants in App settings. The app and the database follow the same rule, except that the app has no owners or family living elsewhere yet.

**Credit when someone moves out (25 December 2026):** the database now holds it for whoever paid it, and never gives it to the next resident. The committee moves people out under People, and records refunds under Money to pay back.

**New residents (25 December 2026):** the committee adds them under People once a society is open. They see what the flat owes, but nothing the last resident reported, paid or booked.

**Daily help (27 December 2026):** after comparing Nestly with MyGate. A flat adds its maid, cook, driver or nurse once; the guard then lets them in with one tap, and the flat sees which days they came. The committee does not see who works for whom. Not built: wages and days off. Messages on arrival came on 28 December 2026.

**The helper says yes first (on the project since 29 December 2026):** knowing a phone number was enough to see when someone comes and goes. Now the guard asks a new helper once whether they work for that flat, and the flat sees nothing until they say yes. After a no, the flat waits 7 days before it can add them again.

**Leave it at the gate (27 December 2026):** a third answer for deliveries. The guard keeps the parcel until the flat collects it; the guard ticks it off, or the flat does. Not built: reminders and parcel photos.

**Emergency button (27 December 2026):** on every resident's home. It opens large buttons for the guard, a family member they chose and 112, and works without internet once they have signed in. It only makes phone calls: no alarm at the gate.

**Privacy page (27 December 2026):** asked once after signing in, in the person's own language: what is kept and why, who sees it, how long, and their rights. Saying no signs them out, and a yes can be taken back later. Guards have their own version. What is still missing before real residents is in [04-privacy.md](04-privacy.md).

**New resident home (28 December 2026):** after comparing Nestly's screens with MyGate's; the [design](https://claude.ai/artifact/Uc5uKU2hFUwR9cwHzsPqRn) was approved first. The four main jobs are large tiles with an icon, words and how things stand. The rest is the list below, now with icons, and Emergency and Call the guard share one bar. "Who came to my home" lists visitors and daily help of the last 90 days by day, for the people of that flat only. It does not say who at home let someone in. Not yet tried with an elderly resident.

**"I have already paid" (28 December 2026):** beside Pay on the home page and the payment page, for someone who paid at the bank or in another app. It asks once more, then tells the committee, which looks in the bank account as for any other payment. It is reported as the full amount due; if they paid another amount, the committee writes what it finds. It can't be taken back by the resident. Not built: a reference number or a picture of the payment.

**Who is coming (28 December 2026, on the project):** after comparing Nestly with MyGate.

- The buttons for a visitor have a tick, a parcel or a cross beside the words.
- The guard says which company a delivery is from, and the last 4 digits of a cab's number. The home sees both.
- A home can say beforehand that a delivery or a cab is coming, and what the guard should do. It works once, that day only. The guard is not told what is expected, only gets the answer at once when the company or number fits.
- A home can ask for a message when its daily help comes and leaves, person by person. It starts off.
- Left for later on purpose: answering from the alert itself, because a wrong tap could let a stranger in, and speaking instead of typing. Both wait until elderly residents have tried the app. Switching between two flats waits until someone needs it.

**Water (28 December 2026, on the project):** the committee writes when water usually comes. The guard taps "Water has come" and "Water has stopped". Everyone sees how today stands, and the last 7 or 30 days.

- It is hidden until the committee has written a time.
- A day without an entry says "No water written down", not "no water", because the guard may have forgotten.
- The usual times are the same every day. Not built: every second day, an alert when water comes, writing down a time later than it happened, and tankers (number 16 in the list above).

**Fire safety (28 December 2026, on the project):** one page shows everyone where the society stands on seven parts: the fire certificate, extinguishers, alarm, pump and hoses, the electrical check, fire drills, and stairs and exits. Each is in date, close, out of date, not written down, or "the committee says it is not needed here".

- The page never says that a building is safe or meets the law. The seven parts are what most buildings have, not a legal list, and it says so.
- The committee types the last day printed on the certificate, because official Assam forms disagree on how long one lasts. It is told 60 days before, for the other parts 30.
- Not built: a photo of the certificate, and an alert on the phone when a date is close.

**I am moving out (28 December 2026, on the project):** a resident says that they are leaving, under Language: only them or everyone at home, the last day, and a UPI ID for money the society owes them, if they want. The page lists what is still open: dues or credit, parcels, daily help, hall bookings, and a reminder about keys.

- Nothing closes until a committee member from another flat confirms it, on the last day or later. Until then anyone at home can take it back.
- A whole home leaves in one go. Someone who came to live there after it was sent stays, and so does an owner who lives elsewhere.
- Credit is held for whoever paid it, as before. The pay-back page shows the UPI ID and who wrote it, which may not be the person who paid.
- The committee can still record a move itself under People, such as for someone who leaves early or doesn't use the app.
- Not built: an alert to the committee's phones, changing the day without taking it back first, a no-dues letter, and choosing between two flats. Dues don't block a move: they stay with the flat.

**Joining the committee (decided 25 December 2026):** once a society is open, a second member from another flat must agree. Before it opens, the first person still chooses the committee alone. Since 29 December 2026 two members from different flats must always stay, so a committee can't be left with nobody to agree. Still open: in a committee of two, a member who has lost their number for good needs the Nestly team, unless a third member joins first.

**A second yes for homes and numbers (29 December 2026, on the project):** whoever is on a home's list, or holds a number on it, sees its visitors and can let people in. So once a society is open, one committee member asks and a second one, from another flat, agrees before someone is added or a number changes, a gate phone's too. The home is told for a week who was added. A lost phone can be signed out by one member, or by the person themself. Details are in [03-server.md](03-server.md).

**New phone numbers (25 December 2026):** the committee changes a resident's number under People. A committee member changes only their own. If they have lost the old one, another member takes them off the committee, changes it, and asks for them to join again.

**Step 2 progress:** the first clickable version of the six flows is ready for testing: [Nestly MVP screens](https://claude.ai/artifact/KtCHdLJQS9vCqPf1mtAVCF) (private until shared). Three first visual directions (Neon night, Passbook, Big signs) were rejected on 22 December 2026 as generic and loud. The "Calm directions" page has two replacements, designed with elderly residents in mind: D "My window" (clickable) and E "Morning letter" (three still screens). **Decided on 22 December 2026: D, "My window".**

The page to test is now "My window prototype": **one app with one sign-in**. The phone number decides the access level: resident, committee member or guard. The earlier "MVP flows" page is kept for reference only.

- **Sign-in:** language, phone number, then a code by message. The gate phone then asks which guard is on duty and for their PIN.
- **Resident:** gate approval, maintenance, a receipt, accounts, reporting a problem and following it, a code for an expected guest, notices.
- **Committee member:** two views, "My home" and "Committee", with a switch at the top. In the committee view, each window in the drawing is a flat, and lit windows have paid. Payments are checked one at a time, with Undo. "Committee work" has monthly bills, adding an expense with its bill photo, broken things, writing a notice, and people. Undo stays until the next answer or until they leave the screen; in the real app the receipt must go out only then. Nobody is shown their own flat's payment to check. The reference number is optional: without one, the committee matches by flat, amount and day.
- **New society:** the first person checks the flats, enters the UPI ID, chooses the committee and guards. A second committee member confirms the UPI ID, then the first bills go out.
- **Guard:** one question per screen, a large number pad, and a full green or red-brown answer screen with a tick or a cross.
- **Not yet drawn in this style:** meetings, the vendor link, and our own admin page.

**Languages (decided 22 December 2026, Hindi added 25 December 2026): English, Assamese, Bengali and Hindi in the MVP, more later.**

- The app asks for a language when first opened. A "ভাষা / भाषा / Language" button on every home screen changes it at any time.
- Each person chooses their own language, so a guard and a resident can differ.
- All wording is in one list, [02-wording.csv](02-wording.csv), which the app now reads. A new language is one more column, plus a font check if it uses another script.
- Assamese, Bengali and Hindi are drafts. A native speaker of each must correct the list before testing with residents.
- Digits stay 0 to 9, to match UPI apps, bank statements and flat numbers.
- Names appear as they were typed. Notices written by the committee are not translated automatically; whether to write them in more than one language is still open.

**Rules for simple journeys:**

- Home shows the one thing that needs the resident now, then the four main jobs as large tiles. Everything else is a plain list below them.
- One question per screen, answered with large, worded buttons. No hidden menus and no icon without a word.
- Every task ends by saying what happened and what comes next, including when the resident is not sure.
- Residents can phone the guard, or open Emergency, from the bottom of their home at all times. The secretary's number is in the list there.
- Family can pay on a resident's behalf.
- No advertisements anywhere.

### Main risks

| Risk | Response |
|---|---|
| A resident claims to have paid but hasn't | Treasurer confirms against the bank statement; duplicate reference numbers are rejected |
| UPI links behave differently across banks and apps | Test with the pilot society's real account before building the full flow; always show the QR and UPI ID as a fallback |
| Alerts arrive late or the resident misses them, and a queue forms | Call prompt after 60 seconds; guest codes for expected visitors; paper register kept as backup during the pilot |
| Guards change often or skip entries | One simple screen, the guard's own language from day one, 15-minute training, weekly check by the committee |
| Visitor access delays the billing work | Built after billing; the pilot can start without it |
| Residents don't install the app | Paying and reading notices work from a web link. For visitors, the guard calls the flat |
| One society sees another's data | Rules enforced in the database, automated tests, outside security review |
| The volunteer treasurer stops using it | Monthly work kept to four actions: bill, confirm, record, publish |

## 9. Decisions needed

| # | Decision | My recommendation |
|---|---|---|
| 1 | MVP scope | **Decided 22 December 2026:** the 10 items plus visitor access |
| 2 | Which society is the pilot? | One where a team member knows the treasurer |
| 3 | iOS on day one of the pilot, or after? | Build for both, but pay Apple's $99 only when the pilot begins |
| 4 | What price do we test? | ₹10 per flat per month |
| 5 | Is there a registered business? | Needed before DLT, contracts and invoices |
| 6 | Who pays for the gate phone, and how many gates does the pilot have? | The society pays; pilot one gate first |

## Sources

1. [Assam list of repealed Acts](https://legislative.assam.gov.in/sites/default/files/swf1/dms14_alphabetical_repealed_act_final.pdf) (official)
2. [Assam Repealing Bill, 2022, schedule item 7](https://assambidhansabha.org/assets/uploads/bills/en/En_WJENA1663323261.pdf) (official)
3. [LiveLaw on the Assam RERA ruling](https://www.livelawbiz.com/rera/flat-owners-association-can-file-rera-complaint-but-cannot-be-sued-under-it-assam-rera-547680)
4. [Government summary of the DPDP Rules, 2025](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf) (official summary, not the Rules text)
5. [SCC Online on DPDP dates and log retention](https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/)
6. [Business Today on the GST limits](https://www.businesstoday.in/amp/personal-finance/tax/story/gst-on-apartment-maintenance-a-tax-firm-clears-the-air-on-rs7500-rule-confusion-472415-2025-04-17) (April 2025; CA to confirm it is current)
7. [Razorpay UPI FAQ](https://razorpay.com/docs/payments/payment-methods/upi/faqs) and [Cashfree on UPI Collect](https://www.cashfree.com/docs/payments/manage/payment-methods/upi-collect)
8. [Authgear OTP price comparison](https://www.authgear.com/post/best-otp-service-providers/) and [SMS OTP cost in India](https://productgrowth.in/numbers/sms-otp-cost-india/) (third-party figures)
9. [Expo pricing](https://expo.dev/pricing) (official)
10. [Supabase pricing](https://supabase.com/pricing.md) and [regions](https://supabase.com/docs/guides/platform/regions) (official)
11. [Google Play testing rule](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en) (official); [Apple membership](https://developer.apple.com/support/compare-memberships) (official). The $25 Google fee comes from third-party sources
12. [Free Press Journal on WhatsApp India rates](https://www.freepressjournal.in/tech/how-much-does-india-have-to-pay-for-whatsapp-messages-from-october-1) (press report; check Meta's rate card)
13. [JetBrains on Compose Multiplatform for iOS](https://blog.jetbrains.com/kotlin/2025/05/compose-multiplatform-1-8-0-released-compose-multiplatform-for-ios-is-stable-and-production-ready/) and [Kotlin's React Native comparison](https://kotlinlang.org/docs/multiplatform/kotlin-multiplatform-react-native.html) (official; web status read from search summaries)

Competitor prices: [Codingclave's 2026 roundup](https://codingclave.com/blog/best-society-management-app-india-2026) and [its cost guide](https://codingclave.com/guides/society-management-app-development-cost-india-2026), from a vendor that sells a competing product.

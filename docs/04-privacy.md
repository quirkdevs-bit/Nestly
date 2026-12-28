# Privacy

What people are told, and what must still be true or built before real residents use Nestly. This is a draft for a lawyer, not legal advice.

## The page, version 3 (28 December 2026)

As version 2 below, with one more line for residents and the committee at the end of "What we keep, and why":

- If you tell us that you are moving out: your last day and, if you add it, your UPI ID, so that the society can pay back what it owes you. Your home and the committee see them. They are erased after 1 year.

Everyone is asked to agree again, because a UPI ID is something new that is kept.

## The page, version 2 (28 December 2026)

As version 1 below, with one more line for residents and the committee under "What we keep, and why", after the one about visitors:

- Which company a delivery is from, and the last 4 digits of a cab’s number, so that you know what has come.

Everyone is asked to agree again, because which companies come to a home says something about the people in it.

## The page, version 1 (27 December 2026)

Shown in the person's own language after they sign in. The other three languages are in [02-wording.csv](02-wording.csv), under "Privacy". When the meaning changes, raise `PRIVACY_VERSION`, keep this version here and add the new one above it.

It opens with: "This is what Nestly keeps about you. Read it, or ask someone to read it to you." It ends with: "By agreeing you also say that you are 18 or older."

### Residents and the committee

**What we keep, and why**

- Your name, phone number and flat, so that you can sign in and your society can reach you.
- Your bills and payments, for the society’s accounts.
- Your visitors, guests and daily help, with their names and phone numbers, so that you decide who comes in.
- What you report as broken, with its photo, and your hall bookings, so that the committee can answer.
- If you choose to add them: a family member to call in an emergency, and alerts on this phone.

**Who can see it**

- The committee sees your name, phone number, flat, payments, reports and bookings. It does not see your visitors or daily help, only how many visitors came each day.
- The guard sees who comes to your flat. If nobody answers about a visitor, the guard also sees a phone number to call.
- People in your flat see its bills, visitors and daily help.
- Other residents see nothing about you. But if you are on the committee, they see your name and can call you.
- Two companies do work for us: Supabase stores everything in Mumbai, and Google delivers the alerts.
- Nobody uses it for advertising, and it is never sold.

**How long we keep it**

- You see your visitors for 90 days. They are erased after 1 year.
- When you move out, Nestly closes for you. Your phone number is erased after 1 year.
- Bills, payments and receipts stay, because they are the society’s accounts.

**Your choice**

- You can see what is kept about you, have it corrected, or ask for it to be erased. Call your committee.
- You can stop agreeing at any time. Tap Language, then Privacy.
- If the answer does not satisfy you, you can complain to the Data Protection Board of India.

### Guards

**What we keep, and why**

- Your name, and when your shifts start and end, so that the society knows who was at the gate.
- The visitors, guests and daily help you record.
- Your secret number, in a form that nobody can read.

**Who can see it**

- The committee sees your name and your shifts.
- Residents see your name when someone is at the gate for them.
- A company stores it for us in Mumbai: Supabase.
- Nobody uses it for advertising, and it is never sold.

**How long we keep it**

- When you stop working here, your name and shifts are erased after 1 year.

**Your choice**

- You can see what is kept about you, have it corrected, or ask for it to be erased. Call your committee.
- You can stop agreeing at any time. Tap Language, then Privacy.
- If the answer does not satisfy you, you can complain to the Data Protection Board of India.

## What is erased, and when

Every night at 3 (`supabase/migrations/20261228090000_erase.sql`), once it is more than a year old:

- **Visits, guest codes, deliveries and cabs that a home expected, and each day a helper came.** The expected ones were added by `20261228140000_who_is_coming.sql`. A helper stays while a flat still has them, and goes a year after the last flat ended it or moved out.
- **What someone said about moving out**, with the UPI ID, a year after it was confirmed or taken back (`20261229150000_moving_out.sql`).
- **Requests to add someone or change a number** (`20261229180000_security.sql`). The name and number in them go as soon as they are answered.
- **The phone number of someone who moved out**, a year after they left their last flat: in the record of changes, beside credit still owed to them, and in Supabase's list of numbers that signed in. Their name stays, because it is on bills and receipts. The credit is still owed, so the committee should pay it back within the year.
- **A guard who left**, with their shifts and secret number.
- **The proof that they agreed**, for both.

The copies in the record of changes go too. Bills, payments, receipts, expenses and statements stay. An earlier number of someone who still lives here also stays in the record of changes. Erased means gone: there is no way back.

## Missing before real residents

1. **How long problems, hall bookings and notices are kept** is not on the page, and they are never erased. Decide a time for them, the photos included, and add it to the page.
2. **Requests to see, correct or erase** go to the committee by phone. The app doesn't record them yet, or the answer within 90 days.
3. **A way to reach us.** The page names only the committee. The law expects a contact for whoever is responsible, so we need a phone number or email address.
4. **Visitors and daily help never see this page.** Put a notice at the gate. Suggested words: "The guard writes down your name, phone number and which flat you visit, so that the flat can decide. The flat sees it for 90 days and it is erased after 1 year. Questions: ask the committee."
5. **Native speakers** must check the wording. A wrong word here matters more than anywhere else.

## Questions for the lawyer

- Who is responsible for the data: the society, us, or both?
- Is consent the right ground for bills and the resident list, or does the society need them anyway? The page asks for a yes to everything at once.
- Must visits be kept for a year, and may the app hide them after 90 days?
- Is "I am 18 or older" enough? The app never asks for an age.
- May someone who says no still be on the committee's list, so that their flat can be billed?
- Do guards need anything besides this page, as people who work for the society or an agency?

## What the page follows

Rule 3 of the Digital Personal Data Protection Rules, 2025, and sections 5, 6 and 11 to 14 of the Act, as read on a [third-party copy of the rule](https://www.dpdpa.com/dpdparules/rule3.html) and [of the Act](https://www.dpdpa.com/dpdpa-sections.html), not the Gazette: a notice that can be understood by itself, listing what is kept and why; a choice of language; stopping as easy as agreeing; how to use one's rights and complain to the Board; and proof of who agreed. These duties are said to start on 13 May 2027.

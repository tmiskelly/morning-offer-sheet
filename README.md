# Morning Offer Sheet

**Team:** Days Left
**Problem:** Near-date food
**Built at:** Houston Claude Code Impact Lab, December 12, 2026
**Try it live:** https://claude.ai/artifact/52fThBwVDoSAt4QVPuBea2
**Demo video:** https://www.youtube.com/watch?v=JcSPjoamF9Q

## In one line

Each morning, the Retail Sourcing Coordinator gets a ranked list of the pallets that will go past date first, the partners who can hand each one out in time, email drafts to send, and a printed pull sheet for the warehouse.

## Who it's for

**The Retail Sourcing Coordinator at Montgomery County Food Bank.** Today, short-life food moves by what staff happen to know: who distributes tomorrow, who has a cooler, who already has a truck coming. There is no set system. With this, the coordinator starts the day with that knowledge on one page, approves the offers that make sense, and hands the warehouse lead a sheet of paper.

## What it does

It reads exports MCFB can already pull. It gives every pallet a hand-out-by date using MCFB's own grace period guide, ranks what must move, and matches each pallet to partners by distribution day, cold storage, trips already planned, and whether they take same-day offers.

The coordinator's morning then has four moves:

1. **Approve the routine plan.** One click approves every offer that rides a truck or dock pickup already planned and needs no phone call.
2. **Work the exceptions, in the order trucks leave.** What's left needs a call, a trip or a decision. It is grouped by departure: this morning, this afternoon, needs a trip, later this week.
3. **Handle a no.** One click moves that food to the next best partner and writes the new email draft. Cases can be edited on any line.
4. **Hand off.** One email draft per partner to copy and send, and a printed pull sheet grouped by truck for the warehouse lead.

On the sample morning (Friday, December 11):

| | |
|---|---|
| Must move in 2 days | 28 pallets, 20,262 lb |
| At risk in 5 days | 63 pallets, 50,941 lb |
| Not yet promised to an order | 42,068 lb |
| Given a suggested home | 40,808 lb (97%), in 116 offers to 39 partners |
| Routine: approved in one click | 59 offers, 22,317 lb |
| Left for the coordinator to decide | 57 offers: 41 need a call, 29 need a trip arranged (13 need both) |
| Can be frozen whole for 3 more months | 9 pallets, 7,786 lb. Another 14 are the right kind of food but already split by open orders |
| Past date under MCFB's rules, held for staff | 6 pallets, 6,375 lb |

## The dependable system for bread and fruit

The brief asks what a dependable system would look like. This is the routine the tool supports, in the order it happens:

1. **Date it the day it arrives.** Retail bread, fruit and prepared food get a hand-out-by date from MCFB's rules at receiving, counted from the pickup day, not the sort day.
2. **Run the list each morning.** Anything with two days or less is at the top, with partners who hand out food in time and already have a truck or pickup coming.
3. **Approve the routine part, call on the rest.** Offers that need no call are approved together. The rest are worked in the order trucks leave.
4. **Move, freeze or pass on.** Bread, milk and dairy get three more months if frozen, but only as whole pallets. So the freeze decision comes before a pallet is split: the page shows which pallets are still whole and warns when the routine plan would split one. Split leftovers are offered to Houston Food Bank with the ready-made draft.
5. **Hold what is past date.** It comes off the offer list and waits for a staff decision.
6. **Log the day.** Placed, frozen, declined and held pounds are copied out as one CSV. Kept daily, that is the waste baseline MCFB does not have today.

## How to try it

1. Open `out/morning_offer_sheet.html` in any browser. No install, no login. It opens on the sample morning.
2. Press **Approve the routine plan**. The "To decide" list shrinks to the exceptions, earliest truck first.
3. Tick a few, change a case count, press **Said no** on one and watch it move to the next partner.
4. Open **2. Tell partners** for the call scripts and email drafts. Open **3. Pull sheet** and print it (Ctrl+P or Cmd+P).

**To use real exports:** press **Use this morning's exports** at the top and drop the CSV files on the page. It recognizes each export by its columns, so file names don't matter. The files are read in the browser. Nothing is uploaded.

From the command line (Node 16 or later, nothing to install):

```
node engine/cli.js --data sample-data --today 2026-12-11 --out out
```

To check a run:

```
python3 tests/verify_output.py .          # needs pandas. Re-reads the raw exports and checks every rule.
node tests/scenario_said_no.js            # approves the routine plan, has two partners say no, reassigns
python3 tests/verify_output.py . out/run_after_no.json
```

Staff with a Claude seat can also upload this folder and the morning's exports to Claude and say "run the morning list." The steps Claude follows are in `skill/near-date-morning-list/SKILL.md`.

## What MCFB told us on the day

- Shelf life follows MCFB's "Expiration Date Grace Periods" sheet and the Feeding America retail rules on its second page.
- Bread and milk get no extension unless frozen, and they must be frozen as whole pallets.
- Sorted boxes are aged from the donation date.
- Partners hear about offers mainly by email.
- The Retail Sourcing Coordinator is the right owner. She starts at 6:30 AM and the first truck leaves at 7:00.
- A person already keys approved adds into Primarius orders.

## What's real and what's faked

**Works today:**

- Date rules for all 55 item codes, in one table staff can edit: `config/shelf_life_rules.csv`. It follows MCFB's "Expiration Date Grace Periods" sheet and the Feeding America retail pickup rules on its second page.
- Ranking, partner matching and quantity splitting. The engine runs inside the page, so dropping in new exports rebuilds the list on the spot.
- Hard rules, verified by `tests/verify_output.py`: no cold food to a partner without cold storage, no offer after a pallet's date, no cancelled distribution, no unplanned load to a partner who said no, no same-day delivery that arrives after doors open.
- The page: one-click routine approval, exceptions grouped by departure, editable cases, "said no" reassignment, email drafts, offer status steps, pull sheet grouped by truck, freeze list, hold list.
- Partner emails in plain words: friendly item names, how the food arrives, and a reply deadline 30 minutes before that partner's truck or pickup. A call script appears where a truck leaves this morning or the partner asks for a call.
- A Spanish version of each partner email, written by Claude at the press of a button when the page is open as a Claude artifact. The plain HTML file works without it and simply has no Spanish button.
- A ready-to-send offer to Houston Food Bank and other food banks for whatever has no home.
- A red alert when past-date pallets are still on the portal or on open orders, and a list of at-risk pallets the plan cannot place yet (unsorted, or fully promised to orders).
- A phone layout for use on the dock.
- A Transportation section on the pull sheet: the load the plan adds to each MCFB truck, in pallets, and any new stop it asks for.
- Whole-pallet freezing, as MCFB does it: the Freeze tab shows which pallets are still whole, a tick freezes one and takes it out of the plan, and it goes on the pull sheet and into the daily log.
- A "copy adds" list of order lines for the person who keys approved adds into Primarius.
- Reassignment keeps every approved offer exactly as approved and never re-offers a pallet to a partner who declined it. `tests/scenario_said_no.js` checks this.
- The date problem: sorted boxes are ranked by donation date, their true age, not the reset received date.

**Faked or stubbed for the demo:**

- **All data is invented** by MCFB for the Lab. No real partner, store or order.
- **16 of 55 rule rows are my reading of the guide** and are marked `confirm`. The big one: its two pages disagree on frozen retail food (1 year past label, or 3 months from pickup). I used the stricter one.
- **15 at-risk pallets still use the fellows' placeholder estimate** because they have no label date and no rule covers them.
- **Pounds per household** in `config/settings.json` is my guess at how much of one food a household can use. It caps how much each partner is offered.
- **Mobile market trucks** are assumed to have room for 4 extra pallets.
- **Distances** are straight lines between ZIP code centers.
- **Approvals and offer status** (sent, yes, staged, out the door) are clicked by hand and saved in one browser only. Two staff cannot share a list yet.
- **The daily log** is a "copy as CSV" button. Nothing stores it for you.
- **Truck capacity is not known.** The Transportation section shows the added load. It cannot say whether the truck has room.
- **The Inbound tab** is a forecast from one week of pickups.
- **Nothing is sent.** There are no partner email addresses in the data. Staff copy each draft into their own email.
- **Spanish drafts are machine translation.** The page tells staff to have a Spanish speaker read each one before sending.

**Data:** `sample-data/` holds the six sample files used, copied unchanged from the Lab repo.

## How it works

Claude wrote the engine with me in one session. The engine is one plain JavaScript file with fixed rules, `engine/engine.js`, and it travels inside the page. That is on purpose: a food safety date should come out the same way every time, and staff can read why. Each pallet's date carries its basis ("label + grace period", "retail pickup rule", "placeholder estimate"). Each offer carries its reasons ("Pantry day tomorrow at 10:00, about 98 households. Already picking up at the dock. Has a cooler.").

Claude does two jobs at run time. Inside the artifact, Claude writes the Spanish version of each partner email. What it receives is the English draft: partner ID, items, quantities and order number, which is operations data MCFB allows in Claude. No donor or neighbor data is involved. The second job is the staff skill: a staff member with a Claude seat can hand Claude the exports, ask why a pallet went where it did, or tell Claude a new date rule to add to the table.

A person makes three decisions: which offers go out, what to do with past-date pallets, and whether to freeze. The tool writes files only. It never writes to Primarius and never sends a message.

## What the food bank would need to use this

- **A morning inventory export from Primarius** with the pallet ID, item code, storage, source, donation date, received date, label date, cases, pounds, location and cases on open orders. Open question: which of these date fields a real export holds.
- **The partner list and distribution calendar from Airtable**, as exports.
- **Open orders and the day's delivery sheet from Primarius**, so the tool knows which trucks and dock pickups are already planned.
- **The owner is the Retail Sourcing Coordinator.** MCFB confirmed this on the day. I suggest the Operations and Inventory manager signs off on the food safety rows of the rules table.
- **Someone to key the adds.** MCFB confirmed a person already keys approved adds into Primarius orders. The pull sheet tab has a "copy adds" list for them. Until the adds are keyed, the next export will offer the same cases again.
- **Answers to two questions:** which frozen rule governs retail food, and how much freezer space is free on a normal day.
- Ten minutes each morning from one person. A Claude seat is not required to use the page.

## Why it lasts, and where else it works

- **It survives the system change.** Feeding America is rolling out a new warehouse system to replace Primarius over the next year or two. This tool reads exports and nothing else, so it carries over as long as the new system can export the same columns.
- **It travels.** Nothing here is specific to Montgomery County except the rules table and the settings file. MCFB's CEO said on the day that what the food bank learns is shared with other food banks. Another food bank would swap in its own rules and drop in its own exports.

## What I'd build next

1. **Order tracking for partners, like a package.** The Primarius orders export already carries the status (Entered, Reviewed, Released, Picked, Confirmed). A status email from each morning's export would tell a partner where its order is without a phone call. This is the CEO's ask, and it needs no change to Primarius.
2. **Keep the daily log.** MCFB does not know today how much short-life food goes to waste. Saving each day's placed, frozen and lost pounds would give that number, and a "pounds rescued this week" figure for donors.
3. **Learn from replies.** Every yes or no fills in the "can take same-day" blank for 32 partners where nobody knows today.
4. **Shared approvals and a yes button for partners**, so two staff can work one list and a partner can answer without an email.

## Team

- Trent Miskelly, solo. Product decisions, staff questions, testing and the demo. Built with Claude in one session.

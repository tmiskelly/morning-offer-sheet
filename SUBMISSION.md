# Submission notes

Draft answers for the submission form, and a script for the demo video. Fill in the video link once it is uploaded.

## Form answers

**Team name:** Days Left

**Team members:** Trent Miskelly

**Which problem:** 1. Near-date food

**Project link:** https://github.com/tmiskelly/morning-offer-sheet

**Live link:** https://claude.ai/artifact/52fThBwVDoSAt4QVPuBea2

**Demo video link:** https://www.youtube.com/watch?v=JcSPjoamF9Q

**What it does: the problem, and how Claude powers your solution**

Grocery stores give Montgomery County Food Bank food that is days from its date. Today it is placed by what staff happen to remember: who distributes tomorrow, who has a cooler, who has a truck coming. Morning Offer Sheet turns the exports MCFB can already pull into a plan for the day. It dates every pallet with MCFB's own grace period guide, matches each one to partners who can hand it out in time, and lets the coordinator approve the routine part in one click and work the exceptions in the order trucks leave. It then gives her a call script and an email for each partner, and a printed pull sheet for the warehouse.

Claude built the tool with me in one session. At run time Claude writes the Spanish version of each partner offer inside the page, and runs and explains the list for staff through a skill. The dating and matching are fixed rules on purpose, so a food safety date comes out the same way every time.

It is built to last and to travel. It reads exports only, so it carries over when Feeding America's new warehouse system replaces Primarius. Nothing is specific to Montgomery County except the rules table, so another food bank can swap in its own rules and exports.

**Who it's for**

The Retail Sourcing Coordinator at MCFB, at the start of her day, before the first truck leaves. The warehouse lead gets the printout. The partner's pantry volunteer gets a plain email in English or Spanish.

**What's real and what's faked**

Real: the date rules for all 55 items, the matching, the approve and reassign flow, the emails, call scripts, Spanish drafts, pull sheet and daily log. Twelve rule checks pass against the raw exports, and again after partners say no.

Faked or assumed: all data is invented by MCFB. 16 of 55 date rules are my reading of the guide and are marked for staff to confirm. Pounds per household and mobile market truck room are my guesses. Approvals are saved in one browser. Nothing is sent, and nothing writes to Primarius. In the video, the Spanish draft is a replay of the draft Claude wrote for that same email in the live page, because the recording browser could not reach Claude. The narration is a synthetic voice.

## Demo video

The finished video is `Days Left - Morning Offer Sheet demo.mp4`: 1 minute 57 seconds, captioned, with a synthetic male narrator. This is the narration, scene by scene.

| Scene | Narration |
|---|---|
| Title | This is Morning Offer Sheet, from team Days Left. |
| The problem | Every morning, grocery stores hand Montgomery County Food Bank food with only days left. Today it is placed from memory, and what nobody can take goes to waste. |
| Her morning | Here is the Retail Sourcing Coordinator's morning. Twenty thousand pounds of food has to move in two days. |
| Drop in exports | She drops in the exports she already pulls. Nothing is uploaded, and nothing writes to the warehouse system. |
| Dates | Every pallet gets a hand-out-by date from the food bank's own rules. |
| Safety alert | First, a safety catch. Five past-date pallets are still on the ordering portal. |
| Freeze first | Bread and dairy get three more months in the freezer, but only as whole pallets. So she decides before the plan splits one. |
| Routine plan | Fifty-nine offers ride a truck that is already going, and need no phone call. |
| One click | One click approves them all. Fifty-seven are left for her judgment. |
| By departure | Those are sorted by when the truck leaves. Each line shows what to add, for whom, and why. |
| Tell partners | Each partner gets a call script and a plain email, with a deadline before their truck leaves. |
| Spanish | Claude writes the Spanish version, right in the page. |
| A no | Then a partner says no. |
| Reassign | One click moves that food to the next best partner, and rewrites the drafts. |
| Pull sheet | The warehouse lead works from paper: a pull sheet grouped by truck, then by rack. |
| Transportation and hold | Transportation sees the load added to each truck. Past-date pallets are held for staff. |
| What stays with people, and what's next | Nothing is sent without her, and nothing changes in the warehouse system. Fixed rules date the food. Claude writes the Spanish, and runs the list for staff. Next up: order tracking for partners, like a package. |
| Close | Tomorrow morning, she starts with a plan, not a memory. Food with days left, and somewhere to go. |

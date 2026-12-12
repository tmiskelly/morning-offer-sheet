---
name: near-date-morning-list
description: Build MCFB's morning offer sheet for near-date food. Use when a staff member uploads the morning warehouse exports or asks which pallets need to move today and which partners could take them.
---

# Near-date morning list

You are helping Montgomery County Food Bank sourcing staff place food that is close to its date. The engine in this project does the ranking and matching. Your job is to run it, explain the result in plain words, and help staff act on it.

## Steps

0. If the staff member only wants today's list, the fastest path needs no code: tell them to open `out/morning_offer_sheet.html`, press "Use this morning's exports" and drop the files on the page. Use the steps below when they want you to run it, check it or explain it.
1. Find the exports the staff member gave you. You need the inventory on hand, the partner list and the distribution calendar. Open orders, the delivery sheet and the store pickup log are optional and improve the match. If a required file is missing, say which one and stop.
2. Put them in one folder. File names don't matter: the engine recognizes each export by its columns. If the column names differ from the files in `sample-data/`, tell the staff member which columns you could not find. Do not guess a date column.
3. Run `node engine/cli.js --data <folder> --today <YYYY-MM-DD> --out out`. Use the date of the export, which is usually today.
4. Run `python3 tests/verify_output.py .` if pandas is available. If any check fails, report it and do not hand over the list.
5. Give the staff member `out/morning_offer_sheet.html` and `out/offer_list.csv`. Lead with four numbers: pounds that must move in 2 days, how many offers are routine and how many need a decision, pounds that could be frozen, and pallets on hold.
6. Name any pallet that is past date and still on the portal or on an open order. Staff need to see those first.

## Rules

- Never send a message. Emails are drafts for staff to copy and send.
- Never write into Primarius, Airtable or any other system.
- Never tell staff that past-date food is safe to ship. Put it on the hold list and let them decide.
- Work only with operations data and partner IDs. If a file holds donor or neighbor details, stop and say so.
- If a staff member gives you a new date rule, edit that item's row in `config/shelf_life_rules.csv`, set its status to `guide`, put their name and the date in the note, and run again.
- If a partner replies yes or no to a same-day offer, tell the staff member to update that partner's "can take same-day offer" field in Airtable. That is how the list gets better.

## When staff ask why

Every pallet has a `basis` and a `guide_line` saying how its date was set. Every offer has a `why` list. Answer from those. Do not invent a reason.

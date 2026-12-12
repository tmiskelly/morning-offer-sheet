# Context for Claude

This project builds the Montgomery County Food Bank (MCFB) morning offer sheet for near-date food.

## Rules that matter

- Operations data only: inventory, pounds, orders, schedules, partner records by partner ID. Never donor names, neighbor records or check images.
- Nothing writes into Primarius or any MCFB system. The engine reads exports and writes files to `out/`.
- Change the engine only in `engine/engine.js`. After any change, run all three test commands below.
- Nothing is sent. Emails are drafts a staff member copies and sends.
- Food safety calls stay with staff. Past-date pallets go on the hold list. Never recommend shipping them.
- Do not change a `guide` row in `config/shelf_life_rules.csv` unless a staff member tells you MCFB's rule changed. Rows marked `confirm` are open questions for staff.

## Where things are

- `engine/engine.js`: the whole engine. Plain JavaScript, no dependencies. It runs in the page and in Node.
- `engine/cli.js`: runs the engine from the command line, writes `out/`, and rebuilds the page.
- `engine/page_template.html`: the page. `cli.js` puts the engine, the rules and the morning's exports inside it.
- `config/shelf_life_rules.csv`: one row per item code. MCFB's date rules.
- `config/settings.json`: horizon, pounds per household, reply-by time.
- `sample-data/`: the invented exports for Friday, December 11, 2026.
- `tests/verify_output.py`: independent checks of a run against the raw exports (pandas).
- `tests/scenario_said_no.js`: approves the routine plan, has two partners say no, and reassigns.

## Run it

```
node engine/cli.js --data sample-data --today 2026-12-11 --out out
python3 tests/verify_output.py .
node tests/scenario_said_no.js && python3 tests/verify_output.py . out/run_after_no.json
```

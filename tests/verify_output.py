"""Independent checks of the engine's output against the raw exports. Uses pandas, not the engine's code.

    python3 tests/verify_output.py . [run.json] [independent pallet dates csv]
"""
import sys, json, pandas as pd
proj = sys.argv[1]
run = json.load(open(sys.argv[2] if len(sys.argv) > 2 else f'{proj}/out/run.json')); T = pd.Timestamp(run['today'])
R = lambda f: pd.read_csv(f'{proj}/sample-data/{f}', dtype=str, keep_default_na=False)
inv, par, cal, od = R('p1_inventory_on_hand.csv'), R('shared_partners.csv'), R('shared_distribution_calendar.csv'), R('p3_orders.csv')
pal = {p['pallet_id']: p for p in run['pallets']}; P = par.set_index('partner_id'); I = inv.set_index('pallet_id')
ok = True
def check(name, cond, detail=''):
    global ok; ok &= bool(cond); print(('PASS ' if cond else 'FAIL ') + name, detail)
off = pd.DataFrame(run['offers'])
# 1 quantities
tot = off.groupby('pallet_id').cases.sum()
free = {k: int(I.loc[k].cases_on_hand) - int(I.loc[k].cases_on_open_orders) for k in tot.index}
check('no pallet offered beyond its free cases', all(tot[k] <= free[k] for k in tot.index))
check('every offer is at least 1 case', (off.cases >= 1).all())
# 2 dates
live = cal[cal.cancelled != 'yes']
bad = []
for o in run['offers']:
    p = pal[o['pallet_id']]
    if not (run['today'] <= o['event_date'] <= p['distribute_by']): bad.append(o['key'])
    ev = live[(live.partner_id == o['partner_id']) & (live.date == o['event_date'])]
    if ev.empty and not P.loc[o['partner_id']].distribution_days.startswith('Daily'): bad.append(o['key'] + ':noevent')
check('every offer lands on a real, non-cancelled distribution on or before the pallet date', not bad, bad[:5])
# 3 storage
bad = [o['key'] for o in run['offers'] if P.loc[o['partner_id']].type != 'Mobile market host' and (
       (I.loc[o['pallet_id']].storage == 'Refrigerated' and P.loc[o['partner_id']].has_cooler != 'yes') or
       (I.loc[o['pallet_id']].storage == 'Frozen' and P.loc[o['partner_id']].has_freezer != 'yes'))]
check('no cold food offered to a partner without cold storage', not bad, bad[:5])
# 4 same-day "no"
bad = [o['key'] for o in run['offers'] if P.loc[o['partner_id']].can_take_same_day_offer == 'no' and o['unplanned'] and P.loc[o['partner_id']].type != 'Mobile market host']
check('no unplanned load offered to a partner who said no', not bad, bad[:5])
# 5 no past-date or undated pallet offered
check('no held (past-date) pallet is offered', all(pal[o['pallet_id']]['days_left'] >= 0 for o in run['offers']))
# 6 orders referenced exist for that partner and date window
bad = []
for o in run['offers']:
    if ' SO' in o['transport']:
        no = [w for w in o['transport'].replace(',', '').split() if w.startswith('SO')][0]
        row = od[od.order_no == no]
        if row.empty or row.iloc[0].partner_id != o['partner_id'] or not (run['today'] <= row.iloc[0].requested_date <= o['event_date']): bad.append(o['key'])
check('every order number quoted belongs to that partner and leaves on or before the distribution', not bad, bad[:5])
# 7 same-day timing
bad = []
sh = R('p3_delivery_sheets.csv').set_index('order_no')
for o in run['offers']:
    if 'today' in o['transport'] and o['event_date'] == run['today'] and o['event_start']:
        if 'delivery SO' in o['transport']:
            no = [w for w in o['transport'].replace(',', '').split() if w.startswith('SO')][0]
            if sh.loc[no].window_given.split('-')[-1] > o['event_start']: bad.append(o['key'])
check('no same-day delivery arrives after doors open', not bad, bad[:5])
# 8 totals vs independent calculation from the earlier pandas run
ind = pd.read_csv(sys.argv[3] if len(sys.argv) > 3 else f'{proj}/out/pallet_dates.csv')
ind['lbs'] = ind.lbs.astype(float); dl = ind.days_left
s = run['summary']
check('held pallets and pounds match the independent calculation', (s['hold_pallets'], s['hold_lbs']) == (int((dl < 0).sum()), int(ind.lbs[dl < 0].sum())), (s['hold_pallets'], s['hold_lbs']))
check('at-risk pallets and pounds match', (s['at_risk_pallets'], s['at_risk_lbs']) == (int(((dl >= 0) & (dl <= 5)).sum()), int(ind.lbs[(dl >= 0) & (dl <= 5)].sum())), (s['at_risk_pallets'], s['at_risk_lbs']))
check('move-today pallets and pounds match', (s['move_today_pallets'], s['move_today_lbs']) == (int(((dl >= 0) & (dl <= 2) & (ind.category != 'Unsorted')).sum()), int(ind.lbs[(dl >= 0) & (dl <= 2) & (ind.category != 'Unsorted')].sum())), (s['move_today_pallets'], s['move_today_lbs']))
check('matched + unplaced = free pounds (within rounding)', abs(s['matched_lbs'] + s['unplaced_lbs'] - s['free_lbs']) <= len(off), (s['matched_lbs'], s['unplaced_lbs'], s['free_lbs']))
# 9 partner load sanity
load = off.groupby('partner_id').lbs.sum().sort_values(ascending=False)
print('heaviest partner loads (lb):', load.head(5).to_dict())
mm = off[off.partner_type == 'Mobile market host'].groupby(['partner_id', 'event_date']).lbs.sum(); print('mobile market adds (lb):', mm.to_dict())
print('ALL PASS' if ok else 'SOME FAILED')

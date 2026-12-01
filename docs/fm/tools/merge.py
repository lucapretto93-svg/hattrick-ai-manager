#!/usr/bin/env python3
"""Cagnetto FM – unisce una rilevazione (scrape.json prodotto da scrape.js) allo storico in docs/fm/data/.

Uso:  python3 docs/fm/tools/merge.py percorso/scrape.json
Idempotente: rilanciarlo con lo stesso file non duplica nulla.
"""
import json, sys, os, datetime

BASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')


def load(name, default):
    p = os.path.join(BASE, name)
    if os.path.exists(p):
        with open(p, encoding='utf-8') as f:
            return json.load(f)
    return default


def save(name, data):
    os.makedirs(BASE, exist_ok=True)
    with open(os.path.join(BASE, name), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))


def main(path):
    with open(path, encoding='utf-8') as f:
        s = json.load(f)
    if s.get('errors'):
        print('ATTENZIONE, errori nello scrape:', s['errors'])
    day = s['scrapedAt'][:10]

    # --- giocatori: stato attuale + storico settimanale ---
    players = {str(p['id']): p for p in load('players.json', [])}
    history = load('history.json', {})
    current = set()
    for p in s.get('players', []):
        pid = str(p['id']); current.add(pid)
        prev = players.get(pid, {})
        p['status'] = 'In rosa'
        p['firstSeen'] = prev.get('firstSeen', day)
        spells = prev.get('spells') or [{'from': prev.get('firstSeen', day), 'to': prev.get('leftOn')}]
        if spells[-1].get('to'):  # rientrato dopo una cessione
            spells.append({'from': day, 'to': None})
        p['spells'] = spells
        players[pid] = p
        snap = {'d': day, 'tsi': p['tsi'], 'sal': p['salary'], 'form': p['form'], 'sta': p['stamina'], 'exp': p['exp'],
                'lead': p['lead'], 'loy': p['loyal'], 'sk': p['skills'], 'st': p['stats'], 'age': p['age'], 'ageDays': p['ageDays'],
                'mv': (p.get('market') or {}).get('median'), 'mvMean': (p.get('market') or {}).get('mean'), 'mvN': (p.get('market') or {}).get('n')}
        # prezzo d'acquisto (una volta sola): voce col nome del giocatore tra le uscite della settimana
        if prev.get('buyPrice') is not None:
            p['buyPrice'] = prev['buyPrice']
        elif (s.get('finances') or {}).get('rows', {}).get(p['name']):
            p['buyPrice'] = s['finances']['rows'][p['name']]
        h = [x for x in history.get(pid, []) if x['d'] != day]
        h.append(snap); h.sort(key=lambda x: x['d'])
        history[pid] = h
    for pid, p in players.items():
        if pid not in current and p.get('status') == 'In rosa':
            # mai cancellato: resta con tutto lo storico, segnato come uscito
            p['status'] = 'Uscito'; p['leftOn'] = day
            if p.get('spells'):
                p['spells'][-1]['to'] = day
    save('players.json', sorted(players.values(), key=lambda p: (p.get('status') != 'In rosa', p.get('num') or 99)))
    save('history.json', history)

    # --- partite (tutte: ufficiali e amichevoli, campo "official") ---
    matches = {m['id']: m for m in load('matches.json', [])}
    team = s.get('teamName', 'Cagnetto United')
    for m in s.get('matches', []):
        if team in (m.get('home'), m.get('away')):  # solo partite del Cagnetto
            matches[m['id']] = m
    save('matches.json', sorted(matches.values(), key=lambda m: m['date']))

    save('fixtures.json', sorted([f for f in s.get('fixtures', []) if f['id'] not in matches], key=lambda f: f['date']))

    # --- classifica + storico posizione ---
    if s.get('table'):
        save('table.json', {'d': day, 'series': s.get('series'), 'rows': s['table']})
        th = [x for x in load('table_history.json', []) if x['d'] != day]
        me = next((r for r in s['table'] if 'Cagnetto' in r['team']), None)
        if me:
            th.append({'d': day, 'pos': me['pos'], 'pts': me['pts'], 'g': me['g']})
        save('table_history.json', sorted(th, key=lambda x: x['d']))

    # --- finanze ---
    fin = [x for x in load('finances.json', []) if x['d'] != day]
    if s.get('finances'):
        fin.append({'d': day, 'cash': s['finances'].get('cash'), 'rows': s['finances'].get('rows', {}),
                    'income': s['finances'].get('income'), 'expenses': s['finances'].get('expenses'),
                    'opBalance': s['finances'].get('opBalance'), 'lastWeek': s['finances'].get('lastWeek'),
                    'wages': sum((p.get('salary') or 0) for p in s.get('players', []))})
    save('finances.json', sorted(fin, key=lambda x: x['d']))

    # --- staff: allenatori con periodi (mai cancellati) + storico dello staff ---
    st = load('staff.json', {'coaches': [], 'history': []})
    if s.get('staff') and s['staff'].get('coach', {}).get('name'):
        c = s['staff']['coach']
        cur = next((x for x in st['coaches'] if not x.get('to')), None)
        if cur and cur['name'] != c['name']:
            cur['to'] = day  # cambio allenatore rilevato in questa rilevazione
            cur = None
        if not cur:
            cur = {'name': c['name'], 'from': day if st['coaches'] else (s.get('firstMatchDate') or day), 'to': None}
            st['coaches'].append(cur)
        cur.update({k: c.get(k) for k in ('style', 'lead', 'level', 'salary')})
        st['current'] = s['staff']
        st['history'] = [x for x in st['history'] if x['d'] != day] + [{'d': day, 'coach': c['name'], 'coachLevel': c.get('level'),
                          'members': s['staff'].get('members', []), 'cost': s['staff'].get('totalCost')}]
        st['history'].sort(key=lambda x: x['d'])
    save('staff.json', st)

    # allenatore in carica per ogni partita (per periodo; le partite prima della prima rilevazione vanno al primo allenatore)
    if st['coaches']:
        ms = load('matches.json', [])
        for m in ms:
            if not m.get('coach'):
                d = m['date'][:10]
                c = next((x for x in st['coaches'] if x['from'] <= d and (not x.get('to') or d < x['to'])), None) or st['coaches'][0]
                m['coach'] = c['name']
        save('matches.json', ms)

    save('youth.json', s.get('youth', []))
    meta = load('meta.json', {})
    meta.update({'lastUpdate': s['scrapedAt'], 'series': s.get('series'), 'teamId': s['teamId'],
                 'snapshots': sorted(set(meta.get('snapshots', []) + [day]))})
    save('meta.json', meta)
    print(f"OK {day}: {len(current)} giocatori, {len(matches)} partite in storico, {len(s.get('matches', []))} nuove/aggiornate")


if __name__ == '__main__':
    main(sys.argv[1])

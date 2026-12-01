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
        players[pid] = p
        snap = {'d': day, 'tsi': p['tsi'], 'sal': p['salary'], 'form': p['form'], 'sta': p['stamina'], 'exp': p['exp'],
                'lead': p['lead'], 'loy': p['loyal'], 'sk': p['skills'], 'st': p['stats'], 'age': p['age'], 'ageDays': p['ageDays']}
        h = [x for x in history.get(pid, []) if x['d'] != day]
        h.append(snap); h.sort(key=lambda x: x['d'])
        history[pid] = h
    for pid, p in players.items():
        if pid not in current and p.get('status') == 'In rosa':
            p['status'] = 'Uscito'; p['leftOn'] = day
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
                    'wages': sum((p.get('salary') or 0) for p in s.get('players', []))})
    save('finances.json', sorted(fin, key=lambda x: x['d']))

    save('youth.json', s.get('youth', []))
    meta = load('meta.json', {})
    meta.update({'lastUpdate': s['scrapedAt'], 'series': s.get('series'), 'teamId': s['teamId'],
                 'snapshots': sorted(set(meta.get('snapshots', []) + [day]))})
    save('meta.json', meta)
    print(f"OK {day}: {len(current)} giocatori, {len(matches)} partite in storico, {len(s.get('matches', []))} nuove/aggiornate")


if __name__ == '__main__':
    main(sys.argv[1])

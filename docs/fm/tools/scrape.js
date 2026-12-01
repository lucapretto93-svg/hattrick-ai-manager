// Cagnetto FM – scraper Hattrick.
// Uso: nel browser integrato, su una pagina https://www89.hattrick.org già loggata,
// esegui questo file con javascript_tool, poi:  await htfmScrape({known:[...matchId già salvati]})
// Restituisce una stringa JSON compatta da salvare come scrape.json e passare a merge.py.
window.htfmScrape = async function ({ teamId = 3531682, youthTeamId = 3297359, known = [], extraMatchIds = [] } = {}) {
  const T0 = Date.now();
  const parse = h => new DOMParser().parseFromString(h, 'text/html');
  const get = async u => parse(await fetch(u, { credentials: 'include' }).then(r => r.text()));
  const txt = d => d.body.textContent.replace(/\s+/g, ' ');
  const num = s => s == null ? null : Number(String(s).replace(/[^\d\-]/g, '')) || 0;
  const out = { version: 1, scrapedAt: new Date().toISOString(), teamId, players: [], matches: [], table: [], finances: {}, youth: [], fixtures: [], errors: [] };

  // ---------- Squadra / serie ----------
  try {
    const club = await get(`/Club/?TeamID=${teamId}`);
    const a = [...club.querySelectorAll('a[href*="LeagueLevelUnitID="]')][0];
    out.leagueLevelUnitId = a ? Number(a.href.match(/LeagueLevelUnitID=(\d+)/)[1]) : null;
    out.series = a ? a.textContent.trim() : null;
  } catch (e) { out.errors.push('club:' + e.message); }

  // ---------- Giocatori ----------
  try {
    const list = await get(`/Club/Players/?TeamID=${teamId}`);
    const ids = [...new Set([...list.querySelectorAll('a[href*="Player.aspx?playerId="]')].map(a => a.getAttribute('href').match(/playerId=(\d+)/i)[1]))];
    const SK = { gk: 'Parate', def: 'Difesa', pm: 'Regia', wing: 'Cross', pass: 'Passaggi', scor: 'Attacco', sp: 'Calci piazzati' };
    for (const id of ids) {
      try {
        const d = await get(`/Club/Players/Player.aspx?playerId=${id}`);
        const t = txt(d);
        const head = t.match(/(\d+)\. (.{0,70}?) (PO|T|DC|CC|A|AT|ALA|TS|TD)? ?\((\d+)\)/);
        const lvl = k => { const i = t.indexOf(' ' + k + ' '); if (i < 0) return null; const m = t.slice(i, i + 90).match(/\b(\d{1,2})\b/); return m ? +m[1] : null; };
        const paren = k => { const m = t.match(new RegExp(k + '\\s*\\((\\d+)\\)')); return m ? +m[1] : null; };
        const stat = k => { const m = t.match(new RegExp(k + '\\s+(\\d+)')); return m ? +m[1] : 0; };
        const ageM = t.match(/(\d+) anni e (\d+) giorni/);
        const p = {
          id: +id, num: head ? +head[1] : null, name: head ? head[2].trim() : null, role: head ? head[3] || null : null,
          age: ageM ? +ageM[1] : null, ageDays: ageM ? +ageM[2] : null,
          tsi: num((t.match(/TSI\s+([\d\s]+)/) || [])[1]),
          salary: num((t.match(/Stipendio\s+([\d\s]+) €/) || [])[1]),
          spec: ((t.match(/Specialità\s+(\S+)/) || [])[1] || '-').replace('Forma', '-'),
          form: lvl('Forma'), stamina: lvl('Resistenza'),
          exp: (t.match(/in esperienza/) ? +((t.match(/\((\d+)\) in esperienza/) || [])[1] || 0) : null),
          lead: +((t.match(/\((\d+)\) in carisma/) || [])[1] || 0),
          loyal: +((t.match(/fedeltà è [^\(]*\((\d+)\)/) || [])[1] || 0),
          joined: (t.match(/dal (\d\d-\d\d-\d{4})/) || [])[1] || null,
          injured: /infortunat/i.test(t.slice(0, t.indexOf('Partite Trasferimenti') > 0 ? t.indexOf('Partite Trasferimenti') : 4000)),
          skills: {}, stats: {
            careerGoals: stat('Reti in carriera'), teamGoals: stat('Gol per la squadra'), hattricks: stat('Hattrick \\(triplette\\)'),
            leagueGoals: stat('Gol stagionali in campionato'), cupGoals: stat('Gol stagionali in coppa'),
            careerAssists: stat('Assist in carriera'), teamAssists: stat('Assist per la squadra')
          }
        };
        for (const [k, v] of Object.entries(SK)) p.skills[k] = lvl(v);
        // valore di mercato: mediana e media dei trasferimenti simili ("Confronta trasferimenti")
        try {
          const c = txt(await get(`/Club/Transfers/TransferCompare.aspx?playerId=${id}`));
          const vm = c.match(/Valore Medio .*?([\d ]+) € Mediana .*?([\d ]+) €/);
          const head = c.split('Valore Medio')[0];
          p.market = vm ? { mean: num(vm[1]), median: num(vm[2]), n: (head.match(/\d\d-\d\d-\d{4} [\d ]+ €/g) || []).length } : { mean: null, median: null, n: 0 };
        } catch (e) { p.market = null; out.errors.push('market ' + id + ':' + e.message); }
        out.players.push(p);
      } catch (e) { out.errors.push('player ' + id + ':' + e.message); }
    }
  } catch (e) { out.errors.push('players:' + e.message); }

  // ---------- Staff e allenatore ----------
  try {
    const d = await get(`/Club/Specialists/?teamId=${teamId}`);
    const t = txt(d);
    const ROLES = ['Assistente allenatore', 'Medico', 'Portavoce', 'Psicologo', 'Consulente finanziario', 'Preparatore atletico', 'Allenatore dei portieri', 'Osservatore'];
    const lvl = role => { const i = t.indexOf('Sommario'); if (i < 0) return null; const seg = t.slice(i).split(new RegExp('(?=' + ['Allenatore', ...ROLES].join('|') + '|Totale)')).find(x => x.startsWith(role + ' ') && !x.startsWith(role + ' dei')); const m = seg && seg.match(/(\d+) (\d+) (\d{1,3}(?: \d{3})+|\d{1,3}) €/); return m ? { employees: +m[1], level: +m[2], cost: num(m[3]) } : null; };
    out.staff = {
      coach: {
        name: (t.match(/Cambia allenatore (.+?) Stile di gioco/) || t.match(/Allenatore (.+?) Stile di gioco/) || [])[1] || null,
        style: (t.match(/Stile di gioco preferito (\S+)/) || [])[1] || null,
        lead: +((t.match(/Carisma \S+?\((\d+)\)/) || [])[1] || 0),
        salary: num((t.match(/Stile di gioco preferito.*?Stipendio ([\d\s]+) €/) || [])[1]),
        level: (lvl('Allenatore') || {}).level ?? null
      },
      members: [...t.matchAll(new RegExp(`([A-ZÀ-ÖØ-Þ][^\\d€]{2,60}?) (${ROLES.join('|')}) (\\d\\d-\\d\\d-\\d{4}) \\d\\d:\\d\\d ([\\d\\s]+?) €`, 'g'))]
        .map(m => ({ name: m[1].replace(/^.*Livello abilità Staff /, '').trim(), role: m[2], until: m[3], salary: num(m[4]), level: (lvl(m[2]) || {}).level ?? null })),
      totalCost: num((t.match(/Totale ([\d\s]+) €/) || [])[1])
    };
  } catch (e) { out.errors.push('staff:' + e.message); }

  // ---------- Finanze ----------
  try {
    const d = await get(`/Club/Finances/?teamId=${teamId}`);
    const t = txt(d);
    out.finances.cash = num((t.match(/Contanti disponibili:\s*([\-\d\s]+) €/) || [])[1]);
    const rows = {};
    d.querySelectorAll('table tr').forEach(tr => { const c = [...tr.children].map(x => x.textContent.trim()); if (c.length >= 2) for (let i = 0; i + 1 < c.length; i += 2) if (c[i] && /€/.test(c[i + 1])) rows[c[i]] = num(c[i + 1]); });
    out.finances.rows = rows;
    out.finances.income = num((t.match(/Totale entrate:?\s*([\-\d\s]+) €/) || [])[1]);
    out.finances.expenses = num((t.match(/Totale uscite:?\s*([\-\d\s]+) €/) || [])[1]);
    out.finances.opBalance = num((t.match(/Bilancio esclusi trasferimenti:?\s*([\-\d\s]+) €/) || [])[1]);
    const lw = t.split('Settimana scorsa')[1];
    if (lw) out.finances.lastWeek = { income: num((lw.match(/Totale entrate:?\s*([\-\d\s]+) €/) || [])[1]), expenses: num((lw.match(/Totale uscite:?\s*([\-\d\s]+) €/) || [])[1]), opBalance: num((lw.match(/Bilancio esclusi trasferimenti:?\s*([\-\d\s]+) €/) || [])[1]) };
  } catch (e) { out.errors.push('fin:' + e.message); }

  // ---------- Classifica ----------
  try {
    if (out.leagueLevelUnitId) {
      const d = await get(`/World/Series/?LeagueLevelUnitID=${out.leagueLevelUnitId}&TeamID=${teamId}`);
      const tb = [...d.querySelectorAll('table')].find(x => /Squadra\s+G\s+V\s+P\s+S/.test(x.textContent.replace(/\s+/g, ' ')));
      if (tb) tb.querySelectorAll('tr').forEach(tr => {
        // colonne: 0 pos | 3 squadra | 6 G | 7 V | 8 Pareggi | 9 Sconfitte | 10 GF | 11 GS | 12 ± | 13 Pti
        const c = [...tr.querySelectorAll(':scope > td')].map(x => x.textContent.replace(/\s+/g, ' ').trim());
        if (c.length >= 14 && /^\d+$/.test(c[0])) out.table.push({ pos: +c[0], team: c[3], g: +c[6], v: +c[7], n: +c[8], p: +c[9], gf: +c[10], gs: +c[11], diff: +c[12], pts: +c[13] });
      });
    }
  } catch (e) { out.errors.push('table:' + e.message); }

  // ---------- Elenco partite (recenti, archivio stagione, calendario) ----------
  const ids = new Set(extraMatchIds.map(Number));
  try {
    for (const u of [`/Club/Matches/?TeamID=${teamId}`, `/Club/Matches/Archive.aspx?TeamID=${teamId}`]) {
      const d = await get(u);
      d.querySelectorAll('a[href*="matchID="],a[href*="MatchID="]').forEach(a => { const m = a.getAttribute('href').match(/match[Ii][Dd]=(\d+)/); if (m && !/HTOIntegrated|Youth/i.test(a.getAttribute('href'))) ids.add(+m[1]); });
    }
  } catch (e) { out.errors.push('matchlist:' + e.message); }

  // ---------- API partita (versione scoperta da un iframe) ----------
  let api = null;
  const discover = async mid => new Promise(res => {
    const f = document.createElement('iframe'); f.style.display = 'none';
    f.src = `/Club/Matches/Match.aspx?matchID=${mid}&SourceSystem=Hattrick`;
    let n = 0; const iv = setInterval(() => {
      n++; try { const e = f.contentWindow.performance.getEntriesByType('resource').map(x => x.name).find(x => /\/api\/v\d+\/match\/match\//.test(x)); if (e) { clearInterval(iv); f.remove(); res(e.match(/^(https:\/\/[^/]+\/api\/v\d+)/)[1]); } } catch (_) { }
      if (n > 40) { clearInterval(iv); f.remove(); res(null); }
    }, 500);
    document.body.appendChild(f);
  });
  const POS = { 100: 'GK', 101: 'RB', 102: 'RCD', 103: 'CD', 104: 'LCD', 105: 'LB', 106: 'RW', 107: 'RIM', 108: 'IM', 109: 'LIM', 110: 'LW', 111: 'RFW', 112: 'FW', 113: 'LFW' };
  const rat = v => v == null ? null : Math.round(((v + 3) / 4) * 100) / 100;
  const TYPE = { 1: 'Campionato', 2: 'Spareggio', 3: 'Coppa', 4: 'Amichevole', 5: 'Amichevole', 6: 'Amichevole internazionale', 7: 'Amichevole internazionale', 8: 'Amichevole', 9: 'Amichevole', 10: 'Masters', 11: 'Amichevole', 12: 'Amichevole' };
  const OFFICIAL = new Set([1, 2, 3, 10]);
  for (const mid of [...ids].filter(x => !known.map(Number).includes(x))) {
    try {
      if (!api) api = await discover(mid);
      if (!api) { out.errors.push('api non trovata'); break; }
      const j = await fetch(`${api}/match/match/${mid}?sourceSystem=Hattrick&lastEventIndex=-1&replaceMode=3&textSource=2&includeAvatars=false&excludePreMatch=true&prefetch=false&useOriginalEventTime=false&forceCacheRefresh=false&overrideLanguageId=4`, { credentials: 'include' }).then(r => r.json());
      const home = j.homeTeamId === teamId; const us = home ? 'home' : 'away', them = home ? 'away' : 'home';
      if (!j.isFinished) { out.fixtures.push({ id: mid, date: j.matchDate, type: j.matchType, typeName: TYPE[j.matchType] || ('Tipo ' + j.matchType), official: OFFICIAL.has(j.matchType), home: j.homeTeamName, away: j.awayTeamName }); continue; }
      const pl = Object.fromEntries((j.players || []).map(p => [p.playerId, `${p.firstName} ${p.nickName ? p.nickName + ' ' : ''}${p.lastName}`.trim()]));
      const ourR = (j.ratings || []).find(r => r.teamId === teamId) || {}; const thR = (j.ratings || []).find(r => r.teamId !== teamId) || {};
      const R = r => ({ mid: rat(r.averageMidfield), rdef: rat(r.averageRightDef), cdef: rat(r.averageMidDef), ldef: rat(r.averageLeftDef), ratt: rat(r.averageRightAtt), catt: rat(r.averageMidAtt), latt: rat(r.averageLeftAtt), ifkDef: rat(r.averageIndirectFreeKickDef), ifkAtt: rat(r.averageIndirectFreeKickAtt) });
      const lineup = ((j.analysis && j.analysis.avg && j.analysis.avg[us + 'Players']) || []).filter(p => p.positionId >= 100);
      const subsIn = new Set((j.substitutions || []).filter(s => s.teamId === teamId).map(s => s.objectPlayerId || s.playerInId));
      out.matches.push({
        id: mid, date: j.matchDate, season: j.season, round: j.matchRound, type: j.matchType, typeName: TYPE[j.matchType] || ('Tipo ' + j.matchType), official: OFFICIAL.has(j.matchType),
        home: j.homeTeamName, away: j.awayTeamName, isHome: home, hg: j.homeGoals, ag: j.awayGoals, gf: home ? j.homeGoals : j.awayGoals, ga: home ? j.awayGoals : j.homeGoals,
        opponent: home ? j.awayTeamName : j.homeTeamName, opponentId: home ? j.awayTeamId : j.homeTeamId, arena: j.arenaName,
        crowd: (j.soldSeatsStanding || 0) + (j.soldSeatsPlain || 0) + (j.soldSeatsPlus || 0) + (j.soldSeatsBoxed || 0), weather: j.weather,
        possession: home ? [j.possessionFirstHalf, j.possessionSecondHalf] : [100 - j.possessionFirstHalf, 100 - j.possessionSecondHalf],
        chances: { us: j[us + 'NrOfChances'], them: j[them + 'NrOfChances'] },
        tactic: { us: j[us + 'TacticType'], usSkill: j[us + 'TacticSkill'], them: j[them + 'TacticType'] },
        ratings: { us: R(ourR), them: R(thR) },
        players: lineup.map(p => ({ id: p.playerId, name: pl[p.playerId] || String(p.playerId), pos: POS[p.positionId] || 'SUB', posId: p.positionId, stars: p.stars, captain: p.isCaptain, kicker: p.isKicker, staminaEnd: Math.round((p.stamina || 0) * 100), behaviour: p.behaviour, sub: subsIn.has(p.playerId) })),
        goals: (j.scorers || []).map(s => ({ id: s.playerId, name: pl[s.playerId] || '', min: s.matchMinute, ours: (j.players.find(p => p.playerId === s.playerId) || {}).teamId === teamId })),
        cards: (j.bookings || []).map(b => ({ id: b.playerId, name: pl[b.playerId] || '', min: b.matchMinute, value: b.cardValue, ours: (j.players.find(p => p.playerId === b.playerId) || {}).teamId === teamId })),
        injuries: (j.injuries || []).map(b => ({ id: b.playerId, name: pl[b.playerId] || '', min: b.matchMinute, value: b.injuryValue, ours: (j.players.find(p => p.playerId === b.playerId) || {}).teamId === teamId })),
        subs: (j.substitutions || []).map(s => ({ ...s }))
      });
    } catch (e) { out.errors.push('match ' + mid + ':' + e.message); }
  }

  // ---------- Giovanili (elenco base) ----------
  try {
    const d = await get(`/Club/Players/YouthPlayers.aspx?YouthTeamID=${youthTeamId}`);
    const seen = new Set();
    d.querySelectorAll('a[href*="YouthPlayerID="]').forEach(a => { const id = +a.getAttribute('href').match(/YouthPlayerID=(\d+)/i)[1]; if (!seen.has(id) && a.textContent.trim()) { seen.add(id); out.youth.push({ id, name: a.textContent.trim() }); } });
  } catch (e) { out.errors.push('youth:' + e.message); }

  out.ms = Date.now() - T0;
  window.__htfm = JSON.stringify(out);
  return window.__htfm;
};

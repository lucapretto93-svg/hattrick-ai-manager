# Cagnetto FM – aggiornamento dati

Il sito `docs/fm/` legge i file JSON in `docs/fm/data/`. Ogni settimana, dopo la partita di campionato:

1. Nel browser integrato, su `https://www89.hattrick.org` (loggato), esegui con `javascript_tool`:
   ```js
   const code = await fetch('https://raw.githubusercontent.com/lucapretto93-svg/hattrick-ai-manager/main/docs/fm/tools/scrape.js?' + Date.now()).then(r => r.text());
   (0, eval)(code);
   const s = JSON.parse(await htfmScrape({ known: [/* id da docs/fm/data/matches.json */] }));
   s.teamName = 'Cagnetto United';
   window.__htfm = JSON.stringify(s); window.__htfm.length
   ```
   poi leggi `window.__htfm` (a pezzi da 40.000 caratteri se serve: `window.__htfm.slice(0, 40000)`).
2. Salva il JSON esatto in `docs/fm/data/raw/AAAA-MM-GG.json` e lancia `python3 docs/fm/tools/merge.py docs/fm/data/raw/AAAA-MM-GG.json`.
3. Commit e push su `main`.

Tutte le partite vengono salvate (ufficiali e amichevoli, campo `official`); il sito filtra.
Gli assist arrivano solo dal contatore Hattrick "Assist per la squadra" (partite ufficiali).

## Storico permanente
- I giocatori non vengono mai cancellati: chi lascia la rosa resta con `status: "Uscito"`, i periodi in `spells` e tutto lo storico settimanale (`history.json`). Se rientra, si apre un nuovo periodo.
- Le partite non vengono mai cancellate; ognuna porta l'allenatore in carica (`coach`).
- `staff.json` tiene tutti gli allenatori con i periodi (`from`/`to`) e la fotografia settimanale dello staff.
- Le rilevazioni grezze restano in `data/raw/` come archivio.

## Punto di rottura valore/stipendio
- Ogni settimana lo scraper legge la mediana di "Confronta trasferimenti" per ogni giocatore (`market.median` → `mv` nello storico).
- Il sito confronta la rivalutazione settimanale (media 2 settimane) con lo stipendio, nella stessa unità (€ a settimana): quando la rivalutazione scende sotto lo stipendio scatta il "punto di rottura" e l'indicazione diventa "Valuta la vendita"; se il valore scende, "Vendi".
- In cumulato: plusvalenza dall'arrivo (valore − prezzo pagato) contro stipendi pagati.
- Finanze: variazione settimanale della cassa, media ultime 4 settimane (crescita > +1%, calo < −1%, altrimenti stabile), entrate contro uscite.

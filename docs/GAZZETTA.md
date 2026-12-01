# Guida redazionale – La Gazzetta del Cagnetto

Sito Jekyll pubblicato da GitHub Pages (branch `main`, cartella `/docs`).
Indirizzo: https://lucapretto93-svg.github.io/hattrick-ai-manager/

Questa guida è per le attività programmate: segui queste regole quando aggiorni la Gazzetta.

## Quando aggiornare
REGOLA DELL'UTENTE: **ogni esecuzione di un'attività Hattrick aggiorna la Gazzetta** (gestione, caccia al mercato, singole aste). Ogni acquisto o cessione ha il suo articolo e un'intervista al DS (anche dentro lo stesso articolo). Ogni partita ufficiale ha pre partita, formazione e post partita con le parole del mister.

## Regola d'oro
Scrivi solo fatti verificati su Hattrick (risultati, marcatori, prezzi, formazioni).
Le interviste a mister e DS sono la voce del club: spiegano scelte reali, non inventano numeri.
Non cancellare né riscrivere articoli già pubblicati: la Gazzetta conserva lo storico.
Al massimo aggiungi una riga "Aggiornamento:" in fondo.

## Un articolo per evento
File: `docs/_posts/AAAA-MM-GG-titolo-breve.md` (minuscole, trattini, niente accenti).
Se il nome esiste già, aggiungi `-2`.

| Evento | categories | tipo | Campi extra |
|---|---|---|---|
| Vigilia di partita (solo ufficiali) | `[partita]` | `pre` | competizione, avversario, casa_trasferta, match_id |
| Post partita/cronaca | `[partita]` | `post` | competizione, avversario, casa_trasferta, risultato, marcatori, assist, mvp, match_id |
| Formazione (solo ufficiali) | `[formazione]` | `campionato` / `coppa` | avversario, match_id |
| Acquisto | `[mercato]` | `acquisto` | giocatore, eta, ruolo, prezzo, controparte |
| Cessione / svincolo | `[mercato]` | `cessione` / `svincolo` | giocatore, eta, ruolo, prezzo, controparte |
| Intervista | `[intervista]` | `mister` / `ds` / `obiettivi` | – |
| Giovanili | `[giovanili]` | `osservatori` / `promozione` / `partita` | – |

Front matter di esempio (post partita):

```yaml
---
title: "Il Cagnetto passa a Rossiville: 2-1 in rimonta"
categories: [partita]
tipo: post
autore: "La redazione"
sommario: "Doppietta di Proia, migliore in campo. Tre punti e terzo posto."
competizione: "Campionato VII.453 – giornata 5"
avversario: "Rossiville FC"
casa_trasferta: "trasferta"
risultato: "Rossiville 1 – 2 Cagnetto United"
marcatori: ["Proia 34'", "Proia 77'"]
assist: ["Störtebecker"]
mvp: "Proia"
match_id: 773831440
---
```

Contenuto:
- **Pre partita**: avversario (classifica, forma), formazione e perché, 2-3 risposte del mister in `>` citazione.
- **Post partita**: cronaca breve, pagella sintetica dei protagonisti, migliore in campo (scelto dalle valutazioni a stelle di Hattrick), parole del mister.
- **Formazione**: titolari per reparto, panchina, capitano, rigoristi, cambi programmati, motivazioni (forma/resistenza).
- **Mercato**: chi è, abilità chiave, cifra, impatto su salary cap, parole del DS (perché, ruolo nel progetto).
- **Intervista DS/mister**: almeno una a settimana su obiettivi, mercato, classifica.

## Storico partite – `docs/_data/partite.yml` e `docs/_data/calendario.yml`
REGOLA DELL'UTENTE: lo storico comprende **solo le partite ufficiali** (campionato, coppa, spareggi). **Le amichevoli non si contano**: niente voce nello storico, niente statistiche, niente articoli di partita o formazione.
- Dopo ogni partita ufficiale aggiungi una voce in fondo a `partite.yml` (data, stagione, competizione, giornata, casa, trasferta, gol, esito V/N/P, nostri marcatori, mvp, match_id, url dell'articolo) e togli la stessa partita da `calendario.yml`.
- Tieni in `calendario.yml` le prossime partite ufficiali (da /Club/Matches/?TeamID=3531682).
- Se manca una partita ufficiale già giocata (controlla /Club/Matches/Archive.aspx?TeamID=3531682, filtro "Partite ufficiali"), recuperala: voce nello storico, statistiche e un post partita con la data reale.

## Statistiche – `docs/_data/rosa.yml`
Dopo ogni partita **ufficiale** (campionato o coppa; le amichevoli non contano) aggiorna per ogni giocatore sceso in campo:
`presenze` +1, `gol`, `assist`, `mvp` (+1 al migliore in campo scelto nel post partita).
Nuovo arrivo: aggiungi la voce (stato "In rosa", numero di maglia, provenienza). Ceduto/svincolato: non cancellare, metti `stato: "Ceduto"` o `"Svincolato"` e in `note` la data e la cifra.
Aggiorna anche `serie` in `docs/_data/club.yml` se cambia (promozione/retrocessione).

## Leggende – `docs/_data/leggende.yml`
Entra chi raggiunge 100 presenze ufficiali, 50 gol, 5 stagioni nel club, oppure firma un'impresa (promozione decisiva, cessione record cresciuto nella Cagnetto Academy). Quando succede, scrivi anche un articolo `[club]`.

## Pubblicazione
```bash
cd <cartella del repo>
git pull --rebase origin main
# crea/modifica file in docs/
git add docs && git commit -m "Gazzetta: <evento>" && git push origin main
```
GitHub Pages ricostruisce il sito in 1-2 minuti. Non modificare file fuori da `docs/`.

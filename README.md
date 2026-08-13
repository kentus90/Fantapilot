# FantaPilot

Assistente per l'asta del fantacalcio. Prezzi calcolati sui crediti ancora in
gioco, tetto di spesa sostenibile, previsione dei rilanci, statistiche storiche,
probabili formazioni.

## Perché i nomi dei file hanno il doppio trattino basso

GitHub, da browser su telefono, permette di caricare file ma non cartelle.
Il progetto viaggia quindi con i percorsi scritti dentro il nome:

    app__page.tsx        →  app/page.tsx
    lib__engine.ts       →  lib/engine.ts

Lo script `ricostruisci.mjs` li rimette al loro posto, e viene eseguito
automaticamente prima di ogni compilazione. Non devi farci niente.

Se un giorno lavorerai al progetto da computer, dopo il primo `npm install`
la struttura sarà già quella normale e i nomi appiattiti spariranno.

## Variabili d'ambiente

Su Vercel, in Settings → Environment Variables:

| Nome | A cosa serve |
|---|---|
| `FANTAPILOT_UTENTE` | chiude il sito: senza, chiunque trovi l'indirizzo entra |
| `FANTAPILOT_PASSWORD` | idem |
| `ANTHROPIC_API_KEY` | assistente e importazioni da Fantacalcio.it |

Le prime due sono necessarie: il piano gratuito di Vercel lascia il dominio
pubblico, e il `middleware.ts` è ciò che lo protegge.

## Avvertenza

FantaPilot non è affiliato a Fantacalcio.it né alla Lega Serie A e non
ridistribuisce dati: i file li scarichi tu dalle rispettive fonti. I numeri e i
consigli sono stime, senza garanzia sul risultato della tua asta.

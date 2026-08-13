export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Importa da una pagina precisa di Fantacalcio.it invece di cercare sul web.
 *
 * Due vantaggi rispetto alla ricognizione: è la fonte che usa la tua lega, e
 * ci mette dieci secondi invece di un minuto, perché non deve cercare niente.
 *
 * La pagina viene scaricata dal server (non dal browser, che verrebbe bloccato
 * dalle regole di origine incrociata), ripulita dai tag, e data da leggere al
 * modello. Non uso selettori CSS di proposito: un selettore si rompe al primo
 * restyling del sito e te ne accorgeresti la sera dell'asta.
 */

const MODELLO = "claude-sonnet-5";

const PAGINE: Record<string, { url: string; cosa: string }> = {
  rigoristi: {
    url: "https://www.fantacalcio.it/rigoristi-serie-a",
    cosa: "rigoristi e specialisti dei calci piazzati",
  },
  formazioni: {
    // La versione AMP arriva già completa dal server: si scarica da sola.
    // L'indirizzo cambia ogni stagione, quindi è modificabile dall'app.
    url: "https://www.fantacalcio.it/amp/news/calcio-italia/06_08_2026/asta-fantacalcio-le-probabili-formazioni-della-serie-a-enilive-2026-27-495558",
    cosa: "probabili formazioni",
  },
  infortuni: {
    // "indisponibili" invece di "infortunati": il server la consegna già
    // compilata, e distingue infortuni da squalifiche.
    url: "https://www.fantacalcio.it/indisponibili-serie-a",
    cosa: "giocatori indisponibili",
  },
};

const ISTRUZIONI: Record<string, string> = {
  rigoristi: `Ti do il testo di una pagina che elenca, squadra per squadra, i rigoristi e i tiratori dei calci piazzati della Serie A.

La pagina è organizzata per squadra. Ogni squadra ha due colonne, "Rigori" e "Calci piazzati", e in ciascuna i giocatori sono numerati 1, 2, 3 in ordine di gerarchia.

Rispondi ESCLUSIVAMENTE con questo JSON, senza testo attorno e senza blocchi markdown:
{"aggiornatoAl":"data o riferimento temporale se presente","rigoristi":[{"nome":"cognome","squadra":"squadra","specialita":"rigori" oppure "piazzati","posizione":1}]}

Regole:
- Una riga per ogni giocatore e per ogni colonna in cui compare. Se un giocatore è primo nei rigori e secondo nei piazzati, produci due righe.
- "posizione" NON compare nel testo: i numeri 1, 2, 3 sono disegnati dal browser e non esistono nel contenuto. Ricavala dall'ORDINE in cui i nomi compaiono dentro ciascuna colonna: il primo nome dopo "Rigori" ha posizione 1, il secondo 2, il terzo 3. Lo stesso vale dopo "Calci piazzati".
- Il nome della squadra è l'intestazione del blocco.
- Non aggiungere giocatori da tue conoscenze pregresse: se la pagina non li nomina, non esistono. Se non contiene dati, restituisci la lista vuota.`,

  formazioni: `Ti do il testo di un articolo che elenca, squadra per squadra, la probabile formazione della Serie A: modulo, undici titolari e ballottaggi.

Rispondi ESCLUSIVAMENTE con questo JSON, senza testo attorno e senza blocchi markdown:
{"aggiornatoAl":"data dell'articolo se presente","formazioni":[{"squadra":"Atalanta","modulo":"4-3-3","titolari":["Carnesecchi","Zappacosta"],"ballottaggi":[{"nome":"Zappacosta","contende":"Bellanova"},{"nome":"Bellanova","contende":"Zappacosta"}]}]}

Regole:
- "titolari" sono gli undici nomi elencati sotto "Probabile formazione", nell'ordine in cui compaiono.
- Ogni ballottaggio della forma "Tizio/Caio" produce DUE voci: una per Tizio con contende Caio, una per Caio con contende Tizio. Entrambi si giocano il posto.
- Se un nome compare sia tra i titolari sia in un ballottaggio, lascialo in entrambe le liste: sarà l'app a decidere.
- Riporta i cognomi come sono scritti nell'articolo, senza aggiungere nomi propri.
- Tutte le squadre presenti nell'articolo. Se non trovi dati, restituisci la lista vuota.`,

  infortuni: `Ti do il testo di una pagina che elenca, squadra per squadra, i giocatori di Serie A attualmente indisponibili, divisi in Infortunati, Squalificati e Diffidati.

Rispondi ESCLUSIVAMENTE con questo JSON, senza testo attorno e senza blocchi markdown:
{"aggiornatoAl":"data o riferimento temporale se presente nella pagina","infortunati":[{"nome":"cognome","squadra":"squadra","problema":"tipo di infortunio","rientro":"rientro previsto"}]}

Prendi SOLO i nomi elencati sotto "Infortunati". Ignora Squalificati e Diffidati: una squalifica di una giornata non cambia il valore di un giocatore all'asta.
Il nome della squadra è l'intestazione che precede il blocco. Nel campo "rientro" riporta i tempi indicati dalla pagina (es. "dall'inizio di ottobre", "non prima di fine settembre").
Non aggiungere nomi da tue conoscenze pregresse. Se la pagina non contiene dati, restituisci la lista vuota.`,
};

/** Toglie script, stili e tag lasciando il testo leggibile. */
function soloTesto(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/(p|div|tr|li|h[1-6]|table)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#\d+;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function POST(req: Request) {
  const chiave = process.env.ANTHROPIC_API_KEY;
  if (!chiave) {
    return Response.json(
      { errore: "Manca la chiave API in .env.local." },
      { status: 500 }
    );
  }

  let tipo = "rigoristi";
  let incollato = "";
  let urlPersonale = "";
  try {
    const body = await req.json();
    if (body?.tipo === "infortuni" || body?.tipo === "formazioni") tipo = body.tipo;
    if (typeof body?.testo === "string") incollato = body.testo;
    // l'articolo delle formazioni cambia indirizzo ogni stagione
    if (typeof body?.url === "string" && body.url.startsWith("https://www.fantacalcio.it/")) {
      urlPersonale = body.url;
    }
  } catch {
    /* nessun corpo: rigoristi, scaricando */
  }
  const pagina = urlPersonale
    ? { ...PAGINE[tipo], url: urlPersonale }
    : PAGINE[tipo];

  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 50000);

  try {
    // Testo incollato: si salta lo scaricamento. Serve per le pagine che il
    // browser costruisce dopo il caricamento, dove un server vede solo un
    // segnaposto vuoto — è il caso dei rigoristi.
    if (incollato.trim().length > 40) {
      const estratto = await interpreta(incollato, tipo, chiave, stop.signal);
      clearTimeout(timer);
      return estratto;
    }

    const risposta = await fetch(pagina.url, {
      signal: stop.signal,
      headers: {
        // senza un'intestazione da browser molti siti rispondono 403
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        "accept-language": "it-IT,it;q=0.9",
      },
      cache: "no-store",
    });

    if (!risposta.ok) {
      return Response.json(
        {
          errore: `Fantacalcio.it ha risposto ${risposta.status}. Può succedere se il sito blocca le richieste automatiche: in quel caso usa la ricerca sul web.`,
        },
        { status: 502 }
      );
    }

    const testo = soloTesto(await risposta.text());

    /**
     * Il segnaposto "Dati non ancora disponibili" resta nella pagina dentro un
     * blocco nascosto anche quando i dati ci sono: cercarlo nel testo intero
     * faceva concludere che non fosse pubblicato niente, e l'importazione si
     * fermava prima di guardare. Ora si controlla la sostanza — le sezioni per
     * squadra — invece della frase.
     */
    const utile = ritaglia(testo, tipo);
    const sezioni = (utile.match(/Rigori|Infortunati|Probabile formazione/gi) ?? []).length;
    if (sezioni === 0) {
      return Response.json({
        tipo,
        nonPubblicato: true,
        aggiornatoAl: "",
        fonti: [pagina.url],
        infortunati: [],
        rigoristi: [],
        avviso: `La pagina dei ${pagina.cosa} non contiene ancora nessun elenco. Riprova tra qualche giorno, oppure aprila nel browser e incolla il testo nel riquadro qui sotto.`,
      });
    }

    const estratto = await interpreta(utile, tipo, chiave, stop.signal);
    clearTimeout(timer);
    return estratto;
  } catch (e) {
    const abortito = e instanceof Error && e.name === "AbortError";
    return Response.json(
      {
        errore: abortito
          ? "La pagina non ha risposto in tempo."
          : "Non riesco a raggiungere Fantacalcio.it. Controlla la connessione.",
      },
      { status: 504 }
    );
  } finally {
    clearTimeout(timer);
  }
}


/** Dà il testo al modello e ne ricava il JSON, qualunque sia la provenienza. */
async function interpreta(
  testo: string,
  tipo: string,
  chiave: string,
  signal: AbortSignal
): Promise<Response> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": chiave,
      "anthropic-version": "2023-06-01",
    },
    signal,
    body: JSON.stringify({
      model: MODELLO,
      max_tokens: 6000,
      system: ISTRUZIONI[tipo],
      messages: [{ role: "user", content: testo.slice(0, 80000) }],
    }),
  });

  if (!r.ok) {
    const dettaglio = await r.text();
    return Response.json(
      { errore: `L'API ha risposto ${r.status}. ${dettaglio.slice(0, 200)}` },
      { status: 502 }
    );
  }

  const dati = await r.json();
  const uscita = (dati.content ?? [])
    .filter((b: { type: string }) => b.type === "text")
    .map((b: { text: string }) => b.text)
    .join("\n");

  const inizio = uscita.indexOf("{");
  const fine = uscita.lastIndexOf("}");
  if (inizio === -1 || fine === -1) {
    return Response.json(
      { errore: "Testo ricevuto ma non interpretabile. Riprova." },
      { status: 502 }
    );
  }

  const risultato = JSON.parse(uscita.slice(inizio, fine + 1));
  const infortunati = Array.isArray(risultato.infortunati) ? risultato.infortunati : [];
  const rigoristi = Array.isArray(risultato.rigoristi) ? risultato.rigoristi : [];
  const formazioni = Array.isArray(risultato.formazioni) ? risultato.formazioni : [];

  return Response.json({
    tipo,
    aggiornatoAl: risultato.aggiornatoAl ?? "",
    fonti: [PAGINE[tipo].url],
    infortunati,
    rigoristi,
    formazioni,
    avviso:
      infortunati.length === 0 && rigoristi.length === 0 && formazioni.length === 0
        ? "Il testo è stato letto ma non conteneva nessun nome utile."
        : undefined,
  });
}


/**
 * Taglia via menu, notizie e piè di pagina, tenendo solo la parte che serve.
 *
 * Il sito è pieno di navigazione: senza questo ritaglio il modello riceve
 * migliaia di righe di menu prima del primo giocatore, e la parte utile rischia
 * di finire oltre il limite di testo che gli passiamo.
 */
function ritaglia(testo: string, tipo: string): string {
  const inizio =
    tipo === "rigoristi"
      ? /\bRigori\b/
      : tipo === "formazioni"
      ? /Allenatore/
      : /\bInfortunati\b/;
  const m = testo.match(inizio);
  if (!m || m.index === undefined) return testo;

  // poche righe prima, quanto basta per non perdere il nome della prima squadra
  const da = Math.max(0, m.index - 220);

  const coda = testo.search(
    /I tiratori dei calci da fermo|Seguici sui social|Testata reg|©LaPresse/i
  );
  const a = coda > da ? coda : testo.length;

  // il segnaposto resta nella pagina anche a dati pubblicati: se finisse nel
  // testo passato al modello lo indurrebbe a rispondere che non c'è nulla
  return testo
    .slice(da, a)
    .replace(/Dati non ancora disponibili/gi, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Statistiche di chi in Serie A non ha mai giocato.
 *
 * Un limite da tenere presente, ed è il motivo per cui questi dati vengono
 * marcati diversamente: la fantamedia non esiste fuori dal fantacalcio
 * italiano. Nessuna fonte dirà mai quanto valeva un giocatore della Liga
 * secondo le regole della tua lega. Quello che si può recuperare sono i numeri
 * grezzi — presenze, gol, assist, cartellini — e da lì si RICOSTRUISCE una
 * fantamedia applicando i bonus del fantacalcio, con un coefficiente che tiene
 * conto di quanto è competitivo il campionato di provenienza.
 *
 * È una ricostruzione, non una misura. Vale meno di un dato osservato in Serie
 * A, e l'app lo dice esplicitamente ovunque la mostri.
 */

const MODELLO = "claude-sonnet-5";

const ISTRUZIONI = `Sei un ricognitore di statistiche calcistiche.

Ti viene chiesto di un calciatore che gioca in Serie A ma che nelle stagioni passate militava in un altro campionato. Cerca sul web le sue statistiche delle ultime tre stagioni.

Rispondi ESCLUSIVAMENTE con questo JSON, senza testo attorno e senza blocchi markdown:
{
  "trovato": true,
  "nota": "una riga sul giocatore, es. 'attaccante, 24 anni, dal Feyenoord'",
  "stagioni": [
    {"stagione":"2025/26","campionato":"Eredivisie","presenze":31,"gol":18,"assist":7,"ammonizioni":3,"espulsioni":0,"golSubiti":0,"cleanSheet":0}
  ]
}

Regole:
- Solo partite di campionato nazionale: niente coppe, niente nazionale. Se le fonti danno solo il totale, scrivilo nella nota.
- "presenze" sono le partite giocate, anche da subentrato.
- Per i portieri compila golSubiti e cleanSheet e lascia gol e assist a 0.
- "campionato" e' il nome del torneo di quella stagione: serve a pesare il dato.
- Massimo tre stagioni, dalla piu' recente.
- Se non trovi dati affidabili rispondi {"trovato": false, "nota": "motivo in una riga", "stagioni": []}. Non inventare numeri: un dato inventato qui vale meno di nessun dato.`;

export async function POST(req: Request) {
  const chiave = process.env.ANTHROPIC_API_KEY;
  if (!chiave) {
    return Response.json({ errore: "Manca la chiave API in .env.local." }, { status: 500 });
  }

  let nome = "";
  let squadra = "";
  let ruolo = "";
  try {
    const body = await req.json();
    nome = String(body?.nome ?? "").slice(0, 80);
    squadra = String(body?.squadra ?? "").slice(0, 60);
    ruolo = String(body?.ruolo ?? "").slice(0, 20);
  } catch {
    /* corpo assente */
  }
  if (!nome) {
    return Response.json({ errore: "Nome del giocatore mancante." }, { status: 400 });
  }

  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 50000);

  /**
   * Quando il modello usa la ricerca web, il turno può fermarsi prima di aver
   * scritto la risposta: succede se le ricerche si allungano. In quel caso non
   * c'è nessun errore, semplicemente il testo finale non è ancora stato
   * prodotto, e bisogna chiedere di proseguire rimandando indietro quello che
   * ha fatto finora. Senza questo passaggio l'esito è una risposta vuota.
   */
  const messaggi: unknown[] = [
    {
      role: "user",
      content: `Statistiche delle ultime stagioni di ${nome}, che gioca nel ${squadra} in Serie A${ruolo ? `, ruolo ${ruolo}` : ""}. Solo il JSON.`,
    },
  ];

  try {
    let testo = "";
    let motivoStop = "";

    for (let tentativo = 0; tentativo < 3; tentativo++) {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": chiave,
          "anthropic-version": "2023-06-01",
        },
        signal: stop.signal,
        body: JSON.stringify({
          model: MODELLO,
          max_tokens: 4000,
          system: ISTRUZIONI,
          tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 4 }],
          messages: messaggi,
        }),
      });

      if (!r.ok) {
        const dettaglio = await r.text();
        return Response.json(
          { errore: `L'API ha risposto ${r.status}. ${dettaglio.slice(0, 180)}` },
          { status: 502 }
        );
      }

      const dati = await r.json();
      motivoStop = dati.stop_reason ?? "";
      testo += (dati.content ?? [])
        .filter((b: { type: string }) => b.type === "text")
        .map((b: { text: string }) => b.text)
        .join("\n");

      if (motivoStop !== "pause_turn") break;

      // turno sospeso: si rimanda indietro il lavoro fatto e si chiede di finire
      messaggi.push({ role: "assistant", content: dati.content });
      messaggi.push({ role: "user", content: "Prosegui e concludi col JSON." });
    }

    const inizio = testo.indexOf("{");
    const fine = testo.lastIndexOf("}");
    if (inizio === -1 || fine === -1 || fine <= inizio) {
      return Response.json(
        {
          errore:
            motivoStop === "max_tokens"
              ? "La risposta si è interrotta prima di completare i dati. Riprova."
              : `Nessun dato leggibile nella risposta (motivo: ${motivoStop || "ignoto"}). ${testo.slice(0, 140) || "Risposta vuota."}`,
        },
        { status: 502 }
      );
    }

    let risultato: {
      trovato?: boolean;
      nota?: string;
      stagioni?: unknown[];
    };
    try {
      risultato = JSON.parse(testo.slice(inizio, fine + 1));
    } catch {
      return Response.json(
        { errore: `Dati ricevuti ma malformati: ${testo.slice(inizio, inizio + 140)}` },
        { status: 502 }
      );
    }

    return Response.json({
      trovato: !!risultato.trovato,
      nota: String(risultato.nota ?? ""),
      stagioni: Array.isArray(risultato.stagioni) ? risultato.stagioni.slice(0, 3) : [],
    });
  } catch (e) {
    const abortito = e instanceof Error && e.name === "AbortError";
    return Response.json(
      {
        errore: abortito
          ? "La ricerca non ha risposto in tempo. Riprova."
          : "Non riesco a raggiungere l'API.",
      },
      { status: 504 }
    );
  } finally {
    clearTimeout(timer);
  }
}

import { ISTRUZIONI } from "@/lib/contesto";

export const runtime = "nodejs";
// In locale non serve; su Vercel senza questa riga la funzione viene interrotta
// dopo pochi secondi e l'assistente non risponde mai. 60 è il tetto del piano
// gratuito: chiedere di più fa fallire la pubblicazione.
export const maxDuration = 60;

// Sonnet 5 è l'equilibrio giusto qui. Se durante l'asta ti sembra lento,
// cambia in "claude-haiku-4-5-20251001": risponde più in fretta e costa meno,
// al prezzo di ragionamenti meno raffinati sulle strategie a lungo termine.
const MODELLO = "claude-sonnet-5";

interface Messaggio {
  role: "user" | "assistant";
  content: string;
}

/**
 * Limite grezzo per istanza. Su Vercel le istanze sono più d'una e si spengono,
 * quindi non è una barriera vera: serve solo a trasformare un abuso automatico
 * in un abuso lento. La barriera vera è la password qui sotto.
 */
const CHIAMATE: number[] = [];
const TETTO_ORARIO = 120;

function troppeChiamate(): boolean {
  const ora = Date.now();
  while (CHIAMATE.length && ora - CHIAMATE[0] > 3600000) CHIAMATE.shift();
  if (CHIAMATE.length >= TETTO_ORARIO) return true;
  CHIAMATE.push(ora);
  return false;
}

export async function POST(req: Request) {
  const chiave = process.env.ANTHROPIC_API_KEY;

  // L'accesso è già filtrato da middleware.ts, che chiude l'intero sito.
  // Qui resta solo il tetto di chiamate, come rete contro un ciclo impazzito
  // nel codice o un tasto tenuto premuto.

  if (troppeChiamate()) {
    return Response.json(
      { errore: "Troppe richieste in un'ora su questa istanza. Riprova più tardi." },
      { status: 429 }
    );
  }
  if (!chiave) {
    return Response.json(
      {
        errore:
          "Manca la chiave API. Crea un file .env.local nella cartella del progetto con dentro ANTHROPIC_API_KEY=... e riavvia npm run dev.",
      },
      { status: 500 }
    );
  }

  let messaggi: Messaggio[];
  let contesto: string;
  try {
    const body = await req.json();
    messaggi = body.messaggi;
    contesto = body.contesto ?? "";
    if (!Array.isArray(messaggi) || messaggi.length === 0) {
      throw new Error("nessun messaggio");
    }
  } catch {
    return Response.json({ errore: "Richiesta malformata." }, { status: 400 });
  }

  // Durante l'asta un'attesa lunga è peggio di nessuna risposta.
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 50000);

  try {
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
        max_tokens: 700,
        system: ISTRUZIONI + contesto,
        // solo gli ultimi scambi: il contesto aggiornato viaggia già nel system
        messages: messaggi.slice(-8),
      }),
    });

    if (!r.ok) {
      const dettaglio = await r.text();
      return Response.json(
        {
          errore:
            r.status === 401
              ? "Chiave API rifiutata. Controlla il valore in .env.local."
              : r.status === 429
              ? "Troppe richieste ravvicinate. Riprova tra qualche secondo."
              : `L'API ha risposto ${r.status}. ${dettaglio.slice(0, 200)}`,
        },
        { status: 502 }
      );
    }

    const dati = await r.json();
    const testo = (dati.content ?? [])
      .filter((b: { type: string }) => b.type === "text")
      .map((b: { text: string }) => b.text)
      .join("\n")
      .trim();

    return Response.json({ testo: testo || "Nessuna risposta." });
  } catch (e) {
    const abortito = e instanceof Error && e.name === "AbortError";
    return Response.json(
      {
        errore: abortito
          ? "Nessuna risposta entro 25 secondi. Vai avanti coi numeri sullo schermo."
          : "Non riesco a raggiungere l'API. Controlla la connessione.",
      },
      { status: 504 }
    );
  } finally {
    clearTimeout(timer);
  }
}

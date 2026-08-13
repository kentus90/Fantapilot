import { StatStagione } from "./statistiche";

/**
 * Legge il file delle statistiche di Fantacalcio.it.
 *
 * Come per il listone, le colonne si cercano per nome e non per posizione:
 * ogni stagione il tracciato cambia un po', e leggere per posizione significa
 * importare numeri sbagliati senza accorgersene, che è peggio che non
 * importarli affatto.
 */

const norm = (v: unknown) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .replace(/[.\-_]/g, "")
    .trim()
    .toLowerCase();

const ALIAS: Record<string, string[]> = {
  id: ["id"],
  ruolo: ["r", "ruolo"],
  nome: ["nome", "calciatore", "giocatore"],
  squadra: ["squadra", "team"],
  presenze: ["pv", "presenze", "partite a voto", "partite voto"],
  mediaVoto: ["mv", "media voto", "mediavoto"],
  fantamedia: ["fm", "fanta media", "fantamedia", "fm senza malus"],
  gol: ["gf", "gol", "gol fatti", "reti"],
  assist: ["ass", "assist"],
  ammonizioni: ["amm", "ammonizioni"],
  espulsioni: ["esp", "espulsioni"],
  golSubiti: ["gs", "gol subiti"],
  rigoriParati: ["rp", "rigori parati"],
};

function numero(v: unknown): number {
  const n = parseFloat(String(v ?? "").replace(",", "."));
  return isNaN(n) ? 0 : n;
}

/** Presenze minime perché un giocatore contribuisca alla media del suo ruolo. */
const SOGLIA_BASELINE = 10;

export interface EsitoStat {
  /** Chiave: id del giocatore nel listone. */
  perId: Record<number, StatStagione>;
  /** Chiave: nome normalizzato, per i casi in cui l'id non combacia. */
  perNome: Record<string, StatStagione>;
  stagione: string;
  righe: number;
  /** Fantamedia mediana per ruolo, come rilevata da questo file. */
  baseline: Record<string, number>;
  avvisi: string[];
}

/** Prova a dedurre la stagione dal nome del file, es. "..._2025_26.xlsx". */
export function stagioneDaNomeFile(nome: string): string {
  const m = nome.match(/(20\d{2})[_\-\s]?(\d{2})/);
  if (m) return `${m[1]}/${m[2]}`;
  const solo = nome.match(/(20\d{2})/);
  return solo ? solo[1] : "sconosciuta";
}

export function parseStatistiche(
  rows: unknown[][],
  stagione: string
): EsitoStat {
  const avvisi: string[] = [];

  const idxHeader = rows.findIndex((r) => {
    const set = new Set(r.map(norm));
    return set.has("nome") && (set.has("pv") || set.has("presenze"));
  });
  if (idxHeader === -1) {
    throw new Error(
      "Non trovo l'intestazione: servono almeno le colonne Nome e Pv (partite a voto). Hai scaricato il file delle statistiche e non quello delle quotazioni?"
    );
  }

  const col: Record<string, number> = {};
  rows[idxHeader].forEach((cella, i) => {
    const h = norm(cella);
    if (!h) return;
    for (const [chiave, alias] of Object.entries(ALIAS)) {
      if (col[chiave] == null && alias.includes(h)) col[chiave] = i;
    }
  });

  if (col.fantamedia == null) {
    avvisi.push(
      "Colonna della fantamedia non trovata: verrà ricostruita dalla media voto, quindi senza bonus e malus."
    );
  }

  // Primo passaggio: la fantamedia mediana di ogni ruolo in questa stagione.
  // Si calcola dal file stesso invece di usare numeri fissi, così regge anche
  // se un anno le regole di punteggio cambiano.
  const perRuolo: Record<string, number[]> = {};
  for (let i = idxHeader + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const pres = col.presenze != null ? numero(r[col.presenze]) : 0;
    if (pres < SOGLIA_BASELINE) continue;
    const ruolo = col.ruolo != null ? String(r[col.ruolo] ?? "").trim().toUpperCase() : "";
    if (!ruolo) continue;
    const fm =
      col.fantamedia != null
        ? numero(r[col.fantamedia])
        : col.mediaVoto != null
        ? numero(r[col.mediaVoto])
        : 0;
    if (fm <= 0) continue;
    (perRuolo[ruolo] ??= []).push(fm);
  }

  const baseline: Record<string, number> = {};
  for (const [ruolo, valori] of Object.entries(perRuolo)) {
    valori.sort((a, b) => a - b);
    baseline[ruolo] = valori[Math.floor(valori.length / 2)];
  }
  if (Object.keys(baseline).length === 0) {
    avvisi.push(
      "Colonna dei ruoli assente: il confronto userà 6 per tutti, che penalizza i portieri."
    );
  }

  const perId: Record<number, StatStagione> = {};
  const perNome: Record<string, StatStagione> = {};
  let righe = 0;

  for (let i = idxHeader + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const nome = String(r[col.nome] ?? "").trim();
    if (!nome) continue;

    const presenze = col.presenze != null ? numero(r[col.presenze]) : 0;
    if (presenze <= 0) continue;

    const mediaVoto = col.mediaVoto != null ? numero(r[col.mediaVoto]) : 0;
    const ruolo = col.ruolo != null ? String(r[col.ruolo] ?? "").trim().toUpperCase() : "";
    const voce: StatStagione = {
      stagione,
      ruolo,
      baseline: baseline[ruolo] ?? 6,
      presenze,
      mediaVoto,
      fantamedia: col.fantamedia != null ? numero(r[col.fantamedia]) : mediaVoto,
      gol: col.gol != null ? numero(r[col.gol]) : 0,
      assist: col.assist != null ? numero(r[col.assist]) : 0,
      ammonizioni: col.ammonizioni != null ? numero(r[col.ammonizioni]) : 0,
      espulsioni: col.espulsioni != null ? numero(r[col.espulsioni]) : 0,
      golSubiti: col.golSubiti != null ? numero(r[col.golSubiti]) : 0,
      rigoriParati: col.rigoriParati != null ? numero(r[col.rigoriParati]) : 0,
    };

    const id = col.id != null ? numero(r[col.id]) : 0;
    if (id > 0) perId[id] = voce;
    perNome[norm(nome)] = voce;
    righe++;
  }

  if (righe === 0) {
    throw new Error("Nessuna riga con presenze valide: il file sembra vuoto.");
  }

  return { perId, perNome, stagione, righe, baseline, avvisi };
}

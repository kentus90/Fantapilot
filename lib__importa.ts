import { Giocatore, RuoloClassic, RuoloMantra } from "./types";

/**
 * Il listone ufficiale cambia leggermente ogni stagione: righe di intestazione
 * in più, colonne rinominate, ordine diverso. Quindi non si legge per posizione:
 * si cerca la riga che contiene "Nome" e "Squadra" e si mappano le colonne per
 * nome, con tolleranza su punti, spazi e maiuscole.
 */

const norm = (v: unknown) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .replace(/\./g, "")
    .trim()
    .toLowerCase();

const ALIAS: Record<string, string[]> = {
  id: ["id"],
  ruoloC: ["r", "ruolo", "ruolo classic"],
  ruoloM: ["rm", "ruolo mantra", "ruoli mantra"],
  nome: ["nome", "calciatore", "giocatore"],
  squadra: ["squadra", "team"],
  qtC: ["qta", "qt a", "quotazione attuale", "qti", "qt i", "quotazione"],
  qtM: ["qta m", "qt a m", "qti m", "qt i m", "quotazione attuale mantra"],
  fvmC: ["fvm"],
  fvmM: ["fvm m", "fvmm"],
};

function trovaColonne(header: unknown[]): Record<string, number> {
  const mappa: Record<string, number> = {};
  header.forEach((cella, i) => {
    const h = norm(cella);
    if (!h) return;
    for (const [chiave, alias] of Object.entries(ALIAS)) {
      if (mappa[chiave] != null) continue;
      if (alias.includes(h)) mappa[chiave] = i;
    }
  });
  return mappa;
}

function numero(v: unknown): number {
  const n = parseFloat(String(v ?? "").replace(",", "."));
  return isNaN(n) ? 0 : n;
}

function splitRuoli(v: unknown): string[] {
  return String(v ?? "")
    .split(/[;,/|]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface EsitoImport {
  giocatori: Giocatore[];
  avvisi: string[];
}

/** rows = foglio come matrice di celle (SheetJS: sheet_to_json con header:1) */
export function parseListone(rows: unknown[][]): EsitoImport {
  const avvisi: string[] = [];

  const idxHeader = rows.findIndex((r) => {
    const set = new Set(r.map(norm));
    return set.has("nome") && set.has("squadra");
  });
  if (idxHeader === -1) {
    throw new Error(
      "Non trovo la riga di intestazione: servono almeno le colonne Nome e Squadra."
    );
  }

  const col = trovaColonne(rows[idxHeader]);
  if (col.nome == null || col.squadra == null) {
    throw new Error("Colonne Nome/Squadra non riconosciute.");
  }
  if (col.qtC == null && col.qtM == null) {
    throw new Error("Nessuna colonna di quotazione riconosciuta.");
  }
  if (col.ruoloM == null) {
    avvisi.push("Colonna ruoli Mantra assente: la modalità Mantra userà i ruoli Classic.");
  }
  if (col.qtM == null) {
    avvisi.push("Quotazioni Mantra assenti: verranno usate quelle Classic.");
  }

  const giocatori: Giocatore[] = [];
  let scartate = 0;

  for (let i = idxHeader + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const nome = String(r[col.nome] ?? "").trim();
    const squadra = String(r[col.squadra] ?? "").trim();
    if (!nome || !squadra) {
      scartate++;
      continue;
    }

    const ruoliC = (col.ruoloC != null ? splitRuoli(r[col.ruoloC]) : ["C"]).filter((x) =>
      ["P", "D", "C", "A"].includes(x.toUpperCase())
    ).map((x) => x.toUpperCase()) as RuoloClassic[];

    const ruoliMRaw = col.ruoloM != null ? splitRuoli(r[col.ruoloM]) : [];
    const ruoliM = (ruoliMRaw.length ? ruoliMRaw : mappaClassicSuMantra(ruoliC)) as RuoloMantra[];

    const qtC = col.qtC != null ? numero(r[col.qtC]) : 0;
    const qtM = col.qtM != null ? numero(r[col.qtM]) : qtC;

    giocatori.push({
      id: col.id != null && numero(r[col.id]) > 0 ? numero(r[col.id]) : 900000 + i,
      nome,
      squadra,
      ruoliClassic: ruoliC.length ? ruoliC : ["C"],
      ruoliMantra: ruoliM.length ? ruoliM : ["M"],
      qtClassic: Math.max(1, qtC),
      qtMantra: Math.max(1, qtM),
      fvmClassic: col.fvmC != null ? numero(r[col.fvmC]) : Math.max(1, qtC),
      fvmMantra: col.fvmM != null ? numero(r[col.fvmM]) : Math.max(1, qtM),
    });
  }

  if (giocatori.length < 100) {
    avvisi.push(
      `Solo ${giocatori.length} giocatori importati: controlla di aver esportato il listone completo senza filtri.`
    );
  }
  if (scartate > 0) avvisi.push(`${scartate} righe ignorate perché incomplete.`);

  return { giocatori, avvisi };
}

function mappaClassicSuMantra(ruoli: RuoloClassic[]): RuoloMantra[] {
  const m: Record<RuoloClassic, RuoloMantra> = {
    P: "Por",
    D: "Dc",
    C: "M",
    A: "Pc",
  };
  return ruoli.map((r) => m[r]);
}

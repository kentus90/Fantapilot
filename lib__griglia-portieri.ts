import { Giocatore } from "./types";

/**
 * Griglia portieri 2026/27 — quante volte, nella stagione, i portieri di due
 * squadre giocano in casa nella stessa giornata.
 *
 * Serve a scegliere la seconda scelta: se i tuoi due portieri sono spesso in
 * casa insieme, in quelle giornate ne schieri uno solo e l'altro è un doppione.
 * Più il numero è basso, più le partite in casa si alternano e più giornate
 * copri con un titolare che gioca davanti al proprio pubblico.
 *
 * La matrice è simmetrica e verificata tale all'importazione.
 */
export const GRIGLIA_PORTIERI: Record<string, Record<string, number>> = {
  Ata: { Bol: 6, Cag: 6, Com: 10, Fio: 8, Fro: 5, Gen: 8, Int: 8, Juv: 10, Laz: 12, Lec: 13, Mil: 11, Mon: 7, Nap: 11, Par: 7, Rom: 7, Sas: 14, Tor: 9, Udi: 10, Ven: 9 },
  Bol: { Ata: 6, Cag: 9, Com: 12, Fio: 10, Fro: 11, Gen: 7, Int: 9, Juv: 11, Laz: 7, Lec: 6, Mil: 10, Mon: 13, Nap: 6, Par: 11, Rom: 12, Sas: 6, Tor: 8, Udi: 10, Ven: 7 },
  Cag: { Ata: 6, Bol: 9, Com: 11, Fio: 6, Fro: 8, Gen: 10, Int: 12, Juv: 8, Laz: 11, Lec: 10, Mil: 7, Mon: 9, Nap: 12, Par: 10, Rom: 8, Sas: 8, Tor: 11, Udi: 9, Ven: 6 },
  Com: { Ata: 10, Bol: 12, Cag: 11, Fio: 6, Fro: 6, Gen: 7, Int: 10, Juv: 8, Laz: 10, Lec: 13, Mil: 9, Mon: 9, Nap: 7, Par: 7, Rom: 9, Sas: 11, Tor: 11, Udi: 8, Ven: 7 },
  Fio: { Ata: 8, Bol: 10, Cag: 6, Com: 6, Fro: 10, Gen: 8, Int: 10, Juv: 11, Laz: 6, Lec: 6, Mil: 9, Mon: 12, Nap: 7, Par: 12, Rom: 13, Sas: 7, Tor: 8, Udi: 11, Ven: 11 },
  Fro: { Ata: 5, Bol: 11, Cag: 8, Com: 6, Fio: 10, Gen: 14, Int: 10, Juv: 9, Laz: 7, Lec: 7, Mil: 9, Mon: 7, Nap: 6, Par: 11, Rom: 12, Sas: 6, Tor: 10, Udi: 10, Ven: 13 },
  Gen: { Ata: 8, Bol: 7, Cag: 10, Com: 7, Fio: 8, Fro: 14, Int: 12, Juv: 5, Laz: 9, Lec: 8, Mil: 7, Mon: 7, Nap: 10, Par: 9, Rom: 10, Sas: 7, Tor: 14, Udi: 7, Ven: 12 },
  Int: { Ata: 8, Bol: 9, Cag: 12, Com: 10, Fio: 10, Fro: 10, Gen: 12, Juv: 7, Laz: 7, Lec: 8, Mil: 0, Mon: 7, Nap: 10, Par: 13, Rom: 12, Sas: 4, Tor: 12, Udi: 12, Ven: 8 },
  Juv: { Ata: 10, Bol: 11, Cag: 8, Com: 8, Fio: 11, Fro: 9, Gen: 5, Int: 7, Laz: 13, Lec: 12, Mil: 12, Mon: 10, Nap: 12, Par: 10, Rom: 6, Sas: 10, Tor: 0, Udi: 9, Ven: 8 },
  Laz: { Ata: 12, Bol: 7, Cag: 11, Com: 10, Fio: 6, Fro: 7, Gen: 9, Int: 7, Juv: 13, Lec: 13, Mil: 12, Mon: 7, Nap: 16, Par: 7, Rom: 0, Sas: 12, Tor: 6, Udi: 8, Ven: 8 },
  Lec: { Ata: 13, Bol: 6, Cag: 10, Com: 13, Fio: 6, Fro: 7, Gen: 8, Int: 8, Juv: 12, Laz: 13, Mil: 11, Mon: 6, Nap: 11, Par: 4, Rom: 6, Sas: 14, Tor: 7, Udi: 7, Ven: 9 },
  Mil: { Ata: 11, Bol: 10, Cag: 7, Com: 9, Fio: 9, Fro: 9, Gen: 7, Int: 0, Juv: 12, Laz: 12, Lec: 11, Mon: 12, Nap: 9, Par: 6, Rom: 7, Sas: 15, Tor: 7, Udi: 7, Ven: 11 },
  Mon: { Ata: 7, Bol: 13, Cag: 9, Com: 9, Fio: 12, Fro: 7, Gen: 7, Int: 7, Juv: 10, Laz: 7, Lec: 6, Mil: 12, Nap: 10, Par: 9, Rom: 12, Sas: 10, Tor: 9, Udi: 9, Ven: 6 },
  Nap: { Ata: 11, Bol: 6, Cag: 12, Com: 7, Fio: 7, Fro: 6, Gen: 10, Int: 10, Juv: 12, Laz: 16, Lec: 11, Mil: 9, Mon: 10, Par: 8, Rom: 3, Sas: 11, Tor: 7, Udi: 8, Ven: 7 },
  Par: { Ata: 7, Bol: 11, Cag: 10, Com: 7, Fio: 12, Fro: 11, Gen: 9, Int: 13, Juv: 10, Laz: 7, Lec: 4, Mil: 6, Mon: 9, Nap: 8, Rom: 12, Sas: 4, Tor: 9, Udi: 11, Ven: 11 },
  Rom: { Ata: 7, Bol: 12, Cag: 8, Com: 9, Fio: 13, Fro: 12, Gen: 10, Int: 12, Juv: 6, Laz: 0, Lec: 6, Mil: 7, Mon: 12, Nap: 3, Par: 12, Sas: 7, Tor: 13, Udi: 11, Ven: 11 },
  Sas: { Ata: 14, Bol: 6, Cag: 8, Com: 11, Fio: 7, Fro: 6, Gen: 7, Int: 4, Juv: 10, Laz: 12, Lec: 14, Mil: 15, Mon: 10, Nap: 11, Par: 4, Rom: 7, Tor: 9, Udi: 7, Ven: 9 },
  Tor: { Ata: 9, Bol: 8, Cag: 11, Com: 11, Fio: 8, Fro: 10, Gen: 14, Int: 12, Juv: 0, Laz: 6, Lec: 7, Mil: 7, Mon: 9, Nap: 7, Par: 9, Rom: 13, Sas: 9, Udi: 10, Ven: 11 },
  Udi: { Ata: 10, Bol: 10, Cag: 9, Com: 8, Fio: 11, Fro: 10, Gen: 7, Int: 12, Juv: 9, Laz: 8, Lec: 7, Mil: 7, Mon: 9, Nap: 8, Par: 11, Rom: 11, Sas: 7, Tor: 10, Ven: 7 },
  Ven: { Ata: 9, Bol: 7, Cag: 6, Com: 7, Fio: 11, Fro: 13, Gen: 12, Int: 8, Juv: 8, Laz: 8, Lec: 9, Mil: 11, Mon: 6, Nap: 7, Par: 11, Rom: 11, Sas: 9, Tor: 11, Udi: 7 },
};

/** Le sigle della griglia, nell'ordine originale. */
export const SIGLE_GRIGLIA = Object.keys(GRIGLIA_PORTIERI);

/**
 * Le sigle sono di tre lettere ("Ata"), il listone scrive i nomi per esteso
 * ("Atalanta"). Le tre lettere iniziali bastano per tutte le venti squadre
 * della griglia, ma se un anno cambiassero le promosse la corrispondenza
 * fallisce in silenzio: per questo la funzione restituisce null invece di
 * inventare un accostamento.
 */
export function siglaDiSquadra(squadra: string): string | null {
  const s = squadra.trim().toLowerCase();
  if (!s) return null;
  const trovata = SIGLE_GRIGLIA.find((sig) => s.startsWith(sig.toLowerCase()));
  return trovata ?? null;
}

export function incroci(squadraA: string, squadraB: string): number | null {
  const a = siglaDiSquadra(squadraA);
  const b = siglaDiSquadra(squadraB);
  if (!a || !b || a === b) return null;
  const v = GRIGLIA_PORTIERI[a]?.[b];
  return typeof v === "number" ? v : null;
}

export interface Abbinamento {
  giocatore: Giocatore;
  incroci: number;
  prezzo: number;
  /** ottimo = tra i migliori possibili con quel titolare */
  qualita: "ottimo" | "buono" | "mediocre";
}

/**
 * Dato un portiere, ordina i possibili compagni di reparto per quante volte
 * si pestano i piedi. Il prezzo entra come secondo criterio: a parità di
 * incroci conviene sempre il più economico, perché la seconda scelta non
 * gioca abbastanza da giustificare crediti.
 */
export function abbinamenti(
  titolare: Giocatore,
  candidati: Giocatore[],
  prezzoDi: (g: Giocatore) => number,
  limite = 8
): Abbinamento[] {
  const valori: Abbinamento[] = [];
  for (const c of candidati) {
    if (c.id === titolare.id) continue;
    const n = incroci(titolare.squadra, c.squadra);
    if (n === null) continue;
    valori.push({ giocatore: c, incroci: n, prezzo: prezzoDi(c), qualita: "mediocre" });
  }
  if (!valori.length) return [];

  const minimo = Math.min(...valori.map((v) => v.incroci));
  for (const v of valori) {
    v.qualita =
      v.incroci <= minimo + 1 ? "ottimo" : v.incroci <= minimo + 3 ? "buono" : "mediocre";
  }

  return valori
    .sort((x, y) => x.incroci - y.incroci || x.prezzo - y.prezzo)
    .slice(0, limite);
}

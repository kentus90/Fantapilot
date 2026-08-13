import { ConfigLega, Giocatore, RUOLI_CLASSIC, RUOLI_MANTRA, Sistema } from "./types";

/**
 * Una "struttura" descrive come è fatta la rosa nella tua lega: quante caselle
 * ci sono e quali ruoli del listone può occupare ciascuna.
 *
 * Il punto non è cosmetico. Se le caselle sono 4 reparti separati, il motore
 * calcola scarsità e riserva reparto per reparto. Se invece la rosa è
 * "2 portieri + 28 di movimento", non esiste nessuna scarsità di difensori:
 * esiste un unico grande mercato di giocatori di movimento, e i prezzi vanno
 * calcolati su quello. Sbagliare qui vuol dire sbagliare tutti i tetti.
 */
export interface Struttura {
  id: string;
  etichetta: string;
  sistema: Sistema;
  slot: Record<string, number>;
  eligibilita: Record<string, string[]>;
  ripiego?: Record<string, string[]>;
  piano: Record<string, number>;
}

const MOVIMENTO_MANTRA = RUOLI_MANTRA.filter((r) => r !== "Por") as unknown as string[];

export const STRUTTURE: Struttura[] = [
  {
    id: "classic-reparti",
    etichetta: "Classic — reparti separati (3-8-8-6)",
    sistema: "classic",
    slot: { P: 3, D: 8, C: 8, A: 6 },
    eligibilita: { P: ["P"], D: ["D"], C: ["C"], A: ["A"] },
    piano: { P: 6, D: 14, C: 30, A: 50 },
  },
  {
    id: "mantra-libero",
    etichetta: "Mantra — 2 portieri + 28 di movimento",
    sistema: "mantra",
    slot: { Por: 2, MOV: 28 },
    eligibilita: { Por: ["Por"], MOV: MOVIMENTO_MANTRA },
    // due portieri obbligatori, un eventuale terzo occupa una casella di movimento
    ripiego: { MOV: ["Por"] },
    piano: { Por: 5, MOV: 95 },
  },
  {
    id: "mantra-reparti",
    etichetta: "Mantra — reparti separati",
    sistema: "mantra",
    slot: { Por: 3, DIF: 8, CEN: 8, ATT: 6 },
    eligibilita: {
      Por: ["Por"],
      DIF: ["Dc", "Dd", "Ds"],
      CEN: ["E", "M", "C", "W", "T"],
      ATT: ["A", "Pc"],
    },
    piano: { Por: 6, DIF: 14, CEN: 30, ATT: 50 },
  },
];

export const strutturaPerId = (id: string) =>
  STRUTTURE.find((s) => s.id === id) ?? STRUTTURE[0];

/**
 * Nome per esteso di un singolo ruolo del listone, al singolare.
 *
 * Serve separata da ETICHETTA_RUOLO perché quella descrive le CASELLE di rosa
 * ("Difensori", 8 posti), mentre in Mantra un giocatore ricopre più ruoli
 * precisi e vanno letti uno per uno: "Ala" e "Trequartista", non "Centrocampisti".
 */
export const NOME_RUOLO: Record<string, string> = {
  P: "Portiere",
  D: "Difensore",
  C: "Centrocampista",
  A: "Attaccante",
  Por: "Portiere",
  Dc: "Difensore centrale",
  Dd: "Terzino destro",
  Ds: "Terzino sinistro",
  E: "Esterno",
  M: "Mediano",
  W: "Ala",
  T: "Trequartista",
  Pc: "Punta centrale",
};

export const ETICHETTA_RUOLO: Record<string, string> = {
  P: "Portieri", D: "Difensori", C: "Centrocampisti", A: "Attaccanti",
  MOV: "Movimento", DIF: "Difensori", CEN: "Centrocampisti", ATT: "Attaccanti",
  Por: "Portieri", Dc: "Dif. centrale", Dd: "Terzino destro", Ds: "Terzino sinistro",
  E: "Esterno", M: "Mediano", W: "Ala", T: "Trequartista", Pc: "Punta centrale",
};

/** Macro-reparto di un ruolo del listone. Serve solo a leggere la rosa, non a vincolarla. */
export const MACRO_RUOLO: Record<string, "P" | "D" | "C" | "A"> = {
  P: "P", D: "D", C: "C", A: "A",
  Por: "P", Dc: "D", Dd: "D", Ds: "D",
  E: "C", M: "C", W: "C", T: "C",
  Pc: "A",
};

export const ETICHETTA_MACRO: Record<string, string> = {
  P: "Portieri", D: "Difesa", C: "Centrocampo", A: "Attacco",
};

export function ruoliDelSistema(sistema: Sistema): string[] {
  return sistema === "classic" ? [...RUOLI_CLASSIC] : [...RUOLI_MANTRA];
}

export function ruoliGiocatore(g: Giocatore, sistema: Sistema): string[] {
  return sistema === "classic" ? g.ruoliClassic : g.ruoliMantra;
}

export function quotazione(g: Giocatore, sistema: Sistema): number {
  return sistema === "classic" ? g.qtClassic : g.qtMantra;
}

export function fvm(g: Giocatore, sistema: Sistema): number {
  return sistema === "classic" ? g.fvmClassic : g.fvmMantra;
}

export function slotTotali(config: ConfigLega): number {
  return Object.values(config.slot).reduce((a, b) => a + b, 0);
}

/** Le caselle di rosa che questo giocatore può occupare, ripieghi compresi. */
export function slotPossibili(g: Giocatore, config: ConfigLega): string[] {
  return Object.keys(config.slot).filter((casella) => eleggibile(g, casella, config));
}

/** Può occupare la casella? Usata quando registri un'aggiudicazione. */
export function eleggibile(g: Giocatore, casella: string, config: ConfigLega): boolean {
  const suoi = ruoliGiocatore(g, config.sistema);
  const ammessi = [
    ...(config.slotEligibilita[casella] ?? [casella]),
    ...(config.slotRipiego?.[casella] ?? []),
  ];
  return suoi.some((r) => ammessi.includes(r));
}

/**
 * Compete per i crediti di questa casella? Usata per costruire il pool e
 * quindi i prezzi. Esclude i ripieghi: il terzo portiere può stare in una
 * casella di movimento, ma non è uno dei 28 giocatori di movimento che il
 * mercato si contende.
 */
export function eleggibilePrincipale(
  g: Giocatore,
  casella: string,
  config: ConfigLega
): boolean {
  const ammessi = config.slotEligibilita[casella] ?? [casella];
  return ruoliGiocatore(g, config.sistema).some((r) => ammessi.includes(r));
}

export function configIniziale(strutturaId = "classic-reparti"): ConfigLega {
  const s = strutturaPerId(strutturaId);
  return {
    nome: "",
    sistema: s.sistema,
    struttura: s.id,
    budget: 500,
    partecipanti: [
      { id: "io", nome: "La mia squadra", io: true },
      ...Array.from({ length: 7 }, (_, i) => ({
        id: `p${i + 2}`,
        nome: `Squadra ${i + 2}`,
        io: false,
      })),
    ],
    slot: { ...s.slot },
    slotEligibilita: { ...s.eligibilita },
    slotRipiego: s.ripiego ? { ...s.ripiego } : undefined,
    pianoBudget: { ...s.piano },
    rilancioMinimo: 1,
    modificatoreDifesa: false,
  };
}

/** Configurazioni salvate prima dell'introduzione delle caselle: le raddrizza. */
export function normalizzaConfig(c: ConfigLega): ConfigLega {
  if (c.slotEligibilita && c.struttura) {
    // configurazioni salvate prima dei ripieghi: li recupera dalla struttura
    if (c.slotRipiego === undefined) {
      const s = strutturaPerId(c.struttura);
      return { ...c, slotRipiego: s.ripiego ? { ...s.ripiego } : undefined };
    }
    return c;
  }
  const fallback = c.sistema === "mantra" ? "mantra-libero" : "classic-reparti";
  const s = strutturaPerId(fallback);
  return {
    ...c,
    struttura: s.id,
    slot: { ...s.slot },
    slotEligibilita: { ...s.eligibilita },
    slotRipiego: s.ripiego ? { ...s.ripiego } : undefined,
    pianoBudget: { ...s.piano },
  };
}

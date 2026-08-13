// FantaPilot — modello dati
// Principio: lo stato NON viene salvato. Si salva solo il log degli eventi.
// Rose, budget, inflazione, consigli: tutto derivato ricalcolando il log.
// Conseguenza: undo gratis, e nessuno stato che possa "scivolare" durante l'asta.

export type Sistema = "classic" | "mantra";

/** Ruoli Classic */
export const RUOLI_CLASSIC = ["P", "D", "C", "A"] as const;

/** Ruoli Mantra */
export const RUOLI_MANTRA = [
  "Por", "Dc", "Dd", "Ds", "E", "M", "C", "W", "T", "A", "Pc",
] as const;

export type RuoloClassic = (typeof RUOLI_CLASSIC)[number];
export type RuoloMantra = (typeof RUOLI_MANTRA)[number];
export type Ruolo = RuoloClassic | RuoloMantra;

export interface Giocatore {
  id: number;
  nome: string;
  squadra: string;
  /** Sempre un array. Classic: un elemento. Mantra: da 1 a 3. */
  ruoliClassic: RuoloClassic[];
  ruoliMantra: RuoloMantra[];
  /** Quotazione iniziale Classic (listone ufficiale) */
  qtClassic: number;
  /** Quotazione iniziale Mantra */
  qtMantra: number;
  /** Fantavalore di mercato Classic — indice di appetibilità, non prezzo */
  fvmClassic: number;
  fvmMantra: number;
}

/** Dati che aggiungi tu prima dell'asta: la tua lista obiettivi. */
export interface SchedaPersonale {
  giocatoreId: number;
  /** 1 = obiettivo primario, 2 = alternativa, 3 = ripiego, 0 = da evitare */
  fascia: 0 | 1 | 2 | 3;
  /** Il tetto che ti sei dato a freddo. Il motore non lo supera mai. */
  prezzoMax?: number;
  /**
   * Posto nella probabile formazione.
   * "titolare" è negli undici, "ballottaggio" se lo gioca con un altro,
   * "fuori" se nella formazione non compare.
   */
  titolarita?: "titolare" | "ballottaggio" | "fuori";
  /** Con chi si contende il posto, se in ballottaggio. */
  contende?: string;
  /** Modulo della sua squadra, es. 4-3-3. */
  modulo?: string;
  titolare?: boolean;
  /** Prima scelta dal dischetto. Vale molto: sono bonus quasi garantiti. */
  rigorista?: boolean;
  /** Batte punizioni o calci d'angolo. Vale meno, ma vale. */
  piazzati?: boolean;
  /** 1, 2 o 3 nella gerarchia dei rigori. La seconda scelta conta poco. */
  ordineRigori?: number;
  rischioInfortunio?: 0 | 1 | 2; // 0 basso, 1 medio, 2 alto
  /** Fuori adesso. Il motore lo segnala e abbassa l'indice di convenienza. */
  infortunato?: boolean;
  /** Rientro previsto, testo libero: "fine settembre", "3-4 settimane", "15/09". */
  rientro?: string;
  note?: string;
}

export interface Partecipante {
  id: string;
  nome: string;
  /** true per la tua squadra: il motore consiglia solo per questa */
  io: boolean;
}

export interface ConfigLega {
  nome: string;
  sistema: Sistema;
  /** Come è strutturata la rosa. Vedi STRUTTURE in roles.ts */
  struttura: string;
  budget: number;
  partecipanti: Partecipante[];
  /** Quanti slot per ogni casella di rosa. Classic: {P:3,D:8,C:8,A:6} */
  slot: Record<string, number>;
  /**
   * Quali ruoli del listone possono occupare ogni casella.
   * È il pezzo che separa la casella dal ruolo: in una lega che chiede
   * "2 portieri e 28 di movimento" la casella MOV accetta qualsiasi ruolo
   * tranne il portiere, e il motore smette di ragionare per reparti.
   */
  slotEligibilita: Record<string, string[]>;
  /**
   * Ruoli ammessi in una casella ma che NON competono per i crediti di quella
   * casella. Serve ai regolamenti che dicono "almeno due portieri" invece di
   * "esattamente due": il terzo portiere può occupare una casella di movimento,
   * ma non deve entrare nel calcolo dei prezzi dei giocatori di movimento,
   * altrimenti falserebbe il mercato di 28 caselle su 30.
   */
  slotRipiego?: Record<string, string[]>;
  /** Ripartizione del budget in % per casella. Somma = 100. */
  pianoBudget: Record<string, number>;
  /** Rilancio minimo consentito dalla lega */
  rilancioMinimo: number;
  /**
   * Modificatore di difesa attivo.
   *
   * Cambia il modo di valutare i difensori: non conta più solo quanti bonus
   * portano, ma quanto alto e regolare è il loro voto, e se giocano insieme.
   */
  modificatoreDifesa?: boolean;
}

/** L'unico evento che viene registrato. Tutto il resto è derivato. */
export interface Aggiudicazione {
  giocatoreId: number;
  partecipanteId: string;
  prezzo: number;
  /** Su quale slot pesa. In Classic coincide col ruolo, in Mantra lo scegli. */
  slotRuolo: string;
  ts: number;
}

export interface StatoSalvato {
  config: ConfigLega;
  eventi: Aggiudicazione[];
  schede: Record<number, SchedaPersonale>;
  /** Statistiche storiche per giocatore, una voce per stagione importata. */
  statistiche?: Record<number, import("./statistiche").StatStagione[]>;
  /** Numeri grezzi dei campionati esteri: informativi, fuori dal motore. */
  statEstere?: Record<number, import("./statistiche").StatEstera[]>;
  versione: 1;
}

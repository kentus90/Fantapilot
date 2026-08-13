import {
  Aggiudicazione,
  ConfigLega,
  Giocatore,
  SchedaPersonale,
} from "./types";
import {
  eleggibilePrincipale,
  ETICHETTA_RUOLO,
  MACRO_RUOLO,
  quotazione,
  ruoliGiocatore,
} from "./roles";
import {
  ArchivioStat,
  bonusRendimento,
  calcolaRendimento,
  Rendimento,
  resaPerCredito,
  stimaDaQuotazione,
} from "./statistiche";

// ---------------------------------------------------------------------------
// Tutto qui dentro è puro: (config, giocatori, eventi) -> numeri.
// Nessuno stato interno, nessun effetto collaterale. Si ricalcola da zero
// dopo ogni aggiudicazione: con 600 giocatori costa meno di un millisecondo.
// ---------------------------------------------------------------------------

export interface StatoSquadra {
  id: string;
  nome: string;
  io: boolean;
  speso: number;
  residuo: number;
  acquisti: { giocatore: Giocatore; prezzo: number; slotRuolo: string }[];
  slotUsati: Record<string, number>;
  slotResidui: Record<string, number>;
  slotResiduiTot: number;
  /** Massimo teorico: tutto il residuo, tenendo 1 credito per ogni altro slot. */
  maxOfferta: number;
  /**
   * Quanto questa squadra ha pagato rispetto al valore atteso dei suoi acquisti.
   * 1.0 = paga il giusto. 1.4 = strapaga. 0.8 = compra sotto prezzo.
   * È la misura di aggressività che alimenta la previsione dei rilanci.
   */
  aggressivita: number;
}

export interface StatoMercato {
  squadre: StatoSquadra[];
  io: StatoSquadra;
  vendutiIds: Set<number>;
  disponibili: Giocatore[];
  creditiTotali: number;
  creditiSpesi: number;
  creditiResidui: number;
  slotResiduiMercato: number;
  mediaPerSlotResiduo: number;
  /** >1 = mercato caro, i prezzi stanno salendo sopra il listino. */
  inflazione: number;
  /** Per ruolo: i giocatori ancora in gioco che verranno realisticamente comprati. */
  poolPerRuolo: Record<string, Giocatore[]>;
  valoreResiduoPool: number;
  /** Prezzo atteso a listino, calibrato sul budget della lega, a mercato vergine. */
  prezzoBase: (g: Giocatore) => number;
  /** Prezzo giusto ADESSO, dati i crediti che restano davvero in circolazione. */
  prezzoLive: (g: Giocatore) => number;
}

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

export function derivaStato(
  config: ConfigLega,
  giocatori: Giocatore[],
  eventi: Aggiudicazione[]
): StatoMercato {
  const byId = new Map(giocatori.map((g) => [g.id, g]));
  const sistema = config.sistema;
  const ruoli = Object.keys(config.slot);

  // --- prezzo base: quota del giocatore sul valore totale del listone utile ---
  const creditiTotali = config.budget * config.partecipanti.length;

  const poolIniziale = costruisciPool(giocatori, config, new Set());
  const uniciPool0 = unici(Object.values(poolIniziale).flat());
  const valoreBase = uniciPool0.reduce(
    (s, g) => s + quotazione(g, sistema),
    0
  ) || 1;
  const prezzoBase = (g: Giocatore) =>
    Math.max(1, Math.round((quotazione(g, sistema) / valoreBase) * creditiTotali));

  // --- stato per squadra ---
  const squadre: StatoSquadra[] = config.partecipanti.map((p) => {
    const acquisti = eventi
      .filter((e) => e.partecipanteId === p.id)
      .map((e) => ({
        giocatore: byId.get(e.giocatoreId)!,
        prezzo: e.prezzo,
        slotRuolo: e.slotRuolo,
      }))
      .filter((a) => a.giocatore);

    const speso = acquisti.reduce((s, a) => s + a.prezzo, 0);
    const slotUsati: Record<string, number> = {};
    const slotResidui: Record<string, number> = {};
    for (const r of ruoli) slotUsati[r] = 0;
    for (const a of acquisti) slotUsati[a.slotRuolo] = (slotUsati[a.slotRuolo] ?? 0) + 1;
    for (const r of ruoli) slotResidui[r] = Math.max(0, config.slot[r] - slotUsati[r]);

    const slotResiduiTot = Object.values(slotResidui).reduce((a, b) => a + b, 0);
    const residuo = config.budget - speso;
    const maxOfferta =
      slotResiduiTot === 0 ? 0 : Math.max(0, residuo - (slotResiduiTot - 1));

    const attesoSuiSuoi = acquisti.reduce((s, a) => s + prezzoBase(a.giocatore), 0);
    const aggressivita = attesoSuiSuoi > 0 ? speso / attesoSuiSuoi : 1;

    return {
      id: p.id,
      nome: p.nome,
      io: p.io,
      speso,
      residuo,
      acquisti,
      slotUsati,
      slotResidui,
      slotResiduiTot,
      maxOfferta,
      aggressivita,
    };
  });

  const vendutiIds = new Set(eventi.map((e) => e.giocatoreId));
  const disponibili = giocatori.filter((g) => !vendutiIds.has(g.id));

  const creditiSpesi = eventi.reduce((s, e) => s + e.prezzo, 0);
  const creditiResidui = creditiTotali - creditiSpesi;
  const slotResiduiMercato = squadre.reduce((s, t) => s + t.slotResiduiTot, 0);
  const mediaPerSlotResiduo =
    slotResiduiMercato > 0 ? creditiResidui / slotResiduiMercato : 0;

  const attesoVenduti = eventi.reduce((s, e) => {
    const g = byId.get(e.giocatoreId);
    return g ? s + prezzoBase(g) : s;
  }, 0);
  const inflazione = attesoVenduti > 0 ? creditiSpesi / attesoVenduti : 1;

  // --- pool residuo: chi verrà davvero comprato da qui in avanti ---
  const poolPerRuolo = costruisciPool(giocatori, config, vendutiIds, squadre);
  const uniciPool = unici(Object.values(poolPerRuolo).flat());
  const valoreResiduoPool =
    uniciPool.reduce((s, g) => s + quotazione(g, sistema), 0) || 1;

  const inPool = new Set(uniciPool.map((g) => g.id));
  const prezzoLive = (g: Giocatore) => {
    if (vendutiIds.has(g.id)) return 0;
    if (!inPool.has(g.id)) return 1; // fuori dai radar: si prende a 1
    const p = (quotazione(g, sistema) / valoreResiduoPool) * creditiResidui;
    return Math.max(1, Math.round(p));
  };

  return {
    squadre,
    io: squadre.find((s) => s.io) ?? squadre[0],
    vendutiIds,
    disponibili,
    creditiTotali,
    creditiSpesi,
    creditiResidui,
    slotResiduiMercato,
    mediaPerSlotResiduo,
    inflazione,
    poolPerRuolo,
    valoreResiduoPool,
    prezzoBase,
    prezzoLive,
  };
}

/**
 * Per ogni ruolo tiene solo i migliori N ancora disponibili, dove N è il numero
 * di slot che il mercato deve ancora riempire in quel ruolo. Il resto del
 * listone non compete per i crediti: sono i giocatori da 1.
 */
function costruisciPool(
  giocatori: Giocatore[],
  config: ConfigLega,
  venduti: Set<number>,
  squadre?: StatoSquadra[]
): Record<string, Giocatore[]> {
  const out: Record<string, Giocatore[]> = {};
  for (const casella of Object.keys(config.slot)) {
    const slotDaRiempire = squadre
      ? squadre.reduce((s, t) => s + (t.slotResidui[casella] ?? 0), 0)
      : config.slot[casella] * config.partecipanti.length;

    out[casella] = giocatori
      .filter((g) => !venduti.has(g.id))
      .filter((g) => eleggibilePrincipale(g, casella, config))
      .sort((a, b) => quotazione(b, config.sistema) - quotazione(a, config.sistema))
      .slice(0, slotDaRiempire);
  }
  return out;
}

/**
 * Quanto costerà realisticamente riempire n caselle di un certo tipo.
 *
 * Non si prendono gli n più cari (nessuno vince tutte le aste) né gli n più
 * economici (nessuno riempie una rosa solo di scarti). Il pool è già tagliato
 * sui giocatori che verranno effettivamente comprati da tutti: prendendone uno
 * ogni N, con N = numero di squadre, si ottiene la fetta che ti spetta se le
 * aste vanno come devono andare. È il numero su cui si regge il tuo tetto.
 */
function fetteGiuste(prezzi: number[], n: number, squadre: number): number[] {
  if (n <= 0) return [];
  const passo = Math.max(1, squadre);
  const offset = Math.floor(passo / 2);
  const out: number[] = [];
  for (let k = 0; k < n; k++) {
    const i = k * passo + offset;
    out.push(i < prezzi.length ? prezzi[i] : 1);
  }
  return out;
}

function costoFettaGiusta(prezzi: number[], n: number, squadre: number): number {
  return fetteGiuste(prezzi, n, squadre).reduce((a, b) => a + b, 0);
}

function unici(gs: Giocatore[]): Giocatore[] {
  const m = new Map<number, Giocatore>();
  for (const g of gs) m.set(g.id, g);
  return [...m.values()];
}

/**
 * Tabella dei rendimenti: osservati dove c'è lo storico, stimati dalla
 * quotazione dove manca. Si costruisce una volta sola e si riusa, perché
 * la stima richiede di guardare tutti gli altri giocatori del ruolo.
 */
export function tabellaRendimenti(
  giocatori: Giocatore[],
  statistiche: ArchivioStat,
  config: ConfigLega
): Map<number, Rendimento | null> {
  const out = new Map<number, Rendimento | null>();
  const noti: { quotazione: number; macroRuolo: string; resa: number }[] = [];
  const senzaStorico: Giocatore[] = [];

  for (const g of giocatori) {
    const r = calcolaRendimento(statistiche[g.id] ?? []);
    out.set(g.id, r);
    const macro = MACRO_RUOLO[ruoliGiocatore(g, config.sistema)[0]] ?? "C";
    if (r) noti.push({ quotazione: quotazione(g, config.sistema), macroRuolo: macro, resa: r.resa });
    else senzaStorico.push(g);
  }

  for (const g of senzaStorico) {
    const macro = MACRO_RUOLO[ruoliGiocatore(g, config.sistema)[0]] ?? "C";
    out.set(
      g.id,
      stimaDaQuotazione(quotazione(g, config.sistema), macro, noti)
    );
  }

  return out;
}

// ---------------------------------------------------------------------------
// Consiglio su un singolo giocatore
// ---------------------------------------------------------------------------

export type Segnale = "affare" | "giusto" | "caro" | "fuoriPiano" | "stop" | "neutro";

export interface Consiglio {
  /** Rendimento storico, se le statistiche sono state importate. */
  rendimento: Rendimento | null;
  /** Punti sopra il pareggio per ogni credito richiesto. */
  resaPerCredito: number | null;
  prezzoBase: number;
  prezzoLive: number;
  /** Il massimo che potresti spendere svuotando la cassa. */
  maxAssoluto: number;
  /** Il massimo che puoi spendere continuando a completare la rosa. */
  maxConsigliato: number;
  /** Riserva che il motore sta proteggendo per gli slot ancora scoperti. */
  riserva: number;
  /** Fin dove arriverà probabilmente l'avversario più motivato. */
  previsioneMercato: number;
  /** Chi ti può battere e con quali crediti. */
  minacce: { nome: string; maxOfferta: number; previsione: number }[];
  /** Quanti giocatori di pari fascia restano se perdi questo. */
  alternativeRimaste: number;
  /** Chi sono, dal più redditizio. Serve a rispondere: "e se lo perdo?" */
  alternative: {
    id: number;
    nome: string;
    squadra: string;
    prezzo: number;
    infortunato: boolean;
    resa: number | null;
    fantamedia: number | null;
    /** true se la resa è dedotta dalla quotazione, non osservata. */
    stimato: boolean;
  }[];
  segnale: Segnale;
  motivo: string;
  /** 0–100: quanto conviene questo giocatore adesso, per te. */
  indice: number;
  /** Spiegazione del contributo del modificatore di difesa, se attivo. */
  notaDifesa?: string;
}

export function consiglia(
  g: Giocatore,
  slotRuolo: string,
  stato: StatoMercato,
  config: ConfigLega,
  schede: Record<number, SchedaPersonale>,
  offertaCorrente = 0,
  statistiche: ArchivioStat = {},
  rendimenti?: Map<number, Rendimento | null>
): Consiglio {
  const scheda = schede[g.id];
  const io = stato.io;
  const live = stato.prezzoLive(g);
  const base = stato.prezzoBase(g);
  const leggiRendimento = (id: number): Rendimento | null =>
    rendimenti ? rendimenti.get(id) ?? null : calcolaRendimento(statistiche[id] ?? []);
  const rendimento = leggiRendimento(g.id);

  // --- riserva: quanto devo tenere da parte per gli slot che restano ---
  const riserva = calcolaRiserva(stato, config, io, slotRuolo);
  const maxAssoluto = io.maxOfferta;
  let maxConsigliato = Math.max(0, io.residuo - riserva);
  if (scheda?.prezzoMax != null) {
    maxConsigliato = Math.min(maxConsigliato, scheda.prezzoMax);
  }
  maxConsigliato = Math.min(maxConsigliato, maxAssoluto);

  // --- previsione rilanci avversari ---
  const minacce = stato.squadre
    .filter((s) => !s.io)
    .filter((s) => (s.slotResidui[slotRuolo] ?? 0) > 0 && s.maxOfferta >= live * 0.5)
    .map((s) => ({
      nome: s.nome,
      maxOfferta: s.maxOfferta,
      previsione: Math.round(
        Math.min(s.maxOfferta, live * clamp(s.aggressivita, 0.75, 2.0))
      ),
    }))
    .sort((a, b) => b.previsione - a.previsione)
    .slice(0, 4);

  const previsioneMercato = minacce.length ? minacce[0].previsione : 1;

  const pool = stato.poolPerRuolo[slotRuolo] ?? [];
  const q = quotazione(g, config.sistema);
  const pariLivello = pool.filter(
    (p) => p.id !== g.id && quotazione(p, config.sistema) >= q * 0.75
  );
  const alternativeRimaste = pariLivello.length;
  /**
   * Le alternative si ordinano per rendimento storico, non per quotazione.
   * Con un mercato unico di movimento, "i più quotati" sarebbero i big da 40:
   * giocatori di un'altra categoria, non sostituti. Chi rende di più a parità
   * di fascia è invece la risposta alla domanda vera: se lo perdo, chi prendo?
   */
  const conResa = pariLivello.map((p) => {
    const r = leggiRendimento(p.id);
    return {
      id: p.id,
      nome: p.nome,
      squadra: p.squadra,
      prezzo: stato.prezzoLive(p),
      infortunato: !!schede[p.id]?.infortunato,
      resa: r?.resa ?? null,
      fantamedia: r && !r.stimato ? r.fantamedia : null,
      stimato: !!r?.stimato,
    };
  });
  const conStorico = conResa.some((a) => a.resa !== null);
  const alternative = [...conResa]
    .sort((a, b) =>
      conStorico
        ? (b.resa ?? -999) - (a.resa ?? -999)
        : b.prezzo - a.prezzo
    )
    .slice(0, 10);

  // --- segnale ---
  let segnale: Segnale = "neutro";
  let motivo = "";
  const off = offertaCorrente || 0;

  if (io.slotResiduiTot === 0) {
    segnale = "stop";
    motivo = "Rosa completa.";
  } else if ((io.slotResidui[slotRuolo] ?? 0) === 0) {
    segnale = "stop";
    motivo = `Caselle ${ETICHETTA_RUOLO[slotRuolo] ?? slotRuolo} già piene.`;
  } else if (off > maxAssoluto) {
    segnale = "stop";
    motivo = `Oltre il massimo assoluto (${maxAssoluto}). Non puoi.`;
  } else if (off > maxConsigliato) {
    segnale = "fuoriPiano";
    motivo =
      scheda?.prezzoMax != null && off > scheda.prezzoMax
        ? `Hai fissato ${scheda.prezzoMax} a freddo. Rispettalo.`
        : `Sopra il piano: restano ${io.slotResiduiTot - 1} slot da coprire con ${io.residuo - off} crediti.`;
  } else if (off <= live * 0.75 && off > 0) {
    segnale = "affare";
    motivo = `Sotto il valore di mercato (${live}). Rilancia.`;
  } else if (off > live * 1.35) {
    segnale = "caro";
    motivo = `Sopra il valore corrente (${live}), ma sostenibile. Vale solo se è un obiettivo.`;
  } else {
    segnale = "giusto";
    motivo = `In linea col mercato. Puoi arrivare a ${maxConsigliato}.`;
  }

  if (alternativeRimaste === 0 && segnale === "caro") {
    motivo += ` Ultimo del suo livello: se lo perdi, scendi di fascia.`;
  }

  if (scheda?.titolarita === "fuori" && segnale !== "stop") {
    motivo = "Fuori dalla probabile formazione. " + motivo;
  } else if (scheda?.titolarita === "ballottaggio" && segnale === "caro") {
    motivo += ` In ballottaggio${scheda.contende ? ` con ${scheda.contende}` : ""}: il posto non è suo.`;
  }

  if (scheda?.infortunato && segnale !== "stop") {
    motivo =
      `Infortunato${scheda.rientro ? `, rientro ${scheda.rientro}` : ""}. ` + motivo;
  }

  // --- indice di convenienza 0–100 ---
  const rapporto = live > 0 ? clamp((live - Math.max(off, 1)) / live, -1, 1) : 0;
  const bonusFascia = scheda?.fascia === 1 ? 18 : scheda?.fascia === 2 ? 9 : scheda?.fascia === 0 && scheda ? -40 : 0;
  const bonusScarsita = clamp(12 - alternativeRimaste * 2, -6, 12);
  const malusRischio = (scheda?.rischioInfortunio ?? 0) * -8 + (scheda?.infortunato ? -22 : 0);

  /**
   * Titolarità. È il dato che spiega meglio di ogni altro perché un giocatore
   * renda: uno bravo che gioca venti partite vale meno di uno normale che ne
   * gioca trentotto, e all'asta si pagano soprattutto le presenze.
   * Resta una previsione di agosto: pesa, ma non quanto un dato osservato.
   */
  const bonusTitolarita =
    scheda?.titolarita === "titolare"
      ? 10
      : scheda?.titolarita === "ballottaggio"
      ? 2
      : scheda?.titolarita === "fuori"
      ? -10
      : 0;
  const bonusResa = bonusRendimento(rendimento);

  /**
   * Modificatore di difesa.
   *
   * Si calcola sulla media dei voti di portiere e tre migliori difensori, non
   * sulla fantamedia: un difensore che segna poco ma prende 6,5 ogni domenica
   * vale più di uno che alterna 7,5 e 5. E poiché il modificatore premia il
   * reparto schierato al completo, i difensori della stessa squadra valgono
   * di più fra loro: giocano la stessa partita, quindi o hanno il voto tutti
   * o non ce l'ha nessuno, e non ti ritrovi con la difesa spaiata.
   */
  let bonusDifesa = 0;
  let notaDifesa: string | undefined;
  const macroSuo = MACRO_RUOLO[ruoliGiocatore(g, config.sistema)[0]] ?? "C";
  if (config.modificatoreDifesa && (macroSuo === "D" || macroSuo === "P")) {
    const pezzi: string[] = [];

    if (rendimento && !rendimento.stimato && rendimento.presenze >= 10) {
      const mv =
        rendimento.stagioni.reduce((a, st) => a + st.mediaVoto * st.presenze, 0) /
        Math.max(1, rendimento.stagioni.reduce((a, st) => a + st.presenze, 0));
      const daVoto = clamp((mv - 6) * 14, -8, 10);
      bonusDifesa += daVoto;
      if (Math.abs(daVoto) >= 1)
        pezzi.push(`media voto ${mv.toFixed(2)} (${daVoto > 0 ? "+" : ""}${daVoto.toFixed(0)})`);
    }

    const compagni = io.acquisti.filter(
      (a) =>
        a.giocatore.squadra === g.squadra &&
        ["D", "P"].includes(MACRO_RUOLO[ruoliGiocatore(a.giocatore, config.sistema)[0]] ?? "")
    ).length;
    if (compagni > 0) {
      const daBlocco = Math.min(compagni * 3, 7);
      bonusDifesa += daBlocco;
      pezzi.push(
        `${compagni} in rosa dalla stessa squadra (${g.squadra}), giocano insieme (+${daBlocco})`
      );
    }

    if (pezzi.length) notaDifesa = `Modificatore difesa: ${pezzi.join(" · ")}.`;
  }
  // Il primo rigorista vale davvero; il secondo entra solo se il primo esce,
  // quindi il bonus si assottiglia in fretta scendendo nella gerarchia.
  const bonusRigori = scheda?.rigorista
    ? 9
    : scheda?.ordineRigori === 2
    ? 3
    : 0;
  const bonusRuolo = bonusRigori + (scheda?.piazzati ? 4 : 0);
  /**
   * L'indice non è una somma tagliata a 100: tagliare significa che sopra una
   * certa soglia tutti i giocatori sembrano uguali, e le differenze spariscono
   * proprio in cima, dove stanno le decisioni che contano. I contributi si
   * sommano e poi la somma viene compressa dolcemente: chi ha molto a favore
   * resta distinguibile da chi ha moltissimo.
   */
  const somma =
    rapporto * 30 +
    bonusFascia +
    bonusScarsita +
    malusRischio +
    bonusRuolo +
    bonusResa +
    bonusDifesa +
    bonusTitolarita;
  const indice = Math.round(100 / (1 + Math.exp(-somma / 26)));

  return {
    prezzoBase: base,
    prezzoLive: live,
    maxAssoluto,
    maxConsigliato,
    riserva,
    previsioneMercato,
    minacce,
    alternativeRimaste,
    segnale,
    motivo,
    indice,
    alternative,
    rendimento,
    resaPerCredito: resaPerCredito(rendimento, Math.max(1, live)),
    notaDifesa,
  };
}

/**
 * Riserva = quanto ti costerà, ai prezzi di adesso, completare tutte le altre
 * caselle prendendo la fetta di mercato che ti spetta. Non è il minimo teorico
 * (28 caselle da 1 credito): quello ti direbbe che puoi spendere 470 su un solo
 * giocatore, il che è vero e inutile. È la cifra sotto cui non puoi scendere
 * senza rinunciare al livello che ti sei dato.
 */
function calcolaRiserva(
  stato: StatoMercato,
  config: ConfigLega,
  io: StatoSquadra,
  slotEscluso: string
): number {
  const squadre = config.partecipanti.length;
  let riserva = 0;
  for (const casella of Object.keys(config.slot)) {
    const n = io.slotResidui[casella] ?? 0;
    if (n === 0) continue;

    const prezzi = (stato.poolPerRuolo[casella] ?? [])
      .map((g) => stato.prezzoLive(g))
      .sort((a, b) => b - a);

    let fette = fetteGiuste(prezzi, n, squadre);
    // La casella che stai riempiendo adesso è il tuo colpo migliore in quel
    // gruppo: si toglie la fetta più cara, non la più economica. Togliere
    // quella sbagliata è ciò che schiacciava il tetto a poche unità.
    if (casella === slotEscluso) fette = fette.slice(1);

    riserva += fette.reduce((a, b) => a + b, 0);
  }
  // non può mai superare quello che hai: altrimenti il tetto va sotto zero
  return Math.min(Math.round(riserva), Math.max(0, io.residuo - 1));
}

// ---------------------------------------------------------------------------
// Piano budget: quanto dovresti ancora spendere per reparto
// ---------------------------------------------------------------------------

export interface RigaPiano {
  ruolo: string;
  slotTotali: number;
  slotPresi: number;
  slotResidui: number;
  previsto: number;
  speso: number;
  residuoPiano: number;
  costoAtteso: number;
  scarto: number;
}

export function pianoResiduo(
  stato: StatoMercato,
  config: ConfigLega
): RigaPiano[] {
  const io = stato.io;
  const squadre = config.partecipanti.length;

  return Object.keys(config.slot).map((casella) => {
    const previsto = Math.round((config.pianoBudget[casella] ?? 0) / 100 * config.budget);
    const speso = io.acquisti
      .filter((a) => a.slotRuolo === casella)
      .reduce((s, a) => s + a.prezzo, 0);
    const slotPresi = io.slotUsati[casella] ?? 0;
    const slotResidui = io.slotResidui[casella] ?? 0;

    const prezzi = (stato.poolPerRuolo[casella] ?? [])
      .map((g) => stato.prezzoLive(g))
      .sort((a, b) => b - a);
    const costoAtteso = costoFettaGiusta(prezzi, slotResidui, squadre);

    return {
      ruolo: casella,
      slotTotali: config.slot[casella],
      slotPresi,
      slotResidui,
      previsto,
      speso,
      residuoPiano: previsto - speso,
      costoAtteso: Math.round(costoAtteso),
      scarto: Math.round(previsto - speso - costoAtteso),
    };
  });
}

/**
 * Quando la rosa non ha reparti (28 caselle libere), nessun vincolo ti impedisce
 * di comprare 20 attaccanti e ritrovarti senza difesa schierabile. Questo conta
 * cosa hai davvero in rosa per macro-reparto, come promemoria.
 */
export function composizioneRosa(
  stato: StatoMercato,
  config: ConfigLega
): { macro: string; giocatori: number; spesa: number }[] {
  const conteggio: Record<string, { giocatori: number; spesa: number }> = {
    P: { giocatori: 0, spesa: 0 },
    D: { giocatori: 0, spesa: 0 },
    C: { giocatori: 0, spesa: 0 },
    A: { giocatori: 0, spesa: 0 },
  };
  for (const a of stato.io.acquisti) {
    const ruoli = ruoliGiocatore(a.giocatore, config.sistema);
    const macro = MACRO_RUOLO[ruoli[0]] ?? "C";
    conteggio[macro].giocatori++;
    conteggio[macro].spesa += a.prezzo;
  }
  return Object.entries(conteggio).map(([macro, v]) => ({ macro, ...v }));
}

// ---------------------------------------------------------------------------
// Ricerca
// ---------------------------------------------------------------------------

const normalizza = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function cerca(
  giocatori: Giocatore[],
  q: string,
  sistema: ConfigLega["sistema"],
  limite = 12
): Giocatore[] {
  const n = normalizza(q);
  if (!n) return [];
  const scored = giocatori
    .map((g) => {
      const nome = normalizza(g.nome);
      const squadra = normalizza(g.squadra);
      let punti = -1;
      if (nome.startsWith(n)) punti = 100;
      else if (nome.includes(` ${n}`)) punti = 80;
      else if (nome.includes(n)) punti = 60;
      else if (squadra.startsWith(n)) punti = 30;
      return { g, punti: punti + quotazione(g, sistema) / 100 };
    })
    .filter((x) => x.punti > 0)
    .sort((a, b) => b.punti - a.punti)
    .slice(0, limite);
  return scored.map((x) => x.g);
}

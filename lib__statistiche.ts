/**
 * Il rendimento storico: quello che il motore dei prezzi da solo non sa.
 *
 * Fino a qui FantaPilot conosceva quanto un giocatore COSTA, non quanto RENDE.
 * Sono due cose diverse, e la distanza tra le due è esattamente dove si vincono
 * le aste: il giocatore giusto non è il più caro né il più economico, è quello
 * che rende più di quanto il mercato gli chieda.
 */

/**
 * Numeri grezzi di una stagione fuori dalla Serie A.
 *
 * Restano dati informativi e basta: NON entrano nel motore e non producono
 * nessuna fantamedia. La fantamedia non esiste fuori dal fantacalcio italiano,
 * e ricostruirla dai gol applicando coefficienti darebbe un numero che sembra
 * una misura senza esserlo — il tipo di dato peggiore, perché invita a fidarsi.
 * Qui si mostrano presenze, gol e assist come li si leggerebbe su un sito di
 * statistiche, e il giudizio resta a chi guarda.
 */
export interface StatEstera {
  stagione: string;
  campionato: string;
  presenze: number;
  gol: number;
  assist: number;
  ammonizioni: number;
  espulsioni: number;
  golSubiti: number;
  cleanSheet: number;
}

export interface StatStagione {
  /** Etichetta leggibile, es. "2025/26". */
  stagione: string;
  /** Ruolo in quella stagione: P, D, C, A. Serve per il confronto giusto. */
  ruolo: string;
  /**
   * Fantamedia mediana del suo ruolo in quella stagione, calcolata dal file.
   *
   * È il pezzo che rende sensato il confronto. I portieri stanno intorno a
   * 5,05 perché i gol subiti pesano come malus, gli attaccanti a 6,50. Con un
   * pareggio fisso a 6 ogni portiere risulterebbe in perdita e nessuno
   * verrebbe mai consigliato, mentre un attaccante mediocre sembrerebbe un
   * affare. Ognuno va confrontato con i suoi pari.
   */
  baseline: number;
  /** Partite con voto: la misura vera della titolarità. */
  presenze: number;
  /** Media voto, senza bonus. */
  mediaVoto: number;
  /** Fantamedia: media voto più bonus e malus. È il numero che conta. */
  fantamedia: number;
  gol: number;
  assist: number;
  ammonizioni: number;
  espulsioni: number;
  /** Solo portieri. */
  golSubiti: number;
  rigoriParati: number;
}

export interface Rendimento {
  /** Stagioni disponibili, dalla più recente. */
  stagioni: StatStagione[];
  /** Fantamedia ponderata: le stagioni recenti pesano di più. */
  fantamedia: number;
  presenze: number;
  /**
   * Punti sopra il pareggio, in una stagione.
   * Un giocatore che gioca 30 partite a 6.5 di fantamedia produce
   * (6.5 − 6) × 30 = 15 punti in più di uno qualsiasi da 6 fisso.
   * È la quantità che conta davvero: unisce quanto rende e quanto gioca.
   */
  resa: number;
  /** Quota di partite giocate sulle 38: la continuità. */
  affidabilita: number;
  /** Scarto medio dalla fantamedia dei suoi pari ruolo. */
  scartoDaiPari: number;
  /** true se il campione è troppo piccolo per fidarsi. */
  pocoCampione: boolean;
  /**
   * true quando il rendimento non è osservato ma dedotto dalla quotazione.
   * È il caso di chi in Serie A non ha mai giocato.
   */
  stimato: boolean;
}

/** Le stagioni recenti contano di più, ma le vecchie non si buttano. */
const PESO = [1, 0.6, 0.35, 0.2];

export function calcolaRendimento(stagioni: StatStagione[]): Rendimento | null {
  const valide = stagioni.filter((s) => s.presenze > 0);
  if (!valide.length) return null;

  let pesoTot = 0;
  let fmPesata = 0;
  let presPesate = 0;
  let resaPesata = 0;

  valide.forEach((s, i) => {
    const peso = PESO[Math.min(i, PESO.length - 1)];
    pesoTot += peso;
    fmPesata += s.fantamedia * peso;
    presPesate += s.presenze * peso;
    // il pareggio è la media del suo ruolo, non un 6 uguale per tutti
    const pari = s.baseline || 6;
    resaPesata += (s.fantamedia - pari) * s.presenze * peso;
  });

  const presenze = presPesate / pesoTot;
  const scartoDaiPari =
    valide.reduce((acc, s, i) => {
      const peso = PESO[Math.min(i, PESO.length - 1)];
      return acc + (s.fantamedia - (s.baseline || 6)) * peso;
    }, 0) / pesoTot;

  return {
    stagioni: valide,
    fantamedia: fmPesata / pesoTot,
    presenze,
    scartoDaiPari,
    stimato: false,
    resa: resaPesata / pesoTot,
    affidabilita: Math.min(1, presenze / 38),
    // sotto le dieci presenze la fantamedia è rumore: due partite fortunate
    // bastano a farla sembrare da campione
    pocoCampione: presenze < 10,
  };
}

/** Quanti punti sopra il pareggio ti dà per ogni credito speso. */
export function resaPerCredito(r: Rendimento | null, prezzo: number): number | null {
  if (!r || prezzo <= 0) return null;
  return r.resa / prezzo;
}

/**
 * Contributo all'indice di convenienza, tra −12 e +18.
 *
 * I limiti sono stretti di proposito: il rendimento passato è un indizio, non
 * una promessa. Un cambio di squadra, di allenatore o di ruolo lo azzera, e
 * un motore che ci puntasse tutto sbaglierebbe con sicurezza.
 */
export function bonusRendimento(r: Rendimento | null): number {
  if (!r) return 0;
  const daResa = Math.max(-12, Math.min(18, r.resa / 2.2));
  // il campione ridotto vale poco; una stima dalla quotazione vale ancora meno,
  // perché non è un'osservazione ma un'inferenza dal prezzo
  const sconto = r.stimato ? 0.35 : r.pocoCampione ? 0.4 : 1;
  return Math.round(daResa * sconto);
}

/**
 * Il rendimento atteso di chi in Serie A non ha mai giocato.
 *
 * Un attaccante appena arrivato dalla Premier non ha storico, ma non per
 * questo vale zero: metterlo in fondo agli elenchi accanto ai comprimari
 * sarebbe più sbagliato che non dire nulla. La quotazione del listone contiene
 * già il giudizio della redazione su di lui, quindi si guarda cosa hanno reso
 * i giocatori del suo ruolo che quest'anno costano quanto lui, e si prende la
 * mediana. Resta un'inferenza dal prezzo, e viene marcata come tale: nell'indice
 * pesa un terzo di un dato osservato, e in interfaccia porta la dicitura "stima".
 */
export function stimaDaQuotazione(
  quotazione: number,
  macroRuolo: string,
  noti: { quotazione: number; macroRuolo: string; resa: number }[]
): Rendimento | null {
  if (quotazione <= 0 || noti.length === 0) return null;

  const stessoRuolo = noti.filter((n) => n.macroRuolo === macroRuolo);
  if (stessoRuolo.length < 5) return null;

  // fascia di prezzo attorno a lui, allargata finché non ci sono abbastanza pari
  let simili: typeof stessoRuolo = [];
  for (const tolleranza of [0.2, 0.35, 0.55, 1]) {
    simili = stessoRuolo.filter(
      (n) =>
        n.quotazione >= quotazione * (1 - tolleranza) &&
        n.quotazione <= quotazione * (1 + tolleranza)
    );
    if (simili.length >= 8) break;
  }
  if (simili.length < 5) return null;

  const rese = simili.map((n) => n.resa).sort((a, b) => a - b);
  const mediana = rese[Math.floor(rese.length / 2)];

  return {
    stagioni: [],
    fantamedia: 0,
    presenze: 0,
    scartoDaiPari: 0,
    resa: mediana,
    affidabilita: 0,
    pocoCampione: false,
    stimato: true,
  };
}

export type ArchivioStat = Record<number, StatStagione[]>;

/** Unisce le statistiche di un giocatore, evitando di caricare due volte la stessa stagione. */
export function uniscoStagioni(
  esistenti: StatStagione[] | undefined,
  nuove: StatStagione[]
): StatStagione[] {
  const per: Record<string, StatStagione> = {};
  for (const s of esistenti ?? []) per[s.stagione] = s;
  for (const s of nuove) per[s.stagione] = s;
  return Object.values(per).sort((a, b) => b.stagione.localeCompare(a.stagione));
}

export function etichettaRendimento(r: Rendimento | null): string {
  if (!r) return "senza storico";
  const parti = [
    `${r.fantamedia.toFixed(2)} di fantamedia`,
    `${Math.round(r.presenze)} presenze`,
  ];
  if (r.pocoCampione) parti.push("campione ridotto");
  return parti.join(" · ");
}

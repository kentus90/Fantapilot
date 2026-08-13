import { Aggiudicazione, ConfigLega, Giocatore } from "./types";
import { derivaStato } from "./engine";

/**
 * Genera chiamate plausibili degli avversari, per provare FantaPilot come sarà
 * a metà asta senza dover battere duecento aggiudicazioni a mano.
 *
 * Non è un giocattolo: usa lo stesso motore dei prezzi che gira dal vivo, e
 * ogni squadra compra con un'inclinazione propria — c'è chi strapaga i big e
 * chi tiene i crediti. Serve a farti vedere come cambiano i tuoi tetti quando
 * la cassa degli altri si svuota in modo diverso.
 *
 * La tua squadra non compra mai: quelle decisioni restano tue.
 */

/** Numeri pseudo-casuali riproducibili: stesso seme, stessa asta. */
function generatore(seme: number) {
  let stato = seme >>> 0;
  return () => {
    stato = (stato * 1664525 + 1013904223) >>> 0;
    return stato / 4294967296;
  };
}

export function simulaChiamate(
  config: ConfigLega,
  giocatori: Giocatore[],
  eventiCorrenti: Aggiudicazione[],
  quante: number,
  seme = Date.now()
): Aggiudicazione[] {
  const caso = generatore(seme);
  const eventi = [...eventiCorrenti];
  const nuovi: Aggiudicazione[] = [];

  // inclinazione stabile per squadra: chi strapaga continua a strapagare
  const inclinazione = new Map<string, number>();
  config.partecipanti.forEach((p, i) => {
    inclinazione.set(p.id, 0.75 + ((i * 37) % 100) / 100);
  });

  for (let giro = 0; giro < quante; giro++) {
    const stato = derivaStato(config, giocatori, eventi);

    const compratori = stato.squadre.filter((s) => !s.io && s.slotResiduiTot > 0);
    if (compratori.length === 0) break;

    const squadra = compratori[Math.floor(caso() * compratori.length)];
    const caselle = Object.keys(config.slot).filter(
      (c) => (squadra.slotResidui[c] ?? 0) > 0
    );
    if (!caselle.length) continue;

    // i portieri si comprano quando restano pochi slot di movimento, come dal vivo
    const casella =
      caselle.length > 1 && caso() < 0.85
        ? caselle.find((c) => (squadra.slotResidui[c] ?? 0) > 3) ?? caselle[0]
        : caselle[Math.floor(caso() * caselle.length)];

    const pool = stato.poolPerRuolo[casella] ?? [];
    if (!pool.length) continue;

    // si pesca tra i primi, con una coda che scende: i big escono presto
    const indice = Math.min(
      pool.length - 1,
      Math.floor(Math.pow(caso(), 2.2) * Math.min(pool.length, 40))
    );
    const g = pool[indice];
    if (!g) continue;

    const base = stato.prezzoLive(g);
    const rumore = 0.8 + caso() * 0.5;
    const voluto = Math.round(base * (inclinazione.get(squadra.id) ?? 1) * rumore);
    const prezzo = Math.max(1, Math.min(voluto, squadra.maxOfferta));

    const evento: Aggiudicazione = {
      giocatoreId: g.id,
      partecipanteId: squadra.id,
      prezzo,
      slotRuolo: casella,
      ts: Date.now() + giro,
    };
    eventi.push(evento);
    nuovi.push(evento);
  }

  return nuovi;
}

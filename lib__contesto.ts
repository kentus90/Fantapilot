import { ConfigLega, Giocatore, SchedaPersonale } from "./types";
import { StatoMercato, consiglia, pianoResiduo } from "./engine";
import { ETICHETTA_RUOLO, quotazione, ruoliGiocatore, slotPossibili } from "./roles";
import { ArchivioStat, calcolaRendimento, StatEstera } from "./statistiche";

/**
 * L'assistente non calcola niente per conto suo.
 *
 * È una scelta, non un limite: un modello linguistico che fa aritmetica su
 * trenta budget mentre tu hai quindici secondi per decidere è un modo elegante
 * di sbagliare. Tutti i numeri arrivano dal motore, già calcolati; il modello
 * li legge, li mette in relazione e te li spiega. Se il numero non è qui
 * dentro, l'assistente deve dire che non lo sa.
 */
export function costruisciContesto(
  stato: StatoMercato,
  config: ConfigLega,
  schede: Record<number, SchedaPersonale>,
  selezionato?: { giocatore: Giocatore; casella: string } | null,
  statistiche: ArchivioStat = {},
  statEstere: Record<number, StatEstera[]> = {}
): string {
  const righe: string[] = [];
  const sistema = config.sistema;

  righe.push(`## Lega`);
  righe.push(
    `${config.partecipanti.length} partecipanti, ${config.budget} crediti a testa, sistema ${sistema}.`
  );
  righe.push(
    `Caselle di rosa: ${Object.entries(config.slot)
      .map(([c, n]) => `${n} ${ETICHETTA_RUOLO[c] ?? c}`)
      .join(", ")}.`
  );

  const io = stato.io;
  righe.push(`\n## La mia squadra (${io.nome})`);
  righe.push(
    `Crediti residui ${io.residuo}. Caselle ancora da riempire ${io.slotResiduiTot}. Offerta massima teorica ${io.maxOfferta}.`
  );
  righe.push(
    io.acquisti.length
      ? `Rosa: ${io.acquisti
          .map(
            (a) =>
              `${a.giocatore.nome} (${ruoliGiocatore(a.giocatore, sistema).join("/")}, ${a.prezzo})`
          )
          .join("; ")}.`
      : `Rosa ancora vuota.`
  );

  righe.push(`\n## Piano per casella`);
  for (const r of pianoResiduo(stato, config)) {
    righe.push(
      `${ETICHETTA_RUOLO[r.ruolo] ?? r.ruolo}: presi ${r.slotPresi}/${r.slotTotali}, spesi ${r.speso} su ${r.previsto} previsti, mancano ${r.slotResidui} caselle il cui costo atteso è ${r.costoAtteso}, scarto ${r.scarto}.`
    );
  }

  righe.push(`\n## Avversari`);
  for (const s of stato.squadre.filter((x) => !x.io)) {
    righe.push(
      `${s.nome}: ${s.residuo} crediti, ${s.slotResiduiTot} caselle libere, offerta massima ${s.maxOfferta}, ha pagato in media ${s.aggressivita.toFixed(2)}× il valore di listino.`
    );
  }

  righe.push(`\n## Mercato`);
  righe.push(
    `Crediti ancora in circolazione ${stato.creditiResidui} su ${stato.creditiTotali}. Caselle aperte nel mercato ${stato.slotResiduiMercato}, media ${stato.mediaPerSlotResiduo.toFixed(1)} crediti per casella.`
  );

  righe.push(`\n## Migliori disponibili (prezzo live calcolato dal motore)`);
  for (const casella of Object.keys(config.slot)) {
    const top = (stato.poolPerRuolo[casella] ?? []).slice(0, 12);
    if (!top.length) continue;
    righe.push(
      `${ETICHETTA_RUOLO[casella] ?? casella}: ` +
        top
          .map((g) => {
            const s = schede[g.id];
            const marchio = s?.fascia === 1 ? "★" : s?.fascia === 0 && s ? "✗" : "";
            return `${g.nome}${marchio} ${stato.prezzoLive(g)}`;
          })
          .join(", ")
    );
  }

  if (selezionato) {
    const { giocatore: g, casella } = selezionato;
    const c = consiglia(g, casella, stato, config, schede, 0, statistiche);
    const r = calcolaRendimento(statistiche[g.id] ?? []);
    if (r && !r.stimato) {
      righe.push(
        `Rendimento storico: fantamedia ${r.fantamedia.toFixed(2)} su ${Math.round(r.presenze)} presenze medie, ${r.resa.toFixed(0)} punti sopra la media del suo ruolo${r.pocoCampione ? " (campione ridotto, poco affidabile)" : ""}.`
      );
    } else if (r?.stimato) {
      righe.push(
        `Rendimento: mai giocato in Serie A. Stima dedotta dalla quotazione, ${r.resa.toFixed(0)} punti sopra i pari ruolo. Non è un dato osservato: trattala con cautela.`
      );
    } else {
      righe.push("Rendimento storico: non disponibile.");
    }

    const estere = statEstere[g.id];
    if (estere?.length) {
      righe.push(
        `Statistiche in altri campionati: ${estere
          .map(
            (e) =>
              `${e.stagione} ${e.campionato}, ${e.presenze} partite, ${e.gol} gol, ${e.assist} assist`
          )
          .join("; ")}. Sono numeri grezzi di un altro contesto: non sono convertiti in fantamedia e non entrano nei calcoli.`
      );
    }
    righe.push(`\n## Giocatore aperto adesso: ${g.nome} (${g.squadra})`);
    righe.push(
      `Ruoli ${ruoliGiocatore(g, sistema).join("/")}, quotazione ${quotazione(g, sistema)}, caselle possibili ${slotPossibili(g, config).join("/")}.`
    );
    const sc = schede[g.id];
    if (sc?.titolarita) {
      righe.push(
        sc.titolarita === "titolare"
          ? `Titolare nella probabile formazione${sc.modulo ? ` (${sc.modulo})` : ""}.`
          : sc.titolarita === "ballottaggio"
          ? `In ballottaggio${sc.contende ? ` con ${sc.contende}` : ""}: il posto non è ancora suo.`
          : "Fuori dalla probabile formazione."
      );
    }
    righe.push(
      `Prezzo live ${c.prezzoLive}. Il mio tetto ${c.maxConsigliato}. Massimo assoluto ${c.maxAssoluto}. Riserva protetta ${c.riserva}.`
    );
    righe.push(
      `Previsione: il rivale più motivato arriva verso ${c.previsioneMercato}. Alternative di pari livello rimaste ${c.alternativeRimaste}. Indice di convenienza ${c.indice}/100.`
    );
    if (c.minacce.length) {
      righe.push(
        `Contendenti: ${c.minacce
          .map((m) => `${m.nome} si ferma verso ${m.previsione}, può spingersi a ${m.maxOfferta}`)
          .join("; ")}.`
      );
    }
  }

  return righe.join("\n");
}

export const ISTRUZIONI = `Sei l'assistente di FantaPilot durante un'asta di fantacalcio dal vivo.

Regole non negoziabili:
- Usa SOLO i numeri presenti nel quadro della situazione qui sotto. Non calcolarne di nuovi, non stimare, non ricordare quotazioni da altre fonti.
- Se ti chiedono qualcosa che il quadro non contiene, dillo in una riga e basta. Non inventare.
- Il tuo interlocutore sta partecipando a un'asta e ha pochi secondi. Rispondi in due o tre frasi, mai elenchi puntati se non te li chiede.
- Dai una risposta netta. "Dipende" non serve a chi deve alzare la mano adesso.
- Quando consigli un limite, cita il numero del motore e di' cosa costa superarlo (quali caselle resterebbero scoperte).
- Non ripetere i numeri che ha già davanti sullo schermo se non aggiungono qualcosa: spiega piuttosto la relazione tra loro.
- Italiano, tono asciutto, niente entusiasmi.

Quadro della situazione:
`;

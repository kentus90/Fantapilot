import * as XLSX from "xlsx";
import { ConfigLega, StatoSalvato } from "./types";
import { StatoMercato } from "./engine";
import { ETICHETTA_RUOLO, quotazione, ruoliGiocatore } from "./roles";
import { calcolaRendimento } from "./statistiche";

/**
 * Esporta le rose in Excel invece che in CSV.
 *
 * Il CSV sembra più semplice ma su un file italiano non lo è: il separatore
 * cambia a seconda delle impostazioni del computer, gli accenti si rompono se
 * l'apertura non indovina la codifica, e i numeri decimali vengono letti come
 * testo. L'Excel non ha nessuno di questi problemi e consente più fogli, che
 * qui servono: uno per guardare, uno per rielaborare.
 */
export function esportaRose(
  salvato: StatoSalvato,
  stato: StatoMercato,
  config: ConfigLega
): void {
  const wb = XLSX.utils.book_new();

  // --- foglio 1: le rose affiancate, come si leggono a colpo d'occhio ---
  const colonne: string[][] = [];
  for (const sq of stato.squadre) {
    const col: string[] = [
      sq.nome,
      `${sq.speso} spesi · ${sq.residuo} residui`,
      "",
    ];
    for (const a of sq.acquisti) {
      col.push(
        `${a.giocatore.nome} (${a.giocatore.squadra}) — ${a.prezzo}`
      );
    }
    colonne.push(col);
  }
  const altezza = Math.max(...colonne.map((c) => c.length));
  const righe: string[][] = [];
  for (let r = 0; r < altezza; r++) {
    righe.push(colonne.map((c) => c[r] ?? ""));
  }
  const foglioRose = XLSX.utils.aoa_to_sheet(righe);
  foglioRose["!cols"] = colonne.map(() => ({ wch: 34 }));
  XLSX.utils.book_append_sheet(wb, foglioRose, "Rose");

  // --- foglio 2: una riga per aggiudicazione, per rielaborare i dati ---
  const dettaglio = salvato.eventi.map((e) => {
    const g = stato.squadre
      .flatMap((s) => s.acquisti)
      .find((a) => a.giocatore.id === e.giocatoreId)?.giocatore;
    const squadra = config.partecipanti.find((p) => p.id === e.partecipanteId);
    const r = calcolaRendimento(salvato.statistiche?.[e.giocatoreId] ?? []);
    const scheda = salvato.schede[e.giocatoreId];
    return {
      Acquirente: squadra?.nome ?? e.partecipanteId,
      Giocatore: g?.nome ?? String(e.giocatoreId),
      Squadra: g?.squadra ?? "",
      Ruoli: g ? ruoliGiocatore(g, config.sistema).join("/") : "",
      Casella: ETICHETTA_RUOLO[e.slotRuolo] ?? e.slotRuolo,
      Prezzo: e.prezzo,
      Quotazione: g ? quotazione(g, config.sistema) : "",
      Fantamedia: r && !r.stimato ? Number(r.fantamedia.toFixed(2)) : "",
      Presenze: r && !r.stimato ? Math.round(r.presenze) : "",
      Rigorista: scheda?.rigorista ? "sì" : "",
      Infortunato: scheda?.infortunato ? scheda.rientro || "sì" : "",
    };
  });
  const foglioDettaglio = XLSX.utils.json_to_sheet(dettaglio);
  foglioDettaglio["!cols"] = [
    { wch: 18 }, { wch: 20 }, { wch: 14 }, { wch: 10 }, { wch: 14 },
    { wch: 8 }, { wch: 11 }, { wch: 11 }, { wch: 10 }, { wch: 10 }, { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, foglioDettaglio, "Aggiudicazioni");

  // --- foglio 3: il conto della serata ---
  const riepilogo = stato.squadre.map((sq) => {
    const perCasella: Record<string, number> = {};
    for (const casella of Object.keys(config.slot)) {
      perCasella[`Spesa ${ETICHETTA_RUOLO[casella] ?? casella}`] = sq.acquisti
        .filter((a) => a.slotRuolo === casella)
        .reduce((t, a) => t + a.prezzo, 0);
    }
    return {
      Squadra: sq.nome,
      Giocatori: sq.acquisti.length,
      Spesi: sq.speso,
      Residui: sq.residuo,
      "Prezzo medio": sq.acquisti.length
        ? Number((sq.speso / sq.acquisti.length).toFixed(1))
        : 0,
      "Quanto ha pagato sopra il listino": Number(sq.aggressivita.toFixed(2)),
      ...perCasella,
    };
  });
  const foglioRiepilogo = XLSX.utils.json_to_sheet(riepilogo);
  foglioRiepilogo["!cols"] = [{ wch: 20 }, ...Array(9).fill({ wch: 14 })];
  XLSX.utils.book_append_sheet(wb, foglioRiepilogo, "Riepilogo");

  const oggi = new Date().toISOString().slice(0, 10);
  const nome = `${config.nome || "FantaPilot"}-rose-${oggi}.xlsx`.replace(/\s+/g, "-");
  XLSX.writeFile(wb, nome);
}

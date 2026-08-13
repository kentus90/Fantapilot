"use client";

import { useFanta } from "@/lib/store";
import { composizioneRosa, pianoResiduo } from "@/lib/engine";
import { ETICHETTA_MACRO, ETICHETTA_RUOLO } from "@/lib/roles";

export default function PlanPanel() {
  const { stato, salvato } = useFanta();
  const righe = pianoResiduo(stato, salvato.config);
  // se una casella accetta più di un reparto, i vincoli non ti proteggono più
  const rosaLibera = Object.values(salvato.config.slotEligibilita ?? {}).some(
    (r) => r.length > 2
  );
  const composizione = composizioneRosa(stato, salvato.config);

  return (
    <div className="scheda" style={{ marginTop: 16 }}>
      <div className="scheda-testa">
        <span className="occhiello">Il tuo piano, aggiornato al mercato</span>
      </div>
      <div className="scheda-corpo">
        <table className="piano">
          <thead>
            <tr>
              <th>Reparto</th>
              <th>Slot</th>
              <th>Previsto</th>
              <th>Speso</th>
              <th>Resta</th>
              <th>Costo atteso</th>
              <th>Scarto</th>
            </tr>
          </thead>
          <tbody>
            {righe.map((r) => (
              <tr key={r.ruolo}>
                <td>{ETICHETTA_RUOLO[r.ruolo] ?? r.ruolo}</td>
                <td className="num">
                  {r.slotPresi}/{r.slotTotali}
                </td>
                <td className="num">{r.previsto}</td>
                <td className="num">{r.speso}</td>
                <td className="num">{r.residuoPiano}</td>
                <td className="num">{r.costoAtteso}</td>
                <td className={`num ${r.scarto >= 0 ? "pos" : "neg"}`}>
                  {r.scarto > 0 ? "+" : ""}
                  {r.scarto}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rosaLibera && (
          <div style={{ marginTop: 16 }}>
            <div className="occhiello" style={{ marginBottom: 6 }}>
              Composizione della tua rosa
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {composizione.map((r) => (
                <span key={r.macro} className="pastiglia">
                  {ETICHETTA_MACRO[r.macro]}:{" "}
                  <strong className="num">{r.giocatori}</strong> · {r.spesa} cr
                </span>
              ))}
            </div>
            <p className="nota" style={{ marginTop: 8, marginBottom: 0 }}>
              Le caselle sono libere, quindi nessun vincolo ti ferma se compri
              troppi giocatori dello stesso reparto. Questi numeri servono solo a
              ricordarti che la formazione poi devi schierarla.
            </p>
          </div>
        )}

        <p className="nota" style={{ marginTop: 10, marginBottom: 0 }}>
          <strong>Costo atteso</strong> è quanto costerebbero adesso i giocatori
          che ti servono per chiudere quel reparto. <strong>Scarto</strong>{" "}
          negativo significa che il piano non regge più: o alzi il budget di quel
          reparto togliendolo altrove, o abbassi il livello degli obiettivi.
        </p>
      </div>
    </div>
  );
}

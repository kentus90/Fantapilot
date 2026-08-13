"use client";

import { useFanta } from "@/lib/store";

export default function MarketBar({
  scheda,
  onScheda,
}: {
  scheda: string;
  onScheda: (s: string) => void;
}) {
  const { stato, salvato, dispatch } = useFanta();
  const io = stato.io;

  return (
    <header className="barra">
      <div className="barra-in">
        <div className="barra-marchio">FANTAPILOT</div>

        <div className="barra-cella">
          <div className="occhiello">I miei crediti</div>
          <div className="num valore">{io.residuo}</div>
          <div className="sotto">{io.slotResiduiTot} slot da riempire</div>
        </div>

        <div className="barra-cella">
          <div className="occhiello">Offerta max</div>
          <div className="num valore">{io.maxOfferta}</div>
          <div className="sotto">tenendo 1 per slot</div>
        </div>

        <div className="barra-spinta">
          {(["Asta", "Liberi", "Rose", "Lega", "Dati"] as const).map((s) => (
            <button
              key={s}
              onClick={() => onScheda(s)}
              className="minore"
              style={
                scheda === s
                  ? { background: "#fff", color: "#0f141a", borderColor: "#fff" }
                  : { color: "rgba(255,255,255,.75)", borderColor: "rgba(255,255,255,.25)" }
              }
            >
              {s}
            </button>
          ))}
          <button
            className="minore"
            style={{ color: "rgba(255,255,255,.75)", borderColor: "rgba(255,255,255,.25)" }}
            onClick={() => dispatch({ tipo: "annulla" })}
            disabled={salvato.eventi.length === 0}
            title="Annulla l'ultima aggiudicazione (Ctrl+Z)"
          >
            Annulla
          </button>
        </div>
      </div>
    </header>
  );
}

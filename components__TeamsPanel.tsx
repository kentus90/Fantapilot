"use client";

import { useFanta } from "@/lib/store";

export default function TeamsPanel() {
  const { stato, salvato } = useFanta();
  const budget = salvato.config.budget;
  const ruoli = Object.keys(salvato.config.slot);

  const ordinate = [...stato.squadre].sort((a, b) =>
    a.io === b.io ? b.residuo - a.residuo : a.io ? -1 : 1
  );

  return (
    <div className="scheda">
      <div className="scheda-testa">
        <span className="occhiello">Avversari</span>
        <span className="occhiello">crediti · slot</span>
      </div>
      <div>
        {ordinate.map((s) => (
          <div className="squadra-riga" key={s.id} data-io={s.io}>
            <div className="squadra-capo">
              <span className="squadra-nome">
                {s.nome}
                {s.aggressivita > 1.2 && s.acquisti.length >= 3 && (
                  <span className="pastiglia" style={{ marginLeft: 6 }}>
                    strapaga {s.aggressivita.toFixed(2)}×
                  </span>
                )}
                {s.aggressivita < 0.85 && s.acquisti.length >= 3 && (
                  <span className="pastiglia" style={{ marginLeft: 6 }}>
                    compra basso {s.aggressivita.toFixed(2)}×
                  </span>
                )}
              </span>
              <span className="num squadra-crediti">{s.residuo}</span>
            </div>

            <div className="slotini">
              {ruoli.map((r) => {
                const usati = s.slotUsati[r] ?? 0;
                const tot = salvato.config.slot[r];
                return (
                  <span key={r} className="slotino" data-pieno={usati >= tot}>
                    {r} {usati}/{tot}
                  </span>
                );
              })}
              <span className="slotino">
                max {s.maxOfferta}
              </span>
            </div>

            <div className="barretta">
              <i style={{ width: `${(s.speso / budget) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

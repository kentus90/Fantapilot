"use client";

import { useFanta } from "@/lib/store";
import { ETICHETTA_RUOLO, STRUTTURE, strutturaPerId } from "@/lib/roles";
import { ConfigLega } from "@/lib/types";

export default function LeagueSetup() {
  const { salvato, dispatch } = useFanta();
  const c = salvato.config;

  const aggiorna = (patch: Partial<ConfigLega>) =>
    dispatch({ tipo: "config", config: { ...c, ...patch } });

  function cambiaStruttura(id: string) {
    const s = strutturaPerId(id);
    aggiorna({
      struttura: s.id,
      sistema: s.sistema,
      slot: { ...s.slot },
      slotEligibilita: { ...s.eligibilita },
      pianoBudget: { ...s.piano },
    });
  }

  function cambiaNumeroPartecipanti(n: number) {
    const attuali = c.partecipanti;
    const nuovi = Array.from({ length: n }, (_, i) =>
      attuali[i] ?? { id: `p${i + 1}-${Date.now()}`, nome: `Squadra ${i + 1}`, io: false }
    );
    if (!nuovi.some((p) => p.io)) nuovi[0].io = true;
    aggiorna({ partecipanti: nuovi });
  }

  const sommaPiano = Object.values(c.pianoBudget).reduce((a, b) => a + b, 0);
  const sommaSlot = Object.values(c.slot).reduce((a, b) => a + b, 0);
  const struttura = strutturaPerId(c.struttura);

  return (
    <div className="scheda">
      <div className="scheda-testa">
        <span className="occhiello">Configurazione lega</span>
        <span className="occhiello">
          {sommaSlot} giocatori a rosa · {c.budget * c.partecipanti.length} crediti in gioco
        </span>
      </div>
      <div className="scheda-corpo">
        <div className="setup-griglia">
          <label className="campo">
            <span className="occhiello">Nome lega</span>
            <input
              type="text"
              value={c.nome}
              placeholder="Es. Lega Parma 2026"
              onChange={(e) => aggiorna({ nome: e.target.value })}
            />
          </label>

          <label className="campo" style={{ gridColumn: "span 2" }}>
            <span className="occhiello">Struttura della rosa</span>
            <select value={c.struttura} onChange={(e) => cambiaStruttura(e.target.value)}>
              {STRUTTURE.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.etichetta}
                </option>
              ))}
            </select>
          </label>

          <label className="campo">
            <span className="occhiello">Partecipanti</span>
            <input
              type="number"
              min={4}
              max={20}
              value={c.partecipanti.length}
              onChange={(e) => cambiaNumeroPartecipanti(parseInt(e.target.value, 10) || 8)}
            />
          </label>

          <label className="campo">
            <span className="occhiello">Modificatore di difesa</span>
            <span
              className="interruttore"
              style={{ paddingTop: 8, alignItems: "flex-start" }}
            >
              <input
                type="checkbox"
                checked={!!c.modificatoreDifesa}
                onChange={(e) => aggiorna({ modificatoreDifesa: e.target.checked })}
              />
              attivo nella nostra lega
            </span>
          </label>

          <label className="campo">
            <span className="occhiello">Budget a testa</span>
            <input
              type="number"
              min={100}
              step={50}
              value={c.budget}
              onChange={(e) => aggiorna({ budget: parseInt(e.target.value, 10) || 500 })}
            />
          </label>
        </div>

        {c.modificatoreDifesa && (
          <p className="nota" style={{ marginTop: 10 }}>
            Con il modificatore attivo i difensori si valutano sulla media voto
            invece che sui bonus, e chi gioca la stessa partita dei tuoi vale di
            più: un reparto della stessa squadra prende il voto tutto insieme,
            quindi il modificatore si calcola quasi sempre.
          </p>
        )}

        <h3 style={{ margin: "22px 0 4px" }}>Caselle di rosa</h3>
        <p className="nota" style={{ marginTop: 0 }}>
          {c.struttura === "mantra-libero"
            ? "Una sola casella per tutti i giocatori di movimento: il motore non ragiona per reparti, calcola scarsità e prezzi su un mercato unico. Nessun vincolo ti obbliga a prendere difensori, quindi la composizione la controlli tu nella scheda Asta."
            : "Ogni casella accetta solo certi ruoli. Cambia i numeri se il vostro regolamento è diverso da quello standard."}
        </p>
        <div className="slot-griglia">
          {Object.keys(c.slot).map((casella) => (
            <label className="campo" key={casella}>
              <span className="occhiello">{ETICHETTA_RUOLO[casella] ?? casella}</span>
              <input
                type="number"
                min={0}
                max={40}
                value={c.slot[casella]}
                onChange={(e) =>
                  aggiorna({
                    slot: { ...c.slot, [casella]: parseInt(e.target.value, 10) || 0 },
                  })
                }
              />
              <span className="nota" style={{ fontSize: 11 }}>
                accetta {(struttura.eligibilita[casella] ?? [casella]).join(", ")}
                {struttura.ripiego?.[casella]?.length
                  ? ` (+ ${struttura.ripiego[casella].join(", ")} in eccedenza)`
                  : ""}
              </span>
            </label>
          ))}
        </div>

        <h3 style={{ margin: "22px 0 4px" }}>
          Ripartizione del budget{" "}
          <span
            className="num"
            style={{ color: sommaPiano === 100 ? "var(--campo)" : "var(--rosso)" }}
          >
            {sommaPiano}%
          </span>
        </h3>
        <p className="nota" style={{ marginTop: 0 }}>
          Il punto di partenza. Durante l&apos;asta il motore ti dice quando non
          regge più e dove spostare i crediti.
        </p>
        <div className="slot-griglia">
          {Object.keys(c.pianoBudget).map((casella) => (
            <label className="campo" key={casella}>
              <span className="occhiello">
                {ETICHETTA_RUOLO[casella] ?? casella} ·{" "}
                {Math.round((c.pianoBudget[casella] / 100) * c.budget)}
              </span>
              <input
                type="number"
                min={0}
                max={100}
                value={c.pianoBudget[casella]}
                onChange={(e) =>
                  aggiorna({
                    pianoBudget: {
                      ...c.pianoBudget,
                      [casella]: parseInt(e.target.value, 10) || 0,
                    },
                  })
                }
              />
            </label>
          ))}
        </div>

        <h3 style={{ margin: "22px 0 4px" }}>Partecipanti</h3>
        <p className="nota" style={{ marginTop: 0 }}>
          Scrivi i nomi veri: durante l&apos;asta li leggerai di fretta. Segna
          quale sei tu.
        </p>
        <div className="setup-griglia">
          {c.partecipanti.map((p, i) => (
            <label className="campo" key={p.id}>
              <span className="occhiello">
                <input
                  type="radio"
                  name="io"
                  checked={p.io}
                  onChange={() =>
                    aggiorna({
                      partecipanti: c.partecipanti.map((x, j) => ({ ...x, io: j === i })),
                    })
                  }
                  style={{ marginRight: 5 }}
                />
                sono io
              </span>
              <input
                type="text"
                value={p.nome}
                onChange={(e) =>
                  aggiorna({
                    partecipanti: c.partecipanti.map((x, j) =>
                      j === i ? { ...x, nome: e.target.value } : x
                    ),
                  })
                }
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}

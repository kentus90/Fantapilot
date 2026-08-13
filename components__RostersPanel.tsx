"use client";

import { useState } from "react";
import { useFanta } from "@/lib/store";
import { ETICHETTA_RUOLO, ruoliGiocatore } from "@/lib/roles";

/**
 * Le rose di tutti, una colonna per squadra.
 *
 * Serve a due cose che durante l'asta capitano davvero: rivedere cosa ha preso
 * chi, e correggere un errore di trenta chiamate fa. Il pulsante Annulla toglie
 * solo l'ultima aggiudicazione; qui puoi cambiare prezzo e acquirente di
 * qualsiasi riga, o cancellarla, e tutti i calcoli si riallineano da soli.
 */
export default function RostersPanel() {
  const { stato, salvato, dispatch } = useFanta();
  const [inModifica, setInModifica] = useState<number | null>(null);
  const [prezzo, setPrezzo] = useState("");
  const [acquirente, setAcquirente] = useState("");

  const config = salvato.config;

  function apriModifica(giocatoreId: number, prezzoAttuale: number, chi: string) {
    setInModifica(giocatoreId);
    setPrezzo(String(prezzoAttuale));
    setAcquirente(chi);
  }

  function salva(giocatoreId: number) {
    const p = parseInt(prezzo, 10);
    if (isNaN(p) || p < 1) return;
    dispatch({
      tipo: "correggiEvento",
      giocatoreId,
      patch: { prezzo: p, partecipanteId: acquirente },
    });
    setInModifica(null);
  }

  if (salvato.eventi.length === 0) {
    return (
      <div className="scheda">
        <div className="vuoto">
          Nessuna aggiudicazione registrata. Le rose compariranno qui man mano
          che l&apos;asta procede.
        </div>
      </div>
    );
  }

  return (
    <div className="scheda">
      <div className="scheda-testa">
        <span className="occhiello">Rose</span>
        <span className="occhiello">
          {salvato.eventi.length} aggiudicazioni · clicca una riga per correggerla
        </span>
      </div>

      <div className="rose-griglia">
        {stato.squadre.map((sq) => (
          <div key={sq.id} className="rosa-colonna" data-io={sq.io}>
            <div className="rosa-testa">
              <div className="squadra-nome">{sq.nome}</div>
              <div className="squadra-gioc">
                {sq.residuo} crediti · {sq.acquisti.length}/
                {Object.values(config.slot).reduce((a, b) => a + b, 0)}
              </div>
            </div>

            {sq.acquisti.length === 0 && (
              <div className="nota" style={{ padding: "10px 12px" }}>
                Nessun acquisto.
              </div>
            )}

            {sq.acquisti.map((a) => {
              const aperta = inModifica === a.giocatore.id;
              return (
                <div key={a.giocatore.id} className="rosa-riga">
                  {aperta ? (
                    <div className="rosa-modifica">
                      <div className="nome-gioc">{a.giocatore.nome}</div>
                      <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                        <input
                          type="number"
                          min={1}
                          value={prezzo}
                          onChange={(e) => setPrezzo(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && salva(a.giocatore.id)}
                          style={{ width: 68 }}
                          aria-label="Prezzo"
                          autoFocus
                        />
                        <select
                          value={acquirente}
                          onChange={(e) => setAcquirente(e.target.value)}
                          style={{ flex: 1, minWidth: 110 }}
                          aria-label="Aggiudicato a"
                        >
                          {config.partecipanti.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.nome}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
                        <button className="azione" onClick={() => salva(a.giocatore.id)}>
                          Salva
                        </button>
                        <button className="minore" onClick={() => setInModifica(null)}>
                          Annulla
                        </button>
                        <button
                          className="minore"
                          style={{ color: "var(--rosso)", borderColor: "#eab4ad" }}
                          onClick={() => {
                            if (
                              confirm(
                                `Elimino l'aggiudicazione di ${a.giocatore.nome}? Torna disponibile.`
                              )
                            ) {
                              dispatch({
                                tipo: "eliminaEvento",
                                giocatoreId: a.giocatore.id,
                              });
                              setInModifica(null);
                            }
                          }}
                        >
                          Elimina
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      className="rosa-voce"
                      onClick={() => apriModifica(a.giocatore.id, a.prezzo, sq.id)}
                      title="Clicca per correggere"
                    >
                      <span className="pastiglia">
                        {ruoliGiocatore(a.giocatore, config.sistema).join("/")}
                      </span>
                      <span>
                        <span className="nome-gioc">{a.giocatore.nome}</span>{" "}
                        <span className="squadra-gioc">{a.giocatore.squadra}</span>
                      </span>
                      <span className="num">{a.prezzo}</span>
                    </button>
                  )}
                </div>
              );
            })}

            <div className="rosa-piede">
              {Object.keys(config.slot).map((r) => (
                <span key={r} className="slotino" data-pieno={(sq.slotUsati[r] ?? 0) >= config.slot[r]}>
                  {ETICHETTA_RUOLO[r] ?? r} {sq.slotUsati[r] ?? 0}/{config.slot[r]}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

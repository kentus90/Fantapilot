"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFanta } from "@/lib/store";
import { cerca, consiglia, tabellaRendimenti } from "@/lib/engine";
import {
  quotazione,
  ruoliGiocatore,
  slotPossibili,
  ETICHETTA_RUOLO,
  NOME_RUOLO,
} from "@/lib/roles";
import { Giocatore } from "@/lib/types";
import { senzaServer } from "@/lib/offline";
import { StatEstera } from "@/lib/statistiche";
import { MACRO_RUOLO } from "@/lib/roles";
import AdviceCard from "./AdviceCard";

export default function AuctionBoard({
  onSelezione,
  apri,
  onApertoEsterno,
}: {
  onSelezione?: (s: { giocatore: Giocatore; casella: string } | null) => void;
  /** Giocatore da aprire arrivando da un'altra scheda (es. la lista dei liberi). */
  apri?: Giocatore | null;
  onApertoEsterno?: () => void;
}) {
  const { giocatori, salvato, stato, dispatch } = useFanta();
  const config = salvato.config;

  const [q, setQ] = useState("");
  const [indiceAttivo, setIndiceAttivo] = useState(0);
  const [sel, setSel] = useState<Giocatore | null>(null);
  const [slotRuolo, setSlotRuolo] = useState<string>("");
  const [prezzo, setPrezzo] = useState<string>("");
  const [acquirente, setAcquirente] = useState<string>("");

  const [cercaEstero, setCercaEstero] = useState(false);
  const [esitoEstero, setEsitoEstero] = useState("");

  const inputRicerca = useRef<HTMLInputElement>(null);
  const inputPrezzo = useRef<HTMLInputElement>(null);

  // costruita una volta sola: la stima per chi non ha storico richiede di
  // guardare tutti gli altri giocatori dello stesso ruolo
  const rendimenti = useMemo(
    () => tabellaRendimenti(giocatori, salvato.statistiche ?? {}, config),
    [giocatori, salvato.statistiche, config]
  );

  const risultati = useMemo(
    () => cerca(giocatori, q, config.sistema),
    [giocatori, q, config.sistema]
  );

  // scorciatoie globali: "/" cerca, Ctrl+Z annulla
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement !== inputRicerca.current) {
        e.preventDefault();
        inputRicerca.current?.focus();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        dispatch({ tipo: "annulla" });
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [dispatch]);

  function seleziona(g: Giocatore) {
    setSel(g);
    const caselle = slotPossibili(g, config);
    // di default la casella dove ho ancora posto
    const preferito =
      caselle.find((c) => (stato.io.slotResidui[c] ?? 0) > 0) ?? caselle[0] ?? "";
    setSlotRuolo(preferito);
    setPrezzo("");
    setAcquirente(config.partecipanti.find((p) => p.io)?.id ?? config.partecipanti[0].id);
    setQ("");
    setIndiceAttivo(0);
    onSelezione?.({ giocatore: g, casella: preferito });
    setTimeout(() => inputPrezzo.current?.focus(), 0);
  }

  /**
   * Recupera dal web i numeri di chi in Serie A non ha mai giocato.
   *
   * Vengono mostrati come sono — presenze, gol, assist — senza convertirli in
   * fantamedia. Una fantamedia ricostruita dai gol di un altro campionato
   * sembrerebbe un dato misurato e non lo sarebbe, e finirebbe per pesare nei
   * consigli come se lo fosse. Qui restano informazione per te; il motore
   * continua a stimare il valore dalla quotazione, che è un'ipotesi dichiarata.
   */
  async function statisticheEstero(g: Giocatore) {
    setCercaEstero(true);
    setEsitoEstero("");
    try {
      const ruoloMacro = MACRO_RUOLO[ruoliGiocatore(g, config.sistema)[0]] ?? "C";
      const r = await fetch("/api/statistiche-estero", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nome: g.nome, squadra: g.squadra, ruolo: ruoloMacro }),
      });
      const dati = await r.json();
      if (dati.errore) {
        setEsitoEstero(dati.errore);
        return;
      }
      if (!dati.trovato || !dati.stagioni?.length) {
        setEsitoEstero(dati.nota || "Nessun dato affidabile trovato.");
        return;
      }
      dispatch({
        tipo: "statEstere",
        giocatoreId: g.id,
        stagioni: dati.stagioni as StatEstera[],
      });
      setEsitoEstero(dati.nota || "");
    } catch {
      setEsitoEstero("Chiamata fallita. Controlla la connessione.");
    } finally {
      setCercaEstero(false);
    }
  }

  function aggiudica() {
    const p = parseInt(prezzo, 10);
    if (!sel || !acquirente || !slotRuolo || isNaN(p) || p < 1) return;
    dispatch({
      tipo: "aggiudica",
      evento: {
        giocatoreId: sel.id,
        partecipanteId: acquirente,
        prezzo: p,
        slotRuolo,
        ts: Date.now(),
      },
    });
    setSel(null);
    setPrezzo("");
    onSelezione?.(null);
    inputRicerca.current?.focus();
  }

  // arrivo dalla lista dei liberi: apre la scheda e si segnala come servito
  useEffect(() => {
    if (!apri) return;
    seleziona(apri);
    onApertoEsterno?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apri]);

  const cons = sel
    ? consiglia(
        sel,
        slotRuolo,
        stato,
        config,
        salvato.schede,
        parseInt(prezzo, 10) || 0,
        salvato.statistiche ?? {},
        rendimenti
      )
    : null;

  if (giocatori.length === 0) {
    return (
      <div className="scheda">
        <div className="vuoto">
          Nessun listone caricato. Vai su <strong>Dati</strong> e importa il file
          delle quotazioni: senza quello il motore non ha niente da valutare.
        </div>
      </div>
    );
  }

  return (
    <div className="scheda">
      <div className="ricerca">
        <span className="occhiello">Cerca</span>
        <input
          ref={inputRicerca}
          value={q}
          placeholder="Nome giocatore o squadra…"
          onChange={(e) => {
            setQ(e.target.value);
            setIndiceAttivo(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setIndiceAttivo((i) => Math.min(i + 1, risultati.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setIndiceAttivo((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter" && risultati[indiceAttivo]) {
              e.preventDefault();
              seleziona(risultati[indiceAttivo]);
            } else if (e.key === "Escape") {
              setQ("");
            }
          }}
          aria-label="Cerca un giocatore"
        />
        <span className="tasto-scorciatoia solo-tastiera">/</span>
      </div>

      {q && (
        <div className="risultati" role="listbox">
          {risultati.length === 0 && (
            <div className="vuoto">Nessun giocatore con questo nome.</div>
          )}
          {risultati.map((g, i) => {
            const venduto = stato.vendutiIds.has(g.id);
            const acquirenteG = venduto
              ? stato.squadre.find((s) => s.acquisti.some((a) => a.giocatore.id === g.id))
              : null;
            const evento = venduto
              ? salvato.eventi.find((e) => e.giocatoreId === g.id)
              : null;
            return (
              <button
                key={g.id}
                className="riga-gioc"
                data-attiva={i === indiceAttivo}
                data-venduto={venduto}
                onClick={() => !venduto && seleziona(g)}
                disabled={venduto}
              >
                <span className="pastiglia">
                  {ruoliGiocatore(g, config.sistema).join("/")}
                </span>
                <span>
                  <span className="nome-gioc">{g.nome}</span>
                  {salvato.schede[g.id]?.infortunato && (
                    <span className="segno-ko">KO</span>
                  )}
                  {salvato.schede[g.id]?.rigorista && (
                    <span className="segno-rig">RIG</span>
                  )}
                  {salvato.schede[g.id]?.titolarita === "titolare" && (
                    <span className="segno-tit">TIT</span>
                  )}
                  {salvato.schede[g.id]?.titolarita === "ballottaggio" && (
                    <span className="segno-ball">BALL</span>
                  )}{" "}
                  <span className="squadra-gioc">{g.squadra}</span>
                </span>
                <span className="squadra-gioc">
                  {venduto
                    ? `${acquirenteG?.nome ?? "—"} · ${evento?.prezzo ?? "?"}`
                    : `live ${stato.prezzoLive(g)}`}
                </span>
                <span className="pastiglia num">
                  {quotazione(g, config.sistema)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {sel && cons ? (
        <div className="scheda-corpo">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: 12,
              marginBottom: 12,
            }}
          >
            <div>
              <div style={{ fontSize: 25, fontWeight: 700, lineHeight: 1.1 }}>
                {sel.nome}
              </div>
              <div className="ruoli-gioc">
                {ruoliGiocatore(sel, config.sistema).map((r) => (
                  <span key={r} className="ruolo-chip" title={NOME_RUOLO[r] ?? r}>
                    <strong>{r}</strong>
                    <span>{NOME_RUOLO[r] ?? r}</span>
                  </span>
                ))}
              </div>
              <div className="squadra-gioc">
                {sel.squadra} · quotazione {quotazione(sel, config.sistema)}
                {salvato.schede[sel.id]?.rigorista && " · rigorista"}
                {salvato.schede[sel.id]?.ordineRigori === 2 && " · 2° rigorista"}
                {salvato.schede[sel.id]?.piazzati && " · calci piazzati"}
                {salvato.schede[sel.id]?.modulo && ` · ${salvato.schede[sel.id]?.modulo}`}
                {salvato.schede[sel.id]?.infortunato && (
                  <span style={{ color: "var(--rosso)", fontWeight: 600 }}>
                    {" "}
                    · infortunato
                    {salvato.schede[sel.id]?.rientro
                      ? `, rientro ${salvato.schede[sel.id]?.rientro}`
                      : ""}
                  </span>
                )}
              </div>
            </div>
            <button
              className="minore"
              onClick={() => {
                setSel(null);
                onSelezione?.(null);
              }}
            >
              Chiudi
            </button>
          </div>

          {salvato.schede[sel.id]?.titolarita && (
            <div className={`fascia-tit t-${salvato.schede[sel.id]?.titolarita}`}>
              {salvato.schede[sel.id]?.titolarita === "titolare" &&
                "Titolare nella probabile formazione."}
              {salvato.schede[sel.id]?.titolarita === "ballottaggio" &&
                `In ballottaggio${
                  salvato.schede[sel.id]?.contende
                    ? ` con ${salvato.schede[sel.id]?.contende}`
                    : ""
                }: il posto non è ancora suo.`}
              {salvato.schede[sel.id]?.titolarita === "fuori" &&
                "Fuori dalla probabile formazione: né titolare né in ballottaggio."}
              <span className="nota" style={{ marginLeft: 6 }}>
                Previsione di agosto, non una certezza.
              </span>
            </div>
          )}

          <AdviceCard consiglio={cons} />

          {(() => {
            const estere = salvato.statEstere?.[sel.id];
            const macro = MACRO_RUOLO[ruoliGiocatore(sel, config.sistema)[0]] ?? "C";
            if (!estere?.length) {
              return cons.rendimento?.stimato && !senzaServer() ? (
                <div style={{ marginTop: 12 }}>
                  <button
                    className="minore"
                    onClick={() => statisticheEstero(sel)}
                    disabled={cercaEstero}
                  >
                    {cercaEstero
                      ? "Cerco sul web…"
                      : "Cerca le statistiche del campionato di provenienza"}
                  </button>
                  {esitoEstero && (
                    <p className="nota" style={{ marginTop: 6, marginBottom: 0 }}>
                      {esitoEstero}
                    </p>
                  )}
                </div>
              ) : null;
            }
            return (
              <div style={{ marginTop: 14 }}>
                <div className="occhiello" style={{ marginBottom: 6 }}>
                  Statistiche personali, altri campionati
                </div>
                <table className="storico">
                  <thead>
                    <tr>
                      <th>Stagione</th>
                      <th style={{ textAlign: "left" }}>Campionato</th>
                      <th>Partite</th>
                      {macro === "P" ? (
                        <>
                          <th>Gol subiti</th>
                          <th>Clean sheet</th>
                        </>
                      ) : (
                        <>
                          <th>Gol</th>
                          <th>Assist</th>
                          <th>Amm.</th>
                          <th>Esp.</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {estere.map((e) => (
                      <tr key={e.stagione + e.campionato}>
                        <td>{e.stagione}</td>
                        <td style={{ textAlign: "left" }}>{e.campionato}</td>
                        <td className="num">{e.presenze}</td>
                        {macro === "P" ? (
                          <>
                            <td className="num">{e.golSubiti}</td>
                            <td className="num">{e.cleanSheet}</td>
                          </>
                        ) : (
                          <>
                            <td className="num">{e.gol}</td>
                            <td className="num">{e.assist}</td>
                            <td className="num">{e.ammonizioni}</td>
                            <td className="num">{e.espulsioni}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="nota" style={{ marginTop: 6, marginBottom: 0 }}>
                  {esitoEstero ? esitoEstero + " " : ""}
                  Numeri di altri campionati: servono a te, non entrano nei
                  calcoli. Il motore continua a stimare il suo valore dalla
                  quotazione.{" "}
                  <button
                    className="minore"
                    style={{ padding: "2px 7px" }}
                    onClick={() => statisticheEstero(sel)}
                    disabled={cercaEstero}
                  >
                    {cercaEstero ? "Cerco…" : "Aggiorna"}
                  </button>
                </p>
              </div>
            );
          })()}

          <div className="aggiudica">
            <label className="campo">
              <span className="occhiello">Prezzo</span>
              <input
                ref={inputPrezzo}
                className="prezzo"
                type="number"
                min={1}
                value={prezzo}
                onChange={(e) => setPrezzo(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && aggiudica()}
              />
            </label>

            <label className="campo">
              <span className="occhiello">Aggiudicato a</span>
              <select
                value={acquirente}
                onChange={(e) => setAcquirente(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && aggiudica()}
              >
                {config.partecipanti.map((p) => {
                  const s = stato.squadre.find((x) => x.id === p.id)!;
                  return (
                    <option key={p.id} value={p.id}>
                      {p.nome} ({s.residuo})
                    </option>
                  );
                })}
              </select>
            </label>

            {slotPossibili(sel, config).length > 1 && (
              <label className="campo">
                <span className="occhiello">Occupa la casella</span>
                <select
                  value={slotRuolo}
                  onChange={(e) => {
                    setSlotRuolo(e.target.value);
                    onSelezione?.({ giocatore: sel, casella: e.target.value });
                  }}
                >
                  {slotPossibili(sel, config).map((c) => (
                    <option key={c} value={c}>
                      {ETICHETTA_RUOLO[c] ?? c}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              className="azione"
              onClick={aggiudica}
              disabled={!prezzo || parseInt(prezzo, 10) < 1}
            >
              Registra
            </button>
          </div>
          <p className="nota" style={{ marginTop: 10, marginBottom: 0 }}>
            <span className="solo-tastiera">
              Invio registra. Ctrl+Z annulla l&apos;ultima.{" "}
            </span>
            Il prezzo che digiti aggiorna il verdetto mentre lo scrivi.
          </p>
        </div>
      ) : (
        <div className="vuoto">
          <span className="solo-tastiera">
            Premi <span className="tasto-scorciatoia">/</span> e digita un nome.
            Frecce per scorrere, Invio per aprire.
          </span>
          <span className="solo-tocco">Cerca un giocatore qui sopra.</span>
        </div>
      )}
    </div>
  );
}

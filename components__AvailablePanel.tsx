"use client";

import { useMemo, useState } from "react";
import { useFanta } from "@/lib/store";
import { cerca, tabellaRendimenti } from "@/lib/engine";
import { ETICHETTA_RUOLO, eleggibilePrincipale, quotazione, ruoliGiocatore } from "@/lib/roles";
import { Giocatore } from "@/lib/types";
import { resaPerCredito } from "@/lib/statistiche";

type Ordine = "prezzo" | "resa" | "efficienza" | "quotazione" | "nome";

export default function AvailablePanel({
  onApri,
}: {
  onApri: (g: Giocatore) => void;
}) {
  const { giocatori, salvato, stato } = useFanta();
  const config = salvato.config;

  const [casella, setCasella] = useState<string>("tutti");
  const [ordine, setOrdine] = useState<Ordine>("prezzo");
  const [q, setQ] = useState("");
  const [soloSani, setSoloSani] = useState(false);
  const [soloTitolari, setSoloTitolari] = useState(false);

  const rendimenti = useMemo(
    () => tabellaRendimenti(giocatori, salvato.statistiche ?? {}, config),
    [giocatori, salvato.statistiche, config]
  );

  const liberi = useMemo(() => {
    let lista = giocatori.filter((g) => !stato.vendutiIds.has(g.id));

    if (casella !== "tutti") {
      lista = lista.filter((g) => eleggibilePrincipale(g, casella, config));
    }
    if (soloSani) {
      lista = lista.filter((g) => !salvato.schede[g.id]?.infortunato);
    }
    if (soloTitolari) {
      // chi non ha il dato resta: assenza di informazione non è una bocciatura
      lista = lista.filter((g) => salvato.schede[g.id]?.titolarita !== "fuori");
    }
    if (q.trim()) {
      const trovati = new Set(cerca(lista, q, config.sistema, 400).map((g) => g.id));
      lista = lista.filter((g) => trovati.has(g.id));
    }

    // chi non ha storico usa la resa stimata dalla quotazione, non finisce
    // in fondo insieme a chi ha giocato male per tre anni
    const resaDi = (g: Giocatore) => rendimenti.get(g.id)?.resa ?? -9999;

    const ordinata = [...lista];
    if (ordine === "resa") {
      ordinata.sort((a, b) => resaDi(b) - resaDi(a));
    } else if (ordine === "efficienza") {
      // punti sopra il pareggio per credito richiesto: gli affari veri
      const eff = (g: Giocatore) =>
        resaPerCredito(rendimenti.get(g.id) ?? null, Math.max(1, stato.prezzoLive(g))) ??
        -9999;
      ordinata.sort((a, b) => eff(b) - eff(a));
    } else if (ordine === "prezzo") {
      ordinata.sort((a, b) => stato.prezzoLive(b) - stato.prezzoLive(a));
    } else if (ordine === "quotazione") {
      ordinata.sort(
        (a, b) => quotazione(b, config.sistema) - quotazione(a, config.sistema)
      );
    } else {
      ordinata.sort((a, b) => a.nome.localeCompare(b.nome, "it"));
    }
    return ordinata;
  }, [giocatori, stato, salvato.schede, rendimenti, casella, ordine, q, soloSani, soloTitolari, config]);

  if (giocatori.length === 0) {
    return (
      <div className="scheda">
        <div className="vuoto">Carica prima il listone dalla scheda Dati.</div>
      </div>
    );
  }

  const venduti = stato.vendutiIds.size;

  return (
    <div className="scheda">
      <div className="scheda-testa">
        <span className="occhiello">Ancora liberi</span>
        <span className="occhiello">
          {liberi.length} mostrati · {venduti} già chiamati
        </span>
      </div>

      <div className="filtri">
        <label className="campo">
          <span className="occhiello">Casella</span>
          <select value={casella} onChange={(e) => setCasella(e.target.value)}>
            <option value="tutti">Tutte</option>
            {Object.keys(config.slot).map((c) => (
              <option key={c} value={c}>
                {ETICHETTA_RUOLO[c] ?? c}
              </option>
            ))}
          </select>
        </label>

        <label className="campo">
          <span className="occhiello">Ordina per</span>
          <select value={ordine} onChange={(e) => setOrdine(e.target.value as Ordine)}>
            <option value="prezzo">Prezzo di mercato</option>
            <option value="resa">Rendimento storico</option>
            <option value="efficienza">Rendimento per credito</option>
            <option value="quotazione">Quotazione di listino</option>
            <option value="nome">Nome</option>
          </select>
        </label>

        <label className="campo" style={{ flex: 1, minWidth: 160 }}>
          <span className="occhiello">Filtra</span>
          <input
            type="text"
            value={q}
            placeholder="nome o squadra"
            onChange={(e) => setQ(e.target.value)}
          />
        </label>

        <label className="interruttore" style={{ paddingBottom: 8 }}>
          <input
            type="checkbox"
            checked={soloSani}
            onChange={(e) => setSoloSani(e.target.checked)}
          />
          Nascondi infortunati
        </label>

        <label className="interruttore" style={{ paddingBottom: 8 }}>
          <input
            type="checkbox"
            checked={soloTitolari}
            onChange={(e) => setSoloTitolari(e.target.checked)}
          />
          Nascondi le riserve
        </label>
      </div>

      <div className="lista-liberi">
        {liberi.length === 0 && (
          <div className="vuoto">Nessun giocatore con questi filtri.</div>
        )}
        {liberi.slice(0, 300).map((g) => {
          const sc = salvato.schede[g.id];
          return (
            <button key={g.id} className="riga-gioc" onClick={() => onApri(g)}>
              <span className="pastiglia">
                {ruoliGiocatore(g, config.sistema).join("/")}
              </span>
              <span>
                <span className="nome-gioc">{g.nome}</span>
                {sc?.infortunato && <span className="segno-ko">KO</span>}
                {sc?.rigorista && <span className="segno-rig">RIG</span>}
                {!sc?.rigorista && sc?.ordineRigori === 2 && (
                  <span className="segno-rig2">RIG2</span>
                )}
                {sc?.piazzati && <span className="segno-piaz">PZ</span>}
                {sc?.titolarita === "titolare" && <span className="segno-tit">TIT</span>}
                {sc?.titolarita === "ballottaggio" && (
                  <span className="segno-ball">BALL</span>
                )}{" "}
                <span className="squadra-gioc">{g.squadra}</span>
                {sc?.infortunato && sc.rientro && (
                  <span className="squadra-gioc"> · {sc.rientro}</span>
                )}
              </span>
              <span className="squadra-gioc">
                {(() => {
                  const r = rendimenti.get(g.id);
                  if (!r) return `listino ${quotazione(g, config.sistema)}`;
                  if (r.stimato) return "mai in Serie A";
                  return `${r.fantamedia.toFixed(2)} · ${Math.round(r.presenze)} pres.`;
                })()}
              </span>
              <span className="num prezzo-live">{stato.prezzoLive(g)}</span>
            </button>
          );
        })}
      </div>

      {liberi.length > 300 && (
        <p className="nota" style={{ padding: "10px 14px", margin: 0 }}>
          Mostrati i primi 300 di {liberi.length}. Restringi coi filtri per
          vedere gli altri: durante l&apos;asta una lista più lunga di così non
          si legge comunque.
        </p>
      )}
    </div>
  );
}

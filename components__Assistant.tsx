"use client";

import { useEffect, useRef, useState } from "react";
import { useFanta } from "@/lib/store";
import { costruisciContesto } from "@/lib/contesto";
import { Giocatore } from "@/lib/types";
import { senzaServer } from "@/lib/offline";

interface Turno {
  role: "user" | "assistant";
  content: string;
}


export default function Assistant({
  selezionato,
}: {
  selezionato?: { giocatore: Giocatore; casella: string } | null;
}) {
  const { stato, salvato, giocatori } = useFanta();
  const [turni, setTurni] = useState<Turno[]>([]);
  const [bozza, setBozza] = useState("");
  const [attesa, setAttesa] = useState(false);
  const [errore, setErrore] = useState("");
  const [online, setOnline] = useState(true);
  const [aperto, setAperto] = useState(false);
  const [nonLetti, setNonLetti] = useState(0);
  const fondo = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const agg = () => setOnline(navigator.onLine);
    agg();
    window.addEventListener("online", agg);
    window.addEventListener("offline", agg);
    return () => {
      window.removeEventListener("online", agg);
      window.removeEventListener("offline", agg);
    };
  }, []);

  useEffect(() => {
    fondo.current?.scrollIntoView({ behavior: "smooth" });
  }, [turni, attesa]);

  async function chiedi(domanda: string) {
    if (!domanda.trim() || attesa) return;
    setErrore("");
    const nuovi: Turno[] = [...turni, { role: "user", content: domanda }];
    setTurni(nuovi);
    setBozza("");
    setAttesa(true);

    // La costruzione del quadro sta fuori dalla chiamata: se sbaglia qui, il
    // messaggio deve dirlo invece di far sembrare che sia caduta la rete.
    let contesto: string;
    try {
      contesto = costruisciContesto(
        stato,
        salvato.config,
        salvato.schede,
        selezionato,
        salvato.statistiche ?? {},
        salvato.statEstere ?? {}
      );
    } catch (e) {
      setErrore(
        `Non riesco a preparare il quadro: ${
          e instanceof Error ? e.message : "errore sconosciuto"
        }`
      );
      setAttesa(false);
      return;
    }

    try {
      const r = await fetch("/api/assistente", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messaggi: nuovi, contesto }),
      });

      // Una risposta che comincia con < è una pagina d'errore di Next, non dati.
      // Il caso tipico è 404: il file della route non esiste sul disco.
      const grezzo = await r.text();
      let dati: { errore?: string; testo?: string };
      try {
        dati = JSON.parse(grezzo);
      } catch {
        setErrore(
          r.status === 404
            ? "L'indirizzo /api/assistente non esiste: manca il file app/api/assistente/route.ts nel progetto."
            : `Il server ha risposto ${r.status} con una pagina invece che con dati. Guarda il Terminale dove gira npm run dev.`
        );
        return;
      }

      if (dati.errore) {
        setErrore(dati.errore);
      } else {
        setTurni([...nuovi, { role: "assistant", content: dati.testo ?? "" }]);
        // se nel frattempo hai chiuso la finestra per seguire un rilancio,
        // la risposta ti aspetta invece di sparire
        if (!aperto) setNonLetti((n) => n + 1);
      }
    } catch (e) {
      setErrore(
        `Chiamata fallita: ${
          e instanceof Error ? e.message : "errore sconosciuto"
        }. L'asta continua coi numeri sullo schermo.`
      );
    } finally {
      setAttesa(false);
    }
  }

  // senza server non c'è nessuno a cui fare domande: meglio nessuna
  // nuvoletta che una nuvoletta che dà errore a ogni clic
  if (giocatori.length === 0 || senzaServer()) return null;

  function apriChiudi() {
    setAperto((a) => {
      if (!a) setNonLetti(0);
      return !a;
    });
  }

  return (
    <>
      <button
        className="nuvoletta"
        onClick={apriChiudi}
        aria-expanded={aperto}
        aria-label={aperto ? "Chiudi l'assistente" : "Apri l'assistente"}
      >
        {aperto ? (
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
            <path
              d="M6 6l12 12M18 6L6 18"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              fill="none"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
            <path
              d="M21 12a8 8 0 0 1-8 8H7l-4 3 1.2-4.2A8 8 0 1 1 21 12z"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
        )}
        {nonLetti > 0 && !aperto && <span className="pallino">{nonLetti}</span>}
      </button>

      <div className="scheda finestra-assistente" data-aperta={aperto} aria-hidden={!aperto}>
      <div className="scheda-testa">
        <span className="occhiello">Assistente</span>
        <span style={{ display: "flex", gap: 6 }}>
          {turni.length > 0 && (
            <button className="minore" onClick={() => setTurni([])}>
              Pulisci
            </button>
          )}
          <button className="minore" onClick={apriChiudi} aria-label="Chiudi">
            ✕
          </button>
        </span>
      </div>

      {!online && (
        <div className="verdetto v-stop" style={{ margin: 14 }}>
          <span className="titolo">Offline</span>
          <span className="testo">
            L&apos;assistente ha bisogno di internet. Tutto il resto
            dell&apos;app funziona lo stesso.
          </span>
        </div>
      )}

      <div className="conversazione">
        {turni.length === 0 && !attesa && (
          <p className="nota" style={{ margin: 0 }}>
            Conosce la tua rosa, i crediti di tutti, i prezzi live e il
            giocatore che hai aperto. Non conosce niente che non sia sullo
            schermo.
          </p>
        )}

        {turni.map((t, i) => (
          <div key={i} className={`turno t-${t.role}`}>
            {t.content}
          </div>
        ))}

        {attesa && <div className="turno t-assistant attesa">Sto guardando i numeri…</div>}
        <div ref={fondo} />
      </div>

      {errore && (
        <div className="verdetto v-stop" style={{ margin: "0 14px 14px" }}>
          <span className="testo">{errore}</span>
        </div>
      )}


      <div className="ricerca" style={{ borderTop: "1px solid var(--linea)", borderBottom: 0 }}>
        <input
          value={bozza}
          placeholder="Chiedi qualcosa…"
          style={{ fontSize: 15 }}
          onChange={(e) => setBozza(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && chiedi(bozza)}
          disabled={attesa}
          aria-label="Domanda all'assistente"
        />
        <button className="azione" onClick={() => chiedi(bozza)} disabled={attesa || !bozza.trim()}>
          Chiedi
        </button>
      </div>
      </div>
    </>
  );
}

"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
} from "react";
import {
  Aggiudicazione,
  ConfigLega,
  Giocatore,
  SchedaPersonale,
  StatoSalvato,
} from "./types";
import { configIniziale, normalizzaConfig } from "./roles";
import { derivaStato, StatoMercato } from "./engine";
import { archiviazioneStabile, leggi, scrivi } from "./archivio";
import { StatEstera, StatStagione, uniscoStagioni } from "./statistiche";

const CHIAVE = "fantapilot:v1";

type Azione =
  | { tipo: "config"; config: ConfigLega }
  | { tipo: "aggiudica"; evento: Aggiudicazione }
  | { tipo: "annulla" }
  | {
      tipo: "correggiEvento";
      giocatoreId: number;
      patch: Partial<Pick<Aggiudicazione, "prezzo" | "partecipanteId" | "slotRuolo">>;
    }
  | { tipo: "eliminaEvento"; giocatoreId: number }
  | { tipo: "aggiudicaMolte"; eventi: Aggiudicazione[] }
  | { tipo: "scheda"; scheda: SchedaPersonale }
  | {
      tipo: "schede";
      /** Categorie da ripulire prima di scrivere: evita dati stratificati. */
      azzera?: ("infortuni" | "rigoristi" | "formazioni")[];
      schede: SchedaPersonale[];
    }
  | { tipo: "carica"; stato: StatoSalvato }
  | { tipo: "azzeraAsta" }
  | { tipo: "statistiche"; dati: Record<number, StatStagione[]> }
  | { tipo: "azzeraStatistiche" }
  | { tipo: "statEstere"; giocatoreId: number; stagioni: StatEstera[] };

function reducer(s: StatoSalvato, a: Azione): StatoSalvato {
  switch (a.tipo) {
    case "config":
      return { ...s, config: a.config };
    case "aggiudica":
      // difesa: mai due volte lo stesso giocatore
      if (s.eventi.some((e) => e.giocatoreId === a.evento.giocatoreId)) return s;
      return { ...s, eventi: [...s.eventi, a.evento] };
    case "aggiudicaMolte": {
      // stessa difesa del caso singolo: nessun giocatore venduto due volte
      const presi = new Set(s.eventi.map((e) => e.giocatoreId));
      const buoni = a.eventi.filter((e) => {
        if (presi.has(e.giocatoreId)) return false;
        presi.add(e.giocatoreId);
        return true;
      });
      return { ...s, eventi: [...s.eventi, ...buoni] };
    }

    /**
     * Correzione di un'aggiudicazione qualsiasi, non solo l'ultima.
     * In tre ore di asta ci si accorge dell'errore trenta chiamate dopo, e
     * annullarne trenta per sistemarne una non è una soluzione. Con lo stato
     * ricalcolato dal log, cambiare una riga in mezzo è sicuro quanto togliere
     * l'ultima: tutto viene riderivato da capo.
     */
    case "correggiEvento":
      return {
        ...s,
        eventi: s.eventi.map((e) =>
          e.giocatoreId === a.giocatoreId ? { ...e, ...a.patch } : e
        ),
      };

    case "eliminaEvento":
      return { ...s, eventi: s.eventi.filter((e) => e.giocatoreId !== a.giocatoreId) };

    case "annulla":
      return { ...s, eventi: s.eventi.slice(0, -1) };
    case "scheda":
      return { ...s, schede: { ...s.schede, [a.scheda.giocatoreId]: a.scheda } };

    /**
     * Aggiornamento in blocco. Serve per le importazioni: scrivere cinquecento
     * schede una alla volta significava cinquecento ricalcoli dello stato, con
     * l'interfaccia che si inchioda. Qui si azzera e si riscrive in un colpo.
     */
    case "schede": {
      const nuove: Record<number, SchedaPersonale> = {};
      for (const [id, sc] of Object.entries(s.schede)) {
        let v = { ...sc };
        if (a.azzera?.includes("infortuni")) {
          v = { ...v, infortunato: false, rientro: "" };
        }
        if (a.azzera?.includes("rigoristi")) {
          v = { ...v, rigorista: false, piazzati: false, ordineRigori: undefined };
        }
        if (a.azzera?.includes("formazioni")) {
          v = { ...v, titolarita: undefined, contende: undefined, modulo: undefined };
        }
        nuove[Number(id)] = v;
      }
      for (const sc of a.schede) {
        nuove[sc.giocatoreId] = { ...nuove[sc.giocatoreId], ...sc };
      }
      return { ...s, schede: nuove };
    }
    case "carica":
      return { ...a.stato, config: normalizzaConfig(a.stato.config) };
    case "statistiche": {
      const unite: Record<number, StatStagione[]> = { ...(s.statistiche ?? {}) };
      for (const [id, stagioni] of Object.entries(a.dati)) {
        unite[Number(id)] = uniscoStagioni(unite[Number(id)], stagioni);
      }
      return { ...s, statistiche: unite };
    }

    case "statEstere":
      return {
        ...s,
        statEstere: { ...(s.statEstere ?? {}), [a.giocatoreId]: a.stagioni },
      };

    case "azzeraStatistiche":
      return { ...s, statistiche: {}, statEstere: {} };

    case "azzeraAsta":
      return { ...s, eventi: [] };
    default:
      return s;
  }
}

const statoIniziale: StatoSalvato = {
  config: configIniziale("classic"),
  eventi: [],
  schede: {},
  statistiche: {},
  statEstere: {},
  versione: 1,
};

interface Ctx {
  salvato: StatoSalvato;
  dispatch: React.Dispatch<Azione>;
  giocatori: Giocatore[];
  caricaGiocatori: (g: Giocatore[]) => void;
  stato: StatoMercato;
  pronto: boolean;
  /** false quando il browser nega lo spazio locale: i dati vivono solo qui. */
  archiviazioneStabile: boolean;
}

const FantaCtx = createContext<Ctx | null>(null);

export function FantaProvider({ children }: { children: React.ReactNode }) {
  const [salvato, dispatch] = useReducer(reducer, statoIniziale);
  const [giocatori, setGiocatori] = useState<Giocatore[]>([]);
  const [pronto, setPronto] = useState(false);
  const [stabile, setStabile] = useState(true);

  // carica da localStorage all'avvio
  useEffect(() => {
    try {
      const raw = leggi(CHIAVE);
      if (raw) {
        const parsed = JSON.parse(raw) as StatoSalvato & { giocatori?: Giocatore[] };
        if (parsed.giocatori?.length) setGiocatori(parsed.giocatori);
        dispatch({
          tipo: "carica",
          stato: {
            config: parsed.config,
            eventi: parsed.eventi ?? [],
            schede: parsed.schede ?? {},
            statistiche: parsed.statistiche ?? {},
            statEstere: parsed.statEstere ?? {},
            versione: 1,
          },
        });
      }
    } catch {
      // storage corrotto: si riparte puliti invece di bloccare l'asta
    }
    setStabile(archiviazioneStabile());
    setPronto(true);
  }, []);

  // salva a ogni cambiamento
  useEffect(() => {
    if (!pronto) return;
    try {
      scrivi(CHIAVE, JSON.stringify({ ...salvato, giocatori }));
    } catch {
      /* quota piena: l'asta continua comunque in memoria */
    }
  }, [salvato, giocatori, pronto]);

  const stato = useMemo(
    () => derivaStato(salvato.config, giocatori, salvato.eventi),
    [salvato.config, salvato.eventi, giocatori]
  );

  const caricaGiocatori = (g: Giocatore[]) => setGiocatori(g);

  return (
    <FantaCtx.Provider
      value={{
        salvato,
        dispatch,
        giocatori,
        caricaGiocatori,
        stato,
        pronto,
        archiviazioneStabile: stabile,
      }}
    >
      {children}
    </FantaCtx.Provider>
  );
}

export function useFanta() {
  const c = useContext(FantaCtx);
  if (!c) throw new Error("useFanta va usato dentro FantaProvider");
  return c;
}

/** Esporta l'intera asta in un file: backup a metà serata, in 2 secondi. */
export function esportaBackup(salvato: StatoSalvato, giocatori: Giocatore[]) {
  const blob = new Blob([JSON.stringify({ ...salvato, giocatori }, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `fantapilot-${new Date().toISOString().slice(0, 16).replace(":", "")}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

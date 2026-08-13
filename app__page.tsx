"use client";

import { useState } from "react";
import MarketBar from "@/components/MarketBar";
import AuctionBoard from "@/components/AuctionBoard";
import TeamsPanel from "@/components/TeamsPanel";
import GoalkeepersPanel from "@/components/GoalkeepersPanel";
import AvailablePanel from "@/components/AvailablePanel";
import RostersPanel from "@/components/RostersPanel";
import PlanPanel from "@/components/PlanPanel";
import LeagueSetup from "@/components/LeagueSetup";
import DataPanel from "@/components/DataPanel";
import Assistant from "@/components/Assistant";
import { useFanta } from "@/lib/store";
import { Giocatore } from "@/lib/types";

export default function Home() {
  const [scheda, setScheda] = useState("Asta");
  const [selezionato, setSelezionato] = useState<{
    giocatore: Giocatore;
    casella: string;
  } | null>(null);
  const [daAprire, setDaAprire] = useState<Giocatore | null>(null);
  const { pronto, archiviazioneStabile } = useFanta();

  if (!pronto) return null;

  return (
    <div className="guscio">
      <MarketBar scheda={scheda} onScheda={setScheda} />

      {!archiviazioneStabile && (
        <div className="verdetto v-caro" style={{ marginBottom: 14 }}>
          <span className="titolo">Memoria volatile</span>
          <span className="testo">
            Questo browser non concede spazio permanente a un file aperto in
            locale: se chiudi la scheda perdi l&apos;asta. Esporta il backup da
            Dati ogni venti minuti, oppure apri il file con Chrome o Firefox
            invece che con Safari.
          </span>
        </div>
      )}

      {scheda === "Asta" && (
        <div className="griglia">
          <div>
            <AuctionBoard
              onSelezione={setSelezionato}
              apri={daAprire}
              onApertoEsterno={() => setDaAprire(null)}
            />
            <PlanPanel />
          </div>
          <div>
            <TeamsPanel />
            <GoalkeepersPanel />
          </div>
        </div>
      )}

      {scheda === "Liberi" && (
        <AvailablePanel
          onApri={(g) => {
            setDaAprire(g);
            setScheda("Asta");
          }}
        />
      )}
      {scheda === "Rose" && <RostersPanel />}
      {scheda === "Lega" && <LeagueSetup />}
      {scheda === "Dati" && <DataPanel />}

      <Assistant selezionato={selezionato} />
    </div>
  );
}

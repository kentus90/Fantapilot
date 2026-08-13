"use client";

import { useFanta } from "@/lib/store";
import { abbinamenti, incroci, siglaDiSquadra } from "@/lib/griglia-portieri";
import { eleggibilePrincipale } from "@/lib/roles";
import { Giocatore } from "@/lib/types";

/**
 * La seconda scelta tra i pali non si sceglie per quanto è forte, ma per quando
 * gioca. Due portieri che stanno spesso in casa nella stessa giornata sono un
 * doppione: in quelle giornate ne schieri uno e l'altro resta in panchina.
 */
export default function GoalkeepersPanel() {
  const { stato, salvato, giocatori } = useFanta();
  const config = salvato.config;

  const casellaPortieri = Object.keys(config.slot).find((c) =>
    (config.slotEligibilita[c] ?? []).some((r) => r === "Por" || r === "P")
  );
  if (!casellaPortieri || giocatori.length === 0) return null;

  const miei = stato.io.acquisti
    .filter((a) => a.slotRuolo === casellaPortieri)
    .map((a) => a.giocatore);

  const disponibili = giocatori.filter(
    (g) => !stato.vendutiIds.has(g.id) && eleggibilePrincipale(g, casellaPortieri, config)
  );

  const senzaGriglia = disponibili.filter((g) => !siglaDiSquadra(g.squadra));
  const slotLiberi = stato.io.slotResidui[casellaPortieri] ?? 0;

  // già presa la coppia: si valuta com'è venuta
  if (miei.length >= 2) {
    const n = incroci(miei[0].squadra, miei[1].squadra);
    return (
      <div className="scheda" style={{ marginTop: 16 }}>
        <div className="scheda-testa">
          <span className="occhiello">Coppia di portieri</span>
          {n !== null && <span className="occhiello">{n} incroci in casa</span>}
        </div>
        <div className="scheda-corpo">
          <p className="nota" style={{ margin: 0 }}>
            {miei.map((g) => g.nome).join(" + ")}
            {n === null
              ? " — una delle due squadre non è nella griglia, non posso valutare l'incrocio."
              : n <= 7
              ? " — buon incrocio: le partite in casa si alternano quasi sempre."
              : n <= 10
              ? " — incrocio accettabile."
              : ` — si pestano i piedi ${n} volte: in quelle giornate uno dei due resta fuori.`}
          </p>
        </div>
      </div>
    );
  }

  const titolare: Giocatore | null = miei[0] ?? null;

  return (
    <div className="scheda" style={{ marginTop: 16 }}>
      <div className="scheda-testa">
        <span className="occhiello">Griglia portieri</span>
        <span className="occhiello">{slotLiberi} da prendere</span>
      </div>
      <div className="scheda-corpo">
        {titolare ? (
          <>
            <p className="nota" style={{ marginTop: 0 }}>
              Hai <strong>{titolare.nome}</strong> ({titolare.squadra}). I migliori
              compagni ancora liberi, per numero di volte che giocano in casa
              insieme a lui:
            </p>
            <ElencoAbbinamenti
              lista={abbinamenti(titolare, disponibili, stato.prezzoLive)}
            />
          </>
        ) : (
          <>
            <p className="nota" style={{ marginTop: 0 }}>
              Non hai ancora portieri. Le coppie migliori che il mercato consente
              adesso, ordinate per quanto poco si sovrappongono:
            </p>
            <ElencoCoppie disponibili={disponibili} prezzoDi={stato.prezzoLive} />
          </>
        )}

        {senzaGriglia.length > 0 && (
          <p className="nota" style={{ marginTop: 10, marginBottom: 0 }}>
            Fuori griglia: {[...new Set(senzaGriglia.map((g) => g.squadra))].join(", ")}.
            La griglia che hai caricato non contiene queste squadre, quindi per i
            loro portieri non posso calcolare gli incroci.
          </p>
        )}
      </div>
    </div>
  );
}

function ElencoAbbinamenti({
  lista,
}: {
  lista: ReturnType<typeof abbinamenti>;
}) {
  if (!lista.length) return <p className="nota">Nessun candidato disponibile.</p>;
  return (
    <div>
      {lista.map((a) => (
        <div key={a.giocatore.id} className="elenco-riga">
          <span>
            <span className={`punto q-${a.qualita}`} aria-hidden />
            {a.giocatore.nome}{" "}
            <span className="squadra-gioc">{a.giocatore.squadra}</span>
          </span>
          <span>
            <span className="pastiglia num">{a.incroci} incroci</span>{" "}
            <span className="num">{a.prezzo}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Prima di avere un titolare: le migliori coppie possibili tra i primi portieri. */
function ElencoCoppie({
  disponibili,
  prezzoDi,
}: {
  disponibili: Giocatore[];
  prezzoDi: (g: Giocatore) => number;
}) {
  const candidati = [...disponibili]
    .sort((a, b) => prezzoDi(b) - prezzoDi(a))
    .slice(0, 14);

  const coppie: { a: Giocatore; b: Giocatore; n: number; costo: number }[] = [];
  for (let i = 0; i < candidati.length; i++) {
    for (let j = i + 1; j < candidati.length; j++) {
      const n = incroci(candidati[i].squadra, candidati[j].squadra);
      if (n === null) continue;
      coppie.push({
        a: candidati[i],
        b: candidati[j],
        n,
        costo: prezzoDi(candidati[i]) + prezzoDi(candidati[j]),
      });
    }
  }

  const migliori = coppie.sort((x, y) => x.n - y.n || x.costo - y.costo).slice(0, 8);
  if (!migliori.length) return <p className="nota">Griglia non applicabile a questo listone.</p>;

  return (
    <div>
      {migliori.map((c) => (
        <div key={`${c.a.id}-${c.b.id}`} className="elenco-riga">
          <span>
            {c.a.nome} <span className="squadra-gioc">+</span> {c.b.nome}
          </span>
          <span>
            <span className="pastiglia num">{c.n} incroci</span>{" "}
            <span className="num">{c.costo}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

"use client";

import { Consiglio } from "@/lib/engine";

const TITOLI: Record<Consiglio["segnale"], string> = {
  affare: "Affare",
  giusto: "Prezzo giusto",
  caro: "Caro",
  fuoriPiano: "Fuori piano",
  stop: "Ferma",
  neutro: "In attesa",
};

export default function AdviceCard({ consiglio }: { consiglio: Consiglio }) {
  const c = consiglio;
  return (
    <>
      <div className={`verdetto v-${c.segnale}`} role="status">
        <span className="titolo">{TITOLI[c.segnale]}</span>
        <span className="testo">{c.motivo}</span>
      </div>

      <div className="cifre">
        <div className="cifra">
          <div className="num valore forte">{c.prezzoLive}</div>
          <div className="sotto">prezzo di mercato ora</div>
        </div>
        <div className="cifra">
          <div className="num valore">{c.maxConsigliato}</div>
          <div className="sotto">il tuo tetto</div>
        </div>
        <div className="cifra">
          <div className="num valore limite">{c.maxAssoluto}</div>
          <div className="sotto">massimo assoluto</div>
        </div>
        <div className="cifra">
          <div className="num valore">{c.previsioneMercato}</div>
          <div className="sotto">fin dove arriva la stanza</div>
        </div>
        <div className="cifra">
          <div className="num valore">{c.indice}</div>
          <div className="sotto">indice di convenienza</div>
        </div>
        <div className="cifra">
          <div className="num valore">
            {c.rendimento && !c.rendimento.stimato
              ? c.rendimento.fantamedia.toFixed(2)
              : "—"}
          </div>
          <div className="sotto">
            {!c.rendimento
              ? "nessuno storico"
              : c.rendimento.stimato
              ? "mai in Serie A"
              : `fantamedia su ${Math.round(c.rendimento.presenze)} presenze`}
          </div>
        </div>
        <div className="cifra con-elenco" tabIndex={0}>
          <div className="num valore">{c.alternativeRimaste}</div>
          <div className="sotto">alternative di pari livello</div>
          {c.alternative.length > 0 && (
            <div className="elenco" role="tooltip">
              <div className="occhiello" style={{ marginBottom: 6 }}>
                Se lo perdi restano
                {c.alternative.some((a) => a.resa !== null)
                  ? " (dai più redditizi)"
                  : ""}
              </div>
              {c.alternative.map((a) => (
                <div key={a.id} className="elenco-riga">
                  <span>
                    {a.nome}
                    {a.infortunato && <span className="segno-ko">KO</span>}
                    <span className="squadra-gioc"> {a.squadra}</span>
                    {a.fantamedia !== null && (
                      <span className="squadra-gioc">
                        {" "}
                        · {a.fantamedia.toFixed(2)}
                      </span>
                    )}
                    {a.stimato && <span className="segno-stima">stima</span>}
                  </span>
                  <span className="num">{a.prezzo}</span>
                </div>
              ))}
              {c.alternativeRimaste > c.alternative.length && (
                <div className="nota" style={{ marginTop: 6 }}>
                  e altri {c.alternativeRimaste - c.alternative.length}.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {c.rendimento?.stimato && (
        <p className="nota" style={{ marginTop: 12, marginBottom: 0 }}>
          <strong>Mai giocato in Serie A.</strong> Il motore non ha dati su di
          lui: al posto del rendimento osservato usa quello mediano dei
          giocatori del suo ruolo che oggi costano quanto lui, cioè{" "}
          <strong>{c.rendimento.resa.toFixed(0)}</strong> punti sopra i pari
          ruolo. È una deduzione dal prezzo, non una misura: nell&apos;indice
          pesa un terzo di un dato vero.
        </p>
      )}

      {c.notaDifesa && (
        <p className="nota" style={{ marginTop: 12, marginBottom: 0, color: "var(--dato)" }}>
          {c.notaDifesa}
        </p>
      )}

      {c.rendimento && !c.rendimento.stimato && (
        <div style={{ marginTop: 14 }}>
          <div className="occhiello" style={{ marginBottom: 6 }}>
            Storico
          </div>
          <table className="storico">
            <thead>
              <tr>
                <th>Stagione</th>
                <th>Partite</th>
                {c.rendimento.stagioni[0]?.ruolo === "P" ? (
                  <>
                    <th>Gol subiti</th>
                    <th>Media</th>
                    <th>Rig. parati</th>
                  </>
                ) : (
                  <>
                    <th>Gol</th>
                    <th>Assist</th>
                    <th>Amm.</th>
                    <th>Esp.</th>
                  </>
                )}
                <th>Fantamedia</th>
              </tr>
            </thead>
            <tbody>
              {c.rendimento.stagioni.map((st) => (
                <tr key={st.stagione}>
                  <td>{st.stagione}</td>
                  <td className="num">{st.presenze}</td>
                  {st.ruolo === "P" ? (
                    <>
                      <td className="num">{st.golSubiti}</td>
                      <td className="num">
                        {(st.golSubiti / Math.max(1, st.presenze)).toFixed(2)}
                      </td>
                      <td className="num">{st.rigoriParati}</td>
                    </>
                  ) : (
                    <>
                      <td className="num">{st.gol}</td>
                      <td className="num">{st.assist}</td>
                      <td className="num">{st.ammonizioni}</td>
                      <td className="num">{st.espulsioni}</td>
                    </>
                  )}
                  <td className="num">{st.fantamedia.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {c.rendimento.stagioni[0]?.ruolo === "P" && (
            <p className="nota" style={{ marginTop: 6, marginBottom: 0 }}>
              I clean sheet non compaiono nel file di Fantacalcio.it: al loro
              posto la media gol subiti a partita, che dice la stessa cosa in
              modo continuo.
            </p>
          )}
        </div>
      )}

    </>
  );
}

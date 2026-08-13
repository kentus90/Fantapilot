"use client";

import { useState } from "react";
import * as XLSX from "xlsx";
import { esportaBackup, useFanta } from "@/lib/store";
import { parseListone } from "@/lib/importa";
import { parseStatistiche, stagioneDaNomeFile } from "@/lib/importa-statistiche";
import { StatStagione } from "@/lib/statistiche";
import { simulaChiamate } from "@/lib/simulazione";
import { senzaServer } from "@/lib/offline";
import { esportaRose } from "@/lib/esporta-rose";
import { SchedaPersonale, StatoSalvato } from "@/lib/types";

interface VoceKo {
  nome: string;
  squadra?: string;
  problema?: string;
  rientro?: string;
}
interface VoceRig {
  nome: string;
  squadra?: string;
  specialita?: "rigori" | "piazzati";
  posizione?: number;
  nota?: string;
}
interface VoceForm {
  squadra: string;
  modulo?: string;
  titolari?: string[];
  ballottaggi?: { nome: string; contende?: string }[];
}
interface Ricognizione {
  /** Cosa è stato raccolto: solo queste categorie verranno azzerate. */
  categorie: ("infortuni" | "rigoristi" | "formazioni")[];
  aggiornatoAl?: string;
  fonti?: string[];
  avviso?: string;
  infortunati: VoceKo[];
  rigoristi: VoceRig[];
  formazioni: VoceForm[];
}

const normalizza = (t: string) =>
  t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export default function DataPanel() {
  const { giocatori, caricaGiocatori, salvato, dispatch, stato } = useFanta();
  const [avvisi, setAvvisi] = useState<string[]>([]);
  const [errore, setErrore] = useState("");
  const [ricognizione, setRicognizione] = useState<Ricognizione | null>(null);
  const [inCorso, setInCorso] = useState("");
  const [testoPagina, setTestoPagina] = useState("");
  const [urlFormazioni, setUrlFormazioni] = useState("");

  async function importaListone(file: File) {
    setErrore("");
    setAvvisi([]);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const foglio = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(foglio, {
        header: 1,
        blankrows: false,
      });
      const esito = parseListone(rows);
      caricaGiocatori(esito.giocatori);
      setAvvisi([`${esito.giocatori.length} giocatori importati.`, ...esito.avvisi]);
    } catch (e) {
      setErrore(e instanceof Error ? e.message : "File non leggibile.");
    }
  }

  /**
   * Le statistiche arrivano da un file per stagione. Si importano una alla
   * volta e si sommano: due o tre stagioni danno un quadro molto più solido
   * di una sola, dove un infortunio o un cambio di squadra falsa tutto.
   */
  async function importaStatistiche(files: FileList) {
    setErrore("");
    setAvvisi([]);
    const messaggi: string[] = [];
    // dal più vecchio al più recente, così l'ordine delle stagioni è naturale
    const ordinati = [...files].sort((a, b) => a.name.localeCompare(b.name));
    for (const file of ordinati) {
      try {
        await unFile(file, messaggi);
      } catch (e) {
        messaggi.push(
          `${file.name}: ${e instanceof Error ? e.message : "non leggibile"}`
        );
      }
    }
    setAvvisi(messaggi);
  }

  async function unFile(file: File, messaggi: string[]) {
    {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const foglio = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(foglio, {
        header: 1,
        blankrows: false,
      });
      const stagione = stagioneDaNomeFile(file.name);
      const esito = parseStatistiche(rows, stagione);

      // si aggancia per id, e per nome quando l'id non combacia
      const perGiocatore: Record<number, StatStagione[]> = {};
      let perId = 0;
      let perNome = 0;
      let mancanti = 0;
      const normNome = (t: string) =>
        t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.\-_]/g, "").toLowerCase().trim();

      for (const g of giocatori) {
        const daId = esito.perId[g.id];
        const daNome = esito.perNome[normNome(g.nome)];
        if (daId) {
          perGiocatore[g.id] = [daId];
          perId++;
        } else if (daNome) {
          perGiocatore[g.id] = [daNome];
          perNome++;
        } else {
          mancanti++;
        }
      }

      dispatch({ tipo: "statistiche", dati: perGiocatore });

      const medie = Object.entries(esito.baseline)
        .sort()
        .map(([r, v]) => `${r} ${v.toFixed(2)}`)
        .join(", ");
      messaggi.push(
        `Stagione ${stagione}: ${perId + perNome} giocatori del listone agganciati` +
          (perNome ? `, di cui ${perNome} per nome` : "") +
          (mancanti ? `. ${mancanti} senza dati quell'anno` : "") +
          (medie ? `. Fantamedia mediana per ruolo: ${medie}` : "")
      );
      messaggi.push(...esito.avvisi);
    }
  }

  async function ripristina(file: File) {
    setErrore("");
    try {
      const testo = await file.text();
      const dati = JSON.parse(testo) as StatoSalvato & { giocatori?: never[] };
      if (dati.giocatori?.length) caricaGiocatori(dati.giocatori);
      dispatch({
        tipo: "carica",
        stato: {
          config: dati.config,
          eventi: dati.eventi ?? [],
          schede: dati.schede ?? {},
          versione: 1,
        },
      });
      setAvvisi(["Asta ripristinata dal backup."]);
    } catch {
      setErrore("Backup non valido.");
    }
  }

  /**
   * Unica fonte: Fantacalcio.it, la stessa che usa la tua lega.
   * Gli indisponibili si scaricano; i rigoristi vanno incollati, perché quella
   * pagina il browser la compila dopo il caricamento e un server vede il vuoto.
   */
  async function raccogli(
    tipo: "infortuni" | "rigoristi" | "formazioni",
    da: "fantacalcio" | "incollato"
  ) {
    setErrore("");
    setAvvisi([]);
    setInCorso(`${da}-${tipo}`);
    try {
      const r = await fetch("/api/importa-fantacalcio", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tipo,
          testo: da === "incollato" ? testoPagina : undefined,
          url: tipo === "formazioni" && urlFormazioni ? urlFormazioni : undefined,
        }),
      });
      const dati = await r.json();
      if (dati.errore) {
        setErrore(dati.errore);
        return;
      }
      setRicognizione((prec) => ({
        categorie: [
          ...new Set([...(prec?.categorie ?? []), tipo]),
        ] as ("infortuni" | "rigoristi" | "formazioni")[],
        aggiornatoAl: dati.aggiornatoAl || prec?.aggiornatoAl,
        avviso: dati.avviso,
        fonti: [...(prec?.fonti ?? []), ...(dati.fonti ?? [])],
        infortunati:
          tipo === "infortuni" ? dati.infortunati ?? [] : prec?.infortunati ?? [],
        rigoristi:
          tipo === "rigoristi" ? dati.rigoristi ?? [] : prec?.rigoristi ?? [],
        formazioni:
          tipo === "formazioni" ? dati.formazioni ?? [] : prec?.formazioni ?? [],
      }));
    } catch {
      setErrore("Chiamata fallita. Controlla la connessione.");
    } finally {
      setInCorso("");
    }
  }

  /**
   * Applica in blocco, azzerando prima le sole categorie appena raccolte.
   *
   * L'azzeramento è la parte importante: se importi due volte a distanza di
   * giorni senza ripulire, chi è nel frattempo rientrato resta marcato KO per
   * sempre e tu lo scarti all'asta per un infortunio che non esiste più.
   * Ma si azzera solo ciò che si sta sostituendo: caricare i rigoristi non
   * deve cancellare gli infortuni.
   */
  function applicaRicognizione() {
    if (!ricognizione) return;
    const nonTrovati: string[] = [];

    const aggancia = (nome: string, squadra?: string) => {
      const cerca = normalizza(nome);
      let trovati = giocatori.filter((g) => normalizza(g.nome).includes(cerca));
      // l'omonimia si scioglie con la squadra, quando la fonte la fornisce
      if (trovati.length > 1 && squadra) {
        const perSquadra = trovati.filter((g) =>
          normalizza(g.squadra).startsWith(normalizza(squadra).slice(0, 3))
        );
        if (perSquadra.length) trovati = perSquadra;
      }
      return trovati;
    };

    const raccolte: Record<number, SchedaPersonale> = {};
    const prendi = (id: number): SchedaPersonale =>
      (raccolte[id] ??= { ...(salvato.schede[id] ?? { fascia: 2 }), giocatoreId: id });

    let ko = 0;
    for (const v of ricognizione.infortunati) {
      const trovati = aggancia(v.nome, v.squadra);
      if (!trovati.length) {
        nonTrovati.push(v.nome);
        continue;
      }
      for (const g of trovati) {
        const sc = prendi(g.id);
        sc.infortunato = true;
        sc.rientro = [v.problema, v.rientro].filter(Boolean).join(" · ");
        ko++;
      }
    }

    /**
     * Titolarità. Il confronto è per squadra: un cognome comune come "Rodriguez"
     * esiste in più club, e cercarlo nel listone intero lo assegnerebbe a caso.
     * Chi non compare né tra i titolari né nei ballottaggi della sua squadra
     * viene marcato "fuori": è un'informazione, non un errore.
     */
    let tit = 0;
    for (const f of ricognizione.formazioni) {
      const rosa = giocatori.filter((g) =>
        normalizza(g.squadra).startsWith(normalizza(f.squadra).slice(0, 4))
      );
      if (!rosa.length) {
        nonTrovati.push(f.squadra);
        continue;
      }
      const titolari = (f.titolari ?? []).map(normalizza);
      const ballo = new Map(
        (f.ballottaggi ?? []).map((b) => [normalizza(b.nome), b.contende ?? ""])
      );

      for (const g of rosa) {
        const n = normalizza(g.nome);
        const combacia = (elenco: string[]) =>
          elenco.some((x) => n.includes(x) || x.includes(n));
        const inBallo = [...ballo.keys()].find((x) => n.includes(x) || x.includes(n));

        const sc = prendi(g.id);
        sc.modulo = f.modulo;
        if (inBallo) {
          sc.titolarita = "ballottaggio";
          sc.contende = ballo.get(inBallo) || undefined;
        } else if (combacia(titolari)) {
          sc.titolarita = "titolare";
          sc.contende = undefined;
        } else {
          sc.titolarita = "fuori";
          sc.contende = undefined;
        }
        tit++;
      }
    }

    let rig = 0;
    for (const v of ricognizione.rigoristi) {
      const trovati = aggancia(v.nome, v.squadra);
      if (!trovati.length) {
        nonTrovati.push(v.nome);
        continue;
      }
      const pos = v.posizione ?? 1;
      for (const g of trovati) {
        const sc = prendi(g.id);
        if (v.specialita === "piazzati") {
          if (pos === 1) sc.piazzati = true;
        } else {
          sc.ordineRigori = Math.min(sc.ordineRigori ?? 9, pos);
          if (pos === 1) sc.rigorista = true;
        }
        rig++;
      }
    }

    dispatch({
      tipo: "schede",
      azzera: ricognizione.categorie,
      schede: Object.values(raccolte),
    });

    const cosa = ricognizione.categorie
      .map((c) =>
        c === "infortuni" ? "infortunati" : c === "formazioni" ? "formazioni" : "rigoristi"
      )
      .join(", ");
    const parti: string[] = [];
    if (ko) parti.push(`${ko} infortunati`);
    if (rig) parti.push(`${rig} voci su rigori e piazzati`);
    if (tit) parti.push(`${tit} giocatori con titolarità aggiornata`);
    const esito = [
      `Azzerati e ricaricati: ${cosa}. ${parti.join(", ") || "nessun dato applicato"}.`,
    ];
    if (nonTrovati.length) {
      esito.push(`Nomi non agganciati al listone: ${[...new Set(nonTrovati)].join(", ")}.`);
    }
    setAvvisi(esito);
    setRicognizione(null);
  }

  /** Riempie le rose avversarie per far vedere l'app a metà asta. */
  function simula(quante: number) {
    if (giocatori.length === 0) {
      setErrore("Carica prima il listone.");
      return;
    }
    const nuovi = simulaChiamate(
      salvato.config,
      giocatori,
      salvato.eventi,
      quante
    );
    dispatch({ tipo: "aggiudicaMolte", eventi: nuovi });
    setAvvisi([
      `${nuovi.length} chiamate simulate. Vai su Asta per vedere come sono cambiati i tuoi tetti.`,
    ]);
  }

  /** Cancella una categoria senza importare niente, se qualcosa è andato storto. */
  function azzera(categoria: "infortuni" | "rigoristi" | "formazioni") {
    dispatch({ tipo: "schede", azzera: [categoria], schede: [] });
    setRicognizione(null);
    setAvvisi([
      categoria === "infortuni"
        ? "Tutti i segni di infortunio rimossi."
        : categoria === "formazioni"
        ? "Titolarità rimossa da tutti i giocatori."
        : "Tutti i segni su rigoristi e piazzati rimossi.",
    ]);
  }

  return (
    <div className="scheda">
      <div className="scheda-testa">
        <span className="occhiello">Dati</span>
        <span className="occhiello">{giocatori.length} giocatori in memoria</span>
      </div>
      <div className="scheda-corpo">
        <h3 style={{ margin: "0 0 6px" }}>Listone</h3>
        <p className="nota" style={{ marginTop: 0 }}>
          Scarica le quotazioni ufficiali in Excel da{" "}
          <a href="https://www.fantacalcio.it/quotazioni-fantacalcio" target="_blank" rel="noreferrer">
            fantacalcio.it/quotazioni-fantacalcio
          </a>{" "}
          senza applicare filtri, e caricalo qui. Le colonne
          vengono riconosciute per nome: se la struttura cambia, te lo dico invece
          di importare dati sbagliati in silenzio.
        </p>
        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={(e) => e.target.files?.[0] && importaListone(e.target.files[0])}
        />

        <hr style={{ border: 0, borderTop: "1px solid var(--linea)", margin: "18px 0" }} />

        <h3 style={{ margin: "0 0 6px" }}>Statistiche delle stagioni passate</h3>
        <p className="nota" style={{ marginTop: 0 }}>
          Da{" "}
          <a href="https://www.fantacalcio.it/statistiche-serie-a" target="_blank" rel="noreferrer">
            fantacalcio.it/statistiche-serie-a
          </a>{" "}
          esporta i file in Excel e caricali qui: puoi selezionarli tutti insieme. Con due o tre stagioni
          il quadro è molto più solido, perché una sola risente troppo di un
          infortunio o di un cambio di squadra. Vengono tenuti solo i giocatori
          presenti nel tuo listone.
        </p>
        <p className="nota">
          Servono a rispondere alla domanda che i prezzi da soli non toccano:
          non quanto costa un giocatore, ma quanto rende. Ogni giocatore viene
          confrontato con la media del suo ruolo in quella stagione, non con un
          6 uguale per tutti: i portieri stanno intorno a 5,05 di fantamedia
          perché i gol subiti pesano come malus, e con un pareggio fisso
          risulterebbero tutti in perdita.
        </p>
        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          multiple
          onChange={(e) =>
            e.target.files?.length && importaStatistiche(e.target.files)
          }
        />
        {Object.keys(salvato.statistiche ?? {}).length > 0 && (
          <p className="nota" style={{ marginTop: 8 }}>
            In memoria: {Object.keys(salvato.statistiche ?? {}).length} giocatori
            con storico.{" "}
            <button
              className="minore"
              style={{ padding: "3px 8px" }}
              onClick={() => {
                dispatch({ tipo: "azzeraStatistiche" });
                setAvvisi(["Statistiche cancellate."]);
              }}
            >
              Azzera
            </button>
          </p>
        )}

        <hr style={{ border: 0, borderTop: "1px solid var(--linea)", margin: "18px 0" }} />

        {senzaServer() ? (
          <>
            <h3 style={{ margin: "0 0 6px" }}>Infortunati e rigoristi</h3>
            <p className="nota" style={{ marginTop: 0 }}>
              Stai usando FantaPilot come file singolo, senza server: le
              importazioni da Fantacalcio.it non sono disponibili qui perché
              richiedono una chiamata di rete che solo un server può fare.
              Preparale prima, dalla versione completa, ed esporta l&apos;asta:
              ripristinando quel file qui sotto ritrovi infortuni e rigoristi
              già applicati.
            </p>
          </>
        ) : (
        <>
        <h3 style={{ margin: "0 0 6px" }}>Infortunati e rigoristi</h3>
        <p className="nota" style={{ marginTop: 0 }}>
          Nessuno dei due dati sta nel listone: arrivano da{" "}
          <a href="https://www.fantacalcio.it/indisponibili-serie-a" target="_blank" rel="noreferrer">
            indisponibili-serie-a
          </a>{" "}
          e{" "}
          <a href="https://www.fantacalcio.it/rigoristi-serie-a" target="_blank" rel="noreferrer">
            rigoristi-serie-a
          </a>
          . I primi si scaricano da soli, i secondi vanno incollati. I risultati si sommano, e prima di applicare
          qualcosa ti mostro sempre cosa ho trovato.
        </p>
        <div className="occhiello" style={{ marginTop: 10 }}>
          Da Fantacalcio.it
        </div>
        <p className="nota" style={{ marginTop: 4 }}>
          Le probabili formazioni dicono chi è titolare, chi è in ballottaggio e
          chi resta fuori: è il dato che spiega meglio di ogni altro quanto un
          giocatore renderà, perché all&apos;asta si pagano soprattutto le
          presenze. L&apos;articolo cambia indirizzo ogni stagione: se non lo
          trova più, incolla qui sotto quello aggiornato.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
          <button
            className="azione"
            onClick={() => raccogli("infortuni", "fantacalcio")}
            disabled={!!inCorso}
          >
            {inCorso === "fantacalcio-infortuni" ? "Scarico…" : "Indisponibili"}
          </button>
          <button
            className="azione"
            onClick={() => raccogli("rigoristi", "fantacalcio")}
            disabled={!!inCorso}
          >
            {inCorso === "fantacalcio-rigoristi" ? "Scarico…" : "Rigoristi"}
          </button>
          <button
            className="azione"
            onClick={() => raccogli("formazioni", "fantacalcio")}
            disabled={!!inCorso}
          >
            {inCorso === "fantacalcio-formazioni" ? "Scarico…" : "Formazioni"}
          </button>
        </div>
        <input
          type="text"
          value={urlFormazioni}
          placeholder="Indirizzo dell'articolo formazioni, se diverso da quello predefinito"
          onChange={(e) => setUrlFormazioni(e.target.value)}
          style={{ width: "100%", marginTop: 8 }}
        />

        <div className="occhiello" style={{ marginTop: 16 }}>
          Incolla il testo di una pagina
        </div>
        <p className="nota" style={{ marginTop: 4 }}>
          I rigoristi vengono caricati dal browser dopo l&apos;apertura della
          pagina, quindi scaricandola dal server si ottiene solo un segnaposto
          vuoto. Apri{" "}
          <a
            href="https://www.fantacalcio.it/rigoristi-serie-a"
            target="_blank"
            rel="noreferrer"
          >
            la pagina dei rigoristi
          </a>
          , seleziona tutto con ⌘A, copia con ⌘C e incolla qui sotto.
        </p>
        <textarea
          value={testoPagina}
          onChange={(e) => setTestoPagina(e.target.value)}
          rows={4}
          placeholder="Incolla qui il contenuto della pagina…"
          style={{
            width: "100%",
            border: "1px solid var(--linea)",
            borderRadius: "var(--r)",
            padding: 9,
            font: "inherit",
            resize: "vertical",
          }}
        />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
          <button
            className="azione"
            onClick={() => raccogli("rigoristi", "incollato")}
            disabled={!!inCorso || testoPagina.trim().length < 40}
          >
            {inCorso === "incollato-rigoristi" ? "Leggo…" : "Leggi rigoristi"}
          </button>
          <button
            className="minore"
            onClick={() => raccogli("infortuni", "incollato")}
            disabled={!!inCorso || testoPagina.trim().length < 40}
          >
            {inCorso === "incollato-infortuni" ? "Leggo…" : "Leggi infortunati"}
          </button>
        </div>


        {ricognizione && (
          <div
            style={{
              marginTop: 12,
              border: "1px solid var(--linea)",
              borderRadius: "var(--r)",
              padding: 12,
            }}
          >
            <div className="occhiello">
              Trovato {ricognizione.aggiornatoAl ? `· ${ricognizione.aggiornatoAl}` : ""}
            </div>
            {ricognizione.avviso && (
              <p className="nota" style={{ marginTop: 6, color: "var(--ambra)" }}>
                {ricognizione.avviso}
              </p>
            )}
            <p className="nota" style={{ marginTop: 6 }}>
              <strong>{ricognizione.infortunati.length}</strong> infortunati:{" "}
              {ricognizione.infortunati
                .map((v) => `${v.nome}${v.rientro ? ` (${v.rientro})` : ""}`)
                .join(", ") || "nessuno"}
            </p>
            {ricognizione.formazioni?.length > 0 && (
              <p className="nota">
                <strong>{ricognizione.formazioni.length}</strong> formazioni:{" "}
                {ricognizione.formazioni
                  .map((f) => `${f.squadra} (${f.modulo ?? "?"})`)
                  .join(", ")}
              </p>
            )}
            <p className="nota">
              <strong>{ricognizione.rigoristi.length}</strong> voci su rigori e
              piazzati:{" "}
              {ricognizione.rigoristi
                .filter((v) => v.specialita !== "piazzati" && (v.posizione ?? 1) === 1)
                .map((v) => v.nome)
                .join(", ") || "nessun primo rigorista"}
            </p>
            {!!ricognizione.fonti?.length && (
              <p className="nota">Fonti: {ricognizione.fonti.join(" · ")}</p>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button className="azione" onClick={applicaRicognizione}>
                Azzera e applica
              </button>
              <button className="minore" onClick={() => setRicognizione(null)}>
                Scarta
              </button>
            </div>
            <p className="nota" style={{ marginTop: 8, marginBottom: 0 }}>
              Dai un&apos;occhiata prima di applicare: i nomi vengono
              interpretati da una pagina web e qualche imprecisione è possibile.
            </p>
          </div>
        )}

        <hr style={{ border: 0, borderTop: "1px solid var(--linea)", margin: "18px 0" }} />

        </>
        )}

        <hr style={{ border: 0, borderTop: "1px solid var(--linea)", margin: "18px 0" }} />

        <h3 style={{ margin: "0 0 6px" }}>Prova d&apos;asta</h3>
        <p className="nota" style={{ marginTop: 0 }}>
          Riempie le rose degli avversari con chiamate plausibili, usando gli
          stessi prezzi del motore. La tua squadra non compra mai: quelle
          decisioni restano tue. Servono a vedere come cambiano i tuoi tetti
          quando la cassa degli altri si svuota. Sono aggiudicazioni vere:
          cancellale con <em>Azzera l&apos;asta</em> qui sotto prima di
          cominciare quella vera.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {[10, 30, 80].map((n) => (
            <button key={n} className="minore" onClick={() => simula(n)}>
              Simula {n} chiamate
            </button>
          ))}
        </div>

        <hr style={{ border: 0, borderTop: "1px solid var(--linea)", margin: "18px 0" }} />

        <div className="occhiello" style={{ marginTop: 4 }}>
          Se qualcosa è andato storto
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
          <button className="minore" onClick={() => azzera("infortuni")}>
            Azzera infortunati
          </button>
          <button className="minore" onClick={() => azzera("rigoristi")}>
            Azzera rigoristi
          </button>
          <button className="minore" onClick={() => azzera("formazioni")}>
            Azzera titolarità
          </button>
        </div>

        <hr style={{ border: 0, borderTop: "1px solid var(--linea)", margin: "18px 0" }} />

        <h3 style={{ margin: "0 0 6px" }}>Esporta le rose</h3>
        <p className="nota" style={{ marginTop: 0 }}>
          Un file Excel con tre fogli: le rose affiancate come si leggono a
          colpo d&apos;occhio, una riga per ogni aggiudicazione da rielaborare,
          e il conto della serata squadra per squadra. Serve a fine asta per
          ricopiare la rosa nel gestionale della lega senza trascrivere a mano
          a mezzanotte.
        </p>
        <button
          className="azione"
          disabled={salvato.eventi.length === 0}
          onClick={() => esportaRose(salvato, stato, salvato.config)}
        >
          {salvato.eventi.length === 0
            ? "Nessuna aggiudicazione da esportare"
            : `Scarica Excel (${salvato.eventi.length} aggiudicazioni)`}
        </button>

        <hr style={{ border: 0, borderTop: "1px solid var(--linea)", margin: "18px 0" }} />

        <h3 style={{ margin: "0 0 6px" }}>Backup</h3>
        <p className="nota" style={{ marginTop: 0 }}>
          Tutto è salvato nel browser di questo portatile. A metà asta esporta
          comunque: dieci secondi che ti coprono da una chiusura accidentale.
        </p>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button
            className="minore"
            onClick={() => esportaBackup(salvato, giocatori)}
          >
            Esporta asta
          </button>
          <input
            type="file"
            accept=".json"
            onChange={(e) => e.target.files?.[0] && ripristina(e.target.files[0])}
          />
        </div>

        <hr style={{ border: 0, borderTop: "1px solid var(--linea)", margin: "18px 0" }} />

        <button
          className="minore"
          style={{ color: "var(--rosso)", borderColor: "#eab4ad" }}
          onClick={() => {
            if (confirm("Cancella tutte le aggiudicazioni. La lega e il listone restano. Procedo?"))
              dispatch({ tipo: "azzeraAsta" });
          }}
        >
          Azzera l&apos;asta
        </button>

        <hr style={{ border: 0, borderTop: "1px solid var(--linea)", margin: "18px 0" }} />

        <p className="nota" style={{ marginBottom: 0 }}>
          <strong>Avvertenza.</strong> FantaPilot non è affiliato a
          Fantacalcio.it né alla Lega Serie A, e non ridistribuisce dati: i file
          li scarichi tu dalle rispettive fonti e restano sul tuo computer.
          Quotazioni, statistiche, infortuni e rigoristi appartengono a chi li
          pubblica, e il loro uso resta soggetto alle condizioni di quei siti.
          I numeri e i consigli che leggi qui sono stime: nessuna garanzia sul
          risultato della tua asta.
        </p>

        {errore && (
          <div className="verdetto v-stop" style={{ marginTop: 14 }}>
            <span className="titolo">Errore</span>
            <span className="testo">{errore}</span>
          </div>
        )}
        {avvisi.length > 0 && (
          <ul className="nota" style={{ marginTop: 14 }}>
            {avvisi.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

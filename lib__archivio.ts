/**
 * Dove FantaPilot tiene l'asta.
 *
 * Normalmente è `localStorage`: sopravvive alla chiusura del browser e a un
 * riavvio del computer. Ma quando il file HTML viene aperto con un doppio clic
 * — indirizzo che comincia con file:// — alcuni browser considerano la pagina
 * priva di origine e negano l'accesso allo spazio locale. Safari lo fa sempre.
 *
 * Qui la cosa non viene nascosta: si prova a scrivere davvero, e se il browser
 * rifiuta si passa a una memoria volatile che vive quanto la scheda. L'app
 * continua a funzionare identica, ma lo dice chiaramente, perché in quel caso
 * l'esportazione del backup non è più una precauzione: è l'unico modo di non
 * perdere l'asta.
 */

const volatile = new Map<string, string>();
let permanente: Storage | null = null;
let verificato = false;

function verifica(): void {
  if (verificato) return;
  verificato = true;
  try {
    const prova = "fantapilot:prova";
    window.localStorage.setItem(prova, "1");
    window.localStorage.removeItem(prova);
    permanente = window.localStorage;
  } catch {
    // spazio negato: si resta in memoria volatile
    permanente = null;
  }
}

/** true se i dati sopravvivono alla chiusura della scheda. */
export function archiviazioneStabile(): boolean {
  if (typeof window === "undefined") return true;
  verifica();
  return permanente !== null;
}

export function leggi(chiave: string): string | null {
  if (typeof window === "undefined") return null;
  verifica();
  try {
    return permanente ? permanente.getItem(chiave) : volatile.get(chiave) ?? null;
  } catch {
    return volatile.get(chiave) ?? null;
  }
}

export function scrivi(chiave: string, valore: string): void {
  if (typeof window === "undefined") return;
  verifica();
  try {
    if (permanente) permanente.setItem(chiave, valore);
    else volatile.set(chiave, valore);
  } catch {
    // spazio esaurito o revocato a metà strada: l'asta prosegue in memoria
    permanente = null;
    volatile.set(chiave, valore);
  }
}

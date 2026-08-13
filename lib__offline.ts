/**
 * Distingue le due vite di FantaPilot.
 *
 * Con un server dietro (npm run dev, oppure Vercel) esistono le route API:
 * assistente e importazione da Fantacalcio.it funzionano.
 *
 * Aperto come file singolo con un doppio clic, invece, non c'è nessun server
 * a cui chiedere: quelle due funzioni vengono nascoste invece di mostrarti
 * pulsanti che darebbero errore. Tutto il resto — prezzi, tetti, avversari,
 * griglia portieri, simulatore — è calcolato nel browser e funziona identico
 * senza rete.
 */
export function senzaServer(): boolean {
  if (typeof window === "undefined") return false;
  return window.location.protocol === "file:";
}

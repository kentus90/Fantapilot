import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Chiude tutto il sito dietro utente e password.
 *
 * Serve perché sul piano gratuito di Vercel il dominio di produzione resta
 * pubblico: la protezione della piattaforma copre solo le anteprime. Questo
 * controllo gira prima di qualsiasi pagina, quindi nessuno vede né l'asta né
 * l'assistente né consuma i tuoi crediti API.
 *
 * In locale le due variabili non esistono e il cancello resta aperto: nessuna
 * password da digitare mentre sviluppi, e comunque l'app risponde solo al tuo
 * computer.
 */

function ugualiATempoCostante(a: string, b: string): boolean {
  // Confrontare con === esce al primo carattere diverso, e la differenza di
  // tempo racconta quanti caratteri erano giusti. Qui si guarda sempre tutto.
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function middleware(req: NextRequest) {
  const utente = process.env.FANTAPILOT_UTENTE;
  const password = process.env.FANTAPILOT_PASSWORD;

  if (!utente || !password) return NextResponse.next();

  const autorizzazione = req.headers.get("authorization");
  if (autorizzazione?.startsWith("Basic ")) {
    try {
      const decodificato = atob(autorizzazione.slice(6));
      const separatore = decodificato.indexOf(":");
      const u = decodificato.slice(0, separatore);
      const p = decodificato.slice(separatore + 1);
      if (ugualiATempoCostante(u, utente) && ugualiATempoCostante(p, password)) {
        return NextResponse.next();
      }
    } catch {
      // intestazione malformata: cade nel rifiuto qui sotto
    }
  }

  return new NextResponse("Accesso riservato.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="FantaPilot", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

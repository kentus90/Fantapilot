import { readdirSync, mkdirSync, renameSync, existsSync } from "node:fs";
import { dirname } from "node:path";

/**
 * Rimette i file nelle loro cartelle.
 *
 * GitHub da browser mobile carica file singoli, non cartelle: il progetto
 * viaggia quindi con i percorsi codificati nel nome (app__page.tsx) e questo
 * script li ripristina prima della compilazione. Gira una volta sola, su
 * Vercel, ed è la prima cosa che accade a ogni build.
 */
let spostati = 0;
for (const nome of readdirSync(".")) {
  if (!nome.includes("__")) continue;
  const percorso = nome.split("__").join("/");
  if (existsSync(percorso)) continue;
  mkdirSync(dirname(percorso), { recursive: true });
  renameSync(nome, percorso);
  spostati++;
}
console.log(
  spostati === 0
    ? "Struttura già a posto."
    : `${spostati} file rimessi nelle cartelle.`
);

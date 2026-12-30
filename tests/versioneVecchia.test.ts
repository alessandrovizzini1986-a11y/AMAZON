import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { eVersioneVecchia, puoRicaricare, PAUSA_RICARICA_MS } from "@/lib/erroreClient";

/**
 * Titolare 18/12/2026, codice E1812-L8JT: dopo quattro pubblicazioni in un giorno la pagina di accesso rimasta aperta
 * sul telefono non faceva più entrare («Si è verificato un errore»). Il pulsante era una server action, e il suo codice
 * interno cambia a ogni pubblicazione.
 */
describe("pagine rimaste alla versione vecchia", () => {
  it("riconosce il pulsante che il sito nuovo non ha più", () => {
    const e = new Error('Server Action "60a9904624897ac1cb74d4f727506948878f7079c8" was not found on the server. \nRead more: https://nextjs.org/docs/messages/failed-to-find-server-action');
    e.name = "UnrecognizedActionError";
    expect(eVersioneVecchia(e)).toBe(true);
    expect(eVersioneVecchia(new Error('Server Action "abc" was not found on the server.'))).toBe(true);
  });

  it("riconosce i pezzi di programma che non ci sono più", () => {
    const e = new Error("Loading chunk 1255 failed."); e.name = "ChunkLoadError";
    expect(eVersioneVecchia(e)).toBe(true);
    expect(eVersioneVecchia(new Error("Failed to fetch dynamically imported module: https://sito/_next/x.js"))).toBe(true);
  });

  it("un errore qualsiasi non fa ricaricare la pagina", () => {
    expect(eVersioneVecchia(new Error("Cannot read properties of undefined (reading 'map')"))).toBe(false);
    expect(eVersioneVecchia(new Error("An error occurred in the Server Components render."))).toBe(false);
    expect(eVersioneVecchia("testo")).toBe(false);
  });

  it("ricarica da soli una volta, non in giro: di nuovo solo dopo la pausa", () => {
    const adesso = 1_800_000_000_000;
    expect(puoRicaricare(null, adesso)).toBe(true);
    expect(puoRicaricare(adesso - 5_000, adesso)).toBe(false);
    expect(puoRicaricare(adesso - PAUSA_RICARICA_MS - 1, adesso)).toBe(true);
    expect(puoRicaricare(Number.NaN, adesso)).toBe(true);
  });
});

describe("l'accesso non dipende dalla versione del sito", () => {
  const pagina = readFileSync("src/app/login/page.tsx", "utf8");

  it("la pagina di accesso non usa server action: manda le credenziali a un indirizzo fisso", () => {
    expect(pagina).not.toMatch(/from "\.\/actions"/);
    expect(pagina).not.toMatch(/useActionState|useFormState/);
    expect(pagina).toContain('fetch("/login/accedi"');
    // dopo l'accesso il sito si apre da capo (versione nuova), non con una navigazione interna
    expect(pagina).toMatch(/window\.location\.assign\(dopo === "giro-app" \? "\/giro-portale\?app=1" : dopo === "giro" \? "\/giro-portale" : dopo === "giro-q8-app" \? "\/giro-q8\?app=1" : dopo === "giro-q8" \? "\/giro-q8" : dopo === "giro-gls-app" \? "\/giro-bettermile\?app=1" : dopo === "giro-gls" \? "\/giro-bettermile" : "\/"\)/);
  });

  it("l'indirizzo fisso c'è, è sotto /login (pubblico per il middleware) e scrive l'accesso nel registro", () => {
    expect(existsSync("src/app/login/accedi/route.ts")).toBe(true);
    const rotta = readFileSync("src/app/login/accedi/route.ts", "utf8");
    expect(rotta).toMatch(/export async function POST/);
    expect(rotta).toContain("verifyCredentials");
    expect(rotta).toContain("createSession");
    expect(rotta).toContain('"auth.login"');
    expect(readFileSync("src/middleware.ts", "utf8")).toMatch(/PUBLIC_PATHS = \[\s*"\/login"/);
  });

  it("le pagine d'errore ricaricano da sole quando la pagina è vecchia", () => {
    for (const f of ["src/app/error.tsx", "src/app/(app)/error.tsx"]) {
      const s = readFileSync(f, "utf8");
      expect(s).toContain("ricaricaSeVersioneVecchia(error)");
      expect(s).toContain("eVersioneVecchia(error) ? window.location.reload() : reset()");
    }
  });
});

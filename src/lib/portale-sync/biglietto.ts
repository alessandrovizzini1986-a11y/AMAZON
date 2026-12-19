import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { SignJWT, jwtVerify } from "jose";
import type { SessionUser } from "@/lib/auth";

// Il giro dal telefono gira in un riquadro del sito dentro la pagina di Amazon. Lì il browser non manda il cookie di
// accesso (è il suo modo di proteggere chi è entrato in un sito: dentro la pagina di un altro sito il cookie resta a casa).
// Al posto del cookie il riquadro ha un «biglietto»: glielo dà una pagina del sito aperta per un attimo in una scheda
// sua, dove l'utente è già entrato. Il biglietto vale solo per le azioni del giro, dura poco, non sta in un cookie né in
// un indirizzo, e non apre nessuna pagina del sito.

const SCOPO = "giro-telefono";
/** Quanto dura un biglietto: un giro lungo sta ampiamente in due ore. */
export const DURATA_BIGLIETTO_ORE = 2;

/** Chiave di firma tutta sua: un biglietto messo al posto del cookie di accesso non viene riconosciuto (e viceversa). */
function chiave() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET non configurato (vedi .env.example)");
  return new TextEncoder().encode(`${s}:${SCOPO}`);
}

export async function creaBiglietto(userId: string): Promise<string> {
  return new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setAudience(SCOPO).setIssuedAt().setExpirationTime(`${DURATA_BIGLIETTO_ORE}h`).sign(chiave());
}

/** L'utente del biglietto, o null se è scaduto, scritto male o firmato con un'altra chiave. */
export async function leggiBiglietto(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, chiave(), { audience: SCOPO, algorithms: ["HS256"] });
    return typeof payload.sub === "string" && payload.sub ? payload.sub : null;
  } catch { return null; }
}

/** Chi sta facendo il giro dal telefono, durante una chiamata arrivata con il biglietto: lo legge `requireGiro`. */
export const utenteGiroTelefono = new AsyncLocalStorage<SessionUser>();

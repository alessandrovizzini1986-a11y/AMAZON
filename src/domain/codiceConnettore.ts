/** Codice d'accesso del connettore per Claude: forma, lettura dall'intestazione e confronto. Il sito ne tiene solo l'impronta. */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** 32 byte a caso (256 bit): non si indovina, quindi basta un'impronta semplice. */
export const creaCodice = () => `fdsp_${randomBytes(32).toString("base64url")}`;
export const improntaCodice = (codice: string) => createHash("sha256").update(codice).digest("hex");

/** Il codice da "Authorization: Bearer …"; null se non ha la forma giusta (così non si interroga il database per niente). */
export const codiceDaIntestazione = (v: string | null): string | null => /^Bearer +(fdsp_[A-Za-z0-9_-]{43})$/i.exec(v?.trim() ?? "")?.[1] ?? null;

export function codiceGiusto(codice: string | null, impronta: string | null | undefined): boolean {
  if (!codice || !impronta || !/^[0-9a-f]{64}$/.test(impronta)) return false;
  return timingSafeEqual(Buffer.from(improntaCodice(codice), "hex"), Buffer.from(impronta, "hex"));
}

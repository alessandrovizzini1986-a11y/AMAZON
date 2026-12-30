import type { Proposta } from "@/domain/gls/proposta";
import { euro, n } from "../sintesi";

/** Le frasi in testa alla proposta di tariffa. Pure, provate in tests/gls/proposta.test.ts. */
const circa = (x: number) => `circa ${euro(Math.round(Math.abs(x) / 100) * 100)}`;
/** «Gen–apr 2027» dentro una frase: «gen–apr 2027». */
const dentro = (x: string) => x[0].toLowerCase() + x.slice(1);

export function frasePrezzo(p: Proposta): string {
  const { spedizione: s, partenza: a } = p.prezzo, k = s.length - 1;
  return `Da ${euro(s[0], 2)} a spedizione si scende a ${euro(s[k], 2)}. In cambio ogni furgone passa da ${n(a[0])} a ${n(a[k])} spedizioni affidate.`;
}
/** Ci resta qualcosa? Un periodo alla volta: «sì» solo se resta in tutti. */
export function fraseResta(valori: readonly number[], periodi: readonly string[], come: string): string {
  const perde = periodi.flatMap((nome, i) => (valori[i] < 0 ? [`${circa(valori[i])} al mese in ${dentro(nome)}`.replace("in da ", "da ")] : []));
  if (!perde.length) return `Sì, ${come}: in ogni periodo ci resta qualcosa.`;
  return perde.length === valori.length ? `No, ${come}: mancano ${perde.join(", ")}.` : `Solo in parte, ${come}: mancano ${perde.join(" e ")}.`;
}
export const COPERTURA: Record<string, string> = { Contratto: "con l'aumento del contratto nazionale chiesto a GLS", Tutto: "con contratto e premio chiesti a GLS", Fissa: "con una percentuale fissa chiesta a GLS" };

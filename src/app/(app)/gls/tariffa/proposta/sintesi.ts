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
export const COPERTURA: Record<string, string> = { Giugno: "con lo scatto di giugno chiesto a GLS", Contratto: "con i due scatti del contratto chiesti a GLS", Tutto: "con contratto e premio chiesti a GLS", Fissa: "con una percentuale fissa chiesta a GLS" };
/** L'aumento è uno solo e parte dal 1° giugno: detto così non sembra che ce ne siano due. null = nel file c'è un'altra scelta. */
export function fraseAumento(p: Proposta): string | null {
  const { cosa, pct, tariffaSpedizione: t } = p.adeguamento;
  return cosa === "Giugno" ? `Dal 1° giugno 2027 la tariffa sale ${/^(1,|8|11,)/.test(n(pct[1] * 100, 1)) ? "dell'" : "del "}${n(pct[1] * 100, 1)}%, per lo scatto del contratto nazionale: a maggio resta ${euro(p.prezzo.spedizione[1], 2)}, da giugno è ${euro(t[1], 2)}.` : null;
}
/** Un numero scritto a mano, con la virgola o con il punto delle migliaia: «84.131», «23,5». null = non è un numero. */
export function leggiNumero(t: string): number | null {
  const x = t.replace(/[\s%€]/g, "");
  if (!/^\d{1,3}(\.\d{3})+(,\d+)?$|^\d+([.,]\d+)?$/.test(x)) return null;
  return Number(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x) ? x.replace(/\./g, "").replace(",", ".") : x.replace(",", "."));
}

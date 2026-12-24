import type { DebitoStation } from "@/lib/personale/debitoFerie";
import { sommaDi } from "@/domain/righeTotale";

type Saldi = Pick<DebitoStation, "persone" | "negativi" | "oggi" | "fineAnno" | "marzo">;

/** Il totale delle station di un appalto (Amazon e GLS non si sommano); un valore che manca a tutte resta mancante. */
export function totaleFerie(righe: Saldi[]): Saldi | null {
  if (!righe.length) return null;
  const valore = (f: (r: Saldi) => number | null) => (righe.some((r) => f(r) !== null) ? sommaDi(righe, f) : null);
  const saldi = (k: "oggi" | "fineAnno" | "marzo") => ({ rol: sommaDi(righe, (r) => r[k].rol), exfest: sommaDi(righe, (r) => r[k].exfest), valore: valore((r) => r[k].valore) });
  return {
    persone: sommaDi(righe, (r) => r.persone), negativi: sommaDi(righe, (r) => r.negativi),
    oggi: { ferie: sommaDi(righe, (r) => r.oggi.ferie), ...saldi("oggi") },
    fineAnno: { ferie: sommaDi(righe, (r) => r.fineAnno.ferie), ...saldi("fineAnno") },
    marzo: { persone: sommaDi(righe, (r) => r.marzo.persone), ...saldi("marzo") },
  };
}

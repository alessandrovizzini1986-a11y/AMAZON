import "server-only";
import { db } from "@/lib/db";
import { fineAnno, ultimiRatei, type Gruppo, type RateiCompleti } from "@/domain/personale/buste";
import { stimeSaldi } from "./confronto";
import { valoriAssenze } from "./ratei";
import { rolExfInScadenza } from "./rolExf";

/**
 * Ferie, ROL ed ex festività come debito dell'azienda (Buste paga → Ferie, ROL ed ex festività). Stessi conti di Buste paga →
 * Ferie e permessi: ultima busta di ogni SIC, stima del goduto con il tracking (`stimeSaldi`), proiezione al 31/12
 * (`fineAnno`) e valore di un giorno o di un'ora dall'anagrafica dei costi (`valoriAssenze`, solo SIC Amazon). Solo i
 * saldi positivi: chi è sotto zero non abbassa il debito degli altri. In più i ROL ed ex festività da smaltire entro il
 * 31 marzo (`rolExfInScadenza`).
 */
export type DebitoStation = {
  station: string; unita: "GG" | "ORE"; persone: number; busta: string; negativi: number;
  oggi: { ferie: number; rol: number; exfest: number; valore: number | null };
  fineAnno: { ferie: number; rol: number; exfest: number; valore: number | null };
  marzo: { persone: number; rol: number; exfest: number; valore: number | null };
};

export async function debitoFerie() {
  const tutti = (await db.personaleRateiPersona.findMany({ where: { gruppo: "SIC" } })).map((x) => ({ ...x, gruppo: x.gruppo as Gruppo, ferieUnita: x.ferieUnita as "GG" | "ORE" })) as RateiCompleti[];
  const ultime = ultimiRatei(tutti);
  const [stime, valori, marzo] = await Promise.all([stimeSaldi(ultime), valoriAssenze(ultime), rolExfInScadenza().catch(() => null)]);
  const fa = fineAnno(tutti, ultime, stime);
  const pos = (x: number | null | undefined) => Math.max(0, x ?? 0);
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const m = new Map<string, DebitoStation>();
  for (const u of ultime) {
    const k = `${u.station}|${u.gruppo}|${u.codice}`, f = fa[k], v = valori[k];
    const s = m.get(u.station) ?? { station: u.station, unita: u.ferieUnita, persone: 0, busta: u.mese, negativi: 0, oggi: { ferie: 0, rol: 0, exfest: 0, valore: null }, fineAnno: { ferie: 0, rol: 0, exfest: 0, valore: null }, marzo: { persone: 0, rol: 0, exfest: 0, valore: null } };
    const o = { ferie: pos(f?.ferie.oggi ?? u.ferieSaldo), rol: pos(f?.rol.oggi ?? u.rolSaldo), exfest: pos(f?.exfest.oggi ?? u.exfestSaldo) };
    const a = { ferie: pos(f?.ferie.fineAnno ?? o.ferie), rol: pos(f?.rol.fineAnno ?? o.rol), exfest: pos(f?.exfest.fineAnno ?? o.exfest) };
    s.persone++; if (u.mese > s.busta) s.busta = u.mese;
    if ((u.ferieSaldo ?? 0) < 0 || (u.rolSaldo ?? 0) < 0 || (u.exfestSaldo ?? 0) < 0) s.negativi++;
    s.oggi.ferie += o.ferie; s.oggi.rol += o.rol; s.oggi.exfest += o.exfest;
    s.fineAnno.ferie += a.ferie; s.fineAnno.rol += a.rol; s.fineAnno.exfest += a.exfest;
    if (v) {
      s.oggi.valore = (s.oggi.valore ?? 0) + o.ferie * v.ferieGg + o.rol * v.rolH + o.exfest * v.exfH;
      s.fineAnno.valore = (s.fineAnno.valore ?? 0) + a.ferie * v.ferieGg + a.rol * v.rolH + a.exfest * v.exfH;
    }
    m.set(u.station, s);
  }
  for (const p of marzo?.persone ?? []) {
    const s = m.get(p.station);
    if (!s) continue;
    s.marzo.persone++; s.marzo.rol += p.rol; s.marzo.exfest += p.exfest;
    if (p.valore !== null) s.marzo.valore = (s.marzo.valore ?? 0) + p.valore;
  }
  const stazioni = [...m.values()].map((s) => ({
    ...s,
    oggi: { ferie: r1(s.oggi.ferie), rol: r1(s.oggi.rol), exfest: r1(s.oggi.exfest), valore: s.oggi.valore === null ? null : Math.round(s.oggi.valore) },
    fineAnno: { ferie: r1(s.fineAnno.ferie), rol: r1(s.fineAnno.rol), exfest: r1(s.fineAnno.exfest), valore: s.fineAnno.valore === null ? null : Math.round(s.fineAnno.valore) },
    marzo: { persone: s.marzo.persone, rol: r1(s.marzo.rol), exfest: r1(s.marzo.exfest), valore: s.marzo.valore === null ? null : Math.round(s.marzo.valore) },
  })).sort((a, b) => (a.station === "GLS" ? 1 : b.station === "GLS" ? -1 : a.station.localeCompare(b.station)));
  return { stazioni, marzo };
}

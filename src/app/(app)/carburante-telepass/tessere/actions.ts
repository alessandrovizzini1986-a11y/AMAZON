"use server";

import { requireUser } from "@/lib/auth";
import { assertCan } from "@/lib/rbac";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { GIRI_DAL, correggiGiri, stationDelFoglio, type GiroGiornale } from "@/domain/carburante/giornale";

const km = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 2_000_000 ? v : null);
const carteDi = (pan: string[]) => db.cartaCarburante.findMany({ where: { pan: { in: [...new Set(pan)] } }, select: { pan: true, ds: true } });

/** Di che station è il foglio, dalle sue tessere: lo decide il sito, non chi carica. Serve all'anteprima. */
export async function stationDeiGiri(pan: string[]): Promise<{ station: string | null; conosciute: number; sue: number; giaFinoAl: string | null }> {
  assertCan(await requireUser(), "telepass.run");
  if (!Array.isArray(pan) || pan.length > 60000) return { station: null, conosciute: 0, sue: 0, giaFinoAl: null };
  const buoni = pan.filter((p) => typeof p === "string" && /^\d{15,20}$/.test(p)), s = stationDelFoglio(buoni, await carteDi(buoni));
  const gia = s.station ? (await db.giornaleGiro.aggregate({ where: { station: s.station }, _max: { giorno: true } }))._max.giorno : null;
  return { ...s, giaFinoAl: gia };
}

/**
 * Salva i giri letti nel browser dal foglio GDB: solo giorno, furgone, km, tessera, Telepass e ID dell'autista. Qui si
 * ricontrolla ogni riga. I giorni che il file copre, per quella station, si sostituiscono per intero.
 */
export async function salvaGiri(righe: GiroGiornale[]): Promise<{ ok: true; station: string; giri: number; da: string; a: string; /** errori di scrittura corretti */ tessereCorrette: number; targheCorrette: number } | { ok: false; errore: string }> {
  const user = await requireUser();
  assertCan(user, "telepass.run");
  if (!Array.isArray(righe) || !righe.length) return { ok: false, errore: "Nel file non c'è nessun giro da salvare." };
  if (righe.length > 60000) return { ok: false, errore: "Il file ha troppi giri." };
  const lette: GiroGiornale[] = [];
  for (const r of righe) {
    if (typeof r?.giorno !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.giorno) || r.giorno < GIRI_DAL || typeof r.targa !== "string" || !/^[A-Z]{2}\d{3}[A-Z]{2}$/.test(r.targa))
      return { ok: false, errore: "Nel file c'è un giro che non so leggere (giorno o targa): non ho salvato niente." };
    lette.push({ giorno: r.giorno, targa: r.targa, kmDa: km(r.kmDa), kmA: km(r.kmA), pan: typeof r.pan === "string" && /^\d{15,20}$/.test(r.pan) ? r.pan : "",
      telepass: typeof r.telepass === "string" && /^\d{6,12}$/.test(r.telepass) ? r.telepass : "", autista: typeof r.autista === "string" && /^[A-Z0-9]{1,20}$/i.test(r.autista) ? r.autista : "" });
  }
  const [carte, mezzi] = await Promise.all([db.cartaCarburante.findMany({ select: { pan: true } }), db.vehicle.findMany({ select: { targa: true }, distinct: ["targa"] })]);
  const giuste = correggiGiri(lette, { pan: carte.map((c) => c.pan), targhe: mezzi.map((m) => m.targa) }), buone = giuste.giri;
  const pan = buone.map((b) => b.pan).filter(Boolean), s = stationDelFoglio(pan, await carteDi(pan));
  if (!s.station) return { ok: false, errore: "Non capisco di che station è questo foglio: le tessere scritte non sono, per la maggior parte, di una station sola. Non ho salvato niente." };
  const station = s.station, giorni = buone.map((b) => b.giorno).sort(), da = giorni[0], a = giorni[giorni.length - 1], n = new Map<string, number>();
  const data = buone.map((b) => { const k = (n.get(b.giorno) ?? 0) + 1; n.set(b.giorno, k); return { ...b, station, n: k }; });
  await db.$transaction([db.giornaleGiro.deleteMany({ where: { station, giorno: { gte: da, lte: a } } }), db.giornaleGiro.createMany({ data })]);
  await audit({ userId: user.id, action: "giornale.giri", entity: "GiornaleGiro", meta: { station, giri: data.length, da, a, senzaTessera: data.filter((x) => !x.pan).length, tessereCorrette: giuste.pan, targheCorrette: giuste.targhe } });
  return { ok: true, station, giri: data.length, da, a, tessereCorrette: giuste.pan, targheCorrette: giuste.targhe };
}

import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { MAPPA, sqlTransporter, sqlUpsert, type TabellaPortale } from "@/domain/costoPacco/upsert";
import { validaLotto, type Lotto } from "./lotto";

/**
 * Salva un lotto del giro del portale (righe già lette con i mappers del kit) nelle tabelle del sito.
 * Regole ferme: mai cancellare per assenza (unica eccezione le rotte provvisorie di oggi, RottaLive), registro dei periodi
 * aggiornato per ogni periodo del lotto, niente PDF né cookie (validaLotto).
 */
const TABELLE: Record<string, TabellaPortale> = { stazione_giorno: "stazione_giorno", driver_giorno: "driver_giorno", rotte_giorno: "rotte_giorno" };
const GREZZE = new Set(["stazione_settimana", "driver_settimana", "qualita_stazione_settimana", "qualita_driver_settimana", "sicurezza_stazione_settimana"]);
const SENZA_NOMI = ["nome", "da_name", "daName", "driver_name"];

const testo = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const intero = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);

/** Riga del lotto → riga per l'upsert del Costo per pacco (stesse colonne del file dell'estrattore). */
export function rigaPerTabella(tab: TabellaPortale, r: Record<string, unknown>): (string | number | null)[] {
  return MAPPA[tab].colonne.map((c) => (c.tipo === "int" ? intero(r[c.file]) : testo(r[c.file]) || (c.db === "transporterId" ? null : "")));
}

/** Settimana Amazon 'AAAA-Www' di una riga settimanale (campi year/week del portale), altrimenti quella del lotto. */
const settimanaRiga = (r: Record<string, unknown>, ripiego: string) => {
  const anno = Number(r.year ?? r.anno), sett = Number(r.week ?? r.settimana_amazon);
  return anno > 2000 && sett > 0 ? `${anno}-W${String(sett).padStart(2, "0")}` : ripiego;
};

export async function salvaLotto(input: unknown): Promise<{ salvate: number }> {
  const errori = validaLotto(input);
  if (errori.length) throw new Error(`Lotto rifiutato: ${errori.join("; ")}`);
  const l = input as Lotto;
  const importId = `giro:${l.giroId}`;
  let salvate = 0;

  if (l.esito === "ok") {
    const tab = TABELLE[l.fonte];
    if (tab) {
      // doppioni della stessa chiave nello stesso lotto: vince l'ultima (un upsert non può toccare due volte la stessa riga)
      const iChiave = MAPPA[tab].chiave.map((k) => MAPPA[tab].colonne.findIndex((c) => c.db === k));
      const perChiave = new Map<string, (string | number | null)[]>();
      for (const r of l.righe) { const x = rigaPerTabella(tab, r); perChiave.set(iChiave.map((i) => x[i]).join("|"), x); }
      const righe = [...perChiave.values()];
      for (let i = 0; i < righe.length; i += 2000) {
        const s = sqlUpsert(tab, righe.slice(i, i + 2000), importId);
        await db.$queryRawUnsafe(s.text, ...s.params);
      }
      salvate = righe.length;
      if (tab === "driver_giorno") {
        // nomi dei driver come li scrive Amazon: solo in TransporterAmazon (pagine del titolare), come con l'estrattore
        const per = new Map<string, { nome: string; stazioni: Set<string>; primo: string; ultimo: string }>();
        for (const r of l.righe) {
          const id = testo(r.transporter_id), d = testo(r.data);
          if (!id) continue;
          const x = per.get(id) ?? { nome: testo(r.nome), stazioni: new Set<string>(), primo: d, ultimo: d };
          x.stazioni.add(testo(r.stazione)); if (d < x.primo) x.primo = d; if (d > x.ultimo) { x.ultimo = d; x.nome = testo(r.nome) || x.nome; }
          per.set(id, x);
        }
        if (per.size) {
          const s = sqlTransporter([...per].map(([transporterId, x]) => ({ transporterId, nome: x.nome.slice(0, 120), stazioni: [...x.stazioni], primoGiorno: x.primo, ultimoGiorno: x.ultimo })));
          await db.$executeRawUnsafe(s.text, ...s.params);
        }
      }
      // arrivate le rotte definitive di un giorno: le provvisorie di quel giorno non servono più
      if (tab === "rotte_giorno") await db.rottaLive.deleteMany({ where: { stazione: l.stazione, data: { in: l.periodi } } });
    } else if (l.fonte === "rotte_oggi") {
      const oggi = l.periodi[0];
      await db.$transaction([
        db.rottaLive.deleteMany({ where: { data: oggi, stazione: l.stazione } }),
        db.rottaLive.createMany({
          data: l.righe.filter((r) => testo(r.route_code)).map((r) => ({
            data: oggi, stazione: l.stazione, routeCode: testo(r.route_code), transporterId: testo(r.transporter_id), tipoServizio: testo(r.tipo_servizio),
            pacchiConsegnati: intero(r.pacchi_consegnati), pacchiRimanenti: intero(r.pacchi_rimanenti), stopTotali: intero(r.stop_totali), stopCompletati: intero(r.stop_completati), partenzaPianificata: testo(r.partenza_pianificata_utc) || null,
          })),
          skipDuplicates: true,
        }),
      ]);
      salvate = l.righe.length;
    } else if (GREZZE.has(l.fonte)) {
      // fonti non ancora in tabelle dedicate: JSON, senza i nomi dei driver (stanno in TransporterAmazon)
      for (const r of l.righe) {
        const dati = Object.fromEntries(Object.entries(r).filter(([k]) => !SENZA_NOMI.includes(k)));
        const chiave = testo(r.transporter_id) || "-";
        const periodo = settimanaRiga(r, l.periodi[0]);
        await db.portaleDatoGrezzo.upsert({
          where: { fonte_stazione_periodo_chiave: { fonte: l.fonte, stazione: l.stazione, periodo, chiave } },
          create: { fonte: l.fonte, stazione: l.stazione, periodo, chiave, dati: dati as object },
          update: { dati: dati as object },
        });
        salvate++;
      }
    } else {
      throw new Error(`Fonte non ancora gestita dal giro: ${l.fonte}`);
    }
  }

  // registro: un record per periodo; gli errori di fila si contano in "tentativi"
  for (const periodo of l.periodi) {
    const prima = await db.portaleSyncPeriodo.findUnique({ where: { fonte_stazione_periodo: { fonte: l.fonte, stazione: l.stazione, periodo } }, select: { esito: true, tentativi: true } });
    const tentativi = l.esito === "errore" ? (prima?.esito === "errore" ? prima.tentativi + 1 : 1) : 1;
    const dati = { esito: l.esito, righe: l.righe.filter((r) => !r.data || r.data === periodo).length, errore: l.errore?.slice(0, 500) ?? null, giroId: l.giroId, tentativi };
    // un errore non cancella un periodo già scaricato bene: resta ok, si annota solo l'errore
    if (l.esito === "errore" && prima && prima.esito !== "errore") {
      await db.portaleSyncPeriodo.update({ where: { fonte_stazione_periodo: { fonte: l.fonte, stazione: l.stazione, periodo } }, data: { errore: dati.errore, giroId: l.giroId } });
    } else {
      await db.portaleSyncPeriodo.upsert({ where: { fonte_stazione_periodo: { fonte: l.fonte, stazione: l.stazione, periodo } }, create: { fonte: l.fonte, stazione: l.stazione, periodo, ...dati }, update: dati });
    }
  }
  return { salvate };
}

/** Impronta per PortaleImport.hashFile: ogni giro conta come un caricamento (così semafori, "caricato fino a" e promemoria lo vedono). */
export const hashGiro = (giroId: string) => createHash("sha256").update(`giro-portale:${giroId}`).digest("hex");

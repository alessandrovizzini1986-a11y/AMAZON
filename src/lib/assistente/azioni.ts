import "server-only";
import type { SessionUser } from "@/lib/auth";
import { can, type Action } from "@/lib/rbac";
import { db } from "@/lib/db";
import { puoAprire } from "@/components/navModel";
import { SITUAZIONI, situazioneConWind, type Situazione } from "@/domain/telefoni/censimento";
import { STATI as STATI_COMPLIANCE } from "@/domain/compliance/stato";
import { impostaSituazione } from "@/app/(app)/telefoni/actions";
import { aggiornaRichieste } from "@/app/(app)/presenze/actions";
import { cambiaStato, spunta } from "@/app/(app)/compliance/actions";
import { statoOrdine } from "@/app/(app)/divise-dpi/actions";

/**
 * Modifiche ai dati che l'assistente può proporre. "prepara" non cambia niente: cerca la riga, controlla e
 * descrive com'è ora e come diventa; "esegui" parte solo quando l'utente preme Conferma, e usa le stesse
 * azioni delle pagine (che ricontrollano permessi, valori e scrivono nel registro attività).
 */
export type Anteprima = { riassunto: string; prima: string; dopo: string; dati: Record<string, unknown> };
export type Azione = {
  id: string;
  descr: string;
  pagina: string;
  perm: Action;
  /** proprietà JSON Schema dei parametri */
  parametri: Record<string, unknown>;
  richiesti: string[];
  prepara: (p: Record<string, unknown>, user: SessionUser) => Promise<Anteprima | string>;
  esegui: (dati: Record<string, unknown>) => Promise<string>;
};

const testo = (v: unknown, n = 200) => String(v ?? "").trim().slice(0, n);
const elenco = (xs: string[]) => xs.slice(0, 8).join("; ") + (xs.length > 8 ? ` e altri ${xs.length - 8}` : "");
const SIT_DESCR = "ASSEGNATO (in uso a una persona), ROTAZIONE (a rotazione tra i driver), SCORTA, ATTIVO, DISMESSO, oppure CALCOLATA per togliere la correzione a mano e tornare a quella dei file";

async function situazioneOra(tipo: "TEL" | "SIM", chiave: string, x: { inWind: boolean; statoWind: string | null; stato: string | null; note: string | null; assegnatario: string | null }) {
  const m = await db.situazioneManuale.findUnique({ where: { tipo_chiave: { tipo, chiave } }, select: { situazione: true } });
  return m ? `${m.situazione} (corretta a mano)` : `${situazioneConWind(x)} (dai file)`;
}

export const AZIONI: Azione[] = [
  {
    id: "telefono_situazione", pagina: "/telefoni", perm: "telefoni.manage",
    descr: `Cambia la situazione di un telefono aziendale: ${SIT_DESCR}. La stessa situazione va anche alla SIM con lo stesso tag (quella dentro il telefono). La correzione resta anche quando si ricaricano i file delle station. Parametri: cerca (tag, IMEI, numero o nome dell'assegnatario), situazione.`,
    parametri: { cerca: { type: "string" }, situazione: { type: "string", enum: [...SITUAZIONI, "CALCOLATA"] } }, richiesti: ["cerca", "situazione"],
    prepara: async (p) => {
      const c = testo(p.cerca, 80);
      if (c.length < 3) return "Indica tag, IMEI, numero o nome dell'assegnatario.";
      const ts = await db.telefono.findMany({ where: { OR: [{ tag: { equals: c, mode: "insensitive" } }, { imei: c }, { numero: { contains: c.replace(/\D/g, "") || "§" } }, { assegnatario: { contains: c, mode: "insensitive" } }] }, take: 10 });
      if (!ts.length) return `Nessun telefono trovato con "${c}".`;
      if (ts.length > 1) return `Ci sono ${ts.length} telefoni: ${elenco(ts.map((t) => `${t.tag ?? "senza tag"} ${t.modello ?? ""} ${t.station ?? ""} ${t.assegnatario ?? ""}`.trim()))}. Chiedi quale (meglio il tag).`;
      const t = ts[0], nuova = p.situazione === "CALCOLATA" ? null : (p.situazione as Situazione);
      const desc = `${t.tag ?? "senza tag"} · ${t.modello ?? "modello ?"} · ${t.station ?? "station ?"} · ${t.numero ?? "senza numero"} · assegnato a ${t.assegnatario ?? "nessuno"}`;
      // la SIM con lo stesso tag è quella dentro il telefono: segue la stessa situazione
      const sims = t.tag ? await db.sim.findMany({ where: { tag: { equals: t.tag, mode: "insensitive" } }, select: { numero: true, inWind: true, statoWind: true, stato: true, note: true, assegnatario: true } }) : [];
      const primaSim = await Promise.all(sims.map(async (x) => `SIM …${x.numero.slice(-4)}: ${await situazioneOra("SIM", x.numero, x)}`));
      return {
        riassunto: `Telefono ${desc}${sims.length ? ` e ${sims.length === 1 ? "la sua SIM" : "le sue SIM"} (${sims.map((x) => `…${x.numero.slice(-4)}`).join(", ")}, stesso tag)` : ""}`,
        prima: [`telefono: ${await situazioneOra("TEL", t.imei, t)}`, ...primaSim].join(" · "),
        dopo: nuova ? `${nuova} (corretta a mano)${sims.length ? ", telefono e SIM" : ""}` : `${situazioneConWind(t)} (dai file, senza correzione)`,
        dati: { imei: t.imei, situazione: nuova, sim: sims.map((x) => x.numero) },
      };
    },
    esegui: async (d) => {
      const sit = (d.situazione as Situazione | null) ?? null, sims = (d.sim as string[] | undefined) ?? [];
      await impostaSituazione({ tipo: "TEL", chiave: String(d.imei), situazione: sit });
      for (const n of sims) await impostaSituazione({ tipo: "SIM", chiave: n, situazione: sit });
      return sims.length ? `Situazione del telefono e della SIM aggiornata.` : "Situazione del telefono aggiornata.";
    },
  },
  {
    id: "sim_situazione", pagina: "/telefoni", perm: "telefoni.manage",
    descr: `Cambia la situazione di una SIM aziendale: ${SIT_DESCR}. Parametri: cerca (numero, tag o assegnatario), situazione.`,
    parametri: { cerca: { type: "string" }, situazione: { type: "string", enum: [...SITUAZIONI, "CALCOLATA"] } }, richiesti: ["cerca", "situazione"],
    prepara: async (p) => {
      const c = testo(p.cerca, 80);
      if (c.length < 3) return "Indica numero, tag o nome dell'assegnatario.";
      const ss = await db.sim.findMany({ where: { OR: [{ numero: { contains: c.replace(/\D/g, "") || "§" } }, { tag: { equals: c, mode: "insensitive" } }, { assegnatario: { contains: c, mode: "insensitive" } }] }, select: { numero: true, tag: true, station: true, assegnatario: true, inWind: true, statoWind: true, stato: true, note: true }, take: 10 });
      if (!ss.length) return `Nessuna SIM trovata con "${c}".`;
      if (ss.length > 1) return `Ci sono ${ss.length} SIM: ${elenco(ss.map((s) => `${s.numero} ${s.station ?? ""} ${s.assegnatario ?? ""}`.trim()))}. Chiedi quale (meglio il numero).`;
      const s = ss[0], nuova = p.situazione === "CALCOLATA" ? null : (p.situazione as Situazione);
      return { riassunto: `SIM ${s.numero} · ${s.station ?? "station ?"} · ${s.tag ?? "senza tag"} · assegnata a ${s.assegnatario ?? "nessuno"}`, prima: await situazioneOra("SIM", s.numero, s), dopo: nuova ? `${nuova} (corretta a mano)` : `${situazioneConWind(s)} (dai file, senza correzione)`, dati: { numero: s.numero, situazione: nuova } };
    },
    esegui: async (d) => { await impostaSituazione({ tipo: "SIM", chiave: String(d.numero), situazione: (d.situazione as Situazione | null) ?? null }); return "Situazione della SIM aggiornata."; },
  },
  {
    id: "anomalia_presenze", pagina: "/presenze", perm: "presenze.run",
    descr: "Cambia lo stato (DA_FARE, RICHIESTA, OK, RISOLTA) e la nota delle anomalie del controllo presenze di un driver. Parametri: driver (nome), mese (AAAA-MM), station, stato, nota (facoltativa), tipo (facoltativo, per sceglierne una sola).",
    parametri: { driver: { type: "string" }, mese: { type: "string" }, station: { type: "string" }, stato: { type: "string", enum: ["DA_FARE", "RICHIESTA", "OK", "RISOLTA"] }, nota: { type: "string" }, tipo: { type: "string" } }, richiesti: ["driver", "mese", "stato"],
    prepara: async (p) => {
      const rs = await db.presenzeRichiesta.findMany({ where: { mese: testo(p.mese, 7), driver: { contains: testo(p.driver, 80), mode: "insensitive" }, ...(p.station ? { station: testo(p.station, 6).toUpperCase() } : {}), ...(p.tipo ? { tipo: { contains: testo(p.tipo, 40), mode: "insensitive" } } : {}) }, take: 21 });
      if (!rs.length) return "Nessuna anomalia trovata per quel driver e mese.";
      if (rs.length > 20) return "Troppe anomalie trovate: indica anche station o tipo.";
      if (new Set(rs.map((r) => r.driver)).size > 1) return `Più driver corrispondono: ${elenco([...new Set(rs.map((r) => `${r.driver} (${r.station})`))])}. Chiedi quale.`;
      return {
        riassunto: `${rs.length} anomali${rs.length === 1 ? "a" : "e"} di ${rs[0].driver} (${rs[0].station}, ${testo(p.mese, 7)}): ${elenco(rs.map((r) => `${r.tipo} ${r.periodo}`))}`,
        prima: elenco(rs.map((r) => `${r.stato}${r.nota ? ` – ${r.nota}` : ""}`)), dopo: `${p.stato}${p.nota ? ` – ${testo(p.nota, 300)}` : ""}`,
        dati: { chiavi: rs.map((r) => r.chiave), stato: p.stato, nota: p.nota === undefined ? undefined : testo(p.nota, 500) },
      };
    },
    esegui: async (d) => { const r = await aggiornaRichieste((d.chiavi as string[]).map((chiave) => ({ chiave, stato: String(d.stato), ...(d.nota !== undefined ? { nota: String(d.nota) } : {}) }))); return `Aggiornate ${r.ok} anomalie.`; },
  },
  {
    id: "compliance_stato", pagina: "/compliance", perm: "compliance.view",
    descr: `Cambia lo stato di un documento del Compliance Tool del mese (${STATI_COMPLIANCE.join(", ")}). CARICATO lo può segnare chiunque veda il registro; gli altri stati solo chi gestisce il Compliance. RESPINTO vuole il motivo. Parametri: cerca (documento o entità), mese (AAAA-MM), stato, motivo, nota, nome_file (per CARICATO).`,
    parametri: { cerca: { type: "string" }, mese: { type: "string" }, stato: { type: "string", enum: STATI_COMPLIANCE }, motivo: { type: "string" }, nota: { type: "string" }, nome_file: { type: "string" } }, richiesti: ["cerca", "mese", "stato"],
    prepara: async (p, user) => {
      const [a, m] = testo(p.mese, 7).split("-").map(Number);
      if (!a || !m) return "Indica il mese come AAAA-MM.";
      if (p.stato !== "CARICATO" && !can(user, "compliance.manage")) return "Puoi segnare solo CARICATO: gli altri stati li cambia chi gestisce il Compliance.";
      if (p.stato === "RESPINTO" && !testo(p.motivo)) return "Per RESPINTO serve il motivo.";
      const c = testo(p.cerca, 80);
      const rs = await db.complianceRiga.findMany({ where: { anno: a, mese: m, template: { OR: [{ documento: { contains: c, mode: "insensitive" } }, { entita: { contains: c, mode: "insensitive" } }, { area: { contains: c, mode: "insensitive" } }] } }, include: { template: { select: { entita: true, area: true, documento: true } } }, take: 10 });
      if (!rs.length) return `Nessun documento "${c}" nel mese ${testo(p.mese, 7)}.`;
      if (rs.length > 1) return `Ci sono ${rs.length} documenti: ${elenco(rs.map((r) => `${r.template.documento} (${r.template.entita}, ${r.template.area})`))}. Chiedi quale.`;
      const r = rs[0];
      return { riassunto: `${r.template.documento} · ${r.template.entita} · ${r.template.area} · ${testo(p.mese, 7)}`, prima: r.stato, dopo: `${p.stato}${p.motivo ? ` – motivo: ${testo(p.motivo, 300)}` : ""}`, dati: { id: r.id, stato: p.stato, motivo: testo(p.motivo, 300), nota: testo(p.nota, 500), nomeFile: testo(p.nome_file, 200), manage: can(user, "compliance.manage") } };
    },
    esegui: async (d) => {
      if (d.stato === "CARICATO" && !d.manage) await spunta(String(d.id), String(d.nomeFile ?? ""));
      else await cambiaStato(String(d.id), String(d.stato), String(d.motivo ?? ""), String(d.nota ?? ""));
      return "Stato del documento aggiornato.";
    },
  },
  {
    id: "dpi_ordine_stato", pagina: "/divise-dpi", perm: "spedizioni.view",
    descr: "Cambia lo stato di un ordine di divise e DPI (RICHIESTO, CONFERMATO, ARRIVATO, ANNULLATO); ARRIVATO vuole la data di arrivo. Parametri: numero (dell'ordine), stato, arrivato_il (AAAA-MM-GG).",
    parametri: { numero: { type: "string" }, stato: { type: "string", enum: ["RICHIESTO", "CONFERMATO", "ARRIVATO", "ANNULLATO"] }, arrivato_il: { type: "string" } }, richiesti: ["numero", "stato"],
    prepara: async (p) => {
      const os = await db.dpiOrdine.findMany({ where: { numero: { contains: testo(p.numero, 40), mode: "insensitive" } }, take: 5 });
      if (!os.length) return `Nessun ordine "${testo(p.numero, 40)}".`;
      if (os.length > 1) return `Ci sono ${os.length} ordini: ${elenco(os.map((o) => `${o.numero} del ${o.data}`))}. Chiedi quale.`;
      if (p.stato === "ARRIVATO" && !/^\d{4}-\d{2}-\d{2}$/.test(testo(p.arrivato_il, 10))) return "Per ARRIVATO serve la data di arrivo (AAAA-MM-GG).";
      const o = os[0];
      return { riassunto: `Ordine ${o.numero} del ${o.data} · ${o.fornitore} · per ${o.destinazione}`, prima: `${o.stato}${o.arrivatoIl ? ` il ${o.arrivatoIl}` : ""}`, dopo: `${p.stato}${p.stato === "ARRIVATO" ? ` il ${testo(p.arrivato_il, 10)}` : ""}`, dati: { id: o.id, stato: p.stato, arrivatoIl: p.stato === "ARRIVATO" ? testo(p.arrivato_il, 10) : null } };
    },
    esegui: async (d) => { await statoOrdine({ id: String(d.id), stato: String(d.stato), arrivatoIl: (d.arrivatoIl as string | null) ?? null }); return "Stato dell'ordine aggiornato."; },
  },
];

/** Le azioni che questo utente può proporre: pagina che può aprire e permesso di modifica. */
export const azioniPer = (user: SessionUser) => AZIONI.filter((a) => puoAprire(user, a.pagina) && can(user, a.perm));

/** Una proposta resta confermabile per 30 minuti. */
export const SCADENZA_PROPOSTA_MS = 30 * 60_000;

import "server-only";
import { betaTool } from "@anthropic-ai/sdk/helpers/beta/json-schema";
import type { BetaRunnableTool } from "@anthropic-ai/sdk/lib/tools/BetaRunnableTool";
import type { SessionUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { getSearchBlocks } from "@/lib/vademecum";
import { cercaPagine, pagineCercabili, puoAprire } from "@/components/navModel";
import { cercaBlocchi } from "@/domain/assistente";
import { getConfigStringArray } from "@/lib/config";
import { vedeFile } from "@/domain/archivio/condivisi";

const dataIt = (d: Date | null | undefined) => (d ? d.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" }) : "—");
const taglia = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

/**
 * Strumenti dell'assistente: solo letture, sempre con i permessi di chi fa la domanda
 * (stesso controllo delle pagine: permesso del ruolo e voci di menu nascoste).
 */
export function strumentiPer(user: SessionUser) {
  const vedeFlotta = can(user, "vehicle.view") && puoAprire(user, "/vehicles");
  const soloStation = user.role === "ADMIN" ? undefined : user.stationId ?? "__nessuna__";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const strumenti: BetaRunnableTool<any>[] = [
    betaTool({
      name: "cerca_vademecum",
      description: "Cerca nel vademecum del sito (procedure, regole, passi, glossario). Restituisce i paragrafi più pertinenti con il link alla sezione. Usalo per ogni domanda su come si fa qualcosa o cosa vuol dire un termine.",
      inputSchema: { type: "object", properties: { domanda: { type: "string", description: "parole chiave o domanda in italiano" } }, required: ["domanda"], additionalProperties: false },
      run: async ({ domanda }) => {
        if (!can(user, "vademecum.view")) return "Questo utente non può leggere il vademecum.";
        const trovati = cercaBlocchi(String(domanda).slice(0, 300), getSearchBlocks(), 5);
        if (!trovati.length) return "Nessun paragrafo trovato nel vademecum.";
        return trovati.map((b) => `## ${b.page} › ${b.section}\nLink: ${b.href}\n${taglia(b.text, 1800)}`).join("\n\n");
      },
    }),
    betaTool({
      name: "pagine_del_sito",
      description: "Trova le pagine del sito che questo utente può aprire, con il link. Usalo per dire dove si fa una cosa.",
      inputSchema: { type: "object", properties: { cosa: { type: "string", description: "cosa cercare, per esempio 'multe', 'telepass', 'fine mese'" } }, required: ["cosa"], additionalProperties: false },
      run: async ({ cosa }) => {
        const pagine = pagineCercabili(user.role, user.nascosti);
        const trovate = cercaPagine(String(cosa).slice(0, 100), pagine, 8);
        return trovate.length ? trovate.map((p) => `- ${p.label}: ${p.href}${p.descr ? ` (${p.descr})` : ""}`).join("\n") : "Nessuna pagina trovata per questo utente.";
      },
    }),
    betaTool({
      name: "file_caricati",
      description: "Chi ha caricato quali file nel sito negli ultimi giorni (archivio condiviso e file delle Presenze), solo quelli che questo utente può vedere.",
      inputSchema: { type: "object", properties: { giorni: { type: "integer", minimum: 1, maximum: 90, description: "quanti giorni indietro, di solito 7" } }, required: ["giorni"], additionalProperties: false },
      run: async ({ giorni }) => {
        const da = new Date(Date.now() - Math.min(90, Math.max(1, Number(giorni) || 7)) * 86_400_000);
        const ids = await getConfigStringArray("archivio.riservati.utenti").catch(() => [] as string[]);
        const gen = (await db.fileCondiviso.findMany({ where: { completo: true, caricatoIl: { gte: da } }, select: { nome: true, sezione: true, pagina: true, riservato: true, caricatoDaId: true, caricatoDa: true, caricatoIl: true }, orderBy: { caricatoIl: "desc" }, take: 200 }))
          .filter((f) => vedeFile(user, f, ids, puoAprire)).slice(0, 40);
        const pres = can(user, "presenze.view") || can(user, "costi.run")
          ? await db.presenzeFileCondiviso.findMany({ where: { completo: true, eliminatoIl: null, caricatoIl: { gte: da } }, select: { nome: true, kind: true, station: true, caricatoDa: true, caricatoIl: true }, orderBy: { caricatoIl: "desc" }, take: 40 })
          : [];
        const righe = [
          ...gen.map((f) => `- ${dataIt(f.caricatoIl)} ${f.caricatoDa}: ${f.nome} (${f.sezione}, ${f.pagina})`),
          ...pres.map((f) => `- ${dataIt(f.caricatoIl)} ${f.caricatoDa}: ${f.nome} (Presenze ${f.kind}${f.station ? ` ${f.station}` : ""}, /presenze/archivio)`),
        ];
        return righe.length ? righe.join("\n") : "Nessun file caricato in quel periodo.";
      },
    }),
  ];
  if (vedeFlotta) {
    strumenti.push(
      betaTool({
        name: "situazione_flotta",
        description: "Quanti mezzi ci sono per station e per stato (attivo, in officina, sostitutivo, ufficio). Esclude i dismessi.",
        inputSchema: { type: "object", properties: { station: { type: "string", description: "codice station (es. DER1), vuoto per tutte" } }, required: [], additionalProperties: false },
        run: async ({ station }) => {
          const st = station ? String(station).toUpperCase().slice(0, 10) : undefined;
          const righe = await db.vehicle.groupBy({
            by: ["stationId", "stato"], _count: { _all: true },
            where: { stato: { not: "DISMESSO" }, ...(soloStation ? { stationId: soloStation } : {}), ...(st ? { station: { code: st } } : {}) },
          });
          const stations = new Map((await db.station.findMany({ select: { id: true, code: true } })).map((s) => [s.id, s.code]));
          const per = new Map<string, string[]>();
          for (const r of righe) { const c = stations.get(r.stationId) ?? "?"; per.set(c, [...(per.get(c) ?? []), `${r.stato.toLowerCase()} ${r._count._all}`]); }
          return per.size ? [...per.entries()].sort().map(([c, v]) => `- ${c}: ${v.join(", ")}`).join("\n") + "\nDettaglio: /vehicles" : "Nessun mezzo trovato.";
        },
      }),
      betaTool({
        name: "cerca_targa",
        description: "Dati di un mezzo dalla targa (anche parziale): station, stato, modello, noleggiatore, fine contratto, prossima revisione e tagliando.",
        inputSchema: { type: "object", properties: { targa: { type: "string", description: "targa o parte di targa, es. GV384" } }, required: ["targa"], additionalProperties: false },
        run: async ({ targa }) => {
          const t = String(targa).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
          if (t.length < 3) return "Servono almeno 3 caratteri della targa.";
          const vs = await db.vehicle.findMany({
            where: { targa: { contains: t }, ...(soloStation ? { stationId: soloStation } : {}) },
            select: { id: true, targa: true, modello: true, stato: true, leasingCompany: true, contrattoDataFine: true, prossimaRevisione: true, prossimoTagliandoData: true, station: { select: { code: true } } },
            take: 5, orderBy: { stato: "asc" },
          });
          return vs.length ? vs.map((v) => `- ${v.targa} · ${v.station.code} · ${v.stato.toLowerCase()} · ${v.modello} · ${v.leasingCompany ?? "noleggiatore —"} · fine contratto ${dataIt(v.contrattoDataFine)} · revisione ${dataIt(v.prossimaRevisione)} · tagliando ${dataIt(v.prossimoTagliandoData)} · scheda: /vehicles/${v.id}`).join("\n") : "Nessun mezzo con questa targa.";
        },
      }),
    );
  }
  return strumenti;
}

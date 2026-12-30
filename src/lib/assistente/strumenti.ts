import "server-only";
import { betaTool } from "@anthropic-ai/sdk/helpers/beta/json-schema";
import type { BetaRunnableTool } from "@anthropic-ai/sdk/lib/tools/BetaRunnableTool";
import type { SessionUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getSearchBlocks } from "@/lib/vademecum";
import { luoghiCercabili, trova } from "@/components/ricerca";
import { nascostiElenchi, pagineCercabili, puoAprire } from "@/components/navModel";
import { cercaBlocchi, meseValido, tabella, totali } from "@/domain/assistente";
import { vistePer } from "./viste";
import { azioniPer } from "./azioni";
import { strumentiProposta } from "./tariffa";

export type Proposta = { id: string; riassunto: string; prima: string; dopo: string };
import { getConfigStringArray } from "@/lib/config";
import { vedeFile } from "@/domain/archivio/condivisi";

const dataIt = (d: Date | null | undefined) => (d ? d.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" }) : "—");
const taglia = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);

/**
 * Strumenti dell'assistente: solo letture, sempre con i permessi di chi fa la domanda
 * (stesso controllo delle pagine: permesso del ruolo e voci di menu nascoste).
 */
type AllegatoChat = { tipo: "pdf" | "immagine" | "testo"; nome: string; dati: string; media?: string };

type Contesto = { pagina: string | null; allegati: AllegatoChat[]; proposte?: Proposta[]; puoRichiedere?: boolean };

export function strumentiPer(user: SessionUser, ctx: Contesto = { pagina: null, allegati: [] }) {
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
        const e = trova(String(cosa).slice(0, 100), luoghiCercabili(pagineCercabili(user.role, nascostiElenchi(user)))), trovate = e.vicine ? [] : e.risultati;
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
  // tutti gli altri dati del sito: una vista per tipo di dato, solo quelle delle pagine che l'utente può aprire
  const viste = vistePer(user);
  if (viste.length) {
    strumenti.push(betaTool({
      name: "dati_del_sito",
      description: `Legge i dati salvati nel sito (sola lettura, con i permessi di chi chiede). Usalo per OGNI domanda su numeri, persone, saldi, costi, fatture, spese, mezzi, stati: non mandare al vademecum quando il dato c'è qui.
Parametri: vista (obbligatoria), station (codice, es. DER2), mese (AAAA-MM; se manca usa l'ultimo mese caricato e lo dice), cerca (testo: nome, targa, voce…).
Restituisce una tabella con le righe, i totali calcolati dal sito e i mesi disponibili. Se servono confronti, chiamalo più volte (per esempio due mesi).
Viste disponibili:
${viste.map((v) => `- ${v.id}: ${v.titolo}. ${v.descr} Pagina: ${v.pagina}`).join("\n")}`,
      inputSchema: {
        type: "object",
        properties: {
          vista: { type: "string", enum: viste.map((v) => v.id) },
          station: { type: "string", description: "codice station, es. DER2 (facoltativo)" },
          mese: { type: "string", description: "AAAA-MM (facoltativo)" },
          cerca: { type: "string", description: "testo da cercare: nome, targa, voce (facoltativo)" },
        },
        required: ["vista"],
        additionalProperties: false,
      },
      run: async ({ vista, station, mese, cerca }) => {
        const v = viste.find((x) => x.id === vista);
        if (!v) return "Vista non disponibile per questo utente.";
        const st = station && /^[A-Za-z0-9]{3,6}$/.test(String(station)) ? String(station).toUpperCase() : null;
        const chiesto = meseValido(mese ? String(mese) : null);
        try {
          const mesi = v.mesi ? await v.mesi() : null;
          if (mesi && !mesi.length) return `${v.titolo}: nel sito non c'è ancora nessun dato. Pagina: ${v.pagina}`;
          if (mesi && chiesto && !mesi.includes(chiesto)) return `${v.titolo}: per ${chiesto} non ci sono dati. Mesi disponibili: ${mesi.join(", ")}. Pagina: ${v.pagina}`;
          // un dato che guarda avanti (il forecast) parte dal mese in corso: l'ultimo mese con dati è tre mesi avanti
          const inCorso = v.predefinito === "mese-in-corso" && mesi ? mesi.find((x) => x === new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }).slice(0, 7)) : undefined;
          const m = chiesto ?? inCorso ?? mesi?.[0] ?? null;
          const righe = await v.righe({ station: st, mese: m, cerca: cerca ? String(cerca).slice(0, 60) : null });
          return [
            `${v.titolo}${m ? ` — mese ${m}${!chiesto && mesi ? (inCorso ? " (il mese in corso)" : " (l'ultimo caricato)") : ""}` : ""}${st ? ` — station ${st}` : ""}${cerca ? ` — cerca "${String(cerca).slice(0, 60)}"` : ""}`,
            `Pagina del sito: ${v.pagina}`,
            ...(mesi ? [`Mesi disponibili: ${mesi.join(", ")}`] : []),
            tabella(righe),
            totali(righe, v.somma ?? [], v.per),
          ].filter(Boolean).join("\n");
        } catch {
          return `Non riesco a leggere ${v.titolo} in questo momento.`;
        }
      },
    }));
  }
  // modifiche ai dati: l'assistente le prepara, l'utente le conferma con un pulsante (non si applicano da sole)
  const azioni = azioniPer(user);
  if (azioni.length) {
    strumenti.push(betaTool({
      name: "proponi_modifica",
      description: `Prepara una modifica ai dati del sito. NON la applica: all'utente compare una scheda con com'è ora, come diventa e i pulsanti Conferma e Annulla. La modifica avviene solo se l'utente preme Conferma.
Usalo quando l'utente chiede di cambiare un dato. Se lo strumento risponde con una domanda (più righe trovate, dato mancante), girala all'utente. Dopo averlo usato, di' in una riga cosa hai preparato e che deve premere Conferma: non dire mai che è già fatto.
Modifiche possibili:
${azioni.map((a) => `- ${a.id}: ${a.descr}`).join("\n")}`,
      inputSchema: {
        type: "object",
        properties: {
          azione: { type: "string", enum: azioni.map((a) => a.id) },
          parametri: { type: "object", description: "i parametri dell'azione, come nella sua descrizione" },
        },
        required: ["azione", "parametri"],
        additionalProperties: false,
      },
      run: async ({ azione, parametri }) => {
        const a = azioni.find((x) => x.id === azione);
        if (!a) return "Questa modifica non è possibile per questo utente.";
        const p = (parametri ?? {}) as Record<string, unknown>;
        const manca = a.richiesti.filter((k) => p[k] === undefined || p[k] === null || p[k] === "");
        if (manca.length) return `Mancano: ${manca.join(", ")}. Chiedili all'utente.`;
        try {
          const r = await a.prepara(p, user);
          if (typeof r === "string") return r;
          const x = await db.azioneAssistente.create({ data: { userId: user.id, tipo: a.id, dati: r.dati as object, riassunto: r.riassunto.slice(0, 500), prima: r.prima.slice(0, 500), dopo: r.dopo.slice(0, 500) }, select: { id: true } });
          ctx.proposte?.push({ id: x.id, riassunto: r.riassunto, prima: r.prima, dopo: r.dopo });
          return `Proposta pronta, in attesa di conferma: ${r.riassunto}. Ora: ${r.prima}. Diventa: ${r.dopo}. L'utente vede i pulsanti Conferma e Annulla (valgono 30 minuti).`;
        } catch {
          return "Non riesco a preparare la modifica in questo momento.";
        }
      },
    }));
  }
  // la proposta di tariffa GLS è del titolare (e di chi è in elenco, che ha una chat sua: `strumentiTariffa`)
  if (user.superAdmin) strumenti.push(...strumentiProposta());
  // solo il super admin: richieste di modifica al sito, che lavora Claude Code
  if (user.superAdmin || ctx.puoRichiedere) strumenti.push(strumentoRichiesta(user, ctx));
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

/** La richiesta di modifica: quella di chi non è il titolare aspetta la sua approvazione. */
function strumentoRichiesta(user: SessionUser, ctx: Contesto) {
  const daApprovare = !user.superAdmin;
  return betaTool({
    name: "richiesta_modifica",
    description: `Salva una richiesta di modifica al sito (una funzione nuova, un errore da correggere, un testo, un controllo) per Claude Code, che la legge e la lavora in una sessione di sviluppo. Usalo SOLO dopo che l'utente ha confermato il riassunto. Gli allegati della conversazione vengono salvati con la richiesta.${daApprovare ? " Questo utente non è il titolare: la richiesta va prima al titolare, che la approva o la scarta." : ""}`,
    inputSchema: {
      type: "object",
      properties: {
        titolo: { type: "string", description: "titolo breve, es. 'Ferie residue: export Excel per station'" },
        descrizione: { type: "string", description: "cosa va cambiato e perché, con le pagine coinvolte e gli esempi dati dall'utente" },
      },
      required: ["titolo", "descrizione"],
      additionalProperties: false,
    },
    run: async ({ titolo, descrizione }) => {
      const r = await db.richiestaSviluppo.create({
        data: {
          titolo: String(titolo).slice(0, 200), descrizione: String(descrizione).slice(0, 8000), pagina: ctx.pagina, creatoDaId: user.id, creatoDa: user.name, stato: daApprovare ? "DA_APPROVARE" : "NUOVA",
          allegati: { create: ctx.allegati.map((a) => ({ nome: a.nome.slice(0, 200), tipo: a.tipo === "pdf" ? "application/pdf" : a.tipo === "immagine" ? (a.media ?? "image/png") : "text/plain", dati: a.tipo === "testo" ? Buffer.from(a.dati, "utf8") : Buffer.from(a.dati, "base64") })) },
        },
        select: { numero: true },
      });
      await audit({ userId: user.id, action: "richiesta.sviluppo", entity: "RichiestaSviluppo", entityId: String(r.numero), meta: { titolo: String(titolo).slice(0, 200), allegati: ctx.allegati.length, daApprovare } });
      if (daApprovare) {
        // un avviso a ogni super admin: approva o scarta in /richieste
        const capi = await db.user.findMany({ where: { superAdmin: true, active: true }, select: { id: true } });
        await db.notificaUtente.createMany({ data: capi.map((c) => ({ userId: c.id, titolo: `Richiesta di modifica n. ${r.numero} da approvare`, testo: `${user.name} chiede: ${String(titolo).slice(0, 200)}${ctx.allegati.length ? ` (${ctx.allegati.length} allegati)` : ""}.`, href: "/richieste", etichetta: "Approva o scarta", creataDa: user.name })) });
        return `Richiesta n. ${r.numero} salvata${ctx.allegati.length ? ` con ${ctx.allegati.length} allegati` : ""} e mandata al titolare per l'approvazione. Quando decide, ti arriva un avviso sul sito.`;
      }
      return `Richiesta n. ${r.numero} salvata${ctx.allegati.length ? ` con ${ctx.allegati.length} allegati` : ""}. La trovi in /richieste; Claude Code la lavora alla prossima sessione di sviluppo.`;
    },
  });
}

/** Chi ha la chat solo sulla proposta di tariffa GLS: legge la proposta, prova altri numeri, manda una richiesta. Nessun altro dato del sito. */
export const strumentiTariffa = (user: SessionUser, ctx: Contesto) => [...strumentiProposta(), strumentoRichiesta(user, ctx)];

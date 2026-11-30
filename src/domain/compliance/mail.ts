/** Testi delle mail di richiesta e di sollecito (si aprono nel programma di posta: il sito non invia nulla). */
import { giorniA, it, nomeMese } from "./scadenze";

export type RigaMail = { folder: string; area: string; documento: string; formato: string; nomeFileStandard: string; scadenzaInterna: string | null; scadenzaPortale: string | null; dataRichiesta: string | null };
const ENTITA: Record<string, string> = { PS: "Professional Solutions Srl", ADECCO: "Adecco S.p.a.-Prof" };
export const nomeEntita = (e: string) => ENTITA[e] ?? e;

/** Dove va caricato sul portale: entità → area → mese di competenza → folder (il nome esatto del riquadro). */
export const percorsoFolder = (entita: string, area: string, anno: number, mese: number, folder: string) => `${nomeEntita(entita)} → ${area} → ${nomeMese(anno, mese)} → «${folder}»`;

/** Un documento nella mail: cosa serve, in quale folder del portale va, con che nome e entro quando. */
function voce(r: RigaMail, i: number, p: { entita: string; anno: number; mese: number }, conScadenza = true): string[] {
  return [
    `${i + 1}. ${r.documento} (${r.formato})`,
    `   Folder del portale: ${percorsoFolder(p.entita, r.area, p.anno, p.mese, r.folder)}`,
    ...(r.nomeFileStandard ? [`   Nome del file: ${r.nomeFileStandard}`] : []),
    ...(conScadenza && r.scadenzaInterna ? [`   Entro il ${it(r.scadenzaInterna)}`] : []),
  ];
}

export function mailRichiesta(p: { nome: string; entita: string; anno: number; mese: number; righe: RigaMail[]; link: string }) {
  const m = nomeMese(p.anno, p.mese);
  return {
    oggetto: `Compliance Tool Amazon – documenti ${m} – ${nomeEntita(p.entita)}`,
    testo: [
      `Ciao ${p.nome},`, `per il Compliance Tool Amazon servono i documenti di competenza ${m} per ${nomeEntita(p.entita)}:`, "",
      ...p.righe.flatMap((r, i) => voce(r, i, p)), "",
      "Quando rispondi allega un file per documento e lascia nella mail il nome del folder: chi riceve sa subito dove caricarlo.",
      `Fac-simile e scadenze sono su ${p.link}. Dopo il caricamento sul portale metti la spunta "Caricato" sulla riga.`,
      "Requisiti: file PDF originale (non scansione dove possibile), massimo 2 MB per file.", "Il portale chiude i folder alla scadenza e non li riapre.", "Grazie",
    ].join("\n"),
  };
}

export function mailSollecito(p: { nome: string; entita: string; anno: number; mese: number; righe: RigaMail[] }) {
  const m = nomeMese(p.anno, p.mese);
  const chiude = p.righe.map((r) => r.scadenzaPortale).filter((x): x is string => !!x).sort()[0], entro = p.righe.map((r) => r.scadenzaInterna).filter((x): x is string => !!x).sort()[0];
  return {
    oggetto: `SOLLECITO – Compliance Tool Amazon – ${m} – ${nomeEntita(p.entita)}`,
    testo: [
      `Ciao ${p.nome},`, `mancano ancora questi documenti di ${m}${chiude ? `, il portale chiude il ${it(chiude)}` : ""}:`, "",
      ...p.righe.flatMap((r, i) => [...voce(r, i, p, false), ...(r.dataRichiesta ? [`   Richiesto il ${it(r.dataRichiesta)}`] : [])]), "",
      `${entro ? `Servono entro il ${it(entro)}. ` : ""}Grazie`,
    ].join("\n"),
  };
}

export const mailto = (email: string, m: { oggetto: string; testo: string }) => `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(m.oggetto)}&body=${encodeURIComponent(m.testo)}`;

// ── Messaggi rapidi (Teams, WhatsApp): cosa manca e quanto tempo resta, in poche righe ──

export type RigaRapida = { entita: string; anno: number; mese: number; folder: string; stato: string; scadenzaPortale: string | null; motivoRifiuto: string | null; usato: boolean };

/** Quanto manca alla chiusura del portale, detto come si dice a voce. */
export function tempoRimasto(scadenza: string | null, oggi: string): string {
  if (!scadenza) return "senza scadenza sul portale";
  const g = giorniA(scadenza, oggi);
  if (g < 0) return `scaduto il ${it(scadenza)}`;
  if (g === 0) return "chiude OGGI alle 23:59";
  if (g === 1) return "chiude DOMANI";
  return `chiude il ${it(scadenza)}, mancano ${g} giorni`;
}

/**
 * Le righe da chiedere adesso: non ancora caricate (o respinte), di folder che usiamo, già scadute o che chiudono entro
 * `entro` giorni. I mesi lontani non entrano: il messaggio deve restare corto.
 */
export function daChiedereOra<T extends RigaRapida>(righe: T[], oggi: string, entro = 21): T[] {
  const vicina = (r: T) => (r.scadenzaPortale ? giorniA(r.scadenzaPortale, oggi) <= entro : `${r.anno}-${String(r.mese).padStart(2, "0")}` < oggi.slice(0, 7));
  return righe.filter((r) => r.usato && ["DA_RICHIEDERE", "RICHIESTO", "RESPINTO"].includes(r.stato) && (r.stato === "RESPINTO" || vicina(r)))
    .sort((a, b) => (a.scadenzaPortale ?? "9999").localeCompare(b.scadenzaPortale ?? "9999") || a.anno - b.anno || a.mese - b.mese);
}

/** Saluto con i nomi di battesimo: "Rossi Mario / Bianchi Anna" non si usa, gli owner sono scritti "Nome Cognome / Nome Cognome". */
export const salutoRapido = (owner: string) => `Ciao ${owner.split("/").map((n) => n.trim().split(/\s+/)[0]).filter(Boolean).join(", ciao ")}`;

/** Il messaggio corto per un referente e un'entità: una riga per documento, con il tempo che resta. */
export function messaggioRapido(p: { owner: string; entita: string; righe: RigaRapida[]; oggi: string }): string {
  const voce = (r: RigaRapida) => `• ${r.folder} – ${nomeMese(r.anno, r.mese).toLowerCase()}: ${r.stato === "RESPINTO" ? `RESPINTO da Amazon${r.motivoRifiuto ? ` (${r.motivoRifiuto})` : ""}, ` : ""}${tempoRimasto(r.scadenzaPortale, p.oggi)}`;
  const urgente = p.righe.some((r) => r.scadenzaPortale && giorniA(r.scadenzaPortale, p.oggi) <= 1);
  return [
    `${salutoRapido(p.owner)}, per il Compliance Tool Amazon (${nomeEntita(p.entita)}) ${p.righe.length === 1 ? "mi manca ancora questo documento" : `mi mancano ancora questi ${p.righe.length} documenti`}:`,
    ...p.righe.map(voce),
    `Riesci a ${p.righe.length === 1 ? "mandarmelo" : "mandarmeli"} ${urgente ? "oggi" : "appena puoi"}? Grazie!`,
  ].join("\n");
}

/** Apre una chat di Teams con il testo già scritto. Servono le email; senza, si usa "Copia". */
export const linkTeams = (email: string, testo: string) => `https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(email.split(/[;,\/\s]+/).filter((e) => e.includes("@")).join(","))}&message=${encodeURIComponent(testo)}`;

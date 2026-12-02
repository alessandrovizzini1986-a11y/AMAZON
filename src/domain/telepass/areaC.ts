/**
 * Area C di Milano: confronto tra lo scarico del portale Telepass (targa associata a ogni dispositivo
 * e se l'Area C è attiva) e la flotta del sito. Serve a trovare le targhe restituite ancora attive
 * e i mezzi che entrano a Milano senza attivazione.
 */
export type RigaAreaC = { targa: string; attiva: boolean; statoDispositivo: string; dispositivo: string; centroCosto: string; modello: string };
export type MezzoAreaC = { targa: string; stato: string; station: string; noleggiatore: string | null; fineContratto: string | null };

export const INTESTAZIONE_AREA_C = ["Targa", "Area C", "Stato dispositivo", "Dispositivo", "Centro di costo"];
/** Centri di costo che interessano: Amazon e GLS. Gli altri si ignorano, se la targa non è nella flotta del sito. */
export const CDC_NOSTRI = ["5569", "5565"];

const pulisci = (t: string) => t.replace(/\s/g, "").toUpperCase();

/** Una riga di CSV con ";" e virgolette (anche raddoppiate dentro il campo). */
function campi(riga: string): string[] {
  const out: string[] = []; let c = "", q = false;
  for (let i = 0; i < riga.length; i++) {
    const ch = riga[i];
    if (q) { if (ch === '"') { if (riga[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true;
    else if (ch === ";") { out.push(c); c = ""; }
    else c += ch;
  }
  out.push(c);
  return out.map((x) => x.trim());
}

export const isAreaC = (testo: string) => { const h = campi(testo.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? ""); return INTESTAZIONE_AREA_C.every((x, i) => h[i] === x); };

export function leggiAreaC(testo: string): RigaAreaC[] {
  if (!isAreaC(testo)) throw new Error(`Non è lo scarico Area C di Telepass: la prima riga deve iniziare con "${INTESTAZIONE_AREA_C.join(";")}"`);
  const out: RigaAreaC[] = [];
  for (const riga of testo.replace(/^﻿/, "").split(/\r?\n/).slice(1)) {
    if (!riga.trim()) continue;
    const [targa, area, stato, disp, cdc, modello] = campi(riga);
    if (!targa || !disp) continue;
    out.push({ targa: pulisci(targa), attiva: area.toUpperCase() === "ATTIVA", statoDispositivo: stato ?? "", dispositivo: disp, centroCosto: cdc ?? "", modello: modello ?? "" });
  }
  if (!out.length) throw new Error("Lo scarico Area C non ha righe");
  return out;
}

export type TipoVoce = "RESTITUITO_ATTIVA" | "FLOTTA_SPENTA" | "SCONOSCIUTA_ATTIVA" | "SENZA_DISPOSITIVO";
export type VoceAreaC = {
  tipo: TipoVoce; targa: string; dispositivo: string | null; stationDispositivo: string | null; centroCosto: string; modello: string;
  statoMezzo: string | null; stationMezzo: string | null; noleggiatore: string | null; fineContratto: string | null;
  /** la station del mezzo entra di solito in Area C: per i mezzi in flotta è la riga che conta */
  stationAreaC: boolean;
  /** targa quasi uguale (una lettera di differenza) dall'altra parte: da controllare, può essere un errore o un altro mezzo vero (targhe consecutive) */
  simile: string | null;
};
export type ControlloAreaC = { voci: VoceAreaC[]; stationAreaC: string[]; righe: number; nostre: number; ignorate: number; inFlottaAttive: number };

const unaLettera = (a: string, b: string) => { if (a.length !== b.length || a === b) return false; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 1) return false; return d === 1; };
const FUORI = new Set(["DISMESSO"]);

/**
 * mezzi: tutti i veicoli del sito, anche i dismessi (una targa può avere più righe: vale quella non dismessa).
 * stationDispositivo: codice dispositivo → station dell'anagrafica Telepass del sito.
 */
export function controllaAreaC(righe: RigaAreaC[], mezzi: MezzoAreaC[], stationDispositivo: Record<string, string>): ControlloAreaC {
  const perTarga = new Map<string, MezzoAreaC>();
  for (const m of mezzi) { const t = pulisci(m.targa), ora = perTarga.get(t); if (!ora || (FUORI.has(ora.stato) && !FUORI.has(m.stato))) perTarga.set(t, { ...m, targa: t }); }
  const inFlotta = [...perTarga.values()].filter((m) => !FUORI.has(m.stato) && m.stato !== "UFFICIO");
  const nostre = righe.filter((r) => perTarga.has(r.targa) || CDC_NOSTRI.includes(r.centroCosto) || !/^\d+$/.test(r.centroCosto));
  const nelFile = new Map(nostre.map((r) => [r.targa, r]));

  // station che entrano in Area C: almeno metà della flotta ha l'Area C attiva (e almeno 5 mezzi)
  const tot: Record<string, number> = {}, att: Record<string, number> = {};
  for (const m of inFlotta) { tot[m.station] = (tot[m.station] ?? 0) + 1; if (nelFile.get(m.targa)?.attiva) att[m.station] = (att[m.station] ?? 0) + 1; }
  const stationAreaC = Object.keys(tot).filter((s) => (att[s] ?? 0) >= 5 && (att[s] ?? 0) * 2 >= tot[s]).sort();

  const targheSito = [...perTarga.keys()];
  const fuoriFlottaNelFile = nostre.filter((r) => { const m = perTarga.get(r.targa); return !m || FUORI.has(m.stato); }).map((r) => r.targa);
  const voce = (tipo: TipoVoce, targa: string, r: RigaAreaC | null, m: MezzoAreaC | null, simile: string | null): VoceAreaC => ({
    tipo, targa, dispositivo: r?.dispositivo ?? null, stationDispositivo: r ? stationDispositivo[r.dispositivo] ?? null : null, centroCosto: r?.centroCosto ?? "", modello: r?.modello ?? "",
    statoMezzo: m?.stato ?? null, stationMezzo: m?.station ?? null, noleggiatore: m?.noleggiatore ?? null, fineContratto: m?.fineContratto ?? null,
    stationAreaC: !!m && stationAreaC.includes(m.station), simile,
  });
  const voci: VoceAreaC[] = [];
  let inFlottaAttive = 0;
  for (const r of nostre) {
    const m = perTarga.get(r.targa) ?? null;
    if (m && !FUORI.has(m.stato)) { if (r.attiva) inFlottaAttive++; else if (!stationAreaC.length || stationAreaC.includes(m.station)) voci.push(voce("FLOTTA_SPENTA", r.targa, r, m, null)); }
    else if (r.attiva && m) voci.push(voce("RESTITUITO_ATTIVA", r.targa, r, m, inFlotta.find((x) => stationAreaC.includes(x.station) && !nelFile.has(x.targa) && unaLettera(x.targa, r.targa))?.targa ?? null));
    else if (r.attiva) voci.push(voce("SCONOSCIUTA_ATTIVA", r.targa, r, null, targheSito.find((t) => unaLettera(t, r.targa)) ?? null));
  }
  for (const m of inFlotta) if (stationAreaC.includes(m.station) && !nelFile.has(m.targa)) voci.push(voce("SENZA_DISPOSITIVO", m.targa, null, m, fuoriFlottaNelFile.find((t) => unaLettera(t, m.targa)) ?? null));
  const ordine: TipoVoce[] = ["RESTITUITO_ATTIVA", "FLOTTA_SPENTA", "SENZA_DISPOSITIVO", "SCONOSCIUTA_ATTIVA"];
  voci.sort((a, b) => ordine.indexOf(a.tipo) - ordine.indexOf(b.tipo) || Number(b.stationAreaC) - Number(a.stationAreaC) || a.targa.localeCompare(b.targa));
  return { voci, stationAreaC, righe: righe.length, nostre: nostre.length, ignorate: righe.length - nostre.length, inFlottaAttive };
}

export const TITOLI: Record<TipoVoce, { titolo: string; fare: string }> = {
  RESTITUITO_ATTIVA: { titolo: "Mezzi restituiti con l'Area C ancora attiva", fare: "Sul portale Telepass togli la targa dall'Area C: il posto che si libera sul dispositivo serve per un mezzo che ne è senza. È normale che il dispositivo sia di un'altra station: la targa si attiva dove c'è posto." },
  FLOTTA_SPENTA: { titolo: "Mezzi in flotta con l'Area C spenta", fare: "La targa è su un dispositivo ma l'Area C non è attiva: attivala, senza l'ingresso diventa una multa. I mezzi delle altre station non compaiono: non entrano in Area C." },
  SENZA_DISPOSITIVO: { titolo: "Mezzi in flotta con la targa non registrata su nessun Telepass", fare: "Nel file di Telepass questa targa non c'è, quindi il mezzo non ha l'Area C: attivala su uno che ha posto, anche di un'altra station (per esempio al posto di un mezzo restituito)." },
  SCONOSCIUTA_ATTIVA: { titolo: "Area C attiva su targhe che il sito non conosce", fare: "Capire di chi sono: auto della sede, oppure un mezzo mai inserito nel sito. Una targa quasi uguale nel sito non vuol dire errore: spesso sono mezzi veri con targhe consecutive." },
};

/** Il titolo dice di quali station si parla: i controlli sui mezzi in flotta guardano solo quelle che entrano in Area C. */
export const titoloVoce = (t: TipoVoce, stationAreaC: string[]) =>
  stationAreaC.length && (t === "FLOTTA_SPENTA" || t === "SENZA_DISPOSITIVO") ? TITOLI[t].titolo.replace("in flotta", `di ${stationAreaC.join(", ")}`) : TITOLI[t].titolo;

export function csvAreaC(c: ControlloAreaC): string {
  const r = [["Cosa fare", "Targa", "Targa simile", "Dispositivo", "Station del dispositivo", "Stato del mezzo", "Station del mezzo", "Noleggiatore", "Fine contratto", "Centro di costo", "Modello"]];
  for (const v of c.voci) r.push([titoloVoce(v.tipo, c.stationAreaC), v.targa, v.simile ?? "", v.dispositivo ?? "", v.stationDispositivo ?? "", v.statoMezzo ?? "non nel sito", v.stationMezzo ?? "", v.noleggiatore ?? "", v.fineContratto ?? "", v.centroCosto, v.modello]);
  return "﻿" + r.map((x) => x.map((y) => (/[;"\n]/.test(y) ? `"${y.replace(/"/g, '""')}"` : y)).join(";")).join("\r\n");
}

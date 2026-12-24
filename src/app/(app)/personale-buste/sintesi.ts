import { CATEGORIE, type Gruppo, type VoceMese } from "@/domain/personale/buste";
import type { RigaRegistro } from "@/domain/completezza";
import { MESI_NOMI } from "@/lib/mesi";

const nomeMese = (m: string) => `${MESI_NOMI[Number(m.slice(5, 7)) - 1].toLowerCase()} ${m.slice(0, 4)}`;
const elenco = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs.at(-1)}`);

// ───────────────────────── i numeri in testa ─────────────────────────

/** Di chi, di dove e di che periodo sono i numeri: la scelta SIC o STD e la station li cambiano tutti. */
export function riferimento({ gls, gruppo, station, mesi }: { gls: boolean; gruppo: Gruppo; station: string; mesi: string[] }): string {
  const chi = gls ? "Autisti GLS" : gruppo === "SIC" ? "Dipendenti (SIC)" : "Somministrati (STD)";
  const dove = gls ? "" : station === "TUTTE" ? ", tutte le station" : `, solo ${station}`;
  const da = mesi[0], a = mesi.at(-1);
  if (!da || !a) return `${chi}${dove}: nessuna busta caricata`;
  return `${chi}${dove}: ${da === a ? `busta di ${nomeMese(a)}` : `buste da ${MESI_NOMI[Number(da.slice(5, 7)) - 1].toLowerCase()} a ${nomeMese(a)}`}`;
}

/** I mesi per i grafici: un mese in cui manca una station che il mese prima c'era non è pieno, e il suo totale non si confronta. */
export function mesiPerGrafico(righe: { mese: string; station: string }[]): { chiave: string; etichetta: string; nome: string; pieno: boolean; nota?: string }[] {
  const mesi = [...new Set(righe.map((r) => r.mese))].sort(), viste = new Set<string>();
  return mesi.map((m) => {
    const qui = new Set(righe.filter((r) => r.mese === m).map((r) => r.station));
    const mancano = [...viste].filter((s) => !qui.has(s)).sort();
    for (const s of qui) viste.add(s);
    return { chiave: m, etichetta: MESI_NOMI[Number(m.slice(5, 7)) - 1].slice(0, 3).toLowerCase(), nome: `Busta di ${nomeMese(m)}`, pieno: !mancano.length, ...(mancano.length ? { nota: `Mancano le buste di ${elenco(mancano)}.` } : {}) };
  });
}

export type VoceInTesta = { id: string; nome: string; ultimo: number | null; anno: number; perMese: (number | null)[] };
/** Le voci pagate che pesano di più da inizio anno, dopo la retribuzione: gli stessi numeri delle righe della tabella. */
export function vociInTesta(voci: VoceMese[], mesi: string[], quante = 4): VoceInTesta[] {
  return CATEGORIE.filter((c) => c.tipo === "COMPETENZA" && c.id !== "RETRIBUZIONE").map((c) => {
    const righe = voci.filter((v) => v.categoria === c.id && v.voce === "");
    const perMese = mesi.map((m) => righe.filter((v) => v.mese === m).reduce((a, v) => a + v.importo, 0) || null);
    return { id: c.id, nome: c.nome, ultimo: perMese.at(-1) ?? null, anno: righe.reduce((a, v) => a + v.importo, 0), perMese };
  }).filter((v) => v.anno > 0).sort((a, b) => b.anno - a.anno).slice(0, quante);
}

// ───────────────────────── dopo le buste: cosa guardare, in fila ─────────────────────────

type SemaforoBreve = { id: string; titolo: string; casi: number | null; dettaglio: string; href: string };
/** `fatto`: true = il sito lo sa e non c'è niente da fare; false = c'è da guardare; null = il sito non lo sa (nessuna spunta). */
export type PassoBuste = { titolo: string; testo: string; fatto: boolean | null; link: { href: string; testo: string }[] };
export type DopoBuste = { riassunto: string; passi: PassoBuste[] };

/** I controlli di Buste paga → Controlli che hanno un semaforo; a inizio anno e con casi vecchi l'id porta anche l'anno («forfait-2026»). */
const CONTROLLI = ["forfait", "assenze", "anomalie", "carenza"];

export type Arrivo = { mese: string | null; arrivate: number; attese: number; mancano: string[]; /** mesi dopo l'ultimo arrivato con la scadenza già passata */ inRitardo: string[] };
/** L'ultimo mese di busta arrivato, dal registro di completezza (stesse scadenze): quante station e quali mancano. */
export function arrivoBuste(registro: RigaRegistro[], dominio: "buste-sic" | "buste-std", dove: (station: string) => boolean): Arrivo {
  const righe = registro.filter((r) => r.dominio === dominio && dove(r.station));
  const mesi = [...new Set(righe.flatMap((r) => Object.keys(r.celle)))].sort();
  const con = (m: string) => righe.filter((r) => r.celle[m]?.stato === "ok");
  const mese = [...mesi].reverse().find((m) => con(m).length > 0) ?? null;
  return {
    mese, attese: righe.length, arrivate: mese ? con(mese).length : 0,
    mancano: mese ? righe.filter((r) => r.celle[mese]?.stato !== "ok").map((r) => r.station) : righe.map((r) => r.station),
    inRitardo: mesi.filter((m) => (!mese || m > mese) && righe.some((r) => r.celle[m]?.stato === "mancante")),
  };
}

const breve = (nome: string, a: Arrivo, gls: boolean) => (!a.mese ? `${nome}: nessuna busta` : gls ? `${nome}: ${nomeMese(a.mese)}` : `${nome}: ${nomeMese(a.mese)}, ${a.arrivate} station su ${a.attese}`);
const perEsteso = (nome: string, a: Arrivo, gls: boolean) => `${breve(nome, a, gls)}.${a.mese && a.mancano.length ? ` ${a.mancano.length === 1 ? "Manca" : "Mancano"} ${elenco(a.mancano)}.` : ""}${a.inRitardo.length ? ` Le buste di ${elenco(a.inRitardo.map(nomeMese))} dovevano già esserci.` : ""}`;

/**
 * I passi dopo l'arrivo delle buste. SIC e STD possono essere a mesi diversi e si dicono separati. `null` = il sito non è
 * riuscito a leggere; `undefined` = sta ancora leggendo. Per GLS niente tracking e niente Compliance: non ci sono.
 */
export function dopoLeBuste({ gls, registro, semafori }: { gls: boolean; registro: RigaRegistro[] | null | undefined; semafori: SemaforoBreve[] | null | undefined }): DopoBuste {
  const attesa = (x: unknown) => (x === undefined ? "Sto guardando…" : "In questo momento non riesco a leggerlo: riprova tra poco.");
  const nostre = (s: string) => (s === "GLS") === gls;
  const gruppi: ["SIC" | "STD", string, Arrivo][] = registro ? [["SIC", gls ? "GLS" : "SIC", arrivoBuste(registro, "buste-sic", nostre)], ...(gls ? [] : [["STD", "STD", arrivoBuste(registro, "buste-std", nostre)] as ["STD", string, Arrivo]])] : [];
  const passi: PassoBuste[] = [];

  passi.push({ titolo: "Sono arrivate tutte?", testo: registro ? gruppi.map(([, n, a]) => perEsteso(n, a, gls)).join(" ") : attesa(registro),
    fatto: registro ? gruppi.every(([, , a]) => !!a.mese && !a.mancano.length && !a.inRitardo.length) : null, link: [] });

  const quadra = (g: "SIC" | "STD", mese?: string | null) => `/personale-buste/archivio?${new URLSearchParams({ ...(mese ? { mese } : {}), gruppo: g, ...(gls ? { station: "GLS" } : {}), vista: "persone", controllare: "1" })}#elenco`;
  passi.push({ titolo: "Cedolini che non quadrano", testo: "Sono quelli in cui la somma delle righe non torna con il totale: si guardano sul PDF.", fatto: null,
    link: gls ? [{ href: quadra("SIC", gruppi[0]?.[2].mese), testo: "Vedi quelli di GLS" }] : (["SIC", "STD"] as const).map((g) => ({ href: quadra(g, gruppi.find(([x]) => x === g)?.[2].mese), testo: `Vedi i ${g}` })) });

  const trovati = semafori?.filter((s) => CONTROLLI.includes(s.id.replace(/-\d{4}$/, ""))) ?? [], controlli = trovati.length ? trovati : null;
  const aperti = controlli?.reduce((a, s) => a + (s.casi ?? 0), 0) ?? 0, senza = controlli?.filter((s) => s.casi === null).length ?? 0;
  const casi = `${aperti} ${aperti === 1 ? "caso aperto" : "casi aperti"}`;
  passi.push({ titolo: "Controlli sulle buste", testo: controlli ? `${aperti ? casi : senza ? "Nessun caso aperto tra quelli che ho potuto guardare" : "Nessun caso aperto"}, Amazon e GLS insieme.${senza ? ` Di ${senza === 1 ? "un controllo" : `${senza} controlli`} mi manca il dato.` : ""}` : attesa(semafori),
    fatto: controlli ? (aperti ? false : senza ? null : true) : null,
    link: [...(controlli ?? []).map((s) => ({ href: s.href, testo: `${s.titolo}: ${s.casi ?? "—"}` })), { href: "/personale-buste/controlli?vista=forfait", testo: "Tutti i controlli sulle buste" }] });

  if (!gls) {
    const t = semafori?.find((s) => s.id === "tracking");
    passi.push({ titolo: "Ore del tracking contro ore pagate", testo: !semafori ? attesa(semafori) : !t || t.casi === null ? "Non posso confrontarle: mi manca un mese con il tracking e la busta insieme." : `${t.casi ? `${t.casi} ${t.casi === 1 ? "persona ha" : "persone hanno"} ore diverse` : "Tornano tutte"} (${t.dettaglio}).`,
      fatto: t && t.casi !== null ? t.casi === 0 : null, link: [{ href: "/personale-buste?scheda=tracking", testo: "Tracking contro buste" }] });
    passi.push({ titolo: "Cedolini ripuliti per il Compliance Tool", testo: "Te li dà Claude in sessione, un PDF per station. Se li hai già caricati sul portale qui non si vede: si segna in Compliance.", fatto: null, link: [{ href: "/compliance", testo: "Compliance Tool" }] });
  }
  return { riassunto: registro ? `${gruppi.map(([, n, a]) => breve(n, a, gls)).join(" · ")}${controlli ? ` · ${aperti || !senza ? casi : "controlli da completare"}` : ""}` : attesa(registro), passi };
}

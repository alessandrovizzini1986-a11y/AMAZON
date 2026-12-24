import { ultimoLavorativo, type Festivo } from "@/domain/costi/festivi";

/**
 * La traccia dei lavori che non salvano niente nel sito (lo Zucchetti di GLS compilato, la Verifica GLS, il foglio di metà
 * mese, i tracking mandati): una riga nel registro attività con il mese e dei conteggi, **mai nomi di lavoratori**. Serve
 * solo ai passi (`percorso.ts`): nessun numero del sito la legge, e per questo non rinfresca i conti in cache
 * (`src/lib/versioneDati.ts` salta le azioni «lavori.»).
 * Un lavoro di cui il sito non teneva ancora traccia non è «da fare»: non si sa, e il passo non c'è.
 */
export const ENTITA_LAVORO = "LavoroDelMese";
export const LAVORO = { zucchettiGls: "lavori.gls.zucchetti", verificaGls: "lavori.gls.verifica", metaMese: "lavori.metaMese", invio: "lavori.invio" } as const;

const ggmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const gma = (d: string) => d.split("-").reverse().join("/");
const ultimoDelMese = (mese: string) => new Date(Date.UTC(Number(mese.slice(0, 4)), Number(mese.slice(5, 7)), 0)).toISOString().slice(0, 10);
const mesePiu = (mese: string, n: number) => new Date(Date.UTC(Number(mese.slice(0, 4)), Number(mese.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);

/** Di quale mese si può segnare un lavoro: fino al mese scorso, a quello in corso o al prossimo (lo Zucchetti si prepara prima). Null = va bene. */
export function erroreMeseLavoro(mese: string, oggi: string, finoA: "finito" | "in-corso" | "prossimo"): string | null {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(mese)) return "Il mese non è scritto bene.";
  const ultimo = mesePiu(oggi.slice(0, 7), finoA === "finito" ? -1 : finoA === "in-corso" ? 0 : 1);
  if (mese <= ultimo) return null;
  return finoA === "finito" ? "Il mese non è ancora finito." : "Il mese non è ancora cominciato.";
}

/** Un passo di cui il sito sa se è fatto. */
export type PassoSaputo = { fatto: boolean; nota?: string; resta?: string };
/** Una riga del registro: il giorno di Roma in cui è stata scritta e i suoi conteggi. */
export type RigaLavoro = { il: string; meta: unknown };

/** Che cosa la Verifica GLS ha potuto controllare davvero: `giri` = il log arriva fino all'ultimo giorno con ore del file presenze. */
export type ControlliGls = { giri: boolean; malattie: boolean; timbrature: boolean; orario: boolean };
export type TracciaVerificaGls = { mese: string; /** l'ultimo giorno con ore nel file presenze */ finoA: string; righe: number; persone: number; controlli: ControlliGls };

/** Quello che la Verifica GLS lascia scritto è uguale all'ultima riga del mese? Allora non se ne scrive un'altra. */
export function stessaTraccia(ultima: RigaLavoro, t: TracciaVerificaGls): boolean {
  const m = oggetto(ultima.meta), c = oggetto(m.controlli);
  return m.mese === t.mese && m.finoA === t.finoA && m.righe === t.righe && m.persone === t.persone && (Object.keys(t.controlli) as (keyof ControlliGls)[]).every((k) => c[k] === t.controlli[k]);
}

const oggetto = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const verifica = (r: RigaLavoro) => {
  const m = oggetto(r.meta), c = oggetto(m.controlli);
  return { il: r.il, finoA: typeof m.finoA === "string" ? m.finoA : "", righe: typeof m.righe === "number" ? m.righe : 0, giri: c.giri === true, orario: c.orario === true };
};

/**
 * Lo Zucchetti di GLS del mese è compilato? Sì se è stato scaricato compilato dal sito, o se la Verifica GLS ne ha aperto uno
 * con gli orari. Null = non si sa: il sito ha cominciato a tenerne traccia a mese già iniziato. `daQuando` = la prima riga in assoluto.
 */
export function zucchettiGlsFatto(x: { mese: string; zucchetti: readonly RigaLavoro[]; verifiche: readonly RigaLavoro[]; daQuando: string | null }): PassoSaputo | null {
  const ultimo = x.zucchetti.map((r) => r.il).sort().at(-1);
  if (ultimo) return { fatto: true, nota: `compilato il ${gma(ultimo)}` };
  if (x.verifiche.some((r) => verifica(r).orario)) return { fatto: true, nota: "gli orari ci sono" };
  return x.daQuando && x.daQuando < `${x.mese}-01` ? { fatto: false } : null;
}

/**
 * Le presenze di GLS del mese sono verificate? Solo se il controllo è arrivato in fondo al mese (l'ultimo giorno lavorativo) e
 * ha potuto guardare chi era in giro. Le righe trovate non lo fermano: restano dette. Null = non si sa (vedi sopra).
 */
export function verificaGlsFatta(x: { mese: string; verifiche: readonly RigaLavoro[]; daQuando: string | null; festivi: Festivo[] }): PassoSaputo | null {
  const fine = ultimoLavorativo(x.mese, "GLS", x.festivi) ?? ultimoDelMese(x.mese);
  const righe = x.verifiche.map(verifica).sort((a, b) => a.il.localeCompare(b.il)), buona = righe.filter((r) => r.finoA >= fine && r.giri).at(-1);
  if (buona) return { fatto: true, nota: `l'ultima il ${gma(buona.il)}`, resta: buona.righe ? `${buona.righe} ${buona.righe === 1 ? "riga" : "righe"} da guardare nella Verifica GLS del ${ggmm(buona.il)}` : undefined };
  const ultima = righe.at(-1);
  if (ultima) return { fatto: false, nota: ultima.finoA < fine ? `l'ultima arriva al ${ggmm(ultima.finoA)}` : "l'ultima non ha potuto guardare chi era in giro: manca il log, o si ferma prima" };
  return x.daQuando && x.daQuando <= ultimoDelMese(x.mese) ? { fatto: false } : null;
}

/** Il foglio della stima di metà mese scaricato: quando, e fino a che giorno arriva. */
export type FoglioMeta = { il: string; giorno: number };
export const foglioMeta = (r: RigaLavoro): FoglioMeta => { const m = oggetto(r.meta); return { il: r.il, giorno: typeof m.giorno === "number" ? m.giorno : 0 }; };

/** A chi si mandano i tracking completi: i dipendenti a payroll, i somministrati ad Adecco. */
export const DESTINATARI = ["PAYROLL", "ADECCO"] as const;
export type Destinatario = (typeof DESTINATARI)[number];
export const INVIO: Record<Destinatario, { titolo: string; gruppo: "SIC" | "STD" }> = {
  PAYROLL: { titolo: "Dipendenti mandati a payroll", gruppo: "SIC" },
  ADECCO: { titolo: "Somministrati mandati ad Adecco", gruppo: "STD" },
};
/** `righe` = quante persone avevano le ore del mese salvate sul sito quando è stato segnato. */
export type Invio = { il: string; da: string | null; righe: number };
export type Invii = Record<Destinatario, Invio | null>;

/** Lo stato delle due spunte dalle righe del registro, in qualunque ordine: per ognuna vale l'ultima, e un annullamento la toglie. */
export function statoInvii(righe: readonly { /** data e ora */ il: string; da: string | null; meta: unknown }[]): Invii {
  const out: Invii = { PAYROLL: null, ADECCO: null };
  for (const r of [...righe].sort((a, b) => a.il.localeCompare(b.il))) {
    const m = oggetto(r.meta), a = DESTINATARI.find((d) => d === m.destinatario);
    if (a) out[a] = m.segnato === true ? { il: r.il, da: r.da, righe: typeof m.righe === "number" ? m.righe : 0 } : null;
  }
  return out;
}

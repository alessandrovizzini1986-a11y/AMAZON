import { ultimoLavorativo, type Festivo } from "@/domain/costi/festivi";

/**
 * La traccia dei lavori che non salvano niente nel sito (lo Zucchetti di GLS compilato, la Verifica GLS, il foglio di metà
 * mese, i tracking mandati): una riga nel registro attività con il mese e dei conteggi, **mai nomi di lavoratori**. Serve
 * solo ai passi (`percorso.ts`): nessun numero del sito la legge, e per questo non rinfresca i conti in cache
 * (`src/lib/versioneDati.ts` salta le azioni «lavori.»).
 * Un lavoro di cui il sito non teneva ancora traccia non è «da fare» e nemmeno fatto: non si sa (`NON_SO`), e la fascia lo dice.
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
/** Il sito non può sapere se quel lavoro è stato fatto. Diverso da «non è un passo di questa persona», che è null. */
export const NON_SO = "non-so";
export type StatoLavoro = PassoSaputo | typeof NON_SO;
/** Una riga del registro: il giorno di Roma in cui è stata scritta e i suoi conteggi. */
export type RigaLavoro = { il: string; meta: unknown };

/** Che cosa la Verifica GLS ha potuto controllare davvero: `giri` = il log arriva fino all'ultimo giorno con ore del file presenze; `malattie` = i certificati bastano a giudicarle tutte. */
export type ControlliGls = { giri: boolean; malattie: boolean; timbrature: boolean; orario: boolean };
export type TracciaVerificaGls = { mese: string; /** l'ultimo giorno con ore nel file presenze */ finoA: string; /** righe da guardare, e di quante persone sono */ righe: number; persone: number; /** persone da guardare nella tabella Badgebox: si contano a parte, non sono righe */ badgebox: number; /** giorni con ore lavorate che nel log mancano in mezzo */ senzaLog: number; controlli: ControlliGls };

/** Quello che la Verifica GLS lascia scritto è uguale all'ultima riga del mese? Allora non se ne scrive un'altra. */
export function stessaTraccia(ultima: RigaLavoro, t: TracciaVerificaGls): boolean {
  const m = oggetto(ultima.meta), c = oggetto(m.controlli);
  return m.mese === t.mese && m.finoA === t.finoA && m.righe === t.righe && m.persone === t.persone && numero(m.badgebox) === t.badgebox && m.senzaLog === t.senzaLog && (Object.keys(t.controlli) as (keyof ControlliGls)[]).every((k) => c[k] === t.controlli[k]);
}

const oggetto = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const numero = (x: unknown) => (typeof x === "number" ? x : 0);
const verifica = (r: RigaLavoro) => {
  const m = oggetto(r.meta), c = oggetto(m.controlli);
  return { il: r.il, finoA: typeof m.finoA === "string" ? m.finoA : "", righe: numero(m.righe), badgebox: numero(m.badgebox), senzaLog: numero(m.senzaLog), giri: c.giri === true, malattie: c.malattie === true, orario: c.orario === true };
};

/**
 * Lo Zucchetti di GLS del mese è compilato? Sì se è stato scaricato compilato dal sito, o se la Verifica GLS ne ha aperto uno
 * con gli orari. `NON_SO`: il sito ha cominciato a tenerne traccia a mese già iniziato. `daQuando` = la prima riga in assoluto.
 */
export function zucchettiGlsFatto(x: { mese: string; zucchetti: readonly RigaLavoro[]; verifiche: readonly RigaLavoro[]; daQuando: string | null }): StatoLavoro {
  const ultimo = x.zucchetti.map((r) => r.il).sort().at(-1);
  if (ultimo) return { fatto: true, nota: `compilato il ${gma(ultimo)}` };
  if (x.verifiche.some((r) => verifica(r).orario)) return { fatto: true, nota: "gli orari ci sono" };
  return x.daQuando && x.daQuando < `${x.mese}-01` ? { fatto: false } : NON_SO;
}

/**
 * Le presenze di GLS del mese sono verificate? Solo se il controllo è arrivato in fondo al mese (l'ultimo giorno lavorativo) e
 * ha potuto guardare chi era in giro. Non lo fermano, ma restano detti: le righe trovate, le persone del controllo Badgebox, i giorni che nel log mancano in mezzo
 * al mese e le malattie che i certificati non permettono di giudicare. `NON_SO` come sopra.
 */
export function verificaGlsFatta(x: { mese: string; verifiche: readonly RigaLavoro[]; daQuando: string | null; festivi: Festivo[] }): StatoLavoro {
  const fine = ultimoLavorativo(x.mese, "GLS", x.festivi) ?? ultimoDelMese(x.mese);
  const righe = x.verifiche.map(verifica).sort((a, b) => a.il.localeCompare(b.il)), buona = righe.filter((r) => r.finoA >= fine && r.giri).at(-1);
  if (buona) {
    const resta = [
      buona.righe ? `${buona.righe} ${buona.righe === 1 ? "riga" : "righe"} da guardare nella verifica delle presenze GLS del ${ggmm(buona.il)}` : "",
      buona.badgebox ? `${buona.badgebox} ${buona.badgebox === 1 ? "persona" : "persone"} da guardare nel controllo Badgebox, fatto il ${ggmm(buona.il)}` : "",
      buona.senzaLog ? `${buona.senzaLog} ${buona.senzaLog === 1 ? "giorno che nel log manca" : "giorni che nel log mancano"}, in cui non si è guardato chi era in giro` : "",
      buona.malattie ? "" : "le malattie, non ancora confrontate tutte con i certificati",
    ].filter(Boolean).join("; ");
    return { fatto: true, nota: `l'ultima il ${gma(buona.il)}`, resta: resta || undefined };
  }
  const ultima = righe.at(-1);
  if (ultima) return { fatto: false, nota: ultima.finoA < fine ? `l'ultima arriva al ${ggmm(ultima.finoA)}` : "l'ultima non ha potuto guardare chi era in giro: manca il log, o si ferma prima" };
  return x.daQuando && x.daQuando <= ultimoDelMese(x.mese) ? { fatto: false } : NON_SO;
}

/** Il foglio della stima di metà mese scaricato: quando, fino a che giorno arriva e quanti file mancavano (tracking e presenze GLS). */
export type FoglioMeta = { il: string; giorno: number; mancano: number };
export const foglioMeta = (r: RigaLavoro): FoglioMeta => { const m = oggetto(r.meta); return { il: r.il, giorno: numero(m.giorno), mancano: numero(m.mancano) }; };

/** A chi si mandano i tracking completi: i dipendenti a payroll, i somministrati ad Adecco. */
export const DESTINATARI = ["PAYROLL", "ADECCO"] as const;
export type Destinatario = (typeof DESTINATARI)[number];
export const INVIO: Record<Destinatario, { titolo: string; /** lo stesso, come cosa da fare: il sito non manda niente, si segna soltanto */ passo: string; gruppo: "SIC" | "STD" }> = {
  PAYROLL: { titolo: "Dipendenti mandati all'ufficio paghe", passo: "Segna quando mandi i dipendenti all'ufficio paghe", gruppo: "SIC" },
  ADECCO: { titolo: "Somministrati mandati ad Adecco", passo: "Segna quando mandi i somministrati ad Adecco", gruppo: "STD" },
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

// Tracking contro certificati di malattia, giorno per giorno (titolare 20/12/2026: «il sito intelligente deve poter capire
// anche le malattie, così fa check con i tracking»). Puro: niente rete, niente database.
//
// Il tracking dice, per ogni persona e giorno, cosa ha scritto la station (lavoro, malattia, ferie…). Il registro dei
// certificati dice per quali giorni c'è un certificato. Messi insieme danno tre segnali:
//  1. malattia nel tracking senza certificato;
//  2. giorno lavorato con un certificato in corso;
//  3. ferie o permesso nel tracking in un giorno coperto da un certificato.
// Sono segnali da verificare, non errori certi: il tracking può essere scritto male e il registro può non avere ancora
// un certificato. Per questo ogni conto dice fin dove ha potuto guardare.

import type { Lavoratore, Voce } from "@/domain/presenze/lavoratori";
import { LAVORO, ultimoGiornoCompilato } from "@/domain/presenze/lavoratori";
import { estremiMese, type Certificato, type Intervallo } from "./certificati";

/**
 * Un giorno del tracking in una lettera: `.` niente (riposo o non compilato), `L` lavoro, `M` malattia, `m` malattia e
 * lavoro nello stesso giorno, `I` infortunio, `F` ferie, `R` ROL o ex festività, `P` permessi (104, sindacali, altri),
 * `N` assenza non retribuita. Con più assenze nello stesso giorno vince la prima di questo elenco.
 */
export const LETTERE = [".", "L", "M", "m", "I", "F", "R", "P", "N"] as const;
export type Lettera = (typeof LETTERE)[number];
export const NOME_LETTERA: Record<Lettera, string> = { ".": "niente", L: "lavoro", M: "malattia", m: "malattia e lavoro", I: "infortunio", F: "ferie", R: "ROL o ex festività", P: "permesso", N: "assenza non retribuita" };
export const GIORNI_VALIDI = /^[.LMmIFRPN]{28,31}$/;

const ASSENZE: [Voce[], Lettera][] = [[["INFORTUNIO"], "I"], [["FERIE"], "F"], [["ROL", "ExF"], "R"], [["104", "PERM_SIND", "ALTRI_PERM"], "P"], [["PERM_NR", "ASS_INGIUST"], "N"]];

export function letteraGiorno(voci: Partial<Record<Voce, number>> | undefined): Lettera {
  if (!voci) return ".";
  const ha = (v: Voce) => (voci[v] ?? 0) > 0;
  const lavoro = LAVORO.some(ha);
  if (ha("MALATTIA")) return lavoro ? "m" : "M";
  for (const [vv, l] of ASSENZE) if (vv.some(ha)) return l;
  return lavoro ? "L" : ".";
}

const pad = (n: number) => String(n).padStart(2, "0");
/** I giorni del mese, in ordine (AAAA-MM-GG). */
export function giorniDelMese(mese: string): string[] {
  const n = Number(estremiMese(mese).ultimo.slice(8));
  return Array.from({ length: n }, (_, i) => `${mese}-${pad(i + 1)}`);
}

export type PersonaGiorni = { cf: string; nome: string; matricola: string; giorni: string };
export type GiorniStation = { station: string; finoAl: string | null; persone: PersonaGiorni[]; senzaCf: number };

/**
 * Dal tracking letto (una station, un mese) alle lettere per persona. Chi non ha il codice fiscale non si può abbinare ai
 * certificati: si conta a parte. Se la stessa persona compare due volte nel file vale, giorno per giorno, la riga che dice
 * qualcosa.
 */
export function giorniDaTracking(lavoratori: Lavoratore[], mese: string, station: string): GiorniStation {
  const giorni = giorniDelMese(mese);
  const per = new Map<string, PersonaGiorni>();
  let senzaCf = 0;
  for (const l of lavoratori) {
    const cf = l.cf.trim().toUpperCase();
    if (!/^[A-Z0-9]{16}$/.test(cf)) { senzaCf++; continue; }
    const lettere = giorni.map((d) => letteraGiorno(l.giorni[d]));
    const gia = per.get(cf);
    if (gia) gia.giorni = [...gia.giorni].map((x, i) => (x === "." ? lettere[i] : x)).join("");
    else per.set(cf, { cf, nome: l.nome, matricola: l.matricola, giorni: lettere.join("") });
  }
  return { station, finoAl: ultimoGiornoCompilato(lavoratori.map((l) => ({ giorni: Object.fromEntries(Object.entries(l.giorni).filter(([d]) => d.startsWith(mese))) }))), persone: [...per.values()], senzaCf };
}

export type RigaGiorni = { cf: string; nome: string; station: string; giorni: string[]; cosa?: string };
export type ControlloGiorni = {
  mese: string;
  /** malattia nel tracking, nessun certificato che copre quel giorno */
  senzaCertificato: RigaGiorni[];
  /** giorni di solo lavoro nel tracking, dentro un certificato (il primo giorno di una malattia nuova non conta) */
  lavoroConCertificato: RigaGiorni[];
  /** ferie, ROL o permessi nel tracking in giorni coperti da un certificato */
  altraAssenza: RigaGiorni[];
  /**
   * Ogni giorno di malattia del tracking e come sta con i certificati: senza certificato, coperto, o non ancora giudicabile
   * (i certificati di quei giorni non sono arrivati). Serve a chi deve dire, di un giorno preciso, se il certificato c'è.
   */
  malattiaGiorni: { cf: string; station: string; senza: string[]; coperti: string[]; attesa: string[] }[];
  /** su cosa ha lavorato il controllo */
  copertura: {
    station: { station: string; finoAl: string | null; persone: number; senzaCf: number }[];
    stationSenzaTracking: string[];
    persone: number; senzaCf: number;
    /** persone con almeno un giorno di malattia nel tracking */
    conMalattia: number;
    giorniMalattia: number;
    /** giorni di malattia che il registro non permette di giudicare (certificati di quei giorni non ancora o mai arrivati) */
    nonGiudicabili: number;
    /** fino a che giorno il registro permette di dire «manca il certificato» (null = per questo mese non si può dire) */
    giudicatoFinoAl: string | null;
  };
};

const piu = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const tra = (d: string, i: Intervallo) => d >= i.da && d <= i.a;

/**
 * Il confronto. `registro` = da quando a quando il sito ha i certificati (per giorno di rilascio) e i giorni di rilascio
 * che mancano. Una malattia che comincia il giorno G ha il certificato rilasciato il giorno G o il giorno dopo: quindi
 * «manca il certificato» si può dire solo se il registro ha tutti e due quei giorni. I giorni di malattia attaccati si
 * giudicano insieme, dal primo.
 */
export function controlloGiorni(mese: string, stazioni: GiorniStation[], certificati: Certificato[], registro: { dal: string | null; finoAl: string | null; buchi: Intervallo[] }, tutteLeStation: string[] = []): ControlloGiorni {
  const giorni = giorniDelMese(mese);
  const perCf = new Map<string, Certificato[]>();
  for (const c of certificati) { const k = c.cf.toUpperCase(); perCf.set(k, [...(perCf.get(k) ?? []), c]); }
  const fineDi = (c: Certificato) => c.fine ?? c.prognosiClinica ?? c.inizio;
  const giudicabile = (primo: string) => !!registro.dal && !!registro.finoAl && primo >= registro.dal && piu(primo, 1) <= registro.finoAl && !registro.buchi.some((b) => tra(primo, b) || tra(piu(primo, 1), b));
  const out: ControlloGiorni = {
    mese, senzaCertificato: [], lavoroConCertificato: [], altraAssenza: [], malattiaGiorni: [],
    copertura: { station: [], stationSenzaTracking: tutteLeStation.filter((s) => !stazioni.some((x) => x.station === s)), persone: 0, senzaCf: 0, conMalattia: 0, giorniMalattia: 0, nonGiudicabili: 0,
      giudicatoFinoAl: registro.finoAl && registro.dal && piu(registro.finoAl, -1) >= giorni[0] && registro.dal <= giorni[giorni.length - 1] ? [piu(registro.finoAl, -1), giorni[giorni.length - 1]].sort()[0] : null },
  };
  for (const st of stazioni) {
    out.copertura.station.push({ station: st.station, finoAl: st.finoAl, persone: st.persone.length, senzaCf: st.senzaCf });
    out.copertura.persone += st.persone.length; out.copertura.senzaCf += st.senzaCf;
    for (const p of st.persone) {
      const cs = perCf.get(p.cf) ?? [];
      const copre = (d: string) => cs.filter((c) => c.inizio <= d && fineDi(c) >= d);
      const senza: string[] = [], lavoro: string[] = [], altra: string[] = [], cosa = new Set<string>(), coperti: string[] = [], attesa: string[] = [];
      let malattia = 0, primoDelGruppo: string | null = null;
      giorni.forEach((d, i) => {
        const l = (p.giorni[i] ?? ".") as Lettera, coperto = copre(d);
        if (l === "M" || l === "m") {
          malattia++;
          if (coperto.length) { primoDelGruppo = null; coperti.push(d); return; }
          primoDelGruppo ??= d;
          if (giudicabile(primoDelGruppo)) senza.push(d); else { out.copertura.nonGiudicabili++; attesa.push(d); }
          return;
        }
        primoDelGruppo = null;
        if (!coperto.length) return;
        // il giorno in cui comincia una malattia nuova si può aver lavorato prima della visita: non si segnala
        if (l === "L" && !coperto.some((c) => c.inizio === d && c.tipo !== "CONT")) lavoro.push(d);
        if (l === "F" || l === "R" || l === "P" || l === "N") { altra.push(d); cosa.add(NOME_LETTERA[l]); }
      });
      if (malattia) { out.copertura.conMalattia++; out.copertura.giorniMalattia += malattia; out.malattiaGiorni.push({ cf: p.cf, station: st.station, senza: [...senza], coperti, attesa }); }
      const riga = (g: string[], c?: string): RigaGiorni => ({ cf: p.cf, nome: p.nome, station: st.station, giorni: g, ...(c ? { cosa: c } : {}) });
      if (senza.length) out.senzaCertificato.push(riga(senza));
      if (lavoro.length) out.lavoroConCertificato.push(riga(lavoro));
      if (altra.length) out.altraAssenza.push(riga(altra, [...cosa].join(", ")));
    }
  }
  const ord = (a: RigaGiorni, b: RigaGiorni) => a.station.localeCompare(b.station) || a.nome.localeCompare(b.nome);
  out.senzaCertificato.sort(ord); out.lavoroConCertificato.sort(ord); out.altraAssenza.sort(ord);
  out.copertura.station.sort((a, b) => a.station.localeCompare(b.station));
  return out;
}

/** «3, 4 e 5 nov» → i giorni di una riga in poche parole: i giorni di fila diventano «3–5». */
export function giorniInParole(giorni: string[]): string {
  const g = [...giorni].sort(), pezzi: string[] = [];
  for (let i = 0; i < g.length; i++) {
    let j = i;
    while (j + 1 < g.length && g[j + 1] === piu(g[j], 1)) j++;
    const n = (d: string) => String(Number(d.slice(8)));
    pezzi.push(j > i ? `${n(g[i])}–${n(g[j])}` : n(g[i]));
    i = j;
  }
  return pezzi.join(", ");
}

export const totaleGiorni = (righe: RigaGiorni[]) => righe.reduce((a, r) => a + r.giorni.length, 0);

/** Come sta un giorno di malattia con i certificati. Null = quel giorno nel tracking non è malattia (o la persona non c'è). */
export type StatoCertificato = "senza" | "coperto" | "attesa";
export function statoCertificato(c: Pick<ControlloGiorni, "malattiaGiorni">, cf: string, giorno: string): StatoCertificato | null {
  for (const m of c.malattiaGiorni) {
    if (m.cf !== cf.toUpperCase()) continue;
    if (m.senza.includes(giorno)) return "senza";
    if (m.coperti.includes(giorno)) return "coperto";
    if (m.attesa.includes(giorno)) return "attesa";
  }
  return null;
}
/** La frase sul certificato da attaccare a una riga: dice solo se c'è, mai cosa c'è scritto. */
export const fraseCertificato = (s: StatoCertificato | null) =>
  s === "senza" ? " Per quel giorno non risulta un certificato." : s === "coperto" ? " Per quel giorno risulta anche un certificato di malattia." : s === "attesa" ? " I certificati di quel giorno non sono ancora arrivati." : "";

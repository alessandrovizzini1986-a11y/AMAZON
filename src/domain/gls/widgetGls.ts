import { giornoDellaSettimana, riepilogo, type RigaGiorno, type SogliePerformance } from "@/domain/gls/controllo";

/**
 * GLS nel connettore per Claude (widget del telefono): solo conteggi del deposito, mai palmari, autisti, zone o importi.
 * Nessun conto nuovo: sono le righe di «Com'è andata GLS» (`datiControlloGls`). La settimana va da lunedì a domenica.
 * null = dato mancante, non zero. `oggi.live` = il provvisorio di Bettermile, null se oggi nessuno ha letto i giri.
 */
export type NumeriGls = {
  rotte: number; /** spedizioni affidate */ affidate: number; consegnate: number;
  /** la produttività: affidate ÷ rotte, un decimale */ affidatePerRotta: number | null;
  /** consegnate ÷ affidate × 100, un decimale */ consegnatePct: number | null;
};
export type LiveGls = NumeriGls & { /** quando sono stati letti i giri in corso */ alle: string };
export type WidgetGls = {
  oggi: { data: string; /** spedizioni previste da GLS; 0 = deposito chiuso */ previste: number | null; live: LiveGls | null };
  ultimoGiorno: (NumeriGls & { data: string; previste: number | null }) | null;
  settimana: {
    dal: string; al: string; /** ultimo giorno con il mandato */ finoAl: string | null; /** giorni di lavoro contati */ giorni: number;
    /** giorni passati, da lunedì a sabato, senza il mandato: i numeri non li contengono */ senzaMandato: string[];
    numeri: NumeriGls | null; /** gli stessi giorni della settimana prima; null se non ci sono tutti */ stessiGiorniPrima: NumeriGls | null;
  };
  storico: { giorni: (NumeriGls & { data: string })[]; settimane: (NumeriGls & { dal: string; giorni: number; completa: boolean })[] };
  /** soglie del semaforo su `consegnatePct`, dai giorni dell'ultimo anno; null = storico troppo corto */
  soglie: { giallo: number | null; rosso: number | null; campione: number };
};

export const GIORNI_STORICO = 10, SETTIMANE_STORICO = 8;
const piu = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const uno = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);
const pct = (x: number | null) => (x === null ? null : Math.round(x * 1000) / 10);

/** Somme, e rapporti come somma ÷ somma; null se non c'è nessun giorno con il mandato. */
function numeri(righe: readonly RigaGiorno[]): NumeriGls | null {
  const r = riepilogo(righe);
  return r.giorniConMandato ? { rotte: r.rotte, affidate: r.affidate, consegnate: r.consegnate, affidatePerRotta: uno(r.affidatePerRotta), consegnatePct: pct(r.performance) } : null;
}

export function widgetGls(righe: readonly RigaGiorno[], soglie: SogliePerformance, oggi: string, festivi: ReadonlySet<string>, live: LiveGls | null = null): WidgetGls {
  const per = new Map(righe.map((g) => [g.data, g]));
  const lunedi = piu(oggi, -giornoDellaSettimana(oggi));
  // un mandato può arrivare solo per i giorni passati: quello di oggi, se c'è già, è a metà
  const settimana = (dal: string) => {
    const passati = Array.from({ length: 7 }, (_, i) => piu(dal, i)).filter((d) => d < oggi);
    const con = passati.flatMap((d) => (per.get(d)?.volumi ? [per.get(d)!] : []));
    // domeniche e feste non si lavora; un giorno previsto a zero da GLS è un giorno chiuso
    return { con, senza: passati.filter((d) => giornoDellaSettimana(d) < 6 && !festivi.has(d) && !per.get(d)?.volumi && per.get(d)?.fcast !== 0) };
  };
  const ora = settimana(lunedi), prima = ora.con.map((g) => per.get(piu(g.data, -7)));
  const operativi = righe.filter((g) => g.operativo && g.data < oggi), ultimo = operativi.at(-1);
  const settimane = Array.from({ length: SETTIMANE_STORICO }, (_, i) => piu(lunedi, -7 * (SETTIMANE_STORICO - i))).flatMap((dal) => {
    const s = settimana(dal), n = numeri(s.con);
    return n && n.rotte ? [{ dal, giorni: s.con.filter((g) => g.operativo).length, completa: !s.senza.length, ...n }] : [];
  });
  return {
    oggi: { data: oggi, previste: per.get(oggi)?.fcast ?? null, live },
    ultimoGiorno: ultimo ? { data: ultimo.data, previste: ultimo.fcast, ...numeri([ultimo])! } : null,
    settimana: {
      dal: lunedi, al: piu(lunedi, 6), finoAl: ora.con.at(-1)?.data ?? null, giorni: ora.con.filter((g) => g.operativo).length, senzaMandato: ora.senza,
      numeri: numeri(ora.con), stessiGiorniPrima: prima.length && prima.every((g) => g?.volumi) ? numeri(prima as RigaGiorno[]) : null,
    },
    storico: { giorni: operativi.slice(-GIORNI_STORICO).map((g) => ({ data: g.data, ...numeri([g])! })), settimane },
    soglie: { giallo: pct(soglie.giallo), rosso: pct(soglie.rosso), campione: soglie.campione },
  };
}

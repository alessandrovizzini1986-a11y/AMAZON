/**
 * La proposta di tariffa GLS per l'assistente (titolare 30/12/2026: «qualsiasi domanda la può porre lì sul progetto tariffe»). Pure: il testo
 * da leggere e i parametri di una prova, controllati. Solo quello che c'è nella pagina e nel suo Excel: niente appunti né altri file.
 */
import type { Proposta } from "./proposta";
import { parametriDelFile, provaProposta, type Copre, type Parametri } from "./provaProposta";

const n = (x: number, d = 0) => x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
const riga = (nome: string, v: readonly (number | string | null)[], d = 0) => `${nome} | ${v.map((x) => (x === null ? "da concordare" : typeof x === "number" ? n(x, d) : x)).join(" | ")}`;

export function propostaInTesto(p: Proposta): string {
  const { prezzo: z, conti: c, anno: a, adeguamento: ad, alternative: al } = p, per = `Voce | ${p.periodi.join(" | ")}`, mesi = `Voce | ${a.mesi.join(" | ")}`;
  const parti: [string, string[]][] = [
    ["Prezzo e impegni", [per, riga("Affidate per rotta alla partenza", z.partenza, 1), riga("Affidate per rotta, impegno a fine periodo", z.impegno), riga("Consegnate su 100, obiettivo e non impegno", z.consegnate), riga("Capacità massima al giorno, spedizioni affidate", z.capacita), riga("Tariffa € a spedizione affidata", z.spedizione, 2), riga("La stessa, € a rotta", z.rotta), riga("Rotta annullata (abort), € a rotta", z.abort)]],
    [`Aumento del contratto nazionale (GLS copre: ${ad.cosa})${ad.cosa === "Giugno" ? ". Parte dal 1° giugno 2027: nella colonna di maggio–agosto i valori valgono da giugno, a maggio resta la tariffa senza aumento" : ""}`, [per, riga("Aumento %", ad.pct.map((x) => x * 100), 1), riga("Tariffa con l'aumento, € a spedizione", ad.tariffaSpedizione, 2), riga("La stessa, € a rotta", ad.tariffaRotta, 2)]],
    ["Alternative, prima dell'aumento", [per, riga("Due tariffe: furgoni e cassonati, € a spedizione", al.furgoni, 2), riga("Due tariffe: sponde e motrici, € a rotta", al.pesanti), riga("Sabato a chiamata, € a rotta", al.sabato)]],
    ["Condizioni chieste a GLS", p.condizioni.map((x) => `- ${x}`)],
    [`Costo di una rotta, € (esodo nel prezzo: ${c.esodo}; premio di risultato contato al ${n(c.quotaPremio * 100)}%)`, [per, ...c.costo.map((v) => riga(v.nome, v.valori, 1)), riga("COSTO DI UNA ROTTA", c.totale, 1), riga("Esodo e penali", c.esodoPenali, 1), riga("Struttura 7%", c.struttura, 1), riga("Sotto questo prezzo si perde", c.pareggio, 1), riga("Prezzo con il margine pieno", c.pieno, 1), riga("Prezzo minimo con gli aumenti 2027", c.minimo, 1)]],
    ["Quanto ci resta, € al mese", [per, riga("Con i costi del 2026", c.resta26), riga("Con gli aumenti 2027, senza chiedere niente", c.resta27), riga("Con gli aumenti e l'aumento chiesto a GLS", c.restaAdeguato), riga("Rischio: il prezzo scende ma le spedizioni per rotta no (costi 2026)", c.fermi), riga("Costo del contratto nazionale", c.aumenti.contratto), riga("Costo del premio di risultato", c.aumenti.premio), ...c.scelte.map((v) => riga(`Se GLS copre: ${v.nome}`, v.valori))]],
    ["Persone, mezzi e volumi", [per, riga("Autisti + motricisti", c.autisti), riga("Autisti ancora da far uscire a inizio periodo", c.daUscire, 1), riga("Interinali in media", c.interinali, 1), riga("Coordinatori + ufficio", c.ufficio), riga("Mezzi", c.mezzi), riga("Rotte al mese", c.rotte), riga("Spedizioni al mese", c.spedizioni), riga("Malattie, infortuni e congedi su 100 giornate (senza ferie e ROL)", c.assenze.map((x) => x * 100), 1), ...(p.base.ferie ? [riga("Ferie e ROL su 100 giornate: un diritto, restano uguali", c.assenze.map(() => p.base.ferie! * 100), 1)] : []), riga("Responsabili che escono a consegnare", c.responsabili), riga("Giorni al mese di ogni responsabile", c.giorniResponsabili)]],
    ["Il 2026 vero, senza carburante, elettricità, pedaggi e alberghi", [mesi, riga("Spedizioni affidate", a.affidate), riga("Rotte", a.rotte), riga("Affidate per rotta", a.perRotta, 1), ...a.costi.map((v) => riga(`${v.nome}, €`, v.valori)), riga("Tutti i costi, €", a.totale), riga("Fatturato, €", a.fatturato), riga("Costo di una rotta, €", a.costoRotta), riga("Fatturato di una rotta, €", a.fatturatoRotta), riga("Costo di una spedizione, €", a.costoSpedizione, 2)]],
    ["Giornate del 2026", ["Giornate | Quante | Affidate per rotta | Furgoni e cassonati | Sponde e motrici | Consegnate su 100 | Ritiri fatti per rotta", ...a.giornate.map((g) => riga(g.nome, g.valori, 1))]],
    ["Le tre ipotesi", [`Voce | ${p.ipotesi.nomi.join(" | ")}`, ...p.ipotesi.righe.map((r) => riga(r.nome, r.testi))]],
    ["In breve, dal file", [...a.frasi, ...c.frasi, ...p.ipotesi.frasi].map((x) => `- ${x}`)],
    ["Spiegazioni scritte nel file, riga per riga", (p.spiegazioni ?? []).map((x) => `- ${x}`)],
    ["Cosa manca", p.mancano.map((x) => `- ${x}`)],
  ];
  return parti.filter(([, r]) => r.length).map(([t, r]) => `## ${t}\n${r.join("\n")}`).join("\n\n");
}

/** Quello che l'assistente può cambiare: un valore per tutti i periodi, o quattro (null = come nel file). */
export type Mosse = { responsabili?: unknown; giorni?: unknown; assenze?: unknown; perRotta?: unknown; prezzo?: unknown; spedizioni?: unknown; cassonati?: unknown; premio?: unknown; esodo?: unknown; copre?: unknown; fissa?: unknown };
const COPRE: Copre[] = ["Niente", "Giugno", "Contratto", "Tutto", "Fissa"];
const LIMITI = { responsabili: [0, 20, 1], giorni: [0, 26, 1], assenze: [0, 60, 100], perRotta: [20, 150, 1], prezzo: [100, 900, 1], spedizioni: [10_000, 300_000, 1], cassonati: [0, 20, 1], premio: [0, 100, 100], fissa: [0, 30, 100] } as const;

/** I parametri del file con le mosse chieste, o che cosa non va. Una percentuale si scrive intera: 23 = 23%. */
export function parametriConMosse(p: Proposta, m: Mosse): Parametri | string {
  const x = parametriDelFile(p), male: string[] = [];
  const uno = (k: keyof typeof LIMITI, v: unknown, prima: number): number => {
    if (v === null || v === undefined) return prima;
    const [min, max, per] = LIMITI[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) { male.push(`${k}: da ${min} a ${max}`); return prima; }
    return v / per;
  };
  const quattro = (k: "responsabili" | "giorni" | "assenze" | "perRotta" | "prezzo", v: unknown) => {
    if (v === null || v === undefined) return x[k];
    if (!Array.isArray(v) || v.length !== 4) { male.push(`${k}: servono quattro valori, uno per periodo`); return x[k]; }
    return x[k].map((prima, i) => uno(k, v[i], prima));
  };
  if (m.copre !== undefined && m.copre !== null && !COPRE.includes(m.copre as Copre)) male.push(`copre: ${COPRE.join(", ")}`);
  const y: Parametri = {
    responsabili: quattro("responsabili", m.responsabili), giorni: quattro("giorni", m.giorni), assenze: quattro("assenze", m.assenze), perRotta: quattro("perRotta", m.perRotta), prezzo: quattro("prezzo", m.prezzo),
    spedizioni: uno("spedizioni", m.spedizioni, x.spedizioni), cassonati: uno("cassonati", m.cassonati, x.cassonati), quotaPremio: uno("premio", m.premio, x.quotaPremio), fissa: uno("fissa", m.fissa, x.fissa),
    esodo: typeof m.esodo === "boolean" ? m.esodo : x.esodo, copre: COPRE.includes(m.copre as Copre) ? (m.copre as Copre) : x.copre,
  };
  return male.length ? `Non si può provare: ${[...new Set(male)].join("; ")}.` : y;
}
/** Il risultato di una prova, accanto a quello del file. */
export function provaInTesto(p: Proposta, y: Parametri): string {
  const e = provaProposta(p, y), f = provaProposta(p, parametriDelFile(p)), per = `Voce | ${p.periodi.join(" | ")}`;
  const due = (nome: string, k: (r: (typeof e)[number]) => number, d = 0) => [riga(`${nome}, con la prova`, e.map(k), d), riga(`${nome}, nel file`, f.map(k), d)];
  return [per, ...due("Ci resta al mese €", (r) => r.resta), riga("Differenza al mese €", e.map((r, i) => r.resta - f[i].resta)), ...due("Costo di una rotta €", (r) => r.costoRotta, 1), ...due("Prezzo minimo a rotta €", (r) => r.minimo, 1), ...due("Autisti senza motricisti", (r) => r.autisti, 1), ...due("Autisti ancora da far uscire a inizio periodo", (r) => r.daUscire, 1), ...due("Mezzi", (r) => r.mezzi), ...due("Tariffa con l'aumento € a spedizione", (r) => r.tariffaSpedizione, 2)].join("\n");
}

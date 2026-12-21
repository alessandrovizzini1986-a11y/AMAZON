/**
 * Costruisce il testo di un mandato GLS finto con il tracciato vero (larghezze e intestazioni del file «E3_AL_…txt»):
 * numeri inventati, nessun dato reale. Serve alle prove del lettore.
 */
const W_DIST = [10, 8, 6, 10, 9, 9, 11, 7, 7, 9, 6, 6, 11, 11, 11, 11, 11, 8, 9, 7, 8, 7, 8, 18, 10, 6, 9, 6, 9, 9, 11, 11, 9, 9, 8, 9, 10, 10, 7, 11, 11, 11, 11];
const W_MAG = [10, 8, 10, 8, 8, 8, 8, 9, 9, 9, 9, 9, 9, 10, 8, 10, 8, 8, 8, 8, 9, 9, 9, 9, 9, 9, 10, 10, 10, 10];
const H_DIST: [string, string][] = [["", "Data"], ["Tipo", "Tariffa"], ["", "GG"], ["", "Nolo"], ["Quota", "Presenza"], ["", "Special"], ["", "Altro"], ["Cons.", "Affid."], ["Cons.", "Fatte"], ["Cons.", "Non Fatte"], ["Cons.", "Shop"], ["Cons.", "SDS"], ["Cons.", "Kg.Aff."], ["Cons.", "Kg.Fatti"], ["Cons.", "Kg.Non"], ["Cons.", "Kg.Shop"], ["Cons.", "Kg.SDS"], ["Cons.", "Col.Aff."], ["Cons.", "Col.Fatti"], ["Cons.", "Col.Non"], ["Cons.", "Col.Shop"], ["Cons.", "Col.SDS"], ["Cons.", "Stop TOT"], ["Cons.", "Stop Shop"], ["Cons.", "Stop SDS"], ["Per", "Consegne"], ["Ritiri", "Fatti"], ["Ritiri", "Non Fatti"], ["Ritiri", "Shop"], ["Ritiri", "Sped TOT"], ["Ritiri", "Sped Shop"], ["Ritiri", "Kg TOT"], ["Ritiri", "Kg Shop"], ["Ritiri", "Col. TOT"], ["Ritiri", "Col. Shop"], ["Ritiri", "Stop TOT"], ["Ritiri", "Stop Shop"], ["Per", "Ritiri"], ["Altro", "Variabile"], ["Totale", "Servizi"], ["", "Totale"], ["Bonus", "Malus"], ["", "Immagine"], ["Fuel", "Surcharge"]];
const H_MAG: [string, string][] = [["", "Data"], ["N. Sped.", "Partenze"], ["Peso", "Partenze"], ["N. Colli", "Partenze"], ["Costo", "Sped."], ["Costo", "Kg"], ["Costo", "Collo"], ["Lim.Costo", "Sped."], ["Lim.Costo", "Kg"], ["Lim.Costo", "Collo"], ["Sup.Costo", "Sped."], ["Sup.Costo", "Kg"], ["Sup.Costo", "Collo"], ["Importo", "Partenze"], ["N. Sped", "Arrivi"], ["Peso", "Arrivi"], ["N. Colli", "Arrivi"], ["Costo", "Sped."], ["Costo", "Kg"], ["Costo", "Collo"], ["Lim.Costo", "Sped."], ["Lim.Costo", "Kg"], ["Lim.Costo", "Collo"], ["Sup.Costo", "Sped."], ["Sup.Costo", "Kg"], ["Sup.Costo", "Collo"], ["Importo", "Arrivi"], ["Quota", "Fissa"], ["Importo", "Varie"], ["", "Totale"]];
/** le 44 colonne: il gruppo 24 di trattini (18) copre due colonne, da 9 e 8 */
const W44 = [...W_DIST.slice(0, 23), 9, 8, ...W_DIST.slice(24)];
const it = (x: number, dec: number) => { const [i, d] = Math.abs(x).toFixed(dec).split("."); return `${x < 0 ? "-" : ""}${i.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}${dec ? `,${d}` : ""}`; };
const celle = (v: string[], w: number[]) => v.map((x, i) => x.padStart(w[i])).join(" ");
const intest = (h: [string, string][], w: number[]) => [celle(h.map((x) => x[0]), w), celle(h.map((x) => x[1]), w)];
const tratt = (w: number[]) => w.map((n) => "-".repeat(n)).join(" ");
/** decimali di ogni colonna numerica della distribuzione (dalla 2 alla 43) */
const DEC = [1, 2, 2, 2, 2, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 2, 2, 0, 2, 2, 2, 2];

export type GiornoFinto = { data: string; gg: number; aff: number; fatte: number; non: number; shop: number; stop: number; ritFatti?: number; ritNon?: number; ritStop?: number; ritSped?: number };
export type BloccoFinto = { pda: number; descr?: string; tariffa?: string; giorni: GiornoFinto[] };
export type SanzioneFinta = { data: string; causale: string; q: number; unitario: number; note?: string };
export type OpzioniFinto = {
  dal: string; al: string; societa?: { cod: number; nome: string; blocchi: BloccoFinto[]; sanzioni?: SanzioneFinta[] }[];
  /** giorni di magazzino: [data, spedizioni in partenza, spedizioni in arrivo] */
  magazzino?: [string, number, number][];
  /** dal mandato di novembre 2026 GLS scrive «Totale» al posto di «Totale Imponibile» */
  etichettaTotale?: string;
  /** per le prove d'errore: cambia il testo finito */
  rompi?: (testo: string) => string;
};
const gma = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
function numeri(g: GiornoFinto): number[] {
  const rf = g.ritFatti ?? 0, rn = g.ritNon ?? 0;
  const v = new Array(42).fill(0);
  v[0] = g.gg; v[5] = g.aff; v[6] = g.fatte; v[7] = g.non; v[8] = g.shop; v[10] = g.aff * 9.5; v[11] = g.fatte * 9.5; v[12] = g.non * 9.5; v[13] = g.shop * 9.5;
  v[15] = g.aff ? g.aff + 3 : 0; v[16] = g.aff ? g.fatte + 3 : 0; v[17] = g.non; v[18] = g.shop; v[20] = g.stop; v[24] = rf; v[25] = rn; v[27] = g.ritSped ?? rf * 2; v[29] = rf * 4.2; v[31] = rf * 3; v[33] = g.ritStop ?? rf; v[37] = g.fatte + g.shop + rf;
  return v;
}
const riga = (prime: [string, string], v: number[]) => celle([...prime, ...v.map((x, i) => it(x, DEC[i]))], W44);

export function mandatoFinto(o: OpzioniFinto): string {
  const L: string[] = [];
  const testa = (sez: string) => [` MANDATO DI PAGAMENTO ${sez} **PREVENTIVO**`, ` Periodo dal ${gma(o.dal)} al ${gma(o.al)}`, `                               Filiale di  E3`];
  const totale = o.etichettaTotale ?? "Totale Imponibile";
  for (const s of o.societa ?? []) {
    const somme = new Array(42).fill(0);
    const blocchi = [{ pda: 0, descr: "", tariffa: "Giornata", giorni: [...new Set(s.blocchi.flatMap((b) => b.giorni.map((g) => g.data)))].sort().map((data) => ({ data, gg: 0, aff: 0, fatte: 0, non: 0, shop: 0, stop: 0 })) }, ...s.blocchi];
    for (const b of blocchi) {
      L.push(...testa("DISTRIBUZIONE"), `        Societa': ${String(s.cod).padEnd(8)} ${s.nome}`, `        Autista:  ${String(b.pda).padEnd(8)} ${b.descr ?? b.pda}`, "", ...intest(H_DIST, W44), tratt(W_DIST));
      const tot = new Array(42).fill(0);
      for (const g of b.giorni) { const v = numeri(g); v.forEach((x, i) => { tot[i] += x; somme[i] += x; }); L.push(riga([gma(g.data), b.tariffa ?? "Servizio"], v)); }
      L.push("-".repeat(437), riga(["", ""], tot), `${" ".repeat(385)}Per Consegne        0,00`, `${" ".repeat(387)}Per Ritiri        0,00`);
      if (b.pda === 0 && s.sanzioni?.length) {
        L.push("                                                     Importo", "Data     Causale                        Quantita'   Unitario     Totale Note", "-------- ------------------------------ --------- ---------- ---------- --------------------------------------------------");
        for (const z of s.sanzioni) L.push(`${z.data.slice(8)}/${z.data.slice(5, 7)}/${z.data.slice(2, 4)} ${z.causale.padEnd(30)} ${String(z.q).padStart(9)} ${it(z.unitario, 2).padStart(10)} ${it(z.q * z.unitario, 2).padStart(10)} ${z.note ?? ""}`);
        L.push(`${" ".repeat(61)}----------`, `${" ".repeat(61)}${it(s.sanzioni.reduce((a, z) => a + z.q * z.unitario, 0), 2).padStart(10)}`);
      }
    }
    const sanz = (s.sanzioni ?? []).reduce((a, z) => a + z.q * z.unitario, 0);
    L.push("", ` TOTALE SOCIETA' ${s.nome}`, ...intest(H_DIST, W44), tratt(W_DIST), riga(["", ""], somme), "", `                     Totale Sanzioni ${it(sanz, 2).padStart(22)}`, `                     ${totale} ${it(sanz, 2).padStart(37 - totale.length)}`, "");
  }
  if (o.magazzino?.length) {
    L.push(...testa("MAGAZZINO").map((x, i) => (i === 0 ? `\x0c${x}` : x)), "        Cooperativa': 7        PROFESSIONAL SOLUTIONS SRL", " Contratto Magazzino: 0", "", ...intest(H_MAG, W_MAG), tratt(W_MAG));
    const dec = [0, 1, 0, 3, 3, 3, 0, 1, 0, 3, 3, 3, 2, 0, 1, 0, 3, 3, 3, 0, 1, 0, 3, 3, 3, 2, 2, 2, 2];
    const tot = new Array(29).fill(0);
    for (const [data, part, arr] of o.magazzino) { const v = new Array(29).fill(0); v[0] = part; v[1] = part * 8.5; v[2] = part + 10; v[13] = arr; v[14] = arr * 7.5; v[15] = arr + 20; v.forEach((x, i) => (tot[i] += x)); L.push(celle([gma(data), ...v.map((x, i) => it(x, dec[i]))], W_MAG)); }
    // nella riga totale del magazzino le colonne dei costi sono vuote: va letta per posizione
    const vuote = new Set([3, 4, 5, 6, 7, 8, 9, 10, 11, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28]);
    const rt = celle([String(o.magazzino.length), ...tot.map((x, i) => (vuote.has(i) ? "" : it(x, dec[i])))], W_MAG);
    L.push("-".repeat(297), rt, "", "", "TOTALE COOPERATIVA PROFESSIONAL SOLUTIONS SRL", "-".repeat(297), rt, "", "", "                     Imponibile Handling               0,00", "                     Totale Sanzioni                   0,00", `                     ${totale} ${"0,00".padStart(37 - totale.length)}`);
  }
  const testo = L.join("\r\n") + "\r\n";
  return o.rompi ? o.rompi(testo) : testo;
}

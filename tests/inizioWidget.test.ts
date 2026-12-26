import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { TIPI_ANDAMENTO, andamentoRotte, andamentoTipo, storicoPerTipo, tipoPresente, visteWidget } from "@/domain/inizioWidget";
import { confrontoSettimana, type RigaForecast, type RigaRotta } from "@/lib/portale-sync/rotte-vs-forecast";
import { rotteWidget } from "@/lib/portale-sync/rotte-widget";
import { addGiorni } from "@/domain/forecast/settimane";
import type { GiornoStorico } from "@/domain/forecast/previsioneRotte";

// Dati inventati. Settimana Amazon 2026-W50: domenica 06/12 - sabato 12/12. «Oggi» = martedì 08/12.
const OGGI = "2026-12-08", IERI = "2026-12-07";
const t = (data: string, stazione: string, tid: string, tipo: string, pacchi = 50, partenza: string | null = null): RigaRotta => ({ data, stazione, transporter_id: tid, tipo_servizio: tipo, pacchi_consegnati: pacchi, partenza });
const n = (data: string, s: string, tipo: string, quante: number, pacchi = 50, partenza: string | null = null) => Array.from({ length: quante }, (_, i) => t(data, s, `${tipo}${i}`, tipo, pacchi, partenza));
const f3 = (data: string, stazione: string, next: number, same: number, mfn: number): RigaForecast => ({ data, stazione, next, same, mfn });

describe("il widget delle rotte di «In breve»", () => {
  const rotte = [...n(IERI, "DER1", "Standard Parcel", 8), ...n(IERI, "DER1", "", 2), ...n(IERI, "DER1", "MFN Pickup - Large Full Van", 3, 0), ...n(IERI, "DER1", "Sameday Parcel", 4, 30, `${IERI}T07:00:00.000Z`), ...n(IERI, "DLO2", "Standard Parcel", 21)];
  const live = [...n(OGGI, "DER1", "Standard Parcel", 6, 0), ...n(OGGI, "DER1", "", 1, 0), ...n(OGGI, "DER1", "MFN Pickup - Large Full Van", 2, 0)];
  const settimana = confrontoSettimana(rotte, [f3(IERI, "DER1", 10, 4, 2), f3(IERI, "DLO2", 20, 0, 0), f3(OGGI, "DER1", 7, 0, 2), f3(OGGI, "DLO2", 6, 0, 0)], OGGI, { coperti: new Set([`${IERI}|DER1`, `${IERI}|DLO2`]), live });
  const s = (giallo: number, rosso: number) => ({ giallo: -99, rosso: -99, campione: 100, next: { giallo, rosso, campione: 100 } });
  const soglie = { dal: "2026-01-01", al: IERI, giorno: { totale: s(-5, -10), ds: ["DER1", "DLO2", "DLZ2"].map((d) => ({ ds: d, ...s(-5, -10) })) }, settimana: { giorni: 1, totale: s(-3, -15), ds: ["DER1", "DLO2", "DLZ2"].map((d) => ({ ds: d, ...s(-15, -25) })) } };
  const w = rotteWidget({ settimana, registroOggi: [{ stazione: "DER1", esito: "ok" }], ds: ["DER1", "DLO2", "DLZ2"], alle: `${OGGI}T13:05:00.000Z`, ieri: IERI, lateCancel: new Map([[`${IERI}|DER1`, 3], [`${IERI}|DLO2`, 0]]), soglie });
  const v = visteWidget(w);

  it("settimana: Next contro le previste, same day, ritiri, altre e annullate, station per station e in totale", () => {
    expect(v.settimana.righe[0]).toEqual({ ds: "DER1", next: 8, previste: 10, differenza: -2, pct: -20, same: 4, swa: 3, altre: 2, totale: 17, annullate: 3, colore: "giallo" });
    expect(v.settimana.righe[1]).toMatchObject({ ds: "DLO2", next: 21, differenza: 1, pct: 5, colore: "verde", annullate: 0 });
    expect(v.settimana.totale).toMatchObject({ ds: "Totale", next: 29, previste: 30, differenza: -1, totale: 38, annullate: 3, colore: null }); // manca una station: il totale è di una parte, quindi niente semaforo né «sì»/«no»
    expect(v.settimana.mancano).toEqual([v.settimana.righe[2].ds]);
    expect([v.settimana.giorno, v.settimana.giorniChiusi]).toEqual([IERI, 1]);
  });
  it("il semaforo è sulle sole Next: la soglia di tutte le rotte non conta", () => {
    expect(v.settimana.righe[0].colore).toBe("giallo"); // −20% contro giallo −15 e rosso −25 delle Next (con le soglie di tutte le rotte, −99, sarebbe verde)
    const senza = visteWidget({ ...w, soglie: null });
    expect(senza.settimana.righe.every((r) => r.colore === null)).toBe(true); // senza soglie nessun colore, mai verde
  });
  it("i conti tornano: next + same + swa + altre = totale, in ogni riga", () => {
    for (const r of [...v.settimana.righe, v.settimana.totale, ...v.oggi!.righe, v.oggi!.totale]) if (r.totale !== null) expect((r.next ?? 0) + (r.same ?? 0) + (r.swa ?? 0) + (r.altre ?? 0)).toBe(r.totale);
  });
  it("oggi: le rotte del giro, provvisorie; una station non letta e una senza dati restano a «—», mai a zero", () => {
    expect(v.oggi).toMatchObject({ chi: "oggi", giorno: OGGI, alle: `${OGGI}T13:05:00.000Z` });
    expect(v.oggi!.righe[0]).toMatchObject({ ds: "DER1", next: 6, previste: 7, differenza: -1, swa: 2, altre: 1, totale: 9, annullate: null, colore: "rosso" }); // −14,3% sotto il rosso (−10)
    expect(v.oggi!.righe[1]).toEqual({ ds: "DLO2", next: null, previste: null, differenza: null, pct: null, same: null, swa: null, altre: null, totale: null, annullate: null, colore: null });
    expect(v.settimana.righe[2].totale).toBeNull();
  });
  it("chi ha una station vede solo la sua: i numeri delle altre non escono", () => {
    const mia = visteWidget(w, "DLO2");
    expect(mia.settimana.righe.map((r) => r.ds)).toEqual(["DLO2"]);
    expect(mia.settimana.totale).toMatchObject({ ds: "DLO2", next: 21, totale: 21 });
    expect(JSON.stringify(mia)).not.toContain("DER1");
    expect(mia.oggi).toBeNull(); // la sua station oggi non è stata letta
    expect(visteWidget(w, "DER1").oggi?.totale).toMatchObject({ ds: "DER1", next: 6 });
  });
  it("dice quante rotte di oggi sono contate senza autista, solo delle station che si vedono", () => {
    expect(visteWidget(w).oggi!.daAssegnare).toBe(0);
    expect(visteWidget(w, null, { DER1: 2, DLO2: 5 }).oggi!.daAssegnare).toBe(2); // DLO2 oggi non è letta: le sue non contano
    expect(visteWidget(w, "DER1", { DER1: 2, DLZ2: 9 }).oggi!.daAssegnare).toBe(2);
  });
  it("senza il giro di oggi «Oggi» non c'è", () => {
    const senzaOggi = rotteWidget({ settimana: confrontoSettimana(rotte, [f3(IERI, "DER1", 10, 4, 2)], OGGI, { coperti: new Set([`${IERI}|DER1`]) }), registroOggi: [], ds: ["DER1"], alle: null, ieri: IERI });
    expect(visteWidget(senzaOggi).oggi).toBeNull();
  });
});

describe("il grafico di andamento", () => {
  // forecast 100 al giorno, rotte 95; un anno fa 90. «Oggi» mercoledì 16/12/2026: la settimana in corso comincia domenica 13/12
  const oggi = "2026-12-16";
  const g = (data: string, ds: string, rotte: number | null, uso: number | null): GiornoStorico => ({ data, ds, rotte, fonte: rotte === null ? null : "fattura", uso, settimana: uso, prima: uso });
  const giorni: GiornoStorico[] = [];
  for (let i = 1; i <= 40; i++) { const d = addGiorni(oggi, -i); giorni.push(g(d, "DER1", 95, 100), g(addGiorni(d, -364), "DER1", 90, null)); }
  it("le ultime settimane complete, senza quella in corso; previste e un anno fa negli stessi giorni", () => {
    const a = andamentoRotte(giorni, oggi, ["DER1"], 4);
    expect(a.map((x) => x.domenica)).toEqual(["2026-11-15", "2026-11-22", "2026-11-29", "2026-12-06"]);
    expect(a.at(-1)).toEqual({ domenica: "2026-12-06", rotte: 665, previste: 700, unAnnoFa: 630, nota: null });
  });
  it("le previste che non coprono tutti i giorni non si disegnano, e si dice perché; una settimana senza rotte manca", () => {
    const monchi = giorni.map((x) => (x.data === "2026-12-08" ? { ...x, uso: null } : x));
    const u = andamentoRotte(monchi, oggi, ["DER1"], 1)[0];
    expect([u.rotte, u.previste, u.unAnnoFa]).toEqual([665, null, 630]);
    expect(u.nota).toContain("previste da Amazon non coprono");
    expect(andamentoRotte(giorni, oggi, ["DLO2"], 1)[0]).toMatchObject({ rotte: null, previste: null, unAnnoFa: null });
  });
  it("un anno fa: settimana piena contro settimana piena; una station che allora non c'era fa mancare il confronto, non è zero", () => {
    // un giorno di un anno fa senza righe (in fattura: nessuna rotta) non toglie la linea
    expect(andamentoRotte(giorni.filter((x) => x.data !== "2025-12-09"), oggi, ["DER1"], 1)[0].unAnnoFa).toBe(540);
    // DLO2 c'è quest'anno ma non un anno fa
    const due = [...giorni, ...Array.from({ length: 7 }, (_, i) => g(addGiorni("2026-12-06", i), "DLO2", 50, 50))];
    const u = andamentoRotte(due, oggi, ["DER1", "DLO2"], 1)[0];
    expect([u.rotte, u.previste, u.unAnnoFa]).toEqual([1015, 1050, null]);
    expect(u.nota).toContain("di un anno fa non ho le rotte di DLO2");
  });
});

describe("la pagina «In breve» con il widget", () => {
  const pagina = readFileSync("src/app/(app)/inizio/page.tsx", "utf8"), widget = readFileSync("src/app/(app)/inizio/WidgetRotte.tsx", "utf8");
  it("legge gli stessi numeri del connettore e tiene le ancore", () => {
    expect(pagina).toContain("rotteAdesso()"); // la stessa lettura del connettore (`rotteWidgetAdesso` ne è il campo `widget`)
    expect(pagina).not.toContain("process.env"); // nessun aggancio di prova rimasto nella pagina
    for (const id of ['id="andamento"', 'id="furgoni"', 'id="persone"', 'id="station"']) expect(pagina).toContain(id);
    expect(widget).toContain('id="rotte"');
  });
  it("sul telefono resta una griglia, ha la riga del totale e spiega le sigle", () => {
    expect(widget).toContain('data-tabella="larga"');
    expect(widget).toContain("<tfoot>");
    expect(widget).toContain("Ann. = tagliate la mattina da Amazon.");
    expect(pagina).toContain("Next = rotte del giorno dopo"); // le definizioni lunghe stanno nella «i» del riquadro
    // con le rotte di una parte delle station il numero grande e la percentuale del totale non si mostrano
    expect(widget).toContain("intero = !aMeta && t.next !== null"); expect(widget).toContain("{intero && <span"); expect(widget).toContain('{aMeta ? "—" : pct(t.pct)}');
    expect(widget).toContain("sr-only"); // il semaforo non è solo un colore
  });
});

describe("«Le rotte salgono o scendono?» tipo per tipo: ogni tipo di rotta ha la sua tariffa e si confronta con sé stesso", () => {
  // Dati inventati. Oggi = martedì 08/12/2026; l'ultima settimana completa è 29/11–05/12, un anno fa 30/11–06/12/2025.
  const DOM = "2026-11-29", ANNO = addGiorni(DOM, -364);
  // `swa` = SWA/Micro: i ritiri di DER1 e la micro cargo di DLO4 stanno nella stessa voce, fuori dalle next
  const giorno = (data: string, ds: string, next: number, same: number, swa: number, previste: { next: number; same: number; swa: number } | null): GiornoStorico => ({
    data, ds, fonte: "fattura", rotte: next + same + swa, rotteTipi: { next, same, mfn: swa },
    uso: previste ? previste.next + previste.same + previste.swa : null, settimana: null, prima: null,
    tipi: { uso: previste ? { next: previste.next, same: previste.same, mfn: previste.swa } : null, settimana: null, prima: null },
  });
  const settimana = (dom: string, ds: string, ...x: Parameters<typeof giorno> extends [string, string, ...infer R] ? R : never) => Array.from({ length: 7 }, (_, i) => giorno(addGiorni(dom, i), ds, ...x));
  // DLO4: 54 next a blocco pieno, 2 same day, 6 di micro cargo (5 di cargo bike + 1 Micro); un anno fa 50 next e basta
  const storico = [...settimana(DOM, "DLO4", 54, 2, 6, { next: 55, same: 1, swa: 7 }), ...settimana(ANNO, "DLO4", 50, 0, 0, null),
    ...settimana(DOM, "DVN1", 70, 12, 0, { next: 72, same: 8, swa: 0 }), ...settimana(ANNO, "DVN1", 58, 1, 0, null),
    ...settimana(DOM, "DER1", 20, 0, 3, { next: 21, same: 0, swa: 3 }), ...settimana(ANNO, "DER1", 18, 0, 2, null)];
  const ultimo = (xs: ReturnType<typeof andamentoRotte>) => xs.at(-1)!;

  it("i tre tipi sommati danno il totale: adesso, un anno fa e nelle previste", () => {
    for (const ds of ["DLO4", "DVN1", "DER1"]) {
      const tot = ultimo(andamentoRotte(storico, OGGI, [ds])), per = TIPI_ANDAMENTO.map((t) => ultimo(andamentoTipo(storico, t, OGGI, [ds])));
      expect(per.reduce((a, x) => a + x.rotte!, 0)).toBe(tot.rotte);
      expect(per.reduce((a, x) => a + x.unAnnoFa!, 0)).toBe(tot.unAnnoFa);
      expect(per.reduce((a, x) => a + x.previste!, 0)).toBe(tot.previste);
    }
  });
  it("SWA/Micro è una voce sola: i ritiri a DER1, la micro cargo a DLO4, ognuna con le sue previste", () => {
    expect(ultimo(andamentoTipo(storico, "swa", OGGI, ["DLO4"]))).toMatchObject({ rotte: 42, previste: 49, unAnnoFa: 0 }); // un anno fa la micro cargo non c'era: zero vero
    expect(ultimo(andamentoTipo(storico, "swa", OGGI, ["DER1"]))).toMatchObject({ rotte: 21, previste: 21, unAnnoFa: 14 });
    expect(ultimo(andamentoTipo(storico, "next", OGGI, ["DLO4"]))).toMatchObject({ rotte: 7 * 54, previste: 7 * 55 });
  });
  it("una crescita fatta di same day non passa per crescita delle next", () => {
    const tot = ultimo(andamentoRotte(storico, OGGI, ["DVN1"])), next = ultimo(andamentoTipo(storico, "next", OGGI, ["DVN1"])), same = ultimo(andamentoTipo(storico, "same", OGGI, ["DVN1"]));
    expect([tot.rotte, tot.unAnnoFa]).toEqual([574, 413]); // +39% tutte insieme
    expect([next.rotte, next.unAnnoFa]).toEqual([490, 406]); // +21% le next
    expect([same.rotte, same.unAnnoFa]).toEqual([84, 7]);
  });
  it("un giorno senza la divisione per tipo manca per ogni tipo: non conta zero", () => {
    const senza = storico.map((g) => (g.ds === "DLO4" && g.data === DOM ? { ...g, rotteTipi: null } : g));
    expect(storicoPerTipo(senza, "next").find((g) => g.ds === "DLO4" && g.data === DOM)!.rotte).toBeNull();
    // la settimana non si disegna: sei giorni su sette sembrerebbero un calo
    expect(ultimo(andamentoTipo(senza, "next", OGGI, ["DLO4"]))).toMatchObject({ rotte: null, nota: "Non la disegno: mancano le rotte di DLO4 (un giorno)." });
  });
  it("un giorno già in fattura senza rotte è uno zero vero: la settimana si disegna", () => {
    const ferma = storico.map((g) => (g.ds === "DLO4" && g.data === DOM ? { ...g, rotte: null, fonte: null, rotteTipi: null, uso: 3 } : g)), coda = { ...storico.find((g) => g.ds === "DLO4")!, data: OGGI, fonte: "fattura" as const };
    expect(ultimo(andamentoRotte([...ferma, coda], OGGI, ["DLO4"])).rotte).not.toBeNull();
    expect(ultimo(andamentoRotte(ferma.map((g) => ({ ...g, fonte: g.fonte ? ("giro" as const) : null })), OGGI, ["DLO4"])).rotte).toBeNull();
  });
  it("un tipo che lì non esiste non si mostra", () => {
    const presenti = (ds: string) => TIPI_ANDAMENTO.filter((t) => tipoPresente(andamentoTipo(storico, t, OGGI, [ds])));
    expect(presenti("DLO4")).toEqual(["next", "same", "swa"]);
    expect(presenti("DVN1")).toEqual(["next", "same"]);
    expect(presenti("DER1")).toEqual(["next", "swa"]);
    // mezza rotta in tutto l'autunno di un anno fa non fa un tipo da confrontare
    expect(tipoPresente([{ domenica: DOM, rotte: 0, previste: 0, unAnnoFa: 0.5, nota: null }])).toBe(false);
    expect(tipoPresente([{ domenica: DOM, rotte: 0, previste: 0, unAnnoFa: 9, nota: null }])).toBe(true);
  });
});

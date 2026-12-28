import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { can } from "@/lib/rbac";
import { menuPer, bloccato, SOLO_SUPER } from "@/components/navModel";
import { soloPenaliGls } from "@/domain/gls/accessoPenali";
import { chiDaIndirizzo, consegneAllOra, indirizzoAutista, periodi, resaDi, righeAutisti, senzaMotivo, topOffender, verso, type RottaAutista } from "@/domain/gls/autistiKpi";
import { giornoGps, scartoOrari, tipoGps } from "@/domain/gls/gpsGiornata";
import { fraseTop, punti, rispostaAutista, rispostaCruscotto } from "@/app/(app)/gls/cruscotto/sintesi";

// Cruscotto GLS e scheda dell'autista (titolare 28/12/2026). Dati inventati.
const g = (affidate: number, consegnate: number) => ({ affidate, consegnate });
const rotta = (data: string, chi: string | null, affidate: number, consegnate: number, x: Partial<RottaAutista> = {}): RottaAutista => ({ data, pda: 1, chi, gruppo: "VAN", affidate, consegnate, ritiriFatti: 0, ritiriNon: 0, motivi: null, inGiro: null, ...x });
const leggi = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

describe("migliora o peggiora", () => {
  const fermo = Array.from({ length: 20 }, () => g(100, 90)), su = Array.from({ length: 20 }, () => g(100, 95)), balla = (m: number) => Array.from({ length: 20 }, (_, i) => g(100, m + (i % 2 ? 15 : -15)));
  it("la resa è somma su somma, non la media dei giorni", () => { expect(resaDi([g(10, 0), g(90, 90)]).resa).toBeCloseTo(0.9); expect(resaDi([g(0, 0)]).resa).toBeNull(); });
  it("un cambio vero si dice", () => { expect(verso(resaDi(su), resaDi(fermo))).toBe("migliora"); expect(verso(resaDi(fermo), resaDi(su))).toBe("peggiora"); });
  it("sotto un punto è stabile, anche se i giorni sono tutti uguali", () => { expect(verso(resaDi(Array.from({ length: 20 }, () => g(1000, 905))), resaDi(Array.from({ length: 20 }, () => g(1000, 900))))).toBe("stabile"); });
  it("due punti in più con giorni che ballano di trenta non sono una tendenza", () => { expect(verso(resaDi(balla(82)), resaDi(balla(80)))).toBe("stabile"); });
  it("con meno di sei giornate non si dice niente", () => { expect(verso(resaDi(su.slice(0, 5)), resaDi(fermo))).toBe("pochi"); expect(verso(resaDi(su), resaDi([]))).toBe("manca"); expect(verso(resaDi(su), resaDi(fermo.slice(0, 5)))).toBe("manca"); });
  it("i periodi sono attaccati e lunghi uguale", () => { expect(periodi("2026-12-22", 4)).toEqual({ dal: "2026-11-25", al: "2026-12-22", primaDal: "2026-10-28", primaAl: "2026-11-24" }); });
});

describe("autisti e top offender", () => {
  const giorni = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"];
  const ora = giorni.flatMap((d) => [rotta(d, "SIC:1", 100, 60), rotta(d, "SIC:2", 100, 100, { pda: 2 }), rotta(d, "SIC:3", 50, 50, { pda: 3, gruppo: "SPONDA" }), rotta(d, null, 100, 80, { pda: 4 })]);
  const righe = righeAutisti(ora, []);
  it("chi riporta di più è in cima, contro chi guida lo stesso mezzo", () => {
    // van: 240 consegnati su 300 al giorno = 80%; il primo ne riporta 20 in più del solito al giorno
    expect(righe.map((r) => [r.chi, Math.round(r.inPiu)])).toEqual([["SIC:1", 80], ["SIC:3", 0], ["SIC:2", -80]]);
    expect(topOffender(righe).map((r) => r.chi)).toEqual(["SIC:1"]);
  });
  it("la somma degli scarti di un gruppo è zero, con chi non ha un autista", () => { expect(righe.reduce((s, r) => s + r.inPiu, 0) + 4 * (100 * 0.8 - 80)).toBeCloseTo(0); });
  it("chi è uscito due volte non è un top offender", () => { expect(topOffender(righeAutisti(ora.filter((r) => r.data < "2026-12-16"), []))).toEqual([]); });
  it("due palmari nello stesso giorno sono una giornata sola", () => { expect(righeAutisti([rotta(giorni[0], "SIC:1", 10, 9), rotta(giorni[0], "SIC:1", 10, 9, { pda: 2 })], [])[0].giornate).toBe(1); });
  it("senza motivo: solo quello che dipende da noi; senza stampa non è zero", () => { expect(senzaMotivo({ assente1: 5, senzaMotivo: 2, distribuzione: 1, senzaEsito: 1 })).toBe(4); expect(senzaMotivo(null)).toBeNull(); });
  it("consegne all'ora solo dove gli orari ci sono", () => { expect(consegneAllOra([rotta("a", "x", 100, 90, { inGiro: 360 }), rotta("b", "x", 100, 500)])).toBe(15); expect(consegneAllOra([rotta("a", "x", 1, 1)])).toBeNull(); });
  it("indirizzo dell'autista e ritorno; il resto non è un autista", () => { expect(indirizzoAutista("SIC:0012")).toBe("/gls/cruscotto/SIC-0012"); expect(chiDaIndirizzo("SIC-0012")).toBe("SIC:0012"); expect(chiDaIndirizzo("ADMIN-1")).toBeNull(); expect(chiDaIndirizzo("SIC-1' or 1=1")).toBeNull(); });
});

describe("le frasi", () => {
  const resa = (r: number) => ({ giorni: 20, affidate: 100, consegnate: r * 100, resa: r, varianza: 0 });
  it("prima la risposta", () => {
    expect(rispostaCruscotto({ resaOra: resa(0.92), resaPrima: resa(0.9), verso: "migliora" }, 4).testo).toBe("Sì, stiamo migliorando. Consegniamo 92,0 pacchi su 100: 2,0 punti in più delle 4 settimane prima.");
    expect(rispostaCruscotto({ resaOra: resa(0.92), resaPrima: resa(0.92), verso: "stabile" }, 4).testo).toContain("come nelle 4 settimane prima");
    expect(punti(0.91, 0.9)).toBe("1,0 punto in più");
  });
  it("un autista che non è uscito non prende un giudizio", () => { expect(rispostaAutista("Mario Prova", null, 0.9, 4).testo).toMatch(/non risulta in giro/); });
  it("top offender: quanto pesano", () => { expect(fraseTop([], { giorni: 1, rotte: 1, affidate: 1, consegnate: 1, ritiri: 0, ritiriFatti: 0 })).toMatch(/^Nessuno/); });
});

describe("la telematica accanto al log", () => {
  const tappe = [{ t: "S" as const, da: "00:00", a: "08:30", km: 0, dove: "x" }, { t: "G" as const, da: "08:30", a: "08:32", km: 0.2, dove: "x" }, { t: "S" as const, da: "08:32", a: "09:10", km: 0, dove: "x" }, { t: "G" as const, da: "09:10", a: "09:40", km: 12, dove: "y" }, { t: "S" as const, da: "09:40", a: "10:10", km: 0, dove: "y" }, { t: "G" as const, da: "10:10", a: "16:05", km: 40, dove: "x" }];
  const d = giornoGps({ data: "2026-12-14", targa: "AA000AA", u1: 545, e2: null, km: 52.2, guidaSec: 7200, fermoMotoreAccSec: 600, tappe });
  it("lo spostamento in piazzale non è la partenza", () => { expect([d.parte, d.rientra]).toEqual([550, 965]); expect([d.soste, d.sostaLunga]).toEqual([1, 30]); });
  it("scarto dal log, null se il log non ha l'orario", () => { expect(scartoOrari(d)).toEqual({ parte: 5, rientra: null }); });
  it("la giornata tipo è quella di mezzo; senza giorni non c'è", () => { expect(tipoGps([d, d]).km).toBe(52.2); expect(tipoGps([]).parte).toBeNull(); });
  it("non escono mai vie o luoghi", () => { expect(JSON.stringify(d)).not.toMatch(/"dove"|"luogo"/); });
});

describe("chi vede cosa", () => {
  it("costi e telematica solo al ruolo completo; nessuno dei due ha i permessi dell'ufficio", () => {
    for (const a of ["gls.costi", "gls.telematica"] as const) { expect(can({ role: "GLS_COMPLETO" }, a)).toBe(true); expect(can({ role: "GLS_PENALI" }, a)).toBe(false); }
    for (const r of ["GLS_COMPLETO", "GLS_PENALI"] as const) for (const a of ["costi.view", "vehicle.view", "users.manage", "home.view"] as const) expect(can({ role: r }, a)).toBe(false);
    for (const p of ["/gls/pacco", "/conto-economico/rotta"]) { expect(soloPenaliGls(p, "GLS_COMPLETO")).toBe(true); expect(soloPenaliGls(p, "GLS_PENALI")).toBe(false); }
    for (const p of ["/costi/gls", "/conto-economico", "/telematica/giornata", "/telematica/soste", "/costo-pacco", "/api/gls/file/x"]) expect(soloPenaliGls(p, "GLS_COMPLETO"), p).toBe(false);
  });
  it("ogni voce del loro menu si apre", () => { for (const r of ["GLS_COMPLETO", "GLS_PENALI"] as const) for (const v of menuPer(r).flatMap((x) => x.items)) expect(soloPenaliGls(v.href, r), `${r} ${v.href}`).toBe(true); });
  it("il menu di chi non vede la telematica non la nomina, e nemmeno i costi", () => { expect(JSON.stringify(menuPer("GLS_PENALI"))).not.toMatch(/telemat|satell|gps|\/gls\/pacco/i); });
  it("la telematica si legge solo dietro il permesso, e nelle pagine degli altri non è scritta", () => {
    const s = leggi("src/app/(app)/gls/cruscotto/[chi]/page.tsx");
    expect(s).toMatch(/vede = !!user\.superAdmin \|\| can\(user, "gls\.telematica"\), gps = vede \? await gpsAutista/);
    expect(s).toMatch(/\{vede && \(gps && tg \? <Telematica /);
    expect(s).toMatch(/\{tg && tg\.giorni > 0 && <div/);
    for (const f of ["src/app/(app)/gls/cruscotto/page.tsx", "src/app/(app)/gls/cruscotto/sintesi.ts", "src/app/(app)/gls/mattina/page.tsx", "src/app/(app)/gls/mattina/Mattina.tsx", "src/app/(app)/gls/controllo/page.tsx", "src/app/(app)/gls/giornata/page.tsx", "src/app/(app)/gls/file/page.tsx", "src/app/(app)/costi/gls/mandati/page.tsx", "src/app/(app)/costi/gls/mandati/Penali.tsx", "content/vademecum/21-penali-gls.md", "src/content/corsi/penaliGls.ts"]) expect(leggi(f), f).not.toMatch(/telematica|satellit/i);
  });
  it("il cruscotto resta chiuso all'ufficio", () => { expect(bloccato("/gls/cruscotto", SOLO_SUPER)).toBe(true); expect(leggi("src/app/(app)/gls/cruscotto/page.tsx")).toMatch(/await requirePenaliGls\(\)/); });
  it("chi vede i costi vede solo GLS, qualunque cosa scriva nell'indirizzo", () => { expect(leggi("src/app/(app)/conto-economico/rotta/page.tsx")).toMatch(/cliente: Cliente = !ufficio \|\| sp\.cliente === "gls" \? "gls" : "amazon"/); });
});

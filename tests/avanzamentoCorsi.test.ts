import { describe, expect, it } from "vitest";
import { CORSI } from "@/content/corsi";
import { GIRO_SICURO } from "@/content/corsi/sicurezza";
import { puntoCorso, puntoGiro, testaCorsi, type PuntoCorso, type RigaProgresso } from "@/domain/corsi/avanzamento";
import type { Corso } from "@/domain/corsi/corsi";
import { chiave, giroDaRighe } from "@/domain/corsi/percorso";

const lez = (slug: string) => ({ slug, titolo: `Lezione ${slug}`, minuti: 5, obiettivo: "", testo: "", esercizi: [] });
const corso = (id: string, x: Partial<Corso> = {}): Corso => ({ id, titolo: `Corso ${id}`, descrizione: "", perChi: "", lezioni: [lez("a"), lez("b"), lez("c")], ...x });
const righe = (r: Record<string, [boolean, string]>) => new Map<string, RigaProgresso>(Object.entries(r).map(([k, [ok, g]]) => [k, { superataIl: ok ? `${g}T10:00:00.000Z` : null, ultimoIl: `${g}T10:00:00.000Z` }]));

describe("a che punto è un corso", () => {
  it("mai aperto = da iniziare, e si parte dalla prima lezione", () => {
    expect(puntoCorso(corso("x"), new Map())).toMatchObject({ stato: "da-iniziare", ultimoIl: null, prossima: { titolo: "Lezione a", href: "/corsi/x/a" } });
  });
  it("una lezione solo provata basta per essere in corso", () => {
    expect(puntoCorso(corso("x"), righe({ "x/a": [false, "2026-12-01"] }))).toMatchObject({ stato: "in-corso", quanto: "0 lezioni su 3", prossima: { href: "/corsi/x/a" } });
  });
  it("in corso: conta le superate e porta alla prima non fatta; le righe di un altro corso non contano", () => {
    expect(puntoCorso(corso("x"), righe({ "x/a": [true, "2026-12-01"], "xy/a": [true, "2026-12-20"] }))).toMatchObject({ stato: "in-corso", quanto: "1 lezione su 3", ultimoIl: "2026-12-01T10:00:00.000Z", prossima: { href: "/corsi/x/b" } });
  });
  it("tutte superate = finito, senza un passo dopo", () => {
    expect(puntoCorso(corso("x"), righe({ "x/a": [true, "2026-12-01"], "x/b": [true, "2026-12-02"], "x/c": [true, "2026-12-03"] }))).toMatchObject({ stato: "finito", prossima: null });
  });
});

describe("a che punto è il giro sicuro", () => {
  const P = GIRO_SICURO, tutte = new Set(P.fermate.map((f) => f.slug)), firme = { size: P.carte.length };
  const una = righe({ [chiave.fermata(P.id, P.fermate[0].slug)]: [true, "2026-12-18"] });
  it("mai aperto, poi a metà", () => {
    expect(puntoGiro(P, { fatte: new Set(), verifica: { superataIl: null }, firme: { size: 0 } }, new Map())).toMatchObject({ stato: "da-iniziare", prossima: { href: `/corsi/sicurezza/${P.fermate[0].slug}` } });
    expect(puntoGiro(P, { fatte: new Set([P.fermate[0].slug]), verifica: { superataIl: null }, firme: { size: 0 } }, una)).toMatchObject({ stato: "in-corso", prossima: { href: `/corsi/sicurezza/${P.fermate[1].slug}` } });
  });
  it("finite le fermate non è finito: mancano la verifica e poi le firme", () => {
    expect(puntoGiro(P, { fatte: tutte, verifica: { superataIl: null }, firme: { size: 0 } }, una)).toMatchObject({ stato: "in-corso", prossima: { titolo: "la verifica finale", href: "/corsi/sicurezza/verifica" } });
    expect(puntoGiro(P, { fatte: tutte, verifica: { superataIl: "x" }, firme: { size: 1 } }, una)).toMatchObject({ stato: "in-corso", prossima: { titolo: "le firme sulle Golden Rule" } });
    expect(puntoGiro(P, { fatte: tutte, verifica: { superataIl: "x" }, firme }, una)).toMatchObject({ stato: "finito", prossima: null });
  });
  it("l'avviso di un ripasso non conta come attività", () => {
    const r = new Map([...una, ...righe({ [chiave.ripasso(P.id, 0)]: [false, "2026-12-25"] })]);
    expect(puntoGiro(P, { fatte: tutte, verifica: { superataIl: "x" }, firme: { size: 1 } }, r).ultimoIl).toBe("2026-12-18T10:00:00.000Z");
  });
});

describe("lo stato del giro dalle righe dell'avanzamento", () => {
  it("divide fermate, verifica, firme e ripassi, e salta gli altri corsi", () => {
    const P = GIRO_SICURO, il = "2026-12-18T10:00:00.000Z", una = (lezione: string, superataIl: string | null = il) => ({ lezione, tentativi: 2, superataIl });
    const s = giroDaRighe(P.id, [una(chiave.fermata(P.id, "a")), una(chiave.fermata(P.id, "b"), null), una(`${P.id}/_verifica`), una(`${P.id}/_firma-x`), una(`${P.id}/_firma-y`, null), una(chiave.ripasso(P.id, 1), null), una("tracking/a")]);
    expect(s).toEqual({ fatte: new Set(["a"]), verifica: { tentativi: 2, superataIl: il }, firme: new Map([["x", il]]), ripassi: new Map([[1, { fattoIl: null }]]) });
  });
});

describe("la testa della pagina", () => {
  const p = (id: string, stato: PuntoCorso["stato"], ultimoIl: string | null = null, quanto = "1 lezione su 3"): PuntoCorso =>
    ({ id, titolo: `Corso ${id}`, stato, ultimoIl, quanto, prossima: stato === "finito" ? null : { titolo: `lezione di ${id}`, href: `/corsi/${id}/a` } });
  it("niente iniziato: tutto chiuso e «Inizia» sul primo", () => {
    expect(testaCorsi([p("a", "da-iniziare"), p("b", "da-iniziare")])).toEqual({ frase: "Non hai ancora iniziato nessun corso: ce ne sono 2.", aperto: null, dove: null, bottone: { testo: "Inizia: Corso a", href: "/corsi/a/a" } });
    expect(testaCorsi([p("a", "da-iniziare")]).frase).toBe("Non hai ancora iniziato nessun corso: ce n'è uno.");
  });
  it("due corsi a metà: aperto solo quello su cui si è lavorato per ultimo", () => {
    const t = testaCorsi([p("a", "in-corso", "2026-12-01"), p("b", "finito", "2026-12-20"), p("c", "in-corso", "2026-12-10"), p("d", "da-iniziare")]);
    expect(t.frase).toBe("1 corso finito, 2 in corso, 1 da iniziare.");
    expect(t.aperto?.id).toBe("c");
    expect(t.bottone).toEqual({ testo: "Continua: lezione di c", href: "/corsi/c/a" });
    expect(t.dove).toBe("Eri rimasto a «Corso c»: 1 lezione su 3.");
  });
  it("la frase del giro sicuro sta dentro la riga", () => {
    expect(testaCorsi([p("a", "in-corso", "2026-12-01", "Giro finito: manca la verifica.")]).dove).toBe("Eri rimasto a «Corso a»: giro finito, manca la verifica.");
  });
  it("quello che è zero non si nomina; finito tutto non c'è pulsante", () => {
    expect(testaCorsi([p("a", "finito"), p("b", "finito"), p("c", "da-iniziare")])).toMatchObject({ frase: "2 corsi finiti, 1 da iniziare.", aperto: null, bottone: { testo: "Inizia: Corso c" } });
    expect(testaCorsi([p("a", "in-corso", "2026-12-01"), p("b", "da-iniziare")]).frase).toBe("1 corso iniziato, 1 da iniziare.");
    expect(testaCorsi([p("a", "finito")])).toEqual({ frase: "Hai finito tutti i corsi. Le lezioni restano aperte per ripassare.", aperto: null, dove: null, bottone: null });
    expect(testaCorsi([])).toMatchObject({ frase: "Per ora non hai corsi aperti.", bottone: null });
  });
  it("lettura non riuscita: lo dice, senza conti e senza «Inizia»", () => {
    expect(testaCorsi(null, 1)).toEqual({ frase: "Non riesco a leggere a che punto sei: riprova tra poco.", aperto: null, dove: null, bottone: null });
  });
  it("finiti quelli aperti ma il titolare ne tiene chiusi altri: non dice «tutti» e basta", () => {
    expect(testaCorsi([p("a", "finito")], 1)).toMatchObject({ frase: "Hai finito tutti i corsi aperti per te: ce n'è ancora uno, te lo apre il titolare quando è il momento.", bottone: null });
    expect(testaCorsi([p("a", "finito")], 2).frase).toContain("ce ne sono ancora 2, te li apre il titolare");
    expect(testaCorsi([p("a", "finito"), p("b", "da-iniziare")], 1).frase).toBe("1 corso finito, 1 da iniziare.");
  });
  it("con i corsi veri ogni passo porta a una lezione che c'è", () => {
    for (const c of CORSI) expect(puntoCorso(c, new Map()).prossima?.href).toBe(`/corsi/${c.id}/${c.lezioni[0].slug}`);
  });
});

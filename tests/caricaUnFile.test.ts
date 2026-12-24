import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";

vi.mock("server-only", () => ({}));

import { menuPer, nascostiMenu, pagineApribili, SOLO_SUPER } from "@/components/navModel";
import { chiLoCarica, dominiVisibili, fileVisibili, gruppiConDati, registroVisibile, scelteAMano, sintesiRegistro } from "@/app/(app)/caricamenti/sintesi";
import { DOMINI, type Cella, type IdDominio, type RigaRegistro, type StatoCella } from "@/domain/completezza";
import { DESTINAZIONI } from "@/domain/riconosciFile";
import { can } from "@/lib/rbac";

// «Carica un file» (24/12/2026): il titolare vede tutto; chi fa il giro del portale solo i file e i dati delle sue pagine
const leggi = (f: string) => readFileSync(f, "utf8"), pagina = leggi("src/app/(app)/caricamenti/page.tsx"), auth = leggi("src/lib/auth.ts");
const GIRO = ["/portale-amazon", "/incentivi-peak", "/qualita-amazon", "/caricamenti"];
const guarda = (nascosti: string[] = [], fileGls = false) => ({ titolare: false, apribili: pagineApribili({ role: "ADMIN", nascosti: [...nascosti, ...SOLO_SUPER], fuoriMenu: fileGls ? [] : ["/gls/file"] }, fileGls) });
const titolare = { titolare: true, apribili: pagineApribili({ role: "ADMIN", superAdmin: true }, true) };
const riga = (dominio: IdDominio, stato: StatoCella = "ok"): RigaRegistro => ({ dominio, station: "DER1", celle: { "2026-12": { stato, finoAl: null, scadenza: "2027-01-05", nota: "" } as Cella }, mancaDal: stato === "mancante" ? "2026-12" : null, mai: false });
const registro = () => ({ righe: DOMINI.map((d) => riga(d.id, d.id === "buste-sic" || d.id === "portale" ? "mancante" : "ok")), nonLetti: ["certificati", "adit"] as IdDominio[], responsabili: { portale: "Un nome" }, senzaTelepass: ["DLZ2"] });
const RISERVATI: IdDominio[] = ["buste-sic", "buste-std", "certificati", "payroll"];

describe("chi apre «Carica un file»", () => {
  it("il titolare e chi fa il giro del portale: la pagina si protegge da sola, agli altri la voce non si disegna", () => {
    expect(SOLO_SUPER).not.toContain("/caricamenti");
    expect(pagina).toContain("await requireGiro()"); expect(pagina).not.toContain("requireSuperAdmin");
    expect(auth).toContain(`const PAGINE_GIRO = [${GIRO.map((h) => `"${h}"`).join(", ")}];`);
    const voci = (fuoriMenu: string[]) => menuPer("ADMIN", nascostiMenu({ nascosti: SOLO_SUPER, fuoriMenu })).flatMap((g) => g.items.map((v) => v.href));
    expect(voci([])).toContain("/caricamenti"); expect(voci(GIRO)).not.toContain("/caricamenti");
    // nemmeno la ricerca e le zone di caricamento la propongono a chi verrebbe rimandato indietro
    expect(pagineApribili({ role: "ADMIN", nascosti: SOLO_SUPER, fuoriMenu: GIRO }, false)).not.toContain("/caricamenti");
  });
  it("requireUser guarda chi vede il forecast: sono gli stessi ruoli che possono caricare i file", () => {
    for (const role of ["ADMIN", "CONTROLLO", "RESP_MEZZI", "DRIVER", "STAGISTA", "COMPLIANCE", "OPERATIONS"] as Role[]) expect(can({ role }, "import.run"), role).toBe(can({ role }, "forecast.view"));
  });
});

describe("cosa ci vede", () => {
  it("il titolare tutto, com'era", () => {
    const r = registro(), file = [{ id: "buste-sic", href: "/personale-buste/archivio", chi: "sessione" as const }, { id: "payroll", href: null, chi: "tu" as const }];
    expect(dominiVisibili(titolare)).toEqual(DOMINI.map((d) => d.id));
    expect(registroVisibile(r, titolare)).toBe(r); expect(fileVisibili(file, titolare)).toBe(file);
    expect(scelteAMano(titolare.apribili)).toHaveLength(Object.keys(DESTINAZIONI).length);
  });
  it("gli altri solo i dati delle loro pagine: niente buste, certificati e payroll, niente nomi", () => {
    const suoi = dominiVisibili(guarda());
    for (const d of [...RISERVATI, "mandati-gls", "file-gls"] as IdDominio[]) expect(suoi, d).not.toContain(d);
    expect(suoi).toEqual(expect.arrayContaining(["portale", "harmony", "fatturato", "carburante", "pedaggi", "presenze-sic"]));
    expect(dominiVisibili(guarda([], true))).toEqual(expect.arrayContaining(["mandati-gls", "file-gls"]));
    expect(dominiVisibili(guarda(["/presenze"]))).not.toContain("presenze-sic");
    const r = registroVisibile(registro(), guarda());
    expect(r.righe.map((x) => x.dominio)).toEqual(suoi);
    expect(r.responsabili).toEqual({}); expect(r.nonLetti).toEqual(["adit"]); expect(r.senzaTelepass).toEqual(["DLZ2"]);
    expect(registroVisibile(registro(), guarda(["/carburante-telepass/telepass"])).senzaTelepass).toEqual([]);
  });
  it("i conti e le barre si fanno sulle righe che vede, e una parte senza righe non si mostra", () => {
    const conta = (chi: Parameters<typeof registroVisibile>[1]) => { const r = registroVisibile(registro(), chi); return sintesiRegistro(r.righe, "2026-12", r.nonLetti); };
    expect(conta(titolare).ciechi).toBe(2);
    const s = conta(guarda());
    expect([s.righe, s.ciechi, s.datiCiechi]).toEqual([dominiVisibili(guarda()).length, 1, ["Portale Amazon (pacchi e rotte)"]]);
    expect(gruppiConDati(s).map((g) => g.gruppo)).toEqual(["Persone", "Soldi", "Mezzi"]);
    const senzaPersone = conta(guarda(["/presenze", "/costi/gls"]));
    expect(gruppiConDati(senzaPersone).map((g) => g.gruppo)).toEqual(["Soldi", "Mezzi"]);
    // una parte i cui dati adesso non si leggono invece resta: non si sa se manca qualcosa
    expect(gruppiConDati(sintesiRegistro([], "2026-12", ["adit"])).map((g) => g.gruppo)).toEqual(["Soldi"]);
    // la pagina filtra prima di contare
    expect(pagina.indexOf("fileVisibili([")).toBeLessThan(pagina.indexOf("sintesiFile(tutti)"));
    expect(pagina).toContain("sintesiRegistro(registro.righe, corrente, registro.nonLetti)"); expect(pagina).toContain("registro = registroVisibile(intero, chi)");
  });
  it("i file: quelli che carica lei, mai quelli per la sessione di lavoro né il payroll", () => {
    // gli indirizzi veri dell'elenco, letti dal codice (le letture vogliono il database)
    const file = [...leggi("src/lib/caricamenti.ts").matchAll(/id: "([^"]+)"[^\n]*? chi: "(tu|sessione|da solo)", href: "([^"]+)"/g)].map((m) => ({ id: m[1], chi: m[2] as "tu" | "sessione" | "da solo", href: m[3] }));
    expect(file.length).toBeGreaterThan(30);
    const visti = fileVisibili(file, guarda()).map((x) => x.id);
    for (const id of ["buste-sic", "buste-std", "tredicesime", "organico", "leogruppo", "std", "certificati-malattia", "payroll", "payroll-gls", "riconsegne", "mandato-gls"]) { expect(file.map((x) => x.id), id).toContain(id); expect(visti, id).not.toContain(id); }
    expect(visti).toEqual(expect.arrayContaining(["fatture", "forecast", "portale-amazon", "q8", "telepass", "lista-targhe", "presenze"]));
  });
  it("niente «Da dare a Claude» e niente «La vedi solo tu»", () => {
    expect(pagina).toContain('titolare && !filtro && sp.chi === "sessione"'); expect(pagina).toMatch(/\{titolare && <Link[^\n]*Da dare a Claude/);
    expect(pagina).not.toMatch(/vedi solo tu/i);
  });
});

describe("il riquadro per trascinare", () => {
  it("sta in cima, prima di «Cosa c'è e cosa manca», e le ancore restano", () => {
    const posto = (x: string) => { const i = pagina.indexOf(x); expect(i, x).toBeGreaterThan(0); return i; };
    expect(posto("<CaricaQualsiasi")).toBeLessThan(posto('aria-label="Cosa c\'è e cosa manca"'));
    expect(posto('aria-label="Cosa c\'è e cosa manca"')).toBeLessThan(posto("<RegistroCompletezza r="));
    const tutto = pagina + leggi("src/app/(app)/caricamenti/CaricaQualsiasi.tsx") + leggi("src/app/(app)/caricamenti/Registro.tsx");
    for (const a of ["qualsiasi", "punti-ciechi", "registro", "registro-tabelle", "file", "elenco"]) expect(tutto, a).toContain(`id="${a}"`);
    expect(tutto).toContain("id={`registro-${gr.toLowerCase()}`}");
  });
  it("a mano si sceglie solo tra le proprie pagine, con la zona di riserva se c'è", () => {
    const scelte = scelteAMano(guarda().apribili);
    expect(scelte.every((d) => !d.chiusa && guarda().apribili.includes(d.href.split(/[?#]/)[0]))).toBe(true);
    for (const id of ["certificati-malattia", "leogruppo", "std", "file-gls"]) expect(scelte.map((d) => d.id), id).not.toContain(id);
    expect(scelte.find((d) => d.id === "mandato-gls")?.href).toBe("/costi/gls/mandati#carica");
    expect(scelteAMano(null)).toHaveLength(Object.keys(DESTINAZIONI).length);
  });
  it("un file di una pagina chiusa: dice chi lo carica", () => {
    expect(chiLoCarica(DESTINAZIONI.leogruppo.href)).toContain("lo carica il titolare");
    expect(chiLoCarica(DESTINAZIONI["certificati-malattia"].href)).toContain("lo carica il titolare");
    expect(chiLoCarica(DESTINAZIONI["file-gls"].href)).toContain("chi segue quella pagina");
  });
});

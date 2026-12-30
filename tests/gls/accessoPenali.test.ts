import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { can } from "@/lib/rbac";
import { bloccato, menuPer, paginaIniziale, puoAprire, SOLO_SUPER } from "@/components/navModel";
import { puoUsareAssistente } from "@/domain/assistente";
import { NOME_RUOLO, ruoloChiuso } from "@/domain/ruoli";
import { CASA_PENALI, CORSO_PENALI, ISTRUZIONI_PENALI, soloPenaliGls } from "@/domain/gls/accessoPenali";
import { corso } from "@/content/corsi";
import { regole, REGOLE_GLS } from "@/content/regoleGls";

// Il ruolo «Penali GLS» (titolare 28/12/2026): «vedano solo la parte questa sulle penali GLS e possano caricare i file».
const leggi = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8"), RUOLO = "GLS_PENALI" as const;

describe("chi segue le penali di GLS apre solo quella parte", () => {
  it("aperte: il controllo, i file, le penali, la prova, le regole, le richieste e il proprio account", () => {
    for (const p of ["/gls/cruscotto", "/gls/cruscotto/SIC-12", "/gls/controllo", "/gls/giornata", "/gls/zone", "/gls/zone/B6", "/gls/mattina", "/gls/file", "/costi/gls/mandati", "/costi/gls/mandati/contesta", "/corsi/mattina-gls", "/corsi/penali-gls/chi-paga", ISTRUZIONI_PENALI, "/segnala", "/account", "/api/gls/cruscotto", "/api/gls/mattina", "/api/gls/penali", "/api/segnala/abc"]) expect(soloPenaliGls(p), p).toBe(true);
  });
  it("chiuse: gli originali con i nomi dei destinatari, gli altri numeri di GLS, i costi e tutto il resto", () => {
    for (const p of ["/", "/api/gls/file/abc", "/api/gls/file", "/gls/pacco", "/gls/mattinata", "/costi/gls", "/costi", "/costi/consuntivo", "/conto-economico", "/conto-economico/rotta", "/riunione", "/inizio", "/panoramica", "/home", "/richieste", "/users", "/corsi", "/corsi/sicurezza", "/vademecum", "/vademecum/01-contatti", "/presenze/gls", "/personale-buste", "/caricamenti", "/api/cerca", "/api/assistente", "/api/mcp", "/fatture-amazon/registro"]) expect(soloPenaliGls(p), p).toBe(false);
  });
  it("ha solo i suoi due permessi: le azioni dell'ufficio non gli rispondono", () => {
    const tutti = [...leggi("src/lib/rbac.ts").split("const MATRIX")[0].matchAll(/^ {2}\| "([^"]+)"/gm)].map((m) => m[1]) as Parameters<typeof can>[1][];
    expect(tutti.length).toBeGreaterThan(30);
    expect(tutti.filter((a) => can({ role: RUOLO }, a)).sort()).toEqual(["gls.penali", "segnala.invia"]);
    // e nessun altro ruolo prende il suo permesso: agli altri quelle pagine restano chiuse
    for (const r of Object.keys(NOME_RUOLO).filter((x) => x !== RUOLO && x !== "GLS_COMPLETO")) expect(can({ role: r as typeof RUOLO }, "gls.penali"), r).toBe(false);
  });
  it("menu: solo pagine aperte; niente assistente né ricerca", () => {
    const voci = menuPer(RUOLO).flatMap((g) => g.items.map((i) => i.href));
    expect(voci).toEqual(["/gls/cruscotto", "/gls/controllo", "/gls/giornata", "/gls/zone", "/gls/mattina", "/gls/file", "/costi/gls/mandati", "/segnala"]);
    expect(voci.every((v) => soloPenaliGls(v))).toBe(true);
    expect(paginaIniziale(RUOLO)).toBe(CASA_PENALI);
    expect(puoUsareAssistente(RUOLO)).toBe(false);
    expect(ruoloChiuso(RUOLO) && ruoloChiuso("OPERATIONS") && !ruoloChiuso("ADMIN")).toBe(true);
  });
  it("il controllo di ogni mattina resta chiuso all'ufficio", () => {
    expect(bloccato(CASA_PENALI, SOLO_SUPER)).toBe(true);
    expect(puoAprire({ role: "ADMIN", nascosti: SOLO_SUPER }, CASA_PENALI)).toBe(false);
  });
  it("ogni regola citata porta a una lezione e a istruzioni che si aprono", () => {
    expect(corso(CORSO_PENALI)).toBeTruthy();
    for (const r of regole(Object.keys(REGOLE_GLS) as (keyof typeof REGOLE_GLS)[])) { expect(soloPenaliGls(r.lezione.split("#")[0]), r.lezione).toBe(true); expect(soloPenaliGls(r.istruzioni.split("#")[0]), r.istruzioni).toBe(true); }
  });
});

describe("malattie e infortuni di GLS: solo i numeri, solo a GLS_COMPLETO", () => {
  it("si apre quella pagina e basta: certificati ed Excel hanno i nomi", () => {
    expect(soloPenaliGls("/personale-assenze", "GLS_COMPLETO")).toBe(true); expect(soloPenaliGls("/personale-assenze")).toBe(false);
    for (const p of ["/personale-assenze/certificati", "/api/personale/assenze", "/personale-malattia", "/personale-buste"]) expect(soloPenaliGls(p, "GLS_COMPLETO"), p).toBe(false);
    expect(can({ role: "GLS_COMPLETO" }, "gls.assenze")).toBe(true); for (const r of Object.keys(NOME_RUOLO).filter((x) => x !== "GLS_COMPLETO" && x !== "ADMIN")) expect(can({ role: r as typeof RUOLO }, "gls.assenze"), r).toBe(false);
    expect(menuPer("GLS_COMPLETO")[0].items.at(-1)!.href).toBe("/personale-assenze"); expect(menuPer(RUOLO).flatMap((g) => g.items.map((i) => i.href))).not.toContain("/personale-assenze");
  });
  it("la pagina decide da sé: GLS per forza, e i nomi si tolgono sul server", () => {
    const s = leggi("src/app/(app)/personale-assenze/page.tsx");
    expect(s).toMatch(/if \(!titolare && !can\(user, "gls\.assenze"\)\) redirect\("\/"\)/); expect(s).toContain('gls = !titolare || q.cliente === "gls"'); expect(s).toContain('nome: ""'); expect(s).toContain("compatta(inPagina)"); expect(s).not.toContain("compatta(persone)");
  });
});

describe("i blocchi stanno sul server", () => {
  it("pagine e azioni delle penali chiedono requirePenaliGls, ognuna da sé", () => {
    for (const p of ["src/app/(app)/gls/mattina/page.tsx", "src/app/(app)/costi/gls/mandati/contesta/page.tsx", "src/app/api/gls/penali/route.ts", "src/app/api/gls/mattina/route.ts", "src/app/api/gls/cruscotto/route.ts"]) expect(leggi(p), p).toMatch(/await requirePenaliGls\(\)/);
    const azioni = leggi("src/app/(app)/gls/mattina/actions.ts").split(/export async function /).slice(1);
    expect(azioni).toHaveLength(6);
    for (const a of azioni) expect(a.slice(0, 40)).toSatisfy(() => a.includes("await requirePenaliGls()"));
  });
  it("restano solo del titolare: gli originali, confermare un file che non torna, decidere una penale", () => {
    expect(leggi("src/app/api/gls/file/[id]/route.ts")).toMatch(/superAdmin|requireSuperAdmin/);
    expect(leggi("src/app/(app)/gls/file/actions.ts").split("export async function confermaFile")[1]).toMatch(/^[\s\S]{0,160}requireSuperAdmin\(\)/);
    expect(leggi("src/app/(app)/controlli/actions.ts").split("export async function segnaCaso")[1]).toMatch(/requireSuperAdmin\(\)/);
  });
  it("il ruolo lo dà solo il titolare, e solo lui rifà la password: apre pagine riservate", () => {
    const s = leggi("src/app/(app)/users/actions.ts").split("async function proteggi")[1].split("export async function")[0];
    expect(s).toMatch(/eRuoloGls\(x\.nuovoRuolo\)\) no\(/);
    expect(s).toMatch(/eRuoloGls\(u\.role\)\) errore\(/);
  });
  it("dandolo a un'utenza che c'è già la password cambia, e il ruolo vale subito", () => {
    const s = leggi("src/app/(app)/users/actions.ts").split("async function changeUserRoleAction")[1].split("export async function")[0];
    expect(s).toMatch(/eRuoloGls\(role\) && !eRuoloGls\(user\.role\) \? crypto/); expect(s).toMatch(/hashPassword\(nuova\), deveCambiarePassword: true/); expect(s).not.toContain("menuNascosti");
    expect(leggi("src/lib/auth.ts")).toMatch(/\{ \.\.\.cookie, role: f\.role, stationId: f\.stationId \}/);
  });
});

import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import { COOKIE_GUARDA, FINE_GUARDA, PAGINA_GUARDA, SOLO_GUARDARE, siFerma, siPuoGuardare, tornaA } from "@/domain/guardaCome";
import { creaGuarda, leggiGuarda } from "@/lib/guardaCome";
import { middleware } from "@/middleware";

process.env.AUTH_SECRET = "segreto-di-prova-lungo-abbastanza";
const leggi = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8"), accesso = (id: string) => new SignJWT({ id }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("1h").sign(new TextEncoder().encode(process.env.AUTH_SECRET));
const chiedi = async (metodo: string, percorso: string, io: string, guarda?: string) => middleware(new NextRequest(`http://sito.it${percorso}`, { method: metodo, headers: { cookie: `fleet_session=${await accesso(io)}${guarda ? `; ${COOKIE_GUARDA}=${guarda}` : ""}` } }));

describe("«Guarda come»: il titolare vede il sito come chi segue GLS, senza poter salvare", () => {
  it("si guarda solo chi segue GLS e può entrare; mai un titolare, l'ufficio o un'utenza chiusa", () => {
    expect(["GLS_PENALI", "GLS_COMPLETO"].map((role) => siPuoGuardare({ role, active: true }))).toEqual([true, true]);
    for (const u of [{ role: "ADMIN", active: true }, { role: "OPERATIONS", active: true }, { role: "GLS_PENALI", active: false }, { role: "GLS_PENALI", active: true, superAdmin: true }]) expect(siPuoGuardare(u)).toBe(false);
  });
  it("il cookie vale solo con l'accesso di chi l'ha chiesto, e uno finto non vale", async () => {
    const t = await creaGuarda("titolare", "altro");
    expect(await leggiGuarda(t, "titolare")).toBe("altro"); expect(await leggiGuarda(t, "un-collega")).toBeNull(); expect(await leggiGuarda(t, null)).toBeNull();
    // il cookie di accesso al posto di quello di «guarda come», e viceversa, non si riconosce
    expect(await leggiGuarda(await accesso("titolare"), "titolare")).toBeNull(); expect(await leggiGuarda("finto", "titolare")).toBeNull();
    const r = await middleware(new NextRequest("http://sito.it/gls/cruscotto", { headers: { cookie: `fleet_session=${t}` } })); expect(r.headers.get("x-middleware-next")).toBeNull();
  });
  it("mentre si guarda le pagine si aprono e ogni salvataggio si ferma sul server, con la sua frase", async () => {
    const t = await creaGuarda("titolare", "altro");
    expect((await chiedi("GET", "/gls/cruscotto", "titolare", t)).headers.get("x-middleware-next")).toBe("1");
    for (const [m, p] of [["POST", "/gls/mattina"], ["POST", "/segnala"], ["POST", "/users"], ["PUT", "/api/x"], ["DELETE", "/api/x"], ["PATCH", "/api/x"], ["POST", "/api/uso"], ["POST", FINE_GUARDA]]) {
      const r = await chiedi(m, p, "titolare", t); expect(r.status, `${m} ${p}`).toBe(403); expect(await r.text()).toBe(SOLO_GUARDARE); expect(r.headers.get("content-type")).toBe("text/plain");
    }
    expect(siFerma("POST", PAGINA_GUARDA)).toBe(false); expect(siFerma("post", "/gls/file")).toBe(true); expect(siFerma("GET", "/api/gls/cruscotto")).toBe(false);
  });
  it("chi non sta guardando nessuno salva come sempre", async () => {
    expect((await chiedi("POST", "/gls/mattina", "titolare")).headers.get("x-middleware-next")).toBe("1");
    expect((await chiedi("POST", "/gls/mattina", "un-collega", await creaGuarda("titolare", "altro"))).headers.get("x-middleware-next")).toBe("1");
  });
  it("alla fine si torna solo a un indirizzo del sito", () => {
    expect(["/gls/cruscotto/SIC-12", "/gls/file"].map(tornaA)).toEqual(["/gls/cruscotto/SIC-12", "/gls/file"]);
    for (const x of ["//male.it", "https://male.it", "/\\male.it", "gls", "", null, "/guarda-come/fine", "/a?b=c"]) expect(tornaA(x), String(x)).toBe("/");
  });
  it("il collegamento diretto lo apre solo il titolare, e parte il solito modulo", () => {
    const s = leggi("src/app/(app)/guarda/[id]/page.tsx"); expect(s).toMatch(/await requireSuperAdmin\(\)/); expect(s).toContain("!siPuoGuardare(u)"); expect(s).toContain("tornaA(dove)"); expect(s).not.toContain("comincia(");
    expect(leggi("src/app/guarda-come/route.ts")).toMatch(/if \(!host \|\| host !== qui\) return vai\("\/"\);[\s\S]*tornaA\(dove\)/);
  });
  it("comincia solo il titolare, resta scritto a nome suo, e chi esce smette di guardare", () => {
    const auth = leggi("src/lib/auth.ts"), a = leggi("src/lib/audit.ts");
    expect(auth).toMatch(/comincia[\s\S]{0,260}!f\?\.active \|\| !f\.superAdmin\) return null/); expect(auth.match(/delete\(COOKIE_GUARDA\)/g)!.length).toBe(3);
    expect(a).toContain("suo ? g.titolare : params.userId"); expect(leggi("src/lib/guardaComeElenco.ts")).toContain("if (!user.superAdmin) return [];");
  });
});

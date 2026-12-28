import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { accessoTolto, PAGINA_USCITA } from "@/domain/accesso";
import { PAGINE_AVVISO_FORECAST, staInCima } from "@/domain/notifiche";
import { DESTINAZIONI } from "@/domain/riconosciFile";
import { segnoFile } from "@/domain/forecast/nonSalvati";

const leggi = (f: string) => readFileSync(f, "utf8");

describe("chi viene disattivato mentre è dentro esce subito", () => {
  it("esce chi non è attivo o non c'è più; non esce nessuno se il database non risponde", () => {
    expect(accessoTolto({ active: true })).toBe(false);
    expect(accessoTolto({ active: false })).toBe(true);
    expect(accessoTolto(null)).toBe(true);
    expect(accessoTolto(undefined)).toBe(false);
  });
  it("lo guarda requireUser, prima di tutto il resto, e una lettura fallita resta diversa da «non c'è più»", () => {
    const t = leggi("src/lib/auth.ts"), corpo = t.slice(t.indexOf("export async function requireUser"));
    expect(corpo.indexOf("if (accessoTolto(suoi)) await mandaFuori()")).toBeGreaterThan(0);
    expect(corpo.indexOf("accessoTolto(suoi)")).toBeLessThan(corpo.indexOf("bloccato("));
    expect(t).toContain("catch { return undefined; }");
  });
  it("la pagina di uscita è pubblica, e chi l'accesso ce l'ha non lo fa uscire", () => {
    expect(PAGINA_USCITA.startsWith("/login/")).toBe(true);
    const r = leggi("src/app/login/uscita/route.ts");
    expect(r.indexOf('new URL("/", req.url)')).toBeLessThan(r.indexOf("await togliSessione()"));
  });
  it("ogni pagina ha il suo controllo: il layout non si riesegue passando tra le pagine della stessa cartella", () => {
    const pagine = (readdirSync("src/app/(app)", { recursive: true }) as string[]).filter((f) => f.endsWith("page.tsx"));
    expect(pagine.length).toBeGreaterThan(80);
    // una pagina che rimanda e basta non mostra niente
    const senza = pagine.filter((f) => { const t = leggi(`src/app/(app)/${f}`); return !/\bawait (require\w+|utente\w+)\(/.test(t) && !(/redirect\(/.test(t) && !/<\w/.test(t.replace(/Promise<[^;]*>/g, ""))); });
    expect(senza).toEqual([]);
  });
  it("anche dove si guarda solo il cookie per mostrare qualcosa", () => {
    expect(leggi("src/app/(app)/vademecum/img/[name]/route.ts")).toContain("sessioneTolta(user)");
  });
});

describe("l'avviso delle rotte previste non salvate sta in cima solo dove serve", () => {
  const forecast = { href: `${DESTINAZIONI.forecast.href}?${segnoFile("abc")}&zona=x` };
  it("tre pagine sì, le altre no", () => {
    for (const p of PAGINE_AVVISO_FORECAST) expect(staInCima(forecast, p), p).toBe(true);
    for (const p of ["/vehicles", "/panoramica", "/fatture-amazon/forecast/storico", "/fatture-amazon"]) expect(staInCima(forecast, p), p).toBe(false);
  });
  it("gli altri avvisi restano ovunque, anche quelli che portano alla pagina delle rotte previste senza un file", () => {
    for (const href of [null, "/telematica/furgoni-casa", "/fatture-amazon/forecast", "/caricamenti?file=x"]) expect(staInCima({ href }, "/vehicles")).toBe(true);
  });
  it("il conto e la campanella non dipendono dalla pagina", () => {
    const t = leggi("src/components/Notifiche.tsx");
    expect(t).toContain("contoAvvisi(notifiche, chiuse, totale)");
    expect(leggi("src/components/AppShell.tsx")).toContain("<Campanella />");
  });
});

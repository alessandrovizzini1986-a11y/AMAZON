import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Nei testi che si leggono nel sito ci vanno i ruoli («il titolare», «il tutor», «il referente dell'agenzia»), mai i nomi dei
 * colleghi: chi arriva oggi non sa chi sono (regola di sempre: nel codice solo i ruoli). I nomi cercati stanno qui come impronte, non in chiaro.
 * Fuori: i commenti del codice e le quattro pagine del vademecum che servono a sapere a chi scrivere (rubrica, modelli di mail
 * con i destinatari, elenco delle attività con i referenti, contatti dei noleggiatori).
 */
const IMPRONTE = new Set(["8b555452b14c8d35", "f83c31f2a4558a22", "d203ce6d92c4a8a5", "3a6d64c24cf80b69", "a4633e1bc2623243", "d38681074467c0bc", "c848cee7a328f09d", "8cb18f1ba3d7813b", "fed7d29d1c65539b", "c8554f0d730ef41f", "3103b87e6438bfcb"]);
const RUBRICHE = ["01-accessi-contatti.md", "04-multe-albero-template.md", "11-lista-attivita.md", "17-gestione-mezzi.md"];
/** Un autista inventato dei corsi, il nome di un file della contabilità e una cartella di SharePoint: non sono colleghi. */
const CONSENTITI = [/Neri Sara/g, /FO per Valerio/g, /Stima costi Annalisa/g];

const RADICE = process.cwd();
const elenco = (d: string): string[] => fs.readdirSync(path.join(RADICE, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? elenco(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const senzaCommenti = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\w])\/\/.*$/gm, "$1");
const impronta = (p: string) => createHash("sha256").update(p.toLowerCase()).digest("hex").slice(0, 16);

function nomiIn(testo: string): string[] {
  const pulito = CONSENTITI.reduce((t, r) => t.replace(r, ""), testo);
  return [...new Set(pulito.match(/\p{Lu}\p{Ll}{3,}/gu) ?? [])].filter((p) => IMPRONTE.has(impronta(p)));
}

describe("nessun nome di collega nei testi del sito", () => {
  it("pagine, corsi, aiuti e messaggi", () => {
    const trovati = elenco("src").filter((f) => /\.tsx?$/.test(f)).flatMap((f) => nomiIn(senzaCommenti(fs.readFileSync(path.join(RADICE, f), "utf8"))).map((n) => `${f}: ${n}`));
    expect(trovati).toEqual([]);
  });
  it("vademecum e piano del training, tranne le pagine che dicono a chi scrivere", () => {
    const file = [...elenco("content/vademecum").filter((f) => f.endsWith(".md") && !RUBRICHE.some((r) => f.endsWith(r))), "content/training/piano.json"];
    expect(file.flatMap((f) => nomiIn(fs.readFileSync(path.join(RADICE, f), "utf8")).map((n) => `${f}: ${n}`))).toEqual([]);
  });
  it("riconosce davvero un nome (prova del controllo)", () => {
    expect(nomiIn("chiedi al titolare")).toEqual([]);
    expect(nomiIn(`Avvisi ${"Aless"}${"andro"} subito`)).toHaveLength(1);
  });
});

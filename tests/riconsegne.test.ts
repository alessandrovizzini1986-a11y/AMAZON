import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { confrontoFlotta, fattiDi, giorniPiano, giornoCorto, giornoLungo, leggiTarghe, messaggioWhatsapp, nomeVoce, sintesiPiano, testoVoci, type RigaRiconsegna } from "@/domain/flotta/riconsegne";

// dati inventati
let n = 0;
const riga = (giorno: string, station: string, noleggiatore: string, quantita: number, altro: Partial<RigaRiconsegna> = {}): RigaRiconsegna => ({
  id: `r${++n}`, giorno, station, noleggiatore, contratto: null, quantita, tipo: "RESTITUZIONE", dove: null, nota: null, targhe: [], stato: "DA_FARE", fatti: null, esitoNota: null, ...altro,
});
const piano = () => [
  riga("2030-03-08", "AAA1", "Avis", 2), riga("2030-03-08", "AAA1", "Hertz", 3, { targhe: ["AB123CD"] }),
  riga("2030-03-08", "BBB2", "Europcar", 4, { dove: "Bologna", nota: "con il personale dell'altra sede" }),
  riga("2030-03-08", "GLS", "ALD", 7, { contratto: "LT", tipo: "SPOSTAMENTO", dove: "BBB2" }),
  riga("2030-03-10", "AAA1", "Avis", 1),
];

describe("riconsegne dei furgoni (ramp down)", () => {
  it("mette il piano in fila giorno per giorno, con le station e i totali; gli spostamenti stanno a parte", () => {
    const g = giorniPiano(piano(), "2030-03-08");
    expect(g.map((x) => x.giorno)).toEqual(["2030-03-08", "2030-03-10"]);
    expect(g[0]).toMatchObject({ quando: "oggi", restituzioni: 9, spostamenti: 7, fatti: 0, chiuso: false });
    expect(g[0].station.map((s) => `${s.station}:${s.restituzioni}+${s.spostamenti}`)).toEqual(["AAA1:5+0", "BBB2:4+0", "GLS:0+7"]);
    expect(g[1]).toMatchObject({ quando: "futuro", traGiorni: 2, restituzioni: 1 });
    // la somma dei giorni è la somma delle righe
    expect(g.reduce((a, x) => a + x.restituzioni + x.spostamenti, 0)).toBe(piano().reduce((a, r) => a + r.quantita, 0));
  });

  it("la settimana è quella di Amazon (da domenica a sabato)", () => {
    // 8 marzo 2030 è un venerdì, il 10 una domenica: settimane diverse
    const g = giorniPiano(piano(), "2030-03-08");
    expect(g[1].settimana).toBe(g[0].settimana + 1);
    expect(giornoLungo("2030-03-08")).toBe("venerdì 8 marzo");
    expect(giornoCorto("2030-03-10")).toBe("dom 10/03");
  });

  it("scrive le voci con le targhe già note e il posto dove vanno portati", () => {
    const p = piano();
    expect(testoVoci(p.slice(0, 2))).toBe("2 Avis + 3 Hertz (tra cui AB123CD)");
    expect(testoVoci([p[2]])).toBe("4 Europcar → Bologna");
    expect(nomeVoce(p[3])).toBe("ALD LT");
    expect(nomeVoce(riga("2030-03-08", "AAA1", "ALD MT", 1, { contratto: "MT" }))).toBe("ALD MT");
  });

  it("il messaggio di oggi chiede se sono stati restituiti, con il totale e gli spostamenti a parte", () => {
    const m = messaggioWhatsapp(giorniPiano(piano(), "2030-03-08")[0], "Referente");
    expect(m.startsWith("Ciao Referente, oggi (ven 08/03) sono stati restituiti questi furgoni?")).toBe(true);
    expect(m).toContain("*AAA1* (5): 2 Avis + 3 Hertz (tra cui AB123CD)");
    expect(m).toContain("*BBB2* (4): 4 Europcar → Bologna");
    expect(m).toContain("Europcar: con il personale dell'altra sede");
    expect(m).toContain("Totale: 9 furgoni in 2 station.");
    expect(m).toContain("Da spostare (non sono restituzioni), fatto?");
    expect(m).toContain("*GLS*: 7 ALD LT → BBB2");
    expect(m.endsWith("Tutto ok?")).toBe(true);
    // il totale del messaggio non conta gli spostamenti
    expect(m).not.toContain("Totale: 16");
  });

  it("il messaggio cambia per un giorno passato e per uno futuro; senza nome il saluto resta", () => {
    const g = giorniPiano(piano(), "2030-03-09");
    expect(messaggioWhatsapp(g[0], null).startsWith("Ciao, ven 08/03 erano da restituire questi furgoni: sono stati restituiti tutti?")).toBe(true);
    const f = messaggioWhatsapp(g[1], "Referente");
    expect(f.startsWith("Ciao Referente, per dom 10/03 sono previste queste restituzioni:")).toBe(true);
    expect(f).toContain("Totale: 1 furgone in 1 station.");
    expect(f.endsWith("È tutto organizzato?")).toBe(true);
  });

  it("conta i restituiti: tutti se «fatto», il numero scritto se ne sono tornati solo alcuni, mai gli spostamenti", () => {
    const p = piano();
    p[0].stato = "FATTO"; p[1].stato = "PROBLEMA"; p[1].fatti = 1; p[3].stato = "FATTO";
    expect(fattiDi(p[0])).toBe(2); expect(fattiDi(p[1])).toBe(1); expect(fattiDi(p[2])).toBe(0);
    const g = giorniPiano(p, "2030-03-09"), s = sintesiPiano(g);
    expect(g[0]).toMatchObject({ fatti: 3, problemi: 1, chiuso: false });
    expect(s).toMatchObject({ restituzioni: 10, spostamenti: 7, fatti: 3, giorni: 2 });
    expect(s.daChiudere.map((x) => x.giorno)).toEqual(["2030-03-08"]);
    expect(s.oggi).toBeNull(); expect(s.prossimo?.giorno).toBe("2030-03-10");
    p[2].stato = "FATTO";
    expect(sintesiPiano(giorniPiano(p, "2030-03-09")).daChiudere).toEqual([]);
  });

  it("confronta il piano con i furgoni del sito e segnala dove il piano ne chiede di più", () => {
    const p = piano();
    const t = (k: number) => Array.from({ length: k }, (_, i) => ({ targa: `ZZ${String(i).padStart(3, "0")}ZZ`, stato: "ATTIVO", contratto: "BT" }));
    const c = confrontoFlotta(p, [
      { station: "AAA1", noleggiatore: "Avis", contratto: null, targhe: t(2) }, { station: "AAA1", noleggiatore: "Hertz", contratto: null, targhe: t(5) },
      { station: "BBB2", noleggiatore: "Europcar", contratto: null, targhe: t(4) }, { station: "GLS", noleggiatore: "ALD", contratto: "LT", targhe: t(20) },
    ]);
    // Avis a AAA1: 2 + 1 nel piano, 2 sul sito → il piano ne chiede uno in più
    expect(c.find((x) => x.station === "AAA1" && x.voce === "Avis")).toMatchObject({ piano: 3, daFare: 3, sulSito: 2, restano: -1, troppi: true });
    expect(c.find((x) => x.voce === "Hertz")).toMatchObject({ piano: 3, sulSito: 5, restano: 2, troppi: false });
    expect(c.find((x) => x.voce === "ALD LT")).toMatchObject({ piano: 7, sulSito: 20, restano: 13 });
    // una riga già restituita non è più «da fare»
    p[0].stato = "FATTO";
    expect(confrontoFlotta(p, [{ station: "AAA1", noleggiatore: "Avis", contratto: null, targhe: t(1) }]).find((x) => x.voce === "Avis")).toMatchObject({ daFare: 1, troppi: false });
    expect(c.reduce((a, x) => a + x.piano, 0)).toBe(p.reduce((a, r) => a + r.quantita, 0));
  });

  it("legge le targhe scritte a mano e dice quali non sembrano targhe", () => {
    expect(leggiTarghe("ab123cd, EF 456 GH;ab123cd  xx1")).toEqual({ targhe: ["AB123CD", "EF", "456", "GH", "XX1"], strane: ["EF", "456", "GH", "XX1"] });
    expect(leggiTarghe("ab123cd ef456gh")).toEqual({ targhe: ["AB123CD", "EF456GH"], strane: [] });
    expect(leggiTarghe("")).toEqual({ targhe: [], strane: [] });
  });

  it("nel codice non c'è il nome di chi segue le riconsegne: sta in Configurazione", () => {
    for (const f of ["src/domain/flotta/riconsegne.ts", "src/lib/flotta/riconsegne.ts", "src/app/(app)/vehicles/riconsegne/page.tsx", "src/app/(app)/vehicles/riconsegne/Vista.tsx", "src/app/(app)/vehicles/riconsegne/Messaggio.tsx"]) expect(readFileSync(f, "utf8")).not.toMatch(/Thomas/i);
    expect(readFileSync("src/lib/flotta/riconsegne.ts", "utf8")).toContain("flotta.riconsegne.destinatario");
    // la pagina la apre solo chi gestisce i mezzi
    expect(readFileSync("src/app/(app)/vehicles/riconsegne/page.tsx", "utf8")).toContain('assertCan(user, "vehicle.manage")');
    // le tabelle restano intere: accorciate prima dell'accensione della pagina davano l'errore React #418 (vedi Vista.tsx)
    const vista = readFileSync("src/app/(app)/vehicles/riconsegne/Vista.tsx", "utf8");
    expect(vista.match(/<table /g)?.length).toBe(vista.match(/<table [^>]*data-tabella-intera/g)?.length);
    // ogni salvataggio restituisce il piano riletto, e la pagina lo mostra senza aspettare una rilettura
    const azioni = readFileSync("src/app/(app)/vehicles/riconsegne/actions.ts", "utf8");
    expect(azioni.match(/Promise<RigaRiconsegna\[\]>/g)?.length).toBe(2);
    expect(vista).toContain("fatto={setRighe}");
  });
});

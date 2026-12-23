/**
 * Percorsi a binario dei moduli: lo stato di ogni passo si calcola dai dati veri.
 * Il primo passo obbligatorio non fatto è "ora", i successivi "dopo"; i facoltativi
 * non bloccano. Nessun passo si inventa: se un dato non è noto al sito, il passo non c'è.
 */
export type StatoPasso = "fatto" | "ora" | "dopo" | "facoltativo";
export type PassoDef = { id: string; titolo: string; href?: string; fatto: boolean; facoltativo?: boolean; nota?: string };
export type Passo = Omit<PassoDef, "fatto" | "facoltativo"> & { stato: StatoPasso };
export type Percorso = { id: string; titolo: string; passi: Passo[] };

export function stati(passi: PassoDef[]): Passo[] {
  let trovato = false;
  return passi.map(({ fatto, facoltativo, ...p }) => {
    if (fatto) return { ...p, stato: "fatto" as const };
    if (facoltativo) return { ...p, stato: "facoltativo" as const };
    if (!trovato) { trovato = true; return { ...p, stato: "ora" as const }; }
    return { ...p, stato: "dopo" as const };
  });
}

export const prossimo = (p: Percorso) => p.passi.find((x) => x.stato === "ora") ?? null;
export const completato = (p: Percorso) => p.passi.every((x) => x.stato === "fatto" || x.stato === "facoltativo");

const it = (m: string) => m.split("-").reverse().join("/");

/**
 * I passi che una pagina propone sotto il suo esito («e adesso?», `PassoDopo`): titolo e indirizzo sono scritti qui una volta
 * sola e li usano anche i percorsi in testa alle pagine, così le due guide non possono dire cose diverse.
 */
export const PASSO = {
  verifica: () => ({ titolo: "Verifica tracking", href: "/presenze/verifica" }),
  /** senza mese quando è ancora aperto: la pagina del Fine mese si apre sempre sul mese scorso */
  fineMese: (mese?: string) => ({ titolo: `Controllo di fine mese ${mese ? `${it(mese)} ` : ""}(tracking vs Zucchetti)`, href: "/presenze/fine-mese" }),
  stimaCosti: (mese: string) => ({ titolo: "Calcola e salva la stima STD", href: `/costi/fine-mese?mese=${mese}` }),
};
export type PassoSotto = { titolo: string; href: string };

/** Costi, giorno di chiusura del mese M. */
export function percorsoCostiFineMese(x: { mese: string; anagraficaEtaMesi: number | null; aditMesePrec: boolean; stimaStd: boolean; stimaSic: boolean }): Percorso {
  return {
    id: "costi-fine-mese", titolo: `Chiusura costi ${it(x.mese)}`,
    passi: stati([
      { id: "anagrafica", titolo: "Anagrafica CDL aggiornata (al massimo 3 mesi)", href: "/costi/parametri#anagrafica", fatto: x.anagraficaEtaMesi !== null && x.anagraficaEtaMesi <= 3, nota: x.anagraficaEtaMesi === null ? "nessuna anagrafica caricata" : x.anagraficaEtaMesi > 3 ? `ha ${x.anagraficaEtaMesi} mesi: chiedi a HR quella nuova` : undefined },
      { id: "adit", titolo: "ADIT del mese precedente caricato (tariffe STD)", href: "/costi/consuntivo", fatto: x.aditMesePrec },
      { id: "stima-std", ...PASSO.stimaCosti(x.mese), fatto: x.stimaStd },
      { id: "stima-sic", titolo: "Salva la stima SIC (busta del 27)", href: `/costi/fine-mese?mese=${x.mese}`, fatto: x.stimaSic },
      { id: "teams", titolo: "Manda il testo in Teams e scarica l'Excel", href: `/costi/fine-mese?mese=${x.mese}`, fatto: false, facoltativo: true },
    ]),
  };
}

/** Costi, consuntivo del mese M (ADIT di M e paga del 27 di M+1). */
export function percorsoConsuntivo(x: { mese: string; aditMese: boolean; payrollMeseSucc: boolean; ricStd: boolean; ricSic: boolean }): Percorso {
  return {
    id: "costi-consuntivo", titolo: `Consuntivo ${it(x.mese)}`,
    passi: stati([
      { id: "adit", titolo: `Carica l'ADIT ${it(x.mese)} (arriva ~5 settimane dopo)`, href: "/costi/consuntivo", fatto: x.aditMese },
      { id: "ric-std", titolo: "Leggi e salva la riconciliazione STD", href: `/costi/consuntivo?mese=${x.mese}`, fatto: x.ricStd },
      { id: "payroll", titolo: "Carica i Costi del personale del mese dopo (dopo il 27)", href: "/costi/consuntivo", fatto: x.payrollMeseSucc },
      { id: "ric-sic", titolo: "Leggi e salva la riconciliazione SIC", href: `/costi/consuntivo?mese=${x.mese}`, fatto: x.ricSic },
      { id: "parametri", titolo: "Aggiorna i parametri (solo con l'ok di Alessandro)", href: `/costi/consuntivo?mese=${x.mese}`, fatto: false, facoltativo: true },
    ]),
  };
}

/** Fatture Amazon, il giro del lunedì. Le righe restano sul sito: non c'è più da ricaricare il proprio file. */
export function percorsoFatture(x: { importateSettimana: number }): Percorso {
  return {
    id: "fatture-lunedi", titolo: "Fatture della settimana",
    passi: stati([
      { id: "importa", titolo: "Scarica i PDF dal prossimo numero e importali", href: "/fatture-amazon/importa", fatto: x.importateSettimana > 0, nota: x.importateSettimana ? `${x.importateSettimana} importate questa settimana` : undefined },
      { id: "file", titolo: "Se ti serve il tuo file aggiornato: scarica le righe nuove o il file completo", href: "/fatture-amazon", fatto: x.importateSettimana > 0 },
    ]),
  };
}

/** Presenze: controllo settimanale (settimana scorsa) e chiusura del mese. */
export function percorsoPresenze(x: { settimana: string; runSettimana: boolean; esitiAperti: number; mese: string; runFineMese: boolean }): Percorso {
  return {
    id: "presenze", titolo: "Controlli presenze",
    passi: stati([
      { id: "archivio", titolo: "Carica CSV Amazon e tracking nell'archivio", href: "/presenze/archivio", fatto: x.runSettimana, nota: "questo passo risulta fatto quando salvi il controllo" },
      { id: "settimanale", titolo: `Esegui e salva il controllo della settimana del ${it(x.settimana)}`, href: "/presenze/settimanale", fatto: x.runSettimana },
      { id: "esiti", titolo: "Manda i messaggi agli Ops e segna gli esiti", href: "/presenze", fatto: x.runSettimana && x.esitiAperti === 0, nota: x.esitiAperti ? `${x.esitiAperti} anomalie ancora aperte` : undefined },
      { id: "fine-mese", ...PASSO.fineMese(x.mese), fatto: x.runFineMese },
    ]),
  };
}

/** Telepass e carburante del mese M. */
export function percorsoTelepass(x: { mese: string; anagraficheAggiornate: boolean; telepass: boolean; q8: boolean }): Percorso {
  return {
    id: "telepass", titolo: `Telepass e carburante ${it(x.mese)}`,
    passi: stati([
      { id: "anagrafiche", titolo: "Anagrafiche Telepass e fuel card aggiornate", href: "/carburante-telepass/anagrafiche", fatto: x.anagraficheAggiornate, nota: x.anagraficheAggiornate ? undefined : "nessun aggiornamento negli ultimi 35 giorni: caricale se sono arrivate mail di cambi" },
      { id: "telepass", titolo: "Elabora il CSV Telepass e scarica l'Excel", href: "/carburante-telepass/telepass", fatto: x.telepass },
      { id: "q8", titolo: "Elabora l'export Q8 e scarica l'Excel", href: "/carburante-telepass/q8", fatto: x.q8 },
    ]),
  };
}

export type DaFare = { id: string; titolo: string; completo: boolean; fatti: number; obbligatori: number; prossimo: Passo | null };

/** Riepilogo per la Home: per ogni percorso quanti passi obbligatori sono fatti e il prossimo; prima quelli da fare. */
export function daFare(percorsi: Percorso[]): DaFare[] {
  return percorsi
    .map((p) => {
      const obb = p.passi.filter((x) => x.stato !== "facoltativo");
      return { id: p.id, titolo: p.titolo, completo: completato(p), fatti: obb.filter((x) => x.stato === "fatto").length, obbligatori: obb.length, prossimo: prossimo(p) };
    })
    .sort((a, b) => Number(a.completo) - Number(b.completo));
}

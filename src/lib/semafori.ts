import "server-only";
import { tieniSeCompleto } from "@/lib/tieniSeCompleto";
import { versioneDati } from "@/lib/versioneDati";
import { meseScritto, meseSpostato } from "@/lib/mesi";
import { STATION_ORDINE } from "@/lib/costi/stimaPersonale";
import { registroCompletezza } from "@/lib/completezza";
import { DOMINIO, nonLettiInParole, puntiCiechi, quantiCiechi } from "@/domain/completezza";
import { totaliAConfronto } from "@/lib/riconciliazione";
import { confrontiMancanti, eccezioni } from "@/domain/raccordo";
import { doppioni } from "@/lib/doppioni";
import { db } from "@/lib/db";
import { livello, ordinaSemafori, type Semaforo } from "@/domain/semafori";
import { inValidazioneOltre, scaduta } from "@/domain/compliance/stato";
import { controllaAreaC } from "@/domain/telepass/areaC";
import { datiAnomalie, datiAssenze, datiCarenza, datiForfait } from "@/lib/personale/controlliBuste";
import { datiMalattiaPagata } from "@/lib/personale/malattiaPagata";
import { trackingSenzaCertificato } from "@/lib/personale/certificati";
import { datiConfronto } from "@/lib/personale/confronto";
import { datiOreAdecco } from "@/lib/personale/oreAdecco";
import { scadenzeMezzi } from "@/lib/flotta/scadenze";
import { giorniA, NOME_SCADENZA } from "@/domain/flotta/scadenze";
import { rolExfInScadenza } from "@/lib/personale/rolExf";
import { finestraRolExf } from "@/domain/personale/buste";
import { righe as righeCompliance, oggiRoma } from "@/lib/compliance/dati";
import { chiaveCaso, statoPerChiave, type ControlloCaso } from "@/domain/casi";
import { statiCasi } from "@/lib/casi";
import { incrociOrganico } from "@/lib/personale/organico";
import { ultimaQueryStd } from "@/lib/personale/std";
import { inScadenzaNelMese } from "@/domain/personale/std";
import { copertura, driverDnrInSalita, ultimoImport } from "@/lib/costoPacco/dati";
import { giorniDalGiro, giroFermo, GIORNI_GIRO_FERMO, quantoFa } from "@/domain/costoPacco/giroFermo";
import { aumentoCaricato } from "@/lib/fatture/aumento";
import { casiAumento, fraseAumento } from "@/domain/fatture/aumento";
import { rottePagateMenoCaricate } from "@/lib/fatture/tariffeSotto";
import { contestazioniPerSemaforo } from "@/lib/fatture/contestazioni";
import { datiContestazioni } from "@/lib/gls/contestaPenali";
import { inTempo } from "@/domain/gls/contestaPenali";
import { chiaveTariffa } from "@/domain/fatture/tariffeSotto";
import { daAvviso, eForte, panInParole } from "@/domain/carburante/tessere";
import { datiTessere } from "@/lib/carburante/tessere";
import { nomeVoce, percorsoMenu } from "@/components/navModel";

const ARCHIVIO = `${percorsoMenu("/personale-buste/archivio")}: i cedolini letti dai PDF dei LUL`;
const FINE_MESE = percorsoMenu("/presenze/fine-mese", "Fine mese");
const prova = async <T,>(f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch { return null; } };

/**
 * Tutti i controlli del sito in una riga ciascuno: quanti casi aperti e dove guardarli.
 * Ogni numero viene dalla sezione che fa già quel controllo (regola "il sito è collegato"): qui non si rifà nessun conto.
 */
export async function semafori(anno = Number(oggiRoma().slice(0, 4)), { soloAnno = false } = {}): Promise<Semaforo[]> {
  const oggi = oggiRoma();
  // soloAnno: per l'anno prima servono solo i controlli che dipendono dall'anno (PER_ANNO); tracking, notti, Area C e ROL
  // non cambiano con l'anno e li fa già il giro dell'anno in corso. Saltati qui restano "senza dato" e vengono scartati.
  const nonAnno = <T,>(f: () => Promise<T>): Promise<T | null> => (soloAnno ? Promise.resolve(null) : prova(f));
  const [salvati, forfait, assenze, anomalie, carenza, confronto, notti, compliance, areaC, rolExf, incroci, queryStd, oreAdecco, scadMezzi, portale, dnr, tariffe, registro, totali, dop, archivio, daControllare, peak, segnate, penGls, aumento, tessere, malPagata] = await Promise.all([
    statiCasi(),
    prova(() => datiForfait(anno)), prova(() => datiAssenze(anno)), prova(() => datiAnomalie(anno)), prova(() => datiCarenza(anno)), nonAnno(() => datiConfronto()),
    nonAnno(() => db.notteFuoriBase.groupBy({ by: ["stato"], _count: { _all: true } })),
    prova(() => righeCompliance({ anno })),
    nonAnno(async () => {
      const [r, mezzi, disp] = await Promise.all([db.telepassAreaC.findMany(), db.vehicle.findMany({ select: { targa: true, stato: true, leasingCompany: true, contrattoDataFine: true, station: { select: { code: true } } } }), db.telepassDispositivo.findMany({ select: { codice: true, station: true } })]);
      return r.length ? controllaAreaC(r, mezzi.map((m) => ({ targa: m.targa, stato: m.stato, station: m.station.code, noleggiatore: m.leasingCompany, fineContratto: m.contrattoDataFine ? m.contrattoDataFine.toISOString().slice(0, 10) : null })), Object.fromEntries(disp.map((d) => [d.codice, d.station ?? ""]))) : null;
    }),
    nonAnno(() => rolExfInScadenza()),
    // gli stessi incroci dell'organico e lo stesso file STD degli avvisi di Da fare (home): una funzione sola per i due posti
    nonAnno(() => incrociOrganico()), nonAnno(() => ultimaQueryStd()), nonAnno(() => datiOreAdecco()), nonAnno(() => scadenzeMezzi()),
    nonAnno(async () => ({ cop: await copertura(), ultimo: await ultimoImport() })), nonAnno(() => driverDnrInSalita()), nonAnno(() => rottePagateMenoCaricate()),
    nonAnno(() => registroCompletezza(oggi)), nonAnno(() => totaliAConfronto()), nonAnno(() => doppioni()),
    // copertura dei controlli sulle buste: quanti cedolini dell'anno in archivio, fino a che mese, quanti «da controllare»
    prova(() => db.bustaCedolino.groupBy({ by: ["gruppo"], where: { meseBusta: { gte: `${anno}-01`, lte: `${anno}-12` } }, _count: { _all: true }, _max: { meseBusta: true } })),
    prova(() => db.bustaCedolino.count({ where: { meseBusta: { gte: `${anno}-01`, lte: `${anno}-12` }, daControllare: true } })),
    // incentivi Peak: stessa verifica della pagina (src/lib/incentivi/peak.ts, in cache con versioneDati)
    nonAnno(async () => (await import("@/lib/incentivi/peak")).incentiviPeak(oggi)),
    // contestazioni segnate a mano (un blocco più corto di quello fatto: il controllo delle tariffe non lo vede dal prezzo)
    nonAnno(() => contestazioniPerSemaforo()),
    nonAnno(() => datiContestazioni()),
    // l'aumento annunciato da Amazon dal 1° gennaio 2027: pagato davvero, arretrato compreso?
    nonAnno(() => aumentoCaricato()),
    nonAnno(() => datiTessere()),
    prova(() => datiMalattiaPagata(anno)),
  ]);
  // presenze del mese scorso salvate con Presenze Amazon → Fine mese, per station e popolazione (review 15/12/2026: un dato che
  // manca deve comparire nei Controlli, non restare invisibile dietro un confronto fatto su un mese più vecchio)
  const meseScorso = meseSpostato(oggi.slice(0, 7), -1);
  const presenze = soloAnno ? null : await prova(() => db.trackingPersonaMese.groupBy({ by: ["station", "gruppo"], where: { mese: meseScorso } }));
  // i casi che il titolare ha segnato come gestiti non contano tra gli aperti
  const aperto = (c: ControlloCaso) => { const m = statoPerChiave(salvati, c); return (k: string) => m[k]?.stato !== "GESTITO"; };
  const gestiti = (tutti: number, aperti: number) => (tutti > aperti ? ` · ${tutti - aperti} già gestiti` : "");
  const euro = (x: number) => `${Math.round(x).toLocaleString("it-IT", { useGrouping: "always" })} €`;
  const s: Semaforo[] = [];
  const metti = (x: Omit<Semaforo, "livello"> & { grave?: boolean }) => { const { grave, ...r } = x; s.push({ ...r, livello: livello(x.casi, grave) }); };
  const mm = (m: string | null | undefined) => (m ? meseScritto(m) : "—");
  const copBuste = archivio ? `${archivio.reduce((t, g) => t + g._count._all, 0).toLocaleString("it-IT", { useGrouping: "always" })} cedolini del ${anno} in archivio (${archivio.map((g) => `${g.gruppo} fino a ${mm(g._max.meseBusta)}`).join(", ")})${daControllare ? `; ${daControllare} da guardare: le voci non tornano con i totali` : ""}` : undefined;

  const errT = forfait?.conErrore ?? null, err = errT?.filter((x) => aperto("FORFAIT")(chiaveCaso.forfait(x))) ?? null;
  metti({ id: "forfait", gruppo: "Buste paga", titolo: "Straordinari pagati a chi ha il forfait", casi: err ? err.length : null, grave: true,
    dettaglio: err?.length ? `${euro(err.reduce((a, x) => a + x.straordinari + x.supplementari, 0))} pagati in più nel ${anno}${gestiti(errT!.length, err.length)}` : `nessun caso aperto${gestiti(errT?.length ?? 0, 0)}`, href: `/personale-buste/controlli?vista=forfait&station=tutte&anno=${anno}`,
    copertura: copBuste,
    impattoEuro: err ? err.reduce((a, x) => a + x.straordinari + x.supplementari, 0) : undefined,
    guida: { cosa: "Buste dell'anno in cui c'è il forfait e, insieme, straordinari o supplementari pagati.", da: ARCHIVIO, come: "Chi ha la voce \"Straordinario a forfait\" e nello stesso mese voci di straordinario o supplementare con un importo.", perche: "Il forfait copre già gli straordinari: pagarli anche a ore è pagare due volte." } });
  const segT = assenze?.filter((x) => x.segnale) ?? null, seg = segT?.filter((x) => aperto("ASSENZE")(chiaveCaso.assenza(x, anno))) ?? null;
  metti({ id: "assenze", gruppo: "Buste paga", titolo: "Sospensioni e permessi non retribuiti pagati lo stesso", casi: seg ? seg.length : null, grave: true,
    dettaglio: seg?.length ? `da recuperare, a stima, ${euro(seg.reduce((a, x) => a + x.mancante, 0))}${gestiti(segT!.length, seg.length)}` : `nessun caso aperto${gestiti(segT?.length ?? 0, 0)}`, href: `/personale-buste/controlli?vista=assenze&station=tutte&anno=${anno}`,
    copertura: copBuste,
    impattoEuro: seg ? seg.reduce((a, x) => a + x.mancante, 0) : undefined,
    guida: { cosa: "Persone con sospensioni, permessi non retribuiti, assenze ingiustificate, aspettativa o sciopero in calendario e trattenuta mancante o troppo bassa in busta.", da: ARCHIVIO, come: "Ore in calendario contro euro trattenuti, sull'anno per persona. La sospensione cautelare non è contata.", perche: "Sono giorni senza diritto alla paga che risultano pagati." } });
  const anT = anomalie ? anomalie.netto.length + anomalie.cessati.length + anomalie.trasferte.length : 0;
  const ap = anomalie ? { netto: anomalie.netto.filter((x) => aperto("NETTO")(chiaveCaso.busta(x))).length, cessati: anomalie.cessati.filter((x) => aperto("CESSATI")(chiaveCaso.busta(x))).length, trasferte: anomalie.trasferte.filter((x) => aperto("TRASFERTE")(chiaveCaso.busta(x))).length } : null;
  const an = ap ? ap.netto + ap.cessati + ap.trasferte : null;
  metti({ id: "anomalie", gruppo: "Buste paga", titolo: "Buste da guardare", casi: an,
    dettaglio: ap ? `${ap.netto} con netto a zero, ${ap.cessati} dopo la cessazione, ${ap.trasferte} con trasferte oltre i giorni lavorati${gestiti(anT, an ?? 0)}` : "", href: `/personale-buste/controlli?vista=anomalie&station=tutte&anno=${anno}`,
    copertura: copBuste,
    guida: { cosa: "Buste con netto zero o negativo, emesse oltre un mese dopo la cessazione, o con più trasferte dei giorni lavorati.", da: ARCHIVIO, come: "Tre ricerche sui cedolini dell'anno.", perche: "Sono segnali da guardare caso per caso, non errori certi." } });
  const carT = carenza?.filter((x) => x.segnale) ?? null, car = carT?.filter((x) => aperto("CARENZA")(chiaveCaso.carenza(x, anno))) ?? null;
  const varrebbe = carenza ? carenza.reduce((a, x) => a + x.potenziale, 0) : 0;
  metti({ id: "carenza", gruppo: "Buste paga", titolo: "Carenza di malattia: riduzioni da verificare dove sono applicate", casi: car ? car.length : null,
    dettaglio: (car?.length ? `oltre la regola, a stima, ${euro(car.reduce((a, x) => a + x.inPiu, 0))}${gestiti(carT!.length, car.length)}` : `nessun caso aperto${gestiti(carT?.length ?? 0, 0)}`) + (varrebbe > 0.5 ? `; nelle station dove la riduzione non è applicata varrebbe ${euro(varrebbe)} (non è un errore)` : ""), href: `/personale-buste/controlli?vista=carenza&station=tutte&anno=${anno}`,
    copertura: copBuste && `solo SIC; ${copBuste}`,
    impattoEuro: car ? car.reduce((a, x) => a + x.inPiu, 0) : undefined,
    guida: { cosa: "Persone delle station dove la riduzione della carenza è applicata (Configurazione: carenza.sedi.attive) con un evento dal quarto in poi pagato più della regola.", da: "i cedolini in archivio (voci di carenza con le date del certificato, calendari dei LUL) e il registro dei certificati di malattia", come: "CCNL Logistica, art. 54 bis: per le malattie brevi che iniziano a ridosso di un giorno non lavorativo, dal quarto evento dell'anno i primi tre giorni si pagano al 75%, poi 50%, 25%, niente. La riduzione non scatta da sola: serve la verifica in azienda con i sindacati del territorio.", perche: "Sono domande per l'ufficio paghe, non errori certi: di solito è un evento che loro non contano. Nelle altre station pagare al 100% è corretto, e i soldi trattenuti andrebbero comunque redistribuiti (art. 38)." } });
  const mpT = malPagata?.casi ?? null, mp = mpT?.filter((x) => aperto("MALATTIA_LAVORATA")(chiaveCaso.busta({ ...x, gruppo: "SIC" }))) ?? null;
  const mpGiorni = mp?.reduce((a, x) => a + x.giorni.length, 0) ?? 0, mpEuro = mp?.reduce((a, x) => a + (x.euro ?? 0), 0) ?? 0;
  metti({ id: "malattia-lavorata", gruppo: "Buste paga", titolo: "Malattia pagata come lavoro", casi: mp ? mp.length : null, grave: true,
    dettaglio: !mp ? "manca un mese con i giorni del tracking e la busta" : mp.length ? `${mpGiorni === 1 ? "1 giorno" : `${mpGiorni} giorni`}, circa ${euro(mpEuro)} di paga${gestiti(mpT!.length, mp.length)}` : `nessun caso aperto${gestiti(mpT?.length ?? 0, 0)}`, href: `/personale-buste/controlli?vista=malattia&station=tutte&anno=${anno}`,
    copertura: malPagata ? `${malPagata.confrontate} buste dei dipendenti Amazon, lavoro di ${malPagata.mesi.map(mm).join(", ")}` : undefined,
    impattoEuro: mp ? mpEuro : undefined,
    guida: { cosa: "Dipendenti che un giorno sono in malattia nel tracking, ma in busta quel giorno risultano al lavoro.", da: "i giorni del tracking salvati dai controlli delle presenze e il calendario dei cedolini in archivio", come: "Si confrontano giorno per giorno, per codice fiscale. Una malattia pagata come ferie o permesso qui non c'è: quel giorno non risulta lavorato.", perche: "Un giorno di malattia non è un giorno di lavoro: la paga è diversa, la trasferta non spetta e la busta segna una presenza che non c'è stata." } });
  // tracking contro certificati di malattia: solo se il registro copre tutto il mese, altrimenti il dato manca
  const malTrack = soloAnno ? null : await prova(() => trackingSenzaCertificato());
  const mg = malTrack?.giorni ?? null;
  if (!soloAnno) metti({ id: "malattia-certificati", gruppo: "Buste paga", titolo: "Malattia: tracking e certificati non tornano",
    casi: mg ? mg.senzaCertificato + mg.lavoro + mg.altra : malTrack?.coperto ? malTrack.senzaCertificato : null,
    dettaglio: !malTrack ? "mancano i certificati o il tracking"
      : mg ? `${mm(mg.mese)}, giorno per giorno: ${mg.senzaCertificato} ${mg.senzaCertificato === 1 ? "persona" : "persone"} con malattia senza certificato (${mg.giorniSenza} giorni), ${mg.lavoro} con giorni lavorati durante un certificato (${mg.giorniLavoro}), ${mg.altra} con ferie o permesso al posto della malattia (${mg.giorniAltra})${mg.stationSenzaTracking.length ? `; manca il tracking di ${mg.stationSenzaTracking.join(", ")}` : ""}`
      : malTrack.coperto ? `${mm(malTrack.mese)}: ${malTrack.senzaCertificato} persone con malattia nel tracking e nessun certificato; ${malTrack.senzaOre} con un certificato e zero ore di malattia` : `${mm(malTrack.mese)}: il registro dei certificati non copre tutto il mese`,
    href: malTrack ? `/personale-assenze/certificati?mese=${malTrack.mese}#tracking` : "/personale-assenze/certificati",
    copertura: mg ? `${mg.conMalattia} persone e ${mg.giorniMalattia} giorni di malattia nel tracking di ${mg.station} station su 7 (SIC)${mg.giudicatoFinoAl ? `; «senza certificato» giudicato fino al ${mg.giudicatoFinoAl.slice(8)}/${mg.giudicatoFinoAl.slice(5, 7)}` : ""}${mg.nonGiudicabili ? `; ${mg.nonGiudicabili} giorni non giudicabili` : ""}${mg.senzaCf ? `; ${mg.senzaCf} persone senza codice fiscale nel tracking` : ""}`
      : malTrack ? `${malTrack.conMalattia} persone con ore di malattia nel tracking del mese (7 station Amazon, SIC)` : undefined,
    guida: { cosa: "Persone per cui il tracking e i certificati di malattia dicono cose diverse: malattia senza certificato, giorni lavorati con un certificato in corso, ferie o permessi in giorni coperti da un certificato.", da: "i giorni del tracking letti dai file delle presenze (li manda il browser quando si fa un controllo) e il registro dei certificati di malattia", come: "Si abbinano per codice fiscale e si confrontano giorno per giorno; il giorno in cui una malattia comincia non conta come lavorato. Se il sito non ha ancora i giorni del tracking, si confrontano le ore di malattia del mese salvato con Fine mese.", perche: "Sono cose da chiarire prima che il mese vada in busta: una malattia senza certificato non si paga come malattia, e chi lavora con un certificato in corso è un rischio per l'azienda." } });
  const diff = confronto?.mese ? confronto.righe.filter((r) => "esito" in r && r.esito !== "UGUALE").length : null;
  metti({ id: "tracking", gruppo: "Buste paga", titolo: "Ore del tracking diverse dalla busta", casi: diff,
    dettaglio: confronto?.mese ? `lavoro di ${mm(confronto.mese)}` : "manca un mese con tracking e busta insieme", href: "/personale-buste?scheda=tracking",
    copertura: confronto?.mese ? `${confronto.righe.filter((r) => "esito" in r).length} persone confrontate; ${confronto.soloTracking.length} solo nel tracking (senza ore in busta)` : undefined,
    guida: { cosa: "Persone per cui le ore scritte dalla station nel tracking non tornano con quelle pagate in busta.", da: `il tracking salvato in ${FINE_MESE} e le buste`, come: "Confronto per persona, voce per voce; differenze sotto un quarto d'ora non contano.", perche: "Ore diverse vogliono dire paga sbagliata o saldo di ferie e permessi che scende dalla parte sbagliata." } });
  // integrazioni MOG (titolare 20/12/2026: «anche lì va messo un controllo automatico»): il conto del sito contro la fattura
  // di Adecco sull'ultimo mese chiuso, e chi è a rischio nel mese in corso
  const mogA = soloAnno ? null : await prova(async () => (await import("@/lib/costi/mogControllo")).controlloMogAutomatico(oggi));
  if (!soloAnno) {
    const c = mogA?.chiuso ?? null, r = mogA?.rischio ?? null;
    // la Verifica tracking salva solo le station contate per intero: finché ne manca una il numero può essere «N», mai «nessuno»
    const { buchiMog, casiMog } = await import("@/domain/mog/coperturaConto");
    const buchiC = c ? buchiMog(c.copertura) : "", buchiR = r ? buchiMog(r.copertura) : "";
    const gm = (d: string | null) => (d ? `${d.slice(8)}/${d.slice(5, 7)}` : "—"), dopo = (x: string) => (x ? `; ${x}` : "");
    metti({ id: "mog-fatturato", gruppo: "Buste paga", titolo: "Integrazioni MOG fatturate da Adecco oltre il conto del sito", casi: c ? casiMog(c.daGuardare.length, !buchiC) : null,
      dettaglio: !mogA ? "non sono riuscito a leggere i dati del MOG" : c ? `${mm(c.mese)}: il sito calcola ${euro(c.calcolato)} per ${c.personeCalcolate} ${c.personeCalcolate === 1 ? "persona" : "persone"}, Adecco ne fattura ${euro(c.fatturato)} per ${c.personeFatturate}${c.daGuardare.length ? `; ${euro(c.inPiu)} chiesti oltre il conto` : ""}${(() => { const n = c.righe.filter((x) => x.esito === "NON_FATTURATA").length; return n ? `; ${n} ${n === 1 ? "calcolata e non fatturata" : "calcolate e non fatturate"}` : ""; })()}${dopo(buchiC)}`
        : "nessun mese con il conto del sito e la fattura di Adecco insieme",
      href: c ? `/costi/consuntivo?mese=${c.mese}#mog` : "/costi/consuntivo#mog", impattoEuro: c?.daGuardare.length ? c.inPiu : undefined,
      copertura: c ? `${c.righe.length} persone con un'integrazione calcolata o fatturata` : undefined,
      guida: { cosa: "Somministrati per cui Adecco ha fatturato un'integrazione MOG più alta di quella che il sito calcola, o che per il sito non era dovuta.", da: "il conto del MOG che il sito salva da solo a ogni controllo delle presenze dell'ufficio (Verifica tracking, settimanale, fine mese) e le righe «INTEGRAZIONE MOG» dell'ADIT, per mese di competenza", come: "Per persona (codice fiscale): integrazione fatturata meno integrazione calcolata (ore mancanti al monte ore × tariffa Standard); conta se la differenza supera 5 €. Si guarda l'ultimo mese chiuso che ha tutti e due i dati.", perche: "L'integrazione sono ore pagate senza essere lavorate: se Adecco ne chiede più del dovuto va contestata con il conto in mano." } });
    const pr = mogA?.prima ?? null;
    const buchiP = [pr ? buchiMog(pr.copertura) : "", mogA?.scoperto ? `per ${mm(mogA.scoperto)} il conto fino a fine mese non c'è ancora` : ""].filter(Boolean).join("; ");
    metti({ id: "mog-prima", gruppo: "Buste paga", titolo: "MOG da chiudere prima di mandare i tracking", casi: mogA ? casiMog(pr?.persone ?? 0, !buchiP) : null,
      dettaglio: pr ? (pr.persone ? `${mm(pr.mese)}: ${pr.persone} ${pr.persone === 1 ? "somministrato è" : "somministrati sono"} sotto il monte ore per ${Math.round(pr.ore).toLocaleString("it-IT", { useGrouping: "always" })} ore; se i tracking partono così Adecco addebita circa ${euro(pr.costo)}. Si chiude scrivendo ferie o assenze non giustificate nei giorni vuoti${dopo(buchiP)}` : buchiP ? `${mm(pr.mese)}, non posso ancora dirlo: ${buchiP}` : `${mm(pr.mese)}: nessuno sotto il monte ore, per il MOG i tracking possono partire`)
        : !mogA ? "non sono riuscito a leggere i dati del MOG" : buchiP ? `non posso ancora dirlo: ${buchiP}. Si aggiorna alla prossima Verifica tracking dell'ufficio, o al controllo di fine mese, con i tracking dei somministrati compilati fino in fondo` : "nessun mese chiuso in attesa di fattura: si aggiorna alla prossima Verifica tracking dell'ufficio, o al controllo di fine mese, con i tracking dei somministrati compilati fino in fondo",
      href: "/costi/consuntivo#mog-prima", impattoEuro: pr?.persone ? pr.costo : undefined,
      copertura: pr ? `${pr.copertura.chiuse.length} station con il conto di tutto il mese; conto dell'ultima Verifica tracking dell'ufficio o dell'ultimo controllo di fine mese; il mese resta qui finché non arriva l'ADIT di Adecco` : undefined,
      guida: { cosa: "Somministrati che chiudono il mese sotto il loro monte ore garantito, nel mese di cui Adecco non ha ancora mandato la fattura.", da: "il conto del MOG che il sito salva da solo quando l'ufficio fa la Verifica tracking o il controllo di fine mese", come: `Ore mancanti al monte ore × tariffa Standard. Il mese si guarda finché non arriva il suo ADIT. In ${FINE_MESE} ci sono, persona per persona, i giorni vuoti del tracking dove scrivere le ore e il messaggio da mandare alla station.`, perche: "Prima dell'invio si sistema in pochi minuti scrivendo ferie o assenze non giustificate; dopo, Adecco scrive che addebita l'integrazione e il tracking va rifatto." } });
    metti({ id: "mog-rischio", gruppo: "Buste paga", titolo: "Somministrati a rischio di integrazione MOG questo mese", casi: r ? casiMog(r.persone, !r.copertura.mancano.length) : null,
      dettaglio: r ? (r.persone ? `${mm(r.mese)}, conto al ${gm(r.finoA)}: mancano ${Math.round(r.ore).toLocaleString("it-IT", { useGrouping: "always" })} ore al monte ore, circa ${euro(r.stima)} di integrazione se non si danno rotte${dopo(buchiR)}` : r.copertura.mancano.length ? `${mm(r.mese)}, non posso ancora dirlo: ${buchiR}` : `${mm(r.mese)}, conto al ${gm(r.finoA)}: nessuno sotto la proiezione${dopo(buchiR)}`) : "nessun conto del MOG per il mese in corso: si aggiorna alla prossima Verifica tracking dell'ufficio",
      href: "/costi/consuntivo#mog-rischio", impattoEuro: r?.persone ? r.stima : undefined,
      copertura: r ? `conto fatto dal tracking STD fino al ${gm(r.finoA)}${dopo(buchiR)}; tariffa ${r.tariffa.toLocaleString("it-IT", { useGrouping: "always" })} €/h` : undefined,
      guida: { cosa: "Somministrati che, andando avanti così, finiranno il mese sotto il loro monte ore garantito (o che hanno un contratto attivo e nessuna ora).", da: "il conto del MOG dell'ultima Verifica tracking dell'ufficio (o dell'ultimo controllo settimanale) del mese in corso", come: "Proiezione a fine mese delle ore fatte finora; «a rischio» se resta più di 4 ore sotto il monte ore. Stima = ore mancanti × tariffa Standard dell'ADIT.", perche: "Finché il mese è aperto si può rimediare dando rotte a queste persone: dopo, quelle ore si pagano lo stesso." } });
  }
  const adeccoDiv = oreAdecco ? oreAdecco.righe.filter((r) => r.esito !== "UGUALE").length : null;
  metti({ id: "ore-adecco", gruppo: "Buste paga", titolo: "Ore pagate da Adecco diverse dal tracking", casi: oreAdecco?.mese ? adeccoDiv : null,
    dettaglio: oreAdecco?.mese ? (() => { const piu = oreAdecco.righe.filter((r) => r.esito === "PAGA_DI_PIU" || r.esito === "SOLO_ADECCO"); const ore = Math.round(piu.reduce((t, r) => t + r.differenza, 0)); return `${mm(oreAdecco.mese)}: ${piu.length === 1 ? "una persona pagata" : `${piu.length} persone pagate`} più del tracking (${ore} ore)`; })() : "manca un mese con il Report ore di Adecco e il tracking insieme", href: "/personale-buste?scheda=tracking#adecco",
    copertura: oreAdecco?.mese ? `${oreAdecco.righe.length} persone; ${oreAdecco.righe.filter((r) => r.esito === "SOLO_ADECCO" || r.esito === "SOLO_TRACKING").length} solo da una parte (Adecco o tracking)` : undefined,
    guida: { cosa: "Somministrati per cui le ore pagate da Adecco nel mese non tornano con quelle del tracking.", da: `il Report ore lavorate di Adecco (${percorsoMenu("/costi/consuntivo", "Consuntivo")}) e il tracking salvato in ${FINE_MESE}`, come: `Per persona: ore lavorate + straordinario + supplementare pagati, contro le stesse ore del tracking salvato; differenze sotto un'ora non contano. Il dettaglio giorno per giorno è in ${FINE_MESE}.`, perche: "Ore pagate e non lavorate si contestano ad Adecco; ore lavorate e non pagate il lavoratore le reclamerà." } });
  // dati che mancano nel registro di completezza: «tutto a posto» solo se non ce ne sono (prompt «sito intelligente», fase 1)
  const ciechi = registro ? puntiCiechi(registro.righe) : null, nonLetti = registro && nonLettiInParole(registro.nonLetti);
  metti({ id: "punti-ciechi", gruppo: "Dati", titolo: "Dati che dovevano esserci e mancano", casi: registro ? quantiCiechi(registro) : null, ...(!soloAnno && (!registro || nonLetti) ? { aMeta: true as const } : {}),
    dettaglio: [ciechi?.length ? [...new Set(ciechi.map((x) => DOMINIO[x.dominio].nome))].slice(0, 4).join(" · ") : ciechi && !nonLetti ? "i dati che dovevano esserci ci sono" : "", nonLetti ? `adesso non riesco a leggere ${nonLetti}` : ""].filter(Boolean).join("; "), href: "/caricamenti?sezione=registro#punti-ciechi",
    copertura: registro ? `${registro.righe.length} righe del registro (dato × station), ${registro.mesi.length} mesi` : undefined,
    guida: { cosa: "Dati del sito che dovevano già esserci (scadenza passata) e non ci sono, contati per dato e station.", da: `«Cosa c'è e cosa manca» in ${percorsoMenu("/caricamenti")}`, come: "Righe del registro con almeno un mese oltre la scadenza: tracking entro il 5 del mese dopo, buste entro il 27, fatture entro 7 giorni, Q8 entro il 7 del mese dopo, ADIT entro 5 settimane, file di GLS entro 3 giorni lavorativi e le altre regole scritte nel registro.", perche: "Un dato che manca non vale zero: finché manca, i numeri che ne dipendono sono stime, e i controlli non possono dire che è tutto a posto." } });
  // totali tra le pagine che non tornano o tornano con eccezioni (prompt «sito intelligente», fase 2)
  const ecc = totali ? eccezioni(totali) : null;
  metti({ id: "totali", gruppo: "Dati", titolo: "Numeri diversi tra le pagine, da sistemare", casi: ecc ? ecc.reduce((a, e) => a + e.quanti, 0) : null,
    dettaglio: ecc?.length ? ecc.slice(0, 3).map((e) => `${e.quanti} ${e.testo}`).join(" · ") : ecc ? (confrontiMancanti(totali!) ? "nessun caso, ma a qualche totale manca un dato: non si sono confrontati tutti" : "tutti i totali tornano") : "", href: "/controlli/totali#eccezioni",
    copertura: totali ? `${totali.reduce((a, b) => a + b.voci.filter((v) => !v.riferimento && !v.aParte).length, 0)} totali di pagina confrontati` : undefined,
    guida: { cosa: "Persone e righe che fanno differire i totali tra le pagine senza una ragione buona: codice fiscale scritto diverso, busta senza scheda HR, persona in forza senza tracking o senza busta, cedolino senza codice fiscale.", da: `${percorsoMenu("/controlli/totali")} (organico HR, tracking, buste, file dell'agenzia, anagrafica dei mezzi)`, come: "Ogni totale di pagina = totale di riferimento ± pezzi con un nome; si contano le persone o righe dei pezzi senza una ragione buona, più le differenze che i pezzi non spiegano.", perche: "Un totale che non torna è un dato sbagliato da qualche parte: il sito dice dove e cosa fare, la correzione si fa sul file." } });
  const dopG = dop ? dop.filter((d) => d.stato === "guardare") : null;
  metti({ id: "doppioni", gruppo: "Dati", titolo: "Doppioni e righe che non si sommano ai totali per station", casi: dopG ? dopG.length : null,
    dettaglio: dopG?.length ? dopG.map((d) => `${d.quanti} ${d.titolo.toLowerCase()}`).join(" · ") : dop ? "niente da decidere" : "", href: "/controlli/totali#doppioni",
    copertura: dop ? `${dop.length} controlli: ${dop.filter((d) => d.stato === "gestito").length} gestiti dal sito, ${dop.filter((d) => d.stato === "ok").length} senza casi` : undefined,
    guida: { cosa: "Cose contate due volte (stessa persona con più cedolini nel mese) e righe che entrano in un totale ma in nessuna station (contabilità senza station, rifornimenti o dispositivi senza station, fornitori scritti in modi diversi).", da: "archivio buste, presenze, consuntivo contabile, fatture, Q8 e Telepass", come: "Conta i tipi di controllo con almeno un caso che chiede una decisione; quelli che il sito tratta già bene non contano.", perche: "Il sito propone una pulizia, non la fa da solo: decidi tu." } });
  const mancaPres = presenze ? STATION_ORDINE.flatMap((st) => (["SIC", "STD"] as const).filter((g) => !presenze.some((x) => x.station === st && x.gruppo === g)).map((g) => `${st} ${g}`)) : null;
  // nei primi 5 giorni del mese il mese scorso si sta ancora chiudendo: giallo; dopo, rosso
  metti({ id: "presenze-mese", gruppo: "Buste paga", titolo: "Presenze del mese scorso da salvare", casi: mancaPres ? mancaPres.length : null, grave: Number(oggi.slice(8)) > 5,
    dettaglio: mancaPres?.length ? `${mm(meseScorso)}: ${mancaPres.length === 1 ? "manca" : "mancano"} ${mancaPres.join(", ")}` : mancaPres ? `${mm(meseScorso)}: ci sono tutte, 7 station, dipendenti e somministrati` : "", href: "/presenze/fine-mese",
    copre: [{ dominio: "presenze-sic", mese: meseScorso }, { dominio: "presenze-std", mese: meseScorso }],
    copertura: presenze ? `${presenze.length} salvate su 14 (7 station, dipendenti e somministrati)` : undefined,
    guida: { cosa: "Se il tracking delle presenze del mese scorso è salvato per tutte le 7 station, dipendenti e somministrati.", da: `${FINE_MESE} (tabella del tracking per persona e mese)`, come: `Per ogni station, dipendenti e somministrati: ci sono righe di ${mm(meseScorso)}? Il mese in corso non si controlla: si chiude a fine mese.`, perche: "Senza il tracking del mese chiuso mancano i confronti con buste e Adecco, i saldi stimati di ferie e ROL e il costo per rotta." } });
  const daVer = notti ? notti.find((x) => x.stato === "DA_VERIFICARE")?._count._all ?? 0 : null;
  const vicine = scadMezzi ? scadMezzi.map((s) => ({ ...s, g: giorniA(oggi, s.scadenza) })).filter((s) => s.g <= 30).sort((a, b) => a.g - b.g) : null;
  metti({ id: "scadenze-mezzi", gruppo: "Mezzi", titolo: "Bollo, revisione e assicurazione in scadenza", casi: vicine ? vicine.length : null, grave: !!vicine?.some((s) => s.g < 0),
    dettaglio: vicine?.length ? vicine.slice(0, 3).map((s) => `${NOME_SCADENZA[s.tipo]} ${s.targa}: ${s.g < 0 ? "scaduta" : s.g === 0 ? "oggi" : s.g === 1 ? "domani" : `tra ${s.g} giorni`}`).join(" · ") : scadMezzi?.length ? "nessuna nei prossimi 30 giorni" : "nessuna scadenza inserita", href: vicine?.length === 1 ? `/vehicles/${vicine[0].vehicleId}` : "/vehicles#scadenze",
    copertura: scadMezzi ? `${new Set(scadMezzi.map((x) => x.vehicleId)).size} mezzi con almeno una data scritta (i mezzi di proprietà)` : undefined,
    guida: { cosa: "Mezzi con bollo, revisione o assicurazione che scadono entro 30 giorni o sono già scaduti.", da: "le date nella scheda dei mezzi (oggi i mezzi di proprietà)", come: "Giorni tra oggi e la scadenza. Gli avvisi arrivano 30, 14, 7 e 1 giorno prima e alla scadenza.", perche: "Un mezzo con il bollo, la revisione o l'assicurazione scaduti non può circolare." } });
  metti({ id: "notti", gruppo: "Mezzi", titolo: "Furgoni la notte a casa di un lavoratore", casi: daVer, grave: true,
    dettaglio: notti ? `${notti.reduce((a, x) => a + x._count._all, 0)} notti in tutto, ${daVer} ancora da giustificare o confermare` : "", href: "/telematica/furgoni-casa",
    guida: { cosa: "Sere in cui un furgone si è fermato all'indirizzo di casa di un lavoratore e nessuno le ha ancora guardate.", da: "la telematica dei furgoni e le case dei lavoratori (via e comune dalle buste)", come: "Ultimo arrivo della sera confrontato con le case; conta le notti nello stato \"da verificare\".", perche: "Il furgone a casa senza autorizzazione è un uso non consentito del mezzo." } });
  const ac = areaC ? areaC.voci.length : null;
  metti({ id: "areac", gruppo: "Mezzi", titolo: "Area C: targhe da sistemare", casi: ac,
    dettaglio: areaC ? `${areaC.nostre} targhe nostre nello scarico del portale` : "manca lo scarico del portale Telepass", href: "/carburante-telepass/area-c",
    guida: { cosa: "Targhe restituite con l'Area C ancora attiva e mezzi in flotta che entrano a Milano senza attivazione.", da: "lo scarico del portale Telepass e la flotta del sito", come: "Confronto targa per targa.", perche: "Un'Area C attiva su un mezzo restituito si paga; un mezzo senza attivazione prende la multa." } });
  const sca = compliance ? compliance.filter((r) => scaduta(r, r.workflow, oggi)).length : null;
  metti({ id: "compliance", gruppo: "Documenti", titolo: "Documenti da mandare già scaduti (Compliance Tool)", casi: sca, grave: true,
    dettaglio: compliance ? `${compliance.length} documenti nel registro del ${anno}${(() => { const v = compliance.filter((r) => inValidazioneOltre(r, r.workflow, oggi)).length; return v ? `; ${v} caricati e ancora in validazione oltre la scadenza (non contano: solo da aspettare)` : ""; })()}` : "", href: "/compliance",
    copertura: compliance ? `${compliance.length} documenti nel registro del ${anno}` : undefined,
    guida: { cosa: "Documenti da mandare ad Amazon oltre la scadenza del portale che mancano ancora.", da: percorsoMenu("/compliance"), come: "Scadenza del portale passata e documento non caricato o respinto. I caricati che aspettano la validazione di Amazon non contano: sono a parte nel dettaglio.", perche: "Amazon controlla il portale: un documento scaduto è una non conformità." } });
  metti({ id: "rolexf", gruppo: "Persone", titolo: "ROL ed ex festività da far godere", casi: rolExf ? rolExf.totali.persone : finestraRolExf(oggi) ? null : 0,
    dettaglio: rolExf ? `entro il ${rolExf.scadenza.split("-").reverse().join("/")}: valore ${euro(rolExf.totali.valore)}` : finestraRolExf(oggi) ? "non sono riuscito a leggere i saldi" : "fuori dal periodo dicembre–marzo: niente da fare ora", href: "/personale-buste?scheda=ferie",
    guida: { cosa: "Persone che hanno ancora ROL o ex festività dell'anno da godere entro il 31 marzo.", da: "i saldi in busta, aggiornati con il tracking", come: "Residuo dell'anno meno il goduto; il valore usa il costo orario della persona.", perche: "Quello che resta al 31 marzo va pagato in busta." } });
  const INCROCI = "l'organico HR (ultimo file) incrociato con telefoni, SIM e anagrafica dei costi";
  metti({ id: "ritiro", gruppo: "Persone", titolo: "Telefoni e SIM a nome di chi è uscito", casi: incroci ? incroci.daRitirare.length : null, grave: true,
    dettaglio: incroci ? `file HR di ${mm(incroci.versione)}` : "manca il file HR", href: "/personale-buste?scheda=organico#incroci",
    guida: { cosa: "Persone uscite nell'organico che hanno ancora un telefono o una SIM assegnati.", da: INCROCI, come: "Chi ha la data di cessazione passata e compare come assegnatario di un telefono o di una SIM non già sistemati a mano.", perche: "Telefoni e SIM vanno ritirati: si pagano e restano in mano a chi non lavora più qui." } });
  metti({ id: "termine", gruppo: "Persone", titolo: "Contratti a termine in scadenza entro 60 giorni", casi: incroci ? incroci.inScadenza.length : null,
    dettaglio: incroci?.inScadenza.length ? (() => { const g = incroci.inScadenza[0].giorni; return g < 0 ? `il primo è scaduto da ${-g} ${-g === 1 ? "giorno" : "giorni"}` : g === 0 ? "il primo scade oggi" : `il primo tra ${g} ${g === 1 ? "giorno" : "giorni"}`; })() : incroci ? "nessuno nei prossimi 60 giorni" : "manca il file HR", href: "/personale-buste?scheda=organico#incroci",
    guida: { cosa: "Dipendenti con un contratto a termine che finisce nei prossimi 60 giorni.", da: INCROCI, come: "Data di fine del contratto nell'organico tra oggi e 60 giorni.", perche: "Per decidere in tempo se prorogare o lasciar scadere." } });
  const cdl = incroci ? incroci.mancanoInCdl.length + incroci.cdlDaTogliere.length : null;
  metti({ id: "cdl-organico", gruppo: "Persone", titolo: "File dei costi (CDL) diverso dal file HR", casi: cdl,
    dettaglio: incroci ? `${incroci.mancanoInCdl.length} in forza senza costo, ${incroci.cdlDaTogliere.length} con costo ma non più in forza` : "manca il file HR", href: "/personale-buste?scheda=organico#incroci",
    guida: { cosa: "Persone in forza che non hanno un costo nell'anagrafica CDL, e persone con un costo che non sono più in forza.", da: INCROCI, come: "Confronto per codice fiscale tra l'organico e l'ultima anagrafica CDL.", perche: "La stima della busta dei dipendenti usa questo file: se non combacia il costo è sbagliato." } });
  const scadStdL = queryStd ? inScadenzaNelMese(queryStd.contratti, oggi) : null, scadStd = scadStdL ? scadStdL.length : null;
  const scadAmz = scadStdL ? scadStdL.filter((c) => c.cliente === "AMAZON").length : 0;
  metti({ id: "std-scadenza", gruppo: "Persone", titolo: "Contratti di somministrati che scadono questo mese (Amazon e GLS)", casi: scadStd,
    dettaglio: queryStd ? `${scadAmz} Amazon + ${(scadStd ?? 0) - scadAmz} GLS, compresi quelli già finiti dal 1° del mese · file dell'agenzia al ${queryStd.versione.split("-").reverse().join("/")}` : "manca il file \"Query STD-SL\"", href: "/personale-buste?scheda=organico#std",
    guida: { cosa: "Somministrati con la fine del contratto in questo mese e senza motivo di cessazione.", da: "l'ultimo file \"Query STD-SL\" dell'agenzia", come: "Data di fine reale nel mese di oggi e nessun motivo di cessazione.", perche: "Da prorogare o lasciar scadere, prima che finiscano." } });
  // portale Amazon (Costo per pacco): dati vecchi e DNR in salita
  const giorniPortale = giorniDalGiro(portale?.ultimo?.creatoIl, oggi);
  metti({ id: "portale-amazon", gruppo: "Amazon", titolo: "Giro del portale Amazon da rifare", casi: portale ? (giroFermo(giorniPortale) ? 1 : 0) : null,
    dettaglio: portale?.cop ? `${giorniPortale === null ? "nessun giro fatto" : `ultimo giro ${quantoFa(giorniPortale)}`}, pacchi fino al ${portale.cop.a.split("-").reverse().join("/")}` : "nessun dato del portale: fai il giro", href: "/portale-amazon#giro",
    guida: { cosa: `Se l'ultimo giro del portale Amazon (pacchi, DNR, rotte) è di ${GIORNI_GIRO_FERMO} giorni fa o più.`, da: `il giro del portale Amazon (${percorsoMenu("/portale-amazon")})`, come: "Giorni di calendario dall'ultimo giro (o caricamento). È la stessa scadenza del Registro di completezza.", perche: "Il portale tiene le rotte solo 92 giorni e i DNR si assestano in due settimane: il giro va fatto ogni giorno." } });
  const dnrT = dnr?.driver ?? null, dnrA = dnrT?.filter((d) => aperto("DNR")(chiaveCaso.dnr(d, dnr!.fine))) ?? null;
  metti({ id: "dnr", gruppo: "Amazon", titolo: "Autisti con più pacchi non ricevuti (DNR)", casi: dnrA ? dnrA.length : null,
    dettaglio: dnrA?.length ? dnrA.slice(0, 3).map((d) => `${d.nome} (${d.stazione}) ${d.perMilleRecente.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })} ‰`).join(" · ") + gestiti(dnrT!.length, dnrA.length) : `nessun autista${gestiti(dnrT?.length ?? 0, 0)}`, href: "/costo-pacco/driver#non-ricevuti",
    guida: { cosa: "Autisti con i pacchi «consegnati ma non ricevuti» in aumento.", da: "il portale Amazon, pacchi per autista e giorno", come: "Ultime 4 settimane assestate: almeno 3 DNR e 500 consegnati, DNR ogni mille almeno doppio della media della station e più alto delle 8 settimane prima.", perche: "I DNR costano e possono nascondere consegne fatte male: meglio parlarne subito con l'autista." } });
  const tarT = tariffe?.filter((x) => x.daRecuperare > 0) ?? null, tarA = tarT?.filter((x) => aperto("TARIFFE")(chiaveTariffa(x))) ?? null;
  metti({ id: "tariffe", gruppo: "Amazon", titolo: "Rotte pagate meno della tariffa", casi: tarA ? tarA.length : null, grave: true,
    dettaglio: tarA?.length ? `${euro(tarA.reduce((a, x) => a + x.daRecuperare, 0))} da contestare · ` + tarA.slice(0, 2).map((x) => `${x.ds} ${x.numero}`).join(" · ") + gestiti(tarT!.length, tarA.length) : `nessuna${gestiti(tarT?.length ?? 0, 0)}`, href: "/fatture-amazon/contestare",
    impattoEuro: tarA ? tarA.reduce((a, x) => a + x.daRecuperare, 0) : undefined,
    guida: { cosa: "Righe delle fatture Amazon in cui una rotta è pagata meno di quanto la stessa rotta è pagata alle altre station negli stessi giorni.", da: "le fatture Amazon caricate (Importa PDF e storico)", come: "Prezzo della riga = imponibile ÷ rotte; prezzo giusto = il prezzo più pagato per la stessa voce nelle altre station lo stesso giorno (se sono meno di due, entro 3, 15 o 45 giorni). Da contestare se è più basso di oltre l'1%. Le correzioni già arrivate («Modifiche») si tolgono.", perche: "È un errore di Amazon che costa soldi: va contestato con il numero della fattura, i giorni e la differenza." } });
  const aumT = aumento ? casiAumento(aumento) : null, aumA = aumT?.filter((x) => aperto("AUMENTO")(x.chiave)) ?? null, aumEuro = aumA?.reduce((a, x) => a + x.euro, 0) ?? 0;
  metti({ id: "aumento-amazon", gruppo: "Amazon", titolo: "Aumento di Amazon da gennaio 2027: pagato meno del promesso", casi: aumA ? aumA.length : null, grave: true,
    dettaglio: aumA?.length ? `${euro(aumEuro)} da chiedere · ${aumA.slice(0, 3).map((x) => `${x.ds}: ${x.cosa}`).join(" · ")}${gestiti(aumT!.length, aumA.length)}` : `${aumento ? fraseAumento(aumento) : "le fatture non si leggono"}${gestiti(aumT?.length ?? 0, 0)}`,
    href: "/fatture-amazon/tariffe#aumento", impattoEuro: aumEuro || undefined,
    guida: { cosa: "Se dal 1° gennaio 2027 Amazon paga la rotta standard al prezzo nuovo, e se con la fattura della settimana 6 arriva tutto l'arretrato.", da: "le fatture Amazon e i prezzi scritti in Configurazione", come: "Per ogni rotta dal 1° gennaio: prezzo nuovo meno prezzo pagato. Si toglie l'arretrato ricevuto. Se manca più di 5 € in una station è un caso.", perche: "Se Amazon sbaglia in tutte le station insieme, il confronto tra una station e l'altra non se ne accorge." } });
  const manoA = segnate?.filter((x) => aperto("CONTESTA")(x.id)) ?? null;
  metti({ id: "contestazioni", gruppo: "Amazon", titolo: "Contestazioni segnate a mano ancora aperte", casi: manoA ? manoA.length : null, grave: true,
    dettaglio: manoA?.length ? [manoA.some((x) => x.importo !== null) ? `${euro(manoA.reduce((a, x) => a + (x.importo ?? 0), 0))} da contestare` : "", manoA.slice(0, 3).map((x) => `${x.ds} ${x.giorno.slice(8)}/${x.giorno.slice(5, 7)}`).join(" · ")].filter(Boolean).join(" · ") + gestiti(segnate!.length, manoA.length) : `nessuna${gestiti(segnate?.length ?? 0, 0)}`,
    href: "/fatture-amazon/contestare#segnate", impattoEuro: manoA?.length ? manoA.reduce((a, x) => a + (x.importo ?? 0), 0) || undefined : undefined,
    guida: { cosa: "Errori nelle fatture Amazon che una persona ha segnato a mano e che non sono ancora chiusi: per esempio rotte fatturate con un blocco più corto di quello fatto.", da: `${percorsoMenu("/fatture-amazon/contestare", "Da contestare")}, «Segna una contestazione»`, come: "Si contano le contestazioni non ancora segnate come gestite; gli euro sono la somma degli importi scritti.", perche: "Il prezzo della voce è giusto, è la voce che è sbagliata: il sito da solo non lo vede, e se non resta scritto si dimentica." } });
  // solo quelle nei 30 giorni: per le altre il contratto dà l'importo per accettato, e un avviso che non si può chiudere non è un avviso
  const penT = penGls ? inTempo(penGls.xs, oggi) : null, penA = penT?.si.filter((x) => aperto("PENALE_GLS")(x.id)) ?? null, penEuro = penA?.reduce((a, x) => a + x.chiedo, 0) ?? 0, penEntro = penA?.map((x) => x.entro).sort()[0], penSenza = penGls?.senzaProva.filter((e) => e >= oggi).length ?? 0;
  metti({ id: "penali-gls", gruppo: "GLS", titolo: "Penali di GLS da contestare", casi: penA ? penA.length || (penSenza ? null : 0) : null, grave: true,
    dettaglio: !penA?.length && penSenza ? `${penSenza === 1 ? "una penale nuova non è ancora stata cercata" : `${penSenza} penali nuove non sono ancora state cercate`} in tutte le stampe` : penA?.length ? `${euro(penEuro)} entro il ${penEntro!.split("-").reverse().join("/")}, il testo e le prove sono pronti${gestiti(penT!.si.length, penA.length)}` : `nessuna nei 30 giorni${gestiti(penT?.si.length ?? 0, 0)}`,
    href: "/costi/gls/mandati/contesta", impattoEuro: penEuro || undefined, scadenza: penEntro,
    guida: { cosa: "Penali scritte nel mandato di GLS che le sue stesse stampe smentiscono, ancora nei 30 giorni per contestarle.", da: `${percorsoMenu("/costi/gls/mandati", "Contesta")}: mandati, stampe di consegne e ritiri`, come: "Il numero scritto accanto alla penale si cerca nelle stampe di ogni giorno. I 30 giorni si contano dalla fine del mese del mandato.", perche: "Passati i 30 giorni, per contratto l'importo si dà per accettato." } });
  // grave se la station era ferma o con due segnali diversi sulla stessa tessera; con uno solo spesso c'è una spiegazione
  const tesA = tessere?.recenti.filter((c) => daAvviso(c) && aperto("TESSERA")(c.chiave)) ?? null;
  metti({ id: "tessere-gasolio", gruppo: "Mezzi", titolo: "Tessere del gasolio usate in modo strano", casi: tesA ? tesA.length : null, grave: !!tesA?.some(eForte),
    dettaglio: tessere ? [tesA!.length ? tesA!.slice(0, 3).map((c) => `${c.carta} (${[panInParole(c), c.station].filter(Boolean).join(", ")})`).join(" · ") : "nessuna", `file di Q8 fino al ${tessere.finoAl.split("-").reverse().join("/")}`].join(" · ") + gestiti(tessere.recenti.length, tesA!.length) : "manca il file di Q8",
    href: "/carburante-telepass/tessere", impattoEuro: tesA?.reduce((a, c) => a + c.importo, 0) || undefined,
    guida: { cosa: "Tessere Q8 usate in un giorno in cui la station era ferma, di notte, o di sera a un distributore dove non erano mai andate.", da: `il file del mese in ${percorsoMenu("/carburante-telepass/q8")}`, come: "Una tessera in un mese è un caso. Contano gli ultimi due mesi del file.", perche: "Una tessera persa o prestata si vede solo da come viene usata. È un segnale da verificare, non una prova." } });
  const pk = peak?.kpi ?? null;
  const piuPagato = peak ? peak.righe.filter((r) => r.esito === "Pagato in più: controlla rotte" && (!r.stato || r.stato === "aperta")).length : 0;
  metti({ id: "incentivi-peak", gruppo: "Amazon", titolo: "Premi di Natale da contestare o da guardare", casi: pk ? pk.righeDaContestare + pk.fattureMancanti + piuPagato : null, grave: !!pk && pk.righeDaContestare > 0,
    dettaglio: pk ? [pk.righeDaContestare ? `${euro(pk.daContestare)} da contestare${pk.primaScadenza ? ` entro il ${pk.primaScadenza.split("-").reverse().join("/")}` : ""}` : "", pk.fattureMancanti ? (pk.fattureMancanti === 1 ? "manca una fattura incentivo" : `mancano ${pk.fattureMancanti} fatture incentivo`) : "", piuPagato ? `${piuPagato === 1 ? "una settimana pagata" : `${piuPagato} settimane pagate`} più del calcolo (mancano rotte nelle fatture?)` : ""].filter(Boolean).join(" · ") || "tutto pagato come calcolato" : "non calcolato",
    href: "/incentivi-peak#verifica", impattoEuro: pk?.daContestare || undefined, copre: pk?.fattureMancanti ? [{ dominio: "incentivi" }] : undefined,
    guida: { cosa: "Settimane del Peak in cui Amazon ha pagato meno del calcolo (ricorso da fare), fatture incentivo che dovevano arrivare e non ci sono, settimane pagate più del calcolo.", da: `la pagina «${nomeVoce("/incentivi-peak")}»: fatture settimanali e fatture «Incentivo stagionale»`, come: "Calcolo P1 + P2 con le regole della stagione; differenza oltre la soglia; ricorso entro 14 giorni dall'emissione. Le settimane già decise (contestate, non contestate, chiuse) non contano.", perche: "Un pagato in meno va contestato entro 14 giorni; un pagato in più dice che nelle fatture settimanali mancano rotte (e ricavo)." } });
  return ordinaSemafori(s);
}

/** Controlli che guardano un anno solo (buste e registro Compliance di quell'anno). */
const PER_ANNO = ["forfait", "assenze", "anomalie", "carenza", "malattia-lavorata", "compliance"];
/**
 * Semafori dell'anno in corso più quelli dell'anno prima per i controlli che dipendono dall'anno: fino a fine marzo
 * sempre (le buste di dicembre arrivano a gennaio), dopo solo se hanno ancora casi aperti. Il titolo dice l'anno.
 */
export async function semaforiConAnnoPrima(oggi = oggiRoma()): Promise<Semaforo[]> {
  const anno = Number(oggi.slice(0, 4)), inizioAnno = Number(oggi.slice(5, 7)) <= 3;
  const [ora, prima] = await Promise.all([semafori(anno), semafori(anno - 1, { soloAnno: true })]);
  const vecchi = prima.filter((x) => PER_ANNO.includes(x.id) && (inizioAnno || (x.casi ?? 0) > 0));
  if (!vecchi.length) return ora;
  const conAnno = (x: Semaforo, a: number): Semaforo => (PER_ANNO.includes(x.id) ? { ...x, id: `${x.id}-${a}`, titolo: `${x.titolo} (${a})` } : x);
  return ordinaSemafori([...ora.map((x) => conAnno(x, anno)), ...vecchi.map((x) => conAnno(x, anno - 1))]);
}

/**
 * I semafori di Controlli tenuti finché i dati non cambiano (versioneDati), al massimo un'ora: leggono tutti i cedolini
 * dell'anno. Se il registro si è letto a metà la copia dura tre minuti (`tieniSeCompleto`). Li usano la pagina Controlli e la coda delle decisioni di Da fare, con la stessa copia; segnare un caso la azzera.
 */
export async function semaforiTenuti(): Promise<{ s: Semaforo[]; alle: string }> {
  const v = await versioneDati();
  return tieniSeCompleto(["semafori", v], async () => ({ s: await semaforiConAnnoPrima(), alle: new Date().toISOString() }), (x) => !x.s.some((y) => y.aMeta), ["semafori"]);
}

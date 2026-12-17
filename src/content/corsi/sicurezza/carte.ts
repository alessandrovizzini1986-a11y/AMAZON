/**
 * Le sei Golden Rule mandate dalla funzione QHSE il 17/12/2026, riscritte parola per parola dai fogli (rev. 00):
 * qui c'è solo il testo delle regole, senza immagini. Se arriva una revisione dei fogli, si aggiorna qui.
 */
import type { GoldenRule } from "@/domain/corsi/percorso";

export const CARTE: GoldenRule[] = [
  {
    id: "evacuazione", titolo: "Evacuazione in sicurezza", rev: "Rev. 00 dell'11/11/2026",
    frase: "La sicurezza non è arrivare per primi, ma arrivare tutti.",
    motto: ["Sii preparato", "Segui le vie di esodo", "Raggiungi il punto di raccolta in sicurezza"],
    regole: [
      { titolo: "Mantieni la calma", sotto: "Affronta l'evacuazione con lucidità.", si: ["Rimani concentrato", "Segui le procedure"], no: ["Non lasciarti prendere dall'agitazione"] },
      { titolo: "Non correre mai", sotto: "Muoviti con passo regolare e controllato.", si: ["Mantieni un'andatura costante", "Rispetta il flusso delle persone"], no: ["Non correre"] },
      { titolo: "Usa sempre il corrimano", sotto: "Mantieni un punto di appoggio sulle scale.", si: ["Usa il corrimano", "Tieni una mano libera"], no: ["Non scendere distrattamente"] },
      { titolo: "Presta attenzione al percorso", sotto: "Osserva gradini, pianerottoli e porte sul vano scala.", si: ["Controlla la presenza di altre persone", "Tieni libera l'area di apertura delle porte"], no: ["Non distrarti"] },
      { titolo: "Non spingere e non sorpassare", sotto: "Mantieni la fila e rispetta i flussi di esodo.", si: ["Procedi ordinatamente", "Mantieni spazio tra le persone"], no: ["Non spingere né sorpassare sulle scale"] },
      { titolo: "Lascia gli oggetti personali", sotto: "Non perdere tempo a recuperarli.", si: ["Avvia subito l'evacuazione", "Mantieni libere le vie di esodo"], no: ["Non tornare indietro"] },
      { titolo: "Niente telefono durante l'esodo", sotto: "Mantieni l'attenzione sul percorso.", si: ["Guarda dove cammini", "Ascolta gli addetti all'emergenza"], no: ["Non fermarti per foto o messaggi"] },
      { titolo: "Segui la segnaletica di emergenza", sotto: "Segui il percorso di esodo previsto.", si: ["Raggiungi il punto di raccolta indicato", "Segui le indicazioni degli addetti"], no: ["Non dirigerti verso aree non designate"] },
      { titolo: "Segui gli addetti all'emergenza", sotto: "Collabora per un'evacuazione ordinata e sicura.", si: ["Attieniti alle istruzioni ricevute", "Segnala persone in difficoltà o situazioni di rischio"], no: ["Non prendere iniziative che mettano a rischio altri"] },
      { titolo: "Rimani con il tuo team", sotto: "Al punto di raccolta, resta unito al tuo gruppo.", si: ["Facilita l'appello degli addetti", "Segnala subito eventuali assenze"], no: ["Non allontanarti senza autorizzazione", "Non rientrare finché non autorizzato"] },
    ],
  },
  {
    id: "freddo", titolo: "Microclima invernale", rev: "Rev. 00 dell'11/11/2026",
    frase: "Gestisci gli strati, proteggiti dal freddo, lavora in sicurezza.",
    motto: ["Sii preparato", "Mantieni libere vista e udito", "Torna a casa in sicurezza"],
    regole: [
      { titolo: "Proteggiti dal freddo", sotto: "Abbigliamento e gestione degli strati.", si: ["Indossa strati adeguati al freddo e all'attività", "Durante sforzi intensi, apri o alleggerisci gli strati esterni dove consentito e sicuro", "Ripristina la protezione prima di entrare al freddo e durante le pause"], no: ["Non restare con indumenti umidi o bagnati", "Non rimuovere i DPI obbligatori"] },
      { titolo: "Organizza il lavoro", sotto: "Comfort termico dinamico.", si: ["Pianifica attività e passaggi tra ambienti caldi e freddi", "Prevedi pause in un ambiente riparato e riscaldato", "Modula sforzo e abbigliamento per limitare la sudorazione"], no: ["Non sottovalutare vento, umidità e raffreddamento dopo lo sforzo"] },
      { titolo: "Riconosci i sintomi", sotto: "Segnali di raffreddamento eccessivo.", si: ["Riconosci brividi, intorpidimento e difficoltà di concentrazione", "Interrompi l'attività e segnala subito il malessere", "Raggiungi un luogo riparato e chiedi assistenza"], no: ["Non ignorare perdita di sensibilità o ridotta destrezza"], allarme: "In caso di confusione o forte sonnolenza, attiva i soccorsi." },
      { titolo: "Muoviti in sicurezza", sotto: "Percorsi, visibilità e udibilità.", si: ["Usa percorsi sicuri e calzature antiscivolo adeguate", "Mantieni libera la visuale laterale e percepibili allarmi e segnali dei carrelli", "Usa indumenti ad alta visibilità e DPI previsti"], no: ["Non usare cappelli o cappucci che limitano vista o udito", "Non correre su ghiaccio o superfici scivolose"] },
      { titolo: "Mantieni il benessere", sotto: "Idratazione e recupero.", si: ["Bevi regolarmente, anche senza sete", "Preferisci bevande calde", "Mantieni un'alimentazione adeguata e rispetta le pause", "Utilizza le aree di pausa riparate e riscaldate"], no: ["Non prolungare inutilmente l'esposizione al freddo", "Non trascurare i segnali di affaticamento"] },
    ],
  },
  {
    id: "bici", titolo: "Bici e monopattini al lavoro", rev: "Rev. 00 del 03/12/2026",
    frase: "La sicurezza non è una destinazione: è il modo in cui ci arrivi.",
    motto: ["Sii visibile", "Guida responsabilmente", "Torna a casa in sicurezza"],
    regole: [
      { titolo: "Prepara il mezzo", sotto: "Controlli e dotazioni di sicurezza.", si: ["Controlla freni, gomme, luci, campanello e catadiottri", "Allaccia il casco: obbligatorio sul monopattino, raccomandato in bici", "Usa luci e indumenti ad alta visibilità quando previsto"], no: ["Non usare mezzi danneggiati o modificati"] },
      { titolo: "Scegli il percorso", sotto: "Percorsi consentiti e fondo stradale.", si: ["Scegli percorsi consentiti al tuo mezzo e usa le piste ciclabili", "Sui marciapiedi scendi e accompagna il mezzo a mano", "Rallenta su pavé, rotaie e fondo sconnesso"], no: ["Non circolare nei sensi vietati", "Non sottovalutare pioggia e ghiaccio"] },
      { titolo: "Guida concentrato", sotto: "Regole, precedenze e distrazioni.", si: ["Rispetta segnaletica, semafori, stop e precedenze", "Segnala le svolte con anticipo e tieni il controllo del manubrio", "Rispetta i limiti di velocità"], no: ["Non usare lo smartphone e non isolarti dai rumori del traffico", "Non impegnare incroci senza verificare"] },
      { titolo: "Monopattino e sosta", sotto: "Una persona, carichi fissati, parcheggio corretto.", si: ["Sul monopattino viaggia una sola persona", "In bici fissa i carichi senza compromettere equilibrio e visibilità", "Parcheggia negli spazi consentiti"], no: ["Non trasportare passeggeri, oggetti o animali sul monopattino; non trainare e non farti trainare", "Non ostruire passaggi e vie di esodo"] },
      { titolo: "Ricarica ed emergenze", sotto: "Regola aziendale e condizioni personali.", si: ["Segnala batterie danneggiate o surriscaldate"], no: ["Non ricaricare bici elettriche e monopattini nel sito aziendale, nelle aree di produzione o nei locali batterie", "Non guidare se non sei riposato, se hai un malessere o dopo aver assunto alcol"], allarme: "In caso di incidente mettiti al sicuro, chiama il 112 se serve e segnala l'evento." },
    ],
  },
  {
    id: "trasferta", titolo: "In trasferta", rev: "Rev. 00 del 06/10/2026",
    frase: "La sicurezza ti accompagna ovunque: anche in trasferta.",
    motto: ["Travel smart", "Work safe", "Spostati e opera in sicurezza"],
    regole: [
      { titolo: "Prima di partire", sotto: "Pianifica bene la tua trasferta.", si: ["Verifica itinerario, alloggio, contatti e attività da svolgere", "Informati sui rischi del luogo (traffico, clima, sicurezza)"], no: ["Non partire senza conoscere destinazione e condizioni operative"] },
      { titolo: "Idoneità e dotazioni", si: ["Porta documenti, DPI e autorizzazioni richieste", "Verifica di essere in condizioni fisiche adeguate"], no: ["Non iniziare la trasferta senza i requisiti necessari"] },
      { titolo: "Guida e spostamenti", si: ["Rispetta il Codice della Strada e pianifica le pause", "Utilizza solo mezzi sicuri ed efficienti"], no: ["Non guidare stanco, sotto stress o usando il telefono"] },
      { titolo: "Strutture e alloggi", si: ["Scegli strutture adeguate (3 stelle in su) e in zone sicure", "Controlla pavimenti, bagno, illuminazione, impianti e percorsi di emergenza", "Utilizza con attenzione docce e aree bagnate"], no: ["Non accettare strutture con evidenti condizioni di rischio", "Non sottovalutare rischi domestici (scivolamenti, ostacoli, superfici bagnate)"] },
      { titolo: "Scivolamenti e cadute", si: ["Presta attenzione a pavimenti bagnati, scale e superfici irregolari", "Utilizza calzature adeguate"], no: ["Non camminare di fretta o distratto"] },
      { titolo: "Valuta l'ambiente", si: ["Individua subito rischi, vie di fuga e punti di raccolta", "Segnala situazioni non sicure al referente locale"], no: ["Non ignorare condizioni pericolose"] },
      { titolo: "Attività presso il cliente", si: ["Segui procedure, permessi e regole del sito", "Partecipa alla Safety Induction e usa i DPI richiesti"], no: ["Non lavorare senza autorizzazione o valutazione dei rischi"] },
      { titolo: "Alimentazione e igiene", si: ["Consuma acqua e alimenti da fonti affidabili e con buone condizioni igieniche"], no: ["Evita cibi e bevande di dubbia provenienza"] },
      { titolo: "Comportamento responsabile", si: ["Mantieni attenzione e prudenza anche fuori dall'orario di lavoro", "Valuta i rischi in hotel, aree comuni e spazi esterni"], no: ["Non sottovalutare i rischi quotidiani della trasferta"] },
      { titolo: "Comunicazione ed emergenze", si: ["Segnala immediatamente anomalie, near miss e infortuni: mettiti in sicurezza e segnala al tuo preposto", "Conosci numeri di emergenza e procedure locali"], no: ["Non omettere o ritardare le segnalazioni"] },
    ],
  },
  {
    id: "chimico", titolo: "Rischio chimico", rev: "Rev. 00 del 03/12/2026",
    frase: "Leggi l'etichetta, proteggiti, conserva in sicurezza.",
    motto: ["Conosci il prodotto", "Non miscelare mai", "Torna a casa in sicurezza"],
    regole: [
      { titolo: "Conosci il prodotto", sotto: "Etichetta e Scheda di Sicurezza (SDS).", si: ["Leggi etichetta e pittogrammi di pericolo prima di ogni utilizzo", "Consulta la Scheda di Sicurezza: pericoli, modalità d'uso e DPI previsti", "Usa solo prodotti autorizzati, per lo scopo previsto"], no: ["Non usare prodotti senza etichetta o con etichetta illeggibile", "Non travasare in bottiglie per alimenti o contenitori anonimi"] },
      { titolo: "Manipola correttamente", sotto: "Dosaggi, travasi e diluizioni.", si: ["Rispetta dosi e diluizioni indicate in etichetta", "Esegui i travasi con imbuti o dosatori, in zona aerata, su contenitori etichettati", "Richiudi sempre i contenitori dopo l'uso"], no: ["Non miscelare mai prodotti diversi (es. candeggina con acidi o ammoniaca)", "Non mangiare, bere o fumare durante l'uso"] },
      { titolo: "Proteggiti", sotto: "DPI e igiene personale.", si: ["Indossa i DPI previsti dalla SDS: guanti, occhiali, mascherina", "Controlla che i DPI siano integri prima dell'uso", "Lava le mani dopo l'uso e prima delle pause"], no: ["Non toccare viso e occhi con guanti contaminati"], allarme: "Contatto con occhi o pelle: lava con acqua per 15 minuti e chiama il Primo Soccorso." },
      { titolo: "Stocca in sicurezza", sotto: "Aerosol, profumi e infiammabili.", si: ["Conserva in aree dedicate, aerate, lontano da calore, sole e fiamme", "Separa i prodotti incompatibili e usa bacini di contenimento per i liquidi", "Tieni libere vie di fuga, estintori e uscite"], no: ["Non forare, schiacciare o gettare nel fuoco le bombolette aerosol", "Non fumare né usare fiamme libere vicino a profumi e infiammabili"] },
      { titolo: "Gestisci gli imprevisti", sotto: "Sversamenti, rifiuti e segnalazioni.", si: ["In caso di sversamento delimita l'area e usa il kit assorbente", "Segnala subito perdite, odori anomali o malesseri al preposto", "Smaltisci contenitori vuoti e materiali contaminati secondo le procedure"], no: ["Non versare prodotti chimici in lavandini o scarichi", "Non intervenire su grandi sversamenti senza formazione e DPI"] },
    ],
  },
  {
    id: "seveso", titolo: "Seveso, ADR e sversamenti", rev: "Rev. 00 del 03/12/2026",
    frase: "Conosci i rischi del sito, contieni ogni sversamento.",
    motto: ["Segnala ogni anomalia", "Rispetta le quantità", "Torna a casa in sicurezza"],
    regole: [
      { titolo: "Conosci il tuo sito", sotto: "Seveso e incidenti rilevanti (D.Lgs. 105/2015).", si: ["Sappi se il sito è soggetto alla normativa Seveso e quali sostanze pericolose sono presenti", "Partecipa a formazione ed esercitazioni del Piano di Emergenza Interno", "Rispetta i quantitativi massimi autorizzati per ogni area"], no: ["Non introdurre nuovi prodotti o maggiori quantità senza l'ok di HSE", "Non escludere allarmi, rilevatori o sistemi di sicurezza"] },
      { titolo: "Previeni l'incidente", sotto: "Incendio, esplosione, rilascio tossico.", si: ["Segnala subito anomalie, piccole perdite e quasi incidenti", "Lavora con il permesso di lavoro per manutenzioni e lavori a caldo"], no: ["Non introdurre fonti di innesco o attrezzature non idonee nelle zone ATEX"], allarme: "In caso di allarme segui il Piano di Emergenza e raggiungi il punto di raccolta." },
      { titolo: "Movimenta secondo ADR", sotto: "Merci pericolose: carico, scarico, trasporto.", si: ["Verifica etichette di pericolo, numero ONU e integrità degli imballaggi", "Controlla documento di trasporto e pannelli arancioni del veicolo", "Frena e blocca il mezzo, fissa il carico, separa le merci incompatibili", "Per ogni dubbio contatta il Consulente ADR (DGSA)"], no: ["Non accettare colli danneggiati o che perdono e non fumare durante carico e scarico"] },
      { titolo: "Stocca per compatibilità", sotto: "Segregazione e contenimento.", si: ["Segui la mappa di stoccaggio: tieni separate le classi incompatibili", "Tieni i liquidi su bacini di contenimento di capacità adeguata", "Metti corrosivi e contenitori pesanti nei ripiani bassi"], no: ["Non superare i quantitativi autorizzati né stoccare fuori dalle aree dedicate", "Non lasciare colli nelle corsie, davanti a uscite o presidi antincendio"] },
      { titolo: "Ferma lo sversamento", sotto: "Contieni, assorbi, segnala.", si: ["Dai l'allarme, allontana le persone e identifica il prodotto (SDS, sez. 6)", "Se puoi farlo in sicurezza ferma la perdita e proteggi tombini e scarichi", "Assorbi con il kit e raccogli tutto in contenitori etichettati come rifiuto"], no: ["Non lavare via il prodotto con acqua", "Non intervenire su rilasci estesi: evacua e attiva l'emergenza"] },
    ],
  },
];

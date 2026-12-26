/**
 * Testi di aiuto dei pulsanti e delle zone di caricamento (italiano semplice, "tu").
 * Per ogni azione: cosa fa, cosa fare prima, dove finisce il dato. Dove resta il file trascinato NON si scrive qui: lo dice la
 * zona di caricamento da sola (src/domain/archivio/doveResta.ts); un test ferma le frasi che lo smentiscono.
 * Le chiavi si usano con <Aiuto k="…" /> e <Dropzone aiuto="…" />; un test controlla
 * che ogni chiave usata esista qui e che ogni voce sia completa.
 */
import { GIORNI_FILE_MOG } from "@/domain/mog/fileMog";

export type Dove = "SITO" | "PC" | "CONDIVISO" | "TEMP" | "FILE";

export const DOVE: Record<Dove, { etichetta: string; spiega: string; tono: "ok" | "info" | "warn" | "neutral" }> = {
  SITO: { etichetta: "Salvato sul sito", spiega: "Resta sul sito: lo ritrovi la volta dopo, anche da un altro PC, e lo vede chi ha il permesso.", tono: "ok" },
  PC: { etichetta: "Solo su questo PC", spiega: "Lo ritrovi solo qui, con questo browser. Sparisce se cancelli i dati del browser.", tono: "info" },
  CONDIVISO: { etichetta: "Sul sito per qualche settimana", spiega: "Chi apre le Presenze da un altro PC lo trova già, senza ricaricarlo. Resta finché serve ai controlli (un file di novembre fino al 15 gennaio), poi si cancella da solo.", tono: "info" },
  TEMP: { etichetta: "Temporaneo: salva o scarica", spiega: "Resta solo finché tieni aperta la pagina. Se esci senza salvare o scaricare, va rifatto.", tono: "warn" },
  FILE: { etichetta: "Scarichi un file", spiega: "Va nella cartella Download. Il sito non ne tiene una copia: per riaverlo, scaricalo di nuovo.", tono: "neutral" },
};

export type VoceAiuto = { fa: string; prima: string; dove: Dove; nota?: string };

export const AIUTO: Record<string, VoceAiuto> = {
  // ── Presenze
  "presenze.archivio": { fa: "Legge i file che trascini (tracking dei dipendenti e dei somministrati, Zucchetti, CSV Amazon) e capisce da solo tipo, station e mese.", prima: "Scarica i file della settimana o del mese da Amazon, SharePoint e Zucchetti.", dove: "CONDIVISO", nota: "Chi apre le Presenze da un altro PC trova gli stessi file senza ricaricarli. Rimuovi toglie il file anche per gli altri." },
  "presenze.settimanale.esegui": { fa: "Confronta i tracking con quello che vede Amazon, giorno per giorno: trova le trasferte e i giorni da controllare.", prima: "Carica i tracking in Archivio file. I pacchi di Amazon li porta il giro del portale.", dove: "TEMP", nota: "L'elenco non si salva: serve a guardare i giorni uno per uno (si salva solo il conto del monte ore). Le richieste alle station si segnano nella Verifica tracking." },
  "presenze.settimanale.excel": { fa: "Scarica l'Excel con i giorni di ogni autista, station per station.", prima: "Fai prima il controllo.", dove: "FILE" },
  "presenze.salva": { fa: "Salva il controllo di fine mese: i casi trovati restano e potrai segnare cosa rispondono le station.", prima: "Fai il controllo e guarda i casi trovati.", dove: "SITO" },
  "presenze.verifica.esegui": { fa: "Controlla i tracking del mese: chi ha lavorato davvero secondo Amazon, chi ha fatto più di 6 giorni di fila, le ore nella riga giusta.", prima: "Carica i tracking di tutte le station in Archivio file. I pacchi di Amazon li porta il giro del portale.", dove: "SITO", nota: "Le richieste si salvano da sole: quelle già chiuse non tornano. Si salva anche il conto del monte ore (MOG) dei somministrati." },
  "presenze.verifica.excel": { fa: "Scarica l'Excel con le richieste aperte e chiuse, i sesti giorni di domenica e le ore per settimana.", prima: "Fai prima la verifica.", dove: "FILE" },
  "presenze.verifica.carica": { fa: "Legge gli stati che hai messo nell'Excel (Chiesta, OK) e li salva nel sito.", prima: "Usa l'Excel scaricato da questa pagina, senza toccare la colonna Chiave.", dove: "SITO" },
  "presenze.finemese.esegui": { fa: "Confronta le ore dei tracking con Zucchetti, persona per persona e giorno per giorno.", prima: "Carica in Archivio file i tracking del mese e i file di Zucchetti delle 7 station.", dove: "TEMP", nota: "Per tenerlo premi «Salva il controllo»." },
  "presenze.finemese.excel": { fa: "Scarica l'Excel del controllo di fine mese.", prima: "Fai prima il controllo.", dove: "FILE" },
  "presenze.mog.salva": { fa: "Salva il conto del monte ore del mese, persona per persona. Il sito lo fa già da solo a ogni controllo, per le station con il tracking arrivato fino in fondo.", prima: "Guarda chi è sotto il monte ore e chi non è nel file MOG: quelli si chiedono al referente dell'agenzia.", dove: "SITO" },
  "presenze.config.referenti": { fa: "Salva il nome del referente Ops di ogni station, usato nei messaggi (\"Ciao …\").", prima: "Scrivi un nome per station.", dove: "SITO" },
  "presenze.config.lista": { fa: "Aggiunge o toglie una voce dall'elenco (i dispatcher che non vanno controllati, le sigle che giustificano la giornata).", prima: "Controlla nome e station.", dove: "SITO" },

  // ── Telepass e carburante
  "telepass.anagrafiche": { fa: "Legge il file dei Telepass (TBusiness_carica_veicoli.xlsx) o quello delle fuel card e mostra cosa cambia: nuovi, aggiornati, spariti.", prima: "Prendi l'ultima versione del file dalla mail o da SharePoint.", dove: "TEMP", nota: "Finché non premi «Conferma e salva» non cambia niente." },
  "telepass.anagrafiche.conferma": { fa: "Salva di quale station è ogni Telepass e ogni fuel card: da qui il sito divide le spese.", prima: "Guarda cosa cambia.", dove: "SITO" },
  "telepass.elabora": { fa: "Legge il file di Telepass del mese e mette ogni spesa sulla sua station.", prima: "Se è cambiato un Telepass, aggiorna prima Fuel card e Telepass.", dove: "TEMP", nota: "Quando salvi, il sito tiene i totali per station e gli accessi Area C, con giorno e targa." },
  "q8.elabora": { fa: "Legge il file di Q8 del mese e mette ogni rifornimento sulla station della carta.", prima: "Se è arrivata una carta nuova, aggiorna prima Fuel card e Telepass.", dove: "TEMP", nota: "Quando salvi, il sito tiene i totali per station e i rifornimenti uno per uno." },
  "telepass.excel": { fa: "Scarica l'Excel del mese nel formato di sempre.", prima: "Controlla l'anteprima, soprattutto le righe senza station.", dove: "FILE", nota: "Scaricare non salva: per tenere i numeri nel sito premi anche il pulsante che salva il mese." },

  // ── Fatture Amazon
  "fatture.importa": { fa: "Legge i PDF delle fatture Amazon e controlla i numeri e le somme. Quelle nuove entrano nel sito solo quando scarichi l'Excel o copi le righe.", prima: "Le fatture nuove le porta il giro del portale: trascina qui un PDF solo se ne manca una.", dove: "TEMP", nota: "Nel sito restano numero, importi e righe di ogni fattura." },
  "fatture.excel": { fa: "Scarica le righe delle fatture importate, nel formato delle colonne di fatt_2026.", prima: "Importa prima i PDF.", dove: "FILE" },
  "fatture.copia": { fa: "Copia le righe negli appunti, pronte da incollare in fondo a fatt_2026.", prima: "Apri fatt_2026 e posizionati sulla prima riga vuota.", dove: "FILE", nota: "Poi, se vuoi, trascina il tuo file in Controllo con il tuo file: così il sito sa che ci sono." },
  "fatture.annulla": { fa: "Rimette le fatture scelte tra quelle da scaricare, per rifare l'Excel.", prima: "Solo se le righe non sono finite in fatt_2026.", dove: "SITO" },
  "fatture.allinea": { fa: "Facoltativo: legge i numeri di fattura del tuo fatt_2026 e segna nel registro quelle che ci sono.", prima: "Incolla le righe nuove in fatt_2026 e salva il file AGGREGATO.", dove: "SITO", nota: "Dal file il sito tiene solo i numeri delle fatture." },
  "fatture.storico": { fa: "Legge tutte le righe di fatt_2026 (e, se vuoi, di fatt_2025): servono al Fatturato e alle tariffe di «Rotte previste».", prima: "Usa il file AGGREGATO più recente. Ricaricarlo non crea doppioni.", dove: "TEMP", nota: "Le righe entrano nel sito solo con «Conferma e salva»." },
  "fatture.allinea.incolla": { fa: "Fa lo stesso controllo con i numeri incollati a mano, se il file è troppo pesante per questo PC.", prima: "In Excel copia la colonna Numero di fatt_2026 e incollala qui.", dove: "SITO" },
  "forecast.carica": { fa: "Legge le rotte previste da Amazon (file PROF_<settimana>_next e _same) e calcola quanto entrerà.", prima: "Scarica i due file della settimana. Vale sempre il più recente.", dove: "TEMP", nota: "Prima vedi cosa cambia rispetto a quello in uso: entra nel sito solo con «Conferma e salva»." },
  "forecast.excel": { fa: "Scarica la stima, le tariffe e la prova sui mesi passati.", prima: "Carica almeno un file di Amazon.", dove: "FILE" },
  "forecast.mappa": { fa: "Dice a quale voce di fattura va un tipo di servizio di Amazon (per esempio Standard Parcel → ND_STANDARD).", prima: "Aggiungila quando la pagina segnala righe non lette.", dove: "SITO" },
  "forecast.storico.excel": { fa: "Scarica tutti i file di Amazon settimana per settimana, di quanto hanno sbagliato e i furgoni che servono a ogni station.", prima: "Scegli i filtri: l'Excel contiene comunque tutto.", dove: "FILE" },
  "fatturato.excel": { fa: "Scarica il fatturato nella vista e con i filtri che vedi.", prima: "Scegli anno e vista.", dove: "FILE" },

  // ── Costi del personale
  "costi.anagrafica": { fa: "Legge il file di HR con il costo di ogni dipendente (CDL) e mostra quante persone e quanto costano, station per station, e cosa cambia dal file di prima.", prima: "Prendi l'ultimo DB_CDL_base_MMAA_AmazonGLS_BO.xlsx da HR.", dove: "TEMP", nota: "Finché non confermi non cambia niente." },
  "costi.anagrafica.conferma": { fa: "Salva questo file: da adesso le stime usano questo.", prima: "Controlla il totale e le differenze. Se il mese c'è già, viene sostituito.", dove: "SITO" },
  "costi.tariffa": { fa: "Aggiunge una tariffa trasferta con la sua data di inizio.", prima: "Controlla il valore sull'accordo o sulla circolare.", dove: "SITO", nota: "Il conto usa da solo la tariffa valida in ogni giorno." },
  "costi.parametro": { fa: "Aggiunge un nuovo valore di un coefficiente, valido dalla data che scegli.", prima: "Le percentuali si scrivono in decimali (2,5 % = 0,025).", dove: "SITO" },
  "costi.festivo": { fa: "Aggiunge un festivo nazionale (station TUTTE) o un patrono.", prima: "Controlla che non ci sia già nell'elenco.", dove: "SITO" },
  "costi.tracking": { fa: "Aggiunge i tracking del mese, come in Presenze Amazon → Archivio file: li trovano anche gli altri.", prima: "Se li ha già caricati un collega in Presenze non serve.", dove: "CONDIVISO" },
  "costi.tracking.pc": { fa: "Aggiunge i tracking del mese all'archivio delle Presenze di questo browser: bastano per calcolare i costi da qui.", prima: "Se li ha già caricati un collega in Presenze non serve.", dove: "PC", nota: "Per metterli anche sul sito serve chi può caricare i file." },
  "costi.calcola": { fa: "Calcola quanto costano i somministrati del mese e la busta dei dipendenti del 27 del mese dopo, dai tracking già caricati.", prima: "Guarda cosa manca: servono i 14 tracking, la fattura dell'agenzia (ADIT) del mese prima e il file dei costi delle persone (CDL).", dove: "TEMP", nota: "Per tenerlo, salva le due stime." },
  "costi.salva.std": { fa: "Salva la stima dei somministrati del mese: servirà per il confronto con la fattura dell'agenzia.", prima: "Guarda cosa è rosso nei controlli.", dove: "SITO" },
  "costi.salva.sic": { fa: "Salva la stima dei dipendenti: la busta del 27 del mese dopo.", prima: "Controlla le persone con il costo stimato, perché non sono nel file CDL.", dove: "SITO" },
  "costi.excel": { fa: "Scarica la stima in Excel, con le formule, le rettifiche e i parametri.", prima: "Calcola prima i costi.", dove: "FILE" },
  "costi.excel.fo": { fa: "Scarica il foglio AMZ <Mmm> <AAAA> del file Costi F.O.: carburante, noleggi, Telepass, ZTL, personale e fatturato.", prima: "Calcola i costi, carica Q8 e Telepass, e salva la stima dei dipendenti del mese prima (o carica le paghe del mese).", dove: "FILE", nota: "Costo dei dipendenti = busta − accantonamenti del mese prima + quelli del mese." },
  "dpi.form": { fa: "Legge gli inventari di divise e DPI compilati dalle station e salva quelli nuovi. Di ogni station vale l'ultimo.", prima: "Scarica l'Excel aggiornato da Microsoft Forms. Puoi ricaricare lo stesso file: non si creano doppioni.", dove: "SITO" },
  "telepass.rmpp": { fa: "Legge i pedaggi non pagati del mese (RMPP) e li aggiunge alla spesa di Telepass, station per station.", prima: "Nel nome del file ci vogliono mese e anno (RMPP_NOVEMBRE_26.xlsx). Le righe senza una nostra station nella colonna DS non si sommano.", dove: "SITO", nota: "Il costo va nel mese del file, non nella data del passaggio." },
  "costi.ztl": { fa: "Legge i permessi ZTL di Rimini e Cesena (file TARGHE_ZTL): quelli chiesti nel mese sono una spesa di DER2, nei Costi F.O. e nell'Excel di Telepass.", prima: "Usa il file aggiornato con le richieste del mese.", dove: "SITO" },
  "costi.excel.personale": { fa: "Scarica il foglio AMZ_<mese>_<anno> fatto come il tuo Stima_Costo_personale.xlsx, già compilato: persone, ore, trasferte e costi di ogni station. Lo sposti nel tuo file con «Sposta o copia».", prima: "Calcola prima i costi, con tutti i tracking del mese.", dove: "FILE" },
  "costi.gls.file": { fa: "Legge le presenze di Castel Maggiore (del mese e del mese prima) e il file CDL. Le paghe di solito si caricano in Consuntivo, che salva anche la parte GLS: qui servono se quel mese non c'è ancora.", prima: "Le presenze già caricate da qualcuno si aprono da sole, se puoi vederle. Prendi il CDL da HR.", dove: "TEMP", nota: "Se esci senza salvare i conti spariscono, i file no." },
  "costi.gls.fo": { fa: "Scarica i fogli MM_AA e MMAA_ft del file Costi F.O. GLS: tutti i costi del mese e la fattura open book.", prima: "Carica le presenze dei due mesi, il file CDL, Q8 e Telepass del mese.", dove: "FILE" },
  "costi.gls.personale": { fa: "Scarica il foglio GLS_MMM_AA fatto come il tuo Stima_Costo_personale.xlsx: persone, ore, trasferte e costi.", prima: "Carica le presenze del mese e il file CDL.", dove: "FILE" },
  "costi.gls.badgebox": { fa: "Scarica l'elenco di chi non timbra, dei giorni senza timbratura e delle ore che non tornano, da mandare al referente della station.", prima: "Carica il file Badgebox (timbrature) e le presenze dello stesso mese.", dove: "FILE" },
  "flotta.aggiorna.file": { fa: "Legge la Lista Targhe (fogli Attivi e Cessati) e le fatture dei noleggiatori (ALD, Arval, Avis, Europcar).", prima: "Prendi l'ultima Lista Targhe; le fatture servono per avere il canone fatturato.", dove: "TEMP", nota: "Finché non premi «Applica» nella pagina i mezzi non cambiano." },
  "flotta.aggiorna.anteprima": { fa: "Confronta i file con il sito e mostra cosa cambierebbe: furgoni nuovi, rientrati, cambiati, usciti, e le fatture che non tornano.", prima: "Carica almeno la Lista Targhe.", dove: "TEMP", nota: "Non cambia ancora niente." },
  "flotta.aggiorna.applica": { fa: "Aggiorna i mezzi del sito come nell'anteprima, tutti insieme, e poi controlla che torni.", prima: "Guarda l'anteprima. Se nel frattempo il sito è cambiato, ti chiede di rifarla.", dove: "SITO" },
  "telepass.storico.file": { fa: "Legge i file di Q8 e Telepass già pronti e ne prende la spesa di ogni station.", prima: "Usa i file del mese già lavorati, quelli con la colonna «STATION» su ogni riga.", dove: "TEMP", nota: "Nel sito entrano solo i mesi che scegli e salvi." },
  "telepass.storico.salva": { fa: "Salva i mesi scelti: valgono nei Rimborsi, nei Costi F.O. e nello stato del mese.", prima: "Guarda la differenza con quello che c'è già: un mese già presente si salva solo se lo scegli.", dove: "SITO" },
  "consuntivo.file": { fa: "Legge il file della contabilità (foglio SOLITO o Outsourcing) e somma ricavi e costi, di Amazon e di GLS separati, mese per mese, per tipo di costo e fornitore.", prima: "Usa il file completo dell'anno. L'anno lo prendo dal nome, ma si può correggere.", dove: "TEMP", nota: "Niente note e niente nomi di dipendenti: il sito tiene solo le somme." },
  "consuntivo.salva": { fa: "Nei mesi del file mette i costi veri della contabilità al posto delle stime: valgono in «Quanto ci resta», nel Cruscotto e nei Rimborsi. Gli altri mesi non cambiano.", prima: "Guarda le colonne \"sito\": in arancione i mesi che cambiano.", dove: "SITO" },
  "fatture.elimina-riga": { fa: "Toglie una riga dalla fattura sul sito e rifà i totali. Le righe forse doppie sono segnate con ⚠.", prima: "Controlla sul PDF che la riga sia davvero doppia; se la fattura viene da fatt_2026, togli la riga anche lì. Se ricarichi il PDF la fattura risulterà \"da sostituire\".", dove: "SITO", nota: "La riga tolta resta scritta in «Chi ha fatto cosa»." },
  "costi.gls.conto": { fa: "Salva i totali di GLS del mese: servono a «Quanto ci resta» e alla fattura open book del mese dopo.", prima: "Carica le presenze dei due mesi, il file CDL e, se ci sono, le paghe (in Consuntivo): si salva quello che vedi qui sopra.", dove: "SITO", nota: "Solo totali: nessun dato per persona." },
  "gls.password": { fa: "Copia negli appunti la password del portale GLS, senza mostrarla sullo schermo.", prima: "Poi apri il portale e incollala nel campo Password.", dove: "TEMP", nota: "Ogni copia resta scritta in «Chi ha fatto cosa»." },
  "gls.scarica": { fa: "Scrive i dati sul bollettino GLS originale e scarica il PDF.", prima: "Controlla CAP, colli e telefono del destinatario.", dove: "FILE", nota: "Il bollettino resta nello storico del sito. Mittente e destinatari restano su questo PC per la prossima volta." },
  "gls.invia": { fa: "Apre la condivisione del dispositivo con il PDF allegato; dove non c'è, scarica il PDF e apre una mail da completare.", prima: "Se si apre la mail, allega il file appena scaricato.", dove: "FILE" },
  "telefoni.file": { fa: "Legge il file Wind (le SIM e i telefoni che paghiamo) e i file delle station, e li mette insieme: le SIM per numero, i telefoni per IMEI.", prima: "Servono il file Wind del mese, quello dei PIN/PUK e gli ultimi GESTIONE_BYOD. Se hanno una password, salvali senza.", dove: "TEMP", nota: "Il sito cambia solo quando salvi, sotto l'anteprima." },
  "telefoni.salva": { fa: "Sostituisce SIM e telefoni del sito con quelli dell'anteprima, PIN e PUK compresi.", prima: "Controlla i numeri dell'anteprima: le SIM Wind che non sono nei file delle station sono quelle da cercare.", dove: "SITO", nota: "PIN e PUK si leggono solo con Mostra, e ogni lettura resta scritta in «Chi ha fatto cosa»." },
  "costi.teams": { fa: "Prepara la tabella per station con i totali e i 3 avvisi principali e la copia negli appunti.", prima: "Calcola prima i costi.", dove: "FILE", nota: "Incollala nella chat Teams." },
  "costi.consuntivo": { fa: "Legge la fattura dell'agenzia (ADIT), il Report ore lavorate di Adecco o le paghe (Costi del personale PS). Le paghe hanno dentro Amazon e GLS: restano separate.", prima: "ADIT e Report ore arrivano circa 5 settimane dopo la fine del mese, le paghe dopo il 27.", dove: "TEMP", nota: "Finché non salvi non cambia niente." },
  "costi.consuntivo.salva": { fa: "Salva il costo vero: da qui partono il confronto con la stima e le tariffe. Dalle paghe salva insieme Amazon e GLS; se una parte nel file non c'è, non si tocca.", prima: "Per le paghe controlla il mese. Se c'è già, viene sostituito.", dove: "SITO" },
  "costi.mog": { fa: "Legge il file MOG di Adecco (ADECCO_PS, foglio PS): per ogni somministrato le ore garantite del mese (monte ore) e il contratto.", prima: `Chiedi il file del mese al referente dell'agenzia: serve aggiornato (al massimo ${GIORNI_FILE_MOG} giorni).`, dove: "TEMP", nota: "Finché non salvi non cambia niente." },
  "costi.mog.salva": { fa: "Salva questo file: i controlli sul monte ore usano questo.", prima: "Controlla quante persone ha ogni station e quali percentuali sono cambiate.", dove: "SITO" },
  "costi.mog.variazione": { fa: "Aggiunge un aumento del monte ore comunicato da Adecco: vale dalla data che scrivi.", prima: "Prendi nome, nuova % e data dal PDF \"Mog_Cambio…\" o dall'Excel \"Aumenti MOG PS\".", dove: "SITO", nota: "Il monte ore del mese è la percentuale × 169 ore." },
  "costi.mog.aumenti": { fa: "Legge gli aumenti MOG dal PDF \"Mog_Cambio_Lavoratore…\" (data e % prima/dopo) e dall'Excel \"Aumenti MOG PS\" (codice fiscale): trascinali insieme, li unisce per numero di contratto.", prima: "Carica prima il file MOG del mese: serve a riconoscere i lavoratori e controllare la % \"prima\".", dove: "TEMP" },
  "costi.mog.aumenti.salva": { fa: "Salva gli aumenti letti: ognuno vale dalla sua data.", prima: "Guarda la colonna Avvisi: se c'è qualcosa in giallo controllalo sul PDF.", dove: "SITO" },
  "portali.importa": { fa: "Legge il foglio Portali (Portale, URL, Username, Password, Note) e mostra cosa cambierebbe: gli accessi si salvano solo con «Conferma e salva», con le password cifrate.", prima: "Usa il file del passaggio di consegne o un Excel con quelle colonne.", dove: "TEMP" },
  "portali.salva": { fa: "Salva il portale che stai scrivendo o cambiando. La password viene cifrata.", prima: "Per cambiarne uno che c'è già premi «Modifica» sulla sua riga; lascia la password vuota se non cambia.", dove: "SITO" },
  "costi.riconciliazione": { fa: "Salva il confronto del mese tra la stima e il costo vero.", prima: "Guarda dove si è sbagliato di più e scrivi il motivo.", dove: "SITO" },
  "costi.aggiorna": { fa: "Usa dal mese dopo i coefficienti dei dipendenti rifatti con le paghe vere.", prima: "Solo se chi segue i costi del personale ha confermato i valori nuovi.", dove: "SITO" },

  // ── Flotta e gestione
  "flotta.nuovo": { fa: "Apre la scheda per aggiungere un furgone nuovo.", prima: "Tieni a portata targa, modello, station e contratto.", dove: "SITO" },
  "flotta.filtri": { fa: "Applica i filtri all'elenco.", prima: "Scegli modello, noleggio, station e stato.", dove: "TEMP", nota: "I filtri restano nell'indirizzo della pagina." },
  "import.analizza": { fa: "Legge il file e mostra cosa verrebbe creato o cambiato, senza salvare.", prima: "Usa il modello Excel della pagina.", dove: "TEMP" },
  "import.conferma": { fa: "Salva i dati del file.", prima: "Controlla l'anteprima e gli errori di riga.", dove: "SITO" },
  "ordini.carica": { fa: "Carica il file degli ordini.", prima: "Usa il file indicato nella pagina.", dove: "SITO" },
  "utenti.crea": { fa: "Crea un utente con il ruolo scelto e una password temporanea da comunicargli.", prima: "Scegli il ruolo giusto: decide cosa vede.", dove: "SITO" },
  "officine.excel": { fa: "Scarica l'elenco officine con i filtri che vedi.", prima: "Scegli i filtri.", dove: "FILE" },
};

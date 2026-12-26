/**
 * Corso "Penali GLS e come evitarle" (docs/corsi/PROMPT_corso_penali_gls.md).
 * Fonti: contratto di appalto PUD Bologna con gli allegati, Manuale operativo GLS e le sue procedure (PO.00 Rev.65 in testa),
 * le sintesi fatte per E3 e un Report FIFO vero. I documenti restano fuori dal repo: qui ci sono solo regole, importi ed esempi,
 * senza nomi di persone, mittenti o destinatari.
 */
import type { Corso, Esercizio, Gruppo } from "@/domain/corsi/corsi";

const scelta = (domanda: string, opzioni: string[], giusta: number, perche: string): Esercizio => ({ tipo: "scelta", domanda, opzioni, giusta, perche });
const numeri = (domanda: string, campi: [string, number][], perche: string): Esercizio => ({ tipo: "numeri", domanda, campi: campi.map(([nome, valore]) => ({ nome, valore })), perche });
const g = (id: string, ...alternative: Esercizio[]): Gruppo => ({ id, alternative });
const VADEMECUM = { href: "/vademecum/21-penali-gls", label: "Istruzioni: tutte le penali GLS" };
const GLOSSARIO = { href: "/vademecum/21-penali-gls#le-parole-di-gls", label: "Le parole di GLS" };

/** € con la virgola, per i testi delle soluzioni */
const eur = (n: number) => n.toLocaleString("it-IT", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2, useGrouping: "always" });

/** Backlog post lunedì (PO.00 §7.4): 5 € per ogni spedizione oltre il 5% della media arrivi. */
const backlog = (media: number, restano: number) => Math.max(0, restano - Math.round(media * 0.05)) * 5;
/** Malus del contratto (Allegato B bis): 80% di ogni punto sotto il 92%, sul fatturato del mese. */
const malus = (fatturato: number, perf: number) => Math.round(fatturato * Math.max(0, 92 - perf) * 0.008);
/** SA10 con il metodo ricostruito su agosto: spedizioni che mancano al target × tariffa della fascia (1° giorno). */
const fasciaSa10 = (punti: number) => (punti <= 0 ? 0 : punti < 1 ? 0.1 : punti < 2 ? 0.15 : punti < 3 ? 0.2 : punti < 4 ? 0.25 : punti < 5 ? 0.5 : 1);

export const CORSO_PENALI_GLS: Corso = {
  id: "penali-gls",
  titolo: "Penali GLS e come evitarle",
  descrizione: "Quanto costano gli errori a Castel Maggiore (E3), perché arrivano, come si evitano e come si contestano: resa, FIFO, backlog, esiti, firme, servizi, giacenze, sicurezza e contratto. Con i numeri veri della sede.",
  perChi: "Il titolare e chi segue GLS in ufficio. Non serve aver fatto altri corsi.",
  lezioni: [
    {
      slug: "chi-paga", titolo: "Chi paga le sanzioni e dove si perdono i soldi", minuti: 7,
      obiettivo: "Sapere che ogni sanzione GLS la paghiamo noi, e quali voci pesano di più.",
      testo: `**La regola che sta sopra tutte.** L'Allegato A del contratto dice: *«qualsiasi sanzione emessa da tutte le Divisioni GLS/GESC e/o altre Sedi sarà riaddebitata all'Appaltatore del Servizio (pari importo)»*. Tradotto: **se GLS sanziona la sede di Castel Maggiore (E3) per il nostro lavoro, quella sanzione arriva a noi, uguale.**

**Ma solo se la colpa è nostra.** Il contratto (art. 9) precisa che rimborsiamo le sanzioni *«esclusivamente nelle ipotesi in cui le violazioni siano comminate a causa del fatto direttamente imputabili all'Appaltatore»*. È l'argomento da usare quando si contesta un addebito (lezione 13).

In più l'Allegato A ha alcune penali sue:

| Cosa | Quanto |
|---|---|
| Consegna non eseguita e non motivata | 2,58 € a spedizione |
| Spedizione non consegnata senza avviso di passaggio compilato | 2,58 € |
| Ritiro non effettuato e non motivato | 25,82 € |
| Furto o sottrazione | 1,5 volte il valore del bene |
| Incassi errati od omessi, PDX errate, FIFO, peso/volume | pari importo |

**Dove si perdono davvero i soldi.** Estratto addebiti di ottobre 2026: **10.069,25 €**.

| Voce | Importo | Peso |
|---|---|---|
| Resa mancata (SA10) | 7.377,00 € | 73% |
| Backlog post lunedì | 1.592,25 € | 16% |
| 23 casi singoli (ritiri, Express 12, ROD, NAP, furto, giacenze) | 1.100,00 € | 11% |

Due voci fanno l'89%. Tutte e due dipendono da **quante spedizioni consegniamo in tempo** e da **come registriamo quelle che restano a terra**. Per questo le prime lezioni del corso parlano di questo.

**Il rischio più grande non è ancora arrivato.** Dal 1° ottobre 2026 il contratto ha un **malus**: se la *Delivery Performance* scende sotto il 92%, si toglie una parte del fatturato del mese (lezione 12). Con le performance di ottobre e novembre (circa 85%) vale molte volte la resa mancata.

**La frase da ricordare** (dalla procedura di sede): *una sanzione si evita in due modi: consegnare in tempo e registrare il giorno stesso ogni causa che non dipende da noi. Quello che non è registrato nel sistema GLS, per GLS non è successo.*`,
      esercizi: [
        g("a", scelta("GLS sanziona la sede E3 di 125 € per un errore del nostro magazzino. Quanto paghiamo noi?", ["Niente: la sanzione è della sede GLS", "125 €: il contratto riaddebita pari importo", "La metà, 62,50 €"], 1, "Allegato A: ogni sanzione GLS/GESC o di altre sedi è riaddebitata all'appaltatore pari importo, se la violazione è imputabile a noi (art. 9)."),
          scelta("Un'altra sede GLS sanziona E3 di 25 € per un nostro NAP incompleto. Chi la paga alla fine?", ["La sede E3", "Noi, pari importo", "Nessuno, tra sedi non si paga"], 1, "Anche le sanzioni emesse da altre sedi ci sono riaddebitate pari importo (Allegato A).")),
        g("e", scelta("GLS ci riaddebita una sanzione per un errore fatto dal personale GLS della sede. Cosa dice il contratto?", ["Si paga comunque, pari importo", "Si rimborsano solo le violazioni direttamente imputabili a noi: si contesta", "Si paga la metà"], 1, "Contratto, art. 9: il rimborso delle sanzioni vale «esclusivamente» per le violazioni direttamente imputabili all'appaltatore.")),
        g("b", scelta("Nell'estratto di ottobre 2026, quale voce pesava di più?", ["I ritiri non fatti", "La resa mancata (SA10)", "I furti in distribuzione"], 1, "Resa mancata 7.377 € su 10.069,25 €: il 73% del totale.")),
        g("c", numeri("Un autista chiude 6 spedizioni come non consegnate senza un motivo e senza avviso di passaggio. Quanto vale la penale dell'Allegato A (2,58 € a spedizione)?", [["Euro", 15.48]], "6 × 2,58 € = 15,48 €. Con un esito vero e l'avviso compilato non c'era niente da pagare."),
          numeri("Un autista chiude 9 spedizioni come non consegnate senza un motivo. Quanto vale la penale dell'Allegato A (2,58 € a spedizione)?", [["Euro", 23.22]], "9 × 2,58 € = 23,22 €.")),
        g("d", scelta("Qual è il modo per non pagare una sanzione che non dipende da noi (per esempio una linea in ritardo)?", ["Spiegarlo a voce al responsabile GLS", "Registrarlo nel sistema GLS il giorno stesso, con il codice giusto e il ticket", "Aspettare l'addebito e poi contestarlo"], 1, "Quello che non è registrato nel sistema GLS, per GLS non è successo: codice giusto e ticket ServiceNow il giorno stesso.")),
      ],
      approfondisci: [VADEMECUM],
    },
    {
      slug: "i-codici", titolo: "La colpa la decidono due codici", minuti: 9,
      obiettivo: "Usare il codice magazzino e la PDX giusti quando la merce resta a terra.",
      testo: `Ogni spedizione non consegnata porta **due informazioni** nel sistema GLS. Se una delle due è sbagliata, GLS legge il problema come **colpa nostra**.

- **PDX** = l'*esito* della spedizione, scritto dall'autista sul palmare (o dal magazzino). Dice cosa è successo. Sono circa 60 (elenco ALL.47).
- **Codice magazzino (9xxx)** = l'"autista finto" a cui si assegna la merce che **resta in sede**. Dice perché non è uscita (elenco ALL.12).

**Merce rimasta in sede: quale codice**

| Codice | Vuol dire | Quando | Effetto |
|---|---|---|---|
| **9010** | Ritardi linea | La linea è arrivata tardi | Causa esterna. Con **PDX 17** e ticket |
| **9067** | Chiusura esercizio | Il **destinatario** (negozio, azienda) è chiuso per festa patronale, ponte o orario ridotto | Non conta: riconsegna alla riapertura |
| **9009** | Prenotazione / concordata | Consegna su appuntamento | Fuori dal FIFO |
| **9001** | Fermo deposito | Il cliente ritira in sede | Fuori dal FIFO |
| **9002** | Non in consegna | Mancano autisti, furgoni, spazio: **colpa nostra** | Conta per resa, FIFO e backlog |
| **0** | Non esiste | Mai | GLS lo tratta come arretrato nostro |

**Attenzione al Punto A (E301).** Nei report di E3 la maggior parte delle spedizioni è intestata a **E301**, che per GLS è un *Punto* della sede e ha i suoi codici, con la stessa regola: **9110** ritardo linea, **9167** chiusura, **9109** concordata, **9101** fermo deposito, **9102** non in consegna (ALL.12). Nel Report FIFO del 17/03 le spedizioni ferme erano su 9102.

**Le PDX più usate**

| PDX | Vuol dire | Pesa su di noi? |
|---|---|---|
| 17 | Ritardo linea, oltre la tolleranza (per E3 **45 minuti**) | No, se insieme a 9010 |
| 19 | Problemi in distribuzione (incidente, guasto) | No, se c'è il ticket a OPS |
| 28 | Non in consegna (merce ferma, con 9002) | Sì |
| 67 | Destinatario chiuso per festa, ponte, orario ridotto (con 9067) | No |
| 1 / 7 | Assente al 1° / 2° passaggio | No, se vero e con avviso |
| 6 / 8 | Chiuso per ferie / per turno | No, se vero |
| 4 | Rifiutato | No |
| 68 | Indirizzo errato o sconosciuto | No |
| 77 | Non consegnata | **Sì**: senza motivo è colpa nostra |

**Esempio vero.** Il 27 e 28 agosto 2026 la linea è arrivata in ritardo, con un picco di arrivi. **2.944 spedizioni** sono state messe su **9002**: per GLS era colpa nostra. Costo: circa **2.400 € di resa mancata in più**. Con **9010 + PDX 17** e il ticket, quelle spedizioni non contavano.

**Altro errore visto:** da fine ottobre la merce rimasta in sede finiva sul codice autista **0**, che nell'elenco GLS non esiste. Va su 9002 se è colpa nostra, su 9010 se è la linea.`,
      esercizi: [
        g("a", scelta("L'ultima linea arriva con 70 minuti di ritardo e 300 spedizioni non escono. Che codici usi?", ["9002 e PDX 28", "9010 e PDX 17, più il ticket ServiceNow", "Codice 0, poi si vede"], 1, "Ritardo linea = 9010 + PDX 17 (ALL.12 e ALL.47), e ticket ServiceNow per farlo togliere dal calcolo."),
          scelta("L'ultima linea, prevista alle 7:00, arriva alle 8:05 e una parte del giro salta. Su quale codice magazzino va la merce che resta?", ["9010", "9002", "9067"], 0, "65 minuti, oltre la tolleranza di 45 minuti per una linea prevista entro le 7:30: 9010 con PDX 17.")),
        g("b", scelta("Oggi mancano due autisti e 180 spedizioni restano in sede. Che codice?", ["9010", "9002 con PDX 28", "9067"], 1, "Mancano autisti: è colpa nostra. 9002 è il codice onesto; il ritardo linea qui non c'entra."),
          scelta("Un furgone è in officina e 90 spedizioni restano in sede. Che codice?", ["9002 con PDX 28", "9010 con PDX 17", "9001"], 0, "Manca un furgone: causa nostra, 9002 con PDX 28.")),
        g("c", scelta("Un'azienda destinataria è chiusa per la festa del patrono. Cosa si usa per le sue spedizioni?", ["9002 e PDX 28", "9067 e PDX 67", "PDX 77"], 1, "IO.17: il 67 «chiusura esercizio» si usa quando l'esercizio del destinatario è chiuso per festa patronale, ponte o orario ridotto.")),
        g("d", scelta("Un autista chiude una spedizione con PDX 77 senza dire perché. Come la legge GLS?", ["Come colpa del destinatario", "Come colpa nostra", "Non la conta"], 1, "77 senza un motivo vale come colpa nostra: ogni 77 si chiede all'autista la sera.")),
        g("f", scelta("Una linea arriva in ritardo e la merce del Punto A (E301) non esce. Su quale codice va?", ["9110, il ritardo linea del Punto A", "9102", "9010 per forza"], 0, "ALL.12: il Punto A ha i suoi codici; 9110 è il ritardo linea, come 9010 per la sede.")),
        g("e", scelta("Perché il codice 0 non va mai usato?", ["Perché costa 25 €", "Perché non esiste nell'ALL.12 e GLS lo tratta come arretrato nostro", "Perché blocca il palmare"], 1, "Il codice autista 0 non è tra i codici GLS: la merce risulta arretrato nostro senza nessuna giustificazione.")),
      ],
      approfondisci: [VADEMECUM, GLOSSARIO],
    },
    {
      slug: "resa-mancata", titolo: "La resa mancata (SA10): la voce più cara", minuti: 10,
      obiettivo: "Capire come si calcola la resa mancata e quanto vale ogni punto.",
      testo: `**Resa Inbound** = quante spedizioni arrivate in sede sono **consegnate nei tempi**, in percentuale. GLS la misura ogni mese (file **MRS**, *RESA_Performance*) e la confronta con il **target della sede**.

> Resa = consegnate nei tempi ÷ arrivate

**La sanzione (PO.00 §7.2).** Se la resa del mese è sotto il target, si paga per **ogni spedizione consegnata oltre i termini**, con una tariffa che cresce con la distanza dal target:

| Sotto il target di… | 1° giorno | 2° giorno | 3° giorno |
|---|---|---|---|
| meno di 1 punto | 0,10 € | 0,15 € | 0,20 € |
| 1–2 punti | 0,15 € | 0,20 € | 0,30 € |
| 2–3 punti | 0,20 € | 0,25 € | 0,35 € |
| 3–4 punti | 0,25 € | 0,50 € | 0,75 € |
| 4–5 punti | 0,50 € | 1,00 € | 2,00 € |
| 5 punti o più | **1,00 €** | 2,00 € | 3,00 € |

**Quanto è il target?** La PO.00 dice solo che lo decide GLS per ogni sede. Per E3 GLS ha detto **94%**, ma **a voce** il 3/12/2026: va fatto scrivere.

**Esempio vero: agosto 2026**

1. Arrivate 46.598; consegnate nei tempi 36.382 → resa **78,1%**.
2. Sotto il target: 94 − 78,1 = **15,9 punti** → fascia "5 o più" → **1 € a spedizione**.
3. Spedizioni che mancavano per arrivare al 94%: 94% × 46.598 − 36.382 = **7.420**.
4. Calcolo: 7.420 × 1 € = **7.420 €**. Addebitato da GLS: **7.377 €**. Il metodo torna.

Il mandato arriva circa **due mesi dopo** (agosto → ottobre).

**Il salto da evitare.** Con 95.000 arrivi: resa 86% → **7.600 €**; 89% → 4.750 €; **90% → 1.900 €** (la tariffa scende a 0,50 €); 92% → 380 €; 94% → 0. **Ogni punto sotto il 89% costa circa 950 €**, e passare da 89% a 90% ne fa risparmiare quasi 3.000.

**Come si evita**
- Ogni lunedì si guarda la resa della settimana prima: sotto l'89% si cercano le **zone peggiori** (report Analisi Sede) e si interviene lì.
- La merce a terra sul **codice giusto** (lezione 2): una linea in ritardo su 9002 abbassa la resa per colpa nostra.
- Gli eventi esterni (sciopero, neve, linea) con il **ticket ServiceNow** il giorno stesso: solo così GLS li toglie dal calcolo.`,
      esercizi: [
        g("a", numeri("Arrivate 50.000, consegnate nei tempi 44.000. Qual è la resa in percentuale?", [["Resa %", 88]], "44.000 ÷ 50.000 = 0,88 → 88%."),
          numeri("Arrivate 80.000, consegnate nei tempi 72.000. Qual è la resa in percentuale?", [["Resa %", 90]], "72.000 ÷ 80.000 = 0,90 → 90%."),
          numeri("Arrivate 60.000, consegnate nei tempi 51.600. Qual è la resa in percentuale?", [["Resa %", 86]], "51.600 ÷ 60.000 = 0,86 → 86%.")),
        g("b", numeri(`Target 94%. Arrivate 50.000, consegnate nei tempi 44.000 (resa 88%). Quante spedizioni mancano al target, e quanto vale la SA10 alla tariffa di 1 €?`, [["Spedizioni", 3000], ["Euro", 3000]], `94% × 50.000 = 47.000; 47.000 − 44.000 = 3.000. Sei punti sotto: fascia da ${eur(fasciaSa10(6))} €, quindi 3.000 €.`),
          numeri(`Target 94%. Arrivate 80.000, consegnate nei tempi 70.400 (resa 88%). Quante spedizioni mancano al target, e quanto vale la SA10 alla tariffa di 1 €?`, [["Spedizioni", 4800], ["Euro", 4800]], "94% × 80.000 = 75.200; 75.200 − 70.400 = 4.800, a 1 € = 4.800 €.")),
        g("c", scelta("La resa è al 90,5%, target 94%. In che fascia siamo?", ["Meno di 1 punto", "3–4 punti: 0,25 € il primo giorno", "5 o più: 1 €"], 1, "94 − 90,5 = 3,5 punti: fascia 3–4, 0,25 € a spedizione il primo giorno."),
          scelta("La resa è all'88,5%, target 94%. In che fascia siamo?", ["4–5 punti: 0,50 €", "5 o più: 1 €", "2–3 punti: 0,20 €"], 1, "94 − 88,5 = 5,5 punti: fascia 5 o più, 1 € a spedizione.")),
        g("d", scelta("Il target del 94% è scritto nel contratto?", ["Sì, nell'Allegato A", "No: GLS l'ha detto a voce, va fatto confermare per scritto", "Sì, nella PO.00"], 1, "La PO.00 dice solo che il target lo decide GLS per ogni sede. Il 94% è stato detto a voce il 3/12/2026.")),
      ],
      approfondisci: [VADEMECUM],
    },
    {
      slug: "fifo", titolo: "FIFO: prima il vecchio", minuti: 9,
      obiettivo: "Leggere il Report FIFO e caricare per prime le spedizioni che stanno per costare.",
      testo: `**FIFO** vuol dire *first in, first out*: **la spedizione arrivata prima esce prima**. GLS sanziona le spedizioni che restano in sede troppi giorni dopo la data prevista di consegna.

**Quanto costa** (Report FIFO, legenda; PO.00 §7.3). Si contano i **giorni netti di ritardo**: giorni lavorativi tra la data prevista di consegna e l'ultimo esito.

| Località | 5 € quando il ritardo è di… | 2,50 € quando è di… |
|---|---|---|
| a 24 ore (quasi tutte le nostre) | **3 giorni** | più di 3 |
| a 48 ore | 4 giorni | più di 4 |
| a 72 ore | 5 giorni | più di 5 |

Anche le **giacenze** entrano nel FIFO: quella **svincolata** e non rimessa in consegna (*FIFO-GIAC SVINCOLATA*) e quella **scaduta** e mai svincolata (*FIFO-GIAC SCADUTA*) valgono **2,50 €** (importo dei report, non scritto nelle procedure). Nel report vero si vede la differenza: la giacenza svincolata con un **tentativo** di consegna (esito 1 o 5) non paga; quella lasciata ferma (esito 22, 28 o 66) sì.

**Il Report FIFO.** Arriva ogni giorno. La colonna da guardare è **FIFO ALERT**: **«SI» = spedizione già sanzionata o che il giorno dopo può costare**. La colonna *Tipologia Arretrato* dice in che caso è; quelle che costano sono **FIFO-NON CONSEGNATA** e **FIFO-GIAC SVINCOLATA / SCADUTA**. Le altre (*NON FIFO-…*) non costano ancora, ma sono in coda.

**Esempio vero: il report del 17/03/2026.** 3.666 righe, ma **solo 14 sanzionate, per 47,50 €**:

| Caso | Spedizioni | Euro |
|---|---|---|
| Non consegnate al 3° giorno di ritardo | 5 | 5 € l'una = 25 € |
| Non consegnate da 8, 10 e 13 giorni (ferme al GLS Point o rientrate) | 4 | 2,50 € l'una = 10 € |
| Giacenze svincolate non riconsegnate | 5 | 2,50 € l'una = 12,50 € |

Tre delle cinque al 3° giorno erano **ferme in magazzino su 9002** (PDX 28): bastava caricarle per prime il giorno prima, quando avevano già **FIFO ALERT = SI**.

Quel giorno le spedizioni con FIFO ALERT = SI erano **121**: le 14 già sanzionate più quelle a rischio per il giorno dopo. Pochi euro al giorno, ma **ogni giorno**: nei report di agosto e settembre la FIFO teorica è stata di 1.990 € e 1.640 € al mese. Anche i pacchi lasciati al **GLS Point** che rientrano continuano a contare i giorni.

*Da chiarire con GLS:* nel report le righe sono intestate in parte a **E3** e in parte a **E301**; il foglio Totali conta solo le 6 di E3 (25 €).

**Come si evita (regola d'oro 1)**
1. **Ogni mattina** si apre il Report FIFO, filtro **FIFO ALERT = SI**.
2. Quelle spedizioni vanno **in testa al carico**, con una lista a ogni autista.
3. I colli fermi si segnano con una **X per ogni giorno** di attesa; con 2 X vanno nell'**area FIFO**.
4. Le giacenze svincolate si rimettono in consegna **il giorno dopo** lo svincolo.
5. La sera si controlla che le spedizioni della lista siano state consegnate.`,
      esercizi: [
        g("a", scelta("Nel Report FIFO una spedizione ha FIFO ALERT = SI. Cosa vuol dire?", ["Che è già stata consegnata", "Che è già sanzionata o che domani può costare: va caricata per prima", "Che è una giacenza"], 1, "Release del Report FIFO: filtrando su SI si vedono le spedizioni già sanzionate e quelle che potrebbero esserlo il giorno dopo.")),
        g("b", numeri("Località a 24 ore. Domani 8 spedizioni arrivano al 3° giorno netto di ritardo e 6 sono già oltre. Quanto costano domani in FIFO?", [["Euro", 55]], "8 × 5 € + 6 × 2,50 € = 40 + 15 = 55 €."),
          numeri("Località a 24 ore. Domani 12 spedizioni arrivano al 3° giorno netto di ritardo e 4 sono già oltre. Quanto costano domani in FIFO?", [["Euro", 70]], "12 × 5 € + 4 × 2,50 € = 60 + 10 = 70 €.")),
        g("c", scelta("Una spedizione per una località servita in 48 ore: a quanti giorni netti di ritardo scatta la sanzione da 5 €?", ["3", "4", "5"], 1, "Località a 48 ore: 5 € a 4 giorni netti, poi 2,50 €."),
          scelta("Una spedizione per una località servita in 24 ore: a quanti giorni netti di ritardo scatta la sanzione da 5 €?", ["2", "3", "4"], 1, "Località a 24 ore: 5 € a 3 giorni netti, poi 2,50 €.")),
        g("d", scelta("Il cliente svincola una giacenza lunedì. Quando va rimessa in consegna?", ["Martedì, il giorno dopo", "Entro la settimana", "Quando passa l'autista di zona"], 0, "La giacenza svincolata va in consegna il giorno dopo: se resta ferma entra nel FIFO (FIFO-GIAC SVINCOLATA).")),
      ],
      approfondisci: [VADEMECUM],
    },
    {
      slug: "backlog", titolo: "Il backlog del lunedì", minuti: 7,
      obiettivo: "Sapere come si calcola la sanzione backlog e come si azzera con il recupero del weekend.",
      testo: `Il **backlog** è l'arretrato: le spedizioni che dovevano essere consegnate e sono ancora in sede.

**La regola (PO.00 §7.4).** GLS guarda l'arretrato del **venerdì sera** e quanto ne resta **lunedì**. L'arretrato *netto* si confronta con la **media dei volumi in arrivo della settimana**:
- la parte **oltre il 5%** di quella media costa **5 € a spedizione**;
- la sanzione si **azzera** se tra **sabato, domenica e lunedì** si consegna **almeno il 155%** della media.

Non contano nell'arretrato: le mancanze del venerdì arrivate sabato, le giacenze, i resi, i fermi deposito, le consegne prenotate per giorni dopo, le spedizioni a 48 e 72 ore non ancora in ritardo.

**Esempio.** Media di 4.500 arrivi al giorno. Soglia: 5% = **225**. Lunedì sera restano **252** spedizioni: 252 − 225 = **27** oltre soglia → 27 × 5 € = **135 €**.
Per azzerare tutto bastava consegnare tra sabato e lunedì almeno 155% × 4.500 = **6.975** spedizioni.

**Esempio vero.** Il backlog di agosto 2026 è stato addebitato **1.592,25 €** (nel mandato di ottobre): 16% dell'estratto.

**Attenzione:** la PO.00 dice "media dei volumi in arrivo della settimana". Che sia la **media al giorno** è la nostra lettura: va confermato con GLS.

**Come si evita: il piano del venerdì**
1. **Venerdì pomeriggio** si conta l'arretrato in sede e si calcola il 5% della media.
2. Se lo supera, si pianificano **autisti e furgoni per sabato e lunedì**.
3. **Lunedì sera** si controlla che l'arretrato sia sotto soglia.
4. Ogni sera l'arretrato resta **in ribalta per zona**, segnato con le X, pronto per la prima wave.`,
      esercizi: [
        g("a", numeri("Media arrivi 5.000 al giorno. Lunedì sera restano 310 spedizioni in arretrato netto. Quanto vale la sanzione backlog?", [["Euro", backlog(5000, 310)]], "Soglia 5% × 5.000 = 250. Oltre soglia 310 − 250 = 60 → 60 × 5 € = 300 €."),
          numeri("Media arrivi 4.000 al giorno. Lunedì sera restano 260 spedizioni in arretrato netto. Quanto vale la sanzione backlog?", [["Euro", backlog(4000, 260)]], "Soglia 5% × 4.000 = 200. Oltre soglia 60 → 60 × 5 € = 300 €."),
          numeri("Media arrivi 4.600 al giorno. Lunedì sera restano 200 spedizioni in arretrato netto. Quanto vale la sanzione backlog?", [["Euro", backlog(4600, 200)]], "Soglia 5% × 4.600 = 230: 200 è sotto soglia, la sanzione è 0 €.")),
        g("b", numeri("Media arrivi 4.000 al giorno. Quante spedizioni bisogna consegnare tra sabato e lunedì per azzerare la sanzione?", [["Spedizioni", 6200]], "155% × 4.000 = 6.200."),
          numeri("Media arrivi 5.200 al giorno. Quante spedizioni bisogna consegnare tra sabato e lunedì per azzerare la sanzione?", [["Spedizioni", 8060]], "155% × 5.200 = 8.060.")),
        g("c", scelta("Quale di queste spedizioni NON conta nell'arretrato netto del lunedì?", ["Una spedizione su 9002 dal giovedì", "Una giacenza aperta", "Una spedizione rimasta a terra venerdì per mancanza di furgoni"], 1, "Giacenze, resi, fermi deposito e consegne prenotate sono esclusi dall'arretrato netto (PO.00 §7.4).")),
        g("d", scelta("Quando si fa il piano di recupero del backlog?", ["Lunedì mattina", "Venerdì pomeriggio", "A fine mese"], 1, "Venerdì pomeriggio si conta l'arretrato e si pianificano autisti e furgoni per sabato e lunedì.")),
      ],
      approfondisci: [VADEMECUM],
    },
    {
      slug: "esiti-sera", titolo: "La sera: nessuna spedizione senza esito", minuti: 8,
      obiettivo: "Chiudere la giornata con un esito vero per ogni spedizione, senza le sanzioni sulle PDX.",
      testo: `Ogni spedizione **arrivata in sede** deve avere **ogni giorno un esito** (la PDX), anche quella rimasta in magazzino. GLS controlla ogni giorno e **ricontrolla dopo 5 giorni** (PO.08). È la sanzione più facile da prendere e da evitare.

| Codice | Cosa | Quanto |
|---|---|---|
| **SA02** | PDX senza esito o non aggiornata | **25 € al giorno**, a spedizione |
| OP01 | PDX non conforme o non aggiornata (da pratica) | 25 € al giorno, fino a 250 € |
| SA09 | PDX incompleta, con una sigla o con il nome di battesimo al posto del nome | 25 € |
| SA15 | Uso improprio della PDX per la resa | 15 € |
| SQ08 | Informazioni al cliente non vere (data per consegnata, orario falso) | 100 € |
| VI06 | Tentata frode (orario falso, dichiarazione falsa) | 300 € |
| Allegato A | Non consegnata senza avviso di passaggio compilato | 2,58 € |

**Esempio.** Una sera 40 spedizioni restano senza esito perché un autista rientra tardi e nessuno controlla. Il giorno dopo: 40 × 25 € = **1.000 €**. Se restano così due giorni, **2.000 €**.

**La PDX deve dire il vero.** *Assente* (PDX 1) solo se l'autista è passato e ha lasciato l'**avviso di passaggio** (MOD.48: l'etichetta compilata in ogni parte, attaccata in vista sulla porta o sulla cassetta della posta); *chiuso per ferie* (6) o *per turno* (8) solo se lo è. Un "assente" falso, se il cliente reclama, diventa **SQ08 (100 €)** e, se c'è dolo, **VI06 (300 €)**.

**La firma sul palmare.** Nome e cognome di chi ritira. Non valgono una **sigla**, «**illeggibile**», il **solo nome** o un **nome incompleto** (PO.08 §5.1.5): altrimenti **SA09**.

**Il 77.** «Spedizione non consegnata» senza motivo vale come colpa nostra. Ogni autista con un 77 si **intervista la sera**: perché, e cosa si fa domani.

**Come si evita: il punto di blocco delle 20:00**
- Alle **20:00** nessuna PDX senza esito. Prima di trasmettere i BRO si lancia il **«Controllo PDX serale»**, prima per ogni autista e poi per tutte le spedizioni, e la stampa **si conserva**: è la prova con cui GLS **storna** le sanzioni sulle PDX anomale (PO.08 §5.2).
- Al rientro, per ogni non consegnata: motivo, codice coerente, avviso lasciato.
- Nel Check della sera si scrive **quante PDX erano senza esito alle 20**: l'obiettivo è zero.`,
      esercizi: [
        g("a", numeri("Una sera restano 30 spedizioni senza esito e nessuno se ne accorge per 2 giorni. Quanto vale la SA02 (25 € al giorno a spedizione)?", [["Euro", 1500]], "30 × 25 € × 2 giorni = 1.500 €."),
          numeri("Una sera restano 12 spedizioni senza esito e nessuno se ne accorge per 3 giorni. Quanto vale la SA02 (25 € al giorno a spedizione)?", [["Euro", 900]], "12 × 25 € × 3 giorni = 900 €.")),
        g("b", scelta("Sul palmare l'autista scrive come firmatario «Giulia». Che sanzione rischia?", ["Nessuna", "SA09, 25 €: PDX con nome di battesimo", "OP16, 100 €"], 1, "SA09: PDX incompleta, con sigla o nome di battesimo.")),
        g("c", scelta("L'autista non passa da un cliente ma lo segna «assente». Il cliente reclama. Cosa rischiamo?", ["Niente, è la parola dell'autista contro quella del cliente", "SQ08 (100 €), informazione falsa al cliente, e VI06 (300 €) se c'è dolo", "Solo 2,58 €"], 1, "Un esito falso è un'informazione non vera al cliente (SQ08) e può essere tentata frode (VI06).")),
        g("e", scelta("Arriva una sanzione per PDX senza esito, ma la sera tutte le spedizioni erano esitate. Cosa serve per farla stornare?", ["Niente: basta dirlo", "La stampa del «Controllo PDX serale» di quel giorno, conservata", "Una dichiarazione dell'autista"], 1, "PO.08 §5.2: GLS storna le PDX anomale alle sedi che mandano la stampa del controllo serale senza spedizioni senza esito.")),
        g("d", scelta("A che ora la procedura vuole zero PDX senza esito?", ["Alle 13:00", "Alle 20:00", "A mezzanotte"], 1, "Punto di blocco G6 delle 20:00: esiti chiusi, incassi quadrati, giacenze aperte, 77 intervistati.")),
      ],
      approfondisci: [VADEMECUM],
    },
    {
      slug: "firme-consegne", titolo: "Firma vera, posto vero", minuti: 8,
      obiettivo: "Sapere cosa rende valida una consegna e cosa fare se il cliente la contesta.",
      testo: `La **PDC** è la *prova di consegna*: la firma del destinatario (sul palmare o su carta). Se manca, o se la consegna è fatta nel posto sbagliato, la spedizione si paga **per intero**.

| Codice | Cosa | Quanto |
|---|---|---|
| **OP04** | Manca la PDC, PDC senza firma o non conforme | **100 € + valore della merce** |
| **OP16** | Consegna in un luogo o a una persona diversi da quelli della bolla | **100 € + valore della merce** |
| **OP32** | Intervento di GLS su un disconoscimento di firma | **150 €** |
| VI10 | PDC non conformi trovate in un controllo a campione | 50–250 € secondo la % |
| OS02 | PDC non mandata entro 24 ore dalla richiesta di un'altra sede | 5 € al giorno |

**I 100 metri.** Ogni esito ha la posizione GPS del palmare. Quando un cliente **disconosce la firma**, GLS guarda dove è stata esitata la consegna: se è **oltre 100 metri dall'indirizzo**, scatta **OP16** (consegna in un luogo diverso) oltre alla controversia (PS.08 §5.3.8–5.3.9).

**Esempio.** Un autista lascia un pacco da 180 € al bar sotto casa del cliente, senza autorizzazione, e firma per lui. Il cliente dice di non averlo mai ricevuto. Costo: OP16 **100 €** + **180 €** di merce + OP32 **150 €** se il cliente disconosce la firma = **430 €** per un pacco.

**Se un cliente contesta la firma: 5 giorni.** Dall'apertura del reclamo la sede che ha consegnato ha **5 giorni** per portare una **nuova PDC firmata** dal destinatario o una **sua dichiarazione** di aver ricevuto la merce. Dopo, l'altra sede si riprende il valore della merce. Se la lite sale agli uffici direzionali, chi perde paga **150 €** (PS.08 §5.3.4 e §5.3.10).

**Come si evita**
- **Firma vera** del destinatario o di chi è autorizzato a ritirare, nome e cognome leggibili.
- **Posto vero**: consegna all'indirizzo della bolla. La **portineria** solo se il mittente lo chiede nelle note; il **luogo sicuro** (con la foto dei colli) o il vicino solo se il destinatario li ha scelti con la Flex Delivery (PO.07, IO.42).
- La sera si controllano le firme e le PDC pubblicate (punto di blocco delle 20:00).
- Una richiesta di PDC da un'altra sede si evade **entro 24 ore**.`,
      esercizi: [
        g("a", numeri("Consegna senza PDC di un pacco che vale 90 €. Quanto rischiamo con OP04 (100 € più quanto vale la merce)?", [["Euro", 190]], "100 € + 90 € = 190 €."),
          numeri("Consegna a un vicino non autorizzato di un pacco da 240 €, che il cliente non riceve. Quanto rischiamo con OP16 (100 € più quanto vale la merce)?", [["Euro", 340]], "100 € + 240 € = 340 €.")),
        g("b", scelta("Un cliente disconosce la firma. Il palmare ha esitato la consegna a 350 metri dall'indirizzo. Cosa succede?", ["Niente, conta la firma", "GLS applica OP16 (100 € più la merce): oltre 100 metri è consegna in un luogo diverso", "Si chiude con un'avvertenza"], 1, "PS.08 §5.3.9: con le coordinate oltre 100 m dall'indirizzo, OPS applica OP16.")),
        g("c", scelta("Un cliente dice che la firma non è sua. Quanto tempo abbiamo per portare la prova?", ["24 ore", "5 giorni dall'apertura del reclamo", "30 giorni"], 1, "PS.08 §5.3.4: 5 giorni per una nuova PDC firmata o una dichiarazione del destinatario.")),
        g("d", scelta("Quanto costa l'intervento di GLS su un disconoscimento di firma (OP32)?", ["25 €", "150 €", "500 €"], 1, "OP32 – Intervento OPS/RAE su disconoscimenti firma: 150 €.")),
      ],
      approfondisci: [VADEMECUM],
    },
    {
      slug: "servizi-ritiri", titolo: "Servizi a tempo e ritiri: si vedono prima di partire", minuti: 10,
      obiettivo: "Riconoscere i servizi aggiuntivi e i ritiri che costano se saltano, e controllarli durante il giro.",
      testo: `Alcune spedizioni hanno un **servizio aggiuntivo** pagato dal cliente (procedura IO.42). Se il servizio salta, il cliente non lo paga e la sede prende la sanzione.

| Servizio | Cosa fa l'autista | Errore tipico | Costo |
|---|---|---|---|
| **Express 12** | Consegna **entro le 12:00** | Consegna alle 12:40 | **SA13**: entro 5 minuti niente, 6–30 min **15 €**, oltre o non fatto **30 €** |
| **Document Return / E-ROD** | Fa firmare (e timbrare) il documento e lo riporta | Busta vuota, documento senza firma | SA13 15 €; **OP26 250 €** se non sistemato in 2 giorni |
| **Exchange** | Consegna **solo se** la merce da ritirare è pronta, e la ritira subito | Consegna e "il reso lo passo a prendere domani" | **OS07 100 €** |
| **Timbro** | Firma **e** timbro; senza timbro non consegna | Consegna con la sola firma | OP24 15 €, poi OP04 100 € |
| **Preavviso telefonico** | Telefona prima e tenta comunque | Non telefona, o non ci va perché "non risponde" | OP23 5 € |
| **Ident PIN** | Fa digitare il PIN; senza PIN non consegna | Consegna "sulla fiducia" | Responsabilità sulla merce |
| **Flex Delivery** | Rispetta la scelta del cliente (data, punto di ritiro, vicino) | Lascia al vicino senza che sia scelto | OP16 100 € + valore |

Se un servizio non si può fare, la sede lo comunica **entro le 20:00** del giorno prima: non farlo e non dirlo è **OP18 (250 €)**, dirlo in tempo è comunque **OP19 (125 €)** più i costi.

**I ritiri: quanto costano** (PO.00 §6.2 e Allegato A)

| Cosa succede | Quanto |
|---|---|
| Ritiro **non gestito**: nessuno ci va, o Exchange consegnato senza ritirare | **OS07 100 €** + **25,82 €** del contratto se non motivato = **125,82 €** |
| Ritiro fatto ma **senza esito** o con il **codice sbagliato** | OS03 15 € |
| Codice 5 dato **oltre un'ora**, codice 14 **senza ServiceNow**, codice 6 su un ritiro ritrasmesso | 25 €, 15 €, 15 € |
| Indicazioni della richiesta di ritiro non rispettate | OS14 25 € |
| **NAP** (*Nulla Al Passaggio*: la prova che siamo passati, con nome, cognome e firma della persona contattata) incompleto o senza firma leggibile | OS08 25 € |

I 100 € sono la sanzione GLS (riaddebitata pari importo), i 25,82 € la penale del contratto: per un ritiro dimenticato si pagano tutte e due. Se il cliente è assente si lascia anche l'**avviso di passaggio** (MOD.48) **con l'orario**.

**Esempio vero: ottobre 2026.** 4 ritiri non fatti, 5 Express 12 e 8 ROD/E-ROD sono costati **670 €**.

**Come si evita (punti di blocco G3 e G5)**
- **Prima di partire**: elenco dei servizi del giorno, servizi a tempo **sul primo giro**, documenti in mano a ogni autista.
- **Express 12**: controllo con gli autisti alle **10:30** e alle **11:30**.
- **Ritiri**: assegnati **entro le 13:00**, ricontrollati alle **15:00** e alle **17:00**; quelli aperti si riassegnano.
- **Exchange**: merce da ritirare non pronta → niente consegna, **PDX 72**.

**Attenzione ai codici 34 e 35.** Come PDX vogliono dire *consegna differita* e *affidata a corrispondente* e valgono solo per le località autorizzate: **E3 non è negli elenchi**. Non usarle.`,
      esercizi: [
        g("a", numeri("Tre Express 12 consegnati alle 12:20, alle 12:45 e alle 12:04. Quanto vale la SA13 in totale?", [["Euro", 45]], "12:04 = entro 5 minuti, niente; 12:20 = 15 €; 12:45 = oltre 30 minuti, 30 €. Totale 45 €."),
          numeri("Tre Express 12 consegnati alle 12:10, alle 12:31 e alle 13:05. Quanto vale la SA13 in totale?", [["Euro", 75]], "12:10 = 15 €; 12:31 = oltre 30 minuti, 30 €; 13:05 = 30 €. Totale 75 €.")),
        g("b", scelta("Exchange: il cliente apre la porta ma il pacco da rendere non è pronto. Cosa fa l'autista?", ["Consegna e torna domani per il reso", "Non consegna e chiude con PDX 72", "Consegna e chiude con PDX 77"], 1, "IO.42: se la merce di scambio non è pronta niente consegna, PDX 72. Consegnare senza ritirare è OS07, 100 €.")),
        g("c", scelta("Servizio Timbro: il destinatario firma ma non ha il timbro. Cosa fa l'autista?", ["Consegna con la sola firma", "Non consegna: senza timbro la consegna non si fa", "Consegna e mette una sigla"], 1, "IO.42: senza timbro non si consegna. Altrimenti OP24 15 € e, se il timbro non si recupera in 5 giorni, OP04 100 €.")),
        g("e", numeri("Tre ritiri del giorno non vengono fatti da nessuno, senza motivo. Quanto costano tra sanzione GLS (OS07, 100 €) e penale del contratto (25,82 €)?", [["Euro", 377.46]], "3 × (100 € + 25,82 €) = 377,46 €."),
          numeri("Due ritiri del giorno non vengono fatti da nessuno, senza motivo. Quanto costano tra sanzione GLS (OS07, 100 €) e penale del contratto (25,82 €)?", [["Euro", 251.64]], "2 × (100 € + 25,82 €) = 251,64 €.")),
        g("d", scelta("A che ora i ritiri del giorno devono essere già assegnati agli autisti?", ["Entro le 13:00", "Entro le 17:00", "Entro le 20:00"], 0, "Punto di blocco G5: ritiri assegnati entro le 13:00, poi controllo alle 15:00 e alle 17:00.")),
      ],
      approfondisci: [VADEMECUM],
    },
    {
      slug: "giacenze-incassi", titolo: "Giacenze e contrassegni", minuti: 9,
      obiettivo: "Gestire giacenze e incassi nei tempi, senza sanzioni e senza perdere soldi.",
      testo: `**La giacenza** è una spedizione che non si può consegnare (assente al 2° passaggio, rifiutata, indirizzo errato, chiuso per ferie…) e resta in sede in attesa delle istruzioni del mittente (procedura PO.11).

| Regola | Se non la rispetti |
|---|---|
| La giacenza si **apre la sera stessa** sui codici che la prevedono, con la **motivazione giusta** (es. "civico errato", non solo "sconosciuto") | **OS01 25 €**; motivazione mancante SA09 25 € |
| Massimo **2 giacenze** per spedizione, **1** se c'è il contrassegno | Reso al mittente |
| Gli **svincoli** arrivati **entro le 18:00** si lavorano **in giornata** (resi e inoltri compresi) | **SA03**: 5 € la prima volta, poi 2,50 € (oltre lo 0,5% degli arrivi del mese, l'1,5% a dicembre) |
| La giacenza svincolata si rimette in consegna **il giorno dopo** | FIFO giacenza 2,50 € |
| "Chiuso per ferie": si riconsegna **alla riapertura**, senza aspettare lo svincolo | SA03 |
| Custodia: **10 giorni lavorativi**, poi reso "scaduti termini" | SA03, FIFO giacenza scaduta |

**I contrassegni (C/A).** Il destinatario paga alla consegna (procedura PO.10).
- Si incassa **prima** di consegnare, nel modo scritto sulla spedizione. Contanti: niente per importi da **5.000 €** in su.
- L'**assegno** si accetta solo se: intestato al mittente, **non trasferibile**, non post-datato, firmato, senza correzioni, con l'importo giusto in cifre e lettere.
- Assegno diverso da quello richiesto o non conforme: se il mittente lo rifiuta paghiamo **l'intero contrassegno**, più **OP09 250 €**.
- Contrassegno non incassato ("pago domani"): **OP06, il 10% del contrassegno, minimo 50 €**.
- I contanti si tengono **addosso**, mai nel furgone: se li rubano dal furgone la responsabilità è piena e l'assicurazione non rimborsa.
- Furto o rapina di contanti: **denuncia entro 24 ore**, copia entro 2 giorni.
- Per il contratto (art. 14), contrassegni **non consegnati entro la fine del servizio del giorno** sono un motivo di **risoluzione**; gli incassi errati o mancanti si pagano **pari importo** (Allegato A).

**Esempio.** Un autista accetta un assegno post-datato per un contrassegno di 850 €. Il mittente lo rifiuta: paghiamo **850 €** al mittente, più **250 €** di OP09.

**Come si evita (punto di blocco G6, ore 20:00):** incassi quadrati per autista; non incassate stampate e controfirmate dall'autista; giacenze aperte; svincoli lavorati.`,
      esercizi: [
        g("a", scelta("Uno svincolo di reso arriva alle 17:10 e dice di rendere domani. Quando si lavora?", ["Oggi: gli svincoli arrivati entro le 18:00 si lavorano in giornata", "Domani, come dice lo svincolo", "Entro la settimana"], 0, "PO.11 §5.1.9: resi e inoltri arrivati entro le 18:00 si fanno in giornata, anche se lo svincolo indica il giorno dopo.")),
        g("b", numeri("Un contrassegno di 300 € non viene incassato. Quanto vale la OP06 (10% del contrassegno, minimo 50 €)?", [["Euro", 50]], "10% di 300 € = 30 €, ma il minimo è 50 €."),
          numeri("Un contrassegno di 1.200 € non viene incassato. Quanto vale la OP06 (10% del contrassegno, minimo 50 €)?", [["Euro", 120]], "10% di 1.200 € = 120 €, sopra il minimo di 50 €.")),
        g("c", scelta("Quale di questi assegni l'autista NON deve accettare?", ["Intestato al mittente e non trasferibile", "Post-datato", "Con l'importo uguale in cifre e lettere"], 1, "PO.10 §5.1.9: è vietato accettare assegni post-datati.")),
        g("d", scelta("Un negozio era «chiuso per ferie» e riapre lunedì. Cosa si fa con la spedizione?", ["Si aspetta lo svincolo del mittente", "Si rimette in consegna alla riapertura, senza aspettare lo svincolo", "Si rende al mittente"], 1, "PO.11 §5.1.5: le giacenze per chiuso per ferie (senza contrassegno) tornano in consegna alla riapertura, senza svincolo.")),
      ],
      approfondisci: [VADEMECUM],
    },
    {
      slug: "sicurezza", titolo: "Furgoni, chiavi e magazzino: le sanzioni più alte", minuti: 10,
      obiettivo: "Sapere cosa controllare ogni giorno sul furgone e alla chiusura, e cosa fare dopo un furto.",
      testo: `Le sanzioni sulla sicurezza sono poche, ma **arrivano a migliaia di euro** per un solo evento.

**Il furgone (ALL.25, ALL.40).** Ogni porta del vano di carico, **posteriore e laterale**, deve avere lo stesso lucchetto (**Blockshaft Gatelock**), montato **nella posizione prevista dal costruttore**. Ogni installazione o manutenzione si scrive sul **MOD.68**, che resta in sede. Ogni mattina l'autista fa il **controllo di sicurezza** (ALL.40): portelloni allineati, serratura, lucchetto che chiude davvero, chiave che gira senza sforzo. Si segna sul **MOD.82**.

| Codice | Cosa | Quanto |
|---|---|---|
| **VI14** | Furgoni non conformi in una verifica (es. lucchetto mancante su una porta) | **250 € + 250 € a furgone** |
| **OP28** | Furto in giro con negligenza: **chiavi inserite**, mezzo aperto, senza Block Shaft | **125 € a spedizione** (250 € se PLUS), fino a **5.000 €**, **più il valore** |
| OP28 | Sistema non inserito o non conforme, foto dello scasso non mandate | 250 € + 125 € a spedizione, fino a 2.500 € |
| **OP11** | Denuncia di furto in ritardo | oltre 24 h **100 €**, oltre 48 h 200 €, poi 400 € |

**Esempio.** In una verifica 4 furgoni non hanno il lucchetto sulla porta laterale: 250 + 4 × 250 = **1.250 €**. La parte "a furgone" (1.000 €) si **annulla** se entro **30 giorni** si mandano le prove dell'adeguamento (il MOD.68 del montaggio).

**Esempio.** Un furgone viene rubato con le chiavi nel quadro e 30 colli a bordo: 30 × 125 € = **3.750 €**, più il valore della merce, più la penale del contratto (1,5 volte il valore se il furto è a nostro carico).

**Le chiavi (MOD.79).** Chiavi di accensione, chiavi del lucchetto e bracciali si consegnano e si riprendono **con data e ora** sul registro. Un bracciale perso si disattiva subito.

**Il magazzino la sera (ALL.78, ALL.79, PO.35).** Nessun mezzo con le chiavi nel quadro; muletti senza chiavi; **niente merce a meno di 3 metri** da baie, porte e accessi; gabbia giacenze chiusa a chiave; porte e cancello chiusi; **allarme inserito**. Un furto con magazzino aperto o allarme non inserito è **OP27**: **2.500 € + 125 € a spedizione, fino a 12.500 €**. Ogni settimana si compila il **MOD.46** e si tiene per almeno 30 giorni: in una verifica, **un controllo non scritto vale come non fatto**.

**Dopo un furto:** comunicazione immediata, **denuncia entro 24 ore**, foto dello scasso, copia all'Ufficio Sicurezza di GLS e alle sedi. I contanti si tengono addosso, mai nel furgone.`,
      esercizi: [
        g("a", numeri("In una verifica 3 furgoni non hanno il lucchetto conforme. Quanto vale la VI14 (250 € + 250 € a furgone)?", [["Euro", 1000]], "250 + 3 × 250 = 1.000 €. I 750 € «a furgone» si annullano adeguando i mezzi entro 30 giorni."),
          numeri("In una verifica 5 furgoni non hanno il lucchetto conforme. Quanto vale la VI14 (250 € + 250 € a furgone)?", [["Euro", 1500]], "250 + 5 × 250 = 1.500 €.")),
        g("b", numeri("Furgone rubato con le chiavi nel quadro e 24 colli normali a bordo. Quanto vale la OP28 (125 € a spedizione, massimo 5.000 €), senza contare la merce?", [["Euro", 3000]], "24 × 125 € = 3.000 €, sotto il massimo di 5.000 €. Poi si aggiunge il valore della merce."),
          numeri("Furgone rubato con le chiavi nel quadro e 50 colli normali a bordo. Quanto vale la OP28 (125 € a spedizione, massimo 5.000 €), senza contare la merce?", [["Euro", 5000]], "50 × 125 € = 6.250 €, ma il massimo è 5.000 €. Poi si aggiunge il valore della merce.")),
        g("c", scelta("Un furgone viene scassinato venerdì sera. La denuncia arriva lunedì mattina. Cosa rischiamo?", ["Niente", "OP11: denuncia oltre 48 ore, 200 € (oltre 400 €)", "Solo quanto vale la merce"], 1, "OP11: oltre 24 h 100 €, oltre 48 h 200 €, oltre ancora 400 €. La denuncia va fatta entro 24 ore.")),
        g("d", scelta("In una verifica GLS chiede i MOD.46 delle ultime settimane, ma non sono stati compilati anche se i controlli si facevano. Come la considera GLS?", ["Basta la parola: i controlli si facevano", "Come se i controlli non fossero stati fatti", "Una semplice raccomandazione"], 1, "PO.35 §5.11: la sede che non può dare evidenze è uguale alla sede che non ha fatto i controlli.")),
      ],
      approfondisci: [VADEMECUM],
    },
    {
      slug: "eventi-esterni", titolo: "Quando non è colpa nostra: il ticket ServiceNow", minuti: 8,
      obiettivo: "Far togliere dal calcolo gli eventi esterni, il giorno stesso e con la prova.",
      testo: `Sciopero, neve, allerta meteo, strada chiusa, linea in ritardo, incidente sul giro: **non sono colpa nostra**, ma GLS li toglie dal calcolo di resa e FIFO **solo se sono segnalati su ServiceNow**.

> PO.00 §7.2, nota: *«Nel calcolo della sanzione (Resa Inbound e FIFO) si tiene conto degli eventi esogeni (scioperi, avverse condizioni meteo, …) nella misura in cui gli stessi hanno impattato la capacità distributiva della sede. Sono considerati solo gli eventi segnalati mediante piattaforma ServiceNow.»*

**Quando una linea è "in ritardo" (IO.17 §5.16).** Dipende dall'orario previsto dell'**ultima linea**: prevista entro le 7:30 → tolleranza **45 minuti**; entro le 8:30 → 30; dopo → 15. L'ultima linea di E3 è prevista alle **7:00**: la PDX 17 vale solo oltre i **45 minuti**. E **il capoluogo si serve sempre**: la PDX 17 non vale per le sue spedizioni (salvo ultima linea dopo le 11:45). Quale sia il capoluogo per E3 (Bologna?) va confermato con GLS.

**La prova del ritardo linea.** L'ora di arrivo la fissa la **lettura del foglio di viaggio e del badge** dell'autista della linea, da fare **appena arriva** (anche se le ribalte sono occupate); se è in ritardo il palmare chiede **causale e firma** dell'autista (PO.06 §5.3). Così il ritardo lo scrive GLS stessa.

**ServiceNow** è la piattaforma di ticket di GLS: ogni segnalazione ha un numero, una data e un'ora. L'accesso ce l'ha il personale GLS di E3: **noi chiediamo, loro aprono** (accordo da fissare per scritto con il referente).

**Se succede questo, fai questo**

| Evento | Codice | Chi | Entro |
|---|---|---|---|
| Ultima linea in ritardo oltre la tolleranza | merce rimasta su **9010**, **PDX 17**; ora reale nel foglio Linee | Responsabile di turno | Mattina stessa |
| Il ritardo della linea blocca parte del giro | **Ticket** con orario e spedizioni coinvolte; numero nel Check | Resp. di turno → referente GLS E3 | In giornata |
| Incidente, guasto, imprevisto sul giro | Spedizioni rimaste con **PDX 19** + ticket | Autista → resp. di turno | In giornata |
| Sciopero, neve, allerta meteo, blocco stradale | **Ticket** con evento e impatto sul giro | Resp. di turno → referente GLS E3 | In giornata |
| Destinatario chiuso per festa patronale, ponte, orario ridotto | **9067 + PDX 67** | Autista / resp. di turno | Giorno stesso |

**Esempio vero.** Il **25 novembre 2026** sono rimaste in sede **4.767 spedizioni** in un giorno (performance del 19%). Da solo quel giorno vale quasi tutta la resa mancata di novembre. Se la causa era esterna, con un ticket aperto il giorno stesso non sarebbe contato.

**Altro caso.** Il **1° dicembre 2026** l'ultima linea è arrivata con **52 minuti** di ritardo e **nessuna** spedizione è stata chiusa con PDX 17. Ogni spedizione rimasta per quel ritardo andava su 9010 + PDX 17.

**E il contratto?** L'art. 9 dice che GLS **può** annullare sanzioni e malus quando i disagi sono dovuti a **forza maggiore** o a emergenze straordinarie non imputabili a noi. È una facoltà, non un obbligo: senza il ticket e senza prove non c'è niente da chiedere.

**Regola d'oro 4:** se non è colpa nostra, **ticket il giorno stesso**. Senza ticket la sanzione resta.`,
      esercizi: [
        g("a", scelta("Nevica forte e metà dei giri salta. Cosa serve perché GLS non conti quelle spedizioni nella resa?", ["Una mail al responsabile il mese dopo", "Un ticket ServiceNow aperto in giornata con l'evento e l'impatto", "Niente: la neve si vede dai dati"], 1, "PO.00 §7.2: sono considerati solo gli eventi segnalati su ServiceNow."),
          scelta("C'è uno sciopero dei trasporti e 600 spedizioni restano in sede. Cosa serve perché GLS non le conti?", ["Il ticket ServiceNow in giornata", "Una foto del cartello dello sciopero sul gruppo WhatsApp", "Basta il codice 9002"], 0, "Senza ticket ServiceNow l'evento esterno non viene tolto dal calcolo.")),
        g("b", scelta("Un furgone ha un incidente alle 11 con 70 spedizioni a bordo non consegnate. Che esito danno?", ["PDX 77", "PDX 19 e ticket a OPS", "PDX 1 (assente)"], 1, "Problemi in distribuzione: PDX 19, da notificare a OPS con il ticket ServiceNow.")),
        g("c", scelta("Chi apre il ticket ServiceNow per noi?", ["Lo apre l'autista dal palmare", "Il personale GLS di E3, su nostra richiesta", "Nessuno: si apre da solo"], 1, "L'accesso a ServiceNow ce l'ha GLS E3: noi chiediamo, loro aprono. L'accordo va fissato per scritto.")),
        g("d", scelta("L'ultima linea di E3, prevista alle 7:00, arriva con 30 minuti di ritardo. Si usa il 9010 + PDX 17?", ["Sì, sempre", "No: per una linea prevista entro le 7:30 la tolleranza è di 45 minuti", "Solo il sabato"], 1, "IO.17 §5.16: tolleranza di 45 minuti se l'ultima linea è prevista entro le 7:30, 30 minuti entro le 8:30, 15 oltre. La PDX 17 non vale per il capoluogo.")),
      ],
      approfondisci: [VADEMECUM],
    },
    {
      slug: "contratto", titolo: "Il contratto: malus, garanzie e quando si può chiudere", minuti: 10,
      obiettivo: "Conoscere i rischi del contratto che valgono più delle sanzioni di tutti i giorni.",
      testo: `Le sanzioni di tutti i giorni costano centinaia o migliaia di euro al mese. Il contratto con GLS ha regole che possono costare **molto di più**.

**1. La Delivery Performance (art. 3.4 e Allegato B bis).** È il rapporto tra spedizioni **consegnate nei tempi** e spedizioni **consegnabili** (arrivate + già in magazzino: riconsegne, giacenze, mancate consegne dei giorni prima). Il contratto chiede **almeno il 95% ogni mese**. Dal **1° ottobre 2026**:

| Performance del mese | Effetto sul fatturato del mese |
|---|---|
| sotto il **92%** | **malus**: per ogni punto sotto il 92% si toglie lo **0,8%** (80% del punto) |
| tra 92% e 95% | niente |
| sopra il **95%** | **bonus**: per ogni punto sopra si aggiunge l'**1%** |

**Esempio.** Fatturato del mese 500.000 €, performance **85%**: 92 − 85 = 7 punti × 0,8% = **5,6%** → **28.000 €** in meno. A ottobre e novembre 2026 la performance è stata di circa **85%**: finora questo malus non risulta applicato, ma il contratto lo permette.

**2. Si può chiudere il contratto (art. 14, risoluzione immediata).** Tra i 24 casi, quelli legati al lavoro di tutti i giorni:
- **Delivery Performance sotto il 95% di media su 12 mesi**;
- contrassegni non consegnati **entro la fine del servizio del giorno**;
- merce presa in carico non tutta consegnata (o ritiri non tutti fatti) **più di 5 volte in un mese**;
- perdite o avarie, **anche per furti o rapine**, **più di 3 volte per lo stesso furgone in 6 mesi**;
- servizio fermo **oltre 24 ore**; documenti di regolarità o audit non dati nei tempi; subappalto.

**3. Merce e furti (art. 9, art. 6, Allegato A).** La merce persa o rovinata per colpa nostra si paga **per intero**; furto o sottrazione **1,5 volte il valore**. Ogni sinistro va comunicato subito e **denunciato entro 24 ore**.

**4. Soldi trattenuti.** GLS può **trattenere le penali dalle fatture** (art. 15). La garanzia è una **fideiussione di 250.000 €** fino al 31/12/2031; senza, GLS trattiene **10.416,66 € al mese per 24 mesi**. Alla fine del contratto può tenere l'**ultima mensilità per 5 anni**.

**5. Altre penali del contratto.** Quota di mezzi a basso impatto non raggiunta: **250 € a mezzo** dopo una diffida con 45 giorni per rimediare. Telefono GLS perso o rubato per negligenza: **300 €**; restituito in ritardo: **5 € al giorno**. Multe e bancali non resi: a nostro carico.

**Da ricordare:** la performance non è solo una sanzione, è la **condizione per tenere il contratto**.`,
      esercizi: [
        g("a", numeri("Fatturato del mese 600.000 €, Delivery Performance 88%. Quanto vale il malus del contratto?", [["Euro", malus(600000, 88)]], "92 − 88 = 4 punti × 0,8% = 3,2% di 600.000 € = 19.200 €."),
          numeri("Fatturato del mese 500.000 €, Delivery Performance 90%. Quanto vale il malus del contratto?", [["Euro", malus(500000, 90)]], "92 − 90 = 2 punti × 0,8% = 1,6% di 500.000 € = 8.000 €."),
          numeri("Fatturato del mese 550.000 €, Delivery Performance 93%. Quanto vale il malus del contratto?", [["Euro", malus(550000, 93)]], "93% è sopra il 92%: nessun malus, 0 €. Il bonus parte solo sopra il 95%.")),
        g("b", scelta("Quale di questi casi permette a GLS di chiudere subito il contratto?", ["Una consegna in ritardo", "Delivery Performance sotto il 95% di media su 12 mesi", "Un reclamo di un cliente"], 1, "Art. 14 viii: risoluzione se la Delivery Performance media di 12 mesi è sotto il 95%."),
          scelta("Quale di questi casi permette a GLS di chiudere subito il contratto?", ["Contrassegni non consegnati entro la fine del servizio del giorno", "Un furgone in officina per due giorni", "Un'etichetta illeggibile"], 0, "Art. 14 i: contrassegni non consegnati entro la fine del servizio giornaliero.")),
        g("c", scelta("Un furgone subisce il terzo furto in 5 mesi. Perché è un rischio per il contratto?", ["Non lo è: i furti non sono colpa nostra", "Oltre 3 perdite per lo stesso furgone in 6 mesi, anche per furti, permettono la risoluzione", "Solo per l'assicurazione"], 1, "Art. 14 v: perdite o avarie a qualsiasi causa dovute (incidenti, furti, rapine) più di 3 volte per furgone in 6 mesi.")),
        g("d", numeri("Viene rubata merce per 400 € e il furto è a nostro carico. Quanto vale la penale dell'Allegato A (1,5 volte quanto vale la merce)?", [["Euro", 600]], "1,5 × 400 € = 600 €."),
          numeri("Viene sottratta merce per 260 € e il furto è a nostro carico. Quanto vale la penale dell'Allegato A (1,5 volte quanto vale la merce)?", [["Euro", 390]], "1,5 × 260 € = 390 €.")),
      ],
      approfondisci: [VADEMECUM],
    },
    {
      slug: "contestare", titolo: "Controllare e contestare gli addebiti", minuti: 9,
      obiettivo: "Controllare ogni addebito e chiedere lo storno nei tempi giusti, con la prova.",
      testo: `Gli addebiti arrivano con il **mandato** di GLS, di solito **due mesi dopo** il mese della sanzione (agosto → ottobre). Ogni riga va guardata: alcune non sono nostre.

**Due strade, due scadenze.**
1. **Dentro GLS (PO.00 §9.7):** la sede E3 chiede lo storno a chi ha emesso la sanzione.
2. **Verso GLS, per il contratto (art. 16):** ogni penalità si contesta **per iscritto**, con **raccomandata A/R, raccomandata a mano o PEC**, entro **30 giorni**: dopo, *«ogni importo si intenderà definitivamente accettato»*. L'argomento più forte è l'art. 9: rimborsiamo solo le violazioni **direttamente imputabili** a noi.

**Le scadenze per lo storno dentro GLS (PO.00 §9.7)**

| Quando chiedi | Cosa ottieni |
|---|---|
| Entro **5 giorni lavorativi** dalla data di emissione | Storno **intero**, se la richiesta è fondata |
| Dopo, ma entro **2 giorni lavorativi** dalla pubblicazione dei costi linea del mese | Solo il **50%** |
| Più tardi | Niente |

La richiesta si fa **su ServiceNow**, nella sezione dell'ufficio che ha emesso la sanzione, **con i documenti**. Altri termini: le sanzioni **tra sedi** si stornano entro **2 giorni** dall'emissione (§6.1); i **pareri dell'Ufficio Sicurezza** si contestano entro **15 giorni** per scritto a sic@gls-italy.com, in copia a rae@gls-italy.com (§9.9); una pratica RAE senza risposta entro **7 giorni** dalla seconda richiesta vale come ammissione di responsabilità (§9.5).

**Esempio.** Arriva una resa mancata di 2.000 € per un mese con 3 giorni di sciopero segnalati con il ticket. Se chiedi lo storno entro 5 giorni lavorativi, con i numeri dei ticket, puoi riavere tutto; se chiedi in ritardo, al massimo 1.000 €.

**Il controllo di ogni mese**
1. **Primi giorni del mese**: nel file di previsione si scrivono arrivate e consegnate del mese chiuso (file MRS, sede E3). Il file calcola la resa mancata che arriverà. **Se supera 1.000 €** si avvisa il responsabile operativo.
2. **Quando arriva il mandato**: ogni riga va nel foglio **Addebiti** del Check mensile, con la causa reale e "contestabile sì/no". Il file calcola la **scadenza dello storno**.
3. **Se l'addebito è più alto del calcolo**, si chiede a GLS il dettaglio e, se la causa non è nostra, lo storno.

**La routine della settimana**
- **Lunedì**: resa della settimana prima (sotto l'89% si cercano le zone peggiori) e riunione handling–distribuzione sui punti di blocco mancati e sugli addebiti nuovi.
- **Venerdì**: piano di recupero del backlog.

**Cosa NON è scritto in nessun documento** (da far confermare a GLS prima di usarlo per contestare): il target di resa del 94%; la FIFO giacenza a 2,50 €; la media al giorno per il backlog; il ticket aperto da GLS E3 per noi; il ritardo di due mesi del mandato.`,
      esercizi: [
        g("a", scelta("Una sanzione è stata emessa lunedì 2 marzo. Entro quando si chiede lo storno per averlo intero?", ["Entro lunedì 9 marzo (5 giorni lavorativi)", "Entro fine mese", "Entro 30 giorni"], 0, "PO.00 §9.7: 5 giorni lavorativi dall'emissione. Da lunedì 2 si contano 3, 4, 5, 6 e 9 marzo."),
          scelta("Una sanzione è stata emessa giovedì 5 marzo. Entro quando si chiede lo storno per averlo intero?", ["Entro giovedì 12 marzo (5 giorni lavorativi)", "Entro lunedì 9 marzo", "Entro il 31 marzo"], 0, "5 giorni lavorativi: 6, 9, 10, 11 e 12 marzo.")),
        g("b", numeri("Una sanzione non nostra da 1.200 € viene contestata in ritardo, ma entro i 2 giorni dalla pubblicazione dei costi linea. Quanto ci viene stornato, se la richiesta è accolta?", [["Euro", 600]], "Oltre i 5 giorni lavorativi lo storno è al 50%: 600 €."),
          numeri("Una sanzione non nostra da 450 € viene contestata in ritardo, ma entro i 2 giorni dalla pubblicazione dei costi linea. Quanto ci viene stornato, se la richiesta è accolta?", [["Euro", 225]], "Oltre i 5 giorni lavorativi lo storno è al 50%: 225 €.")),
        g("c", scelta("Dove si chiede lo storno di una sanzione?", ["Per telefono al referente", "Su ServiceNow, nella sezione dell'ufficio che l'ha emessa, con i documenti", "Rispondendo alla mail del mandato"], 1, "PO.00 §9.7: richiesta su ServiceNow, all'ufficio che ha emesso la sanzione, con la documentazione.")),
        g("e", scelta("GLS ci addebita una penale che riteniamo non dovuta. Come la contestiamo secondo il contratto?", ["A voce con il referente", "Per iscritto con raccomandata A/R, raccomandata a mano o PEC, entro 30 giorni", "Non pagando la fattura"], 1, "Art. 16: contestazione scritta entro 30 giorni, altrimenti l'importo si intende accettato.")),
        g("d", scelta("La previsione dice che la resa mancata del mese vale 2.300 €. Cosa si fa?", ["Niente, si aspetta il mandato", "Si avvisa subito il responsabile operativo", "Si contesta subito"], 1, "Sopra 1.000 € di previsione si avvisa il responsabile operativo, con il numero e la tariffa raggiunta.")),
      ],
      approfondisci: [VADEMECUM],
    },
  ],
};

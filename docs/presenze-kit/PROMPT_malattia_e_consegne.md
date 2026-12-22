# Caso scuola: malattia nel tracking, ma quel giorno ha consegnato

Titolare, 22/12/2026:

> caso particolare su Amazon DER1, ma vale sia per Amazon che per GLS: una persona nei CSV il 10 dicembre ha 134 consegnati,
> il sistema leggeva malattia e non ci dava alcun errore prima. Ora però che abbiamo le malattie certificate, in questi casi
> puoi dirci che nei tracking abbiamo segnato malattia, nelle malattie non ci sono certificati, e in più ha consegnato 134
> pacchi: quindi da verificare immediatamente. Prendi questo come caso scuola.

## Perché prima non usciva niente

Nel controllo con Amazon c'è la regola «malattia batte il lavorato»: se nel tracking il giorno è malattia e le ore sono
zero, la rotta su Amazon non diventa un «−1» (il tracking è la fonte delle ore). La regola resta: per le ore è giusta.
Ma le due cose insieme (malattia e pacchi consegnati) non possono essere vere, e nessuno lo diceva.

Verificato sui dati veri: quel giorno nel tracking c'è malattia, su Amazon 134 pacchi consegnati, e il certificato
comincia il giorno dopo.

## Cosa fare

1. **Amazon.** Dove il controllo applica «malattia batte il lavorato» (rotta nella sua station o in un'altra), la Verifica fa
   una riga nuova, in cima: «Malattia nel tracking, ma ha consegnato su Amazon», con i pacchi e «da verificare subito».
   Vale per dipendenti e somministrati.
2. **Il certificato.** Per i dipendenti il sito aggiunge alla riga se per quel giorno il certificato non risulta, risulta, o
   non è ancora arrivato. Solo questo: niente del certificato.
3. **Niente doppioni.** Il giorno detto da questa riga non torna anche come «malattia senza certificato».
4. **GLS.** Lo stesso con il log: malattia nel file presenze e in giro nel log lo stesso giorno = riga a parte, da
   verificare subito, con la frase sul certificato.
5. **In evidenza.** Un avviso rosso in testa alla pagina finché ci sono righe di questo tipo aperte, e il caso in cima alla spiegazione.

## Cosa non fare

- Non cambiare la regola delle ore: nessun «−1» in più, il controllo settimanale e il fine mese restano com'erano.
- Non decidere chi ha ragione: può aver lavorato lui (tracking sbagliato) o un altro con il suo accesso. Lo dice chi verifica.

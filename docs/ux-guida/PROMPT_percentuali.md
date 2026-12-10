# Ogni euro con il suo peso: percentuale sul fatturato (o sul costo)

Richiesta del titolare (10/12/2026): «del costo dei pacchi mi interessa sempre avere costo del pacco assegnato, costo del pacco consegnato, fatturato a pacco spedito, fatturato a pacco consegnato e margine; e poi in ogni riquadrino, anche in piccolo, la % sul fatturato o sul costo per ogni valore in euro, non solo dei pacchi. Il costo del personale è 20 euro? Ok, ma sul fatturato della rotta?»

## Cosa vuol dire

1. **Costo per pacco, sempre cinque numeri insieme**, ovunque compaia (Panoramica, Cruscotto, tabelle, Excel, assistente):
   - costo per pacco **assegnato** (spedito al driver);
   - costo per pacco **consegnato**;
   - **fatturato per pacco spedito**;
   - **fatturato per pacco consegnato**;
   - **margine** per pacco (fatturato − costo, sullo stesso denominatore) e margine in % del fatturato.
2. **Ogni importo in euro ha accanto, in piccolo, il suo peso:**
   - un **costo** (totale o per rotta, per pacco, per persona…) → **% del fatturato dello stesso perimetro e periodo** (stesse DS, stessi mesi o giorni, stesso denominatore: se il costo è «per rotta», il fatturato è «per rotta» sugli stessi mesi);
   - una **voce di costo** (personale, furgoni, carburante…) → anche **% del costo totale**;
   - un **ricavo** parziale (una classe, una DS, un extra) → **% del fatturato totale**;
   - un **margine** → % del fatturato.
   Esempio: «Personale 20,00 € per rotta · 9,1 % del fatturato per rotta».
3. Se il fatturato dello stesso perimetro non c'è (mese non fatturato, GLS senza fattura), la percentuale non si inventa: non compare, e la «i» dice perché.

## Come si fa

1. **Una regola sola.** Funzione `quota(valore, base)` e componente `Quota` (`src/components/Quota.tsx`): stessa forma ovunque («12,4 % del fatturato»), una cifra decimale, nessuna percentuale se la base è zero o manca.
2. **Il denominatore viene dallo stesso conto del numero.** Il Cruscotto porta il fatturato per rotta di ogni finestra che usa per i costi (anno, mesi del personale, mesi dei furgoni); il Costo per pacco porta ricavo e pacchi dello stesso periodo. Mai un secondo conto del fatturato in un'altra pagina (regola «il sito è collegato»).
3. **Ordine di lavoro:** Cruscotto (tessere e «Station per station»), Costo per pacco (Panoramica, Driver, Excel, assistente, Cruscotto), Conto economico (ogni cella in % dei ricavi della DS), poi le altre pagine con importi (Buste paga, Costi del personale, Carburante e km, Rimborsi, Costo per rotta, Costo della malattia), dopo un inventario come quello di `PROMPT_dettaglio_numeri.md`.
4. **Spiegazioni.** Ogni «i» toccata dice su cosa è calcolata la percentuale.

## Regole

- Le percentuali sono informazione in più: non cambiano i numeri esistenti.
- Una pull request per gruppo di pagine, test e build verdi.
- Niente importi né nomi nella descrizione delle pull request.

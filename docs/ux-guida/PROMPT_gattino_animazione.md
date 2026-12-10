# Prompt: animazione del gattino del censimento

Richiesta del titolare del 10/12/2026: «non cammina… fatti un prompt ad hoc per la sua animazione».
Il gattino (src/components/gattino/) è fatto di immagini ferme (PNG compresse in `public/gattino/`): il movimento va
costruito tutto con il codice, senza librerie nuove (niente Framer Motion: il sito resta leggero).

## Il difetto di oggi
- Passeggiata con una sola transizione CSS su `left`: l'immagine **scivola** come un adesivo, senza passo.
- Ritmo sbagliato: parte dopo 4–8 secondi, fa 90–180 px a 45 px/s e si ferma di nuovo. Chi guarda vede un gattino fermo.
- Qualunque fumetto, il sonno o una posizione trascinata lo bloccano per sempre.

## Obiettivo
Un gattino che sembra **vivo**: cammina davvero (passo, peso, ombra), si guarda intorno, si siede, si stiracchia,
dorme; reagisce a carezze e cibo; non copre il lavoro e non consuma batteria.

## Principi (dai 12 principi dell'animazione, adattati a uno sprite fermo)
1. **Passo, non scivolo.** Durante la camminata un ciclo di 2 passi ogni ~0,55 s: su e giù di 3–5 px, inclinazione
   ±3°, schiacciamento leggero quando "appoggia" (scaleY 0,97 / scaleX 1,03) e allungamento quando si alza.
   Velocità e frequenza del passo legate: più veloce = passi più fitti.
2. **Ombra a terra.** Un'ellisse morbida sotto le zampe che si stringe quando il corpo sale: dà peso e terreno.
3. **Anticipazione e uscita.** Prima di partire si abbassa un attimo (0,15 s); parte e si ferma con accelerazione e
   frenata (ease-in / ease-out), mai a velocità piena dal primo fotogramma.
4. **Girarsi.** Cambiare verso è un piccolo gesto (0,2 s: si schiaccia in larghezza e si rigira), non uno scatto.
5. **Repertorio da fermo** (pause di 4–8 s, scelte a caso, mai la stessa due volte di fila):
   respira (scala 1→1,03); si guarda intorno (si gira, poi torna); si stiracchia (si allunga in orizzontale e torna);
   saltella sul posto; dorme (posa riposo, Zzz) più di rado; saluta con la zampa (posa del benvenuto) ogni tanto.
6. **Ritmo.** Prima passeggiata entro 1–2 s dall'arrivo nella pagina. Tratti di 2–4 s a 70–90 px/s (circa 200–300 px).
   Se arriva al bordo si gira. Un fumetto breve lo ferma solo finché resta aperto.
7. **Pose con la loro vita** (restano quelle di oggi): mangia = mastica e cuori; fame/critico = tremolio e sospiro,
   niente passeggiata; fantasma = fluttua; vittoria = salta tra i coriandoli; riposo = respira lento con le Zzz.
8. **Trascinato.** Dove lo lasci resta (non deve tornare a coprire quello che hai liberato), ma lì continua a
   respirare e guardarsi intorno; se lo lasci nella fascia in basso riprende a passeggiare da lì.
   «Torna a passeggiare» nella scheda lo rimette in basso.

## Tecnica
- Un solo motore con `requestAnimationFrame`, solo mentre il gattino è visibile: la posizione si scrive sullo stile
  dell'elemento (senza far ridisegnare React a ogni fotogramma); il ciclo del passo si calcola dalla distanza percorsa.
- Si muove solo con `left` del contenitore e `transform` delle parti interne: niente `transform` sul contenitore
  (i fumetti del telefono sono `position: fixed`).
- Si ferma da solo quando la scheda del browser non è visibile (requestAnimationFrame non gira) e con
  `prefers-reduced-motion` (nessuna passeggiata, solo pose ferme).
- Le pose da fermo sono classi CSS (animazioni su `translate`, `rotate`, `scale`) sull'immagine; il verso con
  `scaleX(-1)` su un involucro; l'ombra è un elemento a parte.

## Verifica
Video mentale: in 30 secondi il gattino deve fare almeno 3 tratti di cammino e 2 gesti diversi da fermo. Prova con
Playwright: posizione campionata ogni 0,5 s per 30 s (deve cambiare spesso), nessun errore in console.

## Il suono (titolare: «il miao fa schifo»)
Niente onde "elettroniche" pure. Il miao è una piccola voce (`src/components/gattino/suoni.ts`): sorgente con armoniche
morbide e un filo di respiro, tre formanti che scorrono **m → i → a → o**, nota che sale (430→760 Hz) e scende, vibrato
leggero, attacco morbido dal naso; ogni miao un po' diverso. Le fusa sono rumore basso che pulsa ~24 volte al secondo
su due respiri. Audio spento all'inizio, si accende dalla scheda del gattino.

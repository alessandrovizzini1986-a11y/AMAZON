import "server-only";
import { db } from "@/lib/db";
import { inviaPush } from "@/lib/push";
import { GIRO_SICURO } from "@/content/corsi/sicurezza";
import { RIPASSI, chiave, ripassoDaAvvisare } from "@/domain/corsi/percorso";

const QUANDO = ["Sono passati due giorni", "È passata una settimana", "È passato un mese"];

/**
 * Ripassi a distanza del giro sicuro (titolare 17/12/2026: «ok» al ripasso): a 2, 7 e 30 giorni dalla verifica superata
 * arrivano tre domande, in campanella e sul telefono. Ogni ripasso si avvisa una volta sola: la riga in CorsoProgresso
 * fa da segno. Gira con il promemoria delle 14, mai di notte.
 */
export async function ricordaRipassi(ora = new Date()): Promise<number> {
  const id = GIRO_SICURO.id;
  const righe = await db.corsoProgresso.findMany({ where: { lezione: { startsWith: `${id}/_` } }, select: { userId: true, lezione: true, superataIl: true } });
  const verifiche = righe.filter((r) => r.lezione === chiave.verifica(id) && r.superataIl);
  let n = 0;
  for (const v of verifiche) {
    const avvisati = new Set(RIPASSI.map((_, i) => i).filter((i) => righe.some((r) => r.userId === v.userId && r.lezione === chiave.ripasso(id, i))));
    const i = ripassoDaAvvisare(v.superataIl!, ora, avvisati);
    if (i === null) continue;
    // i ripassi saltati perché ne è arrivato uno dopo si segnano anche loro: non tornano indietro
    for (let k = 0; k <= i; k++) if (!avvisati.has(k)) await db.corsoProgresso.create({ data: { userId: v.userId, lezione: chiave.ripasso(id, k), tentativi: 0 } }).catch(() => null);
    const titolo = "Giro sicuro: tre domande di ripasso", testo = `${QUANDO[i]} dalla verifica. Tre domande, un minuto: servono a non perdere quello che hai imparato.`, href = `/corsi/sicurezza/ripasso?n=${i}`;
    await db.notificaUtente.create({ data: { userId: v.userId, titolo, testo, href, etichetta: "Fai il ripasso", creataDa: "Il giro sicuro" } });
    await inviaPush([v.userId], { titolo, testo, url: href, tag: `giro-ripasso-${i}` }).catch(() => 0);
    n++;
  }
  return n;
}

import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { promemoriaForecast } from "@/domain/forecast/promemoria";

/**
 * Il venerdì manda l'avviso dei forecast agli utenti di AppConfig `forecast.promemoria.utenti`. Una volta sola per
 * settimana e utente; niente avviso se i due file della settimana sono già sul sito.
 */
export async function inviaPromemoriaForecast(ora = new Date()): Promise<number> {
  const p = promemoriaForecast(ora);
  if (!p) return 0;
  const utenti = await getConfigStringArray("forecast.promemoria.utenti").catch(() => [] as string[]);
  if (!utenti.length) return 0;
  const caricati = await db.forecastFile.count({ where: { OR: [{ nome: { startsWith: p.next } }, { nome: { startsWith: p.same } }] } });
  if (caricati >= 2) return 0;
  const gia = new Set((await db.notificaUtente.findMany({ where: { userId: { in: utenti }, titolo: p.titolo, creataIl: { gte: new Date(ora.getTime() - 6 * 864e5) } }, select: { userId: true } })).map((n) => n.userId));
  const nuovi = utenti.filter((u) => !gia.has(u));
  if (!nuovi.length) return 0;
  await db.notificaUtente.createMany({ data: nuovi.map((userId) => ({ userId, titolo: p.titolo, testo: p.testo, href: "/fatture-amazon/forecast", etichetta: "Carica i forecast", creataDa: "Promemoria del venerdì" })) });
  return nuovi.length;
}

import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { Tour } from "@/components/Tour";
import { Notifiche } from "@/components/Notifiche";
import { nascostiMenu, paginaIniziale, pagineCercabili } from "@/components/navModel";
import { chiaveNovita, passiNovita } from "@/content/novita";
import { getConfigStringArray } from "@/lib/config";
import { chiaveTour, haTour, passiTour } from "@/content/tour";
import { CHIAVE_TOUR_OPERATIONS, passiOperations } from "@/content/tourOperations";
import { CASA_OPERATIONS, stationsOperations } from "@/domain/presenze/operations";
import { Gattino } from "@/components/gattino/Gattino";
import { ProtezioneGattino } from "@/components/gattino/Protezione";
import { gattinoDi, padroniGattino } from "@/lib/telefoni/gattino";

export default async function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell user={user}>
      <Suspense fallback={null}><AvvisiPersonali userId={user.id} /></Suspense>
      {children}
      {/* finché la password va cambiata si apre solo quella pagina: nessun giro guidato sopra il modulo */}
      {haTour(user.role) && !user.deveCambiarePassword && <Suspense fallback={null}><TourDiBenvenuto user={user} /></Suspense>}
      {haTour(user.role) && !user.deveCambiarePassword && <Suspense fallback={null}><TourDelleNovita user={user} /></Suspense>}
      {user.role === "OPERATIONS" && !user.deveCambiarePassword && <Suspense fallback={null}><TourOperations user={user} /></Suspense>}
      <Suspense fallback={null}><GattinoDelCensimento user={user} /></Suspense>
    </AppShell>
  );
}

/** Avvisi mandati a questa persona e non ancora letti: compaiono al primo accesso e su ogni pagina finché non li chiude. */
async function AvvisiPersonali({ userId }: { userId: string }) {
  let n: { id: string; titolo: string; testo: string; href: string | null; etichetta: string | null }[] = [];
  try { n = await db.notificaUtente.findMany({ where: { userId, lettaIl: null }, orderBy: { creataIl: "asc" }, take: 5, select: { id: true, titolo: true, testo: true, href: true, etichetta: true } }); } catch { /* tabella non ancora creata: nessun avviso */ }
  // l'incarico del censimento SIM lo consegna il gattino a chi lo ha (components/gattino): qui non si ripete
  try {
    if (n.some((x) => x.titolo.startsWith("Censimento SIM")) && (await padroniGattino()).includes(userId)) n = n.filter((x) => !x.titolo.startsWith("Censimento SIM"));
  } catch { /* senza l'elenco si vede l'avviso normale */ }
  return <Notifiche notifiche={n} />;
}

/** Il gattino del censimento SIM: solo per chi coordina il censimento (e per il super admin quello di prova). */
async function GattinoDelCensimento({ user }: { user: Awaited<ReturnType<typeof requireUser>> }) {
  const g = await gattinoDi(user).catch(() => null);
  if (!g) return null;
  return <ProtezioneGattino><Gattino utente={user.name.trim().split(/\s+/)[0] || user.name} g={JSON.parse(JSON.stringify(g))} /></ProtezioneGattino>;
}

/** Il giro degli operations: parte da solo al primo accesso (dopo il cambio password) e si rifà con «Rivedi il tour». */
async function TourOperations({ user }: { user: Awaited<ReturnType<typeof requireUser>> }) {
  let auto = false;
  try { auto = !(await db.tourVisto.findUnique({ where: { userId_chiave: { userId: user.id, chiave: CHIAVE_TOUR_OPERATIONS } }, select: { id: true } })); } catch { /* senza database niente giro automatico */ }
  const nome = user.name.trim().split(/\s+/)[0] || user.name;
  return <Tour variante="operations" passi={passiOperations({ nome, stations: stationsOperations(user.stazioni) })} chiave={CHIAVE_TOUR_OPERATIONS} auto={auto} home={CASA_OPERATIONS} />;
}

/** Tour di benvenuto: parte da solo se l'utente non l'ha ancora fatto con il ruolo che ha adesso. */
async function TourDiBenvenuto({ user }: { user: Awaited<ReturnType<typeof requireUser>> }) {
  const chiave = chiaveTour(user.role);
  let auto = false, promosso = false;
  try {
    auto = !(await db.tourVisto.findUnique({ where: { userId_chiave: { userId: user.id, chiave } }, select: { id: true } }));
    if (auto) {
      // ruolo appena cambiato da un Admin (Utenti → Salva ruolo): il benvenuto lo dice
      const cambio = await db.auditLog.findFirst({ where: { action: "user.role", entityId: user.id }, orderBy: { createdAt: "desc" }, select: { meta: true } });
      const m = cambio?.meta as { da?: string; a?: string } | null | undefined;
      promosso = !!m && m.a === user.role && m.da !== user.role;
    }
  } catch { /* senza database il sito resta usabile: niente tour automatico */ }
  const nome = user.name.trim().split(/\s+/)[0] || user.name;
  return <Tour passi={passiTour({ role: user.role, nome, promosso, nascosti: nascostiMenu(user) })} chiave={chiave} auto={auto} home={paginaIniziale(user.role, user.nascosti, user.superAdmin)} />;
}

/**
 * Giro delle novità del sito (src/content/novita.ts). Parte da solo una volta per il super admin e per chi è in
 * portale.utenti o tour.novita.utenti, ma solo dopo il benvenuto (i due tour non si sovrappongono); per gli altri c'è
 * solo da Aiuto → Giri guidati.
 */
async function TourDelleNovita({ user }: { user: Awaited<ReturnType<typeof requireUser>> }) {
  let auto = false, solleciti = !!user.superAdmin;
  try {
    const [portale, extra, sol] = await Promise.all([
      getConfigStringArray("portale.utenti").catch(() => [] as string[]),
      getConfigStringArray("tour.novita.utenti").catch(() => [] as string[]),
      getConfigStringArray("presenze.solleciti.utenti").catch(() => [] as string[]),
    ]);
    solleciti = solleciti || sol.includes(user.id);
    if (user.superAdmin || portale.includes(user.id) || extra.includes(user.id)) {
      const [novita, benvenuto] = await Promise.all([
        db.tourVisto.findUnique({ where: { userId_chiave: { userId: user.id, chiave: chiaveNovita() } }, select: { id: true } }),
        db.tourVisto.findUnique({ where: { userId_chiave: { userId: user.id, chiave: chiaveTour(user.role) } }, select: { id: true } }),
      ]);
      auto = !novita && !!benvenuto;
    }
  } catch { /* senza database niente giro automatico: resta quello dal menu Aiuto */ }
  const nome = user.name.trim().split(/\s+/)[0] || user.name;
  const pagine = new Set(pagineCercabili(user.role, user.nascosti).map((p) => p.href.split(/[?#]/)[0]));
  return <Tour variante="novita" passi={passiNovita({ nome, superAdmin: !!user.superAdmin, pagine, solleciti: !!solleciti })} chiave={chiaveNovita()} auto={auto} home={paginaIniziale(user.role, user.nascosti, user.superAdmin)} />;
}

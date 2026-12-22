import { NextRequest, NextResponse } from "next/server";
import { erroreMcp, rispondiMcp, type Strumento } from "@/domain/mcp";
import { accessoConnettore } from "@/lib/connettore/codice";
import { flottaAdesso } from "@/lib/telematica/live";
import { rotteWidgetAdesso } from "@/lib/portale-sync/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const INTESTAZIONI = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };
const MAX_BYTE = 64 * 1024;

const SERVER = { name: "fleetdsp", title: "FleetDSP", version: "1.0.0", instructions: "Gestionale della flotta: numeri per station, in sola lettura. null vuol dire dato mancante, non zero. Amazon e GLS non si sommano." };

const STRUMENTI: Strumento[] = [{
  name: "stato_flotta", title: "Stato di flotta e rotte",
  description: "Numeri di adesso per station: furgoni in flotta, visti dal GPS, in movimento (inMoto), senza segnale da oltre un giorno (muti); rotte Amazon contro il forecast, in numero e in %, della settimana in corso (solo giorni chiusi e scaricati) e di oggi (provvisorie, dall'ultimo giro del portale: le rotte in programma, cioè quelle che hanno già l'autista e quelle non ancora partite anche se l'autista sul portale non c'è ancora). lateCancel = rotte annullate in ritardo da Amazon (AMZL Late Cancel, da Harmony), per ogni station e nel totale: in rotte.ieri (il giorno prima: il dato più fresco, non esiste in diretta), in rotte.settimana (giorni chiusi) e in rotte.oggi (quasi sempre null). rotte.soglie = soglie del semaforo, in % di scostamento dal forecast, calcolate sullo storico dell'ultimo anno per ogni station e per il totale: «giorno» per il numero di oggi, «settimana» per quello della settimana (contata fino allo stesso giorno); gialla sotto «giallo» (ci è finito il 30% dei giorni), rossa sotto «rosso» (il 10%), «campione» = giorni o settimane usati; null = non calcolate o storico troppo corto. tipi = le stesse rotte divise per tipo di servizio, in ogni station e nel totale di rotte.settimana e rotte.oggi; ogni tipo ha la sua tariffa e si confronta con sé stesso: tipi.next (Next Day a blocco pieno, SENZA la micro cargo: rotte, forecast delle sole Next, differenza, differenzaPct, lateCancel = annullate di tutte le next day, micro cargo compresa), tipi.same (Same Day: rotte, lateCancel), tipi.swa (MFN pickup, contate anche se tra i servizi esclusi: rotte, lateCancel), tipi.cargo (micro cargo, oggi solo DLO4: cargo bike, 2 blocchi = 1 rotta, più Micro Oversize; rotte, forecast = quelle che Amazon prevede per il cargo bike, differenza, differenzaPct), tipi.altro (rotte con un tipo di servizio non riconosciuto, di solito il tipo vuoto sul portale); next.rotte + same.rotte + swa.rotte + cargo.rotte + altro = rotte della stessa riga. Le annullate per tipo sono null finché Harmony non le ha salvate divise. In rotte.soglie, ogni station e ogni totale ha anche next = { giallo, rosso, campione }: le stesse soglie ricalcolate sullo scostamento delle sole Next Day a blocco pieno (senza la micro cargo) dal loro forecast (null se lo storico non ha il tipo di servizio); si usano con tipi.next.differenzaPct. Nessun parametro. null = dato mancante, non zero.",
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  async leggi() {
    // le rotte non devono fermare i furgoni: se non si leggono, il campo è null
    const [flotta, rotte] = await Promise.all([flottaAdesso(), rotteWidgetAdesso().catch(() => null)]);
    return { ...flotta, rotte };
  },
}];

/**
 * Connettore per Claude (MCP). Fuori dal login del sito perché lo chiama Claude, non un browser: entra solo chi ha il codice
 * generato dal super admin in Configurazione («Authorization: Bearer …»). Sola lettura, solo conteggi per station: mai targhe,
 * posizioni, autisti, persone o importi. Uno strumento o un campo nuovo lo decide il titolare.
 */
export async function POST(req: NextRequest) {
  if (!(await accessoConnettore(req.headers.get("authorization")).catch(() => false))) {
    return NextResponse.json({ errore: "codice mancante o non valido" }, { status: 401, headers: { ...INTESTAZIONI, "WWW-Authenticate": 'Bearer realm="FleetDSP"' } });
  }
  const testo = await req.text();
  if (testo.length > MAX_BYTE) return NextResponse.json(erroreMcp(null, -32600, "Richiesta troppo grande"), { status: 413, headers: INTESTAZIONI });
  let corpo: unknown;
  try { corpo = JSON.parse(testo); } catch { return NextResponse.json(erroreMcp(null, -32700, "JSON non valido"), { status: 400, headers: INTESTAZIONI }); }
  // la versione 2025-03-26 ammette più messaggi insieme
  if (Array.isArray(corpo)) {
    if (!corpo.length || corpo.length > 10) return NextResponse.json(erroreMcp(null, -32600, "Richiesta non valida"), { status: 400, headers: INTESTAZIONI });
    const r = (await Promise.all(corpo.map((m) => rispondiMcp(m, SERVER, STRUMENTI)))).filter((x) => x !== null);
    return r.length ? NextResponse.json(r, { headers: INTESTAZIONI }) : new NextResponse(null, { status: 202, headers: INTESTAZIONI });
  }
  const r = await rispondiMcp(corpo, SERVER, STRUMENTI);
  return r ? NextResponse.json(r, { headers: INTESTAZIONI }) : new NextResponse(null, { status: 202, headers: INTESTAZIONI });
}

/** Nessun flusso dal server e nessuna sessione: solo POST. */
const soloPost = () => NextResponse.json({ errore: "solo POST" }, { status: 405, headers: { ...INTESTAZIONI, Allow: "POST" } });
export const GET = soloPost;
export const DELETE = soloPost;

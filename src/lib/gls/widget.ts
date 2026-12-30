import "server-only";
import { unstable_cache } from "next/cache";
import { festiviGls } from "@/lib/gls/file";
import { datiControlloGls } from "@/lib/gls/controllo";
import { widgetGls, type WidgetGls } from "@/domain/gls/widgetGls";
import { liveGls } from "@/lib/gls/bettermile";
import { oggiRoma } from "@/lib/portale-sync/server";

/** GLS per il connettore. Il widget chiede ogni quarto d'ora: il conto si tiene per un quarto d'ora, così non si rifà ogni volta. */
/** Il provvisorio di oggi si legge sempre fresco. */
export async function glsWidgetAdesso(oggi = oggiRoma()): Promise<WidgetGls> {
  const [w, live] = await Promise.all([dalMandato(oggi), liveGls(oggi).catch(() => null)]);
  return { ...w, oggi: { ...w.oggi, live } };
}
const dalMandato = (oggi: string): Promise<WidgetGls> =>
  unstable_cache(async () => { const d = await datiControlloGls(oggi), anno = Number(oggi.slice(0, 4)); return widgetGls(d.righe, d.soglie, oggi, new Set([...festiviGls(anno - 1), ...festiviGls(anno)])); }, ["gls-widget", "1", oggi], { revalidate: 900 })();

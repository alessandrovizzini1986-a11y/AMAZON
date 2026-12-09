import "server-only";
import webpush from "web-push";
import { db } from "@/lib/db";

/** Chiavi VAPID del sito: si creano la prima volta e restano nel database. */
export async function chiaviPush(): Promise<{ pubblica: string; privata: string }> {
  const c = await db.pushChiave.findUnique({ where: { id: "vapid" } });
  if (c) return c;
  const k = webpush.generateVAPIDKeys();
  await db.pushChiave.upsert({ where: { id: "vapid" }, create: { id: "vapid", pubblica: k.publicKey, privata: k.privateKey }, update: {} });
  return (await db.pushChiave.findUniqueOrThrow({ where: { id: "vapid" } }));
}

export type MessaggioPush = { titolo: string; testo: string; url: string; tag?: string };

/** Notifica sul telefono (e sui PC) iscritti di questi utenti. Le iscrizioni scadute si tolgono. Torna quanti invii riusciti. */
export async function inviaPush(userIds: string[], m: MessaggioPush): Promise<number> {
  if (!userIds.length) return 0;
  const iscr = await db.pushIscrizione.findMany({ where: { userId: { in: userIds } } });
  if (!iscr.length) return 0;
  const k = await chiaviPush();
  webpush.setVapidDetails(process.env.NEXT_PUBLIC_SITE_URL ?? "https://amazon-alpha-khaki.vercel.app", k.pubblica, k.privata);
  let ok = 0;
  await Promise.all(iscr.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: m.titolo, body: m.testo.slice(0, 400), url: m.url, tag: m.tag }), { TTL: 6 * 3600 });
      ok++;
    } catch (e) {
      const st = (e as { statusCode?: number }).statusCode;
      if (st === 404 || st === 410) await db.pushIscrizione.delete({ where: { id: s.id } }).catch(() => undefined);
    }
  }));
  return ok;
}

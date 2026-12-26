"use client";

import { useEffect, useState } from "react";
import { chiavePubblicaPush, disiscriviPush, iscriviPush } from "@/app/(app)/notifiche/actions";

const base64ToUint8 = (b: string) => { const p = "=".repeat((4 - (b.length % 4)) % 4); const r = atob((b + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };

/** Pulsante per ricevere gli avvisi del sito come notifiche su questo telefono o PC. */
export function AttivaNotifiche() {
  const [stato, setStato] = useState<"..." | "no" | "ios" | "spente" | "attive" | "negate" | "errore">("...");
  const [lavoro, setLavoro] = useState(false);
  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        const ios = /iphone|ipad/i.test(navigator.userAgent) && !(navigator as { standalone?: boolean }).standalone;
        setStato(ios ? "ios" : "no"); return;
      }
      if (Notification.permission === "denied") { setStato("negate"); return; }
      const reg = await navigator.serviceWorker.getRegistration("/");
      setStato((await reg?.pushManager.getSubscription()) ? "attive" : "spente");
    })().catch(() => setStato("no"));
  }, []);
  const attiva = async () => {
    setLavoro(true);
    try {
      if ((await Notification.requestPermission()) !== "granted") { setStato("negate"); return; }
      const reg = await navigator.serviceWorker.register("/notifiche-sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToUint8(await chiavePubblicaPush()) });
      const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      await iscriviPush({ endpoint: j.endpoint, keys: j.keys, dove: navigator.userAgent.slice(0, 200) });
      setStato("attive");
    } catch { setStato("errore"); } finally { setLavoro(false); }
  };
  const spegni = async () => {
    setLavoro(true);
    try { const reg = await navigator.serviceWorker.getRegistration("/"); const sub = await reg?.pushManager.getSubscription(); if (sub) { await disiscriviPush(sub.endpoint); await sub.unsubscribe(); } setStato("spente"); } finally { setLavoro(false); }
  };
  if (stato === "...") return null;
  if (stato === "attive") return <span className="text-sm text-ok">🔔 Notifiche attive su questo dispositivo <button type="button" className="ml-2 underline text-ink-muted" disabled={lavoro} onClick={spegni}>spegni</button></span>;
  if (stato === "ios") return <span className="text-sm text-ink-muted">Su iPhone le notifiche arrivano solo se il sito è sulla schermata Home: in Safari tocca Condividi → «Aggiungi alla schermata Home», apri il sito da lì e premi qui di nuovo.</span>;
  if (stato === "negate") return <span className="text-sm text-warn">Le notifiche di questo sito sono bloccate. {/iphone|ipad/i.test(navigator.userAgent) ? "Apri Impostazioni → Notifiche, scegli il sito e consentile." : "Tocca il simbolo accanto all'indirizzo, in alto, e consentile."} Poi ricarica la pagina.</span>;
  if (stato === "errore") return <span className="text-sm text-warn">Non sono riuscito ad attivare le notifiche: ricarica la pagina e riprova.</span>;
  if (stato === "no") return <span className="text-sm text-ink-muted">Questo browser non riceve notifiche.</span>;
  return <button type="button" className="btn-secondary" disabled={lavoro} onClick={attiva}>🔔 Ricevi gli avvisi su questo telefono o computer</button>;
}

"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { cambiaDomande } from "../../actions";

/** Dal test si torna al testo: le domande cambieranno al rientro (la lezione da superare conta un tentativo). */
export function Rileggi({ corso, slug, conta, href }: { corso: string; slug: string; conta: boolean; href: string }) {
  const router = useRouter();
  const [attesa, parti] = useTransition();
  const vai = () => {
    if (conta && !window.confirm("Torni a rileggere la lezione: quando rientri nel test le domande saranno diverse. Vuoi continuare?")) return;
    parti(async () => { if (conta) await cambiaDomande({ corso, slug }).catch(() => undefined); router.push(href); });
  };
  return <button type="button" className="btn-secondary" disabled={attesa} onClick={vai}>← Rileggi la lezione</button>;
}

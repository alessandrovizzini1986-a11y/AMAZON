"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { segnaLetta } from "../../actions";

/** Corso guida: niente esercizi, si segna la lezione come letta e si va avanti. */
export function HoLetto({ corso, slug, letta, dopo }: { corso: string; slug: string; letta: boolean; dopo: { href: string; titolo: string } | null }) {
  const router = useRouter();
  const [fatto, setFatto] = useState(letta);
  const [attesa, parti] = useTransition();
  return (
    <div className="card flex flex-wrap items-center gap-3 p-4">
      {fatto ? <p className="mr-auto font-semibold text-ok">Lezione letta ✓</p>
        : <button type="button" className="btn-secondary mr-auto" disabled={attesa} onClick={() => parti(async () => { await segnaLetta({ corso, slug }); setFatto(true); router.refresh(); })}>{attesa ? "Salvo…" : "Ho letto"}</button>}
      {dopo ? <Link href={dopo.href} className="btn-primary">Avanti: {dopo.titolo}</Link> : <Link href="/corsi" className="btn-primary">Torna ai corsi</Link>}
    </div>
  );
}

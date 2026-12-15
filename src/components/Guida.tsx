"use client";

import { usePathname, useRouter } from "next/navigation";
import { Suggerimento } from "./Suggerimento";
import { usePuoAprire } from "./FontiVisibili";
import { fontiDaTesto, type Fonte } from "@/domain/fonti";
import { RigaSigle } from "./Sigle";

/**
 * La "i" standard accanto a un titolo o a un numero: dice cosa si sta guardando, da dove arriva il dato,
 * come è calcolato e perché è lì. Regola del titolare: ogni pagina la mette su ogni riquadro e tabella.
 *
 * In fondo ha "Vai alla fonte": le pagine del sito dove quel dato si vede all'origine. Si ricavano dal testo di `da`
 * (src/domain/fonti.ts); `fonte` le sostituisce quando serve un collegamento più preciso (per esempio già filtrato).
 */
export function Guida({ cosa, da, come, perche, fonte }: { cosa: string; da: string; come?: string; perche?: string; fonte?: Fonte | Fonte[] }) {
  // il contenuto (e la ricerca delle fonti) si prepara solo quando la "i" si apre: una pagina ne ha decine
  return (
    <Suggerimento etichetta="Cosa sto guardando?">
      <span className="block"><b>Cosa vedi:</b> {cosa}</span>
      <span className="mt-1.5 block"><b>Da dove arriva:</b> {da}</span>
      {come && <span className="mt-1.5 block"><b>Come si calcola:</b> {come}</span>}
      {perche && <span className="mt-1.5 block"><b>Perché è qui:</b> {perche}</span>}
      <RigaSigle testi={[cosa, da, come, perche]} />
      <VaiAllaFonte da={da} fonte={fonte} />
    </Suggerimento>
  );
}

/** "Vai alla fonte": le pagine dove il dato si vede all'origine, tra quelle che l'utente può aprire. */
function VaiAllaFonte({ da, fonte }: { da: string; fonte?: Fonte | Fonte[] }) {
  const qui = usePathname() ?? "", router = useRouter(), puoAprire = usePuoAprire();
  const fonti = (fonte ? (Array.isArray(fonte) ? fonte : [fonte]) : fontiDaTesto(da, qui)).filter((f) => puoAprire(f.href));
  // non un <a>: la "i" sta spesso dentro un riquadro che è già un collegamento
  const vai = (href: string) => (e: React.SyntheticEvent) => { e.preventDefault(); e.stopPropagation(); router.push(href); };
  if (!fonti.length) return null;
  return (
    <span className="mt-2 block border-t border-line pt-2">
      <b>Vai alla fonte:</b>{" "}
      {fonti.map((f, i) => (
        <span key={f.href}>{i > 0 && " · "}<span role="link" tabIndex={0} data-fonte={f.href} onClick={vai(f.href)} onKeyDown={(e) => { if (e.key === "Enter") vai(f.href)(e); }} className="cursor-pointer font-semibold text-brand underline underline-offset-2">{f.nome}</span></span>
      ))}
    </span>
  );
}

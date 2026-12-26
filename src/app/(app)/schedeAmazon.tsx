import type { Role } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { can, type Action } from "@/lib/rbac";
import { bloccato, GRUPPI, nascostiMenu } from "@/components/navModel";
import type { Scheda } from "@/domain/schede";
import { schedeCarburante } from "./schedeCarburante";
import { SchedeDoppie } from "./SchedeDoppie";

type Utente = { role: Role; nascosti?: string[]; fuoriMenu?: string[] };
type Pagina = Scheda & { perm: Action };

/**
 * Le pagine che stanno sotto una voce del gruppo Amazon: la seconda riga di schede, solo su quelle pagine. La voce stessa è la
 * prima. I Rimborsi, che nel menu sono una voce, qui stanno con il Fatturato.
 */
const SOTTO: Record<string, Pagina[]> = {
  "/fatture-amazon": [
    { href: "/fatture-amazon", label: "Fatture", exact: true, perm: "fatture.registro" },
    { href: "/fatture-amazon/importa", label: "Importa PDF", perm: "fatture.import" },
    { href: "/fatture-amazon/registro", label: "Registro", perm: "fatture.registro" },
    { href: "/fatture-amazon/allinea", label: "Controllo con il tuo file", perm: "fatture.allinea" },
  ],
  "/fatture-amazon/fatturato": [
    { href: "/fatture-amazon/fatturato", label: "Fatturato", perm: "fatturato.view" },
    { href: "/fatture-amazon/contestare", label: "Da contestare", perm: "fatturato.view" },
    { href: "/fatture-amazon/tagli", label: "Tagli della mattina", perm: "fatturato.view" },
    { href: "/fatture-amazon/tariffe", label: "Tariffe", perm: "fatturato.view" },
    { href: "/fatture-amazon/rimborsi", label: "Rimborsi", perm: "fatturato.view" },
  ],
  // Autisti e Autisti da collegare sono solo del super admin (nomi dei driver): per gli altri stanno tra le pagine nascoste
  "/costo-pacco": [
    { href: "/costo-pacco", label: "Costo di un pacco", exact: true, perm: "costi.view" },
    { href: "/costo-pacco/driver", label: "Autisti", perm: "costi.view" },
    { href: "/costo-pacco/collegamento", label: "Autisti da collegare", perm: "costi.view" },
    { href: "/costo-pacco/qualita", label: "Dati di Amazon: manca qualcosa?", perm: "costi.view" },
  ],
};
/** Le voci del menu che stanno già nella seconda riga di un'altra. */
const GIA_SOTTO = new Set(Object.entries(SOTTO).flatMap(([voce, pagine]) => pagine.map((p) => p.href).filter((h) => h !== voce)));

/**
 * Le schede di Amazon (titolare 24/12/2026, come per GLS): la stessa riga su tutte le pagine del gruppo, che stanno in cartelle
 * diverse. Sono le voci del gruppo Amazon che l'utente apre davvero (permessi, voci nascoste; Rotte fatte, Premi di Natale e Come ci giudica Amazon
 * solo a chi fa il giro del portale). Una voce con più pagine porta con sé la seconda riga (`sotto`); se la voce è nascosta
 * all'utente ma le sue pagine no, la scheda apre la prima che resta.
 */
export function schedeAmazon(user: Utente): Scheda[] {
  const nascosti = nascostiMenu(user);
  const apre = (p: { href: string; perm: Action }) => can(user, p.perm) && !nascosti.includes(p.href) && !bloccato(p.href, nascosti);
  // «Carburante e km» sta nella sezione Gasolio: torna qui solo per chi non vede le altre due pagine
  const carburante = schedeCarburante(user).sola.filter((s) => s.href.startsWith("/fatture-amazon"));
  return (GRUPPI.find((g) => g.id === "amazon")?.voci ?? []).filter((v) => !GIA_SOTTO.has(v.href)).flatMap((v): Scheda[] => {
    if (!SOTTO[v.href]) return apre(v) ? [{ href: v.href, label: v.short ?? v.label }] : [];
    const sotto: Scheda[] = [...SOTTO[v.href].filter(apre).map(({ perm: _perm, ...s }) => s), ...(v.href === "/fatture-amazon/fatturato" ? carburante : [])];
    return sotto.length ? [{ href: sotto[0].href, label: sotto[0].label, sotto }] : [];
  });
}

/** Le schede in cima alle pagine di Amazon, dal layout di ogni cartella. Sulle pagine del carburante ci sono quelle del carburante. */
export async function SchedeAmazon() {
  const user = await requireUser();
  return <SchedeDoppie etichetta="Pagine di Amazon" schede={schedeAmazon(user)} invece={schedeCarburante(user).invece} />;
}

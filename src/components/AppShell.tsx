import { FontiVisibili } from "./FontiVisibili";
import { TabelleMobile } from "./TabelleMobile";
import { TotaleVisibile } from "./TotaleVisibile";
import Link from "next/link";
import type { SessionUser } from "@/lib/auth";
import { logoutAction } from "@/app/login/actions";
import { BottomGruppoLink } from "./NavLink";
import { NavIcon } from "./icons";
import { GRUPPI_DESTRA, GRUPPO_TESSERE, bloccato, comeVoceMenu, conProposta, menuPer, nascostiElenchi, nascostiMenu, pagineApribili, pagineCercabili, vociBarra } from "./navModel";
import { can } from "@/lib/rbac";
import { Campanella } from "./Campanella";
import { CercaPagine } from "./CercaPagine";
import { Assistente } from "./Assistente";
import { puoUsareAssistente } from "@/domain/assistente";
import { MenuMobile, GruppoMenu } from "./MenuMobile";
import { MenuAttivoBarra } from "./MenuAttivo";
import { MarcaScroll } from "./MarcaScroll";
import { GuardiaStagista } from "./GuardiaStagista";
import { TracciaUso } from "./TracciaUso";
import { BarraCaricamento } from "./BarraCaricamento";
import { Interfaccia } from "./Interfaccia";
import { Addobbi } from "./natale/Addobbi";
import { Suspense } from "react";
import { Passa } from "./Passa";
import { NOME_RUOLO, eRuoloGls, ruoloChiuso } from "@/domain/ruoli";
import { BarraGuardaCome } from "./GuardaCome";

const ROLE_LABEL: Record<SessionUser["role"], string> = NOME_RUOLO;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "U";
}

/**
 * Guscio dell'app: barra in alto con i gruppi del menu (tendine per tema), su telefono header compatto
 * + barra in basso con i primi 4 gruppi e "Menu". Gestione (solo admin) a destra, separata.
 */
export function AppShell({ user, fileGls, children }: { user: SessionUser; /** apre File GLS (`apreFileGls`): è un elenco di persone, dal ruolo non si vede */ fileGls: boolean; children: React.ReactNode }) {
  // il menu non disegna le voci «fuori menu» dell'utente (vedi FUORI_MENU_SUPER); la ricerca, più sotto, le trova lo stesso
  const nelMenu = nascostiMenu(user);
  const base = [...menuPer(user.role, nelMenu), ...(user.gasolio ? [GRUPPO_TESSERE] : [])], gruppi = user.proposta ? conProposta(base) : base;
  const operativi = gruppi.filter((g) => !GRUPPI_DESTRA.includes(g.id)), destra = gruppi.filter((g) => GRUPPI_DESTRA.includes(g.id));
  const pagine = pagineCercabili(user.role, nascostiElenchi(user));
  // le persone si cercano solo per il super admin (scelta del titolare): il testo della casella lo dice
  const segnaposto = `Cosa cerchi? Una pagina, una targa${user.superAdmin ? ", una persona" : ""}…`;
  const { barra } = vociBarra(user.role, 4, nelMenu);
  const gruppiBarra = gruppi.filter((g) => barra.some((b) => b.gruppo === g.id));
  // tablet: i primi 4 gruppi in vista, gli altri (e la gestione) in "Altro"
  // chi segue GLS ha gruppi con il nome lungo: con quattro la barra usciva dallo schermo di un tablet
  const inVista = eRuoloGls(user.role) ? 2 : 4, tabletVista = operativi.slice(0, inVista), tabletAltro = [...operativi.slice(inVista), ...destra];

  return (
    <div className="min-h-screen">
      {/* Passa: i figli di ogni elemento del guscio passano da un componente, vedi components/Passa.tsx */}
      <Passa>
      {user.role === "STAGISTA" && <GuardiaStagista />}
      <TracciaUso />
      <header className="sticky top-0 z-20 border-b border-line bg-surface-raised print:hidden">
        <Passa>
        {user.guardaTitolare && <BarraGuardaCome nome={user.name} ruolo={ROLE_LABEL[user.role]} />}
        <Addobbi />
        <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-3 px-4 md:h-[68px] md:gap-4 md:px-8">
          <Passa>
          {/* il nome scritto sta solo dove c'è posto: menu, avvisi, «Chiedi» e «Cerca» servono di più, e senza questa regola la barra usciva dallo schermo (misurato il 26/12/2026: 402 punti su 390) */}
          <Link href="/" aria-label="FleetDSP, pagina iniziale" className="flex items-center gap-3">
            <div className="brand-mark relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[15px] font-bold md:h-9 md:w-9 md:text-[17px]" data-logo-natale="piccolo">F</div>
            <div className="hidden text-[17px] font-bold tracking-tight sm:block md:hidden lg:block lg:text-lg xl:hidden">FleetDSP</div>
          </Link>

          <nav data-tour="menu" className="hidden flex-1 items-center gap-1 xl:flex" aria-label="Menu principale">
            <Passa>
            {operativi.map((g) => <GruppoMenu key={g.id} gruppi={[comeVoceMenu(g)]} etichetta={g.label} tutti={gruppi} />)}
            {destra.length > 0 && <><span aria-hidden className="mx-2 h-6 w-px bg-line" />{destra.map((g) => <GruppoMenu key={g.id} gruppi={[comeVoceMenu(g)]} etichetta={g.label} tutti={gruppi} allineaDestra />)}</>}
            </Passa>
          </nav>
          <nav data-tour="menu" className="hidden flex-1 items-center gap-1 md:flex xl:hidden" aria-label="Menu principale">
            <Passa>
            {tabletVista.map((g) => <GruppoMenu key={g.id} gruppi={[comeVoceMenu(g)]} etichetta={g.label} tutti={gruppi} />)}
            {tabletAltro.length > 0 && <GruppoMenu gruppi={tabletAltro.map(comeVoceMenu)} etichetta="Altro" tutti={gruppi} allineaDestra />}
            </Passa>
          </nav>

          <div data-tour="account" className="ml-auto flex items-center gap-1.5 md:ml-0">
            <Passa>
            {/* posto dell'albero di Natale (components/natale): vuoto e nascosto fuori stagione */}
            <span data-albero-natale className="empty:hidden" />
            <Campanella />
            {/* assistente con intelligenza artificiale: compare solo quando la chiave Anthropic è impostata sul server */}
            {!!process.env.ANTHROPIC_API_KEY && (puoUsareAssistente(user.role) || !!user.proposta) && <Assistente tariffa={!puoUsareAssistente(user.role)} />}
            {/* gli operations e chi segue le penali di GLS hanno poche pagine in tutto: niente ricerca */}
            {pagine.length > 2 && !ruoloChiuso(user.role) && <CercaPagine pagine={pagine} segnaposto={segnaposto} />}
            <Link
              href="/account"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#d5dbe3] text-xs font-semibold text-ink transition-colors hover:border-brand hover:text-brand md:h-10 md:w-10 md:text-sm"
              title={`${user.name} · ${ROLE_LABEL[user.role]}`}
              aria-label={`Account di ${user.name}`}
            >
              {initials(user.name)}
            </Link>
            {/* mentre si guarda come un altro si esce da «Torna al mio accesso», non dal sito */}
            {!user.guardaTitolare && <form action={logoutAction}>
              <button
                className="flex h-9 w-9 items-center justify-center rounded-control text-ink-muted transition-colors hover:bg-surface hover:text-ink"
                title="Esci"
                aria-label="Esci"
              >
                <NavIcon name="logout" className="h-4 w-4" />
              </button>
            </form>}
            </Passa>
          </div>
          </Passa>
        </div>
        </Passa>
      </header>

      <Suspense fallback={null}><BarraCaricamento /></Suspense>
      <Suspense fallback={null}><Interfaccia /></Suspense>
      <main className="mx-auto max-w-[1240px] px-4 pb-24 pt-6 md:px-8 md:pb-16 md:pt-10 print:max-w-none print:p-0"><FontiVisibili nascoste={user.nascosti ?? []} apribili={pagineApribili(user, fileGls)} solo={ruoloChiuso(user.role)}>{children}</FontiVisibili></main>
      <TabelleMobile />
      <TotaleVisibile />

      <MarcaScroll />
      {/* bottom nav mobile: i primi 4 gruppi + Menu con tutte le voci per gruppo */}
      <nav data-tour="menu" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-surface-raised pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
        <Passa>
        {gruppiBarra.map((g) => <BottomGruppoLink key={g.id} gruppo={g} tutti={gruppi} />)}
        {gruppi.flatMap((g) => g.items).length > gruppiBarra.length && <MenuAttivoBarra gruppi={gruppi} inBarra={gruppiBarra.map((g) => g.id)} utente={{ nome: user.name, ruolo: ROLE_LABEL[user.role] }} pagine={ruoloChiuso(user.role) ? [] : pagine} segnaposto={segnaposto} />}
        </Passa>
      </nav>
      </Passa>
    </div>
  );
}

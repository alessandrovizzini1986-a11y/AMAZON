import { STATIONS } from "@/domain/presenze/regole";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, StatusBadge, SourceNote } from "@/components/ui";
import { createUserAction, toggleUserActiveAction, resetUserPasswordAction, changeUserRoleAction, setUserPasswordAction, setUserMenuAction } from "./actions";
import { nascosteFuoriMenu, vociDelRuolo } from "@/components/navModel";
import { Aiuto } from "@/components/Aiuto";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import type { Role } from "@prisma/client";
import Link from "next/link";

import { NOME_RUOLO } from "@/domain/ruoli";
import { fraseUtenti } from "./sintesi";

export const dynamic = "force-dynamic";

const ROLE_LABEL = NOME_RUOLO;

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; nuovo?: string; created?: string; ok?: string; menu?: string; q?: string; ruolo?: string }>;
}) {
  const io = await requireRole("ADMIN");
  const params = await searchParams;
  const ruolo = params.ruolo && Object.hasOwn(ROLE_LABEL, params.ruolo) ? (params.ruolo as Role) : undefined;
  const cerca = params.q?.trim() || undefined;

  const [users, stations] = await Promise.all([
    db.user.findMany({
      where: {
        ...(ruolo ? { role: ruolo } : {}),
        ...(cerca ? { OR: [{ firstName: { contains: cerca, mode: "insensitive" } }, { lastName: { contains: cerca, mode: "insensitive" } }, { email: { contains: cerca, mode: "insensitive" } }] } : {}),
      },
      include: { station: true }, orderBy: [{ role: "asc" }, { lastName: "asc" }],
    }),
    db.station.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
  ]);

  return (
    <div>
      <PageHeader pagina="/users" title="Utenti e accessi" subtitle="Gestione account per ruolo: puoi cambiare ruolo e impostare una password a scelta. Il super admin decide, con le spunte in «Menu che vede», quali voci vede ogni persona. Le password sono salvate cifrate, quindi nessuno può rileggerle: se una persona la dimentica, gliene imposti una nuova." action={<a href="#crea" className="btn-secondary">Crea un utente</a>} />

      {params.error && <p className="mb-4 text-sm text-danger bg-danger-soft rounded-control px-3 py-2">{params.error}{params.nuovo === "1" && <> <a href="#crea" className="font-semibold underline">Torna al modulo</a></>}</p>}
      {params.ok && <p className="mb-4 text-sm bg-ok-soft text-ok rounded-control px-3 py-2">{params.ok}</p>}
      {params.created && (
        <p className="mb-4 text-sm bg-ok-soft text-ok rounded-control px-3 py-2 font-mono">{params.created} <span className="font-sans">(conservare e comunicare in modo sicuro)</span></p>
      )}

      <p className="mb-3 text-base font-semibold">{fraseUtenti(users, !!(cerca || ruolo))}</p>
      <div className="mb-2 flex items-center gap-1 text-sm font-semibold">Account <Guida
        cosa="Chi può entrare nel sito, con ruolo, stazione e stato. Da ogni riga cambi ruolo, disattivi, imposti una password e, se sei super admin, scegli le voci di menu che quella persona vede."
        da="Gli account creati in fondo a questa pagina («Crea un utente») o con l'import iniziale."
        come="Ordinati per ruolo e cognome. La ricerca guarda nome, cognome ed email; il filtro tiene un solo ruolo."
        perche="Per gestire gli accessi in un posto solo. Ogni modifica resta scritta in «Chi ha fatto cosa»."
        fonte={{ href: "/audit?entity=User", nome: "Chi ha fatto cosa, solo gli utenti" }}
      /></div>
      <form method="get" className="mb-3 flex flex-wrap gap-2">
        <input className="input max-w-60" name="q" defaultValue={cerca ?? ""} placeholder="Cerca nome o email" />
        <select className="input max-w-52" name="ruolo" defaultValue={ruolo ?? ""}>
          <option value="">Tutti i ruoli</option>
          {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button className="btn-secondary">Cerca</button>
        {(cerca || ruolo) && <Link href="/users" className="btn-secondary">Togli filtri</Link>}
      </form>
      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr><th>Nome</th><th>Email</th><th colSpan={2}>Ruolo e stazione</th><th>Stato</th><th>Azioni</th></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} id={`u-${u.id}`} className="scroll-mt-24">
                <td className="font-semibold">{u.lastName} {u.firstName}{u.superAdmin && <span className="ml-2 rounded bg-brand-soft px-1.5 py-0.5 text-[11px] font-semibold text-brand">Super admin</span>}</td>
                <td className="text-xs">{u.email}</td>
                <td colSpan={2}>
                  <form action={changeUserRoleAction.bind(null, u.id)} className="flex flex-wrap items-center gap-2">
                    <select className="input h-9 w-44 py-0 text-xs" name="role" defaultValue={u.role} aria-label={`Ruolo di ${u.firstName} ${u.lastName}`}>
                      {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                    <select className="input h-9 w-28 py-0 text-xs" name="stationId" defaultValue={u.stationId ?? ""} aria-label="Stazione">
                      <option value="">—</option>
                      {stations.map((s) => <option key={s.id} value={s.id}>{s.code}</option>)}
                    </select>
                    <details className="w-full text-xs" open={u.role === "OPERATIONS"}>
                      <summary className="cursor-pointer text-ink-muted">Station per il ruolo Operations{u.role === "OPERATIONS" ? `: ${u.stazioni.join(", ") || "nessuna"}` : ""}</summary>
                      <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1">{STATIONS.map((st) => <label key={st} className="flex items-center gap-1"><input type="checkbox" name="stazioni" value={st} defaultChecked={u.stazioni.includes(st)} /> {st}</label>)}</span>
                    </details>
                    <button className="btn-secondary py-1 px-2 text-xs">Salva ruolo</button>
                  </form>
                </td>
                <td><StatusBadge tone={u.active ? "ok" : "danger"}>{u.active ? "attivo" : "disattivato"}</StatusBadge>{u.deveCambiarePassword && <span className="mt-1 block text-[11px] text-ink-muted">deve ancora cambiare la password</span>}</td>
                <td>
                  <div className="flex gap-2">
                    <form action={toggleUserActiveAction.bind(null, u.id)}>
                      <button className="btn-secondary py-1 px-2 text-xs">{u.active ? "Disattiva" : "Riattiva"}</button>
                    </form>
                    <form action={resetUserPasswordAction.bind(null, u.id)}>
                      <button className="btn-secondary py-1 px-2 text-xs whitespace-nowrap">Reset password</button>
                    </form>
                  </div>
                  <form action={setUserPasswordAction.bind(null, u.id)} className="mt-2 flex gap-2">
                    <input className="input h-9 w-44 py-0 text-xs" name="password" type="text" minLength={8} maxLength={100} required autoComplete="off" placeholder="Nuova password (min 8)" aria-label={`Nuova password per ${u.firstName} ${u.lastName}`} />
                    <button className="btn-secondary py-1 px-2 text-xs whitespace-nowrap">Imposta password</button>
                  </form>
                  {/* le spunte del menu si disegnano solo per la persona aperta (?menu=): per tutti insieme la pagina pesava il doppio */}
                  {io.superAdmin && !u.superAdmin && params.menu !== u.id && (
                    <Link href={`/users?menu=${u.id}#u-${u.id}`} className="mt-2 block text-xs font-semibold text-brand" title="Apre le spunte delle voci di menu di questa persona">▸ Menu che vede{u.menuNascosti.length ? ` (${u.menuNascosti.length} nascosti)` : " (tutti)"}</Link>
                  )}
                  {io.superAdmin && !u.superAdmin && params.menu === u.id && (
                    <details className="mt-2" open>
                      <summary className="cursor-pointer text-xs font-semibold text-brand">Menu che vede{u.menuNascosti.length ? ` (${u.menuNascosti.length} nascosti)` : " (tutti)"}</summary>
                      <form action={setUserMenuAction.bind(null, u.id)} className="mt-2 flex flex-col gap-2 rounded-control border border-line p-3">
                        {vociDelRuolo(u.role).map((g) => (
                          <fieldset key={g.id}>
                            <legend className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{g.label}</legend>
                            <div className="flex flex-wrap gap-x-4 gap-y-1">
                              {g.items.map((i) => (
                                <label key={i.href} className="flex items-center gap-1.5 text-xs">
                                  <input type="checkbox" name="v" value={i.href} defaultChecked={!u.menuNascosti.includes(i.href)} />{i.label}
                                </label>
                              ))}
                            </div>
                          </fieldset>
                        ))}
                        {nascosteFuoriMenu(u.menuNascosti).length > 0 && (
                          <fieldset>
                            <legend className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Pagine fuori dal menu, chiuse a questa persona</legend>
                            <div className="flex flex-wrap gap-x-4 gap-y-1">
                              {nascosteFuoriMenu(u.menuNascosti).map((i) => <label key={i.href} className="flex items-center gap-1.5 text-xs"><input type="checkbox" name="v" value={i.href} />{i.label}</label>)}
                            </div>
                          </fieldset>
                        )}
                        <div><button className="btn-primary py-1 px-3 text-xs">Salva menu</button></div>
                      </form>
                    </details>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="px-3 pb-3"><SourceNote>utenti del sito: {users.length} account</SourceNote></div>
      </div>

      <div className="mt-6 max-w-4xl">
        <Esplodi id="crea" titolo="Crea un utente" riassunto="nome, email e ruolo: la password temporanea compare in cima a questa pagina" aperto={params.nuovo === "1"}>
        <form action={createUserAction} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input className="input" name="email" type="email" placeholder="Email *" required />
          <input className="input" name="firstName" placeholder="Nome *" required />
          <input className="input" name="lastName" placeholder="Cognome *" required />
          <select className="input" name="role" required defaultValue="DRIVER">
            {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <select className="input" name="stationId" defaultValue="">
            <option value="">— stazione (non richiesta per Admin, Controllo presenze e Stagista) —</option>
            {stations.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
          </select>
          <input className="input" name="licenseNo" placeholder="N. patente" />
          <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm md:col-span-3">
            <legend className="text-xs font-semibold text-ink-muted">Solo per il ruolo Operations: le station che segue (vede e carica solo i tracking di queste)</legend>
            {STATIONS.map((st) => <label key={st} className="flex items-center gap-1.5"><input type="checkbox" name="stazioni" value={st} /> {st}</label>)}
          </fieldset>
          <div className="md:col-span-3"><button className="btn-primary">Crea utente</button> <Aiuto k="utenti.crea" /></div>
        </form>
        </Esplodi>
      </div>
    </div>
  );
}

import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { PasswordForm } from "./PasswordForm";
import { AttivaNotifiche } from "@/components/AttivaNotifiche";
import { NOME_RUOLO } from "@/domain/ruoli";

export const dynamic = "force-dynamic";

const ROLE_LABEL = NOME_RUOLO;

export default async function AccountPage() {
  const user = await requireUser();
  const dbUser = await db.user.findUniqueOrThrow({ where: { id: user.id }, include: { station: true } });

  // password data da altri (utenza nuova o reset): prima di tutto si cambia. requireUser tiene chiuse le altre pagine
  if (dbUser.deveCambiarePassword) {
    return (
      <div className="mx-auto max-w-md">
        <PageHeader title={`Ciao ${dbUser.firstName}, scegli la tua password`} subtitle="Quella di prima te l'ha data un altro: scegline una che conosci solo tu." />
        <section className="card p-5">
          <PasswordForm obbligato />
        </section>
        <p className="mt-3 text-[13px] text-ink-muted">Finché non la cambi le altre pagine restano chiuse. Se non ricordi la password che ti è stata data, chiedine una nuova a chi te l&apos;ha data.</p>
      </div>
    );
  }
  const stazioni = dbUser.role === "OPERATIONS" ? dbUser.stazioni : [];

  return (
    <div>
      <PageHeader title="Il mio account" subtitle="La tua password e gli avvisi su questo telefono o computer." />

      <section className="card p-5 mb-6 max-w-sm">
        <dl className="text-sm space-y-3">
          <div>
            <dt className="text-ink-muted text-xs uppercase tracking-wide">Nome</dt>
            <dd className="font-semibold">{dbUser.firstName} {dbUser.lastName}</dd>
          </div>
          <div>
            <dt className="text-ink-muted text-xs uppercase tracking-wide">Email</dt>
            <dd>{dbUser.email}</dd>
          </div>
          <div>
            <dt className="text-ink-muted text-xs uppercase tracking-wide">Ruolo</dt>
            <dd>{ROLE_LABEL[dbUser.role]}</dd>
          </div>
          {stazioni.length > 0 && (
            <div>
              <dt className="text-ink-muted text-xs uppercase tracking-wide">Station che segui</dt>
              <dd>{stazioni.join(", ")}</dd>
            </div>
          )}
          {dbUser.station && (
            <div>
              <dt className="text-ink-muted text-xs uppercase tracking-wide">Station</dt>
              <dd>{dbUser.station.code} — {dbUser.station.name}</dd>
            </div>
          )}
        </dl>
      </section>

      {/* a chi segue le penali di GLS oggi non arriva nessuna notifica: non gliele promettiamo */}
      {dbUser.role !== "GLS_PENALI" && <section id="notifiche" className="card mb-6 max-w-sm scroll-mt-28 p-5">
        <h2 className="mb-2 font-semibold">Avvisi su questo telefono o computer</h2>
        <p className="mb-3 text-sm text-ink-muted">Gli avvisi importanti ti arrivano come un messaggio, anche con il sito chiuso. Va acceso su ogni telefono o computer che usi.</p>
        <AttivaNotifiche />
      </section>}

      <section id="password" className="card max-w-sm scroll-mt-28 p-5">
        <h2 className="font-semibold mb-3">Cambia la password</h2>
        <PasswordForm />
      </section>
    </div>
  );
}

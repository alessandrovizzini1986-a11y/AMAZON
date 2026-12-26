"use client";

import { useActionState, useState } from "react";
import { changeMyPasswordAction, type ChangePasswordState } from "./actions";

export function PasswordForm({ obbligato = false }: { obbligato?: boolean }) {
  // cambio obbligato riuscito: il sito si apre da capo (la pagina d'ingresso la decide il server). Si fa qui, appena arriva
  // la risposta: la pagina intanto viene ridisegnata senza l'obbligo e questo modulo riparte da zero
  const [state, formAction, pending] = useActionState(async (prima: ChangePasswordState | undefined, fd: FormData) => {
    const r = await changeMyPasswordAction(prima, fd);
    if (r.entra) window.location.assign("/");
    return r;
  }, undefined);
  const [show, setShow] = useState(false);

  const type = show ? "text" : "password";

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label className="label" htmlFor="currentPassword">{obbligato ? "Password che ti è stata data" : "Password di adesso"}</label>
        <input className="input" id="currentPassword" name="currentPassword" type={type} autoComplete="current-password" required />
      </div>
      <div>
        <label className="label" htmlFor="newPassword">{obbligato ? "La tua nuova password (almeno 8 caratteri)" : "Nuova password (almeno 8 caratteri)"}</label>
        <input className="input" id="newPassword" name="newPassword" type={type} autoComplete="new-password" minLength={8} required />
      </div>
      <div>
        <label className="label" htmlFor="confirmPassword">Riscrivi la nuova password</label>
        <input className="input" id="confirmPassword" name="confirmPassword" type={type} autoComplete="new-password" minLength={8} required />
      </div>
      <label className="flex items-center gap-2 text-xs text-ink-muted">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
        Mostra le password
      </label>
      {state?.error && <p className="text-sm text-danger bg-danger-soft rounded-control px-3 py-2">{state.error}</p>}
      {state?.success && <p className="text-sm text-ok bg-ok-soft rounded-control px-3 py-2">{state.success}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Salvo…" : state?.entra ? "Fatto, entro nel sito…" : obbligato ? "Salva ed entra nel sito" : "Salva la nuova password"}</button>
    </form>
  );
}

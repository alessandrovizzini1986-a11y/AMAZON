"use client";

import { useEffect, useRef } from "react";
import { PAGINA_GUARDA } from "@/domain/guardaCome";

/** Il modulo di «Guarda come» che parte da solo; il pulsante resta per chi ha il browser che lo ferma. */
export function Parti({ id, nome, dove }: { id: string; nome: string; dove: string }) {
  const modulo = useRef<HTMLFormElement>(null);
  useEffect(() => { modulo.current?.submit(); }, []);
  return (
    <form ref={modulo} method="post" action={PAGINA_GUARDA}>
      <input type="hidden" name="come" value={id} />
      <input type="hidden" name="dove" value={dove} />
      <button className="btn-primary min-h-[44px]">👁 Guarda come {nome}</button>
    </form>
  );
}

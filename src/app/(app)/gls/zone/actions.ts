"use server";

import { requirePenaliGls } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { nomiAutisti } from "@/lib/gls/autistiKpi";
import { NESSUNO, nomeZonaPulito, zonaDaIndirizzo } from "@/domain/gls/zone";

type Esito = { ok: true } | { ok: false; errore: string };

/** Il nome e il titolare di una zona scritti a mano. Vuoti = tornano quelli calcolati. Nel registro restano quelli di prima. */
export async function salvaZona(x: { codice: string; nome: string; titolare: string }): Promise<Esito> {
  const user = await requirePenaliGls(), codice = zonaDaIndirizzo(String(x?.codice ?? "")), nome = nomeZonaPulito(String(x?.nome ?? "")), titolare = String(x?.titolare ?? "") || null;
  if (!codice) return { ok: false, errore: "Questa zona non esiste." };
  if (titolare && titolare !== NESSUNO && !(await nomiAutisti()).has(titolare)) return { ok: false, errore: "Non conosco questa persona: ricarica la pagina." };
  const prima = await db.glsZonaScelta.findUnique({ where: { codice } });
  if ((prima?.nome ?? null) === nome && (prima?.titolare ?? null) === titolare) return { ok: true };
  if (!nome && !titolare) await db.glsZonaScelta.deleteMany({ where: { codice } });
  else { const dati = { nome, titolare, da: user.name, il: new Date() }; await db.glsZonaScelta.upsert({ where: { codice }, create: { codice, ...dati }, update: dati }); }
  await audit({ userId: user.id, action: "gls.zone.zona", entity: "GlsZonaScelta", entityId: codice, meta: { prima: { nome: prima?.nome ?? null, titolare: prima?.titolare ?? null }, dopo: { nome, titolare } } });
  return { ok: true };
}

/** Un autista segnato a mano come jolly o non jolly; «calcola» = torna alla regola. */
export async function salvaRuolo(x: { persona: string; ruolo: "jolly" | "no" | "calcola" }): Promise<Esito> {
  const user = await requirePenaliGls(), persona = String(x?.persona ?? ""), ruolo = x?.ruolo;
  if (!["jolly", "no", "calcola"].includes(ruolo) || !(await nomiAutisti()).has(persona)) return { ok: false, errore: "Scegli una persona dell'elenco." };
  const prima = await db.glsRuoloScelto.findUnique({ where: { persona } });
  if (ruolo === "calcola") await db.glsRuoloScelto.deleteMany({ where: { persona } });
  else { const dati = { jolly: ruolo === "jolly", da: user.name, il: new Date() }; await db.glsRuoloScelto.upsert({ where: { persona }, create: { persona, ...dati }, update: dati }); }
  await audit({ userId: user.id, action: "gls.zone.ruolo", entity: "GlsRuoloScelto", entityId: persona, meta: { prima: prima?.jolly ?? null, dopo: ruolo } });
  return { ok: true };
}

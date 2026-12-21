// Crea (o aggiorna) le utenze degli operations: ruolo OPERATIONS, le station che seguono, cambio password obbligato al
// primo accesso. Prompt: docs/presenze-kit/PROMPT_operations_e_sigle.md
//
//   NEON_URL=… PASSWORD_INIZIALE=… npx tsx scripts/crea-operations-neon.mts "email|Nome|Cognome|DER1,DER2" […] [applica]
//
// La password iniziale la dà il titolare e si passa nella variabile al momento: NON va scritta qui, né in un file del
// repo. Nomi ed email si passano come argomenti (nel repo solo i ruoli). Senza «applica» è una prova: dice cosa farebbe.
// Un'utenza che c'è già non si tocca, a meno di «--aggiorna» (ruolo e station) o «--password» (rimette la password
// iniziale e l'obbligo di cambiarla).
// «--dopo-prova» (titolare 21/12/2026: «falle fare una simulazione, poi la resettiamo»): dopo che qualcuno dell'ufficio ha
// provato un'utenza al posto dell'operations, la riporta com'era appena creata: password iniziale, obbligo di cambiarla,
// giro guidato da rifare, e i messaggi «Scrivi all'ufficio» mandati durante la prova e mai decisi segnati come scartati
// (non si cancella niente). Le righe della verifica e i file caricati durante la prova NON si toccano: sono dati veri.
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";
import { stationsOperations } from "../src/domain/presenze/operations";

if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: string, o: object) => uf(u, { ...o, dispatcher: agent } as never); }
if (!process.env.NEON_URL) throw new Error("NEON_URL mancante");
const sql = neon(process.env.NEON_URL);
const args = process.argv.slice(2);
const dopoProva = args.includes("--dopo-prova");
const applica = args.includes("applica"), aggiorna = args.includes("--aggiorna"), rimetti = args.includes("--password") || dopoProva;
const utenti = args.filter((a) => a.includes("|")).map((a) => {
  const [email, nome, cognome, st] = a.split("|").map((x) => x.trim());
  const stazioni = stationsOperations((st ?? "").split(","));
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email ?? "") || !nome || !cognome || !stazioni.length) throw new Error(`Argomento non valido (email|Nome|Cognome|station): ${a.replace(/\|.*/, "|…")}`);
  return { email: email.toLowerCase(), nome, cognome, stazioni };
});
if (!utenti.length) { console.error('uso: crea-operations-neon.mts "email|Nome|Cognome|DER1,DER2" […] [applica] [--aggiorna] [--password] [--dopo-prova]'); process.exit(1); }
const password = process.env.PASSWORD_INIZIALE ?? "";
if (applica && password.length < 8) throw new Error("PASSWORD_INIZIALE mancante o troppo corta (almeno 8 caratteri)");
const cuid = () => `c${crypto.randomBytes(12).toString("hex")}`;

for (const u of utenti) {
  const gia = (await sql`select id, role, stazioni, active, "superAdmin" from "User" where email = ${u.email}`)[0] as { id: string; role: string; stazioni: string[]; active: boolean; superAdmin: boolean } | undefined;
  if (gia) {
    // mai trasformare in Operations un'utenza dell'ufficio: si fa a mano dalla pagina Utenti, se è davvero voluto
    if ((aggiorna || rimetti) && (gia.superAdmin || gia.role !== "OPERATIONS")) { console.log(`${u.email}: c'è già con il ruolo ${gia.role}${gia.superAdmin ? " (super admin)" : ""}: non la tocco. Cambiala dalla pagina Utenti.`); continue; }
    const cosa = [aggiorna && "ruolo e station", rimetti && "password iniziale", dopoProva && "giro guidato da rifare e messaggi di prova scartati"].filter(Boolean).join(", ");
    console.log(`${u.email}: c'è già (${gia.role}, ${gia.stazioni.join(", ") || "nessuna station"}${gia.active ? "" : ", disattivata"})${cosa ? ` → ${applica ? "aggiorno" : "aggiornerei"} ${cosa}` : ": non la tocco"}`);
    if (!applica) continue;
    if (aggiorna) await sql`update "User" set role = 'OPERATIONS', stazioni = ${u.stazioni}, "firstName" = ${u.nome}, "lastName" = ${u.cognome} where id = ${gia.id}`;
    if (rimetti) await sql`update "User" set "passwordHash" = ${await bcrypt.hash(password, 10)}, "deveCambiarePassword" = true where id = ${gia.id}`;
    if (dopoProva) {
      const giri = await sql`delete from "TourVisto" where "userId" = ${gia.id} returning id`;
      const msg = await sql`update "RichiestaSviluppo" set stato = 'SCARTATA', risposta = 'Messaggio di prova, mandato durante la simulazione prima di consegnare l\'utenza.' where "creatoDaId" = ${gia.id} and stato = 'DA_APPROVARE' returning numero`;
      console.log(`  giro guidato azzerato (${giri.length}), messaggi di prova scartati: ${msg.map((m) => m.numero).join(", ") || "nessuno"}`);
    }
    if (aggiorna || rimetti) await sql`insert into "AuditLog" (id, action, entity, "entityId", meta) values (${cuid()}, 'user.operations', 'User', ${gia.id}, ${JSON.stringify({ email: u.email, stazioni: u.stazioni, aggiorna, password: rimetti, dopoProva, da: "sessione" })}::jsonb)`;
    continue;
  }
  console.log(`${u.email}: ${applica ? "creo" : "creerei"} l'utenza Operations per ${u.stazioni.join(", ")}, con la password da cambiare al primo accesso`);
  if (!applica) continue;
  const id = cuid();
  await sql`insert into "User" (id, email, "passwordHash", "firstName", "lastName", role, active, "superAdmin", "menuNascosti", stazioni, "deveCambiarePassword")
    values (${id}, ${u.email}, ${await bcrypt.hash(password, 10)}, ${u.nome}, ${u.cognome}, 'OPERATIONS', true, false, ${[] as string[]}, ${u.stazioni}, true)`;
  await sql`insert into "AuditLog" (id, action, entity, "entityId", meta) values (${cuid()}, 'user.create', 'User', ${id}, ${JSON.stringify({ email: u.email, role: "OPERATIONS", stazioni: u.stazioni, da: "sessione" })}::jsonb)`;
}
console.log(applica ? "Fatto." : "Prova: niente è stato scritto. Aggiungi «applica» per farlo davvero.");

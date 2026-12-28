// Crea le utenze di chi segue GLS (titolare 28/12/2026): vedono solo quella parte del sito. Ruolo GLS_PENALI (KPI e penali) o, con
// «--completo», GLS_COMPLETO (in più i costi di GLS e la telematica).
//
//   NEON_URL=… npx tsx scripts/crea-penali-gls-neon.mts "email|Nome|Cognome" […] [--completo] [applica]
//
// Nomi ed email si passano come argomenti: nel repo solo i ruoli. Ogni utenza nasce con una password a caso, diversa per ognuna, scritta
// una volta sola qui a schermo e da cambiare al primo accesso. Un'utenza
// che c'è già non si tocca, tranne il passaggio tra questi due ruoli: cambia solo il ruolo, la password resta.
// Da lanciare solo quando la versione del sito che conosce il ruolo risponde davvero.
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { neon, neonConfig } from "@neondatabase/serverless";
import { ProxyAgent, fetch as uf } from "undici";

if (process.env.HTTPS_PROXY) { const agent = new ProxyAgent(process.env.HTTPS_PROXY); neonConfig.fetchFunction = (u: string, o: object) => uf(u, { ...o, dispatcher: agent } as never); }
if (!process.env.NEON_URL) throw new Error("NEON_URL mancante");
const sql = neon(process.env.NEON_URL), args = process.argv.slice(2), applica = args.includes("applica"), ruolo = args.includes("--completo") ? "GLS_COMPLETO" : "GLS_PENALI";
const utenti = args.filter((a) => a.includes("|")).map((a) => {
  const [email, nome, cognome] = a.split("|").map((x) => x.trim());
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email ?? "") || !nome || !cognome) throw new Error("Argomento non valido: serve email|Nome|Cognome");
  return { email: email.toLowerCase(), nome, cognome };
});
if (!utenti.length) { console.error('uso: crea-penali-gls-neon.mts "email|Nome|Cognome" […] [applica]'); process.exit(1); }
const cuid = () => `c${crypto.randomBytes(12).toString("hex")}`;

for (const u of utenti) {
  const gia = (await sql`select id, role, active from "User" where email = ${u.email}`)[0] as { id: string; role: string; active: boolean } | undefined;
  if (gia && gia.role !== ruolo && (gia.role === "GLS_PENALI" || gia.role === "GLS_COMPLETO")) {
    console.log(`${u.email}: ${applica ? "passa" : "passerebbe"} da ${gia.role} a ${ruolo}`);
    if (applica) await sql.transaction([sql`update "User" set role = ${ruolo}::"Role" where id = ${gia.id}`, sql`insert into "AuditLog" (id, action, entity, "entityId", meta) values (${cuid()}, 'user.role', 'User', ${gia.id}, ${JSON.stringify({ email: u.email, da: gia.role, a: ruolo, sessione: true })}::jsonb)`]);
    continue;
  }
  if (gia) { console.log(`${u.email}: c'è già (${gia.role}${gia.active ? "" : ", senza accesso"}): non la tocco`); continue; }
  if (!applica) { console.log(`${u.email}: creerei l'utenza ${ruolo}, con la password da cambiare al primo accesso`); continue; }
  const id = cuid(), password = crypto.randomBytes(9).toString("base64url");
  await sql.transaction([
    sql`insert into "User" (id, email, "passwordHash", "firstName", "lastName", role, active, "superAdmin", "menuNascosti", stazioni, "deveCambiarePassword")
      values (${id}, ${u.email}, ${await bcrypt.hash(password, 10)}, ${u.nome}, ${u.cognome}, ${ruolo}::"Role", true, false, ${[] as string[]}, ${[] as string[]}, true)`,
    sql`insert into "AuditLog" (id, action, entity, "entityId", meta) values (${cuid()}, 'user.create', 'User', ${id}, ${JSON.stringify({ email: u.email, role: ruolo, da: "sessione" })}::jsonb)`,
  ]);
  console.log(`${u.email}: creata. Password per il primo accesso: ${password}`);
}
console.log(applica ? "Fatto." : "Prova: niente è stato scritto. Aggiungi «applica» per farlo davvero.");

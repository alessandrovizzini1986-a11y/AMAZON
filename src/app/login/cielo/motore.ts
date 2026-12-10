/**
 * Il cielo dietro la pagina di accesso (tutto l'anno, anche con la neve delle feste): sole nella sua posizione vera,
 * stelle che brillano di notte, luna nella sua fase e nella sua posizione, eclissi. Un canvas decorativo sotto tutto,
 * che non blocca i clic; si ridisegna piano (le stelle brillano) e si ferma quando la scheda non è in vista.
 * Quanto si vedono sole, luna e stelle dipende dalle nuvole: lo dice `copertura()` (0 cielo sgombro, 1 coperto).
 */
import { eclissiAdesso, faseLuna, luna, sole, type Eclissi } from "./cielo";

export type OpzioniCielo = { ora: () => Date; lat: number; lon: number; copertura: () => number; fase?: number; eclissi?: (Eclissi & { ora: number }) | null };

export function avviaCielo(o: OpzioniCielo): () => void {
  const ridotto = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cv = document.createElement("canvas");
  cv.setAttribute("aria-hidden", "true");
  Object.assign(cv.style, { position: "fixed", inset: "0", width: "100%", height: "100%", pointerEvents: "none", zIndex: "1" });
  document.body.appendChild(cv);
  const g = cv.getContext("2d")!;
  let W = 0, H = 0;
  const misura = () => { const dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
  misura();
  const stelle = Array.from({ length: ridotto ? 50 : 140 }, () => ({ x: Math.random(), y: Math.random() * 0.75, r: Math.random() * 1.3 + 0.3, f: Math.random() * 6 }));

  // posizione in cielo → punto sullo schermo: est a sinistra, ovest a destra, orizzonte in basso; l'altezza si misura
  // sul massimo di oggi, così a mezzogiorno il sole sta in alto, sopra il riquadro di accesso (e non dietro)
  const massimo = (f: (d: Date) => number) => { const d0 = new Date(o.ora()); d0.setHours(0, 0, 0, 0); let m = 10; for (let i = 0; i < 96; i++) m = Math.max(m, f(new Date(d0.valueOf() + i * 15 * 60_000))); return m; };
  const maxSole = massimo((d) => sole(d, o.lat, o.lon).altezza), maxLuna = massimo((d) => luna(d, o.lat, o.lon).altezza);
  // sole e luna non passano mai sul riquadro di accesso (titolare: «fastidioso»): se ci finirebbero, lo scavalcano sopra
  // o, se sopra non c'è spazio, di lato
  let riq: DOMRect | null = null;
  const misuraRiq = () => { riq = document.querySelector("[data-neve]")?.getBoundingClientRect() ?? null; };
  misuraRiq();
  const fuoriDalRiquadro = (p: { x: number; y: number }, r: number) => {
    if (!riq) return p;
    const m = r * 3.2; // raggio più l'alone
    if (p.x < riq.left - m || p.x > riq.right + m || p.y < riq.top - m || p.y > riq.bottom + m) return p;
    if (riq.top - m > r * 1.2) return { x: p.x, y: Math.min(p.y, riq.top - m) };
    return { x: p.x < (riq.left + riq.right) / 2 ? Math.max(r * 1.5, riq.left - m) : Math.min(W - r * 1.5, riq.right + m), y: p.y };
  };
  const punto = (alt: number, az: number, max: number) => ({ x: W * Math.max(0.05, Math.min(0.95, 0.5 + (az / 180) * 0.85)), y: H * 0.86 - (Math.max(-5, alt) / max) * H * 0.78 });

  function disegnaLuna(x: number, y: number, r: number, f: number, rossa: number) {
    const k = Math.cos(2 * Math.PI * f), rx = r * Math.abs(k), crescente = f < 0.5, gobba = k < 0;
    // disco in ombra appena visibile, poi la parte illuminata (limbo + terminatore ellittico)
    g.fillStyle = "rgba(200, 210, 230, .12)"; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = "#f3f1e6"; g.beginPath();
    g.arc(x, y, r, -Math.PI / 2, Math.PI / 2, !crescente);
    if (crescente) g.ellipse(x, y, rx, r, 0, Math.PI / 2, gobba ? (3 * Math.PI) / 2 : -Math.PI / 2, !gobba);
    else g.ellipse(x, y, rx, r, 0, Math.PI / 2, gobba ? -Math.PI / 2 : (3 * Math.PI) / 2, gobba);
    g.fill();
    if (rossa > 0) { g.fillStyle = `rgba(150, 40, 20, ${0.75 * rossa})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  }

  let raf = 0, ultimo = 0;
  function passo(t: number) {
    if (document.hidden) return;
    raf = requestAnimationFrame(passo);
    if (t - ultimo < (ridotto ? 1000 : 120)) return; // il cielo cambia piano: 8 disegni al secondo bastano
    ultimo = t;
    const d = o.ora(), cop = Math.max(0, Math.min(1, o.copertura())), vista = 1 - cop * 0.92;
    const s = sole(d, o.lat, o.lon), ecl = o.eclissi !== undefined ? o.eclissi : eclissiAdesso(d);
    g.clearRect(0, 0, W, H);
    // stelle: piene di notte, che compaiono al crepuscolo
    const buio = Math.max(0, Math.min(1, (-s.altezza - 2) / 10));
    if (buio > 0) for (const st of stelle) { g.globalAlpha = buio * vista * (0.35 + 0.65 * Math.abs(Math.sin(t / 900 + st.f))); g.fillStyle = "#fff"; g.beginPath(); g.arc(st.x * W, st.y * H, st.r, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    // sole: dorato vicino all'orizzonte, bianco-giallo alto
    if (s.altezza > -1) {
      const r = Math.min(W, H) * 0.06, p = fuoriDalRiquadro(punto(s.altezza, s.azimut, maxSole), r), basso = Math.max(0, Math.min(1, 1 - s.altezza / 12));
      g.globalAlpha = vista;
      const alone = g.createRadialGradient(p.x, p.y, r * 0.3, p.x, p.y, r * 5);
      alone.addColorStop(0, basso ? "rgba(255, 190, 110, .85)" : "rgba(255, 244, 200, .9)"); alone.addColorStop(1, "rgba(255, 210, 140, 0)");
      g.fillStyle = alone; g.beginPath(); g.arc(p.x, p.y, r * 5, 0, 7); g.fill();
      g.fillStyle = basso > 0.5 ? "#ffcf86" : "#fff6d6"; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
      // eclissi di sole: la luna passa davanti
      if (ecl?.tipo === "sole" && ecl.ora > 0) { g.fillStyle = "#1d2433"; g.beginPath(); g.arc(p.x + r * 2 * (1 - ecl.ora), p.y - r * 0.4 * (1 - ecl.ora), r * 1.02, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
    // luna, se è sopra l'orizzonte (di giorno si vede appena); nelle prove con la fase scelta si vede sempre
    let l = luna(d, o.lat, o.lon), maxL = maxLuna;
    if (l.altezza <= -1 && (o.fase !== undefined || o.eclissi?.tipo === "luna")) { l = { altezza: 35, azimut: 35 }; maxL = 60; }
    if (l.altezza > -1) {
      const r = Math.min(W, H) * 0.038, p = fuoriDalRiquadro(punto(l.altezza, l.azimut, maxL), r);
      g.globalAlpha = vista * (0.25 + 0.75 * Math.max(buio, 0));
      disegnaLuna(p.x, p.y, r, o.fase ?? faseLuna(d).fase, ecl?.tipo === "luna" ? ecl.ora : 0);
      g.globalAlpha = 1;
    }
    // eclissi di sole: il cielo si fa più scuro
    if (ecl?.tipo === "sole" && ecl.ora > 0.3 && s.altezza > -1) { g.fillStyle = `rgba(10, 15, 40, ${(ecl.ora - 0.3) * 0.5})`; g.fillRect(0, 0, W, H); }
  }
  const riparti = () => { if (!document.hidden) { cancelAnimationFrame(raf); raf = requestAnimationFrame(passo); } };
  raf = requestAnimationFrame(passo);
  addEventListener("resize", misura); addEventListener("resize", misuraRiq);
  const giroRiq = setInterval(misuraRiq, 2000);
  document.addEventListener("visibilitychange", riparti);
  return () => { cancelAnimationFrame(raf); clearInterval(giroRiq); removeEventListener("resize", misuraRiq); removeEventListener("resize", misura); document.removeEventListener("visibilitychange", riparti); cv.remove(); };
}

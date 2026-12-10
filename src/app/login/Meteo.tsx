"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { CHIAVE_PUPAZZO, dataDiProva, faseNeve } from "./neve/fase";
import { CHIAVE_POSIZIONE, SEDE, meteoDiProva, temaDi, type Meteo as M } from "./meteo/meteo";
import { leggi, meteoDa, meteoSede, posizione, posizioneGiaData, scrivi } from "./meteo/rete";
import { MASCHERE, MASCHERA_SEDE, festaDelGiorno, mascheraVicina, type Festa, type Maschera } from "./feste/calendario";
import { FASI_PROVA, NOME_FASE, eclissiAdesso, eclissiDiOggi, faseLuna, oraDiProva, periodo } from "./cielo/cielo";

// il furgoncino si scarica a parte: la pagina di accesso resta leggera
const Furgoncino = dynamic(() => import("./meteo/Furgoncino").then((x) => x.Furgoncino), { ssr: false });

const ICONA: Record<string, string> = { sole: "☀️", nuvole: "☁️", pioggia: "🌧️", temporale: "⛈️", grandine: "🧊", neve: "❄️", nebbia: "🌫️" };
const NOME: Record<string, string> = { sole: "Sereno", nuvole: "Nuvoloso", pioggia: "Pioggia", temporale: "Temporale", grandine: "Grandine", neve: "Neve", nebbia: "Nebbia" };
const NEUTRO: M = { tipo: "sole", forza: 1, notte: false, vento: 5, temperatura: null, dove: SEDE.nome };

/**
 * Pagina di accesso fuori dalle feste di Natale: il meteo vero del posto (docs/ux-guida/PROMPT_meteo_login.md), il
 * furgoncino e le feste dell'anno (Carnevale con la maschera della regione, Pasqua, Ferragosto). All'inizio vale la
 * sede; la posizione si chiede solo se la persona preme «Usa il meteo di dove sei», dopo aver spiegato che serve solo al
 * meteo. Nel periodo della neve non fa niente. Prove: ?meteo=pioggia, ?festa=carnevale, ?maschera=pulcinella.
 */
export function Meteo() {
  const [m, setM] = useState<M | null>(null);
  const [noto, setNoto] = useState(false);
  const [attivo, setAttivo] = useState(false);
  const [chiedi, setChiedi] = useState<"no" | "spiega" | "attendi" | null>(null);
  const [prova, setProva] = useState(false);
  const [festa, setFesta] = useState<Festa | null>(null);
  const [maschera, setMaschera] = useState<Maschera | null>(null);
  const [evento, setEvento] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const adesso = oraDiProva(q, new Date(), SEDE.lat, SEDE.lon) ?? new Date();
    const per = periodo(adesso, SEDE.lat, SEDE.lon), notte = per === "notte";
    // gli eventi del cielo che il furgoncino commenta: eclissi, luna piena, alba e tramonto
    const ecl = q.get("eclissi") === "sole" || q.get("eclissi") === "luna" ? { tipo: q.get("eclissi") } : eclissiAdesso(adesso) ?? eclissiDiOggi(adesso);
    const fase = q.get("luna") ? FASI_PROVA[q.get("luna")!] : faseLuna(adesso).fase;
    setEvento(ecl?.tipo === "sole" ? "Oggi c'è l'eclissi di sole! Mai guardarla senza occhiali adatti 🕶️"
      : ecl?.tipo === "luna" ? "Stanotte c'è l'eclissi di luna: la luna diventa rossa 🌕"
      : notte && NOME_FASE(fase) === "luna piena" ? "Stasera c'è la luna piena 🌕"
      : notte && NOME_FASE(fase) === "luna nuova" ? "Luna nuova: stanotte il cielo è bello buio 🌑"
      : per === "alba" ? "Che alba! Mattiniero oggi 🌅" : per === "tramonto" ? "Guarda che tramonto 🌇" : null);
    const pf = q.get("festa"), f: Festa | null = pf === "carnevale" || pf === "pasqua" || pf === "ferragosto" ? pf : festaDelGiorno(adesso);
    const pm = MASCHERE.find((x) => x.id === q.get("maschera")) ?? null;
    const p = meteoDiProva(q.get("meteo"));
    if (p || pf) {
      setProva(true); setAttivo(true); setFesta(f); setMaschera(f === "carnevale" ? pm ?? MASCHERA_SEDE : null);
      setM(p ? { ...p, notte: p.notte || notte } : { ...NEUTRO, notte }); setNoto(!!p);
      return;
    }
    // nel periodo della neve (dicembre, pupazzo che saluta o vola a gennaio) il meteo non c'è
    const oggi = dataDiProva(q.get("neve"), new Date()) ?? new Date();
    if (q.get("neve") || faseNeve(oggi, leggi(CHIAVE_PUPAZZO))) return;
    setAttivo(true); setFesta(f);
    void (async () => {
      const pos = await posizioneGiaData();
      if (f === "carnevale") setMaschera(pos ? mascheraVicina(pos.coords.latitude, pos.coords.longitude) : MASCHERA_SEDE);
      const letto = pos ? await meteoDa(pos.coords.latitude, pos.coords.longitude, "dove sei") : await meteoSede();
      setM(letto ? { ...letto, notte } : { ...NEUTRO, notte }); setNoto(!!letto);
      if (!pos && leggi<string>(CHIAVE_POSIZIONE) === null && "geolocation" in navigator) setChiedi("no");
    })();
  }, []);

  // tema della pagina e animazioni (meteo e feste)
  useEffect(() => {
    if (!m) return;
    const main = document.querySelector("main.auth-backdrop");
    const tema = temaDi({ ...m, notte: false });
    // di notte il cielo sereno non ha l'alone del sole
    if (noto && !(tema === "sole" && m.notte)) main?.setAttribute("data-meteo", tema);
    let ferma: (() => void) | null = null, annullato = false;
    const coriandoli = festa === "carnevale" || festa === "pasqua" ? festa : null;
    if (noto || coriandoli) void import("./meteo/motore").then(({ avviaMeteo }) => { if (!annullato) ferma = avviaMeteo(noto ? m : { ...m, tipo: "sole", forza: 1 }, { festa: coriandoli }); });
    return () => { annullato = true; ferma?.(); main?.removeAttribute("data-meteo"); };
  }, [m, noto, festa]);

  const usaPosizione = async () => {
    setChiedi("attendi");
    try {
      const pos = await posizione();
      scrivi(CHIAVE_POSIZIONE, "si");
      const letto = await meteoDa(pos.coords.latitude, pos.coords.longitude, "dove sei");
      if (letto) { setM((x) => ({ ...letto, notte: x?.notte ?? letto.notte })); setNoto(true); }
      if (festa === "carnevale") setMaschera(mascheraVicina(pos.coords.latitude, pos.coords.longitude));
    } catch { scrivi(CHIAVE_POSIZIONE, "no"); }
    setChiedi(null);
  };

  if (!attivo) return null;
  const notteSerena = m?.notte && m.tipo === "sole";
  return (
    <>
      {m && noto && (
        <div className="meteo-chip" aria-label={`Meteo: ${NOME[m.tipo]}${m.notte ? " di notte" : ""}`}>
          <span aria-hidden="true">{notteSerena ? "🌙" : ICONA[m.tipo]}</span>
          <span>{notteSerena ? "Sereno" : NOME[m.tipo]}{m.temperatura !== null ? ` · ${Math.round(m.temperatura)}°` : ""}{prova ? " · prova" : ` · ${m.dove}`}</span>
          {chiedi === "no" && <button type="button" className="meteo-chip-btn" onClick={() => setChiedi("spiega")}>📍 Usa il meteo di dove sei</button>}
        </div>
      )}
      {(chiedi === "spiega" || chiedi === "attendi") && (
        <div className="meteo-spiega" role="dialog" aria-label="Posizione per il meteo">
          <p><b>Solo per il meteo.</b> Il browser ti chiederà la posizione: serve unicamente a mostrare il tempo di dove sei in questa pagina{festa === "carnevale" ? " (e la maschera di Carnevale del posto)" : ""}. Resta sul tuo computer, non arriva al sito e non viene salvata.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn-primary" disabled={chiedi === "attendi"} onClick={usaPosizione}>{chiedi === "attendi" ? "Un attimo…" : "Va bene"}</button>
            <button type="button" className="btn-secondary" onClick={() => { scrivi(CHIAVE_POSIZIONE, "no"); setChiedi(null); }}>No, grazie</button>
          </div>
        </div>
      )}
      <Furgoncino m={m ?? NEUTRO} festa={festa} maschera={maschera} evento={evento} />
    </>
  );
}

/* ESTRATTORE PORTALE AMAZON LOGISTICS -> FleetDSP  (v1.1, 9/12/2026)
   Formato di uscita: "fleetdsp-amazon-portale/v1" (vedi docs/SCHEMA_EXPORT.md nel kit).

   USO
   1. Apri https://logistics.amazon.it e fai il login.
   2. F12 > Console, incolla tutto questo file, Invio (oppure usa il preferito creato da estrattore/bookmarklet.txt).
   3. Nel riquadro in alto a destra scegli le date (default: 1 gennaio dell'anno corrente -> ieri) e premi "Avvia".
   4. A fine corsa il browser scarica amazon_portale_<da>_<a>.json. Caricalo in FleetDSP (Costo per pacco > Importa).

   COSA FA: solo chiamate GET di lettura alle stesse API che usano le pagine del portale. Non clicca, non accetta,
   non modifica nulla. I dati restano nel tuo browser fino al download.

   LIMITI DEL PORTALE (verificati il 9/12/2026)
   - dati stazione (Performance): storico dal 2024; max 7 giorni per chiamata giornaliera, 4 settimane per quella settimanale
   - dati per driver (Delivery Associate): finestra mobile ~53 settimane
   - rotte/stop (Operazioni > Consegna): solo ~92 giorni
*/
(() => {
  'use strict';
  const VERSIONE = '1.1';
  const FORMATO = 'fleetdsp-amazon-portale/v1';
  if (!/logistics\.amazon\./.test(location.host)) { alert('Apri prima logistics.amazon.it'); return; }

  // ---------------------------------------------------------------- utilita date
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const addDays = (d, n) => new Date(d.getTime() + n * 86400000);
  // settimana Amazon (dom-sab) etichettata con la settimana ISO del lunedi che contiene = settimana ISO del giorno+1
  function isoWeek(d) { const t = new Date(d.getTime()); const day = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - day + 3); const y = t.getUTCFullYear(); const f = new Date(Date.UTC(y, 0, 4)); return { anno: y, sett: 1 + Math.round(((t - f) / 86400000 - 3 + ((f.getUTCDay() + 6) % 7)) / 7) }; }
  const amazonWeek = d => isoWeek(addDays(d, 1));
  const wkLabel = w => w.anno + '-W' + pad(w.sett);

  // ---------------------------------------------------------------- rete (solo GET, retry con backoff)
  const stato = { chiamate: 0, errori: [], vuoti: [], fase: '', fatto: 0, totale: 0, inCorso: false, inizio: null };
  async function get(path, params, tipo = 'json') {
    const u = new URL(path, location.origin); for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
    for (let t = 1; t <= 4; t++) {
      try {
        const r = await fetch(u, { credentials: 'include', headers: { accept: 'application/json' } });
        stato.chiamate++;
        if (r.status === 429 || r.status >= 500) throw new Error('HTTP ' + r.status);
        if (!r.ok) return { ok: false, status: r.status, body: (await r.text()).slice(0, 200) };
        return { ok: true, status: r.status, body: tipo === 'json' ? await r.json() : await r.text() };
      } catch (e) { if (t === 4) return { ok: false, status: 0, body: String(e.message || e) }; await new Promise(res => setTimeout(res, 800 * t * t)); }
    }
  }
  async function pool(jobs, n, fn) { let i = 0; const run = async () => { while (i < jobs.length) { const j = jobs[i++]; await fn(j); stato.fatto++; paint(); } }; await Promise.all(Array.from({ length: n }, run)); }

  // ---------------------------------------------------------------- Performance getData
  async function getData(ds, dsp, timeFrame, from, to, station) {
    const p = { dataSetId: ds, dsp, from, timeFrame, to }; if (station) p.station = station;
    const r = await get('/performance/api/v1/getData', p);
    if (!r.ok) { stato.errori.push({ ds, station, from, to, status: r.status, msg: r.body }); return []; }
    const rows = (r.body.tableData && r.body.tableData[ds] && r.body.tableData[ds].rows) || [];
    return rows.map(x => typeof x === 'string' ? JSON.parse(x) : x);
  }
  const N = v => (v === null || v === undefined || v === '' || isNaN(+v)) ? 0 : +v;

  // colonne in uscita (ordine fisso, documentato in SCHEMA_EXPORT.md)
  const COL_ST = ['spediti', 'consegnati', 'dnr', 'rotte_completate', 'rotte_next_day', 'rts', 'tentativi', 'rts_cliente_assente', 'rts_attivita_chiusa', 'rts_accesso', 'rts_indirizzo', 'non_sul_furgone', 'rifiutati'];
  const mapSt = x => [N(x.dispatched), N(x.delivered), N(x.dnr), N(x.completed_routes), N(x.next_day_routes), N(x.return_to_station_all), N(x.delivery_attempt), N(x.return_to_station_cu), N(x.return_to_station_bc), N(x.return_to_station_uta), N(x.return_to_station_utl), N(x.packages_not_on_van), N(x.rejected_packages)];
  const COL_DA = ['spediti', 'consegnati', 'dnr', 'rts', 'rts_cliente_assente', 'rts_attivita_chiusa', 'rifiutati', 'pod_opportunita', 'pod_ok'];
  const mapDa = x => [N(x.dispatched), N(x.delivered), N(x.dnr), N(x.return_to_station_all), N(x.return_to_station_cu), N(x.return_to_station_bc), N(x.rejected_packages), N(x.pod_opportunity), N(x.pod_success)];

  // ---------------------------------------------------------------- estrazione
  async function estrai(cfg) {
    if (stato.inCorso) return; stato.inCorso = true; stato.inizio = Date.now(); stato.errori = []; stato.vuoti = [];
    const da = parse(cfg.da), a = parse(cfg.a);
    const out = { formato: FORMATO, versione_estrattore: VERSIONE, generato_il: new Date().toISOString(), periodo: { da: cfg.da, a: cfg.a },
      definizioni: { settimana_amazon: 'domenica-sabato, numerata come la settimana ISO del lunedi contenuto (= campo WEEK delle fatture)', settimana_iso: 'lunedi-domenica (ISO 8601), calcolabile da stazione_giorno/driver_giorno' },
      dsp: null, stazioni: [], tabelle: {}, controlli: {} };

    stato.fase = 'anagrafica';  paint();
    const lc = await get('/performance/listCompanies'); if (!lc.ok || !lc.body.records || !lc.body.records.length) throw new Error('listCompanies non disponibile: sei loggato?');
    const co = lc.body.records[0]; out.dsp = { codice: co.shortCode, nome: co.name, companyId: co.companyId, providerId: co.providerId };
    const ls = await get('/performance/listStations', { dspId: co.companyId }); if (!ls.ok) throw new Error('listStations non disponibile');
    const tutte = ls.body.records.map(s => ({ codice: s.shortCode, nome: s.name, serviceAreaId: s.serviceAreaId }));

    // 1) stazione x settimana Amazon (anche per scegliere le stazioni attive)
    const w0 = amazonWeek(da), w1 = amazonWeek(a);
    const settimane = []; for (let d = da; d <= a; d = addDays(d, 7)) settimane.push(wkLabel(amazonWeek(d))); if (!settimane.includes(wkLabel(w1))) settimane.push(wkLabel(w1));
    const blocchi4 = []; for (let i = 0; i < settimane.length; i += 4) blocchi4.push([settimane[i], settimane[Math.min(i + 3, settimane.length - 1)]]);
    stato.fase = 'stazioni x settimana'; stato.fatto = 0; stato.totale = tutte.length * blocchi4.length; paint();
    const stSett = [];
    await pool(tutte.flatMap(s => blocchi4.map(b => [s.codice, ...b])), 4, async ([s, f, t]) => {
      for (const x of await getData('dsp_weekly_supplemental_quality', co.shortCode, 'Weekly', f, t, s)) stSett.push([N(x.year), N(x.week), s, ...mapSt(x)]);
    });
    stSett.sort((p, q) => p[2].localeCompare(q[2]) || p[0] - q[0] || p[1] - q[1]);
    const volumi = {}; for (const r of stSett) volumi[r[2]] = (volumi[r[2]] || 0) + r[3];
    const attive = tutte.filter(s => (volumi[s.codice] || 0) >= (cfg.sogliaPacchi ?? 1000));
    out.stazioni = attive.map(s => ({ ...s, spediti_periodo: volumi[s.codice] }));
    out.controlli.stazioni_escluse = tutte.filter(s => !attive.includes(s)).map(s => ({ codice: s.codice, spediti_periodo: volumi[s.codice] || 0 }));
    out.tabelle.stazione_settimana = { colonne: ['anno', 'settimana_amazon', 'stazione', ...COL_ST], righe: stSett.filter(r => attive.some(s => s.codice === r[2])) };

    // 2) stazione x giorno (7 giorni per chiamata)
    const blocchi7 = []; for (let d = da; d <= a; d = addDays(d, 7)) { const e = addDays(d, 6) > a ? a : addDays(d, 6); blocchi7.push([iso(d), iso(e)]); }
    stato.fase = 'stazioni x giorno'; stato.fatto = 0; stato.totale = attive.length * blocchi7.length; paint();
    const stGiorno = [];
    await pool(attive.flatMap(s => blocchi7.map(b => [s.codice, ...b])), 4, async ([s, f, t]) => {
      const rows = await getData('dsp_daily_supplemental_quality', co.shortCode, 'Daily', f, t, s);
      if (!rows.length) stato.vuoti.push({ tabella: 'stazione_giorno', stazione: s, da: f, a: t });
      for (const x of rows) stGiorno.push([String(x.data_date || '').slice(0, 10), s, ...mapSt(x)]);
    });
    stGiorno.sort((p, q) => p[1].localeCompare(q[1]) || p[0].localeCompare(q[0]));
    out.tabelle.stazione_giorno = { colonne: ['data', 'stazione', ...COL_ST], righe: stGiorno };

    if (cfg.driver !== false) {
      // 3) driver x settimana Amazon
      stato.fase = 'driver x settimana'; stato.fatto = 0; stato.totale = attive.length * settimane.length; paint();
      const daSett = [];
      await pool(attive.flatMap(s => settimane.map(w => [s.codice, w])), 4, async ([s, w]) => {
        for (const x of await getData('da_dsp_station_weekly_supplemental_quality', co.shortCode, 'Weekly', w, w, s))
          daSett.push([N(x.year), N(x.week), s, String(x.transporter_id || ''), String(x.da_name || '').trim(), ...mapDa(x)]);
      });
      daSett.sort((p, q) => p[2].localeCompare(q[2]) || p[0] - q[0] || p[1] - q[1] || p[3].localeCompare(q[3]));
      out.tabelle.driver_settimana = { colonne: ['anno', 'settimana_amazon', 'stazione', 'transporter_id', 'nome', ...COL_DA], righe: daSett };
      // 4) driver x giorno
      stato.fase = 'driver x giorno'; stato.fatto = 0; stato.totale = attive.length * blocchi7.length; paint();
      const daGiorno = [];
      await pool(attive.flatMap(s => blocchi7.map(b => [s.codice, ...b])), 4, async ([s, f, t]) => {
        const rows = await getData('da_dsp_station_daily_supplemental_quality', co.shortCode, 'Daily', f, t, s);
        if (!rows.length) stato.vuoti.push({ tabella: 'driver_giorno', stazione: s, da: f, a: t });
        for (const x of rows) daGiorno.push([String(x.data_date || '').slice(0, 10), s, String(x.transporter_id || ''), String(x.da_name || '').trim(), ...mapDa(x)]);
      });
      daGiorno.sort((p, q) => p[1].localeCompare(q[1]) || p[0].localeCompare(q[0]) || p[2].localeCompare(q[2]));
      out.tabelle.driver_giorno = { colonne: ['data', 'stazione', 'transporter_id', 'nome', ...COL_DA], righe: daGiorno };
    }

    if (cfg.rotte !== false) {
      // 5) rotte x giorno (Operazioni > Consegna): solo ultimi ~92 giorni
      const oggi = parse(iso(new Date())); const r0 = addDays(oggi, -(cfg.giorniRotte ?? 92)); const rDa = da > r0 ? da : r0;
      const giorni = []; for (let d = rDa; d <= a; d = addDays(d, 1)) giorni.push(iso(d));
      stato.fase = 'rotte x giorno'; stato.fatto = 0; stato.totale = attive.length * giorni.length; paint();
      const rotte = [];
      await pool(attive.flatMap(s => giorni.map(g => [s, g])), 4, async ([s, g]) => {
        const r = await get('/operations/execution/api/route-summaries', { historicalDay: g < iso(oggi) ? 'true' : 'false', localDate: g, serviceAreaId: s.serviceAreaId, statsFromSummaries: 'true' });
        if (!r.ok) { stato.errori.push({ tabella: 'rotte', stazione: s.codice, giorno: g, status: r.status }); return; }
        const arr = r.body.rmsRouteSummaries || []; if (!arr.length) stato.vuoti.push({ tabella: 'rotte_giorno', stazione: s.codice, da: g, a: g });
        for (const x of arr) {
          const p = x.routeDeliveryProgress || {}; const ps = p.routePackageSummary || {}; const tr = (x.transporters || [])[0] || {};
          rotte.push([g, s.codice, String(x.routeCode || ''), String(x.serviceTypeName || ''), String(tr.transporterId || ''), (x.transporters || []).length,
            N(p.totalStops || x.totalStops), N(p.completedStops), N(p.attemptedStops), N(p.cancelledStops), N(p.totalDeliveries), N(p.completedDeliveries), N(p.successfulDeliveries),
            N(p.totalPickUps), N(p.completedPickUps), N(ps.DELIVERED), N(ps.RETURNED), N(ps.REMAINING), N(x.routeDuration), N(tr.blockDurationInMinutes),
            x.plannedDepartureTime ? new Date(x.plannedDepartureTime).toISOString() : '', tr.itineraryStartTime ? new Date(tr.itineraryStartTime).toISOString() : '', String(tr.itineraryStatus || '')]);
        }
      });
      rotte.sort((p, q) => p[1].localeCompare(q[1]) || p[0].localeCompare(q[0]) || p[2].localeCompare(q[2]));
      out.tabelle.rotte_giorno = { colonne: ['data', 'stazione', 'route_code', 'tipo_servizio', 'transporter_id', 'n_driver', 'stop_totali', 'stop_completati', 'stop_tentati', 'stop_annullati', 'consegne_totali', 'consegne_completate', 'consegne_riuscite', 'pickup_totali', 'pickup_completati', 'pacchi_consegnati', 'pacchi_resi', 'pacchi_rimanenti', 'durata_rotta', 'durata_blocco_min', 'partenza_pianificata_utc', 'inizio_itinerario_utc', 'stato_itinerario'], righe: rotte, nota: 'solo ultimi ~92 giorni; durata_rotta in secondi' };
    }

    // ---------------------------------------------------------------- controlli di quadratura (stazione)
    const sumBy = (rows, keyIdx, valIdx) => rows.reduce((m, r) => (m[r[keyIdx]] = (m[r[keyIdx]] || 0) + r[valIdx], m), {});
    const sg = sumBy(out.tabelle.stazione_giorno.righe, 1, 2), ss = sumBy(out.tabelle.stazione_settimana.righe, 2, 3);
    out.controlli.quadratura_stazioni = Object.keys(ss).map(s => ({ stazione: s, spediti_da_settimane: ss[s], spediti_da_giorni: sg[s] || 0, nota: 'le settimane al bordo del periodo possono contenere giorni fuori periodo' }));
    if (out.tabelle.driver_giorno) { const dg = sumBy(out.tabelle.driver_giorno.righe, 1, 4); out.controlli.quadratura_driver_vs_stazione = Object.keys(sg).map(s => ({ stazione: s, spediti_stazione: sg[s], spediti_somma_driver: dg[s] || 0, scarto_pct: sg[s] ? +(((dg[s] || 0) / sg[s] - 1) * 100).toFixed(2) : null })); }
    out.controlli.chiamate = stato.chiamate; out.controlli.errori = stato.errori; out.controlli.periodi_vuoti = stato.vuoti;
    out.controlli.durata_sec = Math.round((Date.now() - stato.inizio) / 1000);
    for (const [k, t] of Object.entries(out.tabelle)) out.controlli['righe_' + k] = t.righe.length;

    window.__estrazionePortale = out; stato.fase = 'finito'; stato.inCorso = false; paint();
    if (cfg.scarica !== false) scarica(out);
    return out;
  }
  function scarica(out) {
    const blob = new Blob([JSON.stringify(out)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `amazon_portale_${out.dsp.codice}_${out.periodo.da}_${out.periodo.a}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  // ---------------------------------------------------------------- riquadro
  let box = document.getElementById('__estrai_fleetdsp');
  if (!box) {
    box = document.createElement('div'); box.id = '__estrai_fleetdsp';
    box.style.cssText = 'position:fixed;top:8px;right:8px;z-index:2147483647;background:#111827;color:#fff;font:13px/1.45 system-ui,sans-serif;padding:12px 14px;border-radius:10px;width:330px;box-shadow:0 4px 18px rgba(0,0,0,.45)';
    const ieri = iso(addDays(parse(iso(new Date())), -1)); const gen = ieri.slice(0, 4) + '-01-01';
    box.innerHTML = `<b>Estrattore FleetDSP v${VERSIONE}</b><br>
      <label>Da <input id="__e_da" type="date" value="${gen}" style="width:130px"></label>
      <label>A <input id="__e_a" type="date" value="${ieri}" style="width:130px"></label><br>
      <label><input id="__e_drv" type="checkbox" checked> driver (con nomi)</label>
      <label><input id="__e_rot" type="checkbox" checked> rotte ultimi 92 gg</label><br>
      <button id="__e_go" style="margin-top:6px;padding:5px 10px;border:0;border-radius:6px;background:#2563eb;color:#fff;cursor:pointer">Avvia</button>
      <button id="__e_dl" style="margin-top:6px;padding:5px 10px;border:0;border-radius:6px;background:#374151;color:#fff;cursor:pointer">Riscarica file</button>
      <button id="__e_x" style="margin-top:6px;padding:5px 8px;border:0;border-radius:6px;background:#374151;color:#fff;cursor:pointer">x</button>
      <div id="__e_st" style="margin-top:8px;color:#d1d5db"></div>`;
    document.body.appendChild(box);
    box.querySelector('#__e_go').onclick = () => estrai({ da: box.querySelector('#__e_da').value, a: box.querySelector('#__e_a').value, driver: box.querySelector('#__e_drv').checked, rotte: box.querySelector('#__e_rot').checked }).catch(e => { stato.inCorso = false; stato.fase = 'ERRORE: ' + e.message; paint(); });
    box.querySelector('#__e_dl').onclick = () => window.__estrazionePortale ? scarica(window.__estrazionePortale) : alert('Nessuna estrazione in memoria');
    box.querySelector('#__e_x').onclick = () => box.remove();
  }
  function paint() {
    const el = box && box.querySelector('#__e_st'); if (!el) return;
    const sec = stato.inizio ? Math.round((Date.now() - stato.inizio) / 1000) : 0;
    el.textContent = stato.fase ? `${stato.fase}: ${stato.fatto}/${stato.totale} · chiamate ${stato.chiamate} · errori ${stato.errori.length} · ${sec}s` : 'pronto';
  }
  paint();
  window.estraiPortaleFleetDSP = estrai; window.__statoEstrattore = stato;
})();

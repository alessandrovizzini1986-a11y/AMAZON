# -*- coding: utf-8 -*-
"""
Calcolo di riferimento del CONTROLLO GIORNALIERO GLS E3 e della GIORNATA TIPO dell'autista.

Prende i dati gia' letti dai lettori (mandato_parser, lettori_xlsx, lettori_txt) e produce i numeri della pagina.
E' il riferimento: il sito deve dare gli stessi numeri (vedi valori_controllo.json).

Regole (tutte verificate sui dati 2026, vedi SPECIFICA.md):
  ROTTA (giro uscito)  riga del mandato con GG > 0, PDA <> 0, societa' Professional Solutions.
                       Dentro: taskforce (TKS) e dedicati 900/950. Fuori: motrici di terzi 770/775/780. Sabati compresi.
  VOLUMI               somma di TUTTE le righe del mandato del giorno (come il master file), terzi compresi.
  AFFIDATE             cons_affid          CONSEGNATE  cons_fatte + cons_shop (il GLS Point vale consegnato)
  RITIRI AFFIDATI      rit_fatti + rit_non_fatti
  PERFORMANCE          consegnate / affidate
  MEDIA PER ROTTA      volumi delle rotte / numero di rotte (rapporto di somme, mai media di medie)
  TIPO DI MEZZO        PDA del giorno -> targa (log giornaliero) -> tipo (anagrafica mezzi). Se manca: descrizione del
                       mandato ("Sponda", "Motrice"); altrimenti NON ABBINATO. Non si inventa mai un tipo.
"""
import datetime
from collections import Counter, defaultdict
from statistics import median

SOCIETA_NOSTRE = {91, 94}                 # 91 Professional Solutions, 94 TASKFORCE2026
PDA_TERZI = {770, 775, 780}               # motrici di terzi: volumi si', rotte no
GRUPPI = ["VAN", "CASSONATO", "SPONDA", "MOTRICE", "NON ABBINATO", "TERZI"]
GRUPPO_DI = {"FURGONE": "VAN", "ELETTRICO": "VAN", "CASSONATO": "CASSONATO", "SPONDA": "SPONDA", "MOTRICE": "MOTRICE"}
GIORNI = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"]


def _d(s):
    return datetime.date.fromisoformat(s)


def settimana(s):
    """Settimana ISO: (anno ISO, numero). Il 2026 ha 53 settimane; l'1-3 gennaio 2027 sono ancora W53 del 2026."""
    y, w, _ = _d(s).isocalendar()
    return y, w


# ------------------------------------------------------------------ mandati: quale file vale per ogni giorno
def scegli_mandati(mandati):
    """mandati = lista di uscite di mandato_parser.parse(), ognuna con 'caricato_il' (testo ordinabile) se disponibile.
    Per ogni giorno vale UN solo file: quello con 'periodo_al' piu' recente; a parita', l'ultimo caricato.
    Cosi' il mandato del 10 del mese sostituisce quello del 5, e il mensile sostituisce i giornalieri.
    Ritorna (righe valide, {giorno: file scelto})."""
    per_giorno = {}
    for m in mandati:
        chiave = (m["periodo_al"], m.get("caricato_il", ""), m["file"])
        for g in {r["data"] for r in m["righe"]}:
            if g not in per_giorno or chiave > per_giorno[g][0]:
                per_giorno[g] = (chiave, m)
    righe = []
    for g, (_, m) in per_giorno.items():
        righe += [dict(r, file=m["file"]) for r in m["righe"] if r["data"] == g]
    return righe, {g: m["file"] for g, (_, m) in per_giorno.items()}


def e_rotta(r):
    return r["gg"] > 0 and r["pda"] != 0 and r["societa_cod"] in SOCIETA_NOSTRE and r["pda"] not in PDA_TERZI


# ------------------------------------------------------------------ tipo di mezzo
def mezzo_per_pda_giorno(righe_mandato, log, parco):
    """Ritorna {(data, pda): dict(targa, tipo_mezzo, gruppo, fonte)} per ogni riga del mandato con rotta o volumi.
    fonte: LOG+PARCO | DESCRIZIONE | TERZI | NESSUN LOG | PDA NON NEL LOG | TARGA MANCANTE | TARGA NON IN ANAGRAFICA"""
    tipo_di = {p["targa"]: p["tipo_mezzo"] for p in parco if p["tipo_mezzo"]}
    targhe = defaultdict(list)
    giorni_log = set()
    for l in sorted(log, key=lambda x: (x["data"], x["pda"], x["giro"])):
        giorni_log.add(l["data"])
        if l["targa"]:
            targhe[(l["data"], l["pda"])].append(l["targa"])
    righe_log = {(l["data"], l["pda"]) for l in log}
    out = {}
    for r in righe_mandato:
        if r["pda"] == 0 or not (r["gg"] > 0 or r["cons_affid"] or r["rit_fatti"] or r["rit_non_fatti"]):
            continue
        k = (r["data"], r["pda"])
        if r["societa_cod"] not in SOCIETA_NOSTRE or r["pda"] in PDA_TERZI:
            out[k] = dict(targa=None, tipo_mezzo=None, gruppo="TERZI", fonte="TERZI")
            continue
        tt = targhe.get(k, [])
        tipi = [tipo_di[t] for t in tt if t in tipo_di]
        if tipi:                                   # se nel giorno ha cambiato mezzo vale quello del primo giro
            t0 = next(t for t in tt if t in tipo_di)
            out[k] = dict(targa=t0, tipo_mezzo=tipi[0], gruppo=GRUPPO_DI[tipi[0]], fonte="LOG+PARCO")
            continue
        desc = (r.get("descrizione") or "").upper()
        da_desc = "SPONDA" if "SPONDA" in desc else "MOTRICE" if "MOTRICE" in desc else None
        if da_desc:
            out[k] = dict(targa=tt[0] if tt else None, tipo_mezzo=da_desc, gruppo=da_desc, fonte="DESCRIZIONE")
            continue
        motivo = ("NESSUN LOG" if r["data"] not in giorni_log else "PDA NON NEL LOG" if k not in righe_log
                  else "TARGA MANCANTE" if not tt else "TARGA NON IN ANAGRAFICA")
        out[k] = dict(targa=tt[0] if tt else None, tipo_mezzo=None, gruppo="NON ABBINATO", fonte=motivo)
    return out


# ------------------------------------------------------------------ controllo giornaliero
def _vuoto():
    return dict(rotte=0, affidate=0, consegnate=0, non_consegnate=0, ritiri_affidati=0, ritiri_fatti=0,
                stop_consegne=0, stop_ritiri=0, kg_affidati=0.0)


def _somma(a, r, rotta):
    a["rotte"] += 1 if rotta else 0
    a["affidate"] += r["cons_affid"]
    a["consegnate"] += r["cons_fatte"] + r["cons_shop"]
    a["non_consegnate"] += r["cons_non_fatte"]
    a["ritiri_affidati"] += r["rit_fatti"] + r["rit_non_fatti"]
    a["ritiri_fatti"] += r["rit_fatti"]
    a["stop_consegne"] += r["cons_stop_tot"]
    a["stop_ritiri"] += r["rit_stop_tot"]
    a["kg_affidati"] += r["cons_kg_aff"]


def _rapporti(a):
    div = lambda x, y: (x / y) if y else None
    a["kg_affidati"] = round(a["kg_affidati"], 1)
    a["performance"] = div(a["consegnate"], a["affidate"])
    a["perc_ritiri_fatti"] = div(a["ritiri_fatti"], a["ritiri_affidati"])
    a["affidate_per_rotta"] = div(a["affidate"], a["rotte"])
    a["ritiri_per_rotta"] = div(a["ritiri_affidati"], a["rotte"])
    a["totale_per_rotta"] = div(a["affidate"] + a["ritiri_affidati"], a["rotte"])
    return a


def controllo_giornaliero(righe_mandato, log, parco, report, forecast):
    """Una riga per giorno presente nel mandato O nel report O nel forecast.
    Ogni riga ha i totali e, in 'per_mezzo', gli stessi numeri per gruppo di mezzo (la somma dei gruppi = totale)."""
    mezzo = mezzo_per_pda_giorno(righe_mandato, log, parco)
    tot = defaultdict(_vuoto)
    grp = defaultdict(lambda: defaultdict(_vuoto))
    for r in righe_mandato:
        if r["pda"] == 0:
            continue
        rotta = e_rotta(r)
        _somma(tot[r["data"]], r, rotta)
        m = mezzo.get((r["data"], r["pda"]))
        if m:
            _somma(grp[r["data"]][m["gruppo"]], r, rotta)
    rep = {r["data"]: r for r in report}
    fc = {r["data"]: r["fcast"] for r in forecast}
    presenti_log = defaultdict(set)
    for l in log:
        presenti_log[l["data"]].add(l["pda"])
    giorni = sorted(set(tot) | {d for d, r in rep.items() if r.get("giri_report") or r.get("tot_autisti")} | set(fc))
    out = []
    for g in giorni:
        y, w = settimana(g)
        riga = dict(data=g, anno_iso=y, week=w, giorno=GIORNI[_d(g).weekday()], fcast=fc.get(g),
                    ha_mandato=g in tot, giorno_operativo=g in tot and tot[g]["rotte"] > 0)   # operativo = almeno una rotta
        riga.update(_rapporti(dict(tot[g])) if g in tot else {k: None for k in _rapporti(_vuoto())})
        riga["scostamento_fcast"] = (riga["affidate"] - riga["fcast"]) if (riga["fcast"] and g in tot) else None
        riga["scostamento_fcast_perc"] = (riga["scostamento_fcast"] / riga["fcast"]) if riga["scostamento_fcast"] is not None else None
        r = rep.get(g, {})
        riga["backlog_9002"] = r.get("backlog_9002")
        riga["rotte_report"] = r.get("giri_report")
        for k in ("malattie", "ferie", "permessi", "altro", "aut_indeterminati", "aut_determinati", "tot_autisti"):
            riga[k] = r.get(k)
        org = r.get("tot_autisti")          # organico del giorno = presenti + assenti (TOT AUTISTI del report)
        for k in ("malattie", "ferie", "permessi", "altro"):
            riga[k + "_perc"] = (r[k] / org) if (org and r.get(k) is not None) else None
        riga["presenti_log"] = len(presenti_log[g]) if g in presenti_log else None
        riga["per_mezzo"] = {k: _rapporti(dict(v)) for k, v in grp[g].items()} if g in grp else {}
        riga["rotte_abbinate_perc"] = ((riga["rotte"] - riga["per_mezzo"].get("NON ABBINATO", {}).get("rotte", 0)) / riga["rotte"]) if riga.get("rotte") else None
        out.append(riga)
    return out, mezzo


# ------------------------------------------------------------------ tendenza e previsione della performance
def tendenza_previsione(giorni, finestra=5, base=20):
    """Aggiunge a ogni giorno:
      perf_media_5        performance degli ultimi 5 giorni lavorati lun-ven fino a quel giorno compreso (rapporto di somme)
      perf_tendenza       perf_media_5 meno la media dei 5 giorni prima (in punti; None se mancano 10 giorni)
      perf_prevista       previsione fatta la sera prima: media degli ultimi 5 giorni lavorati lun-ven PRIMA di quel giorno.
                          Si calcola anche per i giorni futuri che hanno il forecast (ultimi 5 giorni noti).
    I sabati e i giorni con meno di meta' delle rotte normali (scioperi) non entrano nelle medie: hanno una resa che non
    dice niente sul giorno dopo. 'rotte normali' = mediana degli ultimi 20 giorni lun-ven."""
    validi = []                                   # (data, consegnate, affidate) dei giorni buoni per le medie
    storico_rotte = []
    for g in giorni:
        prev = validi[-finestra:]
        g["perf_prevista"] = (sum(c for _, c, _ in prev) / sum(a for _, _, a in prev)) if len(prev) == finestra else None
        feriale = _d(g["data"]).weekday() < 5
        if g.get("giorno_operativo") and g["affidate"]:
            norm = median(storico_rotte[-base:]) if storico_rotte else None
            buono = feriale and (norm is None or g["rotte"] >= 0.5 * norm)
            g["giorno_anomalo"] = feriale and not buono
            if buono:
                validi.append((g["data"], g["consegnate"], g["affidate"]))
                storico_rotte.append(g["rotte"])
            u = validi[-finestra:]
            g["perf_media_5"] = (sum(c for _, c, _ in u) / sum(a for _, _, a in u)) if len(u) == finestra else None
            p = validi[-2 * finestra:-finestra]
            g["perf_tendenza"] = (g["perf_media_5"] - sum(c for _, c, _ in p) / sum(a for _, _, a in p)) \
                if (g["perf_media_5"] is not None and len(p) == finestra) else None
        else:
            g["giorno_anomalo"] = False
            g["perf_media_5"] = g["perf_tendenza"] = None
    return giorni


# ------------------------------------------------------------------ giornata tipo dell'autista
def _min(hhmm):
    return int(hhmm[:2]) * 60 + int(hhmm[3:5]) if hhmm else None


def _hhmm(m):
    return None if m is None else f"{int(round(m)) // 60:02d}:{int(round(m)) % 60:02d}"


def giornate_autista(log, consegne, ritiri_orario, ritiri_pannello, mezzo):
    """Una riga per (data, pda) con gli orari della giornata.
    consegne / ritiri_orario / ritiri_pannello = {data: lista righe dei lettori} (un solo file valido per giorno).
      e1, u1, e2, u2          dal log: arrivo in magazzino, partenza, rientro, fine giro (se due giri: primo E1/U1, ultimi E2/U2)
      prima_consegna          primo esito di consegna del giorno (ora del palmare)
      meta_consegne           ora in cui ha chiuso la meta' degli esiti
      fine_consegne           ora in cui ha chiuso il 95% degli esiti. NON l'ultimo esito: uno o due esiti vengono
                              chiusi in sede dopo il rientro (a novembre il 52% dei furgoni ha l'ultimo esito dopo E2)
                              e l'ultimo esito farebbe sembrare la giornata piu' lunga di quanto e'.
      primo/ultimo_ritiro     primo e ultimo esito di ritiro; la zona del ritiro si lega al PDA con il pannello del giorno
      fasce_consegne/ritiri   numero di esiti per mezz'ora (chiave = minuti dall'inizio del giorno)"""
    G = {}

    def rec(d, p):
        return G.setdefault((d, p), dict(data=d, pda=p, e1=None, u1=None, e2=None, u2=None, giri_log=0, ore_cons=[], ore_rit=[]))

    for l in log:
        r = rec(l["data"], l["pda"])
        r["giri_log"] += 1
        for k, f in (("e1", min), ("u1", min), ("e2", max), ("u2", max)):
            v = _min(l[k])
            if v is not None:
                r[k] = v if r[k] is None else f(r[k], v)
    for d, righe in consegne.items():
        for x in righe:
            if x["ora"]:
                rec(d, x["pda"])["ore_cons"].append(_min(x["ora"]))
    for d, righe in ritiri_orario.items():
        zona_pda = defaultdict(set)
        for p in ritiri_pannello.get(d, []):
            if p["pda"] is not None:
                zona_pda[p["zona"]].add(p["pda"])
        for x in righe:
            if x["ora_esito"] and x["data_esito"] == d and len(zona_pda.get(x["zona"], ())) == 1:
                rec(d, next(iter(zona_pda[x["zona"]])))["ore_rit"].append(_min(x["ora_esito"]))
    out = []
    for (d, p), r in sorted(G.items()):
        oc, orr = sorted(r.pop("ore_cons")), sorted(r.pop("ore_rit"))
        r["n_consegne"], r["n_ritiri"] = len(oc), len(orr)
        r["prima_consegna"] = oc[0] if oc else None
        r["meta_consegne"] = oc[(len(oc) - 1) // 2] if oc else None
        r["fine_consegne"] = oc[max(0, -(-95 * len(oc) // 100) - 1)] if oc else None      # rango = arrotonda in su (0,95 * n)
        r["primo_ritiro"], r["ultimo_ritiro"] = (orr[0], orr[-1]) if orr else (None, None)
        r["fasce_consegne"] = dict(Counter(m // 30 * 30 for m in oc))
        r["fasce_ritiri"] = dict(Counter(m // 30 * 30 for m in orr))
        m = mezzo.get((d, p))
        r["gruppo"] = m["gruppo"] if m else None
        seq = [r[k] for k in ("e1", "u1", "e2", "u2")]
        r["orari_log_validi"] = None not in seq and seq == sorted(seq)
        out.append(r)
    return out


CAMPI_ORA = ["e1", "u1", "prima_consegna", "meta_consegne", "fine_consegne", "primo_ritiro", "ultimo_ritiro", "e2", "u2"]


def giornata_tipo(giornate, dal=None, al=None, solo_feriali=True):
    """Giornata tipo per gruppo di mezzo e nel totale, sul periodo chiesto.
    Per ogni orario: MEDIANA delle giornate (la giornata 'tipica': un rientro alle 22 non la sposta).
    Entrano solo le giornate di una rotta abbinata a un mezzo nostro (gruppo valorizzato e diverso da TERZI).
    Gli orari del log entrano solo se la sequenza E1 <= U1 <= E2 <= U2 e' completa e in ordine.
    Curve: quota di esiti per mezz'ora sul totale del gruppo."""
    sel = [g for g in giornate if g["gruppo"] and g["gruppo"] != "TERZI" and (dal is None or g["data"] >= dal)
           and (al is None or g["data"] <= al) and (not solo_feriali or _d(g["data"]).weekday() < 5)]
    out = {}
    for nome in ["TOTALE"] + [x for x in GRUPPI if x != "TERZI"]:
        gg = sel if nome == "TOTALE" else [g for g in sel if g["gruppo"] == nome]
        if not gg:
            continue
        r = dict(giornate=len(gg), giornate_con_log=sum(g["orari_log_validi"] for g in gg),
                 giornate_con_consegne=sum(g["n_consegne"] > 0 for g in gg), giornate_con_ritiri=sum(g["n_ritiri"] > 0 for g in gg))
        for k in CAMPI_ORA:
            vals = [g[k] for g in gg if g[k] is not None and (k not in ("e1", "u1", "e2", "u2") or g["orari_log_validi"])]
            r[k] = _hhmm(median(vals)) if vals else None
        dur = [g["u2"] - g["e1"] for g in gg if g["orari_log_validi"]]
        r["durata_giornata_min"] = int(round(median(dur))) if dur else None
        car = [g["u1"] - g["e1"] for g in gg if g["orari_log_validi"]]
        r["carico_min"] = int(round(median(car))) if car else None
        fuori = [g["e2"] - g["u1"] for g in gg if g["orari_log_validi"]]
        r["in_giro_min"] = int(round(median(fuori))) if fuori else None
        for campo in ("fasce_consegne", "fasce_ritiri"):
            c = Counter()
            for g in gg:
                c.update({int(k): v for k, v in g[campo].items()})
            tot = sum(c.values())
            r[campo] = {_hhmm(k): round(v / tot, 4) for k, v in sorted(c.items())} if tot else {}
        out[nome] = r
    return out

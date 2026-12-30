"""Lettore dei LUL Zucchetti (SIC Professional Solutions e STD Adecco): una scheda per cedolino, con tutte le righe.

Uso: python3 scripts/leggi_lul.py <cartella con NN.Mese/SIC_DS_Mese.pdf e STD_DS_Mese.pdf> <cartella di uscita> [anno]
Scrive un JSON per PDF (fuori dal repo) e stampa, file per file, quanti cedolini quadrano con i totali.
Serve pymupdf. Poi: NEON_URL=… node scripts/carica-cedolini-neon.mjs <cartella di uscita>
"""
import sys, re, json, os, warnings
from itertools import combinations
warnings.filterwarnings("ignore")
import fitz

MESI = ["gennaio","febbraio","marzo","aprile","maggio","giugno","luglio","agosto","settembre","ottobre","novembre","dicembre"]
NUM = re.compile(r"^-?\d{1,3}(?:\.\d{3})*(?:,\d+)?-?$|^-?\d+(?:,\d+)?-?$")
CF = re.compile(r"^[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]$")
DATA = re.compile(r"^\d{2}/\d{2}/\d{4}$")

def num(s):
    s = s.strip(); neg = s.endswith("-") or s.startswith("-"); s = s.strip("-").replace(".", "").replace(",", ".")
    try: v = float(s)
    except ValueError: return None
    return -v if neg else v

def righe(page, toll=4.5):
    ws = sorted(page.get_text("words"), key=lambda w: (w[1], w[0]))
    out = []
    for x0, y0, x1, y1, w, *_ in ws:
        if out and y0 - out[-1]["y"] <= toll: out[-1]["w"].append((x0, x1, w))
        else: out.append({"y": y0, "w": [(x0, x1, w)]})
    for r in out: r["w"].sort(); r["t"] = " ".join(w for _, _, w in r["w"])
    return out

def iso(d): return f"{d[6:10]}-{d[3:5]}-{d[0:2]}"

def periodo(rs):
    for r in rs:
        ws = [w for _, _, w in r["w"]]
        for i, w in enumerate(ws):
            if w.lower() in MESI and i + 1 < len(ws) and re.fullmatch(r"20\d\d", ws[i + 1]): return f"{ws[i+1]}-{MESI.index(w.lower())+1:02d}"
    return None

def leggi_calendario(page):
    rs = righe(page)
    testo = " ".join(r["t"] for r in rs)
    cod = re.search(r"\b\d{6}\s*/\s*(?:0*(\d+)|([A-Z]\d+))\b", testo)
    codice = (cod.group(1) or cod.group(2)) if cod else None
    out = {"codice": codice, "mese": periodo(rs), "giorni": [], "riepilogo": [], "casa": None}
    # indirizzo di casa: due righe sotto il nome (via; CAP comune provincia)
    for i, r in enumerate(rs):
        if codice and re.search(r"\d{6}\s*/\s*0*" + codice + r"\b", r["t"]) and i + 3 < len(rs):
            via, loc = rs[i + 2]["t"], rs[i + 3]["t"]
            m = re.match(r"^(\d{5})\s+(.+?)\s+\(?([A-Z]{2})\)?$", loc)
            if m: out["casa"] = {"via": via, "cap": m.group(1), "comune": m.group(2), "prov": m.group(3)}
            break
    xo = xs = xc = None
    for r in rs:
        for x0, x1, w in r["w"]:
            if w == "ORDINARIE": xo = (x0 + x1) / 2
            if w.startswith("STRAORDINARIE"): xs = (x0 + x1) / 2
            if xc is None and w == "CODICE" and r["y"] > 280: xc = x0
    if xo is None: return out
    xs = xs or xo + 45; xc = xc or 120
    inizio = next((r["y"] for r in rs if "TIMBRATURE" in r["t"] and "GIORNO" in r["t"]), 290)
    fine = next((r["y"] for r in rs if r["t"].startswith("Codice") and "Giustificativi" in r["t"]), 650)
    for r in rs:
        if not (inizio + 8 < r["y"] < fine - 2): continue
        g = None; ore = 0.0; stra = 0.0; giust = []; pend = None
        for x0, x1, w in r["w"]:
            m = re.fullmatch(r"(\d\d)([LMGVSD])?", w)
            if g is None and m and x0 < 60: g = int(m.group(1)); continue
            if re.fullmatch(r"[LMGVSD]", w) and x0 < 75: continue
            if NUM.match(w):
                v = num(w)
                if pend is not None: giust.append([pend, v]); pend = None
                elif x1 < xc + 6: 
                    if abs((x0 + x1) / 2 - xo) <= abs((x0 + x1) / 2 - xs): ore += v
                    else: stra += v
            elif re.fullmatch(r"[A-Z0-9]{1,5}", w) and x0 >= xc - 8 and not re.fullmatch(r"\d\d:\d\d", w): pend = w
        if g: out["giorni"].append({"g": g, "ore": ore, "str": stra, "giust": giust})
    for r in rs:
        if fine < r["y"] < 760:
            ws = r["w"]; i = 0
            while i < len(ws):
                if re.fullmatch(r"[A-Z0-9]{1,5}", ws[i][2]) and not NUM.match(ws[i][2]):
                    cod_g = ws[i][2]; j = i + 1; d = []
                    while j < len(ws) and not NUM.match(ws[j][2]): d.append(ws[j][2]); j += 1
                    if j < len(ws):
                        out["riepilogo"].append({"codice": cod_g, "descrizione": " ".join(d), "quantita": num(ws[j][2])}); i = j + 1; continue
                i += 1
    return out

SEZ = [("TRATTENUTE PREVIDENZIALI", "PREVIDENZIALI"), ("IMPOSTA SUL REDDITO", "IRPEF"), ("Imposta sul reddito", "IRPEF"), ("ADDIZIONALI", "ADDIZIONALI"), ("Addizionali", "ADDIZIONALI"),
       ("IMPOSTA SUL T.F.R", "TFR"), ("Imposta sul T.F.R", "TFR"), ("RATEI", "RATEI"), ("Ratei", "RATEI")]

def col(x1):
    return "quantita" if x1 <= 282 else "unitario" if x1 <= 352 else "figurato" if x1 <= 432 else "competenza" if x1 <= 507 else "trattenuta"

CHIAVI_RATEI = r"(Res\.AP|SaldAP|Matur\.|Goduto|goduto|Saldo|Spett\.)"
TOTALI_730 = {"L1110", "L1112"}

def leggi_cedolino_pagina(page, sezione_iniziale="VOCI"):
    rs = righe(page)
    t = {"voci": [], "ratei": {}, "totali": {}, "testa": {}, "mese": periodo(rs), "ultima": False}
    # testata
    for i, r in enumerate(rs):
        if r["t"].startswith("CODICE") and "DIPENDENTE" in r["t"] and i + 1 < len(rs):
            v = rs[i + 1]; ws = v["w"]
            m = re.match(r"^(?:0*(\d+)|([A-Z]\d{4,}))(.*)$", ws[0][2])
            if m:
                t["testa"]["codice"] = m.group(1) or m.group(2)
                nome = ([m.group(3)] if m.group(3) else []) + [w for x0, x1, w in ws[1:] if x0 < 300 and not CF.match(w)]
                t["testa"]["nome"] = " ".join(nome).strip()
            cf = next((w for _, _, w in ws if CF.match(w)), None)
            if cf: t["testa"]["cf"] = cf
            dx = [(x0, w) for x0, x1, w in ws if x0 > 470 and not CF.match(w)]
            if dx: t["testa"]["livello"] = dx[0][1]
            if len(dx) > 1: t["testa"]["cdc"] = dx[1][1]
        if r["t"].startswith("MATRICOLA") and i + 1 < len(rs):
            xl = next((x0 for x0, x1, w in r["w"] if w in ("LICENZIAMENTO", "CESSAZIONE")), 285) - 25
            xq = next((x0 for x0, x1, w in r["w"] if w == "DESCRIZIONE"), 340) - 12
            v = rs[i + 1]; date = [(x0, w) for x0, x1, w in v["w"] if DATA.match(w)]
            if v["w"] and re.fullmatch(r"\d{4,8}", v["w"][0][2]) and v["w"][0][0] < 60: t["testa"]["matricola"] = v["w"][0][2]
            if date: t["testa"]["dataNascita"] = iso(date[0][1])
            if len(date) > 1: t["testa"]["dataAssunzione"] = iso(date[1][1])
            ces = [w for x0, w in date[2:] if x0 >= xl]
            if ces: t["testa"]["dataCessazione"] = iso(ces[-1])
            q = [w for x0, x1, w in v["w"] if x0 >= xq and x0 < 540 and not DATA.match(w)]
            if q: t["testa"]["qualifica"] = " ".join(q)
            qi = [w for x0, x1, w in v["w"] if x0 >= 540]
            if qi: t["testa"]["tipo"] = qi[0]
        if "ORE" in r["t"] and "GG. INPS" in r["t"].replace("GG.INPS", "GG. INPS") and i + 1 < len(rs):
            # ore lav, gg lav, ore retr, gg retr, ore straord (per posizione; nelle STD i decimali sono staccati: "96 00")
            nomi = [(215, "oreLav"), (262, "ggLav"), (305, "oreRetr"), (350, "ggRetr"), (395, "oreStr")]
            v = [(x0, x1, w) for x0, x1, w in rs[i + 1]["w"] if re.fullmatch(r"[\d.,]+", w)]
            j = 0
            while j < len(v):
                x0, x1, w = v[j]
                if "," not in w and j + 1 < len(v) and re.fullmatch(r"\d\d", v[j + 1][2]) and v[j + 1][0] - x1 < 16: w = f"{w},{v[j+1][2]}"; x1 = v[j + 1][1]; j += 1
                k = min(nomi, key=lambda n: abs(n[0] + 12 - (x0 + x1) / 2))
                if abs(k[0] + 12 - (x0 + x1) / 2) < 26 and k[1] not in t["testa"]: t["testa"][k[1]] = num(w)
                j += 1
    # elementi della retribuzione
    for i, r in enumerate(rs):
        if "TRIB" in r["t"] and "UZIO" in r["t"]:
            el = {}; k = i + 1
            while k < len(rs) and "TOTALE" not in rs[k]["t"] and rs[k]["y"] < 245:
                nome = []
                for x0, x1, w in rs[k]["w"]:
                    if NUM.match(w) and nome: el[" ".join(nome)] = num(w); nome = []
                    else: nome.append(w)
                k += 1
            t["testa"]["elementi"] = el
            for kk in range(k, min(k + 3, len(rs))):
                n = [w for _, _, w in rs[kk]["w"] if NUM.match(w)]
                if n and rs[kk]["y"] < 262: t["testa"]["totaleElementi"] = num(n[-1])
    # righe delle voci
    y_fine = next((r["y"] for r in rs if r["t"].startswith("NOTE") and "IMPONIBILE" in r["t"]), 610)
    y_tot = next((r["y"] for r in rs if "TOTALE" == r["t"].strip()), 245)
    sezione = sezione_iniziale
    for r in rs:
        if not (y_tot + 14 < r["y"] < y_fine - 3): continue
        tx = r["t"]
        # ratei di ferie, ROL, ex festività: "FERIE Res.AP : 12,758 … Saldo : 4,925" (SIC) o "FERIE : Matur. 88,677 Goduto …" (STD)
        if re.search(CHIAVI_RATEI + r"\s*:", tx) or re.search(r":\s*Matur\.", tx):
            ws0 = r["w"]
            if re.match(r"^[^:]*:\s*Matur\.", tx): et = tx.split(":")[0].strip()
            else: et = ws0[0][2] if ws0[0][0] < 56 and not re.fullmatch(CHIAVI_RATEI, ws0[0][2]) else None
            if et: t["_rateo"] = et; t["ratei"].setdefault(et, {})
            cur = t.get("_rateo")
            if cur:
                for m in re.finditer(CHIAVI_RATEI + r"\s*:?\s*(-?\d[\d.,]*-?)?", tx):
                    if m.group(2): t["ratei"][cur][m.group(1).strip(".").capitalize()] = num(m.group(2))
            continue
        nuova = next((s for k, s in SEZ if k in tx), None)
        if nuova and not (r["w"][0][0] < 56 and re.fullmatch(r"[A-Z0-9]{2,7}", r["w"][0][2]) and len(r["w"]) > 3 and nuova != "RATEI" and "ANNO" not in tx and "Anno" not in tx and "IMP.LORDI" not in tx): sezione = nuova; continue
        if "VOCI RETRIBUTIVE" in tx or "DESCRIZIONE VOCE" in tx or set(tx.replace(" ", "")) <= set("-") or ("Imponibili" in tx and "Aliquote" in tx):
            if "Imponibili" in tx and "Aliquote" in tx: sezione = "PREVIDENZIALI"
            continue
        ws = r["w"]
        if sezione == "RATEI": continue
        ha_cod = ws[0][0] < 56 and re.fullmatch(r"[A-Za-z0-9.]{2,8}", ws[0][2]) is not None
        nums = {}; desc = []; unita = None
        for x0, x1, w in (ws[1:] if ha_cod else ws):
            if NUM.match(w) and x1 > 232: 
                c = col(x1); nums[c] = nums.get(c, 0) + num(w) if c in nums else num(w)
            elif w in ("H", "G") and 215 < x0 < 245: unita = w
            else: desc.append(w)
        d = " ".join(desc).strip()
        if ha_cod: t["voci"].append({"sezione": sezione, "codice": ws[0][2], "descrizione": d, **({"unita": unita} if unita else {}), **({"totale": True} if ws[0][2] in TOTALI_730 else {}), **({"azienda": True} if "c/AZI" in d else {}), **nums})
        elif t["voci"] and d and not nums: t["voci"][-1]["nota"] = (t["voci"][-1].get("nota", "") + " " + d).strip()
        elif d: t["voci"].append({"sezione": sezione, "codice": "", "descrizione": d, **nums})
    t.pop("_rateo", None); t["sezione"] = sezione
    # totali (solo nell'ultima pagina del cedolino)
    def valori(y_h, limiti):
        v = next((r for r in rs if 3 < r["y"] - y_h < 16), None); o = {}
        if v:
            for x0, x1, w in v["w"]:
                if NUM.match(w):
                    k = next((n for lim, n in limiti if x1 <= lim), None)
                    if k: o[k] = num(w)
        return o
    for r in rs:
        tx = r["t"]
        if tx.startswith("IMPOSTA LORDA"): t["totali"].update(valori(r["y"], [(108, "impostaLorda"), (166, "detrLavDip"), (223, "detrConiuge"), (280, "detrFigli"), (336, "detrAltri"), (392, "detrUlteriori"), (503, "totDetrazioni"), (580, "impostaNetta")]))
        if tx.startswith("T.F.R.") and "IMPOSTA" in tx:
            v = next((x for x in rs if 3 < x["y"] - r["y"] < 16), None)
            n = [(x1, w) for x0, x1, w in v["w"] if NUM.match(w) and "," in w] if v else []
            if n and n[-1][0] > 500: t["totali"]["impostaTfr"] = num(n[-1][1])
            if n and n[0][0] < 110: t["totali"]["tfrLordo"] = num(n[0][1])
        if tx.startswith("EQUIP. IND.") and "impostaTfr" not in t["totali"]:
            # anticipo o saldo del TFR: lordo, riduzione, netto, aliquota, imposta (la riga sotto l'intestazione può essere un'altra)
            n = [(x0, x1, w) for x0, x1, w in r["w"] if NUM.match(w) and "," in w]
            if len(n) > 2 and n[-1][0] > 500: t["totali"]["impostaTfr"] = num(n[-1][2]); t["totali"].setdefault("tfrLordo", num(n[0][2]))
        if re.match(r"(?i)^imp\. ?sost\. ?dell.?irpef", tx):
            # imposta sostitutiva sui premi detassati: sta tra le note, ma entra nel totale delle trattenute
            n = [w for _, _, w in r["w"] if NUM.match(w) and "," in w]
            if len(n) > 1: t["totali"]["impostaSostitutiva"] = t["totali"].get("impostaSostitutiva", 0) + num(n[-1])
        if tx.startswith("PROGR"): t["totali"].update(valori(r["y"], [(126, "progrImponibileFiscale"), (203, "progrImpostaLorda"), (278, "detrProgressive"), (346, "impostaDovuta"), (427, "impostaPagata"), (503, "conguaglioCredito"), (580, "conguaglioDebito")]))
        if tx.startswith("TOT") and "COMPETENZE" in tx: t["totali"].update(valori(r["y"], [(126, "trattPrevFisc"), (228, "trattenute"), (328, "trattSulNetto"), (377, "arrotPrec"), (427, "arrotAtt"), (503, "totCompetenze"), (580, "totTrattenute")]))
        if tx.strip() == "NETTO" or (tx.strip().endswith(" NETTO") and r["w"][-1][0] > 500 and "IMPONIBILE" not in tx):
            v = next((x for x in rs if 3 < x["y"] - r["y"] < 16), None)
            n = [w.lstrip("*") for x0, x1, w in v["w"] if x1 > 520 and "," in w and NUM.match(w.lstrip("*"))] if v else []
            if n: t["totali"]["netto"] = num(n[-1]); t["ultima"] = True
        if "Emolumenti" in tx or "EMOLUMENTI" in tx.upper():
            n = [(x1, w) for x0, x1, w in r["w"] if NUM.match(w)]
            if n: t["totali"]["imponibileFiscale"] = num(n[0][1])
            if len(n) > 1: t["totali"]["impostaLordaMese"] = num(n[1][1])
    if "totCompetenze" in t["totali"]: t["ultima"] = True
    return t

def leggi_pdf(path, gruppo, station, mese_busta):
    d = fitz.open(path); out = []; cal = {}; cur = None; scarti = 0
    for page in d:
        txt = page.get_text()
        if "TIMBRATURE" in txt and "GIUSTIFICATIVI" in txt:
            c = leggi_calendario(page)
            if c["codice"]: cal[c["codice"]] = c
            continue
        if "COMPETENZE" not in txt.replace(" ", "") and "COMPETENZ" not in txt: scarti += 1; continue
        p = leggi_cedolino_pagina(page)
        cod = p["testa"].get("codice")
        if not cod: scarti += 1; continue
        if cur and cur["codice"] == cod and not cur["_chiuso"]: p = leggi_cedolino_pagina(page, cur["_sez"])
        if cur and cur["codice"] == cod and not cur["_chiuso"]:
            cur["_sez"] = p["sezione"]
            cur["voci"] += p["voci"]; cur["ratei"].update(p["ratei"]); cur["totali"].update(p["totali"]); cur["pagine"] += 1; cur["_chiuso"] = p["ultima"]
        else:
            cur = {"gruppo": gruppo, "station": station, "meseBusta": mese_busta or p["mese"], "periodo": p["mese"], **p["testa"], "voci": p["voci"], "ratei": p["ratei"], "totali": p["totali"], "pagine": 1, "_chiuso": p["ultima"], "_sez": p["sezione"]}
            out.append(cur)
    for c in out:
        c.pop("_chiuso"); c.pop("_sez"); k = cal.get(c["codice"])
        if k: c["calendario"] = {"mese": k["mese"], "giorni": k["giorni"], "riepilogo": k["riepilogo"]}; c["casa"] = k["casa"]
        # i totali del 730 ("Totale crediti/debiti") si escludono solo se ci sono anche le righe di dettaglio
        d730c = sum(v.get("competenza", 0) for v in c["voci"] if re.fullmatch(r"L[01]\d{3}", v["codice"]) and v["codice"] not in TOTALI_730)
        d730t = sum(v.get("trattenuta", 0) for v in c["voci"] if re.fullmatch(r"L[01]\d{3}", v["codice"]) and v["codice"] not in TOTALI_730)
        for v in c["voci"]:
            if v["codice"] == "L1110" and abs(d730c - v.get("competenza", 0)) > 0.02: v.pop("totale", None)
            if v["codice"] == "L1112" and abs(d730t - v.get("trattenuta", 0)) > 0.02: v.pop("totale", None)
        # addizionali rimborsate: una competenza e una trattenuta dello stesso importo si compensano e non entrano nei totali
        add = [v for v in c["voci"] if v["sezione"] == "ADDIZIONALI" or (v["codice"] in ("001", "002") and "ddizionale" in v["descrizione"])]
        # TFR versato a un fondo pensione: è scritto tra le competenze ma non entra nel totale
        for v in c["voci"]:
            if re.fullmatch(r"FA\d+", v["codice"]) and "TFR" in v["descrizione"].upper(): v["azienda"] = True
        for a in add:
            if a.get("competenza") and not a.get("compensata"):
                b = next((x for x in add if x is not a and not x.get("compensata") and abs(x.get("trattenuta", 0) - a["competenza"]) < 0.005), None)
                if b: a["compensata"] = b["compensata"] = True
        vv = [v for v in c["voci"] if not v.get("totale") and not v.get("azienda") and not v.get("compensata")]
        sc = sum(v.get("competenza", 0) for v in vv); st = sum(v.get("trattenuta", 0) for v in vv); T = c["totali"]
        if "totCompetenze" in T and "netto" in T and "totTrattenute" not in T and abs(T["totCompetenze"] - T["netto"]) < 0.005: T["totTrattenute"] = 0.0
        c["vuoto"] = not any(T.get(k) for k in ("totCompetenze", "totTrattenute", "netto")) and not any(v.get("competenza") or v.get("trattenuta") for v in c["voci"])
        # conguagli di fine anno (addizionali e INPS aggiuntivo a credito): sono scritti tra le competenze, ma il cedolino li toglie dalle trattenute
        if "totCompetenze" in T and sc + T.get("arrotAtt", 0) - T["totCompetenze"] > 0.05:
            cred = [v for v in vv if v.get("competenza") and not v.get("trattenuta") and (v["codice"] == "006CNG" or v["sezione"] == "ADDIZIONALI" or (v["codice"] in ("001", "002") and "ddizionale" in v["descrizione"]))]
            for n in range(1, min(len(cred), 6) + 1):
                g = next((g for g in combinations(cred, n) if abs(sum(v["competenza"] for v in g) + T["totCompetenze"] - T.get("arrotAtt", 0) - sc) < 0.02), None)
                if g:
                    for v in g: v["trattenuta"] = -v.pop("competenza")
                    sc = sum(v.get("competenza", 0) for v in vv); st = sum(v.get("trattenuta", 0) for v in vv); break
        bt = st + T.get("impostaSostitutiva", 0) + T.get("impostaNetta", 0) + T.get("impostaTfr", 0) + T.get("arrotPrec", 0) - T.get("totTrattenute", 0)
        varianti = [bt, bt - T.get("conguaglioCredito", 0), bt + T.get("conguaglioDebito", 0), bt - T.get("impostaTfr", 0), bt - T.get("impostaSostitutiva", 0)]
        c["controllo"] = {"competenze": round(sc + T.get("arrotAtt", 0) - T.get("totCompetenze", 0), 2) if "totCompetenze" in T else None,
                          "trattenute": round(min(varianti, key=abs), 2) if "totTrattenute" in T else None,
                          "netto": round(T.get("totCompetenze", 0) - T.get("totTrattenute", 0) - T.get("netto", 0), 2) if "netto" in T else None}
    return out, {"pagine": len(d), "calendari": len(cal), "scartate": scarti}

if __name__ == "__main__":
    base, dest = sys.argv[1], sys.argv[2]
    anno = sys.argv[3] if len(sys.argv) > 3 else str(__import__("datetime").date.today().year)  # anno delle buste
    nomi_m = ["Gennaio","Febbraio","Marzo","Aprile","Maggio","Giugno","Luglio","Agosto","Settembre","Ottobre","Novembre","Dicembre"]
    for cart in sorted(os.listdir(base)):
        for f in sorted(os.listdir(os.path.join(base, cart))):
            m = re.match(r"(SIC|STD)_([A-Z0-9]+)_(\w+)\.pdf", f)
            if not m: print("salto", f); continue
            mese = f"{anno}-{nomi_m.index(m.group(3))+1:02d}"
            ced, info = leggi_pdf(os.path.join(base, cart, f), m.group(1), m.group(2), mese)
            json.dump(ced, open(os.path.join(dest, f"{mese}_{m.group(1)}_{m.group(2)}.json"), "w"), ensure_ascii=False)
            okc = sum(1 for c in ced if c["controllo"]["competenze"] is not None and abs(c["controllo"]["competenze"]) < 0.06)
            okt = sum(1 for c in ced if c["controllo"]["trattenute"] is not None and abs(c["controllo"]["trattenute"]) < 0.06)
            okn = sum(1 for c in ced if c["controllo"]["netto"] is not None and abs(c["controllo"]["netto"]) < 0.06)
            print(f"{mese} {m.group(1)} {m.group(2)}: pagine {info['pagine']:4} cedolini {len(ced):4} calendari {info['calendari']:4} con cal {sum(1 for c in ced if 'calendario' in c):4} | comp ok {okc:4} tratt ok {okt:4} netto ok {okn:4} | scartate {info['scartate']} | periodi {sorted(set(c['periodo'] or '?' for c in ced))}")

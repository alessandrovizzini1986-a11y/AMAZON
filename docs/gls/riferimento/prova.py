# -*- coding: utf-8 -*-
"""
Prova del pacchetto: legge i file in ../esempi con i lettori di riferimento, rifa' i calcoli e li confronta con
valori_controllo.json. Deve finire con "TUTTO OK".

    python3 prova.py

Serve solo openpyxl (pip install openpyxl).
"""
import csv
import json
import os
import sys

QUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, QUI)
import calcolo as C            # noqa: E402
import lettori_txt as lt       # noqa: E402
import lettori_xlsx as lx      # noqa: E402
import mandato_parser as mp    # noqa: E402

ES = os.path.join(QUI, "..", "esempi")
DATI = os.path.join(QUI, "..", "dati_2026")
V = json.load(open(os.path.join(QUI, "valori_controllo.json"), encoding="utf-8"))
errori = []


def uguale(nome, trovato, atteso, tol=0.00006):
    ok = (abs(trovato - atteso) <= tol) if isinstance(trovato, float) and isinstance(atteso, (int, float)) else trovato == atteso
    if not ok:
        errori.append(f"{nome}: trovato {trovato!r}, atteso {atteso!r}")
    return ok


def leggi_csv(nome):
    with open(os.path.join(DATI, nome), encoding="utf-8") as f:
        return list(csv.DictReader(f, delimiter=";"))


# ---------------------------------------------------------------- 1. lettori sui file di esempio
print("1. Lettori sui file di esempio")
letti = {}
for nome, att in V["esempi"].items():
    p = os.path.join(ES, *nome.split("/"))
    if nome.lower().endswith(".xlsx"):
        tipo, o, c = lx.leggi_xlsx(p)
        uguale(f"{nome} tipo", tipo, att["tipo"])
        for k, v in att["controlli"].items():
            uguale(f"{nome} {k}", c[k], v)
    else:
        raw = open(p, "rb").read()
        tipo = lt.classifica(lt.decodifica(raw)[0])
        uguale(f"{nome} tipo", tipo, att["tipo"])
        if tipo == "MANDATO":
            o = mp.parse(p)
            uguale(f"{nome} righe", len(o["righe"]), att["righe"])
            uguale(f"{nome} affidate", sum(r["cons_affid"] for r in o["righe"]), att["affidate"])
            uguale(f"{nome} rotte", sum(C.e_rotta(r) for r in o["righe"]), att["rotte"])
            uguale(f"{nome} controlli", mp.controlli(o).get("OK"), True)
        elif tipo in lt.LETTORI:
            _, o, c = lt.leggi_file(p)
            uguale(f"{nome} data", o["data"], att["data"])
            uguale(f"{nome} righe", len(o["righe"]), att["righe"])
            uguale(f"{nome} anomalie", o.get("anomalie"), att["anomalie"])
            uguale(f"{nome} OK", c["OK"], att["OK"])
            if tipo == "CONSEGNE":
                uguale(f"{nome} consegnate", sum(r["consegnata"] for r in o["righe"]), att["consegnate"])
            if tipo == "RITIRI_ORARIO":
                uguale(f"{nome} ritiri totali", o["totale_dichiarato"], att["totale_dichiarato"])
        else:
            o = None
    letti[nome] = o
    print(f"   {nome:55s} {tipo}")

# ---------------------------------------------------------------- 2. controllo giornaliero
print("2. Controllo giornaliero (17/11 e 22/12 dai file di esempio)")
parco = [dict(r, tipo_mezzo=r["tipo_mezzo"] or None) for r in leggi_csv("parco_tipi.csv")]
forecast = [dict(data=r["data"], fcast=int(r["fcast"])) for r in leggi_csv("forecast_e3.csv")]
log = letti["GLS_Log_Giornaliero.xlsx"]["righe"]
report = letti["REPORT GIORNALIERO.xlsx"]["righe"]
righe, scelta = C.scegli_mandati([letti["E3_AL_301126.txt"], letti["E3_A_221226.txt"]])
giorni, mezzo = C.controllo_giornaliero(righe, log, parco, report, forecast)
per_data = {g["data"]: g for g in giorni}
SALTA = {"perf_media_5", "perf_tendenza", "perf_prevista", "giorno_anomalo", "per_mezzo"}     # servono tutti i mesi: prova 3
for d in ("2026-11-17", "2026-12-22"):
    att, g = V["controllo_giornaliero"][d], per_data[d]
    for k, v in att.items():
        if k not in SALTA:
            uguale(f"{d} {k}", g[k], v)
    for grp, vals in att["per_mezzo"].items():
        for k, v in vals.items():
            uguale(f"{d} {grp} {k}", g["per_mezzo"].get(grp, {}).get(k), v)
    print(f"   {d}: rotte {g['rotte']}, affidate {g['affidate']}, performance {g['performance']:.4f}, "
          + ", ".join(f"{k} {v['rotte']}" for k, v in sorted(g["per_mezzo"].items())))

# ---------------------------------------------------------------- 3. rotte per mese, tendenza e previsione su tutto il 2026
print("3. Rotte per mese, tendenza e previsione (dal CSV 2026)")
num = lambda t, f=float: None if t == "" else f(t)
G = [dict(data=r["data"], giorno_operativo=r["giorno_operativo"] == "1", ha_mandato=r["rotte"] != "", rotte=num(r["rotte"], int),
          affidate=num(r["affidate"], int), consegnate=num(r["consegnate"], int), atteso=r) for r in leggi_csv("controllo_giornaliero_2026.csv")]
C.tendenza_previsione(G)
for g in G:
    for k in ("perf_media_5", "perf_tendenza", "perf_prevista"):
        a = num(g["atteso"][k])
        if (g[k] is None) != (a is None) or (a is not None and abs(g[k] - a) > 0.00006):
            errori.append(f"{g['data']} {k}: trovato {g[k]}, atteso {a}")
mesi = {}
for g in G:
    if g["giorno_operativo"]:
        m = mesi.setdefault(g["data"][:7], [0, 0])
        m[0] += g["rotte"]
        m[1] += 1
for r in V["rotte_per_mese"]:
    uguale(f"rotte {r['mese']}", mesi[r["mese"]][0], r["rotte"])
    uguale(f"giorni operativi {r['mese']}", mesi[r["mese"]][1], r["giorni_operativi"])
    if r["rotte_tabella_alessandro"] is not None:
        uguale(f"rotte {r['mese']} contro la tabella di Alessandro", mesi[r["mese"]][0], r["rotte_tabella_alessandro"])
print("   " + ", ".join(f"{m[5:]}: {v[0]}" for m, v in sorted(mesi.items())))

# ---------------------------------------------------------------- 4. giornata tipo del 22/12
print("4. Giornata tipo del 22/12 (log + consegne + ritiri di esempio)")
d = "2026-12-22"
GA = C.giornate_autista(log, {d: letti["consegne 22.12.26.txt"]["righe"]}, {d: letti["ritiri orario 22.12.26.txt"]["righe"]},
                        {d: letti["ritiri pannello 22.12.26.txt"]["righe"]}, mezzo)
T = C.giornata_tipo(GA, d, d)
for grp, vals in V["giornata_tipo"]["giorno_2026-12-22"].items():
    for k, v in vals.items():
        uguale(f"giornata tipo {grp} {k}", T.get(grp, {}).get(k), v)
t = T["TOTALE"]
print(f"   arrivo {t['e1']}, partenza {t['u1']}, prima consegna {t['prima_consegna']}, meta' {t['meta_consegne']}, "
      f"95% {t['fine_consegne']}, rientro {t['e2']}, fine {t['u2']} ({t['giornate']} giornate)")

print()
if errori:
    print(f"ERRORI: {len(errori)}")
    for e in errori[:40]:
        print("  -", e)
    sys.exit(1)
print("TUTTO OK")

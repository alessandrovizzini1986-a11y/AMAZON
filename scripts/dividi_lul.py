"""Divide un LUL unico (per esempio le tredicesime di tutta Amazon in un PDF solo) in un PDF per station.

Uso:
  python3 scripts/dividi_lul.py ENTRATA.pdf CARTELLA_USCITA [--prefisso LUL_13_] [--togli-cf CODICEFISCALE ...]

Per ogni pagina legge la sede scritta sul cedolino («… Amazon SIC DLO2») e il codice fiscale del lavoratore; le pagine di
fila della stessa persona stanno insieme (calendario e cedolino, o un cedolino su più pagine) e prendono la station della
persona. Le pagine non si toccano: si copiano così come sono. --togli-cf salta tutte le pagine di quella persona.
Scrive CARTELLA_USCITA/<prefisso><STATION>.pdf e stampa quante persone e pagine vanno in ogni file; una persona senza
station finisce in <prefisso>SENZA_STATION.pdf e viene detta. I PDF restano fuori dal repo. Serve pymupdf.
"""
import sys, re, os, argparse, warnings
warnings.filterwarnings("ignore")
import fitz

STATION = re.compile(r"\b(DER1|DER2|DLO2|DLO4|DLO5|DLZ2|DLZ3|DVN1|DVN5|DVN6)\b")
CF = re.compile(r"\b[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-EHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]\b")


def gruppi(doc):
    """Le pagine raggruppate per persona: pagine di fila con lo stesso codice fiscale (una pagina senza codice segue la precedente)."""
    out = []
    for i, page in enumerate(doc):
        testo = page.get_text()
        cf = next(iter(CF.findall(testo)), None)
        st = STATION.search(testo)
        if out and (cf is None or cf == out[-1]["cf"]):
            out[-1]["pagine"].append(i)
            out[-1]["station"] = out[-1]["station"] or (st.group(1) if st else None)
            out[-1]["cf"] = out[-1]["cf"] or cf
        else:
            out.append({"cf": cf, "station": st.group(1) if st else None, "pagine": [i]})
    return out


def dividi(entrata, cartella, prefisso="LUL_", togli_cf=()):
    doc = fitz.open(entrata)
    togli = {c.upper() for c in togli_cf}
    per = {}
    tolte = 0
    for g in gruppi(doc):
        if g["cf"] and g["cf"] in togli:
            tolte += len(g["pagine"])
            continue
        per.setdefault(g["station"] or "SENZA_STATION", []).append(g)
    os.makedirs(cartella, exist_ok=True)
    righe = []
    for st in sorted(per):
        nuovo = fitz.open()
        for g in per[st]:
            for p in g["pagine"]:
                nuovo.insert_pdf(doc, from_page=p, to_page=p)
        nome = os.path.join(cartella, f"{prefisso}{st}.pdf")
        nuovo.save(nome, garbage=4, deflate=True)
        righe.append((st, len(per[st]), nuovo.page_count, nome))
        nuovo.close()
    return {"pagine": doc.page_count, "tolte": tolte, "file": righe, "trovati": bool(tolte) or not togli}


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("entrata"); ap.add_argument("cartella")
    ap.add_argument("--prefisso", default="LUL_")
    ap.add_argument("--togli-cf", nargs="*", default=[])
    a = ap.parse_args()
    r = dividi(a.entrata, a.cartella, a.prefisso, a.togli_cf)
    for st, persone, pagine, nome in r["file"]:
        print(f"{st}: {persone} persone, {pagine} pagine → {nome}")
    scritte = sum(p for _, _, p, _ in r["file"])
    print(f"pagine del file: {r['pagine']} · scritte: {scritte} · tolte: {r['tolte']}")
    if scritte + r["tolte"] != r["pagine"]: print("ATTENZIONE: le pagine non tornano"); sys.exit(1)
    if a.togli_cf and not r["tolte"]: print("ATTENZIONE: il codice fiscale da togliere non c'è nel file"); sys.exit(1)
    if any(st == "SENZA_STATION" for st, *_ in r["file"]): print("ATTENZIONE: ci sono persone senza station: guarda il file SENZA_STATION")

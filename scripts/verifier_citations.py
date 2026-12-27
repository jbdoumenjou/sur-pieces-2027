#!/usr/bin/env python3
"""Vérifie que chaque citation figure toujours à l'adresse indiquée : programmes, auto-définitions et changements de position.

Usage : python3 scripts/verifier_citations.py
Citation absente : échec. Page inaccessible : simple avertissement, car certains sites refusent les robots.
Bibliothèque standard, plus pdftotext (paquet poppler-utils) pour les PDF.
"""
import html, json, re, subprocess, sys, unicodedata, urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
AGENT = "Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"


def reduire(texte):
    """Ne garde que lettres et chiffres : ignore apostrophes, espaces et césures."""
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFKC", texte)).lower()


def versions(url):
    """Texte de la page. Pour un PDF, les deux ordres de lecture de pdftotext, car les colonnes les séparent."""
    req = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept-Language": "fr"})
    with urllib.request.urlopen(req, timeout=45) as r:
        octets = r.read()
    if octets[:5] == b"%PDF-":
        return [subprocess.run(["pdftotext", *o, "-", "-"], input=octets, capture_output=True, check=True, timeout=60).stdout.decode("utf-8", "replace") for o in ([], ["-layout"], ["-raw"])]
    try:
        texte = octets.decode("utf-8")
    except UnicodeDecodeError:  # quelques sites restent en windows-1252
        texte = octets.decode("cp1252", "replace")
    page = re.sub(r"(?is)<(script|style)\b.*?</\1>", " ", texte)
    return [html.unescape(re.sub(r"<[^>]+>", " ", page))]


def verifier(entree):
    url, citations = entree
    try:
        textes = [reduire(t) for t in versions(url)]
    except Exception as e:  # réseau, refus ou PDF illisible
        return url, f"{type(e).__name__} : {e}", []
    return url, None, [c for c in citations if not any(reduire(c[2]) in t for t in textes)]


def main():
    par_url = defaultdict(list)
    for question, positions in json.loads((RACINE / "data/programmes.json").read_text("utf-8")).items():
        for candidat, p in positions.items():
            par_url[p["url"]].append((question, candidat, p["citation"]))
    for c in json.loads((RACINE / "data/candidats.json").read_text("utf-8")):
        par_url[c["soi"]["url"]].append(("se définit", c["id"], c["soi"]["citation"]))
    for r in json.loads((RACINE / "data/revirements.json").read_text("utf-8")):
        for moment in ("avant", "apres"):
            if "citation" in r[moment]:
                par_url[r[moment]["url"]].append((r["sujet"], r["candidat"], r[moment]["citation"]))
    with ThreadPoolExecutor(8) as ex:
        resultats = list(ex.map(verifier, par_url.items()))
    absentes = [c for _, _, a in resultats for c in a]
    for url, erreur, _ in resultats:
        if erreur:
            print(f"::warning::Page inaccessible, {len(par_url[url])} citation(s) non vérifiée(s) : {url} ({erreur})")
    for question, candidat, citation in absentes:
        print(f"::error::Citation introuvable : {candidat}, {question} : « {citation} »")
    ignorees = sum(len(par_url[u]) for u, e, _ in resultats if e)
    total = sum(map(len, par_url.values()))
    print(f"{total - ignorees - len(absentes)} citations retrouvées sur {total}, {ignorees} non vérifiée(s).")
    return 1 if absentes else 0


if __name__ == "__main__":
    sys.exit(main())

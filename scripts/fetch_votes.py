#!/usr/bin/env python3
"""Régénère data/votes.json à partir des données ouvertes officielles.

Usage : python3 scripts/fetch_votes.py [--cache DOSSIER] [--check]
  --check  compare avec le fichier existant et échoue en cas de différence.
Bibliothèque standard uniquement.
"""
import argparse, csv, gzip, json, sys, tempfile, time, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
AN = "https://data.assemblee-nationale.fr/static/openData/repository/{leg}/loi/scrutins/Scrutins.json.zip"
PE = "https://github.com/HowTheyVote/data/releases/latest/download/{table}.csv.gz"
POSITIONS_AN = {"pours": "pour", "contres": "contre", "abstentions": "abstention"}
POSITIONS_PE = {"FOR": "pour", "AGAINST": "contre", "ABSTENTION": "abstention"}


def telecharger(url, cible, essais=4):
    """Télécharge une archive. Réessaie si le serveur répond par une erreur ou une page à la place du fichier."""
    signature = b"PK" if ".zip" in cible.name else b"\x1f\x8b"
    tmp = cible.with_suffix(".part")
    for essai in range(1, essais + 1):
        if cible.exists():
            return cible
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "sur-pieces-2027"})
            with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
                while bloc := r.read(1 << 20):
                    f.write(bloc)
            with open(tmp, "rb") as f:
                if f.read(2) != signature:
                    raise OSError("la réponse n'est pas l'archive attendue")
            tmp.rename(cible)
        except OSError as e:
            if essai == essais:
                raise SystemExit(f"Téléchargement impossible après {essais} essais : {url} ({e})")
            print(f"Essai {essai} raté pour {url} : {e}", file=sys.stderr)
            time.sleep(15 * essai)
    return cible


def liste(x):
    return x if isinstance(x, list) else [] if x is None else [x]


def vide():
    return {"pour": 0, "contre": 0, "abstention": 0}


def assemblee(chemin, leg, numeros, formations, acteurs):
    par_organe = {o: f["id"] for f in formations for o in f["an"]}
    sortie = {}
    with zipfile.ZipFile(chemin) as z:
        noms = {n.rsplit("/", 1)[-1]: n for n in z.namelist()}
        for num in numeros:
            s = json.loads(z.read(noms[f"VTANR5L{leg}V{num}.json"]))["scrutin"]
            res = {"chambre": "Assemblée nationale", "date": s["dateScrutin"], "titre": s["titre"].strip(),
                   "adopte": s["sort"]["code"] == "adopté",
                   "url": f"https://www.assemblee-nationale.fr/dyn/{leg}/scrutins/{num}",
                   "formations": {}, "personnes": {}}
            for g in liste(s["ventilationVotes"]["organe"]["groupes"]["groupe"]):
                v = g["vote"]
                fid = par_organe.get(g["organeRef"])
                if fid:
                    c = res["formations"].setdefault(fid, vide())
                    for cle, pos in (("pour", "pour"), ("contre", "contre"), ("abstentions", "abstention")):
                        c[pos] += int(v["decompteVoix"][cle])
                for cle, pos in POSITIONS_AN.items():
                    for votant in liste(((v.get("decompteNominatif") or {}).get(cle) or {}).get("votant")):
                        if votant["acteurRef"] in acteurs:
                            res["personnes"][acteurs[votant["acteurRef"]]] = pos
            sortie[f"an-{leg}-{num}"] = res
    return sortie


def parlement_europeen(votes, membres, ids, formations, deputes):
    par_parti = {p: f["id"] for f in formations for p in f["pe"]}
    sortie = {}
    with gzip.open(votes, "rt", encoding="utf-8") as f:
        for v in csv.DictReader(f):
            if v["id"] in ids:
                sortie[v["id"]] = {"chambre": "Parlement européen", "date": v["timestamp"][:10],
                                   "titre": v["display_title"], "adopte": int(v["count_for"]) > int(v["count_against"]),
                                   "url": f"https://howtheyvote.eu/votes/{v['id']}", "formations": {}, "personnes": {}}
    with gzip.open(membres, "rt", encoding="utf-8") as f:
        entete = next(csv.reader([next(f)]))
        # Le fichier compte des millions de lignes : on filtre avant d'analyser le CSV.
        utiles = (ligne for ligne in f if ligne.split(",", 1)[0] in sortie)
        for l in csv.DictReader(utiles, fieldnames=entete):
            if l["country_code"] != "FRA" or l["position"] not in POSITIONS_PE:
                continue
            pos, res = POSITIONS_PE[l["position"]], sortie[l["vote_id"]]
            if fid := par_parti.get(l["national_party_short_label"]):
                res["formations"].setdefault(fid, vide())[pos] += 1
            if l["member_id"] in deputes:
                res["personnes"][deputes[l["member_id"]]] = pos
    return {f"pe-{k}": v for k, v in sortie.items()}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache")
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    lire = lambda n: json.loads((RACINE / "data" / n).read_text(encoding="utf-8"))
    formations, candidats = lire("formations.json"), lire("candidats.json")
    refs = sorted({q["scrutin"] for q in lire("questions.json")})
    acteurs = {c["ids"]["an"]: c["id"] for c in candidats if c.get("ids", {}).get("an")}
    deputes = {c["ids"]["pe"]: c["id"] for c in candidats if c.get("ids", {}).get("pe")}
    legs = {}
    for r in refs:
        if r.startswith("an-"):
            _, leg, num = r.split("-")
            legs.setdefault(leg, []).append(num)
    ids_pe = {r[3:] for r in refs if r.startswith("pe-")}

    with tempfile.TemporaryDirectory() as tmp:
        cache = Path(args.cache or tmp)
        cache.mkdir(parents=True, exist_ok=True)
        a_faire = {leg: (AN.format(leg=leg), cache / f"an{leg}.zip") for leg in legs}
        a_faire |= {t: (PE.format(table=t), cache / f"{t}.csv.gz") for t in ("votes", "member_votes")}
        with ThreadPoolExecutor() as ex:
            fichiers = dict(zip(a_faire, ex.map(lambda a: telecharger(*a), a_faire.values())))
        scrutins = {}
        for leg, nums in legs.items():
            scrutins |= assemblee(fichiers[leg], leg, nums, formations, acteurs)
        scrutins |= parlement_europeen(fichiers["votes"], fichiers["member_votes"], ids_pe, formations, deputes)

    if manquants := set(refs) - set(scrutins):
        sys.exit(f"Scrutins introuvables : {sorted(manquants)}")
    texte = json.dumps(dict(sorted(scrutins.items())), ensure_ascii=False, indent=1, sort_keys=True) + "\n"
    cible = RACINE / "data" / "votes.json"
    if args.check:
        ancien = json.loads(cible.read_text(encoding="utf-8"))
        ecarts = [k for k in scrutins if ancien.get(k) != scrutins[k]] + [k for k in ancien if k not in scrutins]
        if ecarts:
            sys.exit(f"data/votes.json diffère des sources officielles : {ecarts}")
        print(f"{len(scrutins)} scrutins identiques aux sources officielles.")
    else:
        cible.write_text(texte, encoding="utf-8")
        print(f"{len(scrutins)} scrutins écrits.")


if __name__ == "__main__":
    main()

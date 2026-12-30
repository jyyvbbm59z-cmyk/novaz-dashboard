"""Jarvis se escucha a sí mismo: cada frase pasa a voz, la voz vuelve a texto y se comparan. De más a menos diferencias.
Uso, en el servidor: python3 ida_y_vuelta.py frases.txt > informe.txt   (una frase por línea)
Una diferencia puede ser de la voz, del oído o solo de cómo se escribe («Facom» y «Facón»): hay que mirarlas."""
import json
import re
import sys
import time
import unicodedata
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from difflib import SequenceMatcher
from urllib.parse import quote

from servicio import en_palabras

CASA = "http://127.0.0.1:8092"
PISTA = "En el taller: ¿Dónde está la dinamométrica? Abro el cajón tres del C1. Está en la balda dos del A1, o en la cesta uno del C3. Tornillos del cinco y un vaso del trece. He comprado una batería DeWalt. Una brida, una lima, cinta aislante y Loctite. Vale, apúntalo. Ya está. Ordénalo. Deshazlo."


def pide(ruta, cuerpo, **cabeceras):
    r = urllib.request.Request(CASA + ruta, cuerpo, {k.replace("_", "-"): v for k, v in cabeceras.items()})
    return urllib.request.urlopen(r, timeout=60).read()


def palabras(x):
    """Como suena: sin tildes ni signos, con las cifras en letra y b/v, ll/y, h igualadas. Un «sesta» por «cesta» sí cuenta."""
    x = re.sub(r"(?<=\d)[.,](?=\d{3}\b)", "", x)
    x = re.sub(r"(?<=\d),(?=\d\d (?:euros|€))", " con ", x)
    x = re.sub(r"\b([A-Z])(?=\d)", r"\1 ", x)
    x = re.sub(r"\bN[·.]?m\b", "newton metro", en_palabras(x))
    x = unicodedata.normalize("NFD", x.lower()).encode("ascii", "ignore").decode()
    x = re.sub(r"\bun[ao]?\b", "un", re.sub(r"[^a-z0-9 ]", " ", x))
    return re.sub(r"(.)\1", r"\1", re.sub(r"(?<!c)h", "", x.replace("v", "b").replace("ll", "y"))).split()


def comparar(dicho, oido):
    a, b = palabras(dicho), palabras(oido)
    # Pegadas o separadas da igual: «DeWalt», «de walt»
    if "".join(a) == "".join(b):
        return 0, []
    cambios = [(" ".join(a[i:j]), " ".join(b[k:n])) for op, i, j, k, n in SequenceMatcher(None, a, b, False).get_opcodes() if op != "equal"]
    cambios = [(x, y) for x, y in cambios if x.replace(" ", "") != y.replace(" ", "")]
    return sum(max(len(x.split()), len(y.split())) for x, y in cambios) / max(len(a), 1), cambios


if __name__ == "__main__":
    frases = [x.strip() for x in open(sys.argv[1], encoding="utf-8") if x.strip()]
    empieza = time.time()
    with ThreadPoolExecutor(1) as habla, ThreadPoolExecutor(1) as oye:
        voces = [habla.submit(pide, "/hablar", json.dumps({"texto": f}).encode(), content_type="application/json") for f in frases]
        textos = [oye.submit(lambda v: json.loads(pide("/oir", v.result(), content_type="audio/wav", x_pista=quote(PISTA)))["texto"], v) for v in voces]
        filas = []
        for f, t in zip(frases, textos):
            filas.append((*comparar(f, t.result()), f, t.result()))
            print(f"{len(filas)}/{len(frases)}", end="\r", file=sys.stderr)
    filas.sort(key=lambda x: -x[0])
    print(f"{len(filas)} frases, {sum(not x[0] for x in filas)} idénticas, {time.time() - empieza:.0f} s")
    for n, cambios, f, t in filas:
        if n:
            print(f"\n{n:.0%}  dice: {f}\n     oye:  {t}\n     " + "; ".join(f"«{a or '∅'}» → «{b or '∅'}»" for a, b in cambios))

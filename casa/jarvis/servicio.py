"""La parte de Jarvis que vive en el servidor de casa: piensa con el modelo local, pasa la voz a texto y habla.
No guarda nada ni ve la base de datos de la app. Usa la biblioteca estándar, faster-whisper y Supertonic."""
import hmac
import io
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.request
import wave
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote

MODELO = os.environ.get("MODELO_URL", "http://modelo:8080")
CLAVE = os.environ.get("JARVIS_CLAVE", "")
VOZ_MODELO = os.environ.get("VOZ_MODELO", "base")
VOZ_DIR = os.environ.get("VOZ_DIR", "/voz")
VOZ_EN = os.environ.get("VOZ_EN", "cpu")  # cpu o cuda
HABLA = os.environ.get("HABLA", "/voces")
HABLA_VOZ = os.environ.get("HABLA_VOZ", "M1")  # M1…M5, F1…F5
RITMO = float(os.environ.get("HABLA_RITMO", "1"))  # más de 1, más despacio
HILOS = int(os.environ.get("VOZ_HILOS", "8"))
ESPERA_MODELO = 8  # segundos que se espera si el modelo está con otra cosa (el becario)
MAX_JSON, MAX_AUDIO, MAX_HABLA = 400_000, 6 * 1024 * 1024, 1200

pensando = threading.Lock()
oyendo = threading.Lock()
hablando = threading.Lock()
_whisper = None
_voz = None


def whisper():
    global _whisper
    if _whisper is None:
        from faster_whisper import WhisperModel

        _whisper = WhisperModel(VOZ_MODELO, device=VOZ_EN, compute_type="int8_float16" if VOZ_EN == "cuda" else "int8", cpu_threads=HILOS, download_root=VOZ_DIR, local_files_only=True)
    return _whisper


def voz():
    global _voz
    if _voz is None:
        sys.path.append(HABLA + "/lib")  # detrás de lo que ya trae la imagen
        from supertonic import TTS

        v = TTS(model="supertonic-3", model_dir=HABLA + "/supertonic", auto_download=False, intra_op_num_threads=HILOS)
        _voz = v, v.get_voice_style(HABLA_VOZ)
    return _voz


def ocupado():
    """¿Está el modelo con un trozo del becario?"""
    try:
        with urllib.request.urlopen(MODELO + "/slots", timeout=2) as r:
            return all(s.get("is_processing") for s in json.load(r))
    except Exception:
        return False


class Ocupado(Exception):
    pass


# Hablando no se puede esperar a que razone. Cada modelo lo apaga con una palabra y da error con la de otro:
# Inkling, «none»; Qwen4, «off». Se prueba hasta dar con la suya, y otra vez si cambian el modelo
INTERRUPTORES = [{"enable_thinking": False, "reasoning_effort": x} for x in ("none", "off")] + [{"enable_thinking": False}]
_sin_razonar = INTERRUPTORES[0]


def llamar(ruta, pedido):
    req = urllib.request.Request(MODELO + ruta, json.dumps(pedido).encode(), {"content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def sin_razonar(ruta, pedido):
    global _sin_razonar
    fallo = None
    for x in [_sin_razonar] + [i for i in INTERRUPTORES if i != _sin_razonar]:
        try:
            r = llamar(ruta, pedido | {"chat_template_kwargs": x})
            _sin_razonar = x
            return r
        except urllib.error.HTTPError as e:
            fallo = e
            if e.code != 500 and e.code != 400:
                break
    raise fallo


@contextmanager
def turno():
    """El modelo atiende de uno en uno. Si está con otra cosa y no acaba pronto, se dice en vez de hacer esperar."""
    if not pensando.acquire(timeout=ESPERA_MODELO):
        raise Ocupado
    try:
        limite = time.time() + ESPERA_MODELO
        while ocupado():
            if time.time() > limite:
                raise Ocupado
            time.sleep(0.25)
        yield
    finally:
        pensando.release()


def elegir(cuerpo):
    """Una respuesta con la forma pedida y sin razonar antes: con forma fija, Inkling razona aunque se le diga que no,
    así que se le da la respuesta ya empezada."""
    with turno():
        texto = sin_razonar("/apply-template", {"messages": cuerpo["messages"]})["prompt"]
        if texto.endswith("<|end_message|>"):
            texto += "<|message_model|><|content_text|>"
        r = llamar("/completion", {"prompt": texto, "json_schema": cuerpo["esquema"], "temperature": 0, "n_predict": 900, "cache_prompt": True})
    return {"eleccion": json.loads(r["content"])}


def pensar(cuerpo):
    pedido = {
        "messages": cuerpo["messages"],
        "temperature": 0,
        "max_tokens": 700,
        "cache_prompt": True,
    }
    if cuerpo.get("tools"):
        pedido |= {"tools": cuerpo["tools"], "parallel_tool_calls": True}
    with turno():
        return sin_razonar("/v1/chat/completions", pedido)


def oir(audio, pista):
    with oyendo:
        trozos, _ = whisper().transcribe(io.BytesIO(audio), language="es", beam_size=5, vad_filter=True, initial_prompt=pista or None, condition_on_previous_text=False)
        # Lo que «oye» en un silencio no vale
        return " ".join(t.text.strip() for t in trozos if t.no_speech_prob < 0.7).strip()


# La voz se come cifras («1350» sonaba a 1380) y códigos («M6x40»): le llegan ya en palabras
UNOS = "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve".split()
DIECES = "x x x treinta cuarenta cincuenta sesenta setenta ochenta noventa".split()
CIENTOS = "x ciento doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos".split()
LETRAS = dict(zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ", "a be ce de e efe ge hache i jota ca ele eme ene o pe cu erre ese te u uve uve_doble equis i_griega zeta".split()))
PARTES = {"2": "medio", "4": "cuarto", "8": "octavo", "16": "dieciseisavo", "32": "treintaidosavo"}
UNIDADES = {"mm": "milímetros", "cm": "centímetros", "ml": "mililitros", "kg": "kilos", "g": "gramos", "m": "metros", "W": "vatios"}

# Marcas que lee a la inglesa y no se reconocen («Allen» sonaba a «hay en»), como se dicen aquí
MARCAS = {"Allen": "Alen", "Bahco": "Baco", "Launch": "Lonch", "Stahlwille": "Estalvile", "Tipp-Ex": "Típex", "Wera": "Vera"}


def cifra(n):
    if n < 30:
        return UNOS[n]
    if n < 100:
        return DIECES[n // 10] + (f" y {UNOS[n % 10]}" if n % 10 else "")
    if n == 100:
        return "cien"
    if n < 1000:
        return CIENTOS[n // 100] + (f" {cifra(n % 100)}" if n % 100 else "")
    miles, resto = divmod(n, 1000)
    return ("" if miles == 1 else ante(cifra(miles), False) + " ") + "mil" + (f" {cifra(resto)}" if resto else "")


def ante(x, ella):
    """El número delante de lo que cuenta: «un rollo», «veintiuna cajas», «doscientas unidades»."""
    if ella:
        return re.sub(r"cientos\b", "cientas", re.sub(r"quinientos\b", "quinientas", re.sub(r"uno$", "una", x)))
    return re.sub(r"uno$", "un", re.sub(r"veintiuno$", "veintiún", x))


def numero(m):
    d, coma, sigue = m[1], m[2], m[3]
    x = cifra(int(d)) if len(d) < 7 and (d == "0" or d[0] != "0") else " ".join(UNOS[int(c)] for c in d)
    if coma:
        return f"{x} coma {' '.join(UNOS[int(c)] for c in coma) if coma[0] == '0' else cifra(int(coma))}"
    # «balda 1 derecha» es la uno; «1 caja», una
    nombre = re.search(r"(\b[A-Z]|\b(?:balda|caj[óo]n|nivel|caja|cubo|altura|frase|n[úu]mero|del|al))\s$", m.string[: m.start()])
    if sigue and not nombre:
        return ante(x, bool(re.fullmatch(r"\w+as?|unidad(?:es)?|veces|llaves|bujías", sigue) and sigue not in ("días", "amperios")))
    return x


def deletrear(x):
    return " ".join(LETRAS[c].replace("_", " ") for c in x)


def fraccion(m):
    a, b, pulgada = int(m[1]), PARTES.get(m[2]), bool(m[3])
    if not b or a >= int(m[2]):
        return f"{m[1]} {m[2]}" + (" pulgadas" if pulgada else "")  # el neumático 120/70
    if a == 1:
        return "media pulgada" if b == "medio" and pulgada else ("" if b == "medio" else "un ") + b + (" de pulgada" if pulgada else "")
    return f"{cifra(a)} {b}s" + (" de pulgada" if pulgada else "")


def en_palabras(x):
    x = re.sub(r"\b(\d+) uds?\b", lambda m: m[1] + (" unidad" if m[1] == "1" else " unidades"), x)
    x = re.sub(r"\b(" + "|".join(MARCAS) + r")\b", lambda m: MARCAS[m[1]], x)
    x = re.sub(r"\bpzas?\b", "piezas", x).replace("Ø", "diámetro ")
    # «4-5-6» es una lista; «10–340» y «H 2–H 6», de una a otra. Las referencias («J.209-50») no se tocan
    x = re.sub(r"(?<![\w.-])\d+(?:[-–]\d+){2,}", lambda m: re.sub(r"[-–]", ", ", m[0]), x)
    x = re.sub(r"(?<![\w.,-])(\d+(?:,\d+)?)\s?[-–]\s?(?=\d)", r"\1 a ", x)
    x = re.sub(r"(?<=\d)[-–](?=[A-Z]{1,2} ?\d)", " a ", x)
    x = re.sub(r"(?<=\d)-(?=\d)", ", ", x)
    x = re.sub(r"(?<=\d) (?=\d)", ", ", x)  # «DCD778 18 voltios»: sin pausa suena a un solo número
    x = re.sub(r"(?<![\d/])(\d{1,3})/(\d{1,3})(?![\d/])\s*(\"|”|''|pulgadas?)?", fraccion, x)
    x = re.sub(r"(?<=\d)\s*(?:\"|”)", " pulgadas", x)
    x = re.sub(r"(?<=\d)\s*[x×]\s*(?=\d)|\s*×\s*", " por ", x)
    x = re.sub(r"(?<=\d)\s?(mm|cm|ml|kg|g|m|W)\b(?!\d)", lambda m: " " + UNIDADES[m[1]], x)
    x = re.sub(r"(?<=\d)\s*%", " por ciento", x)
    x = re.sub(r"(?<!equipo )\bM ?(?=\d)", "métrica ", x)  # M6x40: rosca de métrica 6 y 40 de largo. M1 también es un equipo
    # Letras pegadas a cifras: HF138, 10W40, GSF600, WD-40. Las de los muebles («E 1») ya las dice bien
    x = re.sub(r"(?<![A-Za-zÁ-ú])([A-Z]{1,4})[-.]?(?=\d)", lambda m: f" {deletrear(m[1])} ", x)
    x = re.sub(r"(?<=\d)-?([A-Z]{1,4})(?![A-Za-zÁ-ú])", lambda m: f" {deletrear(m[1])} ", x)
    x = re.sub(r"\b([A-Z]{2,4}|[BDF-HJ-NP-TV-Z]) (?=\d)", lambda m: f"{deletrear(m[1])} ", x)
    # Siglas sin vocales: HSS, BGS, PZ. Las otras (VAG, DOT) se leen como palabra
    x = re.sub(r"\b[B-DF-HJ-NP-TV-Z]{2,4}\b", lambda m: deletrear(m[0]), x)
    x = re.sub(r"(\d+)(?:[,.](\d+))?(?=(?:\s([a-zá-úñ]{3,}))?)", numero, x)
    return re.sub(r"\s+([.,;:?!])", r"\1", " ".join(x.split()))


def hablar(texto):
    import numpy as np

    texto = en_palabras(" ".join(texto.split())[:MAX_HABLA])
    if not texto:
        raise ValueError("nada que decir")
    with hablando:
        v, quien = voz()
        # Un carácter que no conoce le hace callar entero
        for c in v.model.text_processor.validate_text(texto)[1]:
            texto = texto.replace(c, " ")
        if not re.search(r"\w", texto):
            raise ValueError("nada que decir")
        onda = v.synthesize(texto, voice_style=quien, lang="es", total_steps=10, speed=1 / RITMO)[0].squeeze()
    # Deja medio segundo de silencio a cada lado, y habla bajito
    suena = np.flatnonzero(np.abs(onda) > 0.01)
    if len(suena):
        onda = onda[max(0, suena[0] - v.sample_rate // 20) : suena[-1] + v.sample_rate // 5]
        onda = onda * min(0.95 / np.abs(onda).max(), 0.13 / np.sqrt(np.mean(onda**2)))
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(v.sample_rate)
        w.writeframes((onda * 32767).astype("<i2").tobytes())
    return b.getvalue()


def preparar():
    for f in (voz, whisper):
        try:
            f()
        except Exception as e:  # sin voz o sin oído, lo demás sigue
            print(f"{f.__name__} no arranca: {type(e).__name__}: {e}", flush=True)


class Pide(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def responder(self, codigo, datos, tipo="application/json; charset=utf-8"):
        b = datos if isinstance(datos, bytes) else json.dumps(datos, ensure_ascii=False).encode()
        self.send_response(codigo)
        self.send_header("content-type", tipo)
        self.send_header("content-length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def permitido(self):
        if CLAVE:
            return hmac.compare_digest(self.headers.get("authorization", "").encode(), f"Bearer {CLAVE}".encode())
        # Sin clave solo vale desde el propio servidor: nada que venga de internet por el túnel
        return not (self.headers.get("cf-ray") or self.headers.get("x-forwarded-for"))

    def do_GET(self):
        if not self.permitido():
            return self.responder(401, {"error": "clave"})
        if self.path == "/salud":
            return self.responder(200, {"ok": True, "ocupado": ocupado()})
        self.responder(404, {"error": "no existe"})

    def do_POST(self):
        try:
            n = int(self.headers.get("content-length") or 0)
        except ValueError:
            n = 0
        if n <= 0 or n > (MAX_AUDIO if self.path == "/oir" else MAX_JSON) or not self.permitido():
            self.close_connection = True
            return self.responder(401 if not self.permitido() else 413, {"error": "no"})
        cuerpo = self.rfile.read(n)
        antes = time.time()
        try:
            if self.path == "/pensar":
                self.responder(200, pensar(json.loads(cuerpo)))
            elif self.path == "/elegir":
                self.responder(200, elegir(json.loads(cuerpo)))
            elif self.path == "/oir":
                self.responder(200, {"texto": oir(cuerpo, unquote(self.headers.get("x-pista", ""))[:600])})
            elif self.path == "/hablar":
                self.responder(200, hablar(str(json.loads(cuerpo)["texto"])), "audio/wav")
            else:
                return self.responder(404, {"error": "no existe"})
            print(f"{self.path} {time.time() - antes:.1f}s", flush=True)
        except Ocupado:
            self.responder(503, {"error": "ocupado"})
        except (KeyError, ValueError) as e:
            self.responder(400, {"error": str(e)[:200]})
        except Exception as e:  # el modelo caído, un audio roto…
            print(f"{self.path} FALLO {type(e).__name__}: {e}", flush=True)
            self.responder(502, {"error": type(e).__name__})

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    threading.Thread(target=preparar, daemon=True).start()
    print("Jarvis, en marcha", "con clave" if CLAVE else "SIN clave (solo local)", flush=True)
    ThreadingHTTPServer(("0.0.0.0", 8092), Pide).serve_forever()

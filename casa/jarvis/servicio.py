"""La parte de Jarvis que vive en el servidor de casa: piensa con el modelo local, pasa la voz a texto y habla.
No guarda nada ni ve la base de datos de la app. Usa la biblioteca estándar, faster-whisper y Piper."""
import hmac
import io
import json
import os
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
HABLA = os.environ.get("HABLA", "/voces/es_ES-davefx-medium.onnx")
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
        sys.path.append("/piper")  # detrás de lo que ya trae la imagen
        from piper_tts import PiperVoice

        _voz = PiperVoice.load(HABLA)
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


def hablar(texto):
    texto = " ".join(texto.split())[:MAX_HABLA]
    if not texto:
        raise ValueError("nada que decir")
    with hablando:
        v = voz()
        from piper_tts import SynthesisConfig

        b = io.BytesIO()
        with wave.open(b, "wb") as w:
            v.synthesize_wav(texto, w, syn_config=SynthesisConfig(length_scale=RITMO, sentence_silence=0.25))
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

# Jarvis: la parte de casa

La app (Cloudflare) pone los datos, los permisos y el «vale». Este servicio solo piensa, oye y habla; no ve la base de datos ni guarda nada.

| Ruta | Qué hace |
| --- | --- |
| `POST /pensar` | Un paso de la conversación con el modelo del becario (herramientas estilo OpenAI) |
| `POST /elegir` | Una respuesta con forma fija, sin razonar antes (dónde va algo, qué se ha dictado) |
| `POST /oir` | Audio → texto con faster-whisper |
| `POST /hablar` | Texto → audio (WAV) con Supertonic 3, voz «M1». Le pasa las cifras y los códigos ya en palabras |
| `GET /salud` | Si está en marcha y si el modelo está ocupado |

- El modelo atiende de uno en uno: si a los 8 s sigue ocupado (con el becario, si lo comparten), contesta 503 y la app pasa al modo sencillo.
- Sin `JARVIS_CLAVE` solo atiende al propio servidor y rechaza lo que llegue por un túnel de Cloudflare. **Antes de abrirlo a internet hay que poner la clave** aquí (`.env`) y en la app.
- `VOZ_MODELO`: el oído. Por defecto `/oido` (Whisper large-v3-turbo); `base` es el pequeño que trae Open WebUI, más rápido y mucho más sordo.
- `VOZ_EN`: `cpu` o `cuda`. En la gráfica solo cabe si el modelo que piensa le deja unos 2 GB.
- `HABLA_VOZ` (`M1`…`M5` hombres, `F1`…`F5` mujeres) y `HABLA_RITMO` (más de 1, más despacio), en `docker-compose.yml`.
- Si no hay voz en casa, la app habla con la del propio aparato.

## Instalar la voz y el oído

En el servidor, con esta carpeta en `~/jarvis`: `./descargar.sh voz` y `./descargar.sh oido` (2 GB en total; comprueba la huella de cada archivo). Luego:

    docker compose up -d

Lo que dice con cifras y códigos se comprueba con `python3 casa/jarvis/prueba_habla.py`.

Para oírlo entero, la ida y vuelta: cada frase pasa a voz, la voz vuelve a texto y salen las diferencias, de más a menos. En el servidor: `python3 ida_y_vuelta.py frases.txt` (una por línea; 266 tardan 5 minutos). Lo que falle se arregla en `en_palabras` y `MARCAS`, en `servicio.py`.

## Qué modelo piensa

Medido el 30-12-2026 en la RTX 4060 Ti de 16 GB, con la misma app:

| Modelo | Examen de Jarvis | Media | Banco del becario | Gráfica |
| --- | --- | --- | --- | --- |
| Inkling 2 Mini `IQ4_NL` (el del becario) | 52–54/55 | 6,0 s | 33/34 | 14,5 GB |
| Qwen4 35B Cloudroom `2bit` (sin censura) | 53–55/55 | 2,1 s | 30/34 | 12,5 GB |

En la gráfica solo cabe uno. Desde el 30-12-2026 está puesto el segundo, que además deja sitio para el oído (0,5 s en
vez de 3). Se cambia en el servidor, en `~/jarvis`:

    ./modelo.sh jarvis     # el sin censura, para Jarvis
    ./modelo.sh becario    # el del becario, antes de encargarle trabajo (sobre todo, sacar datos del manual)

Con el de Jarvis puesto, los encargos al becario esperan en la cola: no se pierden, pero no avanzan.

## Probar en el ordenador

`SERVIDOR=usuario@direccion ./casa/jarvis/probar.sh` abre el paso hasta el servidor y arranca la app en http://localhost:5173/jarvis con los datos locales. Si el servicio ya tiene clave, añade `JARVIS_CLAVE=…` delante.

## En la app

Variables: `JARVIS_URL`, `JARVIS_CLAVE` y, si el túnel va detrás de Access, `JARVIS_ACCESS_ID` y `JARVIS_ACCESS_SECRETO`.

Para conectar la app publicada, en el servidor: `./conectar.sh contenedor-del-tunel`. Pone la clave, deja que el túnel vea el servicio por la red interna y dice qué hay que escribir en Cloudflare.

## Sin la IA de casa

Sin `JARVIS_URL`, o si el servidor no contesta, la app sigue en modo sencillo: las frases corrientes del inventario van por reglas fijas (`packages/core/src/sencillo.ts`: dónde está, dónde guardo, qué hay en, he comprado, queda, se ha roto, mueve) y el resto lo intenta entender la IA de Cloudflare. No hay dictado de cajones ni ordenar.

## Subirlo de versión

1. En la app, Jarvis → «Lo que no he sabido hacer» → **Copiar para la revisión**.
2. Con cada fallo: corregir `packages/core/src/jarvis.ts` (reglas y herramientas), `packages/core/src/buscar.ts` (qué encuentra y qué no) o `apps/web/src/lib/server/jarvis.ts` (lo que mira la app).
3. Añadirlo a `casa/jarvis/examen.py` y pasar el examen entero. Si baja la nota, no se cambia. Sirve igual para probar otro modelo.

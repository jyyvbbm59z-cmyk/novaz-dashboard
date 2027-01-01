# Cambios y versiones

Qué ha cambiado en novaz, contado para quien lo usa. El detalle técnico está en el historial de git.

- **Versión**: `mayor.menor.arreglo`. Sube la primera si cambia la forma de trabajar, la segunda con cada mejora y la tercera con cada arreglo.
- Cada versión publicada lleva su etiqueta de git (`v1.2.0`). Volver a una anterior deshace el programa, **no los datos**: si entre medias hubo migraciones, hay que mirarlas antes.
- Lo que aún no está en la web va en «Sin publicar». Al publicar, pasa a tener número y fecha.

## Sin publicar

## Mejoras pendientes

Están en [Issues](https://github.com/jyyvbbm59z-cmyk/novaz-dashboard/issues?q=is%3Aissue+label%3Amejora), una por mejora. Se cierran al publicar la versión que las trae.

Lo que se corrige sale del uso: Jarvis guarda en `/jarvis/fallos` lo que no entiende y «Copiar para la revisión» lo deja listo.

## 1.8.0 · 2027-01-01 · Cerrar el taller

- **Cerrar el taller** (en el inicio, en «El local» y con un QR para la puerta): una pantalla con lo que queda por recoger. Qué herramienta sigue fuera y a qué balda va, qué se queda a medias, qué se tiene que ir hoy y cuántos días lleva la basura sin salir. Al cerrar, enseña lo hecho ese día y por dónde seguir el próximo.
- **Trabajos a medias**: en cada faena se apunta qué falta para seguir y si hay algo sin apretar. Mientras lo haya, avisa de **no arrancar** en el inicio y en la ficha del vehículo, y la faena no se puede cerrar.
- La lista de la última mirada y cada cuántos días sale la basura se cambian en Ajustes.

## 1.7.0 · 2027-01-01 · Nada se queda sin sitio ni sin día

- **Puesta a cero del local** (en «El local» y en el inicio): zona a zona y con el móvil en la mano. Tirar lo que sobra, marcar con cinta azul numerada lo que falta de la reforma y hacer una foto de cada balda. Se puede dejar a medias y seguir otro día por donde ibas.
- Las fotos se hacen seguidas, sin esperar a que suban. Después, sentado, la app propone la lista de lo que sale en cada una y se corrige antes de pasarla al inventario. La foto queda en la ficha del mueble.
- Las cosas dudosas con pegatina roja se recuerdan a los dos meses.
- **El local**: «Pegar lista» apunta muchas tareas de golpe, y los papeles del local tienen su propio tipo. En el inicio, lo de la reforma sin fecha va en una sola línea.
- **Una tarea con pasos sin marcar ya no se cierra sin avisar**: pregunta si están hechos o si lo que falta pasa a otra tarea. En las ya cerradas se ve qué pasos quedaron sin marcar.
- **De paso** (en Inventario): lo que no vive en el taller. Piezas que esperan a montarse, cosas de casa y lo que hay que devolver, cada una con su sitio y su último día. Avisa en el inicio cuando se acerca.
- **Lo comprado ya no se pierde**: al marcar como comprada una pieza para una avería, una revisión o el local, pregunta dónde se deja. La ficha del vehículo dice dónde está, y al cerrar la avería sale sola del inventario.
- **Los trabajos tienen día**: una faena puede llevar averías y mejoras, y se le pone fecha. Sale en la agenda y en el inicio con lo que falta por comprar, y al terminarla quedan hechas.
- Al comprar algo que caduca (silicona, líquido de frenos, pintura…) pide la fecha del bote.
- Arreglado: lo que se guardaba encima de un armario o una estantería (la balda 0) se quedaba sin balda. Una tarea del local que se repite conserva su tipo.

## 1.6.0 · 2026-12-31 · Tickets de golpe

- **Tickets y compras online, de golpe** (en «Registrar» y en Dinero): fotos, capturas de «Mis pedidos», facturas en PDF, CSV o el texto pegado, todos a la vez. Un mismo archivo puede traer varias compras. Se repasan y se apuntan todas de un toque, cada una con su ticket.
- Si el gasto ya estaba apuntado, no lo repite: le pone el ticket que le faltaba. Tampoco apunta dos veces la misma foto ni el mismo pedido.
- **Las fotos se leen mejor**, también en «He comprado algo»: se recorta el ticket y llega ampliado, aunque salga media mesa. Si el año parece mal leído o las líneas no suman el total, avisa.
- Las herramientas del ticket van al inventario con su precio. Si es una que ya tienes, le pone el precio en vez de sumar otra, y si se parece a alguna, pregunta antes de abrir ficha nueva.

## 1.5.0 · 2026-12-31 · El taller, realista

- **El taller en 3D, realista**: hormigón pulido que refleja, madera con veta, chapa pintada y aluminio. La luz está calculada, con sombras suaves y de contacto.
- Las herramientas salen recortadas, tumbadas en su cajón o de pie en su balda, sin tarjetas blancas. La que buscas deja su hueco encendido y flota delante.
- Lo que tapa el mueble al que vas se aparta y lo demás baja la luz, en vez de volverse todo de cristal.

## 1.4.0 · 2026-12-31 · El taller en 3D

- **El taller en 3D**: «¿Dónde está?» vuela por el taller desde la puerta hasta el mueble por el camino que harías andando, abre el cajón o las puertas y saca la foto de lo que buscas, con lo que tiene alrededor. Se toca para saltar y luego se puede girar y acercar. Con «Plano» se vuelve al dibujo de siempre, y se recuerda.
- **Plano**: se ve y se gira en 3D, entero o por plantas. Tocar un mueble lo abre, y al buscar se iluminan los muebles donde está.
- **Faenas**: «Recorrido» a pantalla completa. Lleva de una cosa a la siguiente andando lo menos posible y se marca con «Ya lo tengo». También sirve para devolver.
- **El plano es el del taller real**: medidas, fachada, pilares, altillo, escalera y muebles corregidos. Las rutas rodean los muebles y los carros pueden estar en diagonal.
- La zona EL pasa a ser AM (Almacén y soldadura): las etiquetas de esa zona hay que repetirlas.

## 1.3.0 · 2026-12-31 · Ficha a la primera

- Al pulsar algo del inventario se abre su ficha. La ruta para encontrarlo sale solo al pulsar su ubicación. Vale para Herramientas, Recambios y consumibles, Medidas y el buscador.
- El lápiz de editar sale de las listas del inventario: está dentro de la ficha, y así los nombres se leen mejor en el móvil.

## 1.2.1 · 2026-12-31 · Fotos del inventario

- Las fotos sin fondo del inventario se ven sobre blanco, también con el tema oscuro: las herramientas negras ya no se pierden.

## 1.2.0 · 2026-12-30 · Jarvis

- Asistente de voz: dónde está algo, dónde guardarlo, compras, cantidades, roturas, cambios de sitio e inventario de un cajón dictado. Consulta solo; para apuntar espera un «vale», y se puede deshacer.
- Piensa, oye y habla con el servidor de casa. Si está apagado, las frases corrientes siguen funcionando.
- Voz Supertonic (M1), con cifras, medidas y siglas bien dichas. Entiende «métrica 6 por 40» y «10W40».
- «He comprado algo» en una sola pantalla: gasto, inventario y sitio.
- El plano separa la planta baja y el altillo.
- El buscador entiende medidas dichas de palabra, y ni él ni el bot dan por bueno lo que solo se parece.

### De qué partimos

Las piezas del servidor de casa con las que funciona esta versión. Si se cambia una, se anota aquí la nueva y la nota que saca.

| Pieza | Versión |
|---|---|
| Modelo que piensa | `davidondrej/Qwen4-35B-A3B-Cloudroom-GGUF`, `Qwen4-35B-A3B-Cloudroom-2bit.gguf`, revisión `ba448e06` |
| Huella del modelo (sha256) | `449ec8a484c5573258aa71ec69fca20014fba5a476280ae67444d3ec4860f8db` |
| Programa del modelo | llama.cpp, build 13741 (`96585a55b`), contexto de 32.768 |
| Imagen de llama.cpp | `ghcr.io/ggml-org/llama.cpp@sha256:10d74142ccd8580406e68b1da47d449abec619627e80fb1cce10fc75734fdc3a` |
| Voz | Supertonic 3 (programa 1.3.1), voz M1, revisión `3cadd1ee` |
| Oído | `dropbox-dash/faster-whisper-large-v3-turbo`, con faster-whisper 1.1.1 |
| Huella del oído (sha256) | `e76620f83d5f5b69efd3d87e3dc180c1bd21df9fbebacfd4335e5e1efcc018da` |
| Imagen del servicio | `ghcr.io/open-webui/open-webui@sha256:55ba0040a92008490f77375b5f317c037d55a892e8bd454bf4e994619c202504` |

Nota de partida: **54 de 55** en `casa/jarvis/examen.py`, y 211 de 266 frases idénticas en `casa/jarvis/ida_y_vuelta.py`. Un modelo nuevo solo entra si iguala o mejora el examen.

## 1.1.0 · 2026-12-30 · Inventario profesional

- Medidas: qué herramienta cubre cada una, qué dinamométrica va para cada par y qué huecos tienen los juegos.
- Faenas: qué sacar para un trabajo, en orden de recorrido, y qué no ha vuelto al cerrar.
- Control: comprobaciones periódicas, caducidades, juegos incompletos y recuento.
- El altillo, como segunda planta del plano.

Migraciones 0054 a 0056.

## 1.0.0 · 2026-10-14 · La base

- Flota y restauraciones, revisiones, averías, fichas técnicas y manuales.
- Dinero, facturas, tickets por foto y lista de la compra.
- Inventario con plano del local, localizador y etiquetas QR.
- Bot e informe diario por Telegram, y usuarios con permisos.

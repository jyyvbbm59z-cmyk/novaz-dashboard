# Inventario a nivel profesional

**Para qué.** El inventario decía qué hay y dónde. En un taller las preguntas son otras: con qué aflojo esto, qué saco antes de empezar, ha vuelto todo a su sitio, me puedo fiar de esta dinamométrica.

## Qué hay

| Pantalla | Responde a |
|---|---|
| **Medidas** (`/inventario/medidas`) | Con qué se afloja un 17, qué dinamométrica va para 23 N·m, qué huecos tiene el taller |
| **Faenas** (`/faenas`) | Qué sacar para un trabajo, de dónde y en qué orden; qué falta por comprar; si ha vuelto todo |
| **Control** (`/inventario/control`) | Comprobaciones de las dinamométricas, caducidades, juegos incompletos, lo que no aparece y los datos por afinar |
| **Plano** | Ahora con el altillo como segunda planta; el camino sube por la escalera |

## Decisiones

- **Medidas**: cada herramienta lleva una lista de `{sistema, cuadradillo, valores, faltan}`. `8; 10; 13` son medidas seguras; `8-19` es un tramo: puede llevarla, pero la app dice que nadie lo ha comprobado. Lo que consta que falta manda sobre todo.
- **Dinamométricas**: por debajo del 20 % de su máximo se avisa (ISO 6789 no garantiza ahí la precisión) y se prefiere la más pequeña que llegue bien.
- **Faena**: guarda una foto de sus líneas, así que cambiar luego un procedimiento no la altera. Lo que no se sabe con qué se hace se pregunta una vez y se recuerda en `equivalencias`.
- **Cerrar una faena** pide cuentas de lo que salió y no ha vuelto (control de herramienta, como en aviación), descuenta lo gastado y, si se quiere, la apunta en el historial.
- **Aceites y líquidos**: solo valen si el uso es el mismo. Aceite de bomba de vacío no es aceite de motor.
- **Buscador**: una medida o un par devuelven lo que los cubre, no lo que lleva ese número en el nombre. `/api/buscar` ya no pide permiso de vehículos: cada bloque se filtra por área.
- **Altillo**: zonas y muebles salen del visualizador 3D del taller. Si algo no está montado, se borra desde «Editar plano».
- **Fuera**: préstamos y multiusuario.

## Datos

Migraciones `0054` (tablas y columnas), `0055` (altillo, comprobación anual de las dinamométricas, equivalencias) y `0056` (medidas y otros nombres). Las de datos van por nombre y solo escriben donde no hay nada, así que no pisan lo que se haya cambiado a mano.

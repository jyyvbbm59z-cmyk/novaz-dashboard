# Novaz Dashboard: notas para el desarrollo

- Todo en español: código de dominio, UI, commits y documentación.
- Node 24 (`.nvmrc`). Monorepo con npm workspaces: `apps/web` (SvelteKit 2 + Svelte 5 runes, Tailwind 4),
  `workers/avisos` (cron), `packages/core` (esquema Drizzle, migraciones, lógica pura + tests).
- Principio rector: **nada hardcodeado**. Tipos, vencimientos, planes, estados, categorías y plantillas
  son datos configurables desde Ajustes.
- Convenciones de datos: fechas de negocio `YYYY-MM-DD` (texto), importes en **céntimos** (entero),
  campos personalizados en JSON (`vehiculos.campos`, definidos en `tipos_vehiculo.campos`).
- Todo gasto/ingreso pasa por `movimientos`. Ahí se enganchará la contabilidad.
- Acciones de formulario: devuelven `{ mensaje?, momento? }`; el cliente usa `enviar()` / `accion()`
  de `$lib/enviar.ts` (avisos + momentos). Errores de validación con `ErrorFormulario` dentro de `accion()`.
- Lógica compartida de escritura en `apps/web/src/lib/server/acciones.ts`.
- Antes de dar algo por terminado: `npm test`, `npm run check`, `npm run build`.
- Todo cambio que se note al usar la app se apunta en `CAMBIOS.md`, en «Sin publicar». Al publicar: número y fecha allí,
  etiqueta de git (`vX.Y.Z`) y publicación en GitHub. Lo que quede por hacer, un issue con la etiqueta `mejora`.
  Si cambia el modelo, la voz o el oído de Jarvis: versión, huella y nota del examen en `CAMBIOS.md`. El repositorio es público: nada personal ni del servidor.
- Cambios de esquema: editar `schema.ts` → `npm run db:generate` → `npm run db:migrate:local`.
- ⚠️ **No uses joins dentro de `db.batch()`**: el driver D1 devuelve objetos por nombre de columna y las columnas
  repetidas (`id`, `nombre`…) se pisan entre tablas. Para consultas con join usa `Promise.all` (modo raw, correcto).

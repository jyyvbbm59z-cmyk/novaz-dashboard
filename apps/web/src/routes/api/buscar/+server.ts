import * as s from '@novaz/core/schema';
import { json } from '@sveltejs/kit';
import { buscarInventario, describirUbicacion, encaja, leerPar, medidaPedida, type SistemaMedida } from '@novaz/core';
import { desc, like, ne, or } from 'drizzle-orm';
import { soloVisibles } from '$lib/server/usuarios';
import { cargarPlano } from '$lib/server/ubicaciones';

const GRUPO_MEDIDA: Partial<Record<SistemaMedida, string>> = { vaso: 'hex', llave: 'hex', allen: 'allen', torx: 'torx', etorx: 'etorx', xzn: 'xzn', ph: 'ph', pz: 'pz' };

/** Lo del inventario: dónde está cada cosa, con qué se afloja una medida y las faenas. */
async function delTaller(locals: App.Locals, q: string) {
	const [articulos, plano, faenas] = await Promise.all([
		locals.db.select().from(s.articulos).where(ne(s.articulos.estado, 'baja')),
		cargarPlano(locals.db),
		locals.db.select().from(s.faenas).where(like(s.faenas.titulo, `%${q.replace(/[%_]/g, '')}%`)).orderBy(desc(s.faenas.id)).limit(4)
	]);
	const medida = medidaPedida(q);
	const par = leerPar(q);
	return [
		...(medida && GRUPO_MEDIDA[medida.sistemas[0]] ? [{ grupo: 'Medidas', titulo: `Con qué se afloja: ${q}`, sub: '', href: `/inventario/medidas?s=${GRUPO_MEDIDA[medida.sistemas[0]]}&v=${medida.v}` }] : []),
		...(par ? [{ grupo: 'Medidas', titulo: `Con qué dinamométrica se dan ${q}`, sub: '', href: `/inventario/medidas?s=par&nm=${Math.max(...par.nm)}` }] : []),
		...plano.muebles
			.map((m) => ({ m, codigo: describirUbicacion({ zonaId: m.zonaId, muebleId: m.id, nivel: null, contenedorId: null }, plano.zonas, plano.muebles, plano.contenedores).codigo ?? m.codigo }))
			.filter(({ m, codigo }) => encaja(q, `${m.nombre} ${codigo} ${codigo.replace(/[^A-Za-z0-9]/g, ' ')} ${plano.zonas.find((z) => z.id === m.zonaId)?.nombre ?? ''}`))
			.slice(0, 5)
			.map(({ m, codigo }) => ({ grupo: 'Muebles', titulo: m.nombre, sub: codigo, href: `/inventario/mueble/${m.id}` })),
		...buscarInventario(q, articulos, 8).map((a) => {
			const sitio = describirUbicacion(a, plano.zonas, plano.muebles, plano.contenedores);
			return { grupo: 'Inventario', titulo: a.nombre, sub: sitio.codigo ?? 'sin sitio', href: sitio.codigo ? `/inventario/plano?ver=${a.id}` : `/inventario?ver=${a.id}` };
		}),
		...soloVisibles(locals.yo, faenas, (f) => f.vehiculoId).map((f) => ({ grupo: 'Faenas', titulo: f.titulo, sub: f.cerrada ? 'terminada' : 'abierta', href: `/faenas/${f.id}` }))
	];
}

export const GET = async ({ url, locals }) => {
	const q = (url.searchParams.get('q') ?? '').trim();
	if (q.length < 2) return json([]);
	const p = `%${q.replace(/[%_]/g, '')}%`;
	const db = locals.db;
	const taller = locals.permisos.includes('inventario') ? await delTaller(locals, q) : [];
	// Cada uno encuentra solo lo de sus áreas
	if (!locals.permisos.includes('vehiculos')) return json(taller);
	const [vehiculos, entradas, vencimientos, contactos, restauraciones] = await db.batch([
		db
			.select({ id: s.vehiculos.id, alias: s.vehiculos.alias, matricula: s.vehiculos.matricula, marca: s.vehiculos.marca, modelo: s.vehiculos.modelo })
			.from(s.vehiculos)
			.where(or(like(s.vehiculos.alias, p), like(s.vehiculos.matricula, p), like(s.vehiculos.marca, p), like(s.vehiculos.modelo, p), like(s.vehiculos.bastidor, p)))
			.limit(8),
		db
			.select({ id: s.entradas.id, vehiculoId: s.entradas.vehiculoId, titulo: s.entradas.titulo, fecha: s.entradas.fecha })
			.from(s.entradas)
			.where(or(like(s.entradas.titulo, p), like(s.entradas.texto, p)))
			.limit(8),
		db
			.select({ id: s.vencimientos.id, vehiculoId: s.vencimientos.vehiculoId, referencia: s.vencimientos.referencia, proveedor: s.vencimientos.proveedor })
			.from(s.vencimientos)
			.where(or(like(s.vencimientos.referencia, p), like(s.vencimientos.proveedor, p)))
			.limit(5),
		db.select({ id: s.contactos.id, nombre: s.contactos.nombre }).from(s.contactos).where(or(like(s.contactos.nombre, p), like(s.contactos.telefono, p), like(s.contactos.email, p))).limit(5),
		db.select({ id: s.restauraciones.id, nombre: s.restauraciones.nombre }).from(s.restauraciones).where(like(s.restauraciones.nombre, p)).limit(5)
	]);

	// Buscar es leer: también encuentra lo de los vehículos privados de otros (que se abren en solo lectura)
	return json([
		...taller,
		...vehiculos.map((v) => ({ grupo: 'Vehículos', titulo: v.alias, sub: [v.marca, v.modelo].filter(Boolean).join(' '), matricula: v.matricula, href: `/flota/${v.id}` })),
		...restauraciones.map((r) => ({ grupo: 'Restauraciones', titulo: r.nombre, sub: '', href: `/restauraciones/${r.id}` })),
		...entradas.map((e) => ({ grupo: 'Historial', titulo: e.titulo, sub: e.fecha, href: `/flota/${e.vehiculoId}#entrada-${e.id}` })),
		...vencimientos.map((v) => ({ grupo: 'Pólizas y papeles', titulo: v.referencia ?? v.proveedor ?? 'Vencimiento', sub: v.proveedor ?? '', href: `/flota/${v.vehiculoId}?pestana=vencimientos` })),
		...contactos.map((c) => ({ grupo: 'Contactos', titulo: c.nombre, sub: '', href: `/contactos#c${c.id}` }))
	]);
};

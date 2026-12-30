import * as s from '@novaz/core/schema';
import { and, eq, inArray, isNull, ne } from 'drizzle-orm';
import { enTandas } from '@novaz/core';
import { accion, ErrorFormulario, leer } from '$lib/server/form';

export const actions = {
	/** Una comprobación hecha (dinamométrica, elevador…): apta o no. */
	controlar: accion(async ({ request, locals }) => {
		const f = leer(await request.formData());
		const articuloId = f.id('articuloId');
		const apta = f.texto('apta') !== 'no';
		const fecha = f.fecha('fecha') ?? locals.hoy;
		if (fecha > locals.hoy) throw new ErrorFormulario('La comprobación no puede ser de un día que no ha llegado');
		await locals.db.insert(s.controles).values({ articuloId, fecha, apta, notas: f.texto('notas') });
		// Una dinamométrica que no da la medida no se usa hasta arreglarla
		if (!apta) await locals.db.update(s.articulos).set({ estado: 'reparar' }).where(eq(s.articulos.id, articuloId));
		else await locals.db.update(s.articulos).set({ estado: 'ok' }).where(and(eq(s.articulos.id, articuloId), eq(s.articulos.estado, 'reparar')));
		return { mensaje: apta ? 'Comprobación apuntada' : 'Apuntada: no es apta, queda «a reparar»' };
	}),
	borrarControl: accion(async ({ request, locals }) => {
		await locals.db.delete(s.controles).where(eq(s.controles.id, leer(await request.formData()).id('id')));
		return { mensaje: 'Comprobación borrada' };
	}),
	estado: accion(async ({ request, locals }) => {
		const f = leer(await request.formData());
		await locals.db.update(s.articulos).set({ estado: 'ok', prestadaA: null }).where(eq(s.articulos.id, f.id('id')));
		return { mensaje: 'De vuelta en su sitio' };
	}),
	tipo: accion(async ({ request, locals }) => {
		const f = leer(await request.formData());
		const tipo = f.texto('tipo') === 'recambio' ? 'recambio' : 'consumible';
		await locals.db.update(s.articulos).set({ tipo }).where(eq(s.articulos.id, f.id('id')));
		return { mensaje: `Ahora es ${tipo === 'recambio' ? 'un recambio' : 'un consumible'}` };
	}),
	/** Mínimos de varios de una vez: campos min_<id>. */
	minimos: accion(async ({ request, locals }) => {
		const fd = await request.formData();
		const f = leer(fd);
		const porValor = new Map<number, number[]>();
		for (const k of fd.keys()) {
			const v = k.startsWith('min_') ? f.decimal(k) : null;
			if (v != null && v >= 0) porValor.set(v, [...(porValor.get(v) ?? []), Number(k.slice(4))]);
		}
		if (!porValor.size) throw new ErrorFormulario('Pon algún mínimo');
		for (const [stockMinimo, ids] of porValor)
			await enTandas(ids, async (p) => void (await locals.db.update(s.articulos).set({ stockMinimo }).where(and(inArray(s.articulos.id, p), ne(s.articulos.tipo, 'herramienta'), isNull(s.articulos.stockMinimo)))));
		return { mensaje: 'Mínimos guardados' };
	})
};

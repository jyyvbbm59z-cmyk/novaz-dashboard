import * as s from '@novaz/core/schema';
import { desc, eq, inArray } from 'drizzle-orm';
import { accion, leer } from '$lib/server/form';

export const load = async ({ locals }) => ({
	fallos: await locals.db.select().from(s.jarvisFallos).where(eq(s.jarvisFallos.revisado, false)).orderBy(desc(s.jarvisFallos.id)).limit(300)
});

export const actions = {
	/** Qué tendría que haber hecho. */
	nota: accion(async ({ request, locals }) => {
		const f = leer(await request.formData());
		await locals.db.update(s.jarvisFallos).set({ nota: f.texto('nota') }).where(eq(s.jarvisFallos.id, f.id('id')));
		return { mensaje: 'Anotado' };
	}),
	borrar: accion(async ({ request, locals }) => {
		await locals.db.delete(s.jarvisFallos).where(eq(s.jarvisFallos.id, leer(await request.formData()).id('id')));
		return { mensaje: 'Quitado' };
	}),
	/** Los que se han visto en esta página (no los que hayan entrado mientras). */
	revisados: accion(async ({ request, locals }) => {
		const ids = (leer(await request.formData()).texto('ids') ?? '').split(',').map(Number).filter(Number.isInteger);
		for (let k = 0; k < ids.length; k += 80) await locals.db.update(s.jarvisFallos).set({ revisado: true }).where(inArray(s.jarvisFallos.id, ids.slice(k, k + 80)));
		return { mensaje: 'Archivados' };
	})
};

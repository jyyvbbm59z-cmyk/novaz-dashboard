import * as s from '@novaz/core/schema';
import { inArray } from 'drizzle-orm';
import { cargarPuesta } from '$lib/server/local';

export const load = async ({ locals }) => {
	const [{ resumen }, tareas] = await Promise.all([
		cargarPuesta(locals),
		locals.db.select({ tipo: s.tareasLocal.tipo, marca: s.tareasLocal.marca }).from(s.tareasLocal).where(inArray(s.tareasLocal.estado, ['pendiente', 'en_curso']))
	]);
	const reforma = tareas.filter((t) => t.tipo === 'reforma');
	return { resumen, reforma: { abiertas: reforma.length, conCinta: reforma.filter((t) => t.marca).length } };
};

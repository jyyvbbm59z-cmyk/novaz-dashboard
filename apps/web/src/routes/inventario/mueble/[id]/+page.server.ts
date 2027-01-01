import * as s from '@novaz/core/schema';
import { error, redirect } from '@sveltejs/kit';
import { and, asc, eq } from 'drizzle-orm';

export const load = async ({ locals, params, parent, url }) => {
	const { plano } = await parent();
	// Etiquetas viejas: el QR de un contenedor que ya está en otro mueble lleva a donde está ahora
	const cont = plano.contenedores.find((c) => c.id === Number(url.searchParams.get('cont')));
	if (cont && cont.muebleId !== Number(params.id)) redirect(307, `/inventario/mueble/${cont.muebleId}?cont=${cont.id}`);
	const mueble = plano.muebles.find((m) => m.id === Number(params.id));
	if (!mueble) error(404, 'Ese mueble ya no está en el plano');
	// La última foto de cada balda (las de la puesta a cero); en orden, la más nueva manda
	const fotos = await locals.db
		.select({ nivel: s.puestaBaldas.nivel, clave: s.adjuntos.clave })
		.from(s.puestaBaldas)
		.innerJoin(s.adjuntos, and(eq(s.adjuntos.entidad, 'balda'), eq(s.adjuntos.entidadId, s.puestaBaldas.id)))
		.where(eq(s.puestaBaldas.muebleId, mueble.id))
		.orderBy(asc(s.adjuntos.id));
	return { mueble, fotosBalda: Object.fromEntries(fotos.map((f) => [String(f.nivel), f.clave])) as Record<string, string> };
};

import { cargarCierre, cerrarTaller } from '$lib/server/cierre';
import { accion, leer } from '$lib/server/form';

export const load = async ({ locals }) => ({ ...(await cargarCierre(locals)), lista: locals.ajustes.cierreLista });

export const actions = {
	cerrar: accion(async ({ request, locals }) => {
		const fuera = await cerrarTaller(locals, leer(await request.formData()).bool('basura'));
		return { mensaje: fuera ? `Cerrado, con ${fuera} ${fuera === 1 ? 'herramienta' : 'herramientas'} fuera de su sitio` : 'Taller cerrado', momento: fuera ? undefined : 'tareaHecha' };
	})
};

import * as s from '@novaz/core/schema';
import { error, json } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import { leerCompras } from '$lib/server/ia';

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_IMAGENES = 5;
const MAX_TEXTO = 120_000;

/** Lee un documento de compra (páginas en `imagen`, o su `texto`) y devuelve todas las compras que trae. No guarda nada. */
export const POST = async ({ request, platform, locals }) => {
	const ai = platform?.env.AI;
	if (!ai) error(501, 'Leer tickets necesita Workers AI, que no está disponible en este entorno');
	const fd = await request.formData();
	const imagenes = fd.getAll('imagen').filter((x): x is File => x instanceof File && x.type.startsWith('image/'));
	const texto = String(fd.get('texto') ?? '').trim();
	if (!imagenes.length && !texto) error(400, 'Falta el ticket');
	if (imagenes.length > MAX_IMAGENES) error(413, `Demasiadas páginas (máximo ${MAX_IMAGENES})`);
	if (imagenes.reduce((t, i) => t + i.size, 0) > MAX_BYTES) error(413, 'El archivo es demasiado grande');
	if (texto.length > MAX_TEXTO) error(413, 'Es demasiado largo: pártelo (por ejemplo, por meses)');

	const categorias = (await locals.db.select({ nombre: s.categorias.nombre }).from(s.categorias).where(eq(s.categorias.tipo, 'gasto')).orderBy(asc(s.categorias.orden))).map((c) => c.nombre);
	try {
		const paginas = await Promise.all(imagenes.map(async (i) => ({ mime: i.type, bytes: await i.arrayBuffer() })));
		return json(await leerCompras(ai, paginas.length ? { imagenes: paginas } : { texto }, categorias, locals.hoy));
	} catch (e) {
		// Solo el motivo: los documentos llevan nombres y direcciones
		console.error('Lectura de compras:', (e as Error).message.slice(0, 200));
		error(502, 'No he podido leerlo. Prueba otra vez o rellénalo a mano.');
	}
};

import { esDeZona, ordenarTareasLocal, sumarMeses, textoZona } from '@novaz/core';
import * as s from '@novaz/core/schema';
import { ESTADOS_PUESTA_BALDA, type EstadoPuestaBalda } from '@novaz/core/schema';
import { error } from '@sveltejs/kit';
import { and, eq, inArray } from 'drizzle-orm';
import { adjuntosDe } from '$lib/server/adjuntos';
import { accion, ErrorFormulario, leer } from '$lib/server/form';
import { cargarPuesta, fichaBalda, marcarPasoZona, ponerCinta } from '$lib/server/local';

const ABIERTAS = ['pendiente', 'en_curso'] as const;
const PEGATINAS = 'Revisar las pegatinas rojas';

async function zonaDe(locals: App.Locals, codigo: string) {
	const z = await locals.db.select().from(s.zonas).where(eq(s.zonas.codigo, codigo.toUpperCase())).get();
	if (!z) error(404, 'Esa zona no existe');
	return z;
}

export const load = async ({ locals, params }) => {
	const codigo = params.zona.toUpperCase();
	const [{ resumen, plano }, tareas] = await Promise.all([
		cargarPuesta(locals),
		locals.db.select().from(s.tareasLocal).where(inArray(s.tareasLocal.estado, [...ABIERTAS]))
	]);
	const zona = resumen.zonas.find((z) => z.zona.codigo === codigo);
	if (!zona) error(404, 'Esa zona no existe');
	// Los papeles no llevan cinta, y las pegatinas rojas ya llevan la suya
	const marcables = ordenarTareasLocal(tareas.filter((t) => t.tipo !== 'tramite' && !t.titulo.startsWith(PEGATINAS)), locals.hoy);
	const aqui = marcables.filter((t) => esDeZona(t.zona, zona.zona)).sort((a, b) => (a.marca ?? 1e9) - (b.marca ?? 1e9));
	const otra = resumen.siguiente?.zona.id === zona.zona.id ? null : resumen.siguiente;
	return {
		zona,
		muebles: plano.muebles.filter((m) => m.zonaId === zona.zona.id).map((m) => ({ id: m.id, codigo: m.codigo, nombre: m.nombre })),
		aqui,
		/** Apuntadas sin decir dónde: quizá estén en esta zona. */
		sinSitio: marcables.filter((t) => t.tipo === 'reforma' && !t.zona),
		fotos: await adjuntosDe(locals.db, 'local', aqui.map((t) => t.id)),
		siguiente: otra ? { codigo: otra.zona.codigo, nombre: otra.zona.nombre } : null,
		hechas: resumen.hechas,
		total: resumen.total
	};
};

export const actions = {
	paso: accion(async ({ request, locals, params }) => {
		const f = leer(await request.formData());
		const z = await zonaDe(locals, params.zona);
		const paso = f.texto('paso');
		if (paso !== 'tirado' && paso !== 'reforma') throw new ErrorFormulario('Ese paso no existe');
		const hecho = f.bool('hecho');
		await marcarPasoZona(locals.db, z.id, { [paso]: hecho ? locals.hoy : null, ...(hecho ? {} : { terminada: null }) });
		if (!hecho) return {};
		const pegatinas = paso === 'tirado' ? (f.entero('pegatinas') ?? 0) : 0;
		if (pegatinas <= 0) return { momento: 'tareaHecha' };
		// Dentro de dos meses, lo que siga con la pegatina se va
		const titulo = `${PEGATINAS} de ${z.nombre}`;
		const valores = {
			detalle: `${pegatinas === 1 ? 'Una cosa' : `${pegatinas} cosas`} con pegatina. Lo que no hayas tocado en estos dos meses, fuera.`,
			fechaLimite: sumarMeses(locals.hoy, 2)
		};
		const ya = await locals.db.select({ id: s.tareasLocal.id }).from(s.tareasLocal).where(and(eq(s.tareasLocal.titulo, titulo), inArray(s.tareasLocal.estado, [...ABIERTAS]))).get();
		if (ya) await locals.db.update(s.tareasLocal).set(valores).where(eq(s.tareasLocal.id, ya.id));
		else await locals.db.insert(s.tareasLocal).values({ titulo, zona: textoZona(z), ...valores });
		return { mensaje: 'Te aviso de las pegatinas dentro de dos meses', momento: 'tareaHecha' };
	}),

	/** Algo sin acabar que se ve al pasar: se apunta con su número de cinta. */
	nueva: accion(async ({ request, locals, params }) => {
		const f = leer(await request.formData());
		const z = await zonaDe(locals, params.zona);
		const [t] = await locals.db
			.insert(s.tareasLocal)
			.values({ titulo: f.obligatorio('titulo', 'qué falta'), tipo: 'reforma', zona: textoZona(z) })
			.returning({ id: s.tareasLocal.id, marca: s.tareasLocal.marca });
		const marca = await ponerCinta(locals.db, t, z);
		return { mensaje: `Escribe un ${marca} en la cinta y pégala`, tareaId: t.id, marca };
	}),

	/** Una que ya estaba apuntada: está en esta zona y lleva cinta. */
	cinta: accion(async ({ request, locals, params }) => {
		const id = leer(await request.formData()).id('id');
		const z = await zonaDe(locals, params.zona);
		const t = await locals.db.select({ id: s.tareasLocal.id, marca: s.tareasLocal.marca }).from(s.tareasLocal).where(eq(s.tareasLocal.id, id)).get();
		if (!t) throw new ErrorFormulario('Esa tarea ya no existe');
		const marca = await ponerCinta(locals.db, t, z);
		return { mensaje: `Escribe un ${marca} en la cinta y pégala`, marca };
	}),

	/** Una balda: la ficha donde cuelga su foto, o por qué no la lleva. */
	balda: accion(async ({ request, locals }) => {
		const f = leer(await request.formData());
		const estado = f.texto('estado') as EstadoPuestaBalda | null;
		if (estado && !ESTADOS_PUESTA_BALDA.includes(estado)) throw new ErrorFormulario('Estado no válido');
		const baldaId = await fichaBalda(locals.db, f.id('muebleId'), f.entero('nivel'), { estado, repasada: null });
		return { baldaId };
	}),

	/** Lo que falta de un mueble, de una vez. */
	resto: accion(async ({ request, locals }) => {
		const f = leer(await request.formData());
		const muebleId = f.id('muebleId');
		const estado = f.texto('estado') as EstadoPuestaBalda;
		if (!ESTADOS_PUESTA_BALDA.includes(estado)) throw new ErrorFormulario('Estado no válido');
		const { resumen } = await cargarPuesta(locals);
		for (const x of resumen.zonas.flatMap((z) => z.sitios)) if (x.muebleId === muebleId && x.estado === 'falta') await fichaBalda(locals.db, muebleId, x.nivel, { estado });
		return {};
	}),

	terminar: accion(async ({ locals, params }) => {
		const z = await zonaDe(locals, params.zona);
		const { resumen } = await cargarPuesta(locals);
		const paso = resumen.zonas.find((x) => x.zona.id === z.id)?.paso;
		if (paso && paso !== 'cerrar') throw new ErrorFormulario('Aún queda algo por hacer en esta zona');
		await marcarPasoZona(locals.db, z.id, { terminada: locals.hoy });
		return { mensaje: `${z.nombre}, a cero`, momento: 'faseCompletada' };
	}),

	reabrir: accion(async ({ locals, params }) => {
		const z = await zonaDe(locals, params.zona);
		await marcarPasoZona(locals.db, z.id, { tirado: null, reforma: null, terminada: null });
		return { mensaje: 'Zona abierta otra vez' };
	})
};

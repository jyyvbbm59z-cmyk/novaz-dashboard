// Puesta a cero del local: zona a zona, tirar lo que sobra, marcar lo que falta de la reforma y fotografiar las baldas.
import type { DisposicionMueble } from './ubicaciones';
import { codigoUbicacion, nombreNivel, numerosNivel } from './ubicaciones';
import type { EstadoPuestaBalda, TipoMueble, TipoTareaLocal } from './schema';

interface ZonaMin {
	id: number;
	codigo: string;
	nombre: string;
	color: string;
}
interface MuebleMin {
	id: number;
	zonaId: number | null;
	codigo: string;
	nombre: string;
	tipo: TipoMueble;
	niveles: number;
	disposicion?: DisposicionMueble | null;
}
interface BaldaVista {
	id: number;
	muebleId: number;
	nivel: number | null;
	estado: EstadoPuestaBalda | null;
	repasada: string | null;
	/** La última foto (su clave en el almacén). */
	foto: string | null;
}

/** Qué falta en la zona: el primer paso sin hacer, «cerrar» si ya está todo, null si está terminada. */
export type PasoPuesta = 'tirar' | 'reforma' | 'fotos' | 'cerrar';

export interface SitioPuesta {
	clave: string;
	muebleId: number;
	nivel: number | null;
	codigo: string;
	nombre: string;
	/** Lo que ya hay apuntado ahí en el inventario. */
	cosas: number;
	/** «apuntada»: ya tiene cosas en el inventario, no hace falta foto. */
	estado: 'falta' | 'foto' | 'apuntada' | EstadoPuestaBalda;
	baldaId: number | null;
	foto: string | null;
	/** Tiene foto y aún no se ha pasado al inventario. */
	porRepasar: boolean;
}
export interface ZonaPuesta<Z extends ZonaMin = ZonaMin> {
	zona: Z;
	tirado: string | null;
	reforma: string | null;
	terminada: string | null;
	sitios: SitioPuesta[];
	faltanFotos: number;
	empezada: boolean;
	paso: PasoPuesta | null;
}

export const claveSitio = (muebleId: number, nivel: number | null) => `${muebleId}:${nivel ?? ''}`;

/**
 * Lo que se fotografía de un mueble: cada balda o cajón; un panel de pared sale entero en una foto, y un equipo
 * (compresor, soldador…) no guarda nada.
 */
export function sitiosDeMueble(m: Pick<MuebleMin, 'tipo' | 'niveles' | 'disposicion'>): (number | null)[] {
	if (m.tipo === 'panel') return [null];
	if (m.niveles > 0) return numerosNivel(m);
	return m.tipo === 'equipo' ? [] : [null];
}

/** Cómo va la puesta a cero: cada zona con sus pasos y sus baldas, y por cuál seguir. */
export function resumenPuesta<Z extends ZonaMin>(d: {
	zonas: Z[];
	muebles: MuebleMin[];
	articulos: { muebleId: number | null; nivel: number | null }[];
	puestas: { zonaId: number; tirado: string | null; reforma: string | null; terminada: string | null }[];
	baldas: BaldaVista[];
	/** Sin permiso de inventario no se piden las fotos. */
	conFotos?: boolean;
}) {
	const cosasEn = new Map<string, number>();
	const suma = (k: string) => cosasEn.set(k, (cosasEn.get(k) ?? 0) + 1);
	for (const a of d.articulos) {
		if (a.muebleId == null) continue;
		suma(claveSitio(a.muebleId, a.nivel));
		suma(`${a.muebleId}:todo`);
	}
	const vistas = new Map(d.baldas.map((b) => [claveSitio(b.muebleId, b.nivel), b]));
	const zonas = d.zonas.map((zona): ZonaPuesta<Z> => {
		const p = d.puestas.find((x) => x.zonaId === zona.id);
		const sitios = (d.conFotos === false ? [] : d.muebles.filter((m) => m.zonaId === zona.id)).flatMap((m) =>
			sitiosDeMueble(m).map((nivel): SitioPuesta => {
				const clave = claveSitio(m.id, nivel);
				const b = vistas.get(clave);
				const cosas = cosasEn.get(nivel == null ? `${m.id}:todo` : clave) ?? 0;
				return {
					clave,
					muebleId: m.id,
					nivel,
					codigo: codigoUbicacion(zona, m, nivel) ?? m.codigo,
					nombre: nivel == null ? m.nombre : nombreNivel(m, nivel),
					cosas,
					estado: b?.foto ? 'foto' : (b?.estado ?? (cosas ? 'apuntada' : 'falta')),
					baldaId: b?.id ?? null,
					foto: b?.foto ?? null,
					porRepasar: Boolean(b?.foto && !b.repasada)
				};
			})
		);
		const faltanFotos = sitios.filter((x) => x.estado === 'falta').length;
		const [tirado, reforma, terminada] = [p?.tirado ?? null, p?.reforma ?? null, p?.terminada ?? null];
		return {
			zona,
			tirado,
			reforma,
			terminada,
			sitios,
			faltanFotos,
			empezada: Boolean(tirado || reforma || sitios.some((x) => x.estado === 'foto' || x.estado === 'vacia' || x.estado === 'saltada')),
			paso: terminada ? null : !tirado ? 'tirar' : !reforma ? 'reforma' : faltanFotos ? 'fotos' : 'cerrar'
		};
	});
	const sinTerminar = zonas.filter((z) => !z.terminada);
	return {
		zonas,
		total: zonas.length,
		hechas: zonas.length - sinTerminar.length,
		/** Por dónde seguir: la que está a medias o, si no hay, la primera sin hacer. */
		siguiente: sinTerminar.find((z) => z.empezada) ?? sinTerminar[0] ?? null,
		porRepasar: zonas.flatMap((z) => z.sitios.filter((x) => x.porRepasar))
	};
}
export type ResumenPuesta = ReturnType<typeof resumenPuesta>;

/** El número de la siguiente cinta azul. No se repite nunca: una cinta vieja olvidada no puede confundirse con otra. */
export const siguienteMarca = (tareas: { marca: number | null }[]) => Math.max(0, ...tareas.map((t) => t.marca ?? 0)) + 1;

const llano = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim();

/** Cómo se escribe una zona en una tarea del local. */
export const textoZona = (z: { codigo: string; nombre: string }) => (z.codigo === z.nombre ? z.codigo : `${z.codigo} · ${z.nombre}`);

/** ¿La zona escrita en una tarea («Z1», «BA · Baño», «baño») es esta? */
export function esDeZona(texto: string | null, z: { codigo: string; nombre: string }): boolean {
	if (!texto?.trim()) return false;
	const t = llano(texto);
	return [z.codigo, z.nombre, `${z.codigo} ${z.nombre}`].some((x) => llano(x) === t);
}

// ─── Una lista de tareas pegada ──────────────────────────────────────────────

export interface TareaDeLista {
	titulo: string;
	detalle: string | null;
	tipo: TipoTareaLocal;
}

const LARGO_TITULO = 120;

/**
 * Una tarea por línea. Una línea que acaba en dos puntos es un apartado: «Papeles:» hace trámites de lo que sigue,
 * «Mantenimiento:» mantenimiento y el resto, reforma. «Extintores: dos ABC» → título y detalle.
 */
export function leerListaTareas(texto: string, existentes: { titulo: string }[] = []): { tareas: TareaDeLista[]; repetidas: string[] } {
	let tipo: TipoTareaLocal = 'reforma';
	const vistas = new Set(existentes.map((t) => llano(t.titulo)));
	const tareas: TareaDeLista[] = [];
	const repetidas: string[] = [];
	for (const cruda of texto.split('\n')) {
		const linea = cruda.replace(/^\s*(?:[-*•·]|\[[ x]?\]|\d{1,3}[.)])\s*/i, '').replace(/^\[[ x]?\]\s*/i, '').trim();
		if (!linea) continue;
		if (linea.endsWith(':')) {
			const a = llano(linea);
			tipo = /papel|tramite|burocracia/.test(a) ? 'tramite' : /mantenimiento/.test(a) ? 'mantenimiento' : 'reforma';
			continue;
		}
		const corte = linea.indexOf(': ');
		let titulo = corte > 0 ? linea.slice(0, corte).trim() : linea;
		let detalle = corte > 0 ? linea.slice(corte + 2).trim() : null;
		if (titulo.length > LARGO_TITULO) ((detalle = linea), (titulo = `${titulo.slice(0, LARGO_TITULO - 1).trimEnd()}…`));
		const clave = llano(titulo);
		if (!clave) continue;
		if (vistas.has(clave)) {
			repetidas.push(titulo);
			continue;
		}
		vistas.add(clave);
		tareas.push({ titulo, detalle, tipo });
	}
	return { tareas, repetidas };
}

// Dónde está cada cosa en el local: plano a escala, zonas, muebles con baldas/cajones y códigos de ubicación
// al estilo de un almacén aeronáutico: «Z1·E2·3» = zona Z1, estantería E2, balda 3.
import type { TipoContenedor, TipoMueble } from './schema';

// ─── El plano del local (metros) ─────────────────────────────────────────────
// Medidas del visor 3D del taller, que es la referencia. Origen: esquina interior izquierda, a la altura de la esquina
// derecha de la fachada. X hacia la derecha, Y hacia el fondo. La fachada va inclinada y con un escalón tras el pilar A.

export interface Rect {
	x: number;
	y: number;
	ancho: number;
	alto: number;
}
export interface Pt {
	x: number;
	y: number;
}

export const PLANO_LOCAL = {
	ancho: 7.277,
	fondo: 15.436,
	/** Altura libre de la nave y del almacén. */
	techo: 4.05,
	/** Fachada: de la esquina izquierda (más atrás) a la derecha; pasado `escalon.x` queda más afuera. */
	fachada: { izq: { x: 0, y: 0.87 }, der: { x: 7.277, y: 0 }, escalon: { x: 4.022, y: 0.153 } },
	/** Hueco de la fachada (persiana), medido en X. */
	entrada: { desde: 0.428, hasta: 3.575, alto: 3.2 },
	/** Pilares centrales y pilastras de las paredes. */
	pilares: [
		{ x: 3.834, y: 0.272, ancho: 0.375, alto: 0.65 },
		{ x: 3.834, y: 4.532, ancho: 0.375, alto: 0.371 },
		{ x: 3.834, y: 8.062, ancho: 0.375, alto: 0.37 },
		{ x: 3.834, y: 11.594, ancho: 0.375, alto: 0.377 },
		{ x: 3.834, y: 15.121, ancho: 0.375, alto: 0.315 }
	] as Rect[],
	pilastras: [
		{ x: 0, y: 0.812, ancho: 0.13, alto: 0.478 },
		{ x: 0, y: 4.572, ancho: 0.125, alto: 0.37 },
		{ x: 0, y: 8.087, ancho: 0.125, alto: 0.37 },
		{ x: 0, y: 11.621, ancho: 0.38, alto: 0.35 },
		{ x: 7.064, y: 0, ancho: 0.213, alto: 0.645 },
		{ x: 7.051, y: 4.532, ancho: 0.226, alto: 0.375 },
		{ x: 7.027, y: 8.062, ancho: 0.25, alto: 0.63 },
		{ x: 7.022, y: 11.487, ancho: 0.255, alto: 0.37 },
		{ x: 7.002, y: 14.766, ancho: 0.275, alto: 0.67 }
	] as Rect[],
	/** Puerta corredera del fondo, al baño (en X). */
	puertaFondo: { desde: 4.915, hasta: 5.599 },
	/** Baño: 3,40 × 1,25 m. */
	cuarto: { x: 4.007, y: 15.726, ancho: 3.4, alto: 1.25 } as Rect,
	/** Tabiques del almacén (al fondo a la izquierda, techo a 2,40 m); su puerta da a limpieza. */
	tabiques: [
		{ x1: 0, y1: 12.021, x2: 4.209, y2: 12.021 },
		{ x1: 4.159, y1: 12.071, x2: 4.159, y2: 13.786 },
		{ x1: 4.159, y1: 14.686, x2: 4.159, y2: 15.121 }
	],
	techoAlmacen: 2.4,
	/** En el tabique con limpieza (en Y); abre hacia dentro: bisagra en el extremo del fondo. */
	puertaAlmacen: { x: 4.159, desde: 13.786, hasta: 14.686, alto: 2.1 },
	muro: 0.2,
	/** El altillo: la plataforma sobre el lado derecho y la escalera de molinero, que arranca en limpieza. */
	altillo: { x: 3.624, y: 0.16, ancho: 3.6, alto: 11.388, cota: 2.15 },
	escalera: { x: 4.274, y: 11.548, ancho: 0.7, alto: 1.1 } as Rect
} as const;

/** Fachada inclinada: su Y en cada X. */
export const yFachada = (x: number) => {
	const { izq, escalon } = PLANO_LOCAL.fachada;
	return izq.y - (600 / 6087) * x - (x >= escalon.x ? escalon.y : 0);
};

export const PLANTAS = ['Planta baja', 'Altillo'] as const;

/** Lo que se ve del plano entero (con margen para cotas y la entrada). */
export const VISTA_PLANO = { x: -0.45, y: -0.75, w: PLANO_LOCAL.ancho + 0.9, h: PLANO_LOCAL.cuarto.y + PLANO_LOCAL.cuarto.alto + 1.0 };
export type Camara = typeof VISTA_PLANO;
/** Lo que se ve del altillo: solo la plataforma y su escalera. */
export const VISTA_ALTILLO: Camara = {
	x: PLANO_LOCAL.altillo.x - 0.55,
	y: -0.35,
	w: PLANO_LOCAL.ancho - PLANO_LOCAL.altillo.x + 0.9,
	h: PLANO_LOCAL.escalera.y + PLANO_LOCAL.escalera.alto + 0.35 + 0.9
};

/** Cámara que encuadra algo del plano con la misma proporción que el plano entero (el dibujo no cambia de tamaño). */
export function cajaCamara(r: Rect | null, cerca = 1, VB: Camara = VISTA_PLANO): Camara {
	if (!r) return VB;
	const margen = (Math.max(r.ancho, r.alto) * 0.6 + 0.6) / cerca;
	let w = r.ancho + margen * 2;
	let h = r.alto + margen * 2;
	if (w / h > VB.w / VB.h) h = (w * VB.h) / VB.w;
	else w = (h * VB.w) / VB.h;
	const minW = 2.2 / cerca;
	if (w < minW) ((h = (minW * VB.h) / VB.w), (w = minW));
	// Sin salirse del plano: si el destino está pegado a una pared, la cámara se desplaza en vez de enseñar vacío
	const dentro = (v: number, tam: number, min: number, total: number) => (tam >= total ? min + (total - tam) / 2 : Math.min(Math.max(v, min), min + total - tam));
	return { x: dentro(r.x + r.ancho / 2 - w / 2, w, VB.x, VB.w), y: dentro(r.y + r.alto / 2 - h / 2, h, VB.y, VB.h), w, h };
}

/**
 * Las zonas del local: delante la entrada y pintura y madera; en medio Z1 y Z2; al fondo el almacén (con tabiques) y
 * limpieza. Se pueden cambiar desde la app. La electrónica está arriba, en el altillo.
 */
export const ZONAS_INICIALES: (Rect & { codigo: string; nombre: string; color: string; notas: string })[] = [
	{ codigo: 'EN', nombre: 'Entrada', color: '#4f86c6', x: 0, y: 0, ancho: 4.02, alto: 4.72, notas: 'Junto a la persiana' },
	{ codigo: 'PM', nombre: 'Pintura y madera', color: '#d08c3a', x: 4.02, y: 0, ancho: 3.257, alto: 4.72, notas: '' },
	{ codigo: 'Z1', nombre: 'Z1', color: '#5aa17f', x: 0, y: 4.72, ancho: 4.02, alto: 7.3, notas: '' },
	{ codigo: 'Z2', nombre: 'Z2', color: '#c45d5d', x: 4.02, y: 4.72, ancho: 3.257, alto: 6.83, notas: '' },
	{ codigo: 'AM', nombre: 'Almacén y soldadura', color: '#8a6fbf', x: 0, y: 12.02, ancho: 4.16, alto: 3.416, notas: 'Cuarto cerrado; se entra por limpieza' },
	{ codigo: 'LI', nombre: 'Limpieza', color: '#3fa6a6', x: 4.16, y: 11.55, ancho: 3.117, alto: 3.886, notas: '' },
	{ codigo: 'BA', nombre: 'Baño', color: '#9a8f6a', x: 4.007, y: 15.726, ancho: 3.4, alto: 1.25, notas: 'Puerta corredera' }
];

// ─── Muebles ─────────────────────────────────────────────────────────────────

export const MUEBLES: Record<TipoMueble, { nombre: string; prefijo: string; nivel: string; ancho: number; fondo: number; niveles: number; ayudaNivel: string }> = {
	estanteria: { nombre: 'Estantería', prefijo: 'E', nivel: 'balda', ancho: 0.9, fondo: 0.4, niveles: 5, ayudaNivel: 'La balda 1 es la de arriba; lo de encima, la 0' },
	armario: { nombre: 'Armario', prefijo: 'A', nivel: 'balda', ancho: 1.0, fondo: 0.5, niveles: 4, ayudaNivel: 'La balda 1 es la de arriba; lo de encima, la 0' },
	cajonera: { nombre: 'Cajonera', prefijo: 'C', nivel: 'cajón', ancho: 0.7, fondo: 0.46, niveles: 7, ayudaNivel: 'El cajón 1 es el de arriba' },
	panel: { nombre: 'Panel de pared', prefijo: 'P', nivel: 'fila', ancho: 2.0, fondo: 0.25, niveles: 4, ayudaNivel: 'La fila 1 es la de arriba' },
	banco: { nombre: 'Banco de trabajo', prefijo: 'B', nivel: 'cajón', ancho: 2.0, fondo: 0.75, niveles: 3, ayudaNivel: 'El cajón 1 es el de la izquierda' },
	carro: { nombre: 'Carro', prefijo: 'K', nivel: 'bandeja', ancho: 0.8, fondo: 0.45, niveles: 3, ayudaNivel: 'La bandeja 1 es la de arriba' },
	equipo: { nombre: 'Equipo', prefijo: 'M', nivel: 'nivel', ancho: 0.8, fondo: 0.8, niveles: 0, ayudaNivel: 'Compresor, elevador, soldador…' },
	otro: { nombre: 'Otro', prefijo: 'O', nivel: 'nivel', ancho: 0.6, fondo: 0.6, niveles: 1, ayudaNivel: '' }
};

// ─── Muebles a medida: filas de distinto alto, partidas en cajones, huecos ───

/** Una fila del mueble, de arriba a abajo: su alto (en «alturas de cajón») y en cuántos cajones se parte; o un hueco abierto. */
export interface FilaMueble {
	alto: number;
	cajones: number;
	hueco?: boolean;
	/** Empieza otra pieza (el carro bajo el cofre): se dibuja separada de la de encima. */
	aparte?: boolean;
}
export interface DisposicionMueble {
	filas: FilaMueble[];
	/** Cómo se llama cada nivel si no es lo del tipo de mueble («cesta» en un Råskog). */
	nivel?: string;
}
export interface NivelMueble {
	/** Su número en el código de ubicación: de arriba a abajo y, en una fila partida, de izquierda a derecha. */
	numero: number;
	fila: number;
	col: number;
	cols: number;
	/** Alto y posición desde arriba, en «alturas de cajón». */
	alto: number;
	desde: number;
	hueco: boolean;
	aparte: boolean;
	nombre: string;
}

type MuebleNiveles = { tipo: TipoMueble; niveles?: number; disposicion?: DisposicionMueble | null };

/** Cómo se llama un nivel de este mueble: balda, cajón, cesta… */
export const nombreDeNivel = (m: MuebleNiveles) => m.disposicion?.nivel?.trim() || MUEBLES[m.tipo].nivel;

/** «cajón» → «cajones», «balda» → «baldas». */
export const pluralNivel = (n: string) => (/[nlr]$/.test(n) ? `${n.replace('ó', 'o')}es` : `${n}s`);

/** Los niveles de un mueble: los de su disposición a medida o, si no tiene, todos iguales de arriba a abajo. */
export function nivelesMueble(m: MuebleNiveles): NivelMueble[] {
	const base = nombreDeNivel(m);
	const femenino = /a$/.test(base);
	const lado = (col: number, cols: number) =>
		cols === 2 ? (femenino ? ['izquierda', 'derecha'] : ['izquierdo', 'derecho'])[col] : cols === 3 ? (femenino ? ['izquierda', 'central', 'derecha'] : ['izquierdo', 'central', 'derecho'])[col] : `${col + 1}.º por la izquierda`;
	const filas: FilaMueble[] = m.disposicion?.filas?.length ? m.disposicion.filas : Array.from({ length: Math.max(m.niveles ?? 0, 0) }, () => ({ alto: 1, cajones: 1 }));
	const out: NivelMueble[] = [];
	let desde = 0;
	filas.forEach((f, fila) => {
		const cols = f.hueco ? 1 : Math.max(1, Math.round(f.cajones));
		for (let col = 0; col < cols; col++) {
			const numero = out.length + 1;
			const nombre = f.hueco ? `hueco ${numero}` : `${base} ${numero}${cols > 1 ? ` (${lado(col, cols)})` : ''}`;
			out.push({ numero, fila, col, cols, alto: f.alto, desde, hueco: !!f.hueco, aparte: !!f.aparte && fila > 0, nombre });
		}
		desde += f.alto;
	});
	return out;
}

// ─── El mueble visto de frente ───────────────────────────────────────────────

/** Alto de cada tipo si no se ha medido. */
const ALTO_TIPO: Record<TipoMueble, number> = { estanteria: 1.8, armario: 1.9, cajonera: 0.95, panel: 1.0, banco: 0.9, carro: 0.9, equipo: 1.0, otro: 1.0 };
export const GROSOR = 0.04;
/** Lo que se dibuja por encima del mueble para la balda 0. */
export const ALTO_ENCIMA = 0.26;
export const SEPARACION = 0.05;

export interface HuecoFrente {
	nivel: number;
	/** En metros, desde la esquina de arriba a la izquierda. */
	x: number;
	y: number;
	w: number;
	h: number;
	/** Hueco abierto (sin cajón). */
	abierto?: boolean;
	/** Empieza otra pieza: se dibuja la separación encima. */
	aparte?: boolean;
	/** La balda 0: encima del mueble. */
	encima?: boolean;
}

type MuebleFrente = MuebleNiveles & { ancho: number; alto?: number | null };
/** Carro de cestas (tipo Råskog de Ikea): cestas hondas, tubos a los lados, bastidor y ruedas. */
export const esRaskog = (m: MuebleNiveles) => m.tipo === 'carro' && nombreDeNivel(m) === 'cesta';
/** Cajones de verdad (se abren): las cestas, bandejas y baldas son abiertas. */
export const conCajones = (m: MuebleNiveles) => ['cajonera', 'carro', 'banco'].includes(m.tipo) && !['cesta', 'bandeja', 'balda'].includes(nombreDeNivel(m));

/** Ancho y alto del frente y dónde cae cada nivel, según el tipo de mueble y cómo se numera. Lo usan el dibujo de frente y el 3D. */
export function frenteDeMueble(m: MuebleFrente): { W: number; H: number; huecos: HuecoFrente[] } {
	const g = GROSOR;
	const W = Math.max(m.ancho, 0.3);
	const raskog = esRaskog(m);
	// Un carro o cajonera a medida crece con sus filas (un cofre sobre un carro es más alto)
	const unidades = m.disposicion?.filas.reduce((s, f) => s + f.alto, 0) ?? 0;
	const H = m.alto ?? (raskog ? 0.78 : Math.max(ALTO_TIPO[m.tipo] ?? 1, ['carro', 'cajonera'].includes(m.tipo) ? unidades * 0.085 + 0.16 : 0));
	const n = Math.max(m.niveles ?? 0, 0);
	if (!n) return { W, H, huecos: [] };
	if (m.tipo === 'banco' && !m.disposicion) {
		// Cajones bajo el tablero, de izquierda a derecha
		const w = (W - g * 2) / n;
		return { W, H, huecos: Array.from({ length: n }, (_, i) => ({ nivel: i + 1, x: g + i * w, y: 0.08, w, h: 0.22 })) };
	}
	const niv = nivelesMueble(m);
	if (raskog) {
		// Cada cesta: 12 cm de honda, repartidas entre arriba y el bastidor
		const hc = 0.12;
		const ultima = H - 0.1 - hc - 0.02;
		const paso = niv.length > 1 ? (ultima - 0.02) / (niv.length - 1) : 0;
		return { W, H, huecos: niv.map((x, i) => ({ nivel: x.numero, x: 0, y: 0.02 + i * paso, w: W, h: hc })) };
	}
	// Balda 0: lo de encima del mueble (estanterías y armarios), por fuera, arriba del todo
	const cero: HuecoFrente[] = tieneEncima(m.tipo) ? [{ nivel: 0, x: 0, y: -ALTO_ENCIMA, w: W, h: ALTO_ENCIMA - 0.015, encima: true }] : [];
	// Todo lo demás, de arriba a abajo (la 1 es la de arriba); a medida: filas de distinto alto, partidas, huecos
	const total = Math.max(...niv.map((x) => x.desde + x.alto), 1);
	const filasAparte = [...new Set(niv.filter((x) => x.aparte).map((x) => x.fila))];
	const u = (H - g * 2 - (m.tipo === 'carro' ? 0.12 : 0) - filasAparte.length * SEPARACION) / total;
	return {
		W,
		H,
		huecos: [
			...cero,
			...niv.map((x) => {
				const w = (W - g * 2) / x.cols;
				const sep = filasAparte.filter((f) => f <= x.fila).length * SEPARACION;
				return { nivel: x.numero, x: g + x.col * w, y: g + x.desde * u + sep, w, h: x.alto * u, abierto: x.hueco, aparte: x.aparte && x.col === 0 };
			})
		]
	};
}

/** Estanterías y armarios tienen balda 0: lo de encima, arriba del todo. */
export const tieneEncima = (tipo: TipoMueble) => tipo === 'estanteria' || tipo === 'armario';
/** El primer nivel que admite un mueble (0 si tiene encima). */
export const nivelMinimo = (tipo: TipoMueble) => (tieneEncima(tipo) ? 0 : 1);
/** ¿Existe ese nivel en el mueble? */
export const nivelValido = (m: { tipo: TipoMueble; niveles: number }, n: number | null | undefined): n is number => n != null && Number.isInteger(n) && n >= nivelMinimo(m.tipo) && n <= m.niveles;
/** Los números de nivel de un mueble, de arriba a abajo (con el 0 de encima si lo tiene). */
export const numerosNivel = (m: MuebleNiveles & { niveles: number }) => [...(tieneEncima(m.tipo) ? [0] : []), ...nivelesMueble(m).map((n) => n.numero)];

/** El nombre de un nivel concreto («cajón 2 (central)», «balda 3», «hueco 9», «balda 0 (encima)»). */
export function nombreNivel(m: MuebleNiveles, numero: number): string {
	if (numero === 0 && tieneEncima(m.tipo)) return `${nombreDeNivel(m)} 0 (encima)`;
	return nivelesMueble(m).find((n) => n.numero === numero)?.nombre ?? `${nombreDeNivel(m)} ${numero}`;
}

/** Valida y limpia una disposición que llega de un formulario (null si no vale o está vacía). */
export function limpiarDisposicion(x: unknown): DisposicionMueble | null {
	const d = x as Partial<DisposicionMueble> | null;
	if (!d || !Array.isArray(d.filas)) return null;
	const filas = d.filas
		.slice(0, 30)
		.map((f) => ({
			alto: Math.min(10, Math.max(0.5, Number(f?.alto) || 1)),
			cajones: Math.min(8, Math.max(1, Math.round(Number(f?.cajones) || 1))),
			...(f?.hueco ? { hueco: true } : {}),
			...(f?.aparte ? { aparte: true } : {})
		}));
	if (!filas.length) return null;
	const nivel = typeof d.nivel === 'string' && d.nivel.trim() ? d.nivel.trim().slice(0, 20).toLowerCase() : undefined;
	return { filas, ...(nivel ? { nivel } : {}) };
}

/** El siguiente código libre para un tipo de mueble: E1, E2… (único en todo el local). */
export function siguienteCodigoMueble(tipo: TipoMueble, existentes: { codigo: string }[]): string {
	const p = MUEBLES[tipo].prefijo;
	const usados = existentes.map((m) => m.codigo.match(new RegExp(`^${p}(\\d+)$`))?.[1]).filter(Boolean).map(Number);
	return `${p}${usados.length ? Math.max(...usados) + 1 : 1}`;
}

/**
 * Lo que ocupa en el plano. Con ángulo, el rectángulo que lo envuelve (un carro puesto en diagonal); sin él, `girado` cambia ancho por fondo.
 */
export function huella(m: { x: number; y: number; ancho: number; fondo: number; girado: boolean; angulo?: number | null }): Rect {
	if (m.angulo == null) return { x: m.x, y: m.y, ancho: m.girado ? m.fondo : m.ancho, alto: m.girado ? m.ancho : m.fondo };
	const a = (m.angulo * Math.PI) / 180;
	const [c, s] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
	const r3 = (v: number) => Math.round(v * 1000) / 1000;
	return { x: m.x, y: m.y, ancho: r3(m.ancho * c + m.fondo * s), alto: r3(m.ancho * s + m.fondo * c) };
}

/** En qué planta está un mueble: la de su zona (0 = planta baja, 1 = altillo). */
export const plantaDe = (m: { zonaId: number | null }, zonas: { id: number; planta: number }[]) => zonas.find((z) => z.id === m.zonaId)?.planta ?? 0;

/** La zona en la que cae un punto (la más pequeña si se solapan). */
export function zonaEnPunto<Z extends Rect & { id: number }>(x: number, y: number, zonas: Z[]): Z | null {
	const dentro = zonas.filter((z) => x >= z.x && x <= z.x + z.ancho && y >= z.y && y <= z.y + z.alto);
	return dentro.sort((a, b) => a.ancho * a.alto - b.ancho * b.alto)[0] ?? null;
}

// ─── Mover cosas: entender «la E3, balda 2» y «la caja de aceites» ───────────

const plano = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface DestinoTexto {
	muebleId: number;
	nivel: number | null;
	/** Tercio pedido (1 izquierda, 2 centro, 3 derecha), si lo dice. */
	columna: number | null;
}

/**
 * Adónde va algo, dicho a mano: «E3 balda 2», «el armario A1, abajo», «carro C1 cajón 3», «la estantería del fondo, tercio derecho».
 * Primero por código; si no, por el nombre del mueble (solo si hay uno que encaje). null si no se sabe qué mueble es.
 */
export function leerDestino(texto: string, muebles: { id: number; codigo: string; nombre: string; tipo: TipoMueble; niveles: number; disposicion?: DisposicionMueble | null }[]): DestinoTexto | null {
	const t = plano(texto);
	const codigos = [...t.matchAll(/\b([a-z]{1,2}\d{1,2})\b/g)].map((x) => x[1].toUpperCase());
	let m = muebles.find((x) => codigos.includes(x.codigo.toUpperCase()));
	if (!m) {
		const palabras = t.split(/[^a-z0-9]+/).filter((w) => w.length > 3);
		const candidatos = muebles.filter((x) => palabras.some((w) => plano(`${x.nombre} ${MUEBLES[x.tipo].nombre}`).includes(w)));
		if (candidatos.length === 1) m = candidatos[0];
	}
	if (!m) return null;
	const niveles = nivelesMueble(m);
	const num = t.match(/\b(?:balda|cajon|cesta|bandeja|fila|nivel|hueco|estante)\s*(?:n(?:umero|º|o)?\.?\s*)?(\d{1,2})\b/) ?? t.match(/\b[a-z]{1,2}\d{1,2}\s*[·.,-]?\s*(\d{1,2})\b/);
	let nivel: number | null = num ? Number(num[1]) : null;
	if (nivel == null && tieneEncima(m.tipo) && /\bencima\b/.test(t)) nivel = 0;
	if (nivel == null && niveles.length) {
		if (/\b(arriba del todo|la de arriba|el de arriba|arriba)\b/.test(t)) nivel = 1;
		else if (/\b(abajo del todo|la de abajo|el de abajo|abajo|el suelo|al fondo)\b/.test(t)) nivel = niveles.length;
	}
	if (nivel != null && (nivel < nivelMinimo(m.tipo) || nivel > niveles.length)) nivel = null;
	const columna = /\bizquierd/.test(t) ? 1 : /\b(centr|medio)/.test(t) ? 2 : /\bderech/.test(t) ? 3 : null;
	return { muebleId: m.id, nivel, columna };
}

/** Qué se mueve: un contenedor (por su nombre, su tipo o su letra) o, si no, un artículo. */
export function leerQueMover<C extends { id: number; letra: string; nombre: string; tipo: TipoContenedor }, A extends { id: number; nombre: string; marca: string | null; categoria: string | null; referencia: string | null }>(
	texto: string,
	contenedores: C[],
	articulos: A[]
): { contenedor: C } | { articulo: A } | null {
	const t = plano(texto);
	const tipoDicho = (Object.keys(CONTENEDORES) as TipoContenedor[]).find((k) => t.includes(plano(CONTENEDORES[k])));
	const resto = t
		.replace(/\b(el|la|los|las|de|del|con|mi)\b/g, ' ')
		.replace(new RegExp(`\\b(${Object.values(CONTENEDORES).map(plano).join('|')})s?\\b`, 'g'), ' ')
		.split(/[^a-z0-9]+/)
		.filter((w) => w.length > 1)
		.map((w) => w.replace(/(es|s)$/, ''));
	const porNombre = contenedores.filter((c) => resto.length && resto.every((w) => plano(c.nombre).includes(w)));
	const conTipo = tipoDicho ? porNombre.filter((c) => c.tipo === tipoDicho) : porNombre;
	if (conTipo.length === 1) return { contenedor: conTipo[0] };
	if (porNombre.length === 1) return { contenedor: porNombre[0] };
	// «La mochila» a secas, si solo hay una
	if (!resto.length && tipoDicho) {
		const delTipo = contenedores.filter((c) => c.tipo === tipoDicho);
		if (delTipo.length === 1) return { contenedor: delTipo[0] };
	}
	const art = buscarArticulos(texto, articulos, 1)[0];
	return art ? { articulo: art } : null;
}

// ─── Códigos y descripción ───────────────────────────────────────────────────

export function codigoUbicacion(
	zona: { codigo: string } | null | undefined,
	mueble: { codigo: string } | null | undefined,
	nivel?: number | null,
	contenedor?: { letra: string } | null
): string | null {
	if (!zona && !mueble) return null;
	return [zona?.codigo, mueble?.codigo, mueble && nivel != null ? String(nivel) : null, mueble && contenedor ? contenedor.letra : null].filter((x) => x != null && x !== '').join('·');
}

// ─── Contenedores (cubos, maletines, cajas dentro de una balda) ──────────────

export const CONTENEDORES: Record<TipoContenedor, string> = { cubo: 'Cubo', maletin: 'Maletín', caja: 'Caja', bandeja: 'Bandeja', bolsa: 'Bolsa', mochila: 'Mochila', otro: 'Contenedor' };

// ─── Rejilla de una balda: 3 tercios a lo ancho × 3 alturas de caja baja ──────

export const REJILLA = { columnas: 3, alturas: 3 } as const;
/** Lo que suele ocupar de alto cada tipo (en alturas de caja baja). */
export const ALTO_CONTENEDOR: Record<TipoContenedor, number> = { cubo: 2, maletin: 1, caja: 1, bandeja: 1, bolsa: 2, mochila: 3, otro: 1 };
/** Muebles con baldas en los que los contenedores se colocan en la rejilla. */
export const conRejilla = (tipo: TipoMueble) => tipo === 'estanteria' || tipo === 'armario';

export interface Celda {
	/** Tercio desde la izquierda (1–3). */
	columna: number;
	ancho: number;
	/** Alturas por debajo (0 = sobre la balda). */
	piso: number;
	alto: number;
}
type ContRejilla = { id: number; letra: string; tipo: TipoContenedor; columna?: number | null; ancho?: number | null; piso?: number | null; alto?: number | null };

const recortar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(v)));
/** Una celda dentro de la rejilla (lo que se sale, se mete). */
export function encajar(c: { [K in keyof Celda]?: number | null }): Celda {
	const ancho = recortar(c.ancho ?? 1, 1, REJILLA.columnas);
	const alto = recortar(c.alto ?? 1, 1, REJILLA.alturas);
	return { ancho, alto, columna: recortar(c.columna ?? 1, 1, REJILLA.columnas - ancho + 1), piso: recortar(c.piso ?? 0, 0, REJILLA.alturas - alto) };
}
const casillas = (c: Celda) => {
	const out: string[] = [];
	for (let x = c.columna; x < c.columna + c.ancho; x++) for (let y = c.piso; y < c.piso + c.alto; y++) out.push(`${x}:${y}`);
	return out;
};
/** ¿Se pisan dos celdas? */
export const sePisan = (a: Celda, b: Celda) => casillas(a).some((k) => casillas(b).includes(k));

/** El primer sitio libre (de izquierda a derecha y de abajo arriba) para algo de este tamaño; null si no cabe. */
export function huecoLibre(ocupadas: Celda[], tam: { ancho: number; alto: number }): Celda | null {
	for (let columna = 1; columna <= REJILLA.columnas - tam.ancho + 1; columna++)
		for (let piso = 0; piso <= REJILLA.alturas - tam.alto; piso++) {
			const c = { columna, piso, ancho: tam.ancho, alto: tam.alto };
			if (!ocupadas.some((o) => sePisan(o, c))) return c;
		}
	return null;
}

/**
 * Dónde va cada contenedor de una balda en la rejilla. Los colocados, donde digan; los que no, en el primer hueco
 * (con el alto típico de su tipo). null si ninguno está colocado (y no se fuerza): entonces se reparten a lo ancho, como siempre.
 */
export function rejillaBalda(cs: ContRejilla[], forzar = false): Map<number, Celda> | null {
	if (!forzar && !cs.some((c) => c.columna != null)) return null;
	const out = new Map<number, Celda>();
	for (const c of cs) if (c.columna != null) out.set(c.id, encajar(c));
	for (const c of [...cs].filter((c) => c.columna == null).sort((a, b) => ordenLetra(a.letra, b.letra))) {
		const tam = { ancho: recortar(c.ancho ?? 1, 1, 3), alto: recortar(c.alto ?? ALTO_CONTENEDOR[c.tipo], 1, 3) };
		out.set(c.id, huecoLibre([...out.values()], tam) ?? huecoLibre([...out.values()], { ancho: 1, alto: 1 }) ?? encajar({}));
	}
	return out;
}

/** La siguiente letra libre en una balda (A, B… Z, luego AA, AB…). */
export function siguienteLetra(usadas: string[]): string {
	const nombre = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : nombre(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));
	for (let i = 0; ; i++) if (!usadas.includes(nombre(i))) return nombre(i);
}

/** Orden de las letras en la balda (A, B, … Z, AA…): de izquierda a derecha. */
export const ordenLetra = (a: string, b: string) => a.length - b.length || a.localeCompare(b);

type ZonaMin = { id: number; codigo: string; nombre: string };
type MuebleMin = { id: number; codigo: string; nombre: string; tipo: TipoMueble; zonaId: number | null; niveles?: number; disposicion?: DisposicionMueble | null };
type ContenedorMin = { id: number; letra: string; nombre: string; tipo: TipoContenedor };

export interface UbicacionDescrita {
	/** «Z1·E2·3», «Z1·E2·3·B», o null si no está ubicado en el plano. */
	codigo: string | null;
	/** «Herramientas · Estantería E2 · balda 3 · Cubo B (electricidad)». */
	texto: string | null;
	zonaId: number | null;
	muebleId: number | null;
	contenedorId: number | null;
}

export function describirUbicacion(
	a: { zonaId: number | null; muebleId: number | null; nivel: number | null; contenedorId?: number | null; ubicacion?: string | null },
	zonas: ZonaMin[],
	muebles: MuebleMin[],
	contenedores: ContenedorMin[] = []
): UbicacionDescrita {
	const mueble = a.muebleId ? muebles.find((m) => m.id === a.muebleId) : undefined;
	const zona = zonas.find((z) => z.id === (mueble ? mueble.zonaId : a.zonaId));
	const cont = mueble && a.contenedorId ? contenedores.find((c) => c.id === a.contenedorId) : undefined;
	const codigo = codigoUbicacion(zona, mueble, a.nivel, cont);
	const partes = [
		zona?.nombre,
		mueble ? `${mueble.nombre} ${mueble.codigo}` : null,
		mueble && a.nivel != null ? nombreNivel(mueble, a.nivel) : null,
		cont ? `${CONTENEDORES[cont.tipo]} ${cont.letra}${cont.nombre && cont.nombre !== CONTENEDORES[cont.tipo] ? ` (${cont.nombre})` : ''}` : null,
		a.ubicacion
	].filter(Boolean);
	return { codigo, texto: partes.length ? partes.join(' · ') : null, zonaId: zona?.id ?? null, muebleId: mueble?.id ?? null, contenedorId: cont?.id ?? null };
}

const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'y', 'mi', 'para']);

/** Artículos que encajan con lo que se busca («la dinamométrica», «llave de 13»), los mejores primero. */
export function buscarArticulos<A extends { nombre: string; marca: string | null; categoria: string | null; referencia: string | null; alias?: string | null }>(texto: string, articulos: A[], max = 6): A[] {
	const palabras = sinTildes(texto)
		.split(/[^a-z0-9]+/)
		.filter((w) => w.length > 1 && !VACIAS.has(w))
		.map((w) => w.replace(/(es|s)$/, ''));
	if (!palabras.length) return [];
	const puntuados = articulos.map((a) => {
		const nombre = sinTildes(`${a.nombre} ${a.alias ?? ''}`);
		const resto = sinTildes(`${a.marca ?? ''} ${a.categoria ?? ''} ${a.referencia ?? ''}`);
		let p = 0;
		for (const w of palabras) p += nombre.includes(w) ? 2 : resto.includes(w) ? 1 : 0;
		return { a, p, todas: palabras.every((w) => nombre.includes(w) || resto.includes(w)) };
	});
	// Si alguno tiene todas las palabras, solo esos («llave de 13» no trae las demás llaves)
	const completos = puntuados.some((x) => x.todas);
	return puntuados
		.filter((x) => x.p > 0 && (!completos || x.todas))
		.sort((x, y) => Number(y.todas) - Number(x.todas) || y.p - x.p)
		.slice(0, max)
		.map((x) => x.a);
}

/** Filtro de listas: todas las palabras de la búsqueda (sin tildes ni mayúsculas, «brocas» vale por «broca») están en el texto. */
export function encaja(busqueda: string, texto: string): boolean {
	const p = sinTildes(busqueda).split(/\s+/).filter(Boolean);
	if (!p.length) return true;
	const t = sinTildes(texto);
	return p.every((w) => t.includes(w.replace(/(es|s)$/, '')) || t.includes(w));
}

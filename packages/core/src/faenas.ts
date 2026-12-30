// Preparar una faena: qué herramientas, pares y recambios pide, cuáles tienes, dónde están y qué falta.
// Y al cerrarla, que todo lo que salió haya vuelto a su sitio (como el control de herramienta en aviación).
import { articuloCoincide } from './inventario';
import { elegirDinamometrica, herramientasPara, leerPar, medidaPedida, type Medida } from './medidas';
import { caminoEnLocal, huella, type Pt, type Rect } from './ubicaciones';

export interface LineaFaena {
	clase: 'herramienta' | 'par' | 'recambio';
	texto: string;
	articuloId: number | null;
	/** Para qué: «Tapón del cárter 23 N·m», «Mann W 714/2 según la ficha». */
	detalle: string | null;
	/** Un bote, unos trapos: se recuerda, pero no se busca ni se controla. */
	aMano?: boolean;
	/** Recambios: cuánto hace falta. */
	necesita?: number | null;
	unidad?: string | null;
	sacada: boolean;
	vuelta: boolean;
}

export interface ArticuloFaena {
	id: number;
	tipo: string;
	nombre: string;
	marca: string | null;
	referencia: string | null;
	categoria: string | null;
	alias: string | null;
	estado: string;
	unidad: string;
	cantidad: number;
	vehiculoIds: number[];
	medidas: Medida[];
	notas: string | null;
}

const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const VACIAS = new Set(['para', 'nuevo', 'nueva', 'nuevos', 'cerrado', 'envase', 'especial', 'sobre', 'desde', 'entre', 'limpio', 'limpios']);
const raiz = (w: string) => w.replace(/(es|s)$/, '');

/** El texto de un manual, reducido a lo que lo identifica: «Galgas 09900-20803» y «galgas  09900-20803 » son lo mismo. */
export const claveEquivalencia = (texto: string) =>
	sinTildes(texto)
		.replace(/\(.*?\)/g, ' ')
		.replace(/[^a-z0-9/.-]+/g, ' ')
		.trim();

const palabrasDe = (texto: string) =>
	claveEquivalencia(texto)
		.replace(/\b\d{5}-\d{4,5}\b/g, ' ')
		.split(/[^a-z0-9]+/)
		.filter((w) => w.length > 3 && !VACIAS.has(w))
		.map(raiz);

export interface HerramientaResuelta<A> {
	articulo: A | null;
	/** Por qué: lo dijiste tú, por la medida, por el nombre; «ignorar» si no hace falta tenerlo en el inventario. */
	como: 'equivalencia' | 'medida' | 'nombre' | 'ignorar' | null;
	/** Otras que también valdrían (para elegir). */
	opciones: A[];
}

/** Lo que pide un procedimiento («Llave fija de 19», «Vacuómetro 09913-13121») → la herramienta del taller. */
export function resolverHerramienta<A extends ArticuloFaena>(texto: string, articulos: A[], equivalencias: Map<string, number | null> = new Map()): HerramientaResuelta<A> {
	const clave = claveEquivalencia(texto);
	if (equivalencias.has(clave)) {
		const id = equivalencias.get(clave)!;
		if (id == null) return { articulo: null, como: 'ignorar', opciones: [] };
		const a = articulos.find((x) => x.id === id && x.estado !== 'baja');
		if (a) return { articulo: a, como: 'equivalencia', opciones: [] };
	}
	const utiles = articulos.filter((a) => a.estado !== 'baja');
	const pide = medidaPedida(texto);
	if (pide) {
		const c = herramientasPara(pide.sistemas, pide.v, utiles).filter((x) => x.como !== 'falta');
		const unicas = [...new Map(c.map((x) => [x.articulo.id, x.articulo])).values()];
		return { articulo: unicas[0] ?? null, como: unicas.length ? 'medida' : null, opciones: unicas.slice(1) };
	}
	const ps = palabrasDe(texto);
	if (!ps.length) return { articulo: null, como: null, opciones: [] };
	const texto2 = (a: A) => sinTildes(`${a.nombre} ${a.alias ?? ''} ${a.marca ?? ''}`);
	const todas = utiles.filter((a) => ps.every((w) => texto2(a).includes(w)));
	// Una palabra suelta engaña («Galgas» no es la galga de bujías): solo vale si es justo su nombre u otro nombre suyo
	const nombres = (a: A) => [a.nombre, ...(a.alias ?? '').split(/[;,\n]/)].map((x) => palabrasDe(x).join(' '));
	const exacta = todas.filter((a) => nombres(a).includes(ps.join(' ')));
	if (exacta.length === 1) return { articulo: exacta[0], como: 'nombre', opciones: [] };
	// Una sola, esa; si hay varias, que elija quien sabe (y se recordará)
	if (todas.length === 1 && ps.length > 1) return { articulo: todas[0], como: 'nombre', opciones: [] };
	if (todas.length) return { articulo: null, como: null, opciones: todas.slice(0, 12) };
	return { articulo: null, como: null, opciones: utiles.filter((a) => texto2(a).includes(ps[0])).slice(0, 8) };
}

/** Las dinamométricas que hacen falta para los pares de unos pasos: una línea por llave, con lo que aprieta cada una. */
export function lineasDePares<A extends ArticuloFaena>(pasos: { texto: string; par?: string | null }[], articulos: A[]): LineaFaena[] {
	const porLlave = new Map<string, { a: A | null; cuad: string | null; bajo: boolean; usos: string[] }>();
	let grados = false;
	for (const p of pasos) {
		const par = leerPar(p.par);
		if (!par) continue;
		if (par.grados.length) grados = true;
		const que = (p.par ?? '').replace(/\s*\(.*?\)/g, '').trim();
		// Dos pasadas o un rango: tiene que llegar al más alto
		const nm = Math.max(...par.nm);
		const [e] = elegirDinamometrica(nm, articulos);
		const k = e ? String(e.articulo.id) : `falta:${nm}`;
		const l = porLlave.get(k) ?? { a: e?.articulo ?? null, cuad: e?.cuadradillo ?? null, bajo: false, usos: [] };
		if (e?.zona === 'bajo') l.bajo = true;
		if (!l.usos.includes(que)) l.usos.push(que);
		porLlave.set(k, l);
	}
	const lineas: LineaFaena[] = [...porLlave.values()].map((l) => ({
		clase: 'par',
		texto: l.a ? l.a.nombre : 'Dinamométrica de ese par',
		articuloId: l.a?.id ?? null,
		detalle: `${l.usos.join(' · ')}${l.bajo ? ' — por debajo del 20 % de su máximo: poco fiable' : ''}`,
		sacada: false,
		vuelta: false
	}));
	if (grados) {
		const a = articulos.find((x) => x.estado === 'ok' && /goniometro|medidor de angulo|escala de angulo/.test(sinTildes(`${x.nombre} ${x.alias ?? ''} ${x.notas ?? ''}`)));
		lineas.push({ clase: 'par', texto: a?.nombre ?? 'Medidor de ángulo', articuloId: a?.id ?? null, detalle: 'Hay apriete en grados', sacada: false, vuelta: false });
	}
	return lineas;
}

// ─── Recambios y líquidos ────────────────────────────────────────────────────

const REFERENCIAS: [RegExp, string, string?][] = [
	[/filtro.*aceite/, 'filtro_aceite_ref'],
	[/filtro.*aire/, 'filtro_aire_ref'],
	[/filtro.*(combustible|gasoil|gasolina)/, 'filtro_combustible_ref'],
	[/filtro.*(polen|habitaculo)/, 'filtro_habitaculo_ref'],
	[/aceite.*(caja|cambio)/, 'aceite_caja'],
	[/^aceite/, 'aceite_motor', 'aceite_motor_litros'],
	[/buji/, 'bujias'],
	[/liquido.*freno/, 'liquido_frenos'],
	[/refrigerante|anticongelante/, 'refrigerante', 'refrigerante_litros'],
	[/pastilla.*tras/, 'pastillas_tras_ref'],
	[/pastilla/, 'pastillas_del_ref'],
	[/correa.*(auxiliar|accesorio)/, 'correa_accesorios_ref']
];

/** Un procedimiento no dice sus recambios, pero su título sí: «Cambio de aceite y filtro» → aceite de motor y filtro de aceite. */
export function piezasDeTitulo(titulo: string): string[] {
	const t = sinTildes(titulo);
	const out: string[] = [];
	if (/caja de cambios|aceite de la caja/.test(t)) return ['Aceite de la caja de cambios'];
	if (/cambi\w+ de aceite|cambiar (el )?aceite/.test(t)) out.push('Aceite de motor', ...(/filtro/.test(t) ? ['Filtro de aceite'] : []));
	else if (/filtro de aire/.test(t)) out.push('Filtro de aire');
	if (/buji/.test(t) && /cambi/.test(t)) out.push('Bujías');
	if (/liquido/.test(t) && /freno/.test(t)) out.push('Líquido de frenos');
	return out;
}

/** Los recambios de una faena: cuál de los que tienes sirve, cuánto hace falta según la ficha y si alcanza. */
export function lineasDeRecambios<A extends ArticuloFaena>(piezas: string[], vehiculoId: number, articulos: A[], ficha: Record<string, string>): (LineaFaena & { tengo: number; falta: boolean })[] {
	const vistas = new Set<string>();
	return piezas.flatMap((pieza) => {
		const t = sinTildes(pieza);
		if (vistas.has(t)) return [];
		vistas.add(t);
		const [, clave, claveLitros] = REFERENCIAS.find(([re]) => re.test(t)) ?? [];
		const referencia = clave ? (ficha[clave] ?? null) : null;
		const litros = claveLitros ? Number((ficha[claveLitros] ?? '').match(/\d+(?:[.,]\d+)?/)?.[0].replace(',', '.')) || null : null;
		const sirven = articulos
			.filter((a) => a.tipo !== 'herramienta' && a.estado !== 'baja' && (!a.vehiculoIds.length || a.vehiculoIds.includes(vehiculoId)) && articuloCoincide(pieza, a))
			.sort((x, y) => Number(y.vehiculoIds.includes(vehiculoId)) - Number(x.vehiculoIds.includes(vehiculoId)) || y.cantidad - x.cantidad);
		const a = sirven[0] ?? null;
		const enLitros = a ? /^(l|litros?)$/i.test(a.unidad) : litros != null;
		const necesita = enLitros && litros ? litros : 1;
		const tengo = Math.max(a?.cantidad ?? 0, 0);
		return [{ clase: 'recambio' as const, texto: a?.nombre ?? pieza, articuloId: a?.id ?? null, detalle: referencia, necesita, unidad: a?.unidad ?? (litros ? 'L' : 'ud'), sacada: false, vuelta: false, tengo, falta: tengo < necesita }];
	});
}

// ─── El recorrido ────────────────────────────────────────────────────────────

export const largoCamino = (pts: Pt[]) => pts.reduce((t, p, i) => (i ? t + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);

/** En qué orden pasar por los muebles, de la persiana hacia dentro y el altillo al final: Map de mueble a posición. */
export function ordenRecorrido(
	muebles: { id: number; zonaId: number | null; x: number; y: number; ancho: number; fondo: number; girado: boolean }[],
	zonas: (Rect & { id: number; planta: number })[]
): Map<number, number> {
	const conLargo = muebles.map((m) => {
		const zona = zonas.find((z) => z.id === m.zonaId) ?? null;
		return { id: m.id, planta: zona?.planta ?? 0, largo: largoCamino(caminoEnLocal(huella(m), { mueble: true, zona, altillo: (zona?.planta ?? 0) > 0 })) };
	});
	return new Map(conLargo.sort((a, b) => a.planta - b.planta || a.largo - b.largo).map((m, i) => [m.id, i]));
}

// ─── Cierre ──────────────────────────────────────────────────────────────────

/** Lo que salió y no ha vuelto (los recambios no vuelven: se gastan). */
export const sinVolver = (lineas: LineaFaena[]) => lineas.filter((l) => l.clase !== 'recambio' && l.articuloId != null && l.sacada && !l.vuelta);

/** Qué herramientas están fuera ahora mismo, y en qué faena. */
export function herramientasFuera(faenas: { id: number; titulo: string; cerrada: string | null; lineas: LineaFaena[] }[]): Map<number, { faenaId: number; titulo: string }> {
	const m = new Map<number, { faenaId: number; titulo: string }>();
	for (const f of faenas) if (!f.cerrada) for (const l of sinVolver(f.lineas)) m.set(l.articuloId!, { faenaId: f.id, titulo: f.titulo });
	return m;
}

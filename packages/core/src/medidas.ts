// Medidas que cubre cada herramienta: con qué se afloja un 17, qué dinamométrica va para 23 N·m, qué le falta a cada juego.
import { buscarArticulos, encaja } from './ubicaciones';

export const SISTEMAS_MEDIDA = ['llave', 'vaso', 'allen', 'torx', 'torx_seguridad', 'etorx', 'xzn', 'ph', 'pz', 'plana', 'broca', 'filtro', 'dinamometrica', 'cuadradillo', 'otro'] as const;
export type SistemaMedida = (typeof SISTEMAS_MEDIDA)[number];
export const CUADRADILLOS = ['1/4', '3/8', '1/2', '3/4'] as const;

export interface Medida {
	sistema: SistemaMedida;
	/** En pulgadas («3/8»), si es de vaso o de carraca. */
	cuadradillo?: string | null;
	/** Tramos y sueltas: «8-19; 21; 22». En una dinamométrica, su rango en Nm. */
	valores: string;
	/** Las que le faltan al juego: «16-19». */
	faltan?: string | null;
}

const serie = (a: number, b: number, paso = 1) => Array.from({ length: Math.round((b - a) / paso) + 1 }, (_, i) => Math.round((a + i * paso) * 100) / 100);

/** Cómo se llama cada sistema, cómo se escribe una medida suya y cuáles son las habituales en un taller. */
export const SISTEMAS: Record<SistemaMedida, { nombre: string; prefijo: string; sufijo: string; habituales: number[] }> = {
	llave: { nombre: 'Llave fija o combinada', prefijo: '', sufijo: ' mm', habituales: [...serie(6, 24), 27, 30, 32, 36] },
	vaso: { nombre: 'Vaso hexagonal', prefijo: '', sufijo: ' mm', habituales: [4, 5, 5.5, ...serie(6, 24), 27, 30, 32, 36] },
	allen: { nombre: 'Allen', prefijo: 'H', sufijo: '', habituales: [1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 10, 12, 14] },
	torx: { nombre: 'Torx', prefijo: 'T', sufijo: '', habituales: [6, 7, 8, 9, 10, 15, 20, 25, 27, 30, 40, 45, 50, 55, 60] },
	torx_seguridad: { nombre: 'Torx de 5 puntas (TS)', prefijo: 'TS', sufijo: '', habituales: [10, 15, 20, 25, 27, 30, 40, 45, 50] },
	etorx: { nombre: 'Torx hembra (E)', prefijo: 'E', sufijo: '', habituales: [4, 5, 6, 7, 8, 10, 11, 12, 14, 16, 18, 20, 24] },
	xzn: { nombre: 'Multidiente XZN', prefijo: 'M', sufijo: '', habituales: [4, 5, 6, 8, 9, 10, 12, 14, 16, 18] },
	ph: { nombre: 'Phillips', prefijo: 'PH', sufijo: '', habituales: [0, 1, 2, 3, 4] },
	pz: { nombre: 'Pozidriv', prefijo: 'PZ', sufijo: '', habituales: [0, 1, 2, 3, 4] },
	plana: { nombre: 'Plana', prefijo: 'SL', sufijo: '', habituales: [3, 4, 5, 5.5, 6, 6.5, 8, 10] },
	broca: { nombre: 'Broca', prefijo: 'Ø ', sufijo: ' mm', habituales: serie(1, 10, 0.5).concat([11, 12, 13]) },
	filtro: { nombre: 'Copa de filtro de aceite', prefijo: '', sufijo: ' mm', habituales: [65, 66, 67, 68, 74, 76, 80, 86, 93] },
	dinamometrica: { nombre: 'Llave dinamométrica', prefijo: '', sufijo: ' Nm', habituales: [] },
	cuadradillo: { nombre: 'Carraca, mango o alargo', prefijo: '', sufijo: '', habituales: [] },
	otro: { nombre: 'Otra medida', prefijo: '', sufijo: '', habituales: [] }
};

const n = (x: number) => x.toLocaleString('es-ES', { maximumFractionDigits: 2, useGrouping: false });
export const textoMedida = (s: SistemaMedida, v: number) => `${SISTEMAS[s].prefijo}${n(v)}${SISTEMAS[s].sufijo}`;

export interface Valores {
	sueltas: number[];
	tramos: [number, number][];
}

/** «8-19; 21; 22» → tramos y sueltas. Admite comas decimales, guiones largos, letras delante (T10-T40) y «y». */
export function leerValores(t: string | null | undefined): Valores {
	const out: Valores = { sueltas: [], tramos: [] };
	for (const parte of (t ?? '').split(/[;/\n]|,\s+|\s+y\s+/)) {
		const m = parte.replace(/[a-zñºø"]+/gi, ' ').trim().match(/^(\d+(?:[.,]\d+)?)(?:\s*[-–—]\s*(\d+(?:[.,]\d+)?))?$/);
		if (!m) continue;
		const a = Number(m[1].replace(',', '.'));
		const b = m[2] ? Number(m[2].replace(',', '.')) : null;
		if (b != null && b > a) out.tramos.push([a, b]);
		else if (!out.sueltas.includes(a)) out.sueltas.push(a);
	}
	return out;
}

/** Escrito limpio, para guardarlo: «8-19; 21; 22». */
export function limpiarValores(t: string | null | undefined): string {
	const v = leerValores(t);
	return [...v.tramos.map(([a, b]) => ({ a, t: `${n(a)}-${n(b)}` })), ...v.sueltas.map((a) => ({ a, t: n(a) }))]
		.sort((x, y) => x.a - y.a)
		.map((x) => x.t)
		.join('; ');
}

const dentro = (v: Valores, x: number) => v.sueltas.includes(x) || v.tramos.some(([a, b]) => x >= a && x <= b);

/**
 * ¿Esta medida cubre la que busco? «si» si está escrita; «tramo» si solo se sabe que el juego va de A a B
 * (y es una medida habitual: seguramente está, pero hay que mirarlo); «falta» si es un hueco conocido.
 */
export function cubre(m: Medida, v: number): 'si' | 'tramo' | 'falta' | null {
	if (dentro(leerValores(m.faltan), v)) return 'falta';
	const val = leerValores(m.valores);
	if (val.sueltas.includes(v) || val.tramos.some(([a, b]) => v === a || v === b)) return 'si';
	return val.tramos.some(([a, b]) => v > a && v < b) && SISTEMAS[m.sistema].habituales.includes(v) ? 'tramo' : null;
}

interface ConMedidas {
	id: number;
	nombre: string;
	estado: string;
	medidas: Medida[];
}
export interface Candidata<A> {
	articulo: A;
	medida: Medida;
	como: 'si' | 'tramo' | 'falta';
}

const ORDEN = { si: 0, tramo: 1, falta: 2 } as const;

/** Todo lo que sirve para una medida, lo seguro primero; los huecos conocidos, al final. */
export function herramientasPara<A extends ConMedidas>(sistemas: SistemaMedida[], v: number, articulos: A[], cuadradillo?: string | null): Candidata<A>[] {
	return articulos
		.filter((a) => a.estado !== 'baja')
		.flatMap((articulo) =>
			articulo.medidas.flatMap((medida) => {
				if (!sistemas.includes(medida.sistema) || (cuadradillo && medida.cuadradillo && medida.cuadradillo !== cuadradillo)) return [];
				const como = cubre(medida, v);
				return como ? [{ articulo, medida, como }] : [];
			})
		)
		.sort((x, y) => Number(x.articulo.estado !== 'ok') - Number(y.articulo.estado !== 'ok') || ORDEN[x.como] - ORDEN[y.como]);
}

export interface FilaCobertura {
	clave: string;
	sistema: SistemaMedida;
	cuadradillo: string | null;
	titulo: string;
	celdas: { v: number; estado: 'si' | 'tramo' | 'falta' | 'hueco'; cuantas: number }[];
	huecos: number[];
}

/** El mapa del taller: por cada sistema, qué medidas tienes, cuáles faltan en medio y cuáles tienes repetidas. */
export function cobertura<A extends ConMedidas>(articulos: A[]): FilaCobertura[] {
	const activos = articulos.filter((a) => a.estado !== 'baja' && a.estado !== 'perdida');
	const filas: FilaCobertura[] = [];
	for (const sistema of SISTEMAS_MEDIDA) {
		if (!SISTEMAS[sistema].habituales.length) continue;
		// Los vasos se separan por cuadradillo: uno de 1/4 no hace el trabajo de uno de 1/2
		const cuads: (string | null)[] = sistema === 'vaso' ? [...CUADRADILLOS] : [null];
		for (const cuadradillo of cuads) {
			const ms = activos.flatMap((a) => a.medidas.filter((m) => m.sistema === sistema && (cuadradillo == null || m.cuadradillo === cuadradillo)));
			if (!ms.length) continue;
			const todos = ms.flatMap((m) => [leerValores(m.valores), leerValores(m.faltan)]);
			const nums = todos.flatMap((v) => [...v.sueltas, ...v.tramos.flat()]);
			if (!nums.length) continue;
			const [min, max] = [Math.min(...nums), Math.max(...nums)];
			const medidas = [...new Set([...SISTEMAS[sistema].habituales, ...todos.flatMap((v) => v.sueltas)])].filter((v) => v >= min && v <= max).sort((a, b) => a - b);
			const celdas = medidas.map((v) => {
				const r = ms.map((m) => cubre(m, v));
				const buenas = r.filter((x) => x === 'si' || x === 'tramo').length;
				const estado = r.includes('si') ? ('si' as const) : r.includes('tramo') ? ('tramo' as const) : r.includes('falta') ? ('falta' as const) : ('hueco' as const);
				return { v, estado, cuantas: buenas };
			});
			filas.push({
				clave: `${sistema}:${cuadradillo ?? ''}`,
				sistema,
				cuadradillo,
				titulo: `${SISTEMAS[sistema].nombre}${cuadradillo ? ` de ${cuadradillo}"` : ''}`,
				celdas,
				huecos: celdas.filter((c) => c.estado === 'falta' || c.estado === 'hueco').map((c) => c.v)
			});
		}
	}
	return filas;
}

// ─── Roscas métricas: qué cabeza lleva un tornillo ───────────────────────────

/** Cabeza hexagonal según la norma (ISO/DIN europea y JIS japonesa), Allen (DIN 912) y broca para hacer la rosca (paso normal). */
export const ROSCAS = [
	{ m: 4, paso: 0.7, hex: [7], jis: 7, allen: 3, broca: 3.3 },
	{ m: 5, paso: 0.8, hex: [8], jis: 8, allen: 4, broca: 4.2 },
	{ m: 6, paso: 1, hex: [10], jis: 10, allen: 5, broca: 5 },
	{ m: 8, paso: 1.25, hex: [13], jis: 12, allen: 6, broca: 6.8 },
	{ m: 10, paso: 1.5, hex: [16, 17], jis: 14, allen: 8, broca: 8.5 },
	{ m: 12, paso: 1.75, hex: [18, 19], jis: 17, allen: 10, broca: 10.2 },
	{ m: 14, paso: 2, hex: [21, 22], jis: 19, allen: 12, broca: 12 }
] as const;

// ─── Pares de apriete ────────────────────────────────────────────────────────

export interface ParLeido {
	/** Cada valor en N·m, en orden («20 → 35» son dos pasadas). */
	nm: number[];
	/** Grados después del par («+ 90° + 90°»). */
	grados: number[];
}

/** «Contratuerca 10 N·m», «30 N·m + 90° + 90°», «27-32 N·m» → los números. null si no es un par (mm, rpm…). */
export function leerPar(texto: string | null | undefined, unidad?: string | null): ParLeido | null {
	const t = `${texto ?? ''} ${unidad ?? ''}`.trim();
	const m = t.match(/((?:\d+(?:[.,]\d+)?\s*(?:[-–/]|→|a)?\s*)+)\s*N\s*[·.*]?\s*m\b/i);
	if (!m) return null;
	const nm = [...m[1].matchAll(/\d+(?:[.,]\d+)?/g)].map((x) => Number(x[0].replace(',', '.'))).filter((x) => x > 0 && x < 1000);
	return nm.length ? { nm, grados: [...t.matchAll(/(\d+)\s*°(?!\s*C)/g)].map((x) => Number(x[1])) } : null;
}

export interface EleccionPar<A> {
	articulo: A;
	min: number;
	max: number;
	cuadradillo: string | null;
	/** bien: en su zona fiable. bajo: por debajo del 20 % de su máximo, donde la norma no garantiza la precisión. */
	zona: 'bien' | 'bajo';
}

/**
 * Qué dinamométrica usar. La ISO 6789 comprueba estas llaves entre el 20 % y el 100 % de su máximo:
 * por debajo no hay precisión garantizada, aunque la escala llegue. Primero las que quedan en su zona
 * fiable, y de esas la más pequeña que llega (más sensibilidad en la mano).
 */
export function elegirDinamometrica<A extends ConMedidas>(nm: number, articulos: A[]): EleccionPar<A>[] {
	return articulos
		.filter((a) => a.estado === 'ok')
		.flatMap((articulo) =>
			articulo.medidas
				.filter((m) => m.sistema === 'dinamometrica')
				.flatMap((m) => {
					const [r] = leerValores(m.valores).tramos;
					if (!r || nm < r[0] || nm > r[1]) return [];
					return [{ articulo, min: r[0], max: r[1], cuadradillo: m.cuadradillo ?? null, zona: nm >= r[1] * 0.2 ? ('bien' as const) : ('bajo' as const) }];
				})
		)
		.sort((x, y) => Number(x.zona === 'bajo') - Number(y.zona === 'bajo') || x.max - y.max);
}

// ─── Entender lo que pide un procedimiento ───────────────────────────────────

/** «Llave de vaso 17» → vaso 17; «Llave fija de 19» → llave 19; «Allen de 6» → allen 6. null si no pide una medida. */
export function medidaPedida(texto: string): { sistemas: SistemaMedida[]; v: number } | null {
	// WD-40, 10W40, DOT 4: números que no son medidas de llave
	const t = texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\bwd\s*-?\s*40\b|\b\d{1,2}\s*w\s*-?\s*\d{2}\b|\bdot\s*-?\s*\d(?:[.,]\d)?\b/g, ' ');
	const num = (re: RegExp) => {
		const m = t.match(re);
		const x = m?.slice(1).find(Boolean);
		return x ? Number(x.replace(',', '.')) : null;
	};
	const N = '(\\d{1,2}(?:[.,]5)?)(?![\\d-])';
	const casos: [RegExp, SistemaMedida[]][] = [
		[new RegExp(`\\ballen\\D{0,12}${N}`), ['allen']],
		[new RegExp(`\\be-?torx\\D{0,8}${N}|\\be${N}\\b`), ['etorx']],
		[new RegExp(`\\b(?:torx\\D{0,8}|t)${N}\\b`), ['torx']],
		[new RegExp(`\\b(?:xzn|multidiente|estriad\\w+)\\D{0,8}${N}`), ['xzn']],
		[new RegExp(`\\bph\\s*${N}`), ['ph']],
		[new RegExp(`\\bpz\\s*${N}`), ['pz']],
		[new RegExp(`\\bvaso\\D{0,12}${N}`), ['vaso']],
		[new RegExp(`\\bllaves?(?: fija| combinada| plana| de estrella)?(?: de| del)?(?: n[uº]\\w*\\.?)? ${N}(?: mm)?(?!\\s*(?:nm|n·m|v\\b|/))`), ['llave', 'vaso']]
	];
	for (const [re, sistemas] of casos) {
		const v = num(re);
		if (v != null && !Number.isNaN(v)) return { sistemas, v };
	}
	return null;
}

/** Medidas que se ven a simple vista en el nombre de algo nuevo («Vaso 17 1/2"», «Torx T20-T40»), como propuesta para el formulario. */
export function proponerMedidas(nombre: string): Medida[] {
	const cuad = nombre.match(/(1\/4|3\/8|1\/2|3\/4)\s*(?:"|''|”)?/)?.[1] ?? null;
	const sin = nombre.replace(/(1\/4|3\/8|1\/2|3\/4)\s*(?:"|''|”)?/g, ' ');
	const tramo = '[A-Z]{0,2}(\\d+(?:[.,]\\d+)?(?:\\s*[-–]\\s*[A-Z]{0,2}\\d+(?:[.,]\\d+)?)?)';
	const casos: [RegExp, SistemaMedida][] = [
		[new RegExp(`dinamom[eé]tric.*?${tramo}\\s*N`, 'i'), 'dinamometrica'],
		[new RegExp(`allen\\D*?${tramo}`, 'i'), 'allen'],
		[new RegExp(`(?:e-?torx|torx hembra)\\D*?${tramo}`, 'i'), 'etorx'],
		[new RegExp(`torx\\D*?${tramo}`, 'i'), 'torx'],
		[new RegExp(`(?:xzn|multidiente)\\D*?${tramo}`, 'i'), 'xzn'],
		[new RegExp(`brocas?\\D*?${tramo}`, 'i'), 'broca'],
		[new RegExp(`filtro\\D*?${tramo}\\s*mm`, 'i'), 'filtro'],
		[new RegExp(`vasos?\\D*?${tramo}`, 'i'), 'vaso'],
		[new RegExp(`llaves?\\s+(?:fijas?|combinadas?|planas?|de carraca|acodadas?|estrella)\\D*?${tramo}`, 'i'), 'llave']
	];
	for (const [re, sistema] of casos) {
		const valores = limpiarValores(sin.match(re)?.[1]);
		if (valores) return [{ sistema, cuadradillo: sistema === 'vaso' || sistema === 'dinamometrica' ? cuad : null, valores, faltan: null }];
	}
	return [];
}

/** Lo que llega de un formulario, sin fiarse. */
export function limpiarMedidas(x: unknown): Medida[] {
	return (Array.isArray(x) ? x : [])
		.slice(0, 20)
		.map((m) => ({
			sistema: SISTEMAS_MEDIDA.includes(m?.sistema) ? (m.sistema as SistemaMedida) : ('otro' as const),
			cuadradillo: CUADRADILLOS.includes(m?.cuadradillo) ? String(m.cuadradillo) : null,
			valores: limpiarValores(String(m?.valores ?? '')),
			faltan: limpiarValores(String(m?.faltan ?? '')) || null
		}))
		.filter((m) => m.valores || m.faltan || (m.sistema === 'cuadradillo' && m.cuadradillo));
}

/** Para leerlo: «8; 9; 10; 11; 13» → «8–11, 13». Solo junta las que van de una en una. */
function resumirValores(t: string): string {
	const out: string[] = [];
	const partes = t.split(';').map((x) => x.trim()).filter(Boolean);
	for (let i = 0; i < partes.length; i++) {
		let j = i;
		while (/^\d+$/.test(partes[i]) && Number(partes[j + 1]) === Number(partes[j]) + 1) j++;
		if (j - i >= 2) out.push(`${partes[i]}–${partes[j]}`);
		else j = i;
		if (j === i) out.push(partes[i].replace('-', '–'));
		i = j;
	}
	return out.join(', ');
}

/** «Vaso 1/2" 32 · faltan 16-19». */
export function describirMedida(m: Medida): string {
	const s = SISTEMAS[m.sistema];
	const valores = resumirValores(m.valores);
	return [`${s.nombre}${m.cuadradillo ? ` ${m.cuadradillo}"` : ''}${valores ? ` ${s.prefijo.trim()}${valores}${s.sufijo}` : ''}`, m.faltan ? `${/[-;]/.test(m.faltan) ? 'faltan' : 'falta'} ${resumirValores(m.faltan)}` : null].filter(Boolean).join(' · ');
}

/**
 * Buscar en el inventario: si se pide una medida («llave de 17», «torx 30») o un par («23 Nm») salen las herramientas que lo cubren,
 * no las que llevan ese número en el nombre. Lo demás se busca por palabras.
 */
export function buscarInventario<A extends ConMedidas & { nombre: string; marca: string | null; categoria: string | null; referencia: string | null; alias?: string | null }>(texto: string, articulos: A[], max = 6): A[] {
	const par = leerPar(texto);
	if (par) return elegirDinamometrica(Math.max(...par.nm), articulos).slice(0, max).map((x) => x.articulo);
	const medida = medidaPedida(texto);
	if (!medida) return buscarArticulos(texto, articulos, max);
	const cubren = herramientasPara(medida.sistemas, medida.v, articulos).filter((x) => x.como !== 'falta').map((x) => x.articulo);
	// Las que aún no tienen medidas apuntadas valen si su nombre lo dice todo, con el número entero («30», no «230»)
	const numero = new RegExp(`(^|[^\\d.,])${String(medida.v).replace('.', '[.,]')}(?![\\d.,]*\\d)`);
	const porNombre = articulos.filter((a) => !a.medidas.length && numero.test(a.nombre) && encaja(texto.replace(/\b(de|del|la|el|una?)\b/gi, ' '), `${a.nombre} ${a.alias ?? ''}`));
	return [...new Set([...cubren, ...porNombre])].slice(0, max);
}

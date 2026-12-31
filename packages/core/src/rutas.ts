// Por dónde se va: rutas que rodean pilares, tabiques y muebles de verdad, en las dos plantas y por la escalera.
// El suelo se reparte en casillas de 15 cm, se busca el camino más corto y luego se estira como una cuerda (tramos rectos).
import { esSolido, OBJETOS_TALLER } from './objetos';
import { huella, PLANO_LOCAL, yFachada, type Pt, type Rect } from './ubicaciones';

const P = PLANO_LOCAL;
const PASO = 0.15;
/** Lo que se separa el camino de los obstáculos (media persona). */
const HOLGURA = 0.24;
const COLS = Math.ceil(P.ancho / PASO);
const FILAS = Math.ceil((P.cuarto.y + P.cuarto.alto) / PASO);
const CELDAS = COLS * FILAS;

export interface PtRuta extends Pt {
	/** Altura del suelo que se pisa (0 abajo, la del altillo arriba, y la escalera entre medias). */
	h: number;
}
export type MuebleRuta = { id: number; zonaId: number | null; x: number; y: number; ancho: number; fondo: number; girado: boolean; angulo?: number | null };

const dentro = (p: Pt, r: Rect, m = 0) => p.x > r.x - m && p.x < r.x + r.ancho + m && p.y > r.y - m && p.y < r.y + r.alto + m;
const solidos = OBJETOS_TALLER.filter(esSolido).map((o) => ({ planta: o.planta, r: huella({ x: 0, y: 0, ancho: o.ancho, fondo: o.fondo, girado: false, angulo: o.angulo }), o })).map(({ planta, r, o }) => ({ planta, r: { ...r, x: o.x - r.ancho / 2, y: o.y - r.alto / 2 } }));
const PIE: Pt = { x: P.escalera.x + P.escalera.ancho / 2, y: P.escalera.y + P.escalera.alto + 0.35 };
const CABEZA: Pt = { x: PIE.x, y: P.escalera.y - 0.35 };

/** ¿Se puede pisar ahí? Suelo, menos paredes, pilares y tabiques (los muebles van aparte). */
function suelo(p: Pt, planta: number): boolean {
	const M = HOLGURA;
	if (planta) {
		const A = P.altillo;
		if (!(p.x > A.x + M && p.x < A.x + A.ancho - M && p.y > yFachada(p.x) + M && p.y < A.y + A.alto - 0.1)) return false;
		return ![...P.pilares, ...P.pilastras].some((r) => dentro(p, r, M));
	}
	// El paso al baño y el baño
	const pf = P.puertaFondo;
	const pasoBano = p.x > pf.desde + 0.15 && p.x < pf.hasta - 0.15 && p.y > P.fondo - 0.5 && p.y < P.cuarto.y + 0.3;
	if (pasoBano || dentro(p, P.cuarto, -M)) return true;
	if (!(p.x > M && p.x < P.ancho - M && p.y > yFachada(p.x) + M && p.y < P.fondo - M)) return false;
	const pa = P.puertaAlmacen;
	const enPuerta = Math.abs(p.x - pa.x) < 0.45 && p.y > pa.desde + 0.18 && p.y < pa.hasta - 0.18;
	if (!enPuerta) for (const t of P.tabiques) if (dentro(p, { x: Math.min(t.x1, t.x2), y: Math.min(t.y1, t.y2), ancho: Math.abs(t.x2 - t.x1), alto: Math.abs(t.y2 - t.y1) }, M)) return false;
	return ![...P.pilares, ...P.pilastras, P.escalera].some((r) => dentro(p, r, M));
}

const centro = (c: number): Pt => ({ x: ((c % COLS) + 0.5) * PASO, y: (Math.floor(c / COLS) + 0.5) * PASO });
let BASE: Uint8Array | null = null;
/** 1 = se pisa. La planta baja primero y el altillo después. Lo fijo se calcula una vez. */
function rejilla(obstaculos: { planta: number; r: Rect }[]): Uint8Array {
	if (!BASE) {
		BASE = new Uint8Array(CELDAS * 2);
		for (let pl = 0; pl < 2; pl++) for (let c = 0; c < CELDAS; c++) if (suelo(centro(c), pl)) BASE[pl * CELDAS + c] = 1;
		tapar(BASE, solidos);
	}
	const g = BASE.slice();
	tapar(g, obstaculos);
	return g;
}
function tapar(g: Uint8Array, obs: { planta: number; r: Rect }[]) {
	const M = HOLGURA - 0.04;
	for (const { planta, r } of obs)
		for (let f = Math.max(0, Math.floor((r.y - M) / PASO)); f <= Math.min(FILAS - 1, Math.floor((r.y + r.alto + M) / PASO)); f++)
			for (let c = Math.max(0, Math.floor((r.x - M) / PASO)); c <= Math.min(COLS - 1, Math.floor((r.x + r.ancho + M) / PASO)); c++) if (dentro(centro(f * COLS + c), r, M)) g[planta * CELDAS + f * COLS + c] = 0;
}

/** La casilla libre más cercana a un punto. */
function casilla(g: Uint8Array, p: Pt, planta: number): number {
	const cx = Math.floor(p.x / PASO);
	const cy = Math.floor(p.y / PASO);
	let mejor = -1;
	let md = Infinity;
	for (let r = 0; r <= 12; r++) {
		for (let dy = -r; dy <= r; dy++)
			for (let dx = -r; dx <= r; dx++) {
				if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
				const [x, y] = [cx + dx, cy + dy];
				if (x < 0 || y < 0 || x >= COLS || y >= FILAS) continue;
				const i = planta * CELDAS + y * COLS + x;
				if (!g[i]) continue;
				const q = centro(y * COLS + x);
				const d = Math.hypot(q.x - p.x, q.y - p.y);
				if (d < md) ((md = d), (mejor = i));
			}
		if (mejor >= 0 && r * PASO > md) break;
	}
	return mejor;
}

const VECINOS = [
	[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
	[1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]
] as const;

interface Campo {
	g: Uint8Array;
	dist: Float32Array;
	previa: Int32Array;
	desde: number;
	pie: number;
	cabeza: number;
}
/** Distancia andando desde una casilla a todas las demás (Dijkstra con cubetas: el coste está acotado y no hace falta montón). */
function campo(g: Uint8Array, desde: number): Campo {
	const dist = new Float32Array(CELDAS * 2).fill(Infinity);
	const previa = new Int32Array(CELDAS * 2).fill(-1);
	const pie = casilla(g, PIE, 0);
	const cabeza = casilla(g, CABEZA, 1);
	const out: Campo = { g, dist, previa, desde, pie, cabeza };
	if (desde < 0) return out;
	const cubetas: number[][] = [[desde]];
	dist[desde] = 0;
	// Subir cuesta como unos cuantos metros: no se pasa por el altillo para atajar
	const ESCALERA = 5 / PASO;
	const apuntar = (i: number, d: number, de: number) => {
		if (d >= dist[i] - 1e-4) return;
		dist[i] = d;
		previa[i] = de;
		(cubetas[Math.floor(d)] ??= []).push(i);
	};
	for (let b = 0; b < cubetas.length; b++) {
		const q = cubetas[b];
		if (!q) continue;
		for (let k = 0; k < q.length; k++) {
			const i = q[k];
			const d = dist[i];
			if (Math.floor(d) !== b) continue;
			const pl = i >= CELDAS ? CELDAS : 0;
			const x = (i - pl) % COLS;
			const y = Math.floor((i - pl) / COLS);
			for (const [dx, dy, c] of VECINOS) {
				const [nx, ny] = [x + dx, y + dy];
				if (nx < 0 || ny < 0 || nx >= COLS || ny >= FILAS || !g[pl + ny * COLS + nx]) continue;
				if (dx && dy && (!g[pl + y * COLS + nx] || !g[pl + ny * COLS + x])) continue;
				apuntar(pl + ny * COLS + nx, d + c, i);
			}
			if (i === pie && cabeza >= 0) apuntar(cabeza, d + ESCALERA, i);
			if (i === cabeza && pie >= 0) apuntar(pie, d + ESCALERA, i);
		}
	}
	return out;
}

/** ¿Se ve en línea recta sin pisar nada? */
function despejado(g: Uint8Array, a: Pt, b: Pt, pl: number): boolean {
	const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (PASO / 3));
	for (let i = 0; i <= n; i++) {
		const k = n ? i / n : 0;
		const f = Math.floor((a.y + (b.y - a.y) * k) / PASO);
		const c = Math.floor((a.x + (b.x - a.x) * k) / PASO);
		if (!g[pl * CELDAS + f * COLS + c]) return false;
	}
	return true;
}
function estirar(g: Uint8Array, pts: Pt[], pl: number): Pt[] {
	if (pts.length < 3) return pts;
	const out = [pts[0]];
	let i = 0;
	while (i < pts.length - 1) {
		let j = pts.length - 1;
		while (j > i + 1 && !despejado(g, pts[i], pts[j], pl)) j--;
		out.push(pts[j]);
		i = j;
	}
	return out;
}

/** El camino de un campo hasta una casilla, ya estirado. */
function reconstruir(c: Campo, hasta: number): PtRuta[] {
	if (hasta < 0 || c.dist[hasta] === Infinity) return [];
	const cs: number[] = [];
	for (let i = hasta; i >= 0; i = c.previa[i]) cs.push(i);
	cs.reverse();
	const out: PtRuta[] = [];
	let tramo: Pt[] = [];
	let pl = cs[0] >= CELDAS ? 1 : 0;
	const cerrar = () => {
		for (const p of estirar(c.g, tramo, pl)) out.push({ ...p, h: pl * P.altillo.cota });
		tramo = [];
	};
	for (const i of cs) {
		const suya = i >= CELDAS ? 1 : 0;
		if (suya !== pl) {
			cerrar();
			// La escalera, por su eje y de una punta a la otra
			const E = P.escalera;
			const abajo = { x: PIE.x, y: E.y + E.alto, h: 0 };
			const arriba = { x: PIE.x, y: E.y - 0.02, h: P.altillo.cota };
			const ejeAbajo = { ...PIE, h: 0 };
			const ejeArriba = { ...CABEZA, h: P.altillo.cota };
			out.push(...(suya ? [ejeAbajo, abajo, arriba, ejeArriba] : [ejeArriba, arriba, abajo, ejeAbajo]));
			pl = suya;
		}
		tramo.push(centro(i % CELDAS));
	}
	cerrar();
	return out.filter((p, i) => i === 0 || Math.hypot(p.x - out[i - 1].x, p.y - out[i - 1].y, p.h - out[i - 1].h) > 0.02);
}

// ─── El frente de un mueble ──────────────────────────────────────────────────

export interface Frente {
	/** Donde uno se planta (algo separado). */
	llegada: Pt;
	/** Donde se toca. */
	borde: Pt;
	/** Hacia dónde mira el mueble (grados: 0 = al fondo, 90 = a la derecha). */
	angulo: number;
}

/**
 * Desde dónde se coge algo de un mueble. Si se sabe hacia dónde mira, por ahí; si no, el lado que mire a su zona
 * (mejor los largos: el frente, no el canto), que quede dentro del local y que no esté tapado por otro mueble pegado.
 */
export function frenteMueble(m: Rect, zona: Rect | null, otros: Rect[] = [], mira?: { angulo: number; fondo: number } | null): Frente {
	const cx = m.x + m.ancho / 2;
	const cy = m.y + m.alto / 2;
	if (mira) {
		const a = (mira.angulo * Math.PI) / 180;
		const en = (d: number) => ({ x: cx + Math.sin(a) * (mira.fondo / 2 + d), y: cy + Math.cos(a) * (mira.fondo / 2 + d) });
		return { llegada: en(0.42), borde: en(0.05), angulo: mira.angulo };
	}
	const z = zona ?? { x: 0, y: 0, ancho: P.ancho, alto: P.fondo };
	const dx = z.x + z.ancho / 2 - cx;
	const dy = z.y + z.alto / 2 - cy;
	const d = Math.hypot(dx, dy) || 1;
	const lados = [
		{ n: [-1, 0], angulo: 270, largo: m.alto, borde: { x: m.x, y: cy } },
		{ n: [1, 0], angulo: 90, largo: m.alto, borde: { x: m.x + m.ancho, y: cy } },
		{ n: [0, -1], angulo: 180, largo: m.ancho, borde: { x: cx, y: m.y } },
		{ n: [0, 1], angulo: 0, largo: m.ancho, borde: { x: cx, y: m.y + m.alto } }
	].map((l) => ({ ...l, llegada: { x: l.borde.x + l.n[0] * 0.35, y: l.borde.y + l.n[1] * 0.35 }, toque: { x: l.borde.x + l.n[0] * 0.05, y: l.borde.y + l.n[1] * 0.05 } }));
	const libre = (p: Pt) => p.x > 0.1 && p.x < P.ancho - 0.1 && p.y > yFachada(p.x) + 0.1 && p.y < P.fondo - 0.1 && !otros.some((o) => dentro(p, o));
	const validos = lados.filter((l) => libre(l.llegada) && libre(l.toque));
	const puntua = (l: (typeof lados)[number]) => ((l.n[0] * dx + l.n[1] * dy) / d) * l.largo;
	const mejor = (validos.length ? validos : lados).sort((a, b) => puntua(b) - puntua(a))[0];
	return { llegada: mejor.llegada, borde: mejor.toque, angulo: mejor.angulo };
}

type ZonaRuta = Rect & { id: number; planta: number };
const zonaDe = (m: { zonaId: number | null }, zonas: ZonaRuta[]) => zonas.find((z) => z.id === m.zonaId) ?? null;

/** El frente de un mueble del plano, con todo lo que tiene alrededor. */
export function frenteDe(m: MuebleRuta, muebles: MuebleRuta[], zonas: ZonaRuta[]): Frente {
	const zona = zonaDe(m, zonas);
	const planta = zona?.planta ?? 0;
	const otros = m.angulo == null ? muebles.filter((x) => x.id !== m.id && (zonaDe(x, zonas)?.planta ?? 0) === planta).map(huella) : [];
	return frenteMueble(huella(m), zona, otros, m.angulo != null ? { angulo: m.angulo, fondo: m.fondo } : null);
}

const enEntrada = (P.entrada.desde + P.entrada.hasta) / 2;
/** Justo dentro de la persiana. */
export const INICIO: Pt = { x: enEntrada, y: yFachada(enEntrada) + 0.4 };

// ─── Rutas ───────────────────────────────────────────────────────────────────

export type Parada = { muebleId: number } | { zonaId: number };

/** Dónde se para uno para coger algo de ahí. */
function parada(d: Parada, muebles: MuebleRuta[], zonas: ZonaRuta[]): { planta: number; llegada: Pt; borde: Pt | null } | null {
	if ('muebleId' in d) {
		const m = muebles.find((x) => x.id === d.muebleId);
		if (!m) return null;
		const f = frenteDe(m, muebles, zonas);
		return { planta: zonaDe(m, zonas)?.planta ?? 0, llegada: f.llegada, borde: f.borde };
	}
	const z = zonas.find((x) => x.id === d.zonaId);
	return z ? { planta: z.planta, llegada: { x: z.x + z.ancho / 2, y: z.y + z.alto / 2 }, borde: null } : null;
}
const obstaculosDe = (muebles: MuebleRuta[], zonas: ZonaRuta[]) => muebles.map((m) => ({ planta: zonaDe(m, zonas)?.planta ?? 0, r: huella(m) }));

/** El recorrido por varias paradas, en ese orden: un camino por tramo (el primero sale de la persiana). */
export function rutaPorParadas(paradas: Parada[], muebles: MuebleRuta[], zonas: ZonaRuta[]): PtRuta[][] {
	const g = rejilla(obstaculosDe(muebles, zonas));
	let en = casilla(g, INICIO, 0);
	const out: PtRuta[][] = [];
	let antes: PtRuta = { ...INICIO, h: 0 };
	for (const d of paradas) {
		const p = parada(d, muebles, zonas);
		if (!p) {
			out.push([]);
			continue;
		}
		const fin = casilla(g, p.llegada, p.planta);
		const h = p.planta * P.altillo.cota;
		const tramo = [antes, ...reconstruir(campo(g, en), fin).slice(1)];
		if (Math.hypot(p.llegada.x - tramo.at(-1)!.x, p.llegada.y - tramo.at(-1)!.y) > 0.05) tramo.push({ ...p.llegada, h });
		out.push(p.borde ? [...tramo, { ...p.borde, h }] : tramo);
		antes = { ...p.llegada, h };
		en = fin >= 0 ? fin : en;
	}
	return out;
}

/** De la persiana a un mueble o a una zona. */
export const rutaHasta = (d: Parada, muebles: MuebleRuta[], zonas: ZonaRuta[]): PtRuta[] => rutaPorParadas([d], muebles, zonas)[0];

export const largoCamino = (pts: (Pt & { h?: number })[]) => pts.reduce((t, p, i) => (i ? t + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y, (p.h ?? 0) - (pts[i - 1].h ?? 0)) : 0), 0);

/**
 * En qué orden pasar por unos muebles andando lo menos posible: se sale de la persiana, se va al más cercano y luego se
 * deshacen los cruces (2-opt). Devuelve los ids en orden.
 */
export function ordenDeRecogida(ids: number[], muebles: MuebleRuta[], zonas: ZonaRuta[]): number[] {
	const unicos = [...new Set(ids)].filter((id) => muebles.some((m) => m.id === id));
	if (unicos.length < 2) return unicos;
	const g = rejilla(obstaculosDe(muebles, zonas));
	const nodos = [casilla(g, INICIO, 0), ...unicos.map((id) => parada({ muebleId: id }, muebles, zonas)!).map((p) => casilla(g, p.llegada, p.planta))];
	const d = nodos.map((n) => {
		const c = campo(g, n);
		return nodos.map((m) => (m >= 0 && c.dist[m] < Infinity ? c.dist[m] : 1e4));
	});
	const orden = [0];
	const quedan = new Set(unicos.map((_, i) => i + 1));
	while (quedan.size) {
		const u = orden.at(-1)!;
		const sig = [...quedan].reduce((a, b) => (d[u][b] < d[u][a] ? b : a));
		orden.push(sig);
		quedan.delete(sig);
	}
	const total = (o: number[]) => o.reduce((t, n, i) => (i ? t + d[o[i - 1]][n] : 0), 0);
	for (let mejora = true, vueltas = 0; mejora && vueltas < 20; vueltas++) {
		mejora = false;
		for (let i = 1; i < orden.length - 1; i++)
			for (let j = i + 1; j < orden.length; j++) {
				const otro = [...orden.slice(0, i), ...orden.slice(i, j + 1).reverse(), ...orden.slice(j + 1)];
				if (total(otro) < total(orden) - 1e-3) (orden.splice(0, orden.length, ...otro), (mejora = true));
			}
	}
	return orden.slice(1).map((i) => unicos[i - 1]);
}

/** Polilínea → curva muestreada: arcos suaves en cada giro, sin separarse del camino. */
export function suavizarRuta(pts: PtRuta[], radio = 0.6): PtRuta[] {
	if (pts.length < 3) return pts;
	const out: PtRuta[] = [pts[0]];
	for (let i = 1; i < pts.length - 1; i++) {
		const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
		const d1 = Math.hypot(b.x - a.x, b.y - a.y);
		const d2 = Math.hypot(c.x - b.x, c.y - b.y);
		const r = Math.min(radio, d1 / 2, d2 / 2);
		if (r < 0.01) {
			out.push(b);
			continue;
		}
		const hacia = (q: PtRuta, d: number): PtRuta => ({ x: b.x + ((q.x - b.x) * r) / d, y: b.y + ((q.y - b.y) * r) / d, h: b.h + ((q.h - b.h) * r) / d });
		const p1 = hacia(a, d1);
		const p2 = hacia(c, d2);
		for (let k = 0; k <= 10; k++) {
			const t = k / 10;
			const m = (u: number, v: number, w: number) => (1 - t) ** 2 * u + 2 * (1 - t) * t * v + t ** 2 * w;
			out.push({ x: m(p1.x, b.x, p2.x), y: m(p1.y, b.y, p2.y), h: m(p1.h, b.h, p2.h) });
		}
	}
	out.push(pts[pts.length - 1]);
	return out;
}

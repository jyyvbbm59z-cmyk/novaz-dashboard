// El local en 3D: suelo, paredes, altillo, escalera, persiana y todo lo que hay además de los muebles con cosas.
// Las medidas salen de PLANO_LOCAL y OBJETOS_TALLER (las mismas que el plano y las rutas).
import { OBJETOS_TALLER, PLANO_LOCAL as P, yFachada } from '@novaz/core';
import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { ACERO as METALICO, Lote, tono } from './piezas';

type Planta = [number, number][];
const rect = (x0: number, y0: number, x1: number, y1: number): Planta => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const COTA = P.altillo.cota;
const ZOCALO = '#3d4246';
const BLANCO = '#d9d6cd';

/** Un trozo de fachada de a a b, con su grosor hacia la calle. */
const fachada = (a: number, b: number, g = 0.3): Planta => [[a, yFachada(a) - g], [b, yFachada(b) - g], [b, yFachada(b)], [a, yFachada(a)]];
const EX = P.fachada.escalon.x;

export function paredes() {
	const bajo = new Lote().de('pintura');
	const alto = new Lote().de('pintura');
	const E = P.entrada;
	const C = P.cuarto;
	const F = P.puertaFondo;
	const muro = (p: Planta, h: number = P.techo) => {
		bajo.prisma(p, 0, 0.97, ZOCALO);
		bajo.prisma(p, 0.97, 0.056, '#d9a406');
		// El corte de la maqueta, oscuro: que no llame la atención
		bajo.prisma(p, 1.026, 0.004, '#2b2f32');
		alto.prisma(p, 1.03, h - 1.03, BLANCO);
	};
	muro(rect(-0.3, 0.45, 0, C.y));
	muro(rect(P.ancho, -0.25, P.ancho + 0.3, C.y));
	muro(rect(-0.3, P.fondo, F.desde, C.y));
	muro(rect(F.hasta, P.fondo, P.ancho + 0.3, C.y));
	alto.prisma(rect(F.desde, P.fondo, F.hasta, C.y), 2.05, P.techo - 2.05, BLANCO);
	muro(fachada(-0.3, E.desde));
	muro(fachada(E.hasta, EX - 0.001));
	muro(fachada(EX, P.ancho + 0.3));
	alto.prisma(fachada(E.desde, E.hasta), E.alto, P.techo - E.alto, BLANCO);
	// Baño
	for (const r of [rect(C.x - 0.2, C.y, C.x, C.y + C.alto + 0.2), rect(C.x + C.ancho, C.y, C.x + C.ancho + 0.2, C.y + C.alto + 0.2), rect(C.x, C.y + C.alto, C.x + C.ancho, C.y + C.alto + 0.2)]) {
		bajo.prisma(r, 0, 1.03, '#b9b0a4');
		alto.prisma(r, 1.03, 1.47, '#cfc6ba');
	}
	// Almacén: tabiques bajos, techo a 2,40 y su puerta cortafuegos
	const g = 0.05;
	for (const t of P.tabiques) {
		const r = t.y1 === t.y2 ? rect(t.x1, t.y1 - g, t.x2, t.y1 + g) : rect(t.x1 - g, t.y1, t.x1 + g, t.y2);
		bajo.prisma(r, 0, 1.03, '#4a4f53');
		alto.prisma(r, 1.03, P.techoAlmacen - 1.03, '#5a6065');
	}
	const A = P.puertaAlmacen;
	alto.prisma(rect(A.x - g, A.desde, A.x + g, A.hasta), A.alto, P.techoAlmacen - A.alto, '#5a6065');
	// La hoja, abierta contra el almacén
	bajo.de('chapa').caja(A.hasta - A.desde - 0.04, A.alto, 0.05, A.x - (A.hasta - A.desde) / 2, A.alto / 2, A.hasta - 0.02, '#9aa0a5');
	return { bajo, alto };
}

/** El techo: solo se ve andando por dentro. */
export function techo() {
	const l = new Lote().de('pintura');
	l.prisma([[0, yFachada(0)], [EX, yFachada(EX)], [P.ancho, yFachada(P.ancho)], [P.ancho, P.fondo], [0, P.fondo]], P.techo, 0.1, BLANCO);
	return l;
}

/** Los pilares, partidos a la altura a la que se corta la maqueta. */
export function pilares(bajo: Lote, alto: Lote) {
	for (const p of [...P.pilares, ...P.pilastras]) {
		const r = rect(p.x, p.y, p.x + p.ancho, p.y + p.alto);
		bajo.de('hormigon').prisma(r, 0, 1.03, '#5a5f64');
		alto.de('hormigon').prisma(r, 1.03, P.techo - 1.03, '#5a5f64');
	}
}

export function suelo() {
	const l = new Lote().de('hormigon');
	const C = P.cuarto;
	l.prisma([[0, yFachada(0)], [EX - 0.001, yFachada(EX - 0.001)], [EX, yFachada(EX)], [P.ancho, yFachada(P.ancho)], [P.ancho, P.fondo], [0, P.fondo]], -0.06, 0.06, '#8d9090');
	l.prisma(rect(P.puertaFondo.desde, P.fondo, P.puertaFondo.hasta, C.y), -0.06, 0.06, '#8d9090');
	l.prisma(rect(C.x, C.y, C.x + C.ancho, C.y + C.alto), -0.06, 0.063, '#a88f74');
	// Juntas de corte del hormigón
	for (const x of [2.43, 4.86]) l.caja(0.005, 0.001, P.fondo - yFachada(x), x, 0.0005, (P.fondo + yFachada(x)) / 2, '#4c4f50');
	for (const y of [3.1, 6.2, 9.3, 12.4]) l.caja(P.ancho, 0.001, 0.005, P.ancho / 2, 0.0005, y, '#4c4f50');
	// La acera y la calle
	l.prisma([[-3, yFachada(-0.3) - 0.3], [10.5, yFachada(P.ancho) - 0.6], [10.5, -3], [-3, -3]], -0.16, 0.12, '#7b7d7e');
	l.de('asfalto').prisma(rect(-3, -7.5, 10.5, -3), -0.3, 0.14, '#3a3c3f');
	return l;
}

export function altillo() {
	const l = new Lote().de('madera');
	const baranda = new Lote().de('madera');
	const postes = new Lote().de('madera');
	const A = P.altillo;
	const x1 = A.x + A.ancho;
	const y1 = A.y + A.alto;
	const viga = '#9d6d3f';
	const bajoTablero = COTA - 0.022;
	const lineas = [1.032, 4.422, 7.951, 11.488];
	for (const y of lineas) {
		l.caja(A.ancho - 0.2, 0.24, 0.12, A.x + (A.ancho - 0.2) / 2, bajoTablero - 0.12, y, viga);
		for (const x of [A.x + 0.3375, x1 - 0.06]) postes.caja(0.12, bajoTablero - 0.24, 0.12, x, (bajoTablero - 0.24) / 2, y, viga).caja(0.15, 0.125, 0.15, x, 0.0625, y, METALICO);
	}
	for (const dx of [0.04, 0.64, 1.24, 1.84, 2.44, 3.04, 3.56]) {
		const x = A.x + dx;
		const y0 = yFachada(x) + 0.02;
		l.caja(0.08, 0.2, y1 - y0, x, bajoTablero - 0.1, (y0 + y1) / 2, tono(viga, 0.93));
	}
	l.prisma([[A.x, yFachada(A.x)], [EX - 0.001, yFachada(EX - 0.001)], [EX, yFachada(EX)], [x1, yFachada(x1)], [x1, y1], [A.x, y1]], bajoTablero, 0.022, '#b98f5f');
	const barandilla = (a: [number, number], b: [number, number]) => {
		const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const n = Math.max(1, Math.ceil(L / 1.2));
		const enX = a[1] === b[1];
		for (let i = 0; i <= n; i++) baranda.caja(0.05, 1, 0.05, a[0] + ((b[0] - a[0]) * i) / n, COTA + 0.5, a[1] + ((b[1] - a[1]) * i) / n, '#8b5e34');
		for (const h of [0.5, 1]) baranda.caja(enX ? L : 0.045, 0.045, enX ? 0.045 : L, (a[0] + b[0]) / 2, COTA + h, (a[1] + b[1]) / 2, '#8b5e34');
	};
	const E = P.escalera;
	barandilla([A.x + 0.025, yFachada(A.x) + 0.04], [A.x + 0.025, y1 - 0.025]);
	barandilla([A.x + 0.025, y1 - 0.025], [E.x - 0.05, y1 - 0.025]);
	barandilla([E.x + E.ancho + 0.05, y1 - 0.025], [x1 - 0.03, y1 - 0.025]);
	return { tablero: l, baranda, postes };
}

export function escalera() {
	const l = new Lote().de('madera');
	const E = P.escalera;
	const c = '#c9a173';
	const n = Math.round(COTA / 0.21);
	const huella = E.alto / n;
	const largo = Math.hypot(COTA, E.alto);
	const ang = Math.atan2(COTA, E.alto);
	const cx = E.x + E.ancho / 2;
	for (let i = 0; i < n; i++) l.caja(E.ancho - 0.08, 0.035, huella + 0.04, cx, ((i + 1) * COTA) / n - 0.018, E.y + E.alto - (i + 0.5) * huella, c);
	for (const a of [-1, 1]) l.caja(0.04, 0.22, largo, cx + a * (E.ancho / 2 - 0.02), COTA / 2, E.y + E.alto / 2, tono(c, 0.8), [ang, 0, 0]);
	l.de('chapa').caja(0.04, 0.04, largo, cx + E.ancho / 2 - 0.02, COTA / 2 + 0.9, E.y + E.alto / 2, '#3b4045', [ang, 0, 0]);
	return l;
}

/** La persiana: lamas que se enrollan arriba. Con el origen en el dintel para poder recogerla. */
export function persiana() {
	const l = new Lote();
	const E = P.entrada;
	const a = Math.atan2(yFachada(E.hasta) - yFachada(E.desde), E.hasta - E.desde);
	const largo = Math.hypot(E.hasta - E.desde, yFachada(E.hasta) - yFachada(E.desde));
	const n = 26;
	for (let i = 0; i < n; i++) l.caja(largo, E.alto / n - 0.012, 0.035, 0, -((i + 0.5) * E.alto) / n, 0, i % 2 ? '#8a9299' : '#929aa1');
	return { l, x: (E.desde + E.hasta) / 2, y: E.alto, z: (yFachada(E.desde) + yFachada(E.hasta)) / 2 - 0.12, giro: -a };
}

// ─── Lo demás que hay ────────────────────────────────────────────────────────

const MODELOS: Partial<Record<string, (l: Lote, w: number, d: number, h: number, c: string) => void>> = {
	extintor(l, w, d, h, c) {
		const r = Math.min(w, d) * 0.4;
		l.cil(r, h * 0.78, 'y', 0, h * 0.39, 0, c).caja(r * 0.9, h * 0.08, r * 0.9, 0, h * 0.82, 0, '#1d1f21').caja(0.2, 0.2, 0.006, 0, h + 0.25, -d / 2 + 0.003, c).caja(0.12, 0.07, 0.007, 0, h + 0.25, -d / 2 + 0.004, '#ffffff');
	},
	sofa(l, w, d, h, c) {
		const [a, k] = [0.18, tono(c, 0.8)];
		l.de('cuero').canto(0.045);
		l.caja(w, 0.4, d, 0, 0.2, 0, k).caja(w - 2 * a, 0.14, d - 0.22, 0, 0.47, 0.11, c).caja(w - 2 * a, h - 0.4, 0.22, 0, 0.4 + (h - 0.4) / 2, -d / 2 + 0.11, c);
		for (const s of [-1, 1]) l.caja(a, 0.62, d, s * (w / 2 - a / 2), 0.31, 0, k);
	},
	sillon(l, w, d, h, c) {
		const k = tono(c, 0.8);
		l.de('cuero').canto(0.045);
		l.caja(w * 0.8, 0.34, d * 0.85, 0, 0.17, 0.02, k).caja(w * 0.62, 0.14, d * 0.66, 0, 0.41, 0.08, c).caja(w * 0.8, h - 0.36, 0.2, 0, 0.36 + (h - 0.36) / 2, -d / 2 + 0.12, c);
		for (const s of [-1, 1]) l.caja(0.18, 0.36, d * 0.85, s * (w / 2 - 0.09), 0.36, 0.02, c).cil(0.11, d * 0.85, 'z', s * (w / 2 - 0.09), 0.6, 0.02, c);
	},
	mesa(l, w, d, h, c) {
		l.de('madera');
		l.caja(w, 0.04, d, 0, h - 0.02, 0, c);
		for (const a of [-1, 1]) for (const b of [-1, 1]) l.caja(0.05, h - 0.04, 0.05, a * (w / 2 - 0.08), (h - 0.04) / 2, b * (d / 2 - 0.08), tono(c, 0.7));
	},
	silla(l, w, d, h, c) {
		l.de('cuero').canto(0.03).caja(w * 0.8, 0.07, d * 0.8, 0, 0.48, 0, c).caja(w * 0.75, h - 0.55, 0.06, 0, 0.55 + (h - 0.55) / 2, -d * 0.38, c).de('chapa').canto().cil(0.03, 0.4, 'y', 0, 0.26, 0, '#777d83');
		for (let i = 0; i < 5; i++) l.caja(0.04, 0.03, d * 0.45, Math.sin(i * 1.2566) * d * 0.2, 0.05, Math.cos(i * 1.2566) * d * 0.2, '#33383c', [0, i * 1.2566, 0]);
	},
	frigorifico(l, w, d, h, c) {
		l.caja(w, h, d, 0, h / 2, 0, c).caja(w - 0.02, 0.008, 0.004, 0, h * 0.68, d / 2 + 0.002, '#8a8f94').caja(0.025, h * 0.3, 0.03, w / 2 - 0.06, h * 0.42, d / 2 + 0.015, '#9aa0a6');
	},
	lavadora(l, w, d, h, c) {
		const r = Math.min(w, h) * 0.27;
		l.caja(w, h, d, 0, h / 2, 0, c).cil(r * 1.14, 0.02, 'z', 0, h * 0.42, d / 2 + 0.006, '#c9cdd1').cil(r, 0.03, 'z', 0, h * 0.42, d / 2 + 0.012, '#1c2226').caja(w * 0.25, 0.04, 0.008, w * 0.15, h - 0.07, d / 2 + 0.008, '#1c2226');
	},
	encimera(l, w, d, h, c) {
		const sx = -w / 2 + 0.35;
		l.caja(w, h, d, 0, h / 2, 0, c).caja(0.8, 0.004, d * 0.82, sx + 0.4, h + 0.002, 0.02, '#c4c8cc').caja(0.36, 0.006, d * 0.56, sx + 0.6, h + 0.005, 0.02, '#6d7479').cil(0.015, 0.25, 'y', sx + 0.6, h + 0.125, -d / 2 + 0.07, '#c4c8cc').caja(0.03, 0.03, 0.16, sx + 0.6, h + 0.24, -d / 2 + 0.14, '#c4c8cc');
		for (const x of [w / 2 - 0.05, -w / 2 + 0.05]) l.caja(0.04, 0.86, d * 0.8, x, -0.43, 0, '#8e8f8c');
	},
	impresora(l, w, d, h, c) {
		for (const a of [-1, 1]) l.caja(0.03, h, d, a * (w / 2 - 0.015), h / 2, 0, c);
		l.caja(w, 0.05, d, 0, 0.025, 0, c).caja(w, 0.05, d, 0, h - 0.025, 0, c).caja(w * 0.7, 0.01, d * 0.7, 0, 0.12, 0, '#8a9097').caja(w * 0.9, 0.02, 0.02, 0, h * 0.55, 0, METALICO);
	},
	papelera: (l, w, _d, h, c) => void l.de('goma').cil(w * 0.42, h, 'y', 0, h / 2, 0, c).cil(w * 0.45, 0.05, 'y', 0, h, 0, tono(c, 1.8)),
	lavabo(l, w, d, h, c) {
		l.caja(w, h - 0.05, d - 0.02, 0, (h - 0.05) / 2, -0.01, c).caja(w + 0.01, 0.05, d, 0, h - 0.025, 0, '#f6f6f4').cil(0.015, 0.15, 'y', 0, h + 0.075, -d / 2 + 0.08, '#c4c8cc');
	},
	inodoro: (l, w, d, h, c) => void l.caja(w * 0.95, 0.42, 0.2, 0, h - 0.21, -d / 2 + 0.1, c).cil(w / 2, 0.4, 'y', 0, 0.2, 0.06, c),
	planta(l, w, _d, h) {
		l.de('pintura').cil(w * 0.3, 0.32, 'y', 0, 0.16, 0, '#7a5b45').de('goma');
		for (let i = 0; i < 9; i++) {
			const a = i * 2.4;
			l.caja(0.12, h * 0.55, 0.012, Math.cos(a) * w * 0.18, 0.32 + h * 0.3, Math.sin(a) * w * 0.18, i % 2 ? '#3d5a3a' : '#4d6f45', [Math.sin(a) * 0.45, a, Math.cos(a) * -0.45]);
		}
	},
	lampara: (l, w, _d, h) => void l.cil(w * 0.3, 0.03, 'y', 0, 0.015, 0, '#1d1f21').cil(0.012, h - 0.25, 'y', 0, h / 2 - 0.1, 0, '#1d1f21').cil(w * 0.32, 0.26, 'y', 0, h - 0.13, 0, '#d9d2c2'),
	expositor(l, w, d, h, c) {
		l.de('madera').caja(w, h, 0.018, 0, h / 2, -d / 2 + 0.009, '#7a5230').de('chapa');
		for (const a of [-1, 1]) l.caja(0.025, h, d, a * (w / 2 - 0.0125), h / 2, 0, c).caja(w, 0.025, d, 0, a < 0 ? 0.0125 : h - 0.0125, 0, c);
		for (let i = 0; i < 4; i++) l.caja(w * 0.7, 0.035, 0.012, 0, h * (0.22 + i * 0.2), 0, METALICO).caja(w * 0.14, 0.04, 0.03, -w * 0.36, h * (0.22 + i * 0.2), 0, '#2a2018');
	},
	lamas(l, w, d, h, c) {
		for (let x = -w / 2 + 0.02; x < w / 2; x += 0.05) l.caja(0.03, h, d, x, h / 2, 0, c);
	},
	chapa(l, w, d, h, c) {
		l.caja(w, h, 0.012, 0, h / 2, -d / 2 + 0.006, c);
		for (let x = -w / 2 + 0.1; x < w / 2; x += 0.2) l.caja(0.08, h, d * 0.7, x, h / 2, 0, c);
	},
};
/** Lámparas, tiras y neones no se pintan: en un visor para encontrar cosas estorban. */
const ILUMINACION = new Set(['downlight', 'campana', 'panelLed', 'carril', 'tira', 'tiraVertical', 'hexagonos', 'neon', 'aplique']);

/** Todo lo de una planta, en un lote. */
export function objetos(planta: number) {
	const l = new Lote();
	const vidrio = new Lote();
	for (const o of OBJETOS_TALLER) {
		if (o.planta !== planta || o.tipo === 'alfombra' || ILUMINACION.has(o.tipo)) continue;
		if (o.tipo === 'cristal') {
			vidrio.en(o.x, o.z + planta * COTA, o.y, o.angulo, () => void vidrio.caja(o.ancho, o.alto, o.fondo, 0, o.alto / 2, 0, '#cfe3e6'));
			continue;
		}
		l.de('chapa').canto();
		l.en(o.x, o.z + planta * COTA, o.y, o.angulo, () => {
			const modelo = MODELOS[o.tipo];
			if (modelo) modelo(l, o.ancho, o.fondo, o.alto, o.color);
			else l.caja(o.ancho, o.alto, o.fondo, 0, o.alto / 2, 0, o.color);
			if (o.tipo === 'ducha') l.caja(0.012, 2, 0.02, -o.ancho / 2 + 0.02, 1, 0, '#111111');
		});
	}
	return { l, vidrio };
}

// ─── Texturas ────────────────────────────────────────────────────────────────

const lienzo = (w: number, h: number, f: (x: CanvasRenderingContext2D) => void) => {
	const c = document.createElement('canvas');
	c.width = w;
	c.height = h;
	f(c.getContext('2d')!);
	const t = new CanvasTexture(c);
	t.colorSpace = SRGBColorSpace;
	return t;
};
/** Halo redondo. */
export const texturaHalo = () =>
	lienzo(128, 128, (x) => {
		const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
		g.addColorStop(0, 'rgba(255,255,255,1)');
		g.addColorStop(0.25, 'rgba(255,255,255,.45)');
		g.addColorStop(1, 'rgba(255,255,255,0)');
		x.fillStyle = g;
		x.fillRect(0, 0, 128, 128);
	});
/** La alfombra del altillo (nula si en esa planta no hay). */
export function alfombra(planta: number): Mesh | null {
	const o = OBJETOS_TALLER.find((x) => x.tipo === 'alfombra' && x.planta === planta);
	if (!o) return null;
	const map = lienzo(256, 180, (x) => {
		x.fillStyle = '#6d2521';
		x.fillRect(0, 0, 256, 180);
		for (const [m, c] of [[8, '#c9a56a'], [16, '#2b2f45'], [30, '#8d3a30']] as const) {
			x.strokeStyle = c;
			x.lineWidth = 5;
			x.strokeRect(m, m, 256 - 2 * m, 180 - 2 * m);
		}
		x.fillStyle = '#c9a56a';
		x.beginPath();
		x.ellipse(128, 90, 46, 34, 0, 0, 7);
		x.fill();
	});
	const m = new Mesh(new PlaneGeometry(o.ancho, o.fondo), new MeshBasicMaterial({ map, color: '#9a9a9a' }));
	m.position.set(o.x, o.z + planta * COTA + 0.012, o.y);
	m.rotation.set(-Math.PI / 2, 0, (o.angulo * Math.PI) / 180);
	return m;
}

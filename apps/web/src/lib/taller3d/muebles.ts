// Los muebles en 3D salen de los mismos datos que su dibujo de frente (`frenteDeMueble`): un carro con cajones a medida
// tiene aquí sus cajones a medida. En coordenadas del mueble: centrado, apoyado en el suelo y mirando a +z.
import { conCajones, esRaskog, frenteDeMueble } from '@novaz/core';
import type { Mueble } from '@novaz/core/schema';
import { Group, type Material } from 'three';
import { ACERO as METAL, Lote, tono, type Capa } from './piezas';

/** El sitio de un nivel por dentro: centro en x, base en y, centro en z. */
export interface Ranura {
	x: number;
	y: number;
	z: number;
	w: number;
	h: number;
	d: number;
	/** Cómo se coloca lo de dentro: tumbado en un cajón, de pie en una balda, colgado en un panel. */
	modo: 'cajon' | 'balda' | 'panel';
}
export interface MuebleAbrible {
	grupo: Group;
	/** Cajones que salen, por nivel. */
	cajones: Map<number, Group>;
	/** Hojas de las puertas, con el sentido en que abren. */
	puertas: { hoja: Group; signo: number; niveles: number[] }[];
	/** Cuánto sale un cajón. */
	recorrido: number;
}

const OSCURO = '#24282c';
const MADERA = '#c9965a';
const PIEL: Record<string, string> = {
	carro_rojo: '#94201d',
	raskog: '#39434a',
	armario_metalico: '#d8cba8',
	gris: '#7b8085',
	rack: '#e0582a',
	atlanta: '#2a2e32',
	atlanta_modulo: '#2a2e32',
	banco: '#b07a45',
	banco_claro: '#cdb48a',
	soldadura: '#6b7177',
	mesa: '#c9a173',
	balda: '#b9bec4',
	malla: '#1b1c1e',
	compresor: '#9c2f24'
};
const POR_TIPO: Record<string, string> = { estanteria: '#7b8085', armario: '#aeb4ba', cajonera: '#3a5f86', panel: '#3a3f44', banco: '#c9a173', carro: '#94201d', equipo: '#8a9097', otro: '#8d8577' };
/** De qué son. */
const DE: Partial<Record<string, Capa>> = { banco: 'madera', banco_claro: 'madera', mesa: 'madera', soldadura: 'chapa' };
export const colorMueble = (m: Pick<Mueble, 'modelo' | 'tipo'>) => PIEL[m.modelo ?? ''] ?? POR_TIPO[m.tipo] ?? '#8d8577';

const T = 0.018; // grosor de chapa
const FONDO_ALTO = 0.7; // los módulos altos de la Atlanta son menos hondos
const esModulo = (m: Mueble) => m.modelo === 'atlanta_modulo';
const bancoDeBaldas = (m: Mueble) => m.tipo === 'banco' && !conCajones(m);

/** Dónde cae cada nivel por dentro. */
export function ranuras(m: Mueble): Map<number, Ranura> {
	const { W, H, huecos } = frenteDeMueble(m);
	const D = m.fondo;
	const out = new Map<number, Ranura>();
	if (bancoDeBaldas(m)) {
		// La 1 es el tablero y las demás, baldas por debajo
		out.set(1, { x: 0, y: H, z: 0, w: W - 0.08, h: 0.3, d: D - 0.06, modo: 'balda' });
		for (let i = 2; i <= m.niveles; i++) out.set(i, { x: 0, y: 0.2 + ((m.niveles - i) * (H - 0.35)) / Math.max(1, m.niveles - 1), z: 0, w: W - 0.16, h: 0.5, d: D - 0.14, modo: 'balda' });
		return out;
	}
	const cajones = conCajones(m);
	for (const h of huecos) {
		const x = h.x + h.w / 2 - W / 2;
		const base = H - h.y - h.h;
		if (h.encima) out.set(h.nivel, { x, y: H, z: 0, w: h.w, h: h.h, d: D, modo: 'balda' });
		else if (m.tipo === 'panel') out.set(h.nivel, { x, y: base, z: D / 2 + 0.03, w: h.w, h: h.h, d: 0.05, modo: 'panel' });
		else if (esModulo(m) && h.nivel === 1) out.set(1, { x, y: base + T, z: -D * 0.15, w: h.w, h: h.h - T, d: D * FONDO_ALTO - 0.04, modo: 'balda' });
		else out.set(h.nivel, { x, y: base + T, z: 0, w: h.w - 0.03, h: h.h - T, d: D - 0.05, modo: (cajones && !h.abierto) || esRaskog(m) ? 'cajon' : 'balda' });
	}
	return out;
}

/** Rueda con su horquilla. */
function ruedas(l: Lote, W: number, D: number, r: number) {
	for (const a of [-1, 1])
		for (const b of [-1, 1]) {
			const [x, z] = [a * (W / 2 - 0.07), b * (D / 2 - 0.07)];
			l.de('goma').cil(r, 0.034, 'x', x, r, z, '#1b1d1f').de('chapa').cil(r * 0.55, 0.038, 'x', x, r, z, '#8f959a').cil(r * 0.16, 0.052, 'x', x, r, z, METAL);
			for (const s of [-1, 1]) l.caja(0.004, r * 1.25, r * 0.9, x + s * 0.022, r * 1.45, z, METAL);
			l.caja(r * 1.5, 0.006, r * 1.5, x, r * 2.08, z, METAL);
		}
}
function frenteCajon(l: Lote, w: number, h: number, x: number, y: number, z: number, color: string) {
	// Chapa con el tirador de aluminio corrido arriba, como los de verdad, y su sombra debajo
	const b = Math.min(0.026, h * 0.3);
	l.de('chapa').caja(w - 0.007, h - b - 0.006, T, x, y - b / 2, z, color);
	l.caja(w - 0.007, b, 0.006, x, y + h / 2 - b / 2 - 0.002, z - 0.006, '#101214');
	l.caja(w - 0.01, b * 0.42, 0.024, x, y + h / 2 - b * 0.3, z + 0.006, METAL).caja(w - 0.01, b * 0.8, 0.004, x, y + h / 2 - b * 0.5, z + 0.017, METAL);
}
/** La bandeja de un cajón (o la cesta de un Råskog), vista por dentro. */
function bandeja(l: Lote, r: Ranura, color: string, alta: number) {
	l.de('espuma').caja(r.w - 0.012, 0.01, r.d - 0.012, r.x, r.y + 0.006, r.z, '#a3a9ae').de('chapa');
	for (const a of [-1, 1]) l.caja(0.008, alta, r.d, r.x + (a * (r.w - 0.008)) / 2, r.y + alta / 2, r.z, color);
	l.caja(r.w, alta, 0.008, r.x, r.y + alta / 2, r.z - r.d / 2 + 0.004, color);
}

/** Lo que no se mueve. `abierto` = se verá por dentro (el mueble al que se va); si no, macizo, que pesa menos. */
function estructura(l: Lote, m: Mueble, abierto: boolean) {
	const { W, H, huecos } = frenteDeMueble(m);
	const D = m.fondo;
	const color = colorMueble(m);
	const rs = ranuras(m);

	l.de('chapa');
	if (m.modelo === 'compresor') {
		const r = Math.min(D * 0.48, H * 0.3);
		l.cil(r, W * 0.95, 'x', 0, r + 0.06, 0, color);
		for (const a of [-1, 1]) l.caja(0.05, 0.06, D * 0.7, a * W * 0.35, 0.03, 0, '#222222');
		const mh = Math.max(0.05, H - (2 * r + 0.06));
		l.caja(W * 0.4, mh, D * 0.6, W * 0.1, 2 * r + 0.06 + mh / 2, 0, '#3b4045').cil(0.05, 0.02, 'z', -W * 0.25, 2 * r + 0.1, 0.05, '#eceae4');
		return;
	}
	if (m.tipo === 'panel') {
		// Malla: marco y cuadrícula
		const f = 0.02;
		const paso = m.modelo === 'malla' ? 0.06 : 0.1;
		for (const a of [-1, 1]) l.caja(f, H, f, a * (W / 2 - f / 2), H / 2, 0, color).caja(W, f, f, 0, a < 0 ? f / 2 : H - f / 2, 0, color);
		for (let x = -W / 2 + paso; x < W / 2; x += paso) l.caja(0.004, H, 0.004, x, H / 2, 0, tono(color, 1.6));
		for (let y = paso; y < H; y += paso) l.caja(W, 0.004, 0.004, 0, y, 0, tono(color, 1.6));
		return;
	}
	if (m.tipo === 'banco') {
		const soldadura = m.modelo === 'soldadura';
		const pata = soldadura ? 0.08 : 0.06;
		l.de(DE[m.modelo ?? ''] ?? 'madera').caja(W, 0.05, D, 0, H - 0.025, 0, color).de('chapa');
		if (soldadura) for (let x = -W / 2 + 0.1; x < W / 2; x += 0.1) l.caja(0.012, 0.002, D - 0.04, x, H + 0.001, 0, '#3a3f44');
		for (const a of [-1, 1]) for (const b of [-1, 1]) l.caja(pata, H - 0.05, pata, a * (W / 2 - 0.05), (H - 0.05) / 2, b * (D / 2 - 0.05), '#3b4045');
		if (bancoDeBaldas(m)) for (const [n, r] of rs) if (n > 1) l.de(soldadura ? 'chapa' : 'madera').caja(W - 0.1, 0.025, D - 0.12, 0, r.y - 0.0125, 0, soldadura ? '#2f3337' : tono(color, 0.8));
		return;
	}
	if (m.tipo === 'estanteria') {
		const rack = m.modelo === 'rack';
		const p = rack ? 0.05 : 0.035;
		for (const a of [-1, 1]) for (const b of [-1, 1]) l.caja(p, H, p, a * (W / 2 - p / 2), H / 2, b * (D / 2 - p / 2), rack ? '#2f62b5' : tono(color, 0.65));
		const alturas = [H - 0.02, ...huecos.filter((h) => !h.encima).map((h) => H - h.y - h.h)];
		for (const y of alturas) {
			if (rack) for (const b of [-1, 1]) l.caja(W - 0.1, 0.06, 0.03, 0, y - 0.015, b * (D / 2 - 0.018), color);
			l.de(rack ? 'madera' : 'chapa').caja(W - 0.006, 0.018, D - (rack ? 0.07 : 0.006), 0, y + 0.004, 0, rack ? '#cdb48a' : color).de('chapa');
		}
		return;
	}
	if (esRaskog(m)) {
		for (const a of [-1, 1]) l.cil(0.011, H - 0.1, 'y', a * (W / 2 - 0.02), H / 2 + 0.03, 0, color);
		l.caja(W - 0.04, 0.02, 0.02, 0, 0.09, 0, color);
		ruedas(l, W, D, 0.026);
		for (const r of rs.values()) {
			bandeja(l, r, color, 0.1);
			l.caja(r.w, 0.1, 0.008, r.x, r.y + 0.05, r.z + r.d / 2 - 0.004, color);
		}
		return;
	}
	if (esModulo(m)) {
		// Atlanta: módulo alto, panel trasero, encimera de madera y mueble bajo
		const alto = huecos.find((h) => h.nivel === 1)!;
		const hueco = huecos.find((h) => h.nivel === 2)!;
		const encimera = H - hueco.y - hueco.h;
		const base = H - alto.y - alto.h;
		l.caja(W - 0.006, H - base, D * FONDO_ALTO, 0, (H + base) / 2, -D * 0.15, color).caja(W * 0.3, 0.018, 0.012, 0, base + 0.05, D * 0.2 + 0.008, METAL);
		l.caja(W, base - encimera, 0.02, 0, (base + encimera) / 2, -D / 2 + 0.01, '#33383c').de('madera').caja(W, 0.035, D + 0.01, 0, encimera - 0.0175, 0, MADERA).de('chapa');
		const b = encimera - 0.035;
		if (abierto) {
			for (const a of [-1, 1]) l.caja(T, b, D, a * (W / 2 - T / 2), b / 2, 0, color);
			l.caja(W, b, T, 0, b / 2, -D / 2 + T / 2, color).caja(W, 0.05, D - 0.02, 0, 0.025, 0, tono(color, 0.7));
			if (m.tipo === 'armario') for (const [n, r] of rs) if (n > 2) l.caja(W - 2 * T, T, D - 0.04, 0, r.y - T / 2, 0, tono(color, 1.3));
		} else l.caja(W - 0.006, b, D - T, 0, b / 2, -T / 2, tono(color, 0.8));
		return;
	}
	// Carros, cajoneras, armarios y lo demás: un cuerpo de chapa
	const carro = m.tipo === 'carro';
	const pie = carro ? 0.1 : 0.03;
	const cuerpo = H - pie;
	if (carro) {
		ruedas(l, W, D, 0.045);
		l.cil(0.012, D * 0.7, 'z', W / 2 + 0.04, H - 0.12, 0, METAL);
		for (const b of [-1, 1]) l.caja(0.05, 0.012, 0.012, W / 2 + 0.02, H - 0.12, b * D * 0.32, METAL);
	}
	if (m.tipo === 'equipo' || !huecos.length) {
		l.caja(W, H, D, 0, H / 2, 0, color);
		return;
	}
	if (abierto) {
		for (const a of [-1, 1]) l.caja(T, cuerpo, D, a * (W / 2 - T / 2), pie + cuerpo / 2, 0, color);
		l.caja(W, cuerpo, T, 0, pie + cuerpo / 2, -D / 2 + T / 2, tono(color, 0.7));
		l.caja(W, T, D, 0, H - T / 2, 0, tono(color, 0.8)).caja(W, T, D, 0, pie + T / 2, 0, tono(color, 0.7));
		for (const [n, r] of rs) if (n > 0 && r.modo === 'balda') l.caja(r.w + 0.02, T, r.d + 0.02, r.x, r.y - T / 2, r.z, tono(color, 0.85));
	} else l.caja(W - 0.004, cuerpo, D - T, 0, pie + cuerpo / 2, -T / 2, tono(color, 0.75));
	if (carro) {
		// Bandeja de arriba con su alfombrilla, y cantoneras
		l.de('goma').caja(W - 0.03, 0.008, D - 0.03, 0, H + 0.002, 0, '#2a2d30');
		for (const a of [-1, 1]) l.caja(0.022, 0.026, D + 0.012, a * (W / 2 - 0.005), H - 0.002, 0, '#1c1e20').caja(W + 0.012, 0.026, 0.022, 0, H - 0.002, a * (D / 2 - 0.005), '#1c1e20');
		l.de('chapa').cil(0.009, 0.012, 'z', W / 2 - 0.05, H - 0.03, D / 2 + 0.004, METAL);
	}
	for (const h of huecos) if (h.aparte) l.caja(W + 0.012, 0.03, D + 0.012, 0, H - h.y + 0.02, 0, '#30353a');
}

/** Dónde van los frentes de los cajones y las puertas (cerrados). */
function frentes(l: Lote, m: Mueble) {
	const { W, H, huecos } = frenteDeMueble(m);
	const color = colorMueble(m);
	const z = m.fondo / 2 - T / 2;
	if (conCajones(m)) {
		for (const h of huecos) {
			const [x, y] = [h.x + h.w / 2 - W / 2, H - h.y - h.h / 2];
			if (!h.abierto) frenteCajon(l, h.w, h.h, x, y, z, color);
			else if (!esModulo(m)) l.caja(h.w - 0.02, h.h - 0.02, 0.004, x, y, z - 0.02, OSCURO);
		}
	} else if (m.tipo === 'armario') {
		const alto = altoPuerta(m);
		for (const a of [-1, 1]) hoja(l, m, a, alto, a * (W / 4), z);
	}
}
const altoPuerta = (m: Mueble) => {
	if (!esModulo(m)) return { desde: 0.03, hasta: frenteDeMueble(m).H - 0.02 };
	const { H, huecos } = frenteDeMueble(m);
	return { desde: 0.05, hasta: H - huecos.find((h) => h.nivel === 2)!.y - huecos.find((h) => h.nivel === 2)!.h - 0.04 };
};
function hoja(l: Lote, m: Mueble, lado: number, alto: { desde: number; hasta: number }, x: number, z: number) {
	const W = frenteDeMueble(m).W;
	const h = alto.hasta - alto.desde;
	const y = (alto.hasta + alto.desde) / 2;
	const color = colorMueble(m);
	l.de('chapa').caja(W / 2 - 0.006, h, T, x, y, z, color).cil(0.007, Math.min(0.2, h * 0.32), 'y', x - lado * (W / 4 - 0.04), y + h * 0.05, z + 0.036, METAL);
}

/** El mueble cerrado, metido en un lote (así todos los de una planta son una sola malla). */
export function mueblePlegado(l: Lote, m: Mueble) {
	estructura(l, m, false);
	frentes(l, m);
}

/** El mueble que se abre: con cajones y puertas sueltos para moverlos. */
export function muebleAbrible(m: Mueble, material: Material): MuebleAbrible {
	const grupo = new Group();
	const { W, H, huecos } = frenteDeMueble(m);
	const D = m.fondo;
	const color = colorMueble(m);
	const cuerpo = new Lote();
	estructura(cuerpo, m, true);
	grupo.add(cuerpo.malla(material));
	const cajones = new Map<number, Group>();
	const puertas: MuebleAbrible['puertas'] = [];
	const rs = ranuras(m);
	if (conCajones(m)) {
		for (const h of huecos) {
			if (h.abierto) continue;
			const r = rs.get(h.nivel)!;
			const l = new Lote();
			frenteCajon(l, h.w, h.h, h.x + h.w / 2 - W / 2, H - h.y - h.h / 2, D / 2 - T / 2, color);
			bandeja(l, r, '#8b9197', Math.min(r.h * 0.75, 0.16));
			const g = new Group();
			g.add(l.malla(material));
			grupo.add(g);
			cajones.set(h.nivel, g);
		}
	} else if (m.tipo === 'armario') {
		const alto = altoPuerta(m);
		const niveles = [...rs.keys()].filter((n) => n > (esModulo(m) ? 2 : 0));
		for (const a of [-1, 1]) {
			const l = new Lote();
			hoja(l, m, a, alto, (-a * W) / 4, 0);
			const g = new Group();
			g.position.set((a * W) / 2, 0, D / 2 - T / 2);
			g.add(l.malla(material));
			grupo.add(g);
			puertas.push({ hoja: g, signo: a, niveles });
		}
	}
	return { grupo, cajones, puertas, recorrido: Math.min(D * 0.72, 0.42) };
}

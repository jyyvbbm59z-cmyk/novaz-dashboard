import { describe, expect, it } from 'vitest';
import { esSolido, OBJETOS_TALLER } from '../src/objetos';
import { frenteDe, frenteMueble, ordenDeRecogida, rutaHasta, rutaPorParadas, suavizarRuta, type MuebleRuta, type PtRuta } from '../src/rutas';
import { conCajones, frenteDeMueble, huella, PLANO_LOCAL as P, ZONAS_INICIALES, yFachada, type Pt, type Rect } from '../src/ubicaciones';

const zonas = [
	...ZONAS_INICIALES.map((z, i) => ({ ...z, id: i + 1, planta: 0 })),
	{ id: 20, codigo: 'AE', nombre: 'Altillo', color: '', notas: '', x: 3.624, y: 4.72, ancho: 3.6, alto: 3.487, planta: 1 },
	{ id: 21, codigo: 'AA', nombre: 'Altillo', color: '', notas: '', x: 3.624, y: 8.207, ancho: 3.6, alto: 3.341, planta: 1 }
];
const zona = (c: string) => zonas.find((z) => z.codigo === c)!.id;
const m = (id: number, z: string, x: number, y: number, ancho: number, fondo: number, angulo: number | null = null, girado = false): MuebleRuta => ({ id, zonaId: zona(z), x, y, ancho, fondo, girado, angulo });
// El taller tal como está en el visor 3D (lo que más estorba al andar)
const taller = [
	m(1, 'AM', 0.057, 12.071, 3, 0.8, 0),
	m(2, 'AM', 0.774, 13.572, 1.2, 0.8, 0),
	m(3, 'AM', 3.057, 12.071, 0.8, 0.4, 0),
	m(4, 'Z2', 6.782, 10.528, 0.9, 0.45, 270),
	m(5, 'Z1', 2.2, 7.854, 0.7, 0.46, 300),
	m(6, 'Z1', 3.094, 5.222, 0.7, 0.46, 270),
	m(7, 'Z1', 0.32, 5.371, 1, 0.47, 120),
	m(8, 'Z1', 2.765, 11.521, 0.711, 0.45, 180),
	m(9, 'PM', 5.458, 0.238, 0.8, 0.4, 5),
	m(10, 'AE', 6.524, 5.372, 1.6, 0.7, 270),
	m(11, 'AA', 5.424, 11.118, 0.9, 0.4, 180),
	m(12, 'AA', 6.127, 8.222, 0.9, 0.4, 0),
	m(13, 'EN', 2.25, 3.3, 0.45, 0.35)
];
const dentro = (p: Pt, r: Rect, margen = 0) => p.x > r.x + margen && p.x < r.x + r.ancho - margen && p.y > r.y + margen && p.y < r.y + r.alto - margen;
/** Puntos cada 3 cm a lo largo de la ruta. */
const muestrear = (r: PtRuta[]) =>
	r.slice(1).flatMap((b, i) => {
		const a = r[i];
		const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.03));
		return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n, h: a.h + ((b.h - a.h) * k) / n }));
	});

describe('rutas por el taller', () => {
	it('llega al frente de todos los muebles sin atravesar nada', () => {
		for (const d of taller) {
			const r = rutaHasta({ muebleId: d.id }, taller, zonas);
			expect(r.length, `mueble ${d.id}`).toBeGreaterThan(1);
			for (const p of muestrear(suavizarRuta(r))) {
				const arriba = p.h > 1;
				if (p.h > 0.01 && p.h < P.altillo.cota - 0.01) continue; // en la escalera
				expect(p.x > 0 && p.x < P.ancho && p.y > yFachada(p.x) && p.y < P.fondo, `fuera del local hacia ${d.id}`).toBe(true);
				for (const q of [...P.pilares, ...P.pilastras]) expect(dentro(p, q, 0.02), `pilar hacia ${d.id}`).toBe(false);
				for (const o of taller) if (o.angulo == null || o.angulo % 90 === 0) if ((zonas.find((z) => z.id === o.zonaId)!.planta === 1) === arriba) expect(dentro(p, huella(o), 0.02), `mueble ${o.id} hacia ${d.id}`).toBe(false);
				for (const o of OBJETOS_TALLER.filter((o) => esSolido(o) && o.angulo % 90 === 0 && (o.planta === 1) === arriba)) {
					const h = huella({ x: 0, y: 0, ancho: o.ancho, fondo: o.fondo, girado: false, angulo: o.angulo });
					expect(dentro(p, { ...h, x: o.x - h.ancho / 2, y: o.y - h.alto / 2 }, 0.02), `${o.tipo} hacia ${d.id}`).toBe(false);
				}
			}
			const f = frenteDe(d, taller, zonas);
			expect(Math.hypot(r.at(-1)!.x - f.borde.x, r.at(-1)!.y - f.borde.y)).toBeLessThan(0.01);
		}
	});
	it('al almacén se entra por su puerta', () => {
		const pa = P.puertaAlmacen;
		const cruce = muestrear(rutaHasta({ muebleId: 1 }, taller, zonas)).find((p, i, t) => i && (t[i - 1].x - pa.x) * (p.x - pa.x) <= 0 && p.y > P.tabiques[0].y1);
		expect(cruce!.y).toBeGreaterThan(pa.desde);
		expect(cruce!.y).toBeLessThan(pa.hasta);
	});
	it('al altillo se sube por la escalera', () => {
		const r = rutaHasta({ muebleId: 11 }, taller, zonas);
		const E = P.escalera;
		const subiendo = muestrear(r).filter((p) => p.h > 0.05 && p.h < P.altillo.cota - 0.05);
		expect(subiendo.length).toBeGreaterThan(5);
		for (const p of subiendo) expect(p.x > E.x && p.x < E.x + E.ancho && p.y > E.y - 0.1 && p.y < E.y + E.alto + 0.1).toBe(true);
		expect(r.at(-1)!.h).toBe(P.altillo.cota);
	});
	it('al baño, por la corredera del fondo', () => {
		const r = rutaHasta({ zonaId: zona('BA') }, taller, zonas);
		const p = muestrear(r).find((p) => p.y > P.fondo + 0.1)!;
		expect(p.x).toBeGreaterThan(P.puertaFondo.desde);
		expect(p.x).toBeLessThan(P.puertaFondo.hasta);
	});
	it('varias paradas seguidas: cada tramo empieza donde acabó el anterior', () => {
		const t = rutaPorParadas([{ muebleId: 6 }, { muebleId: 4 }, { muebleId: 11 }], taller, zonas);
		expect(t.length).toBe(3);
		for (let i = 1; i < t.length; i++) expect(Math.hypot(t[i][0].x - t[i - 1].at(-1)!.x, t[i][0].y - t[i - 1].at(-1)!.y)).toBeLessThan(0.6);
	});
	it('recoge en el orden que menos se anda y deja el altillo para el final', () => {
		expect(ordenDeRecogida([11, 4, 6, 5, 6], taller, zonas)).toEqual([6, 5, 4, 11]);
	});
});

describe('hacia dónde mira un mueble', () => {
	it('con ángulo, por su frente; sin él, por el lado que da a su zona', () => {
		const f = frenteDe(taller[3], taller, zonas);
		expect(f.llegada.x).toBeLessThan(taller[3].x);
		// Entre otras dos estanterías pegadas: por el frente, no por el canto tapado
		const h = (y: number) => huella({ x: 4.21, y, ancho: 0.9, fondo: 0.4, girado: true });
		const g = frenteMueble(h(9.45), zonas.find((z) => z.codigo === 'Z2')!, [h(8.55), h(10.35)]);
		expect(g.angulo).toBe(90);
	});
	it('la huella de algo en diagonal es la caja que lo envuelve', () => {
		expect(huella({ x: 1, y: 1, ancho: 1, fondo: 0.5, girado: false, angulo: 90 })).toEqual({ x: 1, y: 1, ancho: 0.5, alto: 1 });
		expect(huella({ x: 1, y: 1, ancho: 1, fondo: 0.5, girado: false, angulo: 45 }).ancho).toBeCloseTo(1.061, 3);
	});
});

describe('el mueble de frente', () => {
	it('los niveles caben y van de arriba a abajo', () => {
		const c = { tipo: 'cajonera' as const, ancho: 0.747, alto: 2, disposicion: { filas: [{ alto: 4, cajones: 1, hueco: true }, { alto: 6, cajones: 1, hueco: true }, { alto: 2, cajones: 1, aparte: true }, { alto: 2, cajones: 1 }, { alto: 2, cajones: 1 }, { alto: 2, cajones: 1 }] }, niveles: 6 };
		const f = frenteDeMueble(c);
		expect(f.H).toBe(2);
		expect(f.huecos.length).toBe(6);
		for (let i = 1; i < 6; i++) expect(f.huecos[i].y).toBeGreaterThan(f.huecos[i - 1].y);
		expect(f.huecos[5].y + f.huecos[5].h).toBeLessThan(2);
		expect(conCajones(c)).toBe(true);
		expect(conCajones({ tipo: 'banco', disposicion: { filas: [], nivel: 'balda' } })).toBe(false);
	});
});

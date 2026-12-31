import { describe, expect, it } from 'vitest';
import { repartir, zonaDeTexto } from '../src/recorte';
import { anioDudoso } from '../src/ticket';

/** Mesa gris con un papel claro lleno de rayitas oscuras (texto). */
function foto(w: number, h: number, papel: { x: number; y: number; w: number; h: number } | null) {
	const g = new Uint8Array(w * h).fill(130);
	if (papel)
		for (let y = papel.y; y < papel.y + papel.h; y++)
			for (let x = papel.x; x < papel.x + papel.w; x++) g[y * w + x] = y % 18 < 8 && x % 5 < 2 && x > papel.x + 15 && x < papel.x + papel.w - 15 ? 60 : 215;
	return g;
}

describe('el ticket dentro de la foto', () => {
	it('lo encuentra entero y quita la mesa', () => {
		const p = { x: 290, y: 120, w: 220, h: 800 };
		const z = zonaDeTexto(foto(750, 1000, p), 750, 1000)!;
		expect(z.x).toBeLessThanOrEqual(p.x + 15);
		expect(z.x + z.ancho).toBeGreaterThanOrEqual(p.x + p.w - 15);
		expect(z.y).toBeLessThanOrEqual(p.y);
		expect(z.y + z.alto).toBeGreaterThanOrEqual(p.y + p.h - 18);
		expect(z.ancho).toBeLessThan(330);
	});
	it('sin nada claro, o si ya llena la foto, no recorta', () => {
		expect(zonaDeTexto(foto(750, 1000, null), 750, 1000)).toBeNull();
		expect(zonaDeTexto(foto(400, 800, { x: 0, y: 0, w: 400, h: 800 }), 400, 800)).toBeNull();
	});
	it('un ticket largo va en columnas; uno normal, no', () => {
		expect(repartir(800, 1000)).toMatchObject({ imagenes: 1, columnas: 1 });
		expect(repartir(820, 2370)).toMatchObject({ imagenes: 1, columnas: 2 });
		const historial = repartir(1080, 14000);
		expect(historial.imagenes).toBeGreaterThan(1);
		expect(1080 * historial.escala).toBeGreaterThanOrEqual(500);
	});
});

describe('año mal leído', () => {
	it('propone el año que toca', () => {
		expect(anioDudoso('2024-10-24', '2026-10-25')).toBe('2026-10-24');
		expect(anioDudoso('2024-12-20', '2026-10-25')).toBe('2025-12-20');
		expect(anioDudoso('2026-10-24', '2026-10-25')).toBeNull();
		expect(anioDudoso('2025-12-20', '2026-10-25')).toBeNull();
		expect(anioDudoso(null, '2026-10-25')).toBeNull();
	});
});

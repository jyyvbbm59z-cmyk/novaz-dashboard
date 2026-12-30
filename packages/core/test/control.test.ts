import { describe, expect, it } from 'vitest';
import { estadoControl, revisarInventario, tipoSospechoso, type ArticuloControl } from '../src/control';

const art = (o: Partial<ArticuloControl>): ArticuloControl => ({ id: 1, tipo: 'herramienta', nombre: 'x', categoria: null, estado: 'ok', cantidad: 1, stockMinimo: null, medidas: [], controlMeses: null, caducidad: null, notas: null, muebleId: 1, zonaId: 1, ...o });
const HOY = '2026-12-30';

describe('control del inventario', () => {
	it('cuándo toca comprobar una dinamométrica', () => {
		const a = { id: 1, controlMeses: 12 };
		expect(estadoControl({ id: 1, controlMeses: null }, [], HOY)).toBe(null);
		expect(estadoControl(a, [], HOY)?.nivel).toBe('nunca');
		expect(estadoControl(a, [{ articuloId: 1, fecha: '2025-11-01', apta: true }], HOY)?.nivel).toBe('vencido');
		expect(estadoControl(a, [{ articuloId: 1, fecha: '2026-01-15', apta: true }], HOY)?.nivel).toBe('pronto');
		expect(estadoControl(a, [{ articuloId: 1, fecha: '2025-01-15', apta: true }, { articuloId: 1, fecha: '2026-10-01', apta: true }], HOY)).toEqual({ nivel: 'ok', ultima: '2026-10-01', proxima: '2027-10-01' });
		expect(estadoControl(a, [{ articuloId: 1, fecha: '2026-10-01', apta: false }], HOY)?.nivel).toBe('no_apta');
	});
	it('caza consumibles apuntados como herramienta sin confundir los útiles', () => {
		for (const n of ['Cinta americana', 'Guantes de nitrilo', 'Fusibles de cuchilla surtidos', 'Grasa de cobre']) expect(tipoSospechoso({ tipo: 'herramienta', nombre: n }), n).not.toBe(null);
		for (const n of ['Llave de filtro de aceite 65 mm', 'Galga de bujías', 'Alicates para abrazaderas', 'Medidor de presión de aceite', 'Batería DeWalt 18V', 'Cinta métrica', 'Agujas de limpieza de carburador', 'Revienta-tuercas Matador', 'Cortatubos', 'Sacabocados', 'Alicates BGS para retenes de válvula', 'Útil para retraer pistones de pinza de freno'])
			expect(tipoSospechoso({ tipo: 'herramienta', nombre: n }), n).toBe(null);
	});
	it('reúne lo que hay que mirar', () => {
		const r = revisarInventario(
			[
				art({ id: 1, nombre: 'Extractor de válvulas' }),
				art({ id: 2, nombre: 'Extractor de válvulas (maletín rojo)' }),
				art({ id: 3, nombre: 'Vasos', medidas: [{ sistema: 'vaso', cuadradillo: '1/2', valores: '32', faltan: '16-19' }] }),
				art({ id: 4, tipo: 'consumible', nombre: 'DOT 4', caducidad: '2027-01-10' }),
				art({ id: 5, tipo: 'consumible', nombre: 'Masilla', caducidad: '2026-01-10', cantidad: 0, stockMinimo: 1 }),
				art({ id: 6, nombre: 'Kit', estado: 'perdida', notas: 'Referencia a confirmar' }),
				art({ id: 7, nombre: 'Vieja', estado: 'baja', muebleId: null, zonaId: null }),
				art({ id: 8, nombre: 'Mango', muebleId: null, zonaId: null })
			],
			[],
			HOY
		);
		expect(r.repetidos.map((x) => x.lista.length)).toEqual([2]);
		expect(r.incompletos[0].faltan).toEqual(['Vaso hexagonal 1/2" 16–19 mm']);
		expect(r.caducan.map((x) => [x.a.id, x.dias])).toEqual([[4, 11]]);
		expect(r.bajos.map((a) => a.id)).toEqual([5]);
		expect(r.sinMinimo.map((a) => a.id)).toEqual([4]);
		expect(r.sinSitio.map((a) => a.id)).toEqual([8]);
		expect(r.porConfirmar.map((a) => a.id)).toEqual([6]);
		expect(r.urgentes).toBe(2);
	});
});

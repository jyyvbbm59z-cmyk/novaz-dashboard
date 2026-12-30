import { describe, expect, it } from 'vitest';
import { cajaDeFamilia, casarTicket, conceptoCompra, describirCompra, posiblesIguales, sugerirSitios, tipoPrincipal, type ArticuloCompra } from '../src/compra';

let n = 0;
const a = (nombre: string, muebleId: number | null, nivel: number | null, x: Partial<ArticuloCompra> = {}): ArticuloCompra => ({ id: ++n, tipo: 'herramienta', nombre, marca: null, categoria: null, muebleId, nivel, zonaId: 1, contenedorId: null, ...x });
const taller = [
	a('Llave de impacto DeWalt DCF899 1/2" 18V', 3, 1, { marca: 'DeWalt', categoria: 'Eléctrica' }),
	a('Taladro percutor DeWalt DCD778 18V', 3, 1, { marca: 'DeWalt', categoria: 'Eléctrica' }),
	a('Cargador DeWalt DCB113', 3, 1, { marca: 'DeWalt', categoria: 'Eléctrica' }),
	a('Batería DeWalt 18V 1,5 Ah', 3, 1, { marca: 'DeWalt', categoria: 'Eléctrica' }),
	a('Comprobador de baterías Ancel BA201', 2, 9, { marca: 'Ancel', categoria: 'Medición' }),
	a('Llave fija 13', 1, 2),
	a('Llave fija 17', 1, 2),
	a('Aceite Motul 7100 10W40', 9, 3, { tipo: 'consumible', marca: 'Motul', categoria: 'Aceites' }),
	a('Guantes de nitrilo', 9, 1, { tipo: 'consumible' }),
	a('Algo sin sitio DeWalt', null, null, { zonaId: null })
];

describe('he comprado algo', () => {
	it('la batería nueva va con la otra batería y el cargador', () => {
		const [s] = sugerirSitios('Batería DeWalt 18V 5Ah', taller);
		expect(s).toMatchObject({ muebleId: 3, nivel: 1, seguro: true });
		expect(s.porque[0]).toBe('Batería DeWalt 18V 1,5 Ah');
	});
	it('sin nada parecido no se inventa un sitio', () => {
		expect(sugerirSitios('Compresor', taller)).toEqual([]);
		expect(sugerirSitios('', taller)).toEqual([]);
	});
	it('una de 5 Ah no es la de 1,5; la misma sí', () => {
		expect(posiblesIguales('Batería DeWalt 18V 5 Ah', taller)).toEqual([]);
		expect(posiblesIguales('bateria dewalt 1.5ah', taller).map((x) => x.nombre)).toEqual(['Batería DeWalt 18V 1,5 Ah']);
		expect(posiblesIguales('guantes nitrilo', taller).map((x) => x.nombre)).toEqual(['Guantes de nitrilo']);
		expect(posiblesIguales('Llave fija 19', taller)).toEqual([]);
	});
	it('sabe qué es', () => {
		expect(describirCompra('batería dewalt 18v 5ah', taller)).toEqual({ tipo: 'herramienta', marca: 'DeWalt', categoria: 'Eléctrica' });
		expect(describirCompra('Aceite Motul 5W40', taller)).toMatchObject({ tipo: 'consumible', marca: 'Motul', categoria: 'Aceites' });
		expect(describirCompra('Filtro de aceite HF138', taller).tipo).toBe('recambio');
		expect(describirCompra('Amoladora Makita', taller)).toMatchObject({ tipo: 'herramienta', marca: 'Makita' });
	});
	it('el ticket pone el precio a lo escrito y añade lo demás', () => {
		const t = { importeCent: 9850, concepto: null, lineas: [{ descripcion: 'BATERIA XR 18V 5.0AH DCB184', cantidad: 1, importeCent: 8900 }, { descripcion: 'Guantes nitrilo', cantidad: 2, importeCent: 950 }] };
		const r = casarTicket([{ nombre: 'Batería DeWalt 5Ah', cantidad: 1, importeCent: null }], t);
		expect(r.filas).toEqual([{ nombre: 'Batería DeWalt 5Ah', cantidad: 1, importeCent: 8900 }]);
		expect(r.nuevas).toEqual([{ nombre: 'Guantes nitrilo', cantidad: 2, importeCent: 950 }]);
		expect(casarTicket([{ nombre: 'Batería', cantidad: 1, importeCent: null }], { ...t, lineas: [{ descripcion: 'DCB184-XJ', cantidad: null, importeCent: 8900 }] }).filas[0].importeCent).toBe(8900);
	});
	it('concepto y categoría del gasto', () => {
		const xs = ['A', 'B', 'C', 'D'].map((nombre) => ({ nombre, cantidad: 1 }));
		expect(conceptoCompra([{ nombre: 'Guantes', cantidad: 2 }])).toBe('Guantes × 2');
		expect(conceptoCompra(xs)).toBe('A, B, C y 1 más');
		expect(tipoPrincipal([{ tipo: 'consumible', importeCent: 900 }, { tipo: 'herramienta', importeCent: 8900 }])).toBe('herramienta');
	});
});

describe('cajaDeFamilia', () => {
	const cajas = ['Electricidad', 'Sujeción', 'Frenos', 'Carpintería', 'Lijas', 'Tornillería', 'Spray color', 'Spray especiales', 'Aceites', 'Miscelánea'].map((nombre) => ({ nombre }));
	it('cada cosa a la caja de lo suyo, aunque esté vacía', () => {
		for (const [cosa, caja] of [['Tacos del 6', 'Tornillería'], ['Taco 6 mm', 'Tornillería'], ['caja de tornillos de métrica 8', 'Tornillería'], ['WD-40', 'Spray especiales'], ['spray de pintura negra', 'Spray color'], ['pastillas de freno nuevas', 'Frenos'], ['cable 2,5 rojo', 'Electricidad'], ['Aceite de horquilla', 'Aceites'], ['unas lijas de agua', 'Lijas']])
			expect(cajaDeFamilia(cosa, cajas)?.nombre, cosa).toBe(caja);
	});
	it('lo que no es de ninguna, ninguna', () => {
		for (const cosa of ['cable de arranque', 'tornillo de banco', 'llave de filtro de aceite', 'martillo', 'pistola de estaño']) expect(cajaDeFamilia(cosa, cajas), cosa).toBeNull();
		expect(cajaDeFamilia('tacos del 6', [])).toBeNull();
	});
});

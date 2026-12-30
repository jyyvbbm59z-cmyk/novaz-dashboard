import { describe, expect, it } from 'vitest';
import { claveEquivalencia, herramientasFuera, lineasDePares, lineasDeRecambios, ordenRecorrido, piezasDeTitulo, resolverHerramienta, sinVolver, type ArticuloFaena, type LineaFaena } from '../src/faenas';

const art = (o: Partial<ArticuloFaena>): ArticuloFaena => ({ id: 1, tipo: 'herramienta', nombre: 'x', marca: null, referencia: null, categoria: null, alias: null, estado: 'ok', unidad: 'ud', cantidad: 1, vehiculoIds: [], medidas: [], notas: null, ...o });
const TALLER = [
	art({ id: 1, nombre: 'Juego de llaves combinadas', medidas: [{ sistema: 'llave', valores: '8-19; 21; 22', faltan: '20' }] }),
	art({ id: 2, nombre: 'Sincronizador de carburadores', alias: 'vacuómetro; carbtune' }),
	art({ id: 3, nombre: 'Llave de filtro de aceite 65 mm' }),
	art({ id: 4, nombre: 'Llave de filtro de aceite 68 mm' }),
	art({ id: 5, nombre: 'Dinamométrica pequeña', medidas: [{ sistema: 'dinamometrica', valores: '5-25' }], notas: 'Con escala de ángulo.' }),
	art({ id: 6, nombre: 'Dinamométrica grande', medidas: [{ sistema: 'dinamometrica', valores: '20-110' }] }),
	art({ id: 7, tipo: 'consumible', nombre: 'Aceite Motul 5100 10W40', unidad: 'L', cantidad: 2 }),
	art({ id: 8, tipo: 'recambio', nombre: 'Filtro de aceite HF138', cantidad: 1, vehiculoIds: [9] })
];

describe('preparar una faena', () => {
	it('encuentra la herramienta por equivalencia, medida o nombre', () => {
		expect(resolverHerramienta('Llave fija de 19', TALLER)).toMatchObject({ articulo: { id: 1 }, como: 'medida' });
		expect(resolverHerramienta('Llave fija de 20', TALLER)).toMatchObject({ articulo: null, como: null });
		expect(resolverHerramienta('Vacuómetro 09913-13121', TALLER)).toMatchObject({ articulo: { id: 2 }, como: 'nombre' });
		const varias = resolverHerramienta('Llave de filtro 09915-40610', TALLER);
		expect(varias.articulo).toBe(null);
		expect(varias.opciones.map((a) => a.id)).toEqual([3, 4]);
		const eq = new Map([[claveEquivalencia('Llave de filtro 09915-40610'), 4], [claveEquivalencia('Trapos'), null]]);
		expect(resolverHerramienta('llave de filtro  09915-40610', TALLER, eq)).toMatchObject({ articulo: { id: 4 }, como: 'equivalencia' });
		// La galga de bujías no sirve para medir la holgura de válvulas: se propone, no se da por buena
		const galgas = resolverHerramienta('Galgas 09900-20803', [art({ id: 20, nombre: 'Galga de bujías' })]);
		expect([galgas.articulo, galgas.opciones.map((a) => a.id)]).toEqual([null, [20]]);
		expect(resolverHerramienta('Trapos', TALLER, eq).como).toBe('ignorar');
	});
	it('agrupa los pares por dinamométrica y avisa de lo que no llega', () => {
		const l = lineasDePares([{ texto: 'a', par: 'Bujías 11 N·m' }, { texto: 'b', par: '23 N·m' }, { texto: 'c', par: '100 N·m' }, { texto: 'd', par: '216 N·m' }, { texto: 'e', par: '25–35 mm' }], TALLER);
		expect(l.map((x) => [x.articuloId, x.detalle])).toEqual([[5, 'Bujías 11 N·m · 23 N·m'], [6, '100 N·m'], [null, '216 N·m']]);
		expect(lineasDePares([{ texto: 'culata', par: '20 N·m + 90°' }], TALLER).map((x) => x.articuloId)).toEqual([5, 5]);
	});
	it('compara lo que pide la ficha con lo que hay', () => {
		const l = lineasDeRecambios(['Aceite de motor', 'Filtro de aceite', 'Bujías'], 9, TALLER, { aceite_motor: '10W-40', aceite_motor_litros: '3,5', bujias: 'NGK CR9EK' });
		expect(l.map((x) => [x.articuloId, x.necesita, x.tengo, x.falta, x.detalle])).toEqual([
			[7, 3.5, 2, true, '10W-40'],
			[8, 1, 1, false, null],
			[null, 1, 0, true, 'NGK CR9EK']
		]);
	});
	it('saca los recambios del título del procedimiento', () => {
		expect(piezasDeTitulo('Cambio de aceite y filtro')).toEqual(['Aceite de motor', 'Filtro de aceite']);
		expect(piezasDeTitulo('Cambio de aceite de la caja de cambios (5 marchas)')).toEqual(['Aceite de la caja de cambios']);
		expect(piezasDeTitulo('Purgar frenos / cambiar el líquido')).toEqual(['Líquido de frenos']);
		expect(piezasDeTitulo('Reglaje de válvulas')).toEqual([]);
	});
	it('el recorrido va de la persiana hacia dentro y deja el altillo para el final', () => {
		const zonas = [
			{ id: 1, x: 0, y: 4.59, ancho: 3.82, alto: 7.11, planta: 0 },
			{ id: 2, x: 3.4, y: 7.9, ancho: 3.77, alto: 3.56, planta: 1 }
		];
		const m = (id: number, zonaId: number, x: number, y: number) => ({ id, zonaId, x, y, ancho: 0.9, fondo: 0.4, girado: false });
		const o = ordenRecorrido([m(1, 2, 5, 8.1), m(2, 1, 0.3, 11), m(3, 1, 0.3, 5)], zonas);
		expect([...o.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id)).toEqual([3, 2, 1]);
	});
	it('al cerrar cuenta lo que no ha vuelto; los recambios no vuelven', () => {
		const l = (o: Partial<LineaFaena>): LineaFaena => ({ clase: 'herramienta', texto: 'x', articuloId: 1, detalle: null, sacada: true, vuelta: false, ...o });
		const lineas = [l({}), l({ articuloId: 2, vuelta: true }), l({ clase: 'recambio', articuloId: 7 }), l({ articuloId: 3, sacada: false })];
		expect(sinVolver(lineas).map((x) => x.articuloId)).toEqual([1]);
		expect([...herramientasFuera([{ id: 4, titulo: 'Aceite', cerrada: null, lineas }, { id: 5, titulo: 'Vieja', cerrada: '2026-01-01', lineas: [l({ articuloId: 9 })] }]).keys()]).toEqual([1]);
	});
});

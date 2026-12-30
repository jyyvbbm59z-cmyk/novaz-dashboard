import { describe, expect, it } from 'vitest';
import { buscarInventario, cobertura, cubre, describirMedida, elegirDinamometrica, herramientasPara, leerPar, leerValores, limpiarMedidas, limpiarValores, medidaPedida, proponerMedidas, type Medida } from '../src/medidas';

const h = (id: number, nombre: string, medidas: Medida[], estado = 'ok') => ({ id, nombre, estado, medidas });

describe('medidas', () => {
	it('lee tramos, sueltas, comas y letras', () => {
		expect(leerValores('8-19; 21; 22')).toEqual({ tramos: [[8, 19]], sueltas: [21, 22] });
		expect(leerValores('T10–T40')).toEqual({ tramos: [[10, 40]], sueltas: [] });
		expect(leerValores('1,5-10')).toEqual({ tramos: [[1.5, 10]], sueltas: [] });
		expect(limpiarValores('22, 21, 8 - 19 mm')).toBe('8-19; 21; 22');
		expect(limpiarValores('E10, E12 y E14')).toBe('10; 12; 14');
		expect(limpiarValores('')).toBe('');
	});
	it('distingue lo seguro, lo que va por tramo y lo que falta', () => {
		const m: Medida = { sistema: 'llave', valores: '8-19; 21; 22', faltan: '20' };
		expect(cubre(m, 8)).toBe('si');
		expect(cubre(m, 21)).toBe('si');
		expect(cubre(m, 13)).toBe('tramo');
		expect(cubre(m, 20)).toBe('falta');
		expect(cubre(m, 24)).toBe(null);
		// Un T9 está entre T8 y T10, pero un T23 no existe
		expect(cubre({ sistema: 'torx', valores: '8-40' }, 23)).toBe(null);
	});
	it('ordena: lo seguro antes, lo roto después, y respeta el cuadradillo', () => {
		const arts = [
			h(1, 'Juego 1/2', [{ sistema: 'vaso', cuadradillo: '1/2', valores: '10-32', faltan: '16-19' }]),
			h(2, 'Juego 3/8', [{ sistema: 'vaso', cuadradillo: '3/8', valores: '8-24' }]),
			h(3, 'Llave 17', [{ sistema: 'llave', valores: '17' }]),
			h(4, 'De baja', [{ sistema: 'llave', valores: '17' }], 'baja')
		];
		expect(herramientasPara(['llave', 'vaso'], 17, arts).map((x) => [x.articulo.id, x.como])).toEqual([[3, 'si'], [2, 'tramo'], [1, 'falta']]);
		expect(herramientasPara(['vaso'], 17, arts, '1/2').map((x) => x.articulo.id)).toEqual([1]);
	});
	it('la cobertura enseña los huecos y separa los vasos por cuadradillo', () => {
		const filas = cobertura([
			h(1, 'Vasos', [
				{ sistema: 'vaso', cuadradillo: '1/2', valores: '15; 21; 32', faltan: '16-19' },
				{ sistema: 'vaso', cuadradillo: '1/4', valores: '4-14' }
			]),
			h(2, 'Perdida', [{ sistema: 'vaso', cuadradillo: '1/2', valores: '17' }], 'perdida')
		]);
		expect(filas.map((f) => f.titulo)).toEqual(['Vaso hexagonal de 1/4"', 'Vaso hexagonal de 1/2"']);
		expect(filas[1].huecos).toEqual([16, 17, 18, 19, 20, 22, 23, 24, 27, 30]);
		expect(filas[1].celdas.find((c) => c.v === 17)?.estado).toBe('falta');
		expect(filas[1].celdas.find((c) => c.v === 20)?.estado).toBe('hueco');
	});
});

describe('pares', () => {
	it('entiende los pares de los manuales y descarta lo que no lo es', () => {
		expect(leerPar('Contratuerca 10 N·m')).toEqual({ nm: [10], grados: [] });
		expect(leerPar('20 → 35', 'N·m')).toEqual({ nm: [20, 35], grados: [] });
		expect(leerPar('30 N·m + 90° + 90°')).toEqual({ nm: [30], grados: [90, 90] });
		expect(leerPar('27-32', 'N·m')?.nm).toEqual([27, 32]);
		expect(leerPar('7,8 Nm')?.nm).toEqual([7.8]);
		expect(leerPar('55 / 75 N·m')?.nm).toEqual([55, 75]);
		expect(leerPar('25–35 mm')).toBe(null);
		expect(leerPar('1.750 rpm')).toBe(null);
		expect(leerPar('Contacto + 2 vueltas')).toBe(null);
	});
	it('elige la dinamométrica por debajo de cuyo 20 % no se cae', () => {
		const d = (id: number, r: string, estado = 'ok') => h(id, `D${id}`, [{ sistema: 'dinamometrica', valores: r }], estado);
		const mias = [d(1, '10-340'), d(2, '20-110'), d(3, '10-50'), d(4, '5-25')];
		expect(elegirDinamometrica(23, mias).map((x) => [x.articulo.id, x.zona])).toEqual([[4, 'bien'], [3, 'bien'], [2, 'bien'], [1, 'bajo']]);
		expect(elegirDinamometrica(216, mias).map((x) => x.articulo.id)).toEqual([1]);
		expect(elegirDinamometrica(3, mias)).toEqual([]);
		expect(elegirDinamometrica(23, [d(1, '5-25', 'reparar')])).toEqual([]);
	});
});

describe('entender textos', () => {
	it('la medida que pide un procedimiento', () => {
		expect(medidaPedida('Llave de vaso 17')).toEqual({ sistemas: ['vaso'], v: 17 });
		expect(medidaPedida('Llave fija de 19')).toEqual({ sistemas: ['llave', 'vaso'], v: 19 });
		expect(medidaPedida('Allen de 6')).toEqual({ sistemas: ['allen'], v: 6 });
		expect(medidaPedida('Torx T30')).toEqual({ sistemas: ['torx'], v: 30 });
		expect(medidaPedida('Vaso E12')).toEqual({ sistemas: ['etorx'], v: 12 });
		expect(medidaPedida('Llave de filtro 09915-40610')).toBe(null);
		expect(medidaPedida('Llave de vaso para el tapón del cárter')).toBe(null);
		expect(medidaPedida('Galgas 09900-20803')).toBe(null);
	});
	it('propone medidas por el nombre de algo nuevo', () => {
		expect(proponerMedidas('Vaso 17 1/2"')).toEqual([{ sistema: 'vaso', cuadradillo: '1/2', valores: '17', faltan: null }]);
		expect(proponerMedidas('Juego de vasos 3/8 8-24')).toEqual([{ sistema: 'vaso', cuadradillo: '3/8', valores: '8-24', faltan: null }]);
		expect(proponerMedidas('Llave dinamométrica Teng 1/4" 5-25 Nm')).toEqual([{ sistema: 'dinamometrica', cuadradillo: '1/4', valores: '5-25', faltan: null }]);
		expect(proponerMedidas('Llave de impacto DeWalt 18V')).toEqual([]);
		expect(proponerMedidas('Alicates de punta')).toEqual([]);
	});
	it('buscar una medida da lo que la cubre, no lo que lleva el número', () => {
		const a = (id: number, nombre: string, medidas: { sistema: 'torx' | 'llave' | 'dinamometrica'; valores: string }[] = []) => ({ id, nombre, medidas, estado: 'ok' as const, marca: null, categoria: null, referencia: null });
		const arts = [a(1, 'Sargentos de 30 cm'), a(2, 'Lámpara de taller 230 V'), a(3, 'Juego Torx Wera', [{ sistema: 'torx', valores: '8-40' }]), a(4, 'Llave fija 13'), a(5, 'Llave fija 19', [{ sistema: 'llave', valores: '19' }]), a(6, 'Teng 1/4', [{ sistema: 'dinamometrica', valores: '5-25' }])];
		const ids = (q: string) => buscarInventario(q, arts).map((x) => x.id);
		expect(ids('torx 30')).toEqual([3]);
		expect(ids('llave de 13')).toEqual([4]);
		expect(ids('llave de 19')).toEqual([5]);
		expect(ids('23 Nm')).toEqual([6]);
		expect(ids('sargentos')).toEqual([1]);
	});
	it('se lee de un vistazo', () => {
		expect(describirMedida({ sistema: 'llave', valores: '8; 9; 10; 11; 13; 14; 21', faltan: '20' })).toBe('Llave fija o combinada 8–11, 13, 14, 21 mm · falta 20');
		expect(describirMedida({ sistema: 'allen', valores: '1,5; 2; 2,5; 3; 4; 5; 6; 8' })).toBe('Allen H1,5, 2, 2,5, 3–6, 8');
	});
	it('no se fía de lo que llega de un formulario', () => {
		expect(limpiarMedidas([{ sistema: 'inventado', valores: 'hola' }, { sistema: 'vaso', cuadradillo: '9/9', valores: '10, 8' }, null])).toEqual([{ sistema: 'vaso', cuadradillo: null, valores: '8; 10', faltan: null }]);
		expect(limpiarMedidas('x')).toEqual([]);
	});
});

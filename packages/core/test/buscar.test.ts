import { describe, expect, it } from 'vitest';
import { buscarPedido, cifrar, cualEs, leerSitioDicho, medidaHablada } from '../src/buscar';
import { ordenDe, presumeDeApuntar } from '../src/jarvis';
import type { Medida } from '../src/medidas';

let n = 0;
const a = (nombre: string, medidas: Medida[] = [], alias: string | null = null, marca: string | null = null) => ({ id: ++n, nombre, medidas, alias, marca, categoria: null, referencia: null, estado: 'ok' });
const I = [
	a('Juego de vasos 1/4", 3/8" y 1/2"', [{ sistema: 'vaso', cuadradillo: '3/8', valores: '8-24' }, { sistema: 'vaso', cuadradillo: '1/2', valores: '19-32', faltan: '16-19' }]),
	a('Juego de vasos largos 1/4" 4–12 mm', [{ sistema: 'vaso', cuadradillo: '1/4', valores: '4-12' }]),
	a('Juego de llaves combinadas 8–22 mm', [{ sistema: 'llave', valores: '8-19; 21; 22', faltan: '20' }]),
	a('Juego brocas Bosch piedra', [{ sistema: 'broca', valores: '4; 5; 6; 8' }], 'brocas de widia'),
	a('Juego brocas Bosch HSS metal', [{ sistema: 'broca', valores: '6; 6,5; 7; 8' }]),
	a('Llave dinamométrica SHAHE 1/2" 10–340 Nm', [{ sistema: 'dinamometrica', cuadradillo: '1/2', valores: '10-340' }]),
	a('Llave dinamométrica Teng 1/4" 5-25 Nm', [{ sistema: 'dinamometrica', cuadradillo: '1/4', valores: '5-25' }]),
	a('Puntas Torx de 5 puntas (TS)', [{ sistema: 'torx_seguridad', valores: '27-50' }]),
	a('Maletín de puntas Torx'),
	a('Maletín de machos y terrajas'),
	a('Racores macho de freno M10x1'),
	a('Llave de filtro de aceite 68 mm', [{ sistema: 'filtro', valores: '68' }]),
	a('Polímetro'),
	a('Polímetro de bolsillo'),
	a('Cable 1,5 mm rojo'),
	a('Cinta americana'),
	a('Cúter de hoja ancha 18 mm'),
	a('Hojas de cúter 18 mm'),
	a('Juego de manómetros de aire acondicionado', [], 'A/C'),
	a('Aceite Motul 10W40')
];
const r = (q: string) => Object.fromEntries(Object.entries(buscarPedido(q, I)).filter(([, v]) => v.length).map(([k, v]) => [k, v.map((x: { articulo: { nombre: string } }) => x.articulo.nombre)])) as Record<string, string[]>;

describe('Buscar hablando', () => {
	it('pone en cifras lo que se dice de palabra', () => {
		expect(cifrar('dinamométrica de media pulgada')).toBe('dinamometrica de 1/2"');
		expect(cifrar('broca del seis y medio')).toBe('broca del 6,5');
		expect(cifrar('vaso de treinta y dos')).toBe('vaso de 32');
		expect(medidaHablada('vaso 17 1/2"')).toEqual({ sistemas: ['vaso'], v: 17, cuadradillo: '1/2' });
	});
	it('encuentra la medida dentro del juego', () => {
		expect(r('broca del seis y medio')).toEqual({ hay: ['Juego brocas Bosch HSS metal'] });
		expect(r('broca de widia del ocho')).toEqual({ hay: ['Juego brocas Bosch piedra'] });
		expect(r('vaso largo del 8')).toEqual({ hay: ['Juego de vasos largos 1/4" 4–12 mm'] });
		expect(r('llave de filtro de 68')).toEqual({ hay: ['Llave de filtro de aceite 68 mm'] });
		expect(r('la dinamométrica de media pulgada')).toEqual({ hay: ['Llave dinamométrica SHAHE 1/2" 10–340 Nm'] });
		expect(r('180 newton metro')).toEqual({ hay: ['Llave dinamométrica SHAHE 1/2" 10–340 Nm'] });
	});
	it('dice lo que falta y dónde mirar', () => {
		expect(r('vaso 17 de media pulgada')).toEqual({ falta: ['Juego de vasos 1/4", 3/8" y 1/2"'] });
		expect(r('llave del 20')).toEqual({ falta: ['Juego de llaves combinadas 8–22 mm'], parecido: ['Juego de vasos 1/4", 3/8" y 1/2"'] });
		expect(r('macho métrica 6')).toEqual({ quiza: ['Maletín de machos y terrajas'] });
		expect(r('torx 45')).toEqual({ quiza: ['Maletín de puntas Torx'], parecido: ['Puntas Torx de 5 puntas (TS)'] });
		expect(r('cable 2,5 rojo')).toEqual({ otraMedida: ['Cable 1,5 mm rojo'] });
	});
	it('no da gato por liebre', () => {
		expect(r('WD-40')).toEqual({});
		expect(r('cinta de carrocero')).toEqual({ parecido: ['Cinta americana'] });
		expect(r('martillo')).toEqual({});
		expect(r('filtro de aceite')).toEqual({ relacionado: ['Llave de filtro de aceite 68 mm'] });
	});
	it('el nombre tal cual, el apodo y el tamaño', () => {
		expect(r('juego de vasos 1/4", 3/8" y 1/2"').hay).toEqual(['Juego de vasos 1/4", 3/8" y 1/2"']);
		expect(r('manómetros de A/C').hay).toEqual(['Juego de manómetros de aire acondicionado']);
		expect(r('polímetro pequeño').hay).toHaveLength(2);
	});
	it('el apodo justo va primero y se dice', () => {
		const inv = [a('Maletín de calado de distribución'), a('Kit de pastillas de reglaje', [], 'calas; shims')];
		expect(buscarPedido('calas', inv).hay.map((x) => [x.articulo.nombre, x.nota])).toEqual([['Kit de pastillas de reglaje', 'aquí le llaman «calas»'], ['Maletín de calado de distribución', undefined]]);
	});
	it('sabe cuál es, o que hay que preguntar', () => {
		expect(cualEs('cúter', I).map((x) => x.nombre)).toEqual(['Cúter de hoja ancha 18 mm']);
		expect(cualEs('polímetro', I).map((x) => x.nombre)).toEqual(['Polímetro']);
		expect(cualEs('dinamométrica', I)).toHaveLength(2);
		expect(cualEs('taladro', I)).toHaveLength(0);
	});
});

describe('Sitios por su nombre', () => {
	const plano = {
		zonas: [{ id: 1, nombre: 'Z1' }, { id: 2, nombre: 'Altillo · electrónica' }],
		muebles: [
			{ id: 1, zonaId: 1, codigo: 'E1', nombre: 'Estantería metálica', tipo: 'estanteria' as const, niveles: 5 },
			{ id: 2, zonaId: 1, codigo: 'C1', nombre: 'Carro de herramientas Jomafa', tipo: 'carro' as const, niveles: 6 },
			{ id: 3, zonaId: 1, codigo: 'C2', nombre: 'Carro de herramientas con cofre', tipo: 'carro' as const, niveles: 9 },
			{ id: 4, zonaId: 2, codigo: 'MA2', nombre: 'Mesa auxiliar', tipo: 'banco' as const, niveles: 1 }
		],
		contenedores: [
			{ id: 10, muebleId: 1, nivel: 2, letra: 'A', nombre: 'Electricidad', tipo: 'cubo' as const },
			{ id: 11, muebleId: 1, nivel: 2, letra: 'B', nombre: 'Frenos', tipo: 'cubo' as const },
			{ id: 12, muebleId: 1, nivel: 4, letra: 'B', nombre: 'Lijas', tipo: 'cubo' as const }
		]
	};
	it('cajas, muebles y códigos', () => {
		expect(leerSitioDicho('el cubo de electricidad', plano)).toEqual({ muebleId: 1, nivel: 2, contenedorId: 10 });
		expect(leerSitioDicho('cubo de lijas de la E1', plano)).toEqual({ muebleId: 1, nivel: 4, contenedorId: 12 });
		expect(leerSitioDicho('E1 balda 2, cubo B', plano)).toEqual({ muebleId: 1, nivel: 2, contenedorId: 11 });
		expect(leerSitioDicho('la mesa del altillo', plano)).toEqual({ muebleId: 4, nivel: null, contenedorId: null });
		expect(leerSitioDicho('el carro Jomafa, cajón 3', plano)).toEqual({ muebleId: 2, nivel: 3, contenedorId: null });
		expect(leerSitioDicho('carro de herramientas Jomafa', { ...plano, contenedores: [...plano.contenedores, { id: 13, muebleId: 1, nivel: 4, letra: 'D', nombre: 'Mochila de herramienta', tipo: 'cubo' }] })).toEqual({ muebleId: 2, nivel: null, contenedorId: null });
		expect(leerSitioDicho('C1 cajón 3', plano)).toEqual({ muebleId: 2, nivel: 3, contenedorId: null });
		expect(leerSitioDicho('cubo B', plano)).toHaveProperty('varios');
		expect(leerSitioDicho('la luna', plano)).toBeNull();
	});
});

describe('Lo que se apunta', () => {
	it('un precio para todo no es el de cada cosa', () => {
		const cosas = [{ nombre: 'Cinta americana', cantidad: 2 }, { nombre: 'Cinta de carrocero' }];
		expect(ordenDe('apuntar_compra_hecha', { cosas, total: 8 }, [])).toMatchObject({ totalCent: 800, cosas: [{ importeCent: null }, { importeCent: null }] });
		expect(ordenDe('apuntar_compra_hecha', { cosas: [cosas[0]], total: 8 }, [])).toMatchObject({ cosas: [{ importeCent: 800 }] });
	});
	it('cantidades y estados', () => {
		expect(ordenDe('cambiar_cantidad', { que: 'cinta', quedan: 0 }, [])).toEqual({ clase: 'cantidad', que: 'cinta', quedan: 0, gastadas: null });
		expect(ordenDe('cambiar_cantidad', { que: 'cinta' }, [])).toHaveProperty('error');
		expect(ordenDe('cambiar_estado', { que: 'carraca', estado: 'rota' }, [])).toMatchObject({ estado: 'reparar' });
	});
	it('caza que presuma de apuntar', () => {
		for (const x of ['Anotado, el taladro se lo has dejado a Paco.', 'Vale, lo he apuntado.', 'Queda apuntado.', 'Hecho.', 'Ya está guardado.']) expect(presumeDeApuntar(x), x).toBe(true);
		for (const x of ['No hay nada apuntado.', 'No lo tienes apuntado. Lo más parecido es una carraca.', 'Está en el C1, cajón 2.', 'De eso no hay ninguno apuntado.', 'No está apuntado qué medidas trae.']) expect(presumeDeApuntar(x), x).toBe(false);
	});
});

describe('Roscas y viscosidades', () => {
	const T = ['Tornillos M6x40', 'Tornillos M6x20', 'Tornillos M8x40', 'Aceite Motul 5100 10W40', 'Aceite Castrol 15W-40', 'Cinta métrica 5 m'].map((x) => a(x));
	const hay = (q: string) => buscarPedido(q, T).hay.map((x) => x.articulo.nombre);
	it('da igual cómo lo diga', () => {
		for (const q of ['tornillos M6x40', 'tornillos de métrica 6 por 40', 'tornillos de métrica 6 de 40', 'tornillos métrica seis por cuarenta', 'tornillos eme seis por cuarenta', 'tornillos métrica 6 longitud 40']) expect(hay(q), q).toEqual(['Tornillos M6x40']);
		expect(hay('tornillos de métrica 6')).toEqual(['Tornillos M6x40', 'Tornillos M6x20']);
		for (const q of ['aceite 10W40', 'aceite 10W-40', 'aceite diez uve doble cuarenta', 'aceite diez cuarenta']) expect(hay(q), q).toEqual(['Aceite Motul 5100 10W40']);
		expect(hay('aceite quince cuarenta')).toEqual(['Aceite Castrol 15W-40']);
		expect(hay('la cinta métrica')).toEqual(['Cinta métrica 5 m']);
	});
});

import { describe, expect, it } from 'vitest';
import { mejorVoz } from '../src/jarvis';
import { ordenSencilla } from '../src/sencillo';

const v = (x: string) => {
	const o = ordenSencilla(x);
	return o && [o.herramienta, o.con];
};
describe('Las frases corrientes, sin IA', () => {
	it('buscar', () => {
		for (const [x, q] of [
			['¿Dónde está la dinamométrica?', 'dinamométrica'],
			['¿Tenemos cinta de carrocero?', 'cinta de carrocero'],
			['Oye Jarvis, ¿tenemos cinta de carrocero?', 'cinta de carrocero'],
			['¿Cuántos guantes me quedan?', 'guantes'],
			['¿Cuántas baterías DeWalt tengo?', 'baterías DeWalt'],
			['¿Qué herramientas de bici tengo?', 'bici'],
			['¿Qué herramientas DeWalt tengo?', 'DeWalt'],
			['¿Qué tengo de Facom?', 'Facom'],
			['¿Dónde están las cosas de frenos?', 'frenos'],
			['¿Tengo llave del 17?', 'llave del 17'],
			['Búscame el polímetro', 'polímetro'],
			['¿Queda cinta americana?', 'cinta americana'],
			['Oye, necesito la carraca Facom, ¿dónde la tengo?', 'carraca Facom'],
			['Torx 30, ¿dónde?', 'Torx 30'],
			['Torx 45, ¿tengo?', 'Torx 45'],
			['Llave de 13, que la necesito', 'Llave de 13'],
			['¿Con qué dinamométrica aprieto a 180 Nm?', '180 Nm'],
			['¿Cuántos metros de tubo de cobre me quedan?', 'tubo de cobre']
		])
			expect(v(x), x).toEqual(['buscar_inventario', { texto: q }]);
	});
	it('si no lo hay, «necesito» es para la compra', () => expect(ordenSencilla('Necesito un vaso E14')).toEqual({ herramienta: 'buscar_inventario', con: { texto: 'vaso E14' }, siLoHay: true }));
	it('sitios', () => {
		expect(v('¿Qué hay en el cajón 5 del C1?')).toEqual(['que_hay_en', { sitio: 'cajón 5 del C1' }]);
		expect(v('¿Qué tengo en el cubo de frenos?')).toEqual(['que_hay_en', { sitio: 'cubo de frenos' }]);
		expect(v('¿Dónde guardo los tacos del 6?')).toEqual(['donde_guardar', { cosa: 'tacos del 6' }]);
		expect(v('Tengo una llave de filtro en la mano, ¿dónde va?')).toEqual(['donde_guardar', { cosa: 'llave de filtro' }]);
		expect(v('¿Qué vasos me faltan?')).toEqual(['resumen_inventario', { medidas_de: 'vasos' }]);
		expect(v('¿Cuántas cosas tengo?')).toEqual(['resumen_inventario', {}]);
	});
	it('compras', () => {
		const c = (x: string) => ordenSencilla(x)?.con;
		expect(c('He comprado tacos del 6')).toEqual({ cosas: [{ nombre: 'Tacos del 6' }] });
		expect(c('Me he comprado una batería de DeWalt por 89,90 euros en Leroy Merlin')).toEqual({ cosas: [{ nombre: 'Batería de DeWalt', cantidad: 1, precio_total: 89.9 }], tienda: 'Leroy Merlin' });
		expect(c('He comprado un martillo por doce euros')).toEqual({ cosas: [{ nombre: 'Martillo', cantidad: 1, precio_total: 12 }] });
		expect(c('He comprado tres botes de limpiador de frenos a 4,50 € cada uno')).toEqual({ cosas: [{ nombre: 'Limpiador de frenos', cantidad: 3, precio_total: 13.5 }] });
		expect(c('Compré ayer dos rollos de cinta americana y una caja de guantes, ocho euros todo')).toEqual({ cosas: [{ nombre: 'Cinta americana', cantidad: 2 }, { nombre: 'Caja de guantes', cantidad: 1 }], total: 8 });
		expect(c('Me he comprado tres botes de limpiador de frenos a cuatro cincuenta cada uno')).toEqual({ cosas: [{ nombre: 'Limpiador de frenos', cantidad: 3, precio_total: 13.5 }] });
		expect(c('He comprado una caja de guantes de nitrilo, 100 unidades, 9,95')).toEqual({ cosas: [{ nombre: 'Caja de guantes de nitrilo', cantidad: 100, precio_total: 9.95 }] });
		expect(c('He comprado brocas por 5 euros y lijas por 3 euros')).toEqual({ cosas: [{ nombre: 'Brocas', precio_total: 5 }, { nombre: 'Lijas', precio_total: 3 }] });
		expect(c('He comprado una broca del seis y medio, treinta y dos euros')).toEqual({ cosas: [{ nombre: 'Broca del seis y medio', cantidad: 1, precio_total: 32 }] });
		expect(c('He comprado una amoladora y la he dejado en la cesta 2 del C3')).toEqual({ cosas: [{ nombre: 'Amoladora', cantidad: 1 }], sitio: 'la cesta 2 del C3' });
	});
	it('cantidades y estados', () => {
		expect(v('Queda un rollo de cinta americana')).toEqual(['cambiar_cantidad', { que: 'cinta americana', quedan: 1 }]);
		expect(v('Quedan 20 guantes')).toEqual(['cambiar_cantidad', { que: 'guantes', quedan: 20 }]);
		expect(v('He usado diez guantes')).toEqual(['cambiar_cantidad', { que: 'guantes', gastadas: 10 }]);
		expect(v('Se me ha roto la carraca Facom')).toEqual(['cambiar_estado', { que: 'carraca Facom', estado: 'rota' }]);
		expect(v('He gastado cinta americana, queda un rollo')).toEqual(['cambiar_cantidad', { que: 'cinta americana', quedan: 1 }]);
		expect(v('Ya ha aparecido el tronchacadenas')).toEqual(['cambiar_estado', { que: 'tronchacadenas', estado: 'bien' }]);
		expect(v('He tirado la escuadra')).toEqual(['cambiar_estado', { que: 'escuadra', estado: 'tirada' }]);
	});
	it('lo de los vehículos no es suyo', () => {
		for (const x of ['La Bandit tiene 45300 km', 'He gastado 40 euros en gasolina', 'He repostado 40 litros, 60 euros', '¿Qué le toca al Ibiza?', 'Hay que comprar bujías', 'Se ha roto', '¿Qué aceite lleva la Bandit?', '¿Quién eres?', '¿Qué tengo que comprar?', 'Necesito purgar los frenos, ¿qué tengo?', 'Necesito purgar los frenos', '¿Qué tareas tengo?', '¿Qué averías hay?']) expect(v(x), x).toBeNull();
	});
});

describe('La voz del aparato', () => {
	const v = (name: string, lang: string, localService = true) => ({ name, voiceURI: name, lang, localService });
	it('la buena de España, y nunca la de robot', () => {
		expect(mejorVoz([v('Paulina', 'es-MX'), v('Mónica', 'es-ES'), v('Mónica (mejorada)', 'es-ES')])?.name).toBe('Mónica (mejorada)');
		expect(mejorVoz([v('com.apple.voice.compact.es-ES.Monica', 'es-ES'), v('Jorge', 'es-ES')])?.name).toBe('Jorge');
		expect(mejorVoz([v('Spanish (Spain) espeak-ng', 'es-ES'), v('Google español', 'es-ES', false)])).toBeNull();
	});
});

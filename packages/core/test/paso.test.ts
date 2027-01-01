import { describe, expect, it } from 'vitest';
import { eventosAgenda } from '../src/agenda';
import { faltanEnFaena, type LineaFaena } from '../src/faenas';
import { dePaso, plazoMontar, sitioHabitual, sueleCaducar } from '../src/paso';

const HOY = '2027-01-10';
const a = (id: number, o: object = {}) => ({ id, paso: 'montar' as const, hasta: '2027-01-20', estado: 'ok', cantidad: 1, muebleId: 4, nivel: 1, zonaId: 1, contenedorId: null, ...o });

describe('de paso', () => {
	it('lo que antes se cumple, primero; lo gastado, lo dado de baja y lo del taller no salen', () => {
		const r = dePaso([a(1), a(2, { hasta: '2027-01-05' }), a(3, { cantidad: 0 }), a(4, { estado: 'baja' }), a(5, { paso: null }), a(6, { hasta: null })], HOY);
		expect(r.map((x) => [x.a.id, x.dias])).toEqual([[2, -5], [1, 10], [6, null]]);
	});
	it('una pieza espera hasta el día del trabajo; sin día (o ya pasado), un mes', () => {
		expect(plazoMontar(HOY, '2027-01-16')).toBe('2027-01-16');
		expect(plazoMontar(HOY)).toBe('2027-02-10');
		expect(plazoMontar(HOY, '2027-01-02')).toBe('2027-02-10');
	});
	it('propone el sitio donde más se dejan, sin mezclar motivos', () => {
		expect(sitioHabitual([a(1), a(2), a(3, { nivel: 3 }), a(4, { paso: 'casa', muebleId: 9 })], 'montar')).toMatchObject({ muebleId: 4, nivel: 1 });
		expect(sitioHabitual([a(1), a(3, { nivel: 3 })], 'montar')).toMatchObject({ nivel: 3 });
		expect(sitioHabitual([a(1, { muebleId: null, zonaId: null })], 'montar')).toBeNull();
	});
	it('pregunta la caducidad de lo que caduca', () => {
		for (const t of ['Silicona neutra', 'Líquido de frenos DOT 4', 'Espuma de poliuretano', 'Imprimación epoxi', 'Pilas AA']) expect(sueleCaducar(t), t).toBe(true);
		for (const t of ['Tacos Fischer 8 mm', 'Pistola', 'Batería 70 Ah', 'Chocolate']) expect(sueleCaducar(t), t).toBe(false);
	});
	it('los trabajos con día y lo de paso salen en la agenda, diciendo si falta algo', () => {
		const l = (o: Partial<LineaFaena>): LineaFaena => ({ clase: 'recambio', texto: 'x', articuloId: null, detalle: null, sacada: false, vuelta: false, ...o });
		const faltan = faltanEnFaena([l({}), l({ articuloId: 3 }), l({ aMano: true })]);
		const base = { hoy: HOY, alertas: [], importesPapel: new Map(), planes: [], tareasLocal: [], recurrentes: [] };
		const ev = eventosAgenda({
			...base,
			faenas: [{ id: 7, titulo: 'Batería', vehiculo: 'Ibiza', fecha: '2027-01-16', faltan }, { id: 8, titulo: 'Sin día', vehiculo: null, fecha: null, faltan: 0 }],
			paso: [{ id: 2, nombre: 'Caja de ropa', contexto: 'Se va a casa', hasta: '2027-01-05' }]
		});
		expect(ev.map((e) => [e.tipo, e.contexto, e.nivel])).toEqual([['paso', 'Se va a casa', 'vencido'], ['trabajo', 'Ibiza · falta 1 cosa', 'pronto']]);
	});
});

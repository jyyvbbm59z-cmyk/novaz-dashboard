import { describe, expect, it } from 'vitest';
import { enMarcha, estadoBasura } from '../src/cierre';
import type { LineaFaena } from '../src/faenas';

const HOY = '2027-01-10';
const l = (o: Partial<LineaFaena> = {}): LineaFaena => ({ clase: 'herramienta', texto: 'x', articuloId: 1, detalle: null, sacada: false, vuelta: false, ...o });
const f = (o: object = {}) => ({ cerrada: null, fecha: null, falta: null, noArrancar: false, lineas: [l()], ...o });

describe('cierre', () => {
	it('en marcha: se ha sacado algo, toca hoy o se dejó a medias', () => {
		expect(enMarcha(f(), HOY)).toBe(false);
		expect(enMarcha(f({ fecha: '2027-01-16' }), HOY)).toBe(false);
		for (const o of [{ fecha: HOY }, { falta: 'Purgar' }, { noArrancar: true }, { lineas: [l({ sacada: true, vuelta: true })] }]) expect(enMarcha(f(o), HOY), JSON.stringify(o)).toBe(true);
		expect(enMarcha(f({ cerrada: HOY, falta: 'Purgar' }), HOY)).toBe(false);
	});
	it('la basura cuenta desde la última vez que salió', () => {
		const c = [{ fecha: '2027-01-02', basura: true }, { fecha: '2027-01-08', basura: false }];
		expect(estadoBasura(c, HOY, 7)).toEqual({ dias: 8, toca: true });
		expect(estadoBasura([...c, { fecha: '2027-01-09', basura: true }], HOY, 7)).toEqual({ dias: 1, toca: false });
	});
	it('si nunca ha salido, desde el primer cierre; sin cierres no se inventa nada', () => {
		expect(estadoBasura([{ fecha: '2027-01-01', basura: false }, { fecha: '2027-01-09', basura: false }], HOY, 7)).toEqual({ dias: 9, toca: true });
		expect(estadoBasura([], HOY, 7)).toEqual({ dias: null, toca: false });
	});
});

import { describe, expect, it } from 'vitest';
import { proponerLinea } from '../src/compra';
import { permisoDeRuta } from '../src/permisos';
import { destinosCompras, lineasDePdf, normalizarCompras, notasCompra, pedidoDeNotas, trocearTexto, type GastoApuntado } from '../src/ticket';

const HOY = '2026-12-31';
const CATS = ['Herramientas', 'Combustible', 'Consumibles'];
const leida = (x: Record<string, unknown>) => normalizarCompras({ compras: [x] }, HOY, CATS)[0];

describe('varias compras en un documento', () => {
	it('saca una por pedido y deja fuera las anuladas y las vacías', () => {
		const xs = normalizarCompras(
			{
				compras: [
					{ comercio: 'Amazon', fecha: '3 de noviembre de 2026', total: '23,99', pedido: '404-1', categoria: 'herramientas', lineas: [{ descripcion: 'Llave dinamométrica', importe: 23.99, tipo: 'herramienta' }] },
					{ comercio: 'Amazon', fecha: '2026-11-05', total: 10, pedido: '404-2', anulada: true, lineas: [] },
					{ comercio: 'Amazon', lineas: [] }
				]
			},
			HOY,
			CATS
		);
		expect(xs).toHaveLength(1);
		expect(xs[0]).toMatchObject({ fecha: '2026-11-03', importeCent: 2399, pedido: '404-1', categoria: 'Herramientas', moneda: null, lineas: [{ tipo: 'herramienta', importeCent: 2399 }] });
	});

	it('entiende un ticket suelto sin la lista', () => {
		expect(normalizarCompras('{"total": 5, "comercio": "Bazar", "lineas": []}', HOY)).toHaveLength(1);
		expect(normalizarCompras('nada', HOY)).toEqual([]);
	});

	it('junta el pedido partido entre dos trozos, pero no dos facturas del mismo pedido', () => {
		const a = { comercio: 'Amazon', pedido: '404-1', lineas: [{ descripcion: 'Lija' }] };
		const [junto, ...mas] = normalizarCompras({ compras: [a, { ...a, total: 12, fecha: '2026-11-03', lineas: [{ descripcion: 'Taco' }] }] }, HOY);
		expect(mas).toEqual([]);
		expect(junto).toMatchObject({ importeCent: 1200, fecha: '2026-11-03' });
		expect(junto.lineas.map((l) => l.descripcion)).toEqual(['Lija', 'Taco']);
		expect(normalizarCompras({ compras: [{ ...a, total: 12 }, { ...a, total: 30 }] }, HOY)).toHaveLength(2);
	});

	it('en otra moneda no da el importe por bueno; una categoría inventada, tampoco', () => {
		expect(leida({ comercio: 'AliExpress', total: 20, moneda: 'USD', fecha: '2026-11-03', categoria: 'Juguetes', lineas: [{ descripcion: 'Relé', importe: 20 }] })).toMatchObject({ importeCent: null, moneda: 'USD', categoria: null, lineas: [{ importeCent: null }] });
	});

	it('el pedido queda en las notas y se vuelve a leer', () => {
		const c = leida({ comercio: 'Amazon', total: 5, fecha: '2026-11-03', pedido: '404-1234567-1', lineas: [] });
		expect(pedidoDeNotas(notasCompra(c))).toBe('404-1234567-1');
		expect(pedidoDeNotas('Sin nada')).toBeNull();
	});
});

describe('qué hacer con cada compra', () => {
	const g = (x: Partial<GastoApuntado>): GastoApuntado => ({ id: 1, fecha: '2026-11-03', importeCent: 2399, proveedor: 'Amazon', concepto: 'Llave', pedido: null, conTicket: false, ...x });
	const c = (x = {}) => ({ importeCent: 2399, fecha: '2026-11-03', proveedor: 'Amazon', pedido: null, combustible: false, ...x });

	it('al gasto sin ticket se lo adjunta; al que lo tiene, no lo repite', () => {
		expect(destinosCompras([c()], [g({ fecha: '2026-11-10' })])).toEqual([{ que: 'adjuntar', gastoId: 1 }]);
		expect(destinosCompras([c()], [g({ conTicket: true })])).toEqual([{ que: 'apuntada', gastoId: 1 }]);
		expect(destinosCompras([c()], [g({ conTicket: true, fecha: '2026-11-10' })])).toEqual([{ que: 'nuevo' }]);
		expect(destinosCompras([c()], [g({ importeCent: 2400 })])).toEqual([{ que: 'nuevo' }]);
	});

	it('apuntado sin tienda, hasta diez días; con otra tienda, solo si es casi el mismo día', () => {
		expect(destinosCompras([c()], [g({ proveedor: null, fecha: '2026-11-10' })])[0].que).toBe('adjuntar');
		expect(destinosCompras([c()], [g({ proveedor: null, fecha: '2026-11-20' })])[0].que).toBe('nuevo');
		expect(destinosCompras([c()], [g({ proveedor: 'Norauto', fecha: '2026-11-04' })])[0].que).toBe('adjuntar');
		expect(destinosCompras([c()], [g({ proveedor: 'Norauto', fecha: '2026-11-06' })])[0].que).toBe('nuevo');
	});

	it('llenar el depósito con lo mismo otra semana es otro gasto', () => {
		expect(destinosCompras([c({ combustible: true, proveedor: 'Repsol' })], [g({ proveedor: 'Repsol', fecha: '2026-11-09' })])[0].que).toBe('nuevo');
	});

	it('manda el número de pedido', () => {
		expect(destinosCompras([c({ pedido: '404-1' })], [g({ pedido: '404 1', conTicket: true, fecha: '2026-12-20' })])[0].que).toBe('apuntada');
		expect(destinosCompras([c({ pedido: '404-1' })], [g({ pedido: '404-2' })])[0].que).toBe('nuevo');
	});

	it('la misma foto dos veces es una sola compra; un gasto no vale para dos', () => {
		expect(destinosCompras([c(), c()], [])).toEqual([{ que: 'nuevo' }, { que: 'repetida', de: 0 }]);
		expect(destinosCompras([c({ pedido: 'A' }), c({ pedido: 'B' })], [g({})]).map((d) => d.que)).toEqual(['adjuntar', 'nuevo']);
	});
});

describe('líneas al inventario', () => {
	const llave = { id: 7, tipo: 'herramienta' as const, nombre: 'Llave dinamométrica', marca: 'Facom', categoria: 'Llaves', muebleId: 3, nivel: 1, zonaId: null, contenedorId: null, creado: '2026-10-11 10:00:00' };
	it('lo comprado antes de darlo de alta es lo que ya está; lo de después, otra más', () => {
		expect(proponerLinea('Llave dinamométrica Facom', '2026-09-01', [llave])).toMatchObject({ articuloId: 7, guardar: true, yaContada: true });
		expect(proponerLinea('Llave dinamométrica Facom', '2026-12-01', [llave])).toMatchObject({ articuloId: 7, guardar: true, yaContada: false });
	});
	it('si hay algo muy parecido, pregunta en vez de duplicar la ficha', () => {
		const alicate = { ...llave, id: 8, nombre: 'Alicates de corte diagonal', marca: null, alias: 'cortahilos' };
		expect(proponerLinea('Alicates de corte diagonal Knipex 160', '2026-12-01', [llave, alicate], 'herramienta')).toMatchObject({ articuloId: null, guardar: false, dudosa: true, parecidas: [8] });
	});
	it('lo que no se conoce y no es herramienta se queda en gasto', () => {
		expect(proponerLinea('Alicates de corte', '2026-12-01', [llave], 'herramienta')).toMatchObject({ articuloId: null, guardar: true });
		expect(proponerLinea('Gastos de envío', '2026-12-01', [llave], 'otro').guardar).toBe(false);
		expect(proponerLinea('Gastos de envío', '2026-12-01', [llave]).guardar).toBe(false);
		expect(proponerLinea('Aceite 10W40', '2026-12-01', [llave])).toMatchObject({ articuloId: null, guardar: false });
	});
});

describe('texto de los documentos', () => {
	it('parte el historial entre pedidos', () => {
		const uno = `Pedido realizado 3 de noviembre\n${'x'.repeat(300)}`;
		const trozos = trocearTexto([uno, uno, uno].join('\n'), 800);
		expect(trozos.length).toBe(2);
		expect(trozos.every((t) => t.startsWith('Pedido realizado'))).toBe(true);
		expect(trocearTexto('corto')).toEqual(['corto']);
		expect(trocearTexto('y'.repeat(25), 10).join('')).toBe('y'.repeat(25));
	});
	it('recompone las líneas del PDF por su posición', () => {
		expect(
			lineasDePdf([
				{ texto: '12,50 €', x: 200, y: 700, ancho: 30 },
				{ texto: 'Lija', x: 10, y: 701, ancho: 20 },
				{ texto: 'P400', x: 33, y: 700, ancho: 20 },
				{ texto: 'Factura', x: 10, y: 750, ancho: 40 }
			])
		).toBe('Factura\nLija P400 | 12,50 €');
	});
});

it('leer compras pide el permiso de dinero', () => expect(permisoDeRuta('/api/leer-compras')).toBe('dinero'));

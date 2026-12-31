// Una compra leída, tal y como se revisa en la bandeja de tickets.
import { eurosInput, notasCompra, parsearEuros, proponerLinea, type CompraLeida, type LineaPropuesta } from '@novaz/core';

export type ArticuloBandeja = Parameters<typeof proponerLinea>[2][number] & { codigo: string | null };
export interface LineaBandeja extends LineaPropuesta {
	nombre: string;
	cantidad: number;
	importeCent: number | null;
}
export interface Propuesta {
	clave: number;
	/** Documento del que sale. */
	doc: number;
	tienda: string;
	fecha: string;
	total: string;
	concepto: string;
	categoriaId: string;
	vehiculoId: string;
	pedido: string | null;
	moneda: string | null;
	ivaPct: number | null;
	combustible: boolean;
	litros: string;
	precioLitro: number | null;
	km: string;
	lleno: boolean;
	lineas: LineaBandeja[];
	notas: string;
	/** Lo que has elegido tú, si no es lo que propone la app. */
	elegido: 'nuevo' | 'saltar' | null;
	estado: 'lista' | 'guardando' | 'hecha' | 'sin_archivo';
	movimientoId: number | null;
}

let siguiente = 0;
export function propuestaDe(c: CompraLeida | null, doc: number, articulos: ArticuloBandeja[], categorias: { id: number; nombre: string }[]): Propuesta {
	return {
		clave: ++siguiente,
		doc,
		tienda: c?.proveedor ?? '',
		fecha: c?.fecha ?? '',
		total: eurosInput(c?.importeCent),
		concepto: c?.concepto ?? '',
		categoriaId: String(categorias.find((k) => k.nombre === c?.categoria)?.id ?? ''),
		vehiculoId: '',
		pedido: c?.pedido ?? null,
		moneda: c?.moneda ?? null,
		ivaPct: c?.ivaPct ?? null,
		combustible: c?.combustible ?? false,
		litros: c?.litros?.toLocaleString('es-ES', { useGrouping: false }) ?? '',
		precioLitro: c?.precioLitro ?? null,
		km: '',
		lleno: true,
		lineas: c?.combustible ? [] : (c?.lineas ?? []).map((l) => ({ ...proponerLinea(l.descripcion, c!.fecha, articulos, l.tipo), nombre: l.descripcion, cantidad: l.cantidad ?? 1, importeCent: l.importeCent })),
		notas: c && (c.lineas.length || c.pedido || c.combustible) ? notasCompra(c) : '',
		elegido: null,
		estado: 'lista',
		movimientoId: null
	};
}

/** Qué le falta para poder apuntarla (null = nada). */
export function falta(p: Propuesta): string | null {
	if (!parsearEuros(p.total)) return p.moneda ? `Venía en ${p.moneda}: pon lo que te cobraron en euros` : 'Falta el total';
	if (!p.fecha) return 'Falta la fecha';
	if (!p.concepto.trim() && !p.tienda.trim() && !p.lineas.length) return 'Falta decir qué es';
	return null;
}

/** Los campos que espera el servidor. `gastoId`: el gasto ya estaba apuntado y solo se completa. */
export function camposDe(p: Propuesta, pago: string, conInventario: boolean, gastoId: number | null): Record<string, string | number> {
	const concepto = p.concepto.trim() || (p.lineas.length ? '' : `Compra en ${p.tienda.trim()}`);
	const comunes = { fecha: p.fecha, pago, ...(p.notas ? { notas: p.notas } : {}), ...(p.vehiculoId ? { vehiculoId: p.vehiculoId } : {}) };
	if (p.combustible && p.vehiculoId && p.litros && !gastoId)
		return { ...comunes, importe: p.total, litros: p.litros, ...(p.tienda ? { gasolinera: p.tienda } : {}), ...(p.km ? { km: p.km } : {}), ...(p.lleno ? { lleno: 'on' } : {}) };
	const cosas = p.lineas.length
		? p.lineas.map(({ nombre, cantidad, importeCent, tipo, marca, categoria, articuloId, guardar, yaContada, sitio }) => ({ nombre, cantidad, importeCent, tipo, marca, categoria, articuloId: guardar ? articuloId : null, guardar: guardar && conInventario, yaContada: yaContada || gastoId != null, sitio }))
		: [{ nombre: concepto || 'Compra', cantidad: 1, importeCent: null, guardar: false }];
	return {
		...comunes,
		cosas: JSON.stringify(cosas),
		total: p.total,
		...(concepto ? { concepto } : {}),
		...(p.tienda.trim() ? { proveedor: p.tienda.trim() } : {}),
		...(p.categoriaId ? { categoriaId: p.categoriaId } : {}),
		...(p.ivaPct != null ? { ivaPct: p.ivaPct } : {}),
		...(p.pedido ? { pedido: p.pedido } : {}),
		...(gastoId ? { gastoId } : {})
	};
}

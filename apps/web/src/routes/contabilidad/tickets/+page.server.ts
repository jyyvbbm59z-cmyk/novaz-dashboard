import { describirUbicacion, pedidoDeNotas, type GastoApuntado } from '@novaz/core';
import * as s from '@novaz/core/schema';
import { and, desc, eq } from 'drizzle-orm';
import { accion, ErrorFormulario, leer } from '$lib/server/form';
import { cargarInventario, registrarCompra } from '$lib/server/inventario';
import { guardarRepostaje } from '$lib/server/repostajes';
import { cargarPlano } from '$lib/server/ubicaciones';
import { veVehiculo } from '$lib/server/usuarios';

export const load = async ({ locals }) => {
	const { db } = locals;
	const conInventario = locals.permisos.includes('inventario');
	const [movs, tickets, inventario, plano] = await Promise.all([
		db
			.select({ id: s.movimientos.id, fecha: s.movimientos.fecha, importeCent: s.movimientos.importeCent, proveedor: s.movimientos.proveedor, concepto: s.movimientos.concepto, notas: s.movimientos.notas })
			.from(s.movimientos)
			.where(eq(s.movimientos.tipo, 'gasto'))
			.orderBy(desc(s.movimientos.fecha))
			.limit(3000),
		db.selectDistinct({ id: s.adjuntos.entidadId }).from(s.adjuntos).where(eq(s.adjuntos.entidad, 'movimiento')),
		conInventario ? cargarInventario(db) : [],
		conInventario ? cargarPlano(db) : null
	]);
	const con = new Set(tickets.map((t) => t.id));
	return {
		conInventario,
		gastos: movs.map(({ notas, ...m }): GastoApuntado => ({ ...m, pedido: pedidoDeNotas(notas), conTicket: con.has(m.id) })),
		articulos: inventario
			.filter((a) => a.estado !== 'baja')
			.map(({ id, tipo, nombre, marca, categoria, alias, muebleId, nivel, zonaId, contenedorId, creado, ...a }) => ({
				id, tipo, nombre, marca, categoria, alias, muebleId, nivel, zonaId, contenedorId, creado,
				codigo: plano ? describirUbicacion({ zonaId, muebleId, nivel, contenedorId, ubicacion: a.ubicacion }, plano.zonas, plano.muebles, plano.contenedores).codigo : null
			}))
	};
};

export const actions = {
	/** Una compra nueva: el gasto (o el repostaje) y lo que vaya al inventario. */
	guardar: accion(async ({ request, locals }) => {
		const fd = await request.formData();
		const f = leer(fd);
		const vehiculoId = f.idOpcional('vehiculoId');
		if (vehiculoId && f.decimal('litros')) {
			if (!veVehiculo(locals.yo, vehiculoId)) throw new ErrorFormulario('Ese vehículo no existe');
			const { movimientoId } = await guardarRepostaje(locals, fd);
			return { movimientoId };
		}
		const { movimientoId } = await registrarCompra(locals, fd, { soloGasto: !locals.permisos.includes('inventario') });
		if (!movimientoId) throw new ErrorFormulario('Falta el importe');
		return { movimientoId };
	}),
	/** El gasto ya estaba: se completa con lo que dice el ticket, sin tocar lo que ya tenía escrito. */
	completar: accion(async ({ request, locals }) => {
		const fd = await request.formData();
		const f = leer(fd);
		const id = f.id('gastoId');
		const g = await locals.db.select().from(s.movimientos).where(and(eq(s.movimientos.id, id), eq(s.movimientos.tipo, 'gasto'))).get();
		if (!g) throw new ErrorFormulario('Ese gasto ya no está');
		const pedido = f.texto('pedido');
		const notas = g.notas ? (pedido && !pedidoDeNotas(g.notas) ? `${g.notas}\nPedido: ${pedido}` : g.notas) : f.texto('notas');
		await registrarCompra(locals, fd, { gastoId: id, soloGasto: !locals.permisos.includes('inventario') });
		await locals.db.update(s.movimientos).set({ notas, proveedor: g.proveedor ?? f.texto('proveedor'), categoriaId: g.categoriaId ?? f.idOpcional('categoriaId') }).where(eq(s.movimientos.id, id));
		return { movimientoId: id };
	})
};

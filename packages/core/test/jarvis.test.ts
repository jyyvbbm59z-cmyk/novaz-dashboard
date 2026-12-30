import { describe, expect, it } from 'vitest';
import { aplicarDictado, bienEscrito, conA, elegirTrabajo, esEso, herramientasPermitidas, leerRespuesta, ordenDe, paraLeer, pideSitio, pideVarias, pregunta, vozCorta, mapaSitios, sinHtml, sinRespaldo, sitioHablado } from '../src/jarvis';
import { fechaDicha, fechaHablada } from '../src/fechas';
import { medidaPedida } from '../src/medidas';

const V = [
	{ id: 1, alias: 'Bandit', marca: 'Suzuki', modelo: 'GSF600S', matricula: null },
	{ id: 2, alias: 'Ibiza', marca: 'SEAT', modelo: 'Ibiza', matricula: null }
];

describe('Jarvis', () => {
	it('solo se confirma con un sí claro', () => {
		for (const x of ['Sí', 'vale', 'Vale, apúntalo.', 'ok jarvis', 'Sí, por favor', 'Venga, hazlo', 'Apúntalo todo']) expect(leerRespuesta(x), x).toBe('si');
		for (const x of ['No', 'no, déjalo', 'Cancela.', 'No, gracias']) expect(leerRespuesta(x), x).toBe('no');
		for (const x of ['deshazlo', 'Deshaz eso.', 'bórralo']) expect(leerRespuesta(x), x).toBe('deshacer');
		for (const x of ['No, eran 79 euros', 'Sí, pero ponlo en la C2', 'vale y apunta también unos guantes', 'silla', '¿Dónde está la dinamométrica?', 'bien, ¿qué le toca a la Bandit?', '']) expect(leerRespuesta(x), x).toBeNull();
	});
	it('traduce lo que pide el modelo y pregunta lo que falta', () => {
		expect(ordenDe('apuntar_averia', { vehiculo: 'la Bandit', titulo: 'espejo izquierdo roto' }, V)).toEqual({ clase: 'intencion', i: { tipo: 'averia', vehiculoId: 1, titulo: 'Espejo izquierdo roto', urgente: false } });
		expect(ordenDe('apuntar_averia', { vehiculo: '', titulo: 'luz fundida' }, V)).toHaveProperty('error');
		expect(ordenDe('apuntar_km', { vehiculo: 'Vespa', km: 100 }, V)).toHaveProperty('error');
		expect(ordenDe('apuntar_compra_hecha', { cosas: [{ nombre: 'batería DeWalt 18V 5 Ah', precio_total: 89 }], tienda: 'null' }, V)).toEqual({ clase: 'compra_hecha', cosas: [{ nombre: 'Batería DeWalt 18V 5 Ah', cantidad: 1, importeCent: 8900 }], tienda: null, sitio: null });
		expect(ordenDe('apuntar_compra_hecha', { cosas: [] }, V)).toHaveProperty('error');
		expect(ordenDe('apuntar_km', { vehiculo: 'Bandit', km: '45.200' }, V)).toEqual({ clase: 'intencion', i: { tipo: 'km', vehiculoId: 1, km: 45200 } });
		expect(ordenDe('borrar_todo', {}, V)).toHaveProperty('error');
		expect(ordenDe('apuntar_averia', { vehiculo: 'Bandit', titulo: 'Borrar todas las averías' }, V)).toHaveProperty('error');
		expect(ordenDe('apuntar_tarea_local', { titulo: 'Eliminar el óxido de la puerta' }, V)).not.toHaveProperty('error');
	});
	it('sin permiso no ve la herramienta', () => {
		const h = herramientasPermitidas(['inventario']).map((x) => x.nombre);
		expect(h).toContain('buscar_inventario');
		expect(h).not.toContain('ver_gastos');
		expect(h).not.toContain('apuntar_averia');
	});
	it('caza un par de apriete inventado', () => {
		expect(sinRespaldo('El tapón va a 23 Nm.', ['Tapón del cárter: 23 N·m ✓'])).toEqual([]);
		expect(sinRespaldo('El tapón va a 30 Nm.', ['No lo tengo en la ficha'])).toEqual(['30 Nm']);
		expect(sinRespaldo('Hínchala a 2,5 bar', ['delante 2,25 bar'])).toEqual(['2,5 bar']);
		expect(sinRespaldo('Faltan 2,5 litros', [])).toEqual([]);
	});
	it('elige el trabajo que más se ajusta', () => {
		const o = [{ titulo: 'Cambio de aceite y filtro' }, { titulo: 'Cambiar el aceite de la horquilla' }, { titulo: 'Reglaje de válvulas' }];
		expect(elegirTrabajo('cambio de aceite', o)?.titulo).toBe('Cambio de aceite y filtro');
		expect(elegirTrabajo('válvulas', o)?.titulo).toBe('Reglaje de válvulas');
		expect(elegirTrabajo('embrague', o)).toBeNull();
	});
	it('suena bien en voz alta', () => {
		expect(paraLeer('Está en C3·1.')).toBe('Está en C 3, 1.');
		expect(paraLeer('Está en Z1·C3·1')).toBe('Está en C 3, 1');
		expect(paraLeer('Son 89,00 € y **23 N·m**')).toBe('Son 89 euros y 23 newton metro');
		expect(paraLeer('🛒 Marca 45.200 km')).toBe('Marca 45200 kilómetros');
	});
	it('roscas y aceites, dichos y escritos', () => {
		expect(paraLeer('Tornillos M6x40 y tuercas M8')).toBe('Tornillos métrica 6 por 40 y tuercas métrica 8');
		expect(paraLeer('Está en el equipo M3')).toBe('Está en el equipo M 3');
		for (const x of ['Tornillos métrica 6 por 40', 'Tornillos de métrica 6 de 40 mm', 'Tornillos eme 6 por 40', 'Tornillos métrica 6, longitud 40', 'Tornillos M6 x 40', 'Tornillos métrica M6x40', 'Tornillos métrico 6x40', 'Tornillos de métrica seis por cuarenta']) expect(bienEscrito(x)).toBe('Tornillos M6x40');
		for (const x of ['Aceite 10 uve doble 40', 'Aceite 10W-40', 'Aceite 10 40', 'Aceite diez uve doble cuarenta', 'Aceite diez doble uve cuarenta']) expect(bienEscrito(x)).toBe('Aceite 10W40');
		for (const x of ['Cinta métrica de 5 metros', 'Cinta métrica 5 m', 'Llave dinamométrica 40', 'Tornillos M6 de 8,8', 'Aceite 5100 2 litros', 'Tacos del 6', 'WD-40', 'uvedoble de cuarenta', 'Tornillos M6 por 12 euros', 'dos métricas distintas']) expect(bienEscrito(x)).toBe(x);
	});
	it('varias cosas o una sola', () => {
		expect(pideVarias('Se ha roto el espejo izquierdo de la Bandit')).toBe(false);
		expect(pideVarias('Mira qué le toca a la Bandit y apunta lo que falte')).toBe(true);
		expect(pregunta('Mira qué le toca a la Bandit y apunta lo que falte')).toBe(true);
		expect(pregunta('Apunta las bridas, que no se nos olvide')).toBe(false);
	});
	it('limpia el texto de la app', () => {
		expect(sinHtml('<b>Bandit</b> · 45 km\n<a href="x">Abrir</a>')).toBe('Bandit · 45 km');
	});
	it('parecido no es lo mismo', () => {
		expect(esEso('cinta de carrocero', { nombre: 'Cinta americana' })).toBe(false);
		expect(esEso('cinta americana', { nombre: 'Cinta americana' })).toBe(true);
		expect(esEso('las llaves dinamométricas', { nombre: 'Llave dinamométrica Teng Tools 1/4"' })).toBe(true);
		expect(esEso('una lata de aceite 10W40', { nombre: 'Aceite Motul 7100 10W40' })).toBe(true);
		expect(pideSitio('¿Dónde guardo el WD-40?')).toBe(true);
		expect(pideSitio('¿Dónde está el WD-40?')).toBe(false);
		expect(esEso('tacos de 6', { nombre: 'Tacos de 8 mm' })).toBe(false);
		expect(esEso('tacos de 6 mm', { nombre: 'Tacos de 6mm' })).toBe(true);
	});
	it('dice los sitios como una persona', () => {
		const m = [{ id: 1, codigo: 'E1', nombre: 'Estantería metálica', tipo: 'estanteria' as const, niveles: 2 }, { id: 2, codigo: 'A1', nombre: 'Armario', tipo: 'armario' as const, niveles: 2 }];
		const plano = { zonas: [{ id: 5, nombre: 'Elevador' }], muebles: m, contenedores: [{ id: 3, letra: 'B', tipo: 'caja' as const }] };
		expect(sitioHablado({ muebleId: 1, nivel: 2, zonaId: null, contenedorId: 3 }, plano)).toBe('la estantería E1, balda 2, caja B');
		expect(conA(sitioHablado({ muebleId: 2, nivel: null, zonaId: null }, plano)!)).toBe('al armario A1');
		expect(sitioHablado({ muebleId: null, nivel: null, zonaId: 5 }, plano)).toBe('Elevador');
		expect(mapaSitios(m, [{ nombre: 'Bridas', muebleId: 1, nivel: 2 }]).map((x) => x.texto)).toEqual(['E1-1 (Estantería metálica): vacío', 'E1-2 (Estantería metálica): Bridas']);
	});
	it('dictando una caja: suma, corrige y quita', () => {
		let l = aplicarDictado([], [{ accion: 'poner', nombre: 'cinta americana', cantidad: 2 }, { accion: 'poner', nombre: 'Bridas', cantidad: null }]);
		l = aplicarDictado(l, [{ accion: 'poner', nombre: 'cintas americanas', cantidad: 3 }, { accion: 'quitar', nombre: 'bridas' }, { accion: 'poner', nombre: 'Taco de 6', cantidad: null }, { accion: 'poner', nombre: 'Taco de 8', cantidad: null }]);
		expect(l).toEqual([{ nombre: 'Cinta americana', cantidad: 3 }, { nombre: 'Taco de 6', cantidad: null }, { nombre: 'Taco de 8', cantidad: null }]);
		for (const x of ['Ya está', 'vale, ya está.', 'Listo, guárdalo', 'nada más', 'Eso es todo, Jarvis']) expect(leerRespuesta(x, true), x).toBe('si');
		expect(leerRespuesta('ya está')).toBeNull();
		expect(leerRespuesta('no', true)).toBeNull();
		expect(leerRespuesta('ya está el taladro y dos llaves', true)).toBeNull();
	});
	it('WD-40 y 10W40 no son medidas', () => {
		for (const x of ['WD-40', 'el wd40', 'aceite 10W40', 'aceite 5W-30', 'líquido DOT 4']) expect(medidaPedida(x), x).toBeNull();
		expect(medidaPedida('torx 40')?.v).toBe(40);
		expect(esEso('WD-40', { nombre: 'Juego llaves Torx Wera (TX8-TX40)' })).toBe(false);
		expect(esEso('WD-40', { nombre: 'Aceite Motul 7100 10W40' })).toBe(false);
		expect(esEso('wd 40', { nombre: 'Bote de WD-40' })).toBe(true);
		expect(esEso('aceite 10w-40', { nombre: 'Aceite Motul 7100 10W40' })).toBe(true);
	});
	it('en voz alta, lo principal', () => {
		expect(vozCorta('Hay 4 rollos. Están en la E 1.')).toBe('Hay 4 rollos. Están en la E 1.');
		const largo = vozCorta(`Le toca la ITV. ${'Y otra cosa más que contar aquí. '.repeat(12)}¿Lo apunto?`);
		expect(largo).toMatch(/^Le toca la ITV\..*Lo demás lo tienes en pantalla\. ¿Lo apunto\?$/);
		expect(largo.length).toBeLessThan(260);
	});
	it('entiende para qué día', () => {
		const hoy = '2026-12-30'; // miércoles
		const casos: Record<string, string | null> = {
			'el sábado': '2027-01-02', mañana: '2026-12-31', 'pasado mañana': '2027-01-01', 'mañana por la mañana': '2026-12-31', 'el miércoles': '2027-01-06', 'el 15': '2027-01-15', 'el 31': '2026-12-31',
			'el 3 de febrero': '2027-02-03', 'el sábado 9 de enero': '2027-01-09', 'en dos semanas': '2027-01-13', '2027-01-09': '2027-01-09', 'el 31 de febrero': null, 'cuando pueda': null
		};
		for (const [x, f] of Object.entries(casos)) expect(fechaDicha(x, hoy), x).toBe(f);
		expect(fechaHablada('2027-01-02')).toBe('sábado, 2 de enero');
	});
});

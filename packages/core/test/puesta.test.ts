import { describe, expect, it } from 'vitest';
import { esDeZona, leerListaTareas, resumenPuesta, siguienteMarca, sitiosDeMueble, textoZona } from '../src/puesta';

const zonas = [
	{ id: 1, codigo: 'EN', nombre: 'Entrada', color: '#000' },
	{ id: 2, codigo: 'BA', nombre: 'Baño', color: '#000' }
];
const muebles = [
	{ id: 10, zonaId: 1, codigo: 'C1', nombre: 'Cajonera', tipo: 'cajonera' as const, niveles: 3 },
	{ id: 11, zonaId: 1, codigo: 'P1', nombre: 'Panel', tipo: 'panel' as const, niveles: 4 },
	{ id: 12, zonaId: 1, codigo: 'M1', nombre: 'Compresor', tipo: 'equipo' as const, niveles: 0 }
];
const base = { zonas, muebles, articulos: [], puestas: [], baldas: [] };
const balda = (o: object) => ({ id: 1, muebleId: 10, nivel: 1, estado: null, repasada: null, foto: null, ...o });

describe('puesta a cero', () => {
	it('qué se fotografía de cada mueble', () => {
		expect(sitiosDeMueble(muebles[0])).toEqual([1, 2, 3]);
		expect(sitiosDeMueble(muebles[1])).toEqual([null]);
		expect(sitiosDeMueble(muebles[2])).toEqual([]);
		expect(sitiosDeMueble({ tipo: 'estanteria', niveles: 2 })).toEqual([0, 1, 2]);
	});
	it('empieza por la primera zona y sigue por la que está a medias', () => {
		const r = resumenPuesta(base);
		expect([r.hechas, r.total, r.siguiente?.zona.codigo, r.siguiente?.paso]).toEqual([0, 2, 'EN', 'tirar']);
		const medias = resumenPuesta({ ...base, puestas: [{ zonaId: 2, tirado: '2027-01-02', reforma: null, terminada: null }] });
		expect([medias.siguiente?.zona.codigo, medias.siguiente?.paso]).toEqual(['BA', 'reforma']);
	});
	it('una balda está vista con foto, vacía, saltada o si ya tiene cosas apuntadas', () => {
		const r = resumenPuesta({
			...base,
			articulos: [{ muebleId: 10, nivel: 3 }],
			puestas: [{ zonaId: 1, tirado: '2027-01-02', reforma: '2027-01-02', terminada: null }],
			baldas: [balda({ foto: 'balda/1/a.webp' }), balda({ id: 2, nivel: 2, estado: 'vacia' })]
		});
		const en = r.zonas[0];
		expect(en.sitios.map((s) => s.estado)).toEqual(['foto', 'vacia', 'apuntada', 'falta']);
		expect([en.faltanFotos, en.paso]).toEqual([1, 'fotos']);
		expect(r.porRepasar.map((s) => s.codigo)).toEqual(['EN·C1·1']);
	});
	it('una balda sin foto ni estado (la subida falló) sigue faltando', () => {
		expect(resumenPuesta({ ...base, baldas: [balda({})] }).zonas[0].sitios[0].estado).toBe('falta');
	});
	it('un panel con cosas en cualquier fila no pide foto', () => {
		expect(resumenPuesta({ ...base, articulos: [{ muebleId: 11, nivel: 2 }] }).zonas[0].sitios[3].estado).toBe('apuntada');
	});
	it('sin muebles o sin permiso de inventario no hay fotos que pedir', () => {
		const puestas = [1, 2].map((zonaId) => ({ zonaId, tirado: '2027-01-02', reforma: '2027-01-02', terminada: null }));
		expect(resumenPuesta({ ...base, puestas }).zonas[1].paso).toBe('cerrar');
		expect(resumenPuesta({ ...base, puestas, conFotos: false }).zonas[0].paso).toBe('cerrar');
	});
	it('terminada no se reabre sola aunque se ponga otro mueble', () => {
		const r = resumenPuesta({ ...base, puestas: [1, 2].map((zonaId) => ({ zonaId, tirado: 'x', reforma: 'x', terminada: '2027-01-02' })) });
		expect([r.hechas, r.siguiente]).toEqual([2, null]);
	});
	it('los números de la cinta no se repiten', () => {
		expect(siguienteMarca([])).toBe(1);
		expect(siguienteMarca([{ marca: 4 }, { marca: null }, { marca: 2 }])).toBe(5);
	});
	it('reconoce la zona escrita en una tarea', () => {
		expect(textoZona(zonas[1])).toBe('BA · Baño');
		expect(textoZona({ codigo: 'Z1', nombre: 'Z1' })).toBe('Z1');
		for (const t of ['BA · Baño', 'baño', 'BA']) expect(esDeZona(t, zonas[1])).toBe(true);
		expect(esDeZona('BA · Baño', zonas[0])).toBe(false);
		expect(esDeZona(null, zonas[0])).toBe(false);
	});
});

describe('lista de tareas pegada', () => {
	it('apartados, viñetas y detalle', () => {
		const { tareas } = leerListaTareas('En el local:\n- Pintar la puerta\n2. Extintores: dos ABC y uno de CO₂\n\nPapeles:\n[ ] Boletín eléctrico\nMantenimiento:\n• Limpiar el filtro');
		expect(tareas).toEqual([
			{ titulo: 'Pintar la puerta', detalle: null, tipo: 'reforma' },
			{ titulo: 'Extintores', detalle: 'dos ABC y uno de CO₂', tipo: 'reforma' },
			{ titulo: 'Boletín eléctrico', detalle: null, tipo: 'tramite' },
			{ titulo: 'Limpiar el filtro', detalle: null, tipo: 'mantenimiento' }
		]);
	});
	it('no repite lo que ya está ni lo que sale dos veces', () => {
		const r = leerListaTareas('Pintar puerta\npintar  PUERTA.\nMasillar', [{ titulo: 'masillar' }]);
		expect(r.tareas.map((t) => t.titulo)).toEqual(['Pintar puerta']);
		expect(r.repetidas).toEqual(['pintar  PUERTA.', 'Masillar']);
	});
	it('una línea larguísima se acorta en el título y entera va al detalle', () => {
		const larga = 'a'.repeat(200);
		const [t] = leerListaTareas(larga).tareas;
		expect(t.titulo.length).toBeLessThanOrEqual(120);
		expect(t.detalle).toBe(larga);
	});
	it('un número que forma parte de la tarea se queda', () => {
		expect(leerListaTareas('3 enchufes junto al banco').tareas[0].titulo).toBe('3 enchufes junto al banco');
	});
});

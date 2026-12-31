// «He comprado algo»: de lo que se escribe (o dice el ticket) a qué es, si ya lo hay y en qué sitio va, por lo que se parece a lo que ya está guardado.
import { adivinarTipo, articuloExistente } from './altaRapida';
import type { TipoArticulo } from './schema';
import type { TicketLeido, TipoLinea } from './ticket';

export interface ArticuloCompra {
	id: number;
	tipo: TipoArticulo;
	nombre: string;
	marca: string | null;
	categoria: string | null;
	alias?: string | null;
	muebleId: number | null;
	nivel: number | null;
	zonaId: number | null;
	contenedorId: number | null;
}
export interface SitioCompra {
	muebleId: number | null;
	nivel: number | null;
	zonaId: number | null;
	contenedorId: number | null;
}
export interface SitioSugerido extends SitioCompra {
	/** Lo parecido que ya está ahí («Batería DeWalt 18V 1,5 Ah»). */
	porque: string[];
	/** Se parece lo bastante como para darlo por elegido. */
	seguro: boolean;
}

const VACIAS = new Set(['del', 'los', 'las', 'una', 'uno', 'por', 'para', 'con', 'sin', 'que', 'nuevo', 'nueva', 'pack', 'set', 'juego', 'kit', 'unidad', 'unidades', 'uds']);
const limpio = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Palabras (en singular) y números de un texto: «Batería DeWalt 18V 5.0Ah» → bateria, dewalt · 18, 5. */
function partes(t: string) {
	const palabras = new Set<string>();
	const numeros = new Set<number>();
	for (const x of limpio(t).match(/[a-z][a-z0-9]*|\d+(?:[.,]\d+)?/g) ?? []) {
		if (/^\d/.test(x)) numeros.add(Number(x.replace(',', '.')));
		else if (x.length > 2 && !VACIAS.has(x)) palabras.add(x.length > 4 ? x.replace(/(es|s)$/, '') : x);
	}
	return { palabras, numeros };
}
const textoDe = (a: ArticuloCompra) => `${a.nombre} ${a.marca ?? ''} ${a.alias ?? ''}`;

/** Lo que más se parece, de más a menos. `parte`: cuánto de lo escrito coincide (0–1), contando más las palabras raras. */
function parecidos<A extends ArticuloCompra>(texto: string, articulos: A[]) {
	const { palabras } = partes(texto);
	if (!palabras.size) return [];
	const todos = articulos.map((a) => ({ a, p: partes(textoDe(a)).palabras }));
	const peso = new Map([...palabras].map((w) => [w, Math.log(1 + (articulos.length + 1) / (1 + todos.filter((x) => x.p.has(w)).length))]));
	const total = [...peso.values()].reduce((s, x) => s + x, 0);
	return todos
		.map(({ a, p }) => ({ a, parte: [...palabras].reduce((s, w) => s + (p.has(w) ? peso.get(w)! : 0), 0) / total }))
		.filter((x) => x.parte > 0)
		.sort((x, y) => y.parte - x.parte);
}

const claveSitio = (s: SitioCompra) => [s.muebleId ?? `z${s.zonaId}`, s.nivel ?? '', s.contenedorId ?? ''].join('·');
export const mismoSitio = (a: SitioCompra, b: SitioCompra) => claveSitio(a) === claveSitio(b);

/** Dónde guardar algo nuevo: donde ya están las cosas parecidas (la batería, con las otras baterías y su cargador). */
export function sugerirSitios(texto: string, articulos: ArticuloCompra[], max = 3): SitioSugerido[] {
	const grupos = new Map<string, { sitio: SitioCompra; mejor: number; suma: number; porque: string[] }>();
	for (const { a, parte } of parecidos(texto, articulos)) {
		if (parte < 0.25 || (!a.muebleId && !a.zonaId)) continue;
		const sitio = { muebleId: a.muebleId, nivel: a.nivel, zonaId: a.zonaId, contenedorId: a.contenedorId };
		const g = grupos.get(claveSitio(sitio)) ?? { sitio, mejor: parte, suma: 0, porque: [] };
		g.suma += parte;
		g.porque.push(a.nombre);
		grupos.set(claveSitio(sitio), g);
	}
	// Manda lo más parecido; a igualdad, donde hay más cosas de esas
	return [...grupos.values()]
		.map((g) => ({ ...g, puntos: g.mejor + Math.min(g.suma - g.mejor, 3) * 0.1 }))
		.sort((x, y) => y.puntos - x.puntos)
		.slice(0, max)
		.map((g) => ({ ...g.sitio, porque: g.porque.slice(0, 3), seguro: g.mejor >= 0.45 }));
}

/** Lo que ya hay y podría ser lo mismo (para sumar una unidad en vez de duplicar la ficha). Los números mandan: una de 5 Ah no es la de 1,5 Ah. */
export function posiblesIguales<A extends ArticuloCompra>(texto: string, articulos: A[], max = 3): A[] {
	const t = partes(texto);
	if (!t.palabras.size) return [];
	const exacto = articuloExistente({ nombre: texto, marca: null }, articulos);
	const cabe = <T>(a: Set<T>, b: Set<T>) => [...a].every((x) => b.has(x));
	const otros = parecidos(texto, articulos)
		.filter(({ a }) => {
			const p = partes(textoDe(a));
			return (cabe(t.palabras, p.palabras) && cabe(t.numeros, p.numeros)) || (p.palabras.size > 1 && cabe(p.palabras, t.palabras) && cabe(p.numeros, t.numeros));
		})
		.map((x) => x.a);
	return [...new Set([...(exacto ? [exacto] : []), ...otros])].slice(0, max);
}

const MARCAS = ['DeWalt', 'Makita', 'Bosch', 'Milwaukee', 'Metabo', 'Hilti', 'Einhell', 'Ryobi', 'Parkside', 'Stanley', 'Facom', 'Bahco', 'Wera', 'Wiha', 'Knipex', 'Beta', 'Gedore', 'Hazet', 'Würth', 'Loctite', 'Motul', 'Castrol', 'Repsol', 'Liqui Moly', 'NGK', 'Brembo', 'Hiflofiltro', 'Mann', 'Mahle', 'Ceys', '3M', 'Karcher'];

/** Qué es, por el nombre: tipo, marca y categoría (las de lo que más se le parece). */
export function describirCompra(texto: string, articulos: ArticuloCompra[]): { tipo: TipoArticulo; marca: string | null; categoria: string | null } {
	const [mejor] = parecidos(texto, articulos);
	const cerca = mejor && mejor.parte >= 0.45 ? mejor.a : null;
	const porNombre = adivinarTipo(texto);
	const conocidas = [...new Set([...articulos.map((a) => a.marca).filter((m): m is string => Boolean(m)), ...MARCAS])];
	const t = ` ${limpio(texto).replace(/[^a-z0-9]+/g, ' ')} `;
	const marca = conocidas.find((m) => t.includes(` ${limpio(m).replace(/[^a-z0-9]+/g, ' ')} `)) ?? null;
	const tipo = porNombre === 'herramienta' && cerca && mejor.parte >= 0.7 ? cerca.tipo : porNombre;
	return { tipo, marca, categoria: cerca?.tipo === tipo ? cerca.categoria : null };
}

export interface LineaCompra {
	nombre: string;
	cantidad: number;
	importeCent: number | null;
}

/**
 * Junta el ticket con lo que ya se había escrito: a cada cosa le pone su precio y añade las que faltan.
 * El nombre que has escrito tú se respeta (los tickets los traen en clave).
 */
export function casarTicket<L extends LineaCompra>(escritas: L[], t: Pick<TicketLeido, 'lineas' | 'importeCent' | 'concepto'>): { filas: L[]; nuevas: LineaCompra[] } {
	const lineas: LineaCompra[] = t.lineas.map((l) => ({ nombre: l.descripcion, cantidad: l.cantidad && l.cantidad > 0 ? l.cantidad : 1, importeCent: l.importeCent }));
	if (!lineas.length && t.importeCent != null) lineas.push({ nombre: t.concepto ?? '', cantidad: 1, importeCent: t.importeCent });
	const libres = new Set(lineas.keys());
	const filas = escritas.map((f) => {
		const p = partes(f.nombre).palabras;
		let mejor = -1;
		let puntos = 0;
		for (const i of libres) {
			const n = [...partes(lineas[i].nombre).palabras].filter((w) => p.has(w)).length;
			if (n > puntos) ((mejor = i), (puntos = n));
		}
		// Una sola cosa escrita y una sola línea: es esa, se llame como se llame
		if (mejor < 0 && escritas.length === 1 && lineas.length === 1) mejor = 0;
		if (mejor < 0) return f;
		libres.delete(mejor);
		return { ...f, importeCent: f.importeCent ?? lineas[mejor].importeCent, cantidad: f.cantidad !== 1 ? f.cantidad : lineas[mejor].cantidad };
	});
	return { filas, nuevas: [...libres].map((i) => lineas[i]).filter((l) => l.nombre) };
}

export interface LineaPropuesta {
	tipo: TipoArticulo;
	marca: string | null;
	categoria: string | null;
	/** La ficha que ya existe para eso. */
	articuloId: number | null;
	/** Va al inventario; si no, solo cuenta para el gasto. */
	guardar: boolean;
	/** Es la misma que ya está en el inventario: se le pone el precio, sin sumar otra. */
	yaContada: boolean;
	sitio: SitioCompra | null;
	/** Lo que hay al lado de ese sitio, para decir dónde va. */
	junto: string | null;
	/** Fichas que podrían ser eso, de más a menos. */
	parecidas: number[];
	/** Hay algo muy parecido y no se sabe si es eso: mejor preguntar que duplicar la ficha. */
	dudosa: boolean;
}

/**
 * Qué hacer con una línea de un ticket. Al inventario van las herramientas y lo que ya se lleva en él.
 * `leido`: qué es según la lectura; manda sobre lo que se deduce del nombre (que toma por herramienta lo que no conoce).
 * Un ticket viejo de algo que se dio de alta después habla de esa misma cosa, no de otra más.
 */
export function proponerLinea<A extends ArticuloCompra & { creado: string }>(nombre: string, fecha: string | null, articulos: A[], leido: TipoLinea | null = null): LineaPropuesta {
	const que = describirCompra(nombre, articulos);
	const iguales = posiblesIguales(nombre, articulos);
	const igual = iguales.length === 1 ? iguales[0] : null;
	const cerca = parecidos(nombre, articulos).filter((x) => x.parte >= 0.5);
	const parecidas = [...new Set([...iguales, ...cerca.map((x) => x.a)])].slice(0, 4);
	const interesa = leido === 'herramienta' || iguales.length > 0;
	const dudosa = !igual && interesa && parecidas.length > 0;
	const [sugerido] = igual?.muebleId || igual?.zonaId ? [] : sugerirSitios(nombre, articulos, 1);
	return {
		...que,
		tipo: igual?.tipo ?? (leido && leido !== 'otro' ? leido : que.tipo),
		articuloId: igual?.id ?? null,
		guardar: igual != null || (interesa && !dudosa),
		yaContada: igual != null && fecha != null && fecha <= igual.creado.slice(0, 10),
		sitio: sugerido?.seguro ? { muebleId: sugerido.muebleId, nivel: sugerido.nivel, zonaId: sugerido.zonaId, contenedorId: sugerido.contenedorId } : null,
		junto: sugerido?.seguro ? sugerido.porque[0] : null,
		parecidas: parecidas.map((a) => a.id),
		dudosa
	};
}

/** Concepto del gasto: el nombre si es una cosa; si son varias, las primeras. */
export function conceptoCompra(items: { nombre: string; cantidad: number }[]): string {
	const uno = (i: { nombre: string; cantidad: number }) => `${i.nombre}${i.cantidad !== 1 ? ` × ${i.cantidad.toLocaleString('es-ES')}` : ''}`;
	const t = items.slice(0, 3).map(uno).join(', ');
	return items.length > 3 ? `${t} y ${items.length - 3} más` : t;
}

/** De qué categoría es el gasto: la del tipo en el que se ha ido más dinero. */
export function tipoPrincipal(items: { tipo: TipoArticulo; importeCent: number | null }[]): TipoArticulo {
	const suma = new Map<TipoArticulo, number>();
	for (const i of items) suma.set(i.tipo, (suma.get(i.tipo) ?? 0) + (i.importeCent ?? 0) + 1);
	return [...suma].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'herramienta';
}

/** Qué se guarda en una caja según cómo se llame: los tacos van con la tornillería aunque no haya ninguno todavía. */
const FAMILIAS: [RegExp, RegExp][] = [
	[/^(?:tacos?|tornillos?(?! de banco)|tuercas?|arandelas?|remaches?|alcayatas?|escarpias?|clavos?|pernos?|esparragos?|pasadores?|grupillas?)\b/, /tornill/],
	[/^(?:lijas?|esponjas? (?:abrasivas?|de lija)|discos? de lija)\b/, /\blijas?\b/],
	[/^(?:pastillas? de freno|discos? de freno|latiguillos?|liquido de frenos?|zapatas?|pinzas? de freno)\b/, /\bfrenos?\b/],
	[/^(?:cables?(?! de (?:arranque|freno|embrague|acelerador|bateria))|fusibles?|terminal(?:es)?|reles?|conector(?:es)?|regletas?|bombillas?|termorretractil)\b/, /electric/],
	[/^(?:bridas?|abrazaderas?|mordazas?|sargentos?|cinchas?|eslingas?)\b/, /sujecion/],
	[/^(?:wd ?-?40|aflojatodo|aflojatornillos|limpia ?contactos|limpiador de contactos|lubricante en spray|spray de (?:silicona|grasa|cadena))\b/, /spray.*especial/],
	[/^(?:spray (?:de )?pintura|pintura en spray)\b/, /spray.*color/],
	[/^(?:aceites?|valvolina)\b(?!.*(?:grasa|vacio))/, /\baceites?\b/],
	[/^(?:formon(?:es)?|gubias?|escofinas?|cola (?:blanca|de carpintero)|cepillo de carpintero)\b/, /carpinter/]
];
const llano = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function cajaDeFamilia<C extends { nombre: string }>(cosa: string, cajas: C[]): C | null {
	const t = llano(cosa).trim().replace(/^(?:(?:unas?|unos|el|la|los|las)\s+)?(?:(?:cajas?|botes?|latas?|bolsas?|paquetes?|juegos?|surtidos?|litros?|botellas?)\s+de\s+)?/, '');
	for (const [que, caja] of FAMILIAS) {
		if (!que.test(t)) continue;
		const suyas = cajas.filter((c) => caja.test(llano(c.nombre)));
		if (suyas.length === 1) return suyas[0];
	}
	return null;
}

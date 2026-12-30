// Buscar en el inventario lo que alguien pide hablando: «la dinamométrica de media pulgada», «una broca del seis y medio», «el polímetro pequeño».
import { bienEscrito, claves, esEso } from './jarvis';
import type { TipoContenedor, TipoMueble } from './schema';
import { leerDestino, MUEBLES, type DisposicionMueble } from './ubicaciones';
import { elegirDinamometrica, herramientasPara, leerPar, leerValores, medidaPedida, SISTEMAS, textoMedida, type Medida, type SistemaMedida } from './medidas';

const NUMEROS: Record<string, number> = Object.fromEntries(
	['dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidos', 'veintitres', 'veinticuatro', 'veinticinco', 'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve', 'treinta'].map((x, i) => [x, i + 2])
);
const DECENAS: Record<string, number> = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };

/** Lo dicho de palabra, con cifras: «media pulgada» → 1/2", «seis y medio» → 6,5, «treinta y dos» → 32. */
export function cifrar(texto: string): string {
	const r = texto
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/\bmedia\s+pulgada\b|\b1\/2\s*(?:pulgadas?)\b/g, '1/2"')
		.replace(/\btres\s+octavos\b(?:\s+de\s+pulgada)?/g, '3/8"')
		.replace(/\btres\s+dieciseisavos\b(?:\s+de\s+pulgada)?/g, '3/16"')
		.replace(/\b(?:un\s+)?cuarto\s+de\s+pulgada\b|\bcuadradillo\s+(?:de\s+)?(?:un\s+cuarto|peque\w+)\b/g, '1/4"')
		.replace(/\btres\s+cuartos\s+de\s+pulgada\b/g, '3/4"')
		.replace(/\b(treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)\s+y\s+(un[oa]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g, (_, d: string, u: string) => String(DECENAS[d] + (NUMEROS[u] ?? 1)))
		.replace(/\b[a-z]+\b/g, (w) => String(NUMEROS[w] ?? DECENAS[w] ?? w))
		.replace(/\b(?:un[oa]?|1)\s+y\s+medi[oa]\b/g, '1,5')
		.replace(/\b(\d+)\s+y\s+medi[oa]\b/g, '$1,5')
		.replace(/\b(\d+)\s+(?:coma|con)\s+(\d)\b/g, '$1,$2');
	return bienEscrito(r).toLowerCase();
}

const CUADRADILLO = /\b(1\/4|3\/8|1\/2|3\/4)(?!\d)\s*(?:"|''|”|pulgadas?)?/;

/** La medida que pide, también de broca y de llave de filtro, con su cuadradillo si lo dice. */
export function medidaHablada(texto: string): { sistemas: SistemaMedida[]; v: number; cuadradillo: string | null } | null {
	const t = cifrar(texto);
	const cuadradillo = t.match(CUADRADILLO)?.[1] ?? null;
	const sin = t.replace(CUADRADILLO, ' ');
	const de = (re: RegExp) => {
		const m = sin.match(re)?.[1];
		return m ? Number(m.replace(',', '.')) : null;
	};
	const broca = de(/\bbrocas?\b\D{0,40}?(\d{1,2}(?:[.,]\d)?)(?![\d-])/);
	if (broca != null) return { sistemas: ['broca'], v: broca, cuadradillo: null };
	const filtro = /\b(?:llaves?|copas?|vasos?|sacafiltros|utile?s?)\b/.test(sin) ? de(/\b(?:filtros?|sacafiltros)\b[^\d]{0,30}?(?<![a-z\d])(\d{2,3})(?![\d-])/) : null;
	if (filtro != null) return { sistemas: ['filtro'], v: filtro, cuadradillo: null };
	const m = medidaPedida(sin);
	return m && { ...m, cuadradillo };
}

interface Buscable {
	id: number;
	nombre: string;
	marca: string | null;
	categoria: string | null;
	referencia: string | null;
	alias?: string | null;
	estado: string;
	medidas: Medida[];
}
export interface Hallado<A> {
	articulo: A;
	nota?: string;
}
export interface Hallazgo<A> {
	/** Lo que ha pedido, seguro. */
	hay: Hallado<A>[];
	/** Lo lleva en el nombre y puede ser otra cosa: la llave del filtro no es el filtro. */
	relacionado: Hallado<A>[];
	/** Juegos a los que se sabe que les falta justo esa medida. */
	falta: Hallado<A>[];
	/** Puede estar dentro: es de lo que pide, pero nadie apuntó qué medidas trae. */
	quiza: Hallado<A>[];
	/** Es lo que pide, de otra medida. */
	otraMedida: Hallado<A>[];
	/** De la misma clase, y es otra cosa: «cinta americana» cuando pide cinta de carrocero. */
	parecido: Hallado<A>[];
	/** Solo comparte una palabra; casi nunca es lo que pide. */
	suena: Hallado<A>[];
}

const TAMANO = /\b(pequen\w*|chic[oa]s?|grandes?|median[oa]s?|larg[oa]s?|cort[oa]s?|gord[oa]s?|fin[oa]s?|grues[oa]s?|nuev[oa]s?|viej[oa]s?|buen[oa]s?|normal(?:es)?|es[eoa]s?|suelt[oa]s?)\b/g;
const CONTINENTE = new Set(['juego', 'kit', 'maletin', 'surtido', 'util', 'bici']);
/** La palabra que dice qué es: «Maletín de machos y terrajas» son machos. */
const nucleos = (x: string) => {
	const c = claves(x).filter((w) => !/^\d/.test(w));
	return c.filter((w) => !CONTINENTE.has(w)).slice(0, 1).concat(c.length === 1 ? c : []);
};
const sinCifras = (x: string) => x.replace(/\b[a-z]?\d+(?:[.,/]\d+)?\s*(?:mm|cm|m|ah|v|w|"|kg|g|l|ml)?(?![a-z\d])/g, ' ').replace(/\b(?:metric[ao]|milimetros?|centimetros?|voltios?|amperios?|vatios?|pulgadas?|grano|numero|hora|cuadradillo)\b/g, ' ');
/** Las palabras que ya dice el sistema de medida: no añaden nada a «llave del 17». */
const CLASE = new Set(claves('llave vaso broca punta allen torx destornillador filtro aceite dado copa xzn multidiente etorx tornillo sacafiltros juego suelta media'));
/** Lo que la cosa ES: «Llave dinamométrica Teng» es llave y es dinamométrica; «Llave de filtro» es llave, no filtro. */
const loQueEs = (x: string) => claves(x.replace(/^\s*(?:(?:mini|bici:?)\s+)?(?:juego|kit|malet[ií]n|surtido|[uú]til(?:es)?|set)\s+(?:de\s+|para\s+)?/i, '').split(/\s(?:del?|para|con|a)\s|\s*\(/i)[0]);
/** Cómo se llama en los nombres cada clase de medida, para dar con juegos sin medidas apuntadas. */
const PALABRA: Partial<Record<SistemaMedida, RegExp>> = { vaso: /\bvasos?\b/i, allen: /\ballen\b/i, torx: /\btorx\b/i, xzn: /\bxzn|multidiente/i, broca: /\bbrocas?\b/i, llave: /\bllaves? (?:fijas?|combinadas?|planas?)\b/i, ph: /\bph\d?\b|phillips/i, pz: /\bpz\d?\b|pozidriv/i };

const vacio = <A>(): Hallazgo<A> => ({ hay: [], relacionado: [], falta: [], quiza: [], otraMedida: [], parecido: [], suena: [] });

export function buscarPedido<A extends Buscable>(pedido: string, articulos: A[], max = 8): Hallazgo<A> {
	const vivos = articulos.filter((a) => a.estado !== 'baja');
	const q = cifrar(pedido);
	const r = vacio<A>();
	const cortar = () => ({ ...r, hay: r.hay.slice(0, max), relacionado: r.relacionado.slice(0, max), falta: r.falta.slice(0, 4), quiza: r.quiza.slice(0, 4), otraMedida: r.otraMedida.slice(0, 4), parecido: r.parecido.slice(0, 4), suena: r.suena.slice(0, 3) });

	const par = leerPar(q.replace(/\bnewton(?:s|es)?\s*(?:por\s+)?metros?\b/g, 'nm'));
	if (par) {
		r.hay = elegirDinamometrica(Math.max(...par.nm), vivos).map((x) => ({ articulo: x.articulo, nota: `llega de ${x.min} a ${x.max} Nm${x.zona === 'bajo' ? ', pero tan abajo no es precisa' : ''}` }));
		return cortar();
	}

	// «Vasos de 1/4, 3/8 y 1/2» o «vasos 4-12» es un juego por su nombre, no una medida suelta
	const juego = /\d\s*[-–]\s*[a-z]?\d/.test(q) || (q.match(/\b\d\/\d+/g)?.length ?? 0) > 1;
	const medida = juego ? null : medidaHablada(q);
	if (medida) {
		const { v, sistemas, cuadradillo } = medida;
		for (const c of herramientasPara(sistemas, v, vivos, cuadradillo)) {
			const donde = [r.hay, r.falta].flat().some((x) => x.articulo.id === c.articulo.id);
			if (donde) continue;
			const cual = textoMedida(c.medida.sistema, v);
			if (c.como === 'falta') r.falta.push({ articulo: c.articulo, nota: `le falta ${cual}` });
			else r.hay.push({ articulo: c.articulo, nota: c.como === 'si' ? `trae ${cual}` : `el juego va de ${leerValores(c.medida.valores).tramos.map(([a, b]) => `${a} a ${b}`).join(' y ')}: ahí está ${cual}` });
		}
		// Sin medidas apuntadas: vale si el nombre dice el número entero; y si no dice ninguno, puede traerla
		const numero = new RegExp(`(^|[^\\d.,/])${String(v).replace('.', '[.,]')}(?![\\d/]|[.,]\\d)`);
		const clase = (a: A) => sistemas.some((s) => PALABRA[s]?.test(a.nombre));
		for (const a of vivos) {
			if (a.medidas.length || !clase(a) || /impacto/i.test(a.nombre)) continue;
			const suyo = a.nombre.match(CUADRADILLO)?.[1] ?? null;
			if (cuadradillo && suyo && suyo !== cuadradillo) continue;
			const sinCuad = a.nombre.replace(CUADRADILLO, ' ');
			if (numero.test(sinCuad)) r.hay.push({ articulo: a });
			else if (!/\d/.test(sinCuad) && v <= Math.max(...SISTEMAS[sistemas[0]].habituales)) r.quiza.push({ articulo: a });
			else if (leerValores(sinCuad.match(/\d+(?:[.,]\d+)?\s*[-–]\s*\d+(?:[.,]\d+)?/)?.[0]).tramos.some(([x, y]) => v >= x && v <= y)) r.quiza.push({ articulo: a });
		}
		// «Una broca de widia del ocho», «un vaso largo del 8»: de las que la traen, las de esa clase
		const detalle = claves(sinCifras(q)).filter((w) => !CLASE.has(w)).join(' ');
		const deEsa = detalle ? r.hay.filter((x) => esEso(detalle, x.articulo)) : [];
		if (deEsa.length) r.hay = deEsa;
		// «¿Llave del 20?»: si solo la hay de vaso, se dice, pero no es una llave
		if (/\bllaves?\b/.test(q) && !/\bvasos?\b/.test(q) && sistemas.includes('llave') && r.falta.some((x) => x.articulo.medidas.some((m) => m.sistema === 'llave'))) {
			const llave = (a: A) => a.medidas.some((m) => m.sistema === 'llave') || !a.medidas.length;
			if (!r.hay.some((x) => llave(x.articulo))) ((r.parecido = r.hay.map((x) => ({ ...x, nota: `${x.nota ?? ''}, pero de vaso, no llave fija`.replace(/^, /, '') }))), (r.hay = []));
		}
		if (r.hay.length) r.quiza = [];
		// Una Torx de 5 puntas no entra en un tornillo Torx normal
		else if (sistemas.includes('torx')) r.parecido = herramientasPara(['torx_seguridad'], v, vivos).map((c) => ({ articulo: c.articulo, nota: 'son de 5 puntas: no valen para un Torx normal' }));
		else if (!r.falta.length && !r.quiza.length && !r.parecido.length) r.otraMedida = vivos.filter((a) => a.medidas.some((m) => m.sistema === sistemas[0])).map((articulo) => ({ articulo }));
		if (cuadradillo && r.quiza.some((x) => x.articulo.nombre.includes(cuadradillo))) r.quiza = r.quiza.filter((x) => x.articulo.nombre.includes(cuadradillo));
		return cortar();
	}

	const con = (texto: string) => (claves(texto).length ? vivos.filter((a) => esEso(texto, a)) : []);
	const enNombre = (texto: string) => (a: A) => Number(esEso(texto, { nombre: a.nombre, marca: a.marca }));
	const ordenar = (texto: string, xs: A[]) => {
		const n = enNombre(texto);
		return [...xs].sort((a, b) => n(b) - n(a));
	};
	/** Si alguna es de verdad lo que pide, van todas; si ninguna lo es (solo lo llevan en el nombre), que se note. */
	const poner = (texto: string, xs: A[]) => {
		const [nucleo] = nucleos(texto);
		const n = enNombre(texto);
		const esa = (a: A) => !nucleo || claves(a.marca ?? '').includes(nucleo) || [a.nombre, ...(a.alias ?? '').split(';')].some((x) => loQueEs(x).includes(nucleo));
		const orden = ordenar(texto, xs);
		// Es su apodo justo: se dice, o quien lo lea pensará que no viene a cuento («calas» → pastillas de reglaje)
		const igual = (x: string) => claves(x).sort().join(' ');
		const apodo = (a: A) => (n(a) ? undefined : (a.alias ?? '').split(';').find((x) => x.trim() && igual(x) === igual(texto))?.trim());
		if (orden.some(esa)) r.hay = [...orden.filter(apodo), ...orden.filter((a) => esa(a) && !apodo(a)), ...orden.filter((a) => !esa(a) && !apodo(a))].map((articulo) => ({ articulo, ...(apodo(articulo) ? { nota: `aquí le llaman «${apodo(articulo)}»` } : {}) }));
		else r.relacionado = orden.map((articulo) => ({ articulo }));
		return xs.length > 0;
	};
	if (poner(q, con(q))) return cortar();
	const sinTamano = q.replace(TAMANO, ' ');
	if (sinTamano !== q) {
		if (poner(sinTamano, con(sinTamano))) return cortar();
	}
	// Con el número no sale: puede estar en un maletín sin medidas apuntadas, o haberlo de otra medida
	const sinNumero = sinCifras(sinTamano);
	const pedidos = nucleos(sinNumero);
	const esDeEsos = (x: string) => nucleos(x).some((w) => pedidos.includes(w));
	if (sinNumero !== sinTamano)
		for (const articulo of ordenar(sinNumero, con(sinNumero)).filter((a) => esDeEsos(a.nombre))) (/\d/.test(articulo.nombre) ? r.otraMedida : r.quiza).push({ articulo });
	if (r.quiza.length || r.otraMedida.length) return cortar();
	const palabras = claves(sinNumero);
	const comunes = (a: A) => claves(`${a.nombre} ${a.alias ?? ''}`).filter((w) => palabras.some((p) => p === w || (p.length > 5 && w.startsWith(p.slice(0, 5))))).length;
	const masComunes = (xs: A[]) => xs.map((articulo) => ({ articulo, n: comunes(articulo) })).filter((x) => x.n).sort((a, b) => b.n - a.n).map(({ articulo }) => ({ articulo }));
	const porNombre = vivos.filter((a) => esDeEsos(a.nombre));
	r.parecido = masComunes(porNombre.length ? porNombre : vivos.filter((a) => (a.alias ?? '').split(';').some(esDeEsos)));
	if (!r.parecido.length) r.suena = masComunes(vivos);
	return cortar();
}

/** Nombre de la medida pedida, para decirlo: «Vaso hexagonal 17 mm». */
export const nombreMedida = (m: { sistemas: SistemaMedida[]; v: number; cuadradillo: string | null }) => `${SISTEMAS[m.sistemas[0]].nombre.toLowerCase()} de ${textoMedida(m.sistemas[0], m.v)}${m.cuadradillo ? ` con cuadradillo de ${m.cuadradillo}"` : ''}`;

// ─── Sitios dichos con su nombre ─────────────────────────────────────────────

interface PlanoDicho {
	zonas: { id: number; nombre: string }[];
	muebles: { id: number; zonaId: number | null; codigo: string; nombre: string; tipo: TipoMueble; niveles: number; disposicion?: DisposicionMueble | null }[];
	contenedores: { id: number; muebleId: number; nivel: number | null; letra: string; nombre: string; tipo: TipoContenedor }[];
}
const CAJA = /\b(?:cajas?|cubos?|malet[ií]n|contenedor|bote|mochila|bolsa)\b/i;

/**
 * «E1 balda 2, cubo B», «el cubo de electricidad», «la mesa del altillo», «el carro Jomafa».
 * `varios`: encaja con más de uno y hay que preguntar cuál.
 */
export function leerSitioDicho(texto: string, plano: PlanoDicho): { muebleId: number; nivel: number | null; contenedorId: number | null } | { varios: string[] } | null {
	const d = leerDestino(texto, plano.muebles);
	const conCodigo = d && new RegExp(`\\b${plano.muebles.find((m) => m.id === d.muebleId)!.codigo}\\b`, 'i').test(texto) ? d : null;
	const nombreCaja = (c: PlanoDicho['contenedores'][number]) => `${plano.muebles.find((m) => m.id === c.muebleId)?.codigo} ${c.nivel ?? ''} ${c.letra} (${c.nombre})`.replace(/\s+/g, ' ');
	const cajas = plano.contenedores.filter((c) => !conCodigo || (c.muebleId === conCodigo.muebleId && (conCodigo.nivel == null || c.nivel === conCodigo.nivel)));
	const letra = texto.match(/\b(?:caja|cubo|malet[ií]n|contenedor|bote|cesta|mochila)\s+([a-z])\b/i)?.[1].toUpperCase();
	const palabras = claves(texto.replace(/\b(?:cajas?|cubos?|malet[ií]n|contenedor|bote|cesta|balda|caj[oó]n|bandeja|hueco|estanter[ií]a|armario|carro|banco|panel)\b/gi, ' ')).filter((w) => !/\d/.test(w));
	let suyas = letra ? cajas.filter((c) => c.letra.toUpperCase() === letra) : [];
	if (!suyas.length && palabras.length && (conCodigo || CAJA.test(texto) || !d)) {
		const n = (c: (typeof cajas)[number]) => claves(c.nombre).filter((w) => palabras.includes(w)).length;
		const top = Math.max(0, ...cajas.map(n));
		suyas = top ? cajas.filter((c) => n(c) === top) : [];
	}
	// Por el nombre del mueble y su zona, si uno encaja mejor que los demás
	const suyo = claves(texto).filter((w) => !/\d/.test(w));
	const n = (m: PlanoDicho['muebles'][number]) => {
		const de = claves(`${m.nombre} ${MUEBLES[m.tipo].nombre}`);
		return suyo.some((w) => de.includes(w)) ? suyo.filter((w) => de.concat(claves(plano.zonas.find((z) => z.id === m.zonaId)?.nombre ?? '')).includes(w)).length : 0;
	};
	const max = Math.max(0, ...plano.muebles.map(n));
	const mejores = max ? plano.muebles.filter((m) => n(m) === max) : [];
	const mueble = mejores.length === 1 ? { muebleId: mejores[0].id, nivel: leerDestino(`${mejores[0].codigo} ${texto}`, plano.muebles)?.nivel ?? null, contenedorId: null } : null;
	// «El carro de herramientas Jomafa» no es la caja «Mochila de herramienta»
	if (!conCodigo && mueble && !letra && !CAJA.test(texto) && max >= Math.max(1, ...suyas.map((c) => claves(c.nombre).filter((w) => palabras.includes(w)).length))) return mueble;
	if (suyas.length === 1) return { muebleId: suyas[0].muebleId, nivel: suyas[0].nivel, contenedorId: suyas[0].id };
	if (suyas.length > 1) return { varios: suyas.map(nombreCaja) };
	if (d) return { muebleId: d.muebleId, nivel: d.nivel, contenedorId: null };
	if (mueble) return mueble;
	return mejores.length ? { varios: mejores.slice(0, 8).map((m) => `${m.codigo} (${m.nombre})`) } : null;
}

/** Lo que pide, si está claro qué es. Con varias, las que encajan, para preguntar cuál. */
export function cualEs<A extends Buscable>(que: string, articulos: A[]): A[] {
	const h = buscarPedido(que, articulos, 8);
	const xs = [...h.hay, ...h.relacionado].map((x) => x.articulo);
	if (xs.length < 2) return xs;
	const igual = (x: string) => claves(x).sort().join(' ');
	const exactas = xs.filter((x) => igual(x.nombre) === igual(que));
	if (exactas.length === 1) return exactas;
	const nucleo = nucleos(que);
	const mismas = xs.filter((x) => nucleos(x.nombre).some((w) => nucleo.includes(w)));
	return mismas.length ? mismas : xs;
}

/** Su sistema de medidas, si lo nombra: «¿qué llaves me faltan?». */
export function sistemaDicho(texto: string): SistemaMedida[] {
	const casos: [RegExp, SistemaMedida][] = [[/filtro/i, 'filtro'], [/allen|hexagonal/i, 'allen'], [/e-?torx|torx hembra/i, 'etorx'], [/torx/i, 'torx'], [/xzn|multidiente/i, 'xzn'], [/broca/i, 'broca'], [/vaso|dado/i, 'vaso'], [/phillips|estrella|destornillador/i, 'ph'], [/llave|combinad|fija/i, 'llave']];
	return casos.filter(([re]) => re.test(texto)).map(([, s]) => s).slice(0, 1);
}

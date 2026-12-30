// Jarvis por dentro: el modelo decide, la app mira los datos (con los permisos de quien habla) y lo que cambia algo se queda en propuesta.
import {
	aplicarDictado,
	bienEscrito,
	articuloExistente,
	buscarPedido,
	buscarVehiculo,
	cajaDeFamilia,
	claves,
	cobertura,
	CONTENEDORES,
	cualEs,
	leerQueMover,
	leerSitioDicho,
	nivelesMueble,
	nombreDeNivel,
	ordenSencilla,
	presumeDeApuntar,
	SISTEMAS,
	sistemaDicho,
	describirCompra,
	conA,
	conEn,
	elegirTrabajo,
	ESQUEMA_DICTADO,
	euros,
	faltanDatos,
	herramientasPermitidas,
	interpretarReglas,
	mapaSitios,
	nombreNivel,
	ordenDe,
	paraLeer,
	vozCorta,
	paraModelo,
	permisoIntencion,
	pideSitio,
	pideVarias,
	posiblesIguales,
	pregunta,
	promptDictado,
	promptJarvis,
	sinHtml,
	sinRespaldo,
	sitioHablado,
	sugerirSitios,
	type CosaDictada,
	type Intencion,
	type SitioCompra,
	type VehiculoBot
} from '@novaz/core';
import * as s from '@novaz/core/schema';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { deshacer, ejecutarOrden, prepararOrden, responderConsulta, textoOrden, vehiculosBot, type EnvBot, type Orden } from './bot';
import { elegir, hayCerebro, pensar, SinCerebro, type MensajeIa } from './cerebro';
import { crearFaena, opcionesFaena } from './faenas';
import { interpretarConIa } from './ia';
import { ajustarArticulo, cargarInventario, guardarLoQueHay, registrarCompra, reubicar, type ArticuloInventario } from './inventario';
import { cargarPlano, type Plano } from './ubicaciones';
import { esAjeno } from './usuarios';

type Locals = App.Locals;

/** Lo que se guarda a la espera del «vale». */
interface OrdenJarvis {
	jarvis: true;
	usuarioId: number;
	herramienta: string;
	/** Lo que dijo, por si resulta que no era eso. */
	dicho?: string;
	bot?: Orden;
	compra?: Record<string, string>;
	faena?: Record<string, string | string[]>;
	/** Lo dictado al abrir una caja. */
	hay?: { sitio: SitioCompra; donde: string; cosas: CosaDictada[] };
	/** Cada cosa a su sitio. `unir`: ya hay otra igual allí. */
	ordenar?: { articuloId: number; sitio: SitioCompra; unir: number | null }[];
	/** Cuánto queda o cómo está una cosa. */
	ajuste?: Parameters<typeof ajustarArticulo>[1];
}
export interface Propuesta {
	id: number;
	titulo: string;
	lineas: string[];
	/** Se está dictando: escucha con más paciencia y sigue hasta «ya está». */
	dictado?: boolean;
	/** Cómo se dice, si leer las líneas suena raro. */
	voz?: string;
}
export type EventoJarvis =
	| { t: 'paso'; texto: string }
	| { t: 'propuesta'; propuesta: Propuesta; sustituye: number[] }
	| { t: 'enlace'; texto: string; href: string }
	| { t: 'fin'; texto: string; voz: string; cerebro: 'casa' | 'nube' | 'reglas'; aviso?: string };

const MAX_PASOS = 7;
const MAX_MS = 75_000;

// ─── Dónde va algo ───────────────────────────────────────────────────────────

/** El mejor sitio para algo nuevo: junto a lo que se llama parecido y, si no hay nada, donde la IA vea que pega. */
async function mejorSitio(cosa: string, articulos: ArticuloInventario[], plano: Plano): Promise<{ sitio: SitioCompra; porque: string } | null> {
	// La IA mira para qué sirve; el nombre solo engaña (la pistola de silicona no va con las de impacto)
	const colocados = articulos.filter((a) => a.muebleId || a.zonaId);
	const nombres = [...new Set(colocados.map((a) => a.nombre))];
	const parecidas = [...new Set(sugerirSitios(cosa, articulos, 3).flatMap((x) => x.porque))].slice(0, 5);
	const deCaja = new Map(plano.contenedores.map((c) => [`Caja «${c.nombre}» (${plano.muebles.find((m) => m.id === c.muebleId)?.codigo})`, c]));
	const familia = cajaDeFamilia(cosa, plano.contenedores);
	if (familia) return { sitio: { muebleId: familia.muebleId, nivel: familia.nivel, zonaId: null, contenedorId: familia.id }, porque: `es la de ${familia.nombre.toLowerCase()}` };
	// «Lijas de agua» y hay una caja «Lijas»: no hay nada que pensar. Si solo lo nombra de paso («pastillas de freno»), que la IA lo tenga en cuenta
	const [nucleo, ...resto] = claves(cosa).filter((w) => !/^\d|^(juego|caja|bote|bot|lata|spray)$/.test(w));
	const pega = (w: string) => plano.contenedores.filter((c) => claves(c.nombre).some((x) => x === w || (w.length > 6 && x.startsWith(w.slice(0, 7)))));
	const suya = nucleo ? pega(nucleo) : [];
	const envases = claves(cosa).filter((w) => /^(spray|lata|bote?)$/.test(w)).flatMap(pega);
	if (suya.length === 1 && envases.every((c) => c === suya[0])) return { sitio: { muebleId: suya[0].muebleId, nivel: suya[0].nivel, zonaId: null, contenedorId: suya[0].id }, porque: `es la de ${suya[0].nombre.toLowerCase()}` };
	// Lo de DeWalt está todo junto (comparte batería): lo nuevo de la marca, también. Las de marca repartida (Facom) no dicen nada
	const dicho = claves(cosa);
	const deMarca = colocados.filter((x) => x.marca && claves(x.marca).length > 0 && claves(x.marca).every((w) => dicho.includes(w)));
	const casa = deMarca.find((x) => deMarca.length > 3 && deMarca.filter((y) => y.muebleId === x.muebleId && y.nivel === x.nivel).length >= deMarca.length * 0.8);
	if (casa) return { sitio: { muebleId: casa.muebleId, nivel: casa.nivel, zonaId: casa.zonaId, contenedorId: casa.contenedorId }, porque: `con lo demás de ${casa.marca}` };
	const pistas = [...deCaja].filter(([, c]) => envases.includes(c) || resto.some((w) => pega(w).includes(c))).map(([k]) => k);
	if ((nombres.length || deCaja.size) && hayCerebro())
		try {
			const r = await elegir<{ para_que: string; junto_a: string; tambien: string }>(
				[
					{
						role: 'system',
						content: `Ordenas un taller mecánico. Esto es lo que ya tiene sitio:\n${nombres.map((x) => `- ${x}`).join('\n')}${deCaja.size ? `\n\nY estas cajas, que tienen nombre porque son para eso (algunas aún vacías). Si la cosa es de lo que dice el nombre de una, va ahí antes que en ningún otro sitio: ${[...deCaja.keys()].join('; ')}.` : ''}\n\nTe dicen una cosa nueva. Piensa para qué se usa y elige de la lista las dos cosas con las que un mecánico la guardaría: primero las que hacen el mismo trabajo (roscar con roscar o taladrar, pegar y sellar con pegar y sellar, sujetar con sujetar, medir con medir) y, si no, las que se usan a la vez. Que se llame parecido no basta. Las máquinas de batería van con las otras máquinas de batería.`
					},
					{ role: 'user', content: `${cosa}${parecidas.length ? `\n(De nombre se parecen, aunque puede que no sirvan para lo mismo: ${parecidas.join('; ')})` : ''}${pistas.length ? `\n(Hay ${pistas.join(' y ')}: si es una pieza o un producto de eso, va ahí.)` : ''}` }
				],
				{ type: 'object', properties: { para_que: { type: 'string', maxLength: 70 }, junto_a: { type: 'string', enum: [...deCaja.keys(), ...nombres] }, tambien: { type: 'string', enum: [...deCaja.keys(), ...nombres] } }, required: ['para_que', 'junto_a', 'tambien'], additionalProperties: false }
			);
			const caja = deCaja.get(r.junto_a);
			if (caja) return { sitio: { muebleId: caja.muebleId, nivel: caja.nivel, zonaId: null, contenedorId: caja.id }, porque: `es la de ${caja.nombre.toLowerCase()}` };
			const a = colocados.find((x) => x.nombre === r.junto_a);
			if (a) {
				const b = colocados.find((x) => x.nombre === r.tambien && x.id !== a.id && x.muebleId === a.muebleId && x.nivel === a.nivel);
				const corto = (x: string) => (x.length > 40 ? x.replace(/\s*[(,].*$/, '') : x);
				return { sitio: { muebleId: a.muebleId, nivel: a.nivel, zonaId: a.zonaId, contenedorId: a.contenedorId }, porque: `con ${corto(a.nombre)}${b ? ` y ${corto(b.nombre)}` : ''}` };
			}
		} catch (e) {
			if (!(e instanceof SinCerebro)) throw e;
		}
	const [sug] = sugerirSitios(cosa, articulos, 1);
	if (!sug?.seguro) return null;
	const { porque, seguro: _, ...sitio } = sug;
	return { sitio, porque: `con ${porque.slice(0, 2).join(' y ')}` };
}

/** El sitio dicho, con su caja si la nombra («E1 balda 2, caja B», «el cubo de frenos»). Si no se sabe cuál, qué preguntarle. */
function leerSitio(dicho: string, plano: Plano): SitioCompra | { error: string } {
	const d = leerSitioDicho(dicho, plano);
	if (!d) return { error: `No sé qué sitio es «${dicho}». Pregúntale el código que tiene puesto (C3, A1…) y el cajón o balda.` };
	return 'varios' in d ? { error: `«${dicho}» puede ser: ${d.varios.join('; ')}. Pregúntale cuál.` } : { ...d, zonaId: null };
}
const estaEn = (a: SitioCompra, s: SitioCompra) => a.muebleId === s.muebleId && (s.nivel == null || a.nivel === s.nivel) && (s.contenedorId == null || a.contenedorId === s.contenedorId);

const mayus = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
/** «7 ud» de un juego son sus piezas, no siete juegos. */
const cuantas = (x: { nombre: string; cantidad: number; unidad: string }) => (/^(juego|kit)\b/i.test(x.nombre) && x.cantidad > 1 ? `un juego de ${x.cantidad} piezas` : `${x.cantidad.toLocaleString('es-ES')} ${x.unidad}`);

/** Lo que hay en un sitio, dicho entero y sin resumir: es una lista para fiarse de ella. */
function loQueHay(m: Plano['muebles'][number], sitio: SitioCompra, caja: Plano['contenedores'][number] | null, dentro: ArticuloInventario[], plano: Plano): { texto: string; voz: string } {
	const donde = `${conEn(sitioHablado(sitio, plano)!)}${caja ? ` (${caja.nombre.toLowerCase()})` : ''},`;
	const Donde = donde[0].toUpperCase() + donde.slice(1);
	const deAqui = plano.contenedores.filter((c) => c.muebleId === m.id && (sitio.nivel == null || c.nivel === sitio.nivel));
	const una = (x: ArticuloInventario) => `${x.nombre}${x.cantidad > 1 ? (/^(juego|kit)\b/i.test(x.nombre) ? ` (${x.cantidad} piezas)` : ` × ${x.cantidad.toLocaleString('es-ES')}${x.unidad === 'ud' ? '' : ` ${/^[a-z]{3,}[aeiou]$/.test(x.unidad) ? `${x.unidad}s` : x.unidad}`}`) : ''}`;
	if (!dentro.length) {
		const vacias = caja ? '' : deAqui.map((c) => c.nombre).join(', ');
		const t = `${Donde} no hay nada apuntado${vacias ? `, aunque ahí tienes las cajas ${vacias}, sin apuntar qué llevan` : ''}.`;
		return { texto: t, voz: t };
	}
	const cosas = `${dentro.length} ${dentro.length === 1 ? 'cosa' : 'cosas'}`;
	const grupos = new Map<string, ArticuloInventario[]>();
	const letra = (x: ArticuloInventario) => plano.contenedores.find((k) => k.id === x.contenedorId)?.letra ?? '';
	for (const x of [...dentro].sort((x, y) => (x.nivel ?? 99) - (y.nivel ?? 99) || letra(x).localeCompare(letra(y)))) {
		const c = caja ? undefined : plano.contenedores.find((k) => k.id === x.contenedorId);
		const k = [sitio.nivel == null ? (x.nivel == null ? 'Sin decir dónde' : nombreNivel(m, x.nivel)) : null, c ? `${CONTENEDORES[c.tipo]} ${c.letra}, ${c.nombre.toLowerCase()}` : null].filter(Boolean).join(', ');
		grupos.set(k, [...(grupos.get(k) ?? []), x]);
	}
	const texto = grupos.size === 1 && grupos.has('') ? `${Donde} hay ${cosas}: ${dentro.map(una).join('; ')}.` : `${Donde} hay ${cosas}.\n${[...grupos].map(([k, v]) => `${mayus(k || 'suelto')}: ${v.map(una).join('; ')}.`).join('\n')}`;
	// De viva voz, las primeras: nadie escucha dieciséis nombres seguidos
	const corto = (x: ArticuloInventario) => una(x).replace(/\s*\([^)]*\)/g, '');
	const voz =
		dentro.length <= 6
			? `${Donde} hay ${dentro.map(corto).join('; ')}.`
			: grupos.size > 1
				? `${Donde} hay ${cosas}. ${[...grupos].map(([k, v]) => `${k || 'Suelto'}: ${v.length}`).join('; ')}. La lista la tienes en pantalla.`
				: `${Donde} hay ${cosas}: ${dentro.slice(0, 5).map(corto).join('; ')}, y ${dentro.length - 5} más que tienes en pantalla.`;
	return { texto, voz };
}

/** Lo dictado, en líneas, avisando de lo que ya estaba apuntado en otra parte. */
async function lineasDictado(locals: Locals, h: NonNullable<OrdenJarvis['hay']>): Promise<string[]> {
	const [todos, plano] = await Promise.all([cargarInventario(locals.db), cargarPlano(locals.db)]);
	return h.cosas.map((c) => {
		const ya = articuloExistente({ nombre: c.nombre, marca: null }, todos.filter((x) => x.estado !== 'baja'));
		const otro = ya && (ya.muebleId || ya.zonaId) && !estaEn(ya, h.sitio) ? sitioHablado(ya, plano) : null;
		return `${c.nombre}${c.cantidad ? ` × ${c.cantidad.toLocaleString('es-ES')}` : ''}${otro ? (ya!.cantidad <= 1 && (c.cantidad ?? 1) <= 1 ? ` · estaba ${conEn(otro)}: la paso aquí` : ` · tienes más ${conEn(otro)}`) : ''}`;
	});
}

/** Adónde debería ir cada cosa de un sitio: con su igual, si lo hay; si no, donde la IA vea que pega. */
async function planOrden(sitio: SitioCompra, articulos: ArticuloInventario[], plano: Plano) {
	const suyas = articulos.filter((a) => estaEn(a, sitio)).slice(0, 40);
	const resto = articulos.filter((a) => !suyas.includes(a) && (a.muebleId || a.zonaId));
	const r = new Map<number, { sitio: SitioCompra; unir: number | null }>();
	const dudosas: ArticuloInventario[] = [];
	for (const a of suyas) {
		const igual = articuloExistente(a, resto);
		if (igual) r.set(a.id, { sitio: { muebleId: igual.muebleId, nivel: igual.nivel, zonaId: igual.zonaId, contenedorId: igual.contenedorId }, unir: igual.id });
		else dudosas.push(a);
	}
	const mapa = mapaSitios(plano.muebles, resto, 7, plano.contenedores).filter((x) => !(x.muebleId === sitio.muebleId && (sitio.nivel == null || x.nivel === sitio.nivel)));
	for (let k = 0; k < dudosas.length && mapa.length; k += 12) {
		const tanda = dudosas.slice(k, k + 12);
		const { cosas } = await elegir<{ cosas: Record<string, string> }>(
			[
				{ role: 'system', content: `Ordenas un taller mecánico. Estos son sus sitios y lo que hay en cada uno:\n${mapa.map((x) => x.texto).join('\n')}\n\nTe dan lo que hay en OTRO sitio, numerado, para ver qué está fuera de lugar. Para cada cosa elige el sitio donde un mecánico la buscaría: con las de su misma clase o uso (frenos con frenos, eléctrico con eléctrico, brocas con brocas).\n- «se_queda» si donde está ya la acompañan otras de su clase, o si en la lista no hay nada de su clase. Si está suelta entre cosas que no tienen que ver, muévela.\n- No amontones: a un cajón ya lleno no le mandes muchas cosas, ni nada grande (sargentos, máquinas, garrafas) a un cajón pequeño.\n- Un sitio vacío, solo si es del mueble donde pega.` },
				{ role: 'user', content: `Todo lo que hay junto: ${suyas.map((a) => a.nombre).join('; ')}.\n\nDime dónde va cada una de estas:\n${tanda.map((a, n) => `${n + 1}. ${a.nombre}${a.categoria ? ` (${a.categoria})` : ''}`).join('\n')}` }
			],
			{ type: 'object', properties: { cosas: { type: 'object', properties: Object.fromEntries(tanda.map((_, n) => [String(n + 1), { type: 'string', enum: [...mapa.map((x) => x.clave), 'se_queda'] }])), required: tanda.map((_, n) => String(n + 1)) } }, required: ['cosas'] }
		);
		tanda.forEach((a, n) => {
			const m = mapa.find((x) => x.clave === cosas?.[String(n + 1)]);
			if (m) r.set(a.id, { sitio: { muebleId: m.muebleId, nivel: m.nivel, zonaId: null, contenedorId: null }, unir: null });
		});
	}
	// Media balda al mismo cajón no es ordenar, es mudarla: eso ya está agrupado (y no cabría)
	const porDestino = Map.groupBy([...r].filter(([, d]) => !d.unir), ([, d]) => `${d.sitio.muebleId}-${d.sitio.nivel}`);
	for (const g of porDestino.values()) if ((suyas.length > 10 && g.length > 6) || (g.length > 3 && g.length > suyas.length * 0.6)) for (const [id] of g) r.delete(id);
	return { suyas, destinos: r };
}

// ─── Mirar ───────────────────────────────────────────────────────────────────

async function mirar(locals: Locals, nombre: string, a: Record<string, unknown>, vehiculos: VehiculoBot[], emitir: (e: EventoJarvis) => void, tal?: (texto: string, voz: string) => void): Promise<string> {
	const { db } = locals;
	const consulta = async (i: Omit<Extract<Intencion, { tipo: 'consulta' }>, 'tipo'>) => sinHtml(await responderConsulta(locals, { tipo: 'consulta', ...i }, ''));
	const veh = () => {
		const o = ordenDe('apuntar_km', { vehiculo: a.vehiculo, km: 1 }, vehiculos);
		return 'error' in o ? o : { id: (o as { i: { vehiculoId: number } }).i.vehiculoId };
	};
	switch (nombre) {
		case 'buscar_inventario': {
			const q = String(a.texto ?? '').trim();
			const [articulos, plano] = await Promise.all([cargarInventario(db), cargarPlano(db)]);
			const b = buscarPedido(q, articulos);
			const xs = [b.hay, b.relacionado, b.falta, b.quiza, b.otraMedida, b.parecido, b.suena].flat().map((x) => x.articulo);
			if (!xs.length) tal?.(`De «${q}» no hay nada apuntado.`, `De ${q} no hay nada apuntado.`);
			if (!xs.length) return `Nada con «${q}» en el inventario. Prueba como mucho una vez más con otra palabra; si no, di que no está apuntado.`;
			// Lo que nunca se ha contado no es que esté a cero
			const contadas = new Set((await db.selectDistinct({ id: s.stock.articuloId }).from(s.stock).where(inArray(s.stock.articuloId, xs.map((x) => x.id)))).map((x) => x.id));
			const linea = ({ articulo: x, nota }: { articulo: ArticuloInventario; nota?: string }, tras = ': ') => {
				const sitio = sitioHablado(x, plano);
				return `- ${[`${x.nombre}${x.marca && !x.nombre.includes(x.marca) ? ` (${x.marca})` : ''}${tras}${sitio ? conEn(sitio) : 'sin sitio apuntado'}`, contadas.has(x.id) ? `hay ${cuantas(x)}` : null, nota, x.estado !== 'ok' ? `estado: ${x.estado}${x.prestadaA ? ` a ${x.prestadaA}` : ''}` : null].filter(Boolean).join('; ')}`;
			};
			const lista = (ys: typeof b.hay) => ys.map((x) => linea(x)).join('\n');
			const breve = (ys: typeof b.hay, n = 3) => ys.slice(0, n).map(({ articulo: x }) => `${x.nombre}, ${((d) => (d ? conEn(d) : 'sin sitio apuntado'))(sitioHablado(x, plano))}`).join('; ');
			// Lo mismo, dicho para él: es la respuesta cuando no hay IA que la redacte
			const claro = b.hay.length
				? `Sí. ${b.hay.slice(0, 6).map((x) => mayus(linea(x, ', ').slice(2).replace(/; /g, ', ').replace(/, hay 1 ud\b/, '').replace(/(, hay [\d.,]+) ud\b/, '$1'))).join('.\n')}.`
				: b.falta.length
					? `Justo esa no: le falta a ${breve(b.falta)}.${b.quiza.length ? ` Mira en ${breve(b.quiza)}, que no tiene apuntado qué medidas trae.` : ''}`
					: b.quiza.length
						? `No me consta. Puede estar en ${breve(b.quiza)}, que no tiene apuntado qué medidas trae.`
						: b.otraMedida.length
							? `De esa medida no hay. De otras, sí: ${breve(b.otraMedida)}.`
							: `De «${q}» no hay nada apuntado.${b.relacionado.length || b.parecido.length ? ` Lo que sí hay es ${breve(b.relacionado.length ? b.relacionado : b.parecido)}.` : ''}`;
			tal?.(claro, claro);
			const primera = b.hay.find((x) => x.articulo.muebleId)?.articulo;
			if (primera) emitir({ t: 'enlace', texto: `Ver ${primera.nombre}`, href: `/inventario/plano?ver=${primera.id}` });
			const sinContar = xs.some((x) => !contadas.has(x.id)) ? '\n(Las que no dicen cuántas hay están sin contar: dilo solo si pregunta cuántas.)' : '';
			if (b.hay.length) return `SÍ hay:\n${lista(b.hay)}${b.falta.length ? `\nNo la traen:\n${lista(b.falta)}` : ''}${sinContar}`;
			if (b.relacionado.length) return `«${q}», tal cual, no hay ninguno apuntado. Con esa palabra hay esto, que es otra cosa o sirve para eso. Si pregunta por la cosa en sí, di que no hay y nombra esto como mucho de pasada; si pregunta qué tiene para eso, dilo:\n${lista(b.relacionado)}${sinContar}`;
			if (b.falta.length || b.quiza.length || b.otraMedida.length)
				return [
					`De «${q}», justo eso, NO consta.`,
					b.falta.length && `A estos les falta:\n${lista(b.falta)}`,
					b.quiza.length && `Puede que esté dentro de estos, que no tienen apuntado qué medidas traen (díselo, que lo mire ahí):\n${lista(b.quiza)}`,
					b.otraMedida.length && `De otra medida sí hay:\n${lista(b.otraMedida)}`,
					b.parecido.length && `Esto es otra cosa, dilo así si lo nombras:\n${lista(b.parecido)}`
				].filter(Boolean).join('\n');
			if (b.parecido.length) return `De «${q}» NO hay nada apuntado. Lo más parecido, que es otra cosa:\n${lista(b.parecido)}`;
			return `De «${q}» NO hay nada apuntado. Estas solo comparten una palabra. Si alguna es justo lo que busca, dila; si no, di solo que no está apuntado, sin nombrarlas:\n${lista(b.suena)}`;
		}
		case 'donde_guardar': {
			const q = String(a.cosa ?? '').trim();
			if (!q) return 'Falta qué es. Pregúntaselo.';
			const [todos, plano] = await Promise.all([cargarInventario(db), cargarPlano(db)]);
			const articulos = todos.filter((x) => x.estado !== 'baja');
			const suyas = buscarPedido(q, articulos, 6).hay.map((x) => x.articulo).filter((x) => x.muebleId || x.zonaId);
			if (suyas.length) {
				emitir({ t: 'enlace', texto: `Ver ${suyas[0].nombre}`, href: `/inventario/plano?ver=${suyas[0].id}` });
				const claro = suyas.length === 1 ? `Su sitio es ${sitioHablado(suyas[0], plano)}: ahí tienes ${suyas[0].nombre}.` : `Ya tienes sitio para eso. ${suyas.map((x) => `${mayus(x.nombre)}, ${conEn(sitioHablado(x, plano)!)}`).join('.\n')}.`;
				tal?.(claro, claro);
				return `Ya tiene sitio apuntado:\n${suyas.map((x) => `- ${x.nombre}: ${sitioHablado(x, plano)}`).join('\n')}`;
			}
			const r = await mejorSitio(q, articulos, plano);
			const donde = r && sitioHablado(r.sitio, plano);
			if (!donde) return 'No está en el inventario y no veo un sitio claro. Díselo y pregúntale dónde lo quiere poner.';
			if (r.sitio.muebleId) emitir({ t: 'enlace', texto: `Ver ${plano.muebles.find((m) => m.id === r.sitio.muebleId)?.codigo}`, href: `/inventario/mueble/${r.sitio.muebleId}` });
			const claro = `El mejor sitio es ${donde}, ${r.porque.replace(/^es /, 'que es ')}.`;
			tal?.(claro, claro);
			return `No está en el inventario. El mejor sitio: ${donde}. Por qué: ${r.porque}. Di ese sitio y ningún otro.`;
		}
		case 'que_hay_en': {
			const dicho = String(a.sitio ?? '');
			const [todos, plano] = await Promise.all([cargarInventario(db), cargarPlano(db)]);
			const articulos = todos.filter((x) => x.estado !== 'baja');
			const sitio = leerSitio(dicho, plano);
			if ('error' in sitio) {
				// «El altillo», «la zona de limpieza»: todos sus muebles
				const p = claves(dicho).filter((w) => w !== 'zona');
				const zonas = plano.zonas.filter((z) => claves(z.nombre).some((w) => p.includes(w)));
				if (!zonas.length) return sitio.error;
				const muebles = plano.muebles.filter((m) => zonas.some((z) => z.id === m.zonaId));
				const l = zonas.length === 1 ? zonas[0].nombre : dicho;
				const vacio = (n: number) => `${n === 1 ? 'un mueble' : `${n} muebles`}`;
				const con = muebles.map((m) => ({ m, xs: articulos.filter((x) => x.muebleId === m.id) })).filter((x) => x.xs.length);
				const sueltas = articulos.filter((x) => !x.muebleId && zonas.some((z) => z.id === x.zonaId));
				const claro = con.length ? `En ${dicho} hay cosas en ${con.map(({ m, xs }) => `${m.codigo} (${xs.length})`).join(', ')}${muebles.length > con.length ? `; los otros ${muebles.length - con.length} muebles están sin inventariar` : ''}.` : `Ahí hay ${vacio(muebles.length)}, y ${muebles.length === 1 ? 'está' : 'están todos'} sin inventariar.`;
				tal?.(claro, claro);
				return `Muebles de «${l}»: ${muebles.map((m) => `${m.codigo} (${m.nombre})`).join(', ') || 'ninguno'}.\n${con.length || sueltas.length ? [...con.map(({ m, xs }) => `- ${m.codigo}: ${xs.length} cosas: ${xs.slice(0, 10).map((x) => x.nombre).join('; ')}${xs.length > 10 ? '…' : ''}`), ...(sueltas.length ? [`- Suelto: ${sueltas.map((x) => x.nombre).join('; ')}`] : [])].join('\n') : 'No hay nada apuntado en ninguno: di eso, que están sin inventariar.'}`;
			}
			const m = plano.muebles.find((x) => x.id === sitio.muebleId)!;
			const caja = plano.contenedores.find((c) => c.id === sitio.contenedorId);
			const dentro = articulos.filter((x) => estaEn(x, sitio));
			emitir({ t: 'enlace', texto: `Abrir ${m.codigo}`, href: `/inventario/mueble/${m.id}` });
			const l = loQueHay(m, sitio, caja ?? null, dentro, plano);
			tal?.(l.texto, l.voz);
			return l.texto;
		}
		case 'resumen_inventario': {
			const [todos, plano] = await Promise.all([cargarInventario(db), cargarPlano(db)]);
			const articulos = todos.filter((x) => x.estado !== 'baja');
			const de = String(a.medidas_de ?? '').trim();
			const sistemas = de ? sistemaDicho(de) : [];
			if (!sistemas.length) {
				const por = plano.muebles.map((m) => ({ m, n: articulos.filter((x) => x.muebleId === m.id).length })).filter((x) => x.n).sort((x, y) => y.n - x.n);
				emitir({ t: 'enlace', texto: 'Abrir el inventario', href: '/inventario' });
				return `Hay ${articulos.length} cosas distintas apuntadas: ${por.map(({ m, n }) => `${n} en ${m.codigo}`).join(', ')}. ${plano.muebles.length - por.length} muebles están sin inventariar.`;
			}
			const filas = cobertura(articulos).filter((f) => sistemas.includes(f.sistema));
			if (!filas.length) return `No hay ${de} con las medidas apuntadas.`;
			const claro = filas.map((f) => `${f.titulo}: ${f.huecos.length ? `${f.huecos.length === 1 ? 'te falta' : 'te faltan'} ${f.huecos.map((v) => `${SISTEMAS[f.sistema].prefijo}${v.toLocaleString('es-ES')}`).join(', ')}` : 'no te falta ninguna'}`).join('.\n') + '.';
			tal?.(claro, claro);
			return `Medidas habituales que faltan entre la más pequeña y la más grande que tiene:\n${filas.map((f) => `- ${f.titulo}: tiene de ${f.celdas[0].v} a ${f.celdas.at(-1)!.v}; ${f.huecos.length ? `le faltan ${f.huecos.map((v) => `${SISTEMAS[f.sistema].prefijo}${v.toLocaleString('es-ES')}`).join(', ')}` : 'no le falta ninguna'}`).join('\n')}`;
		}
		case 'estado_vehiculo':
		case 'ficha_tecnica': {
			const v = veh();
			if ('error' in v) return v.error;
			emitir({ t: 'enlace', texto: nombre === 'ficha_tecnica' ? 'Abrir la ficha técnica' : 'Abrir el vehículo', href: `/flota/${v.id}?pestana=${nombre === 'ficha_tecnica' ? 'ficha' : 'mantenimiento'}` });
			return nombre === 'ficha_tecnica' ? consulta({ vehiculoId: v.id, tema: 'ficha', buscar: String(a.dato ?? '') }) : consulta({ vehiculoId: v.id, tema: 'vehiculo' });
		}
		case 'ver_agenda':
			emitir({ t: 'enlace', texto: 'Abrir la agenda', href: '/agenda' });
			return consulta({ vehiculoId: null, tema: 'agenda' });
		case 'ver_lista_compra':
			emitir({ t: 'enlace', texto: 'Abrir la lista', href: '/compras' });
			return consulta({ vehiculoId: null, tema: 'compras' });
		case 'ver_gastos':
			return consulta({ vehiculoId: null, tema: 'gasto' });
		case 'resumen_del_dia':
			return consulta({ vehiculoId: null, tema: 'general' });
	}
	return 'Esa herramienta no existe.';
}

// ─── Proponer ────────────────────────────────────────────────────────────────

const enLineas = (html: string) => {
	const [titulo, ...lineas] = sinHtml(html).split('\n').map((x) => x.trim()).filter(Boolean);
	return { titulo: titulo?.replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '') ?? '', lineas };
};

/** Para cambiar algo hay que saber qué es: lo que solo se parece no vale. */
function unaSola(que: string, todos: ArticuloInventario[]): ArticuloInventario | { error: string } {
	const xs = cualEs(que, todos.filter((x) => x.estado !== 'baja'));
	if (xs.length === 1) return xs[0];
	return { error: xs.length ? `Hay varias: ${xs.map((x) => x.nombre).join('; ')}. Pregúntale cuál.` : `«${que}» no está en el inventario, así que no se puede cambiar. Díselo.` };
}

async function preparar(locals: Locals, nombre: string, a: Record<string, unknown>, vehiculos: VehiculoBot[]): Promise<{ orden: OrdenJarvis; titulo: string; lineas: string[]; voz?: string; dictado?: boolean } | { error: string }> {
	const o = ordenDe(nombre, a, vehiculos);
	if ('error' in o) return o;
	const vehiculoId = o.clase === 'intencion' && 'vehiculoId' in o.i ? o.i.vehiculoId : o.clase === 'faena' ? o.vehiculoId : null;
	if (esAjeno(locals.yo, vehiculoId)) return { error: 'Ese vehículo es privado de otra persona: no se puede tocar. Díselo.' };
	const base = { jarvis: true as const, usuarioId: locals.yo?.id ?? 0, herramienta: nombre };

	if (o.clase === 'intencion') {
		if (o.i.tipo === 'mover') {
			const [todos, plano] = await Promise.all([cargarInventario(locals.db), cargarPlano(locals.db)]);
			const caja = leerQueMover(o.i.que, plano.contenedores, []);
			if (!caja || /^\S+$/.test(o.i.que)) {
				const c = unaSola(o.i.que, todos);
				if ('error' in c && !caja) return c;
				if (!('error' in c)) o.i.articuloId = c.id;
			}
		}
		const falta = faltanDatos(o.i);
		if (falta.length) return { error: `Falta ${falta.join(' y ')}. Pregúntaselo.` };
		const bot = await prepararOrden(locals, { i: o.i });
		const texto = textoOrden(bot, vehiculos);
		if (bot.mover?.error) return { error: sinHtml(texto) };
		const destino = bot.mover?.destino && sitioHablado({ ...bot.mover.destino, zonaId: null, contenedorId: bot.mover.destino.contenedorId ?? null }, await cargarPlano(locals.db));
		const vista = enLineas(texto);
		return { orden: { ...base, bot }, ...vista, ...(destino ? { voz: `${(vista.lineas[0] ?? 'Eso').split(' · ')[0]}, ${conA(destino)}` } : {}) };
	}

	if (o.clase === 'lo_que_hay' || o.clase === 'ordenar') {
		const [todos, plano] = await Promise.all([cargarInventario(locals.db), cargarPlano(locals.db)]);
		const sitio = leerSitio(o.sitio, plano);
		if ('error' in sitio) return sitio;
		if (o.clase === 'ordenar' && sitio.nivel == null) {
			// Un mueble entero de golpe acaba en cambiar cajones entre sí
			const m = plano.muebles.find((x) => x.id === sitio.muebleId)!;
			const llenos = nivelesMueble(m).map((n) => ({ n, c: todos.filter((x) => x.estado !== 'baja' && x.muebleId === m.id && x.nivel === n.numero).length })).filter((x) => x.c);
			if (llenos.length > 1) return { error: `Se ordena de ${nombreDeNivel(m)} en ${nombreDeNivel(m)}, no el mueble entero. Díselo y pregúntale por cuál empieza: ${llenos.map((x) => `${x.n.nombre.toLowerCase()} (${x.c} cosas)`).join(', ')}.` };
		}
		const donde = sitioHablado(sitio, plano)!;
		if (o.clase === 'lo_que_hay') {
			const hay = { sitio, donde, cosas: o.cosas };
			return { orden: { ...base, hay }, titulo: `Hay ${conEn(donde)}`, lineas: await lineasDictado(locals, hay), dictado: true, voz: vozDictado(donde, o.cosas, true) };
		}
		const { suyas, destinos } = await planOrden(sitio, todos.filter((x) => x.estado !== 'baja'), plano);
		if (!suyas.length) return { error: `En ${donde} no hay nada apuntado. Dile que primero te dicte lo que hay.` };
		// Por destino, para hacer un viaje a cada mueble y no uno por cosa
		const viajes = new Map<string, string[]>();
		const mover: NonNullable<OrdenJarvis['ordenar']> = [];
		for (const a of suyas) {
			const d = destinos.get(a.id);
			const va = d && sitioHablado(d.sitio, plano);
			if (!d || !va) continue;
			mover.push({ articuloId: a.id, ...d });
			viajes.set(va, [...(viajes.get(va) ?? []), a.nombre]);
		}
		if (!mover.length) return { error: `Todo lo de ${donde} está bien donde está: no hay un sitio mejor. Díselo.` };
		const orden = [...viajes].sort(([x], [y]) => x.localeCompare(y, 'es', { numeric: true }));
		const quedan = suyas.filter((a) => !destinos.has(a.id)).map((a) => a.nombre);
		const frase = ([d, xs]: [string, string[]], max = 99) => `${conA(d).replace(/^a/, 'A')}: ${xs.slice(0, max).join(', ')}${xs.length > max ? ` y ${xs.length - max} más` : ''}`;
		return {
			orden: { ...base, ordenar: mover },
			titulo: `Ordenar ${donde}`,
			lineas: [...orden.map((x) => frase(x)), ...(quedan.length ? [`Se quedan ahí: ${quedan.join(', ')}`] : [])],
			voz: `${orden.slice(0, 5).map((x) => frase(x, 4)).join('. ')}${orden.length > 5 ? '. El resto lo tienes en pantalla' : ''}. Cuando lo tengas colocado, dime vale y lo cambio en el inventario.`
		};
	}

	if (o.clase === 'cantidad' || o.clase === 'estado') {
		const [todos, plano] = await Promise.all([cargarInventario(locals.db), cargarPlano(locals.db)]);
		const x = unaSola(o.que, todos);
		if ('error' in x) return x;
		const sitio = sitioHablado(x, plano);
		const contada = (await locals.db.select({ id: s.stock.id }).from(s.stock).where(eq(s.stock.articuloId, x.id)).limit(1)).length > 0;
		const n = (v: number) => `${v.toLocaleString('es-ES')} ${x.unidad}`;
		const pie = sitio ? [`Está ${conEn(sitio)}`] : [];
		if (o.clase === 'cantidad') {
			if (o.quedan == null && !contada) return { error: `${x.nombre}: nunca se ha contado cuántas hay. Pregúntale cuántas quedan.` };
			const quedan = o.quedan ?? Math.max(0, x.cantidad - o.gastadas!);
			return {
				orden: { ...base, ajuste: { articuloId: x.id, ...(o.quedan != null ? { quedan: o.quedan } : { gastadas: o.gastadas }) } },
				titulo: 'Cambiar la cantidad',
				lineas: [`${x.nombre}: ${contada ? `de ${n(x.cantidad)} a ` : ''}${n(quedan)}`, ...pie, ...(x.stockMinimo != null && quedan <= x.stockMinimo ? ['Queda poco: sale en la lista de la compra'] : [])],
				voz: `${x.nombre}: ${quedan ? `${quedan === 1 ? 'queda' : 'quedan'} ${quedan.toLocaleString('es-ES')}` : 'no queda'}`
			};
		}
		const COMO = { reparar: 'para reparar', perdida: 'perdida', baja: 'fuera del inventario', ok: 'bien otra vez' } as const;
		// De tres cúteres se rompe uno: baja la cuenta, los otros dos siguen bien
		const fuera = o.estado !== 'ok' && x.cantidad > 1 && !/^(juego|kit)\b/i.test(x.nombre) ? Math.min(o.cuantas ?? 1, x.cantidad) : null;
		if (fuera && fuera < x.cantidad) return { orden: { ...base, ajuste: { articuloId: x.id, gastadas: fuera } }, titulo: 'Cambiar la cantidad', lineas: [`${x.nombre}: de ${n(x.cantidad)} a ${n(x.cantidad - fuera)}`, ...pie], voz: `${x.nombre}: quito ${fuera === 1 ? 'una' : fuera} y quedan ${(x.cantidad - fuera).toLocaleString('es-ES')}` };
		if (x.estado === o.estado) return { error: `${x.nombre} ya consta ${o.estado === 'ok' ? 'en buen estado' : `como ${COMO[o.estado]}`}: no hay nada que cambiar. Díselo así.` };
		return { orden: { ...base, ajuste: { articuloId: x.id, estado: o.estado } }, titulo: 'Cambiar cómo está', lineas: [`${x.nombre}: ${COMO[o.estado]}`, ...pie], voz: `${x.nombre}, ${COMO[o.estado]}` };
	}

	if (o.clase === 'faena') {
		const mias = (await opcionesFaena(locals)).filter((v) => !o.vehiculoId || v.id === o.vehiculoId);
		const opciones = mias.flatMap((v) => [...v.procedimientos.map((p) => ({ titulo: p.titulo, v, campo: 'procIds', id: p.id })), ...v.revisiones.map((r) => ({ titulo: r.titulo, v, campo: 'planIds', id: r.planId }))]);
		const elegida = elegirTrabajo(o.trabajo, opciones);
		if (!elegida) return { error: opciones.length ? `No hay ningún procedimiento «${o.trabajo}». Los que hay: ${opciones.slice(0, 25).map((x) => (o.vehiculoId ? x.titulo : `${x.titulo} (${x.v.alias})`)).join('; ')}. Si uno es claramente ese, vuelve a pedirlo con su nombre; si no, pregúntale.` : 'Ese vehículo no tiene procedimientos con herramientas apuntadas. Díselo.' };
		// El mismo trabajo en dos vehículos: que diga cuál
		const otros = new Set(opciones.filter((x) => x.titulo === elegida.titulo).map((x) => x.v.alias));
		if (otros.size > 1) return { error: `¿De qué vehículo? ${[...otros].join(' o ')}. Pregúntaselo.` };
		return { orden: { ...base, faena: { vehiculoId: String(elegida.v.id), [elegida.campo]: [String(elegida.id)] } }, titulo: `Preparar faena · ${elegida.v.alias}`, lineas: [elegida.titulo, 'Con su lista de herramientas, materiales y dónde está cada cosa'] };
	}

	// Compra hecha: cada cosa a su sitio, igual que en «He comprado algo»
	const [inventario, plano] = await Promise.all([cargarInventario(locals.db), cargarPlano(locals.db)]);
	const articulos = inventario.filter((x) => x.estado !== 'baja');
	const destino = o.sitio ? leerSitio(o.sitio, plano) : null;
	if (destino && 'error' in destino) return destino;
	const lineas: string[] = [];
	const voces: string[] = [];
	const cosas: Record<string, unknown>[] = [];
	for (const c of o.cosas) {
		const iguales = posiblesIguales(c.nombre, articulos);
		const igual = articuloExistente({ nombre: c.nombre, marca: null }, articulos) ?? (iguales.length === 1 ? iguales[0] : null);
		const suyo = igual && (igual.muebleId || igual.zonaId) ? igual : null;
		const sitio = suyo ?? destino;
		const nuevo = sitio ? null : await mejorSitio(c.nombre, articulos, plano);
		const va = sitio ?? nuevo?.sitio ?? null;
		const donde = va && sitioHablado(va, plano);
		const nombreCosa = igual?.nombre ?? c.nombre;
		voces.push(`${nombreCosa}${c.cantidad !== 1 ? `, ${c.cantidad.toLocaleString('es-ES')}` : ''}: ${donde ? `${suyo ? `su sitio es ${donde}` : conA(donde)}${nuevo ? `, ${nuevo.porque.charAt(0).toLowerCase()}${nuevo.porque.slice(1).replace(/\.$/, '')}` : ''}` : 'no sé dónde ponerlo; dime tú el sitio'}`);
		lineas.push([`${igual?.nombre ?? c.nombre}${c.cantidad !== 1 ? ` × ${c.cantidad.toLocaleString('es-ES')}` : ''}`, c.importeCent && locals.permisos.includes('dinero') ? euros(c.importeCent) : null, igual ? `se suma a lo que tienes${donde ? ` ${conEn(donde)}` : ''}` : donde ? conA(donde) : 'sin sitio todavía'].filter(Boolean).join(' · '));
		if (nuevo && donde) lineas.push(`Por qué ahí: ${nuevo.porque}`);
		cosas.push({ ...c, nombre: nombreCosa, ...describirCompra(c.nombre, articulos), articuloId: igual?.id ?? null, guardar: true, sitio: va && { muebleId: va.muebleId, nivel: va.nivel, zonaId: va.zonaId, contenedorId: va.contenedorId } });
	}
	const total = o.totalCent ?? o.cosas.reduce((t, c) => t + (c.importeCent ?? 0), 0);
	if (locals.permisos.includes('dinero')) lineas.push(total ? `Gasto: ${euros(total)}${o.tienda ? ` en ${o.tienda}` : ''}` : 'Sin precio: no se apunta ningún gasto');
	return { orden: { ...base, compra: { cosas: JSON.stringify(cosas), ...(o.totalCent ? { total: (o.totalCent / 100).toFixed(2).replace('.', ',') } : {}), ...(o.tienda ? { proveedor: o.tienda } : {}) } }, titulo: 'Compra hecha', lineas, voz: `${voces.join('. ')}${total && locals.permisos.includes('dinero') ? `. Gasto, ${euros(total)}` : ''}` };
}

const vozDictado = (donde: string, nuevas: CosaDictada[], primera: boolean) =>
	`${nuevas.length ? nuevas.map((c) => `${c.nombre}${c.cantidad ? `, ${c.cantidad.toLocaleString('es-ES')}` : ''}`).join('; ') + '. ' : ''}${primera ? `${nuevas.length ? '' : `Dime lo que hay ${conEn(donde)}. `}Cuando acabes, di «ya está»${nuevas.length ? '. ¿Qué más?' : '. ¿Qué ves?'}` : '¿Qué más?'}`;

/** Si dice precios y no que haga falta, ya está pagado. Un gasto sin cosas (la luz, la ITV) sigue siendo un gasto. */
const yaComprado = (x: string) => /(\beuros?\b|€)/i.test(x) && (/\b(compr\w+|bote|paquete|caja|tubo|juego)\b/i.test(x) || (x.match(/euros?\b|€/gi)?.length ?? 0) > 1) && !/\b(hay que|falta|faltan|tengo que|cuest|luz|agua|gas|seguro|itv|alquiler|repost|gasolina|gasoil|litros)/i.test(x);

/** Cómo se dice una propuesta en voz alta, sin gastar otro paso del modelo. */
const decir = (ps: Propuesta[]) =>
	`${ps.map((p) => p.voz ?? `${p.titulo.replace(/ · /g, ', ')}: ${p.lineas.filter((l) => !/^(Categoría|Sin precio|Con su lista|No lo cuadro)/.test(l)).slice(0, 4).map((l) => l.replace(/^- /, '')).join(', ')}`).join('. ')}${ps.some((p) => p.dictado || /dime vale/.test(p.voz ?? '')) ? '' : '. ¿Lo apunto?'}`;

// ─── Lo que no sale bien ─────────────────────────────────────────────────────

type Paso = { usa: string; con: string; sale: string; falta?: boolean };

/** Se guarda para la próxima revisión de Jarvis. Que falle el apunte no estropea la respuesta. */
export async function apuntarFallo(locals: Locals, f: { motivo: s.MotivoFallo; dicho: string; respuesta?: string; pasos?: Paso[]; nota?: string | null }) {
	try {
		const usuarioId = locals.yo?.id ?? 0;
		// Lo mismo dos veces (no lo sabía y además le dan a «no es eso») es un solo fallo
		const [ultimo] = await locals.db.select().from(s.jarvisFallos).where(eq(s.jarvisFallos.usuarioId, usuarioId)).orderBy(desc(s.jarvisFallos.id)).limit(1);
		if (ultimo && !ultimo.revisado && ultimo.dicho === f.dicho.slice(0, 1000)) {
			await locals.db.update(s.jarvisFallos).set({ motivo: f.motivo, nota: f.nota?.slice(0, 1000) || ultimo.nota }).where(eq(s.jarvisFallos.id, ultimo.id));
			return;
		}
		await locals.db.insert(s.jarvisFallos).values({
			usuarioId,
			motivo: f.motivo,
			dicho: f.dicho.slice(0, 1000),
			respuesta: (f.respuesta ?? '').slice(0, 1500),
			pasos: (f.pasos ?? []).slice(0, 12).map(({ usa, con, sale }) => ({ usa, con, sale })),
			nota: f.nota?.slice(0, 1000) || null
		});
	} catch (e) {
		console.error('Jarvis, apuntar fallo:', (e as Error).message);
	}
}

// ─── La conversación ─────────────────────────────────────────────────────────

const unSoloPrecio = (x: string) => (x.match(/euros?\b|€/gi)?.length ?? 0) <= 1 && !/\b(cada|por barba)\b/i.test(x);
const soloLista = (x: string) => /\bqu[eé]\s+(?:cosas\s+)?(?:hay|tengo|tenemos|guard|llev|qued|met[ií])/i.test(x) && !/\b(y|adem[aá]s|tambi[eé]n|luego|despu[eé]s)\b/i.test(x);

export interface Turno {
	rol: 'yo' | 'jarvis';
	texto: string;
}

export async function conversar(locals: Locals, ai: Ai | undefined, dicho: string, historial: Turno[], pendientes: number[], emitir: (e: EventoJarvis) => void) {
	dicho = bienEscrito(dicho); // «diez uve doble cuarenta» le sonaba a WD-40
	const vehiculos = await vehiculosBot(locals);
	const permitidas = herramientasPermitidas(locals.permisos);
	const fin = (texto: string, cerebro: 'casa' | 'nube' | 'reglas' = 'casa', aviso?: string, voz = texto) => emitir({ t: 'fin', texto, voz: propuestas.length ? paraLeer(voz) : vozCorta(paraLeer(voz)), cerebro, ...(aviso ? { aviso } : {}) });
	const pasos: Paso[] = [];
	/** Contesta y deja apuntado que esto no lo ha sabido hacer. */
	const fallar = async (motivo: s.MotivoFallo, texto: string, dijo = texto) => {
		await apuntarFallo(locals, { motivo, dicho, respuesta: dijo, pasos });
		return fin(texto);
	};
	const propuestas: Propuesta[] = [];

	const proponer = async (nombre: string, a: Record<string, unknown>) => {
		// «Dos rollos y uno de carrocero, ocho euros todo»: el modelo a veces le pone los ocho a cada cosa
		if (nombre === 'apuntar_compra_hecha' && Array.isArray(a.cosas)) {
			const con = (a.cosas as { precio_total?: unknown }[]).filter((c) => c?.precio_total);
			if (con.length > 1 && new Set(con.map((c) => String(c.precio_total))).size === 1 && unSoloPrecio(dicho)) {
				a = { ...a, total: con[0].precio_total, cosas: (a.cosas as Record<string, unknown>[]).map((c) => ({ ...c, precio_total: undefined })) };
			}
		}
		const p = await preparar(locals, nombre, a, vehiculos);
		if ('error' in p) return p;
		// Si corrige lo anterior, lo anterior deja de valer
		const sustituye: number[] = [];
		if (a.corrige === true || a.corrige === 'true')
			for (const id of pendientes) {
				const v = await leerAccion(locals, id);
				if (v?.orden.herramienta === nombre && (await marcar(locals, id, 'esperando', 'cancelada'))) sustituye.push(id);
			}
		const [f] = await locals.db.insert(s.botAcciones).values({ orden: { ...p.orden, dicho } as unknown as Record<string, unknown> }).returning({ id: s.botAcciones.id });
		const propuesta = { id: f.id, titulo: p.titulo, lineas: p.lineas, voz: p.voz, ...(p.dictado ? { dictado: true } : {}) };
		propuestas.push(propuesta);
		emitir({ t: 'propuesta', propuesta, sustituye });
		return { propuesta };
	};

	// Con una caja abierta, lo que diga es la lista (salvo que pregunte otra cosa)
	for (const id of pendientes) {
		const abierta = await leerAccion(locals, id);
		const hay = abierta?.orden.hay;
		if (!hay || abierta.estado !== 'esperando') continue;
		emitir({ t: 'paso', texto: 'Lo apunto en la lista' });
		let r: { que_es: string; cosas: unknown };
		try {
			r = await elegir([{ role: 'system', content: promptDictado(hay.donde, hay.cosas) }, { role: 'user', content: dicho }], ESQUEMA_DICTADO);
		} catch (e) {
			if (!(e instanceof SinCerebro)) throw e;
			return fin(`Eso último no lo he apuntado: la IA de casa ${e.message}. Repítemelo en un momento.`);
		}
		if (r.que_es === 'otra_cosa') break;
		const antes = new Map(hay.cosas.map((c) => [c.nombre, c.cantidad]));
		const cosas = aplicarDictado(hay.cosas, r.cosas);
		const nueva = { ...abierta.orden, hay: { ...hay, cosas } };
		await locals.db.update(s.botAcciones).set({ orden: nueva as unknown as Record<string, unknown> }).where(and(eq(s.botAcciones.id, id), eq(s.botAcciones.estado, 'esperando')));
		emitir({ t: 'propuesta', propuesta: { id, titulo: `Hay ${conEn(hay.donde)}`, lineas: await lineasDictado(locals, nueva.hay), dictado: true }, sustituye: [] });
		const cambiadas = cosas.filter((c) => !antes.has(c.nombre) || antes.get(c.nombre) !== c.cantidad);
		const van = `${cosas.length} ${cosas.length === 1 ? 'cosa' : 'cosas'} ${conEn(hay.donde)}`;
		if (r.que_es === 'terminado') return fin(`Son ${van}. ¿Lo guardo?`);
		const quitadas = hay.cosas.filter((c) => !cosas.some((x) => x.nombre === c.nombre));
		return fin(`Llevas ${van}. ¿Qué más?`, 'casa', undefined, `${quitadas.length ? `Fuera ${quitadas.map((c) => c.nombre).join(' y ')}. ` : ''}${cambiadas.length || quitadas.length ? '' : 'No he pillado nada nuevo. '}${vozDictado(hay.donde, cambiadas, false)}`);
	}

	const mensajes: MensajeIa[] = [
		{ role: 'system', content: promptJarvis(vehiculos, locals.hoy) },
		...historial.slice(-8).map((h): MensajeIa => ({ role: h.rol === 'yo' ? 'user' : 'assistant', content: h.texto.slice(0, 1500) })),
		{ role: 'user', content: yaComprado(dicho) ? `${dicho}\n(Dice lo que ha costado: es una compra ya hecha, no algo por comprar.)` : dicho }
	];
	const fuentes = [dicho, ...historial.map((h) => h.texto)];
	const vistas = new Map<string, string>();
	let haMirado = false;
	let insistido = false;
	let pidioPrecio = false;
	const desde = Date.now();
	try {
		for (let paso = 0; paso < MAX_PASOS && Date.now() - desde < MAX_MS; paso++) {
			// En el último paso ya no hay herramientas: que conteste con lo que tiene
			const ultimo = paso === MAX_PASOS - 1;
			if (ultimo) mensajes.push({ role: 'user', content: `Ya has mirado bastante y no puedes mirar más. Contesta ahora, en una o dos frases, a «${dicho}» con lo que te han dado las herramientas.` });
			const m = await pensar(mensajes, ultimo ? [] : paraModelo(permitidas));
			if (!m.tool_calls?.length) {
				// Una herramienta escrita como texto no es una respuesta
				const texto = /<\/?(tool_call|function|parameter)\b/i.test(m.content ?? '') ? '' : sinHtml(m.content ?? '').replace(/[*_`]+/g, '');
				// Pidió dos cosas y solo ha hecho la que se apunta: que conteste también la otra
				if (propuestas.length && !haMirado && !insistido && pideVarias(dicho) && pregunta(dicho)) {
					insistido = true;
					mensajes.push(m, { role: 'user', content: `Eso ya está propuesto. Falta contestar lo que preguntaba en «${dicho}»: míralo con las herramientas y dímelo.` });
					continue;
				}
				if (propuestas.length) {
					// Nunca «ya está apuntado»: manda lo propuesto; del modelo se guarda lo que añada
					const extra = !haMirado || sinRespaldo(texto, fuentes).length ? '' : (texto.match(/[^.!?\n]+(?:[.!?](?=\d)[^.!?\n]*)*[.!?]*/g) ?? []).filter((x) => !/\?\s*$|\b(apuntad|añadid|registrad|guardad|anotad|hech|propuest)[oa]s?\b|\bpropongo\b|\bpropuesta\b/i.test(x)).join(' ').replace(/\s+/g, ' ').trim();
					return fin([extra, decir(propuestas)].filter(Boolean).join(' '));
				}
				if (!texto) return fallar('liado', 'No te he entendido bien. ¿Me lo dices de otra forma?');
				const inventado = sinRespaldo(texto, fuentes);
				if (inventado.length) return fallar('inventado', 'Ese dato no lo tengo en la ficha técnica, y prefiero no decírtelo de memoria. Míralo en el manual y apúntalo en la ficha.', texto);
				// Aquí no hay propuesta: si dice que lo ha apuntado, no es verdad
				if (presumeDeApuntar(texto) && !pregunta(dicho) && ordenSencilla(dicho)?.herramienta !== 'buscar_inventario' && !pasos.some((p) => / ya consta /.test(p.sale))) return fallar('sin_dato', 'Eso no sé apuntarlo todavía, así que no he cambiado nada. Lo dejo anotado para la próxima revisión.', texto);
				if (pasos.some((p) => p.falta)) return fallar('sin_dato', texto);
				return fin(texto);
			}
			mensajes.push(m);
			let soloPropuestas = true;
			let lista = null as { texto: string; voz: string } | null;
			for (const c of m.tool_calls.slice(0, 8)) {
				const h = permitidas.find((x) => x.nombre === c.function.name);
				let a: Record<string, unknown> = {};
				try {
					a = JSON.parse(c.function.arguments || '{}') ?? {};
				} catch {}
				const clave = `${c.function.name} ${JSON.stringify(a)}`;
				let r: string;
				if (!h) r = 'No tienes esa herramienta: no está permitida para esta persona. Díselo.';
				else if (vistas.has(clave)) r = 'Esto ya lo has hecho: usa lo que te devolvió.';
				else {
					emitir({ t: 'paso', texto: h.mientras });
					// Con precios de por medio, comprado está; y si pedía dos cosas, que no se olvide de la otra
					const comprado = h.nombre === 'anadir_lista_compra' && yaComprado(dicho);
					try {
						if (comprado) {
							r = 'Ha dicho lo que ha costado: ya está comprado. Usa apuntar_compra_hecha.';
							soloPropuestas = false;
						} else if (h.nombre === 'apuntar_compra_hecha' && !pidioPrecio && /\d\s*€|\beuros?\b/i.test(dicho) && !(Array.isArray(a.cosas) && a.cosas.some((x: { precio_total?: unknown }) => x?.precio_total))) {
							// Los precios que ha dicho no se pierden; si aun así no los pone, a la segunda pasa y se ve en la propuesta
							pidioPrecio = true;
							soloPropuestas = false;
							mensajes.push({ role: 'tool', tool_call_id: c.id, content: `Ha dicho lo que ha costado («${dicho}»): repítelo con precio_total en cada cosa.` });
							continue;
						} else if (h.escribe) {
							const p = await proponer(h.nombre, a);
							r = 'error' in p ? p.error : `PROPUESTO, falta su visto bueno: ${p.propuesta.titulo}: ${p.propuesta.lineas.join('; ')}${!haMirado && pregunta(dicho) ? '. Además te preguntaba algo: míralo ahora y contéstalo' : ''}`;
							if ('error' in p) soloPropuestas = false;
						} else {
							// Mandan sus palabras: el modelo las cambia («sacapines» → «extractor de pines») y entonces no sale lo suyo
							const suyo = h.nombre === 'buscar_inventario' && !pideSitio(dicho) && !vistas.size ? ordenSencilla(dicho) : null;
							const conSuyas = suyo?.herramienta === 'buscar_inventario' && suyo.con.texto !== a.texto ? await mirar(locals, 'buscar_inventario', suyo.con, vehiculos, () => {}) : '';
							if (conSuyas.startsWith('SÍ hay')) a = suyo!.con;
							r = (await (h.nombre === 'buscar_inventario' && pideSitio(dicho) ? mirar(locals, 'donde_guardar', { cosa: a.texto }, vehiculos, emitir) : mirar(locals, h.nombre, a, vehiculos, emitir, (texto, voz) => (lista = { texto, voz })))).slice(0, 5000);
							soloPropuestas = false;
							haMirado = true;
						}
					} catch (e) {
						if ((e as { status?: number }).status) throw e;
						r = `No se ha podido: ${(e as Error).message}`;
						soloPropuestas = false;
					}
					vistas.set(clave, r);
				}
				fuentes.push(r);
				pasos.push({ usa: c.function.name, con: JSON.stringify(a).slice(0, 400), sale: r.slice(0, 400), falta: /^Nada con «|^No sé qué sitio|^No se ha podido|no l[oa] tengo en la ficha|No hay ningún (procedimiento|vehículo)/i.test(r) });
				mensajes.push({ role: 'tool', tool_call_id: c.id, content: r });
			}
			// «¿Qué hay en…?»: la lista, tal cual. El modelo, resumiendo, se come cosas
			if (lista && paso === 0 && m.tool_calls.length === 1 && m.tool_calls[0].function.name === 'que_hay_en' && soloLista(dicho)) return fin(lista.texto, 'casa', undefined, lista.voz);
			// Una sola cosa pedida y ya propuesta: no hace falta otro paso para decirlo
			if (soloPropuestas && (!haMirado || !pregunta(dicho)) && propuestas.length && (paso > 0 || !pideVarias(dicho) || m.tool_calls.length > 1)) return fin(decir(propuestas));
		}
		return propuestas.length ? fin(decir(propuestas)) : fallar('liado', 'Me he liado con eso. Dímelo por partes.');
	} catch (e) {
		if (!(e instanceof SinCerebro)) throw e;
		if (propuestas.length) return fin(decir(propuestas));
		return sinCasa(locals, ai, dicho, vehiculos, `La IA de casa ${e.message}: contesto en modo sencillo.`, {
			mirar: async (n, a) => {
				let claro = null as { texto: string; voz: string } | null;
				const r = await mirar(locals, n, a, vehiculos, emitir, (texto, voz) => (claro = { texto, voz }));
				return claro ?? { texto: r, voz: r };
			},
			proponer: async (n, a) => {
				const p = await proponer(n, a);
				return 'error' in p ? paraEl(p.error) : decir(propuestas);
			},
			puede: (n) => permitidas.some((x) => x.nombre === n),
			fin,
			proponerOrden
		});
	}

	async function proponerOrden(i: Intencion) {
		const bot = await prepararOrden(locals, { i });
		const texto = textoOrden(bot, vehiculos);
		if (bot.mover?.error) return sinHtml(texto);
		const orden: OrdenJarvis = { jarvis: true, usuarioId: locals.yo?.id ?? 0, herramienta: i.tipo, bot };
		const [f] = await locals.db.insert(s.botAcciones).values({ orden: orden as unknown as Record<string, unknown> }).returning({ id: s.botAcciones.id });
		const propuesta = { id: f.id, ...enLineas(texto) };
		emitir({ t: 'propuesta', propuesta, sustituye: [] });
		return decir([propuesta]);
	}
}

/** Los avisos de las herramientas le hablan al modelo («Pregúntale cuál»): sin modelo, se le dicen a él. */
const paraEl = (x: string) =>
	x
		.replace(/^- /gm, '')
		.replace(/ ?(?:Prueba como mucho|Díselo|Dilo así|Di (?:ese|eso|que|solo)|Si pregunta)[^\n]*/g, '')
		.replace(/Pregúntale cuál(?: es)?/g, '¿Cuál')
		.replace(/Pregúntale cuántas quedan/g, '¿Cuántas quedan')
		.replace(/Pregúnta(?:le|selo)(?: por)? ?/g, 'Dime ')
		.replace(/(¿Cuál|¿Cuántas quedan)\./g, '$1?')
		.trim();

/** Plan B, sin la IA de casa: el mismo intérprete del bot de Telegram (una cosa cada vez). */
async function sinCasa(
	locals: Locals,
	ai: Ai | undefined,
	dicho: string,
	vehiculos: VehiculoBot[],
	aviso: string,
	h: {
		mirar: (n: string, a: Record<string, unknown>) => Promise<{ texto: string; voz: string }>;
		proponer: (n: string, a: Record<string, unknown>) => Promise<string>;
		puede: (n: string) => boolean;
		fin: (t: string, c: 'nube' | 'reglas', aviso?: string, voz?: string) => void;
		proponerOrden: (i: Intencion) => Promise<string>;
	}
) {
	// Lo corriente del inventario va por reglas: es exacto y no gasta IA
	const o = ordenSencilla(dicho);
	const deVehiculo = buscarVehiculo(dicho, vehiculos) != null;
	if (o && !(deVehiculo && o.herramienta !== 'apuntar_compra_hecha')) {
		if (!h.puede(o.herramienta)) return h.fin('Eso no lo tienes permitido.', 'reglas', aviso);
		if (['apuntar_compra_hecha', 'cambiar_cantidad', 'cambiar_estado'].includes(o.herramienta)) return h.fin(await h.proponer(o.herramienta, o.con), 'reglas', aviso);
		const { texto, voz } = await h.mirar(o.herramienta, o.con);
		if (!o.siLoHay || texto.startsWith('Sí.')) return h.fin(paraEl(texto), 'reglas', aviso, paraEl(voz));
	}
	// «La llave inglesa grande», a secas: si es algo del inventario, quiere saber dónde está
	if (!o && !deVehiculo && dicho.trim().split(/\s+/).length < 9 && h.puede('buscar_inventario')) {
		const { texto, voz } = await h.mirar('buscar_inventario', { texto: dicho.replace(/^[¿\s]*(?:el|la|los|las|un|una|unos|unas)\s+|[?.!]+\s*$/gi, '').trim() });
		if (texto.startsWith('Sí.')) return h.fin(texto, 'reglas', aviso, voz);
	}
	let i = interpretarReglas(dicho, vehiculos);
	let cerebro: 'nube' | 'reglas' = 'reglas';
	if (ai && !(i.tipo === 'consulta' && i.tema === 'donde')) {
		try {
			const x = await interpretarConIa(ai, dicho, vehiculos, locals.hoy);
			if (x.tipo !== 'desconocido') ((i = x), (cerebro = 'nube'));
		} catch (e) {
			console.error('Jarvis, IA de la nube:', (e as Error).message);
		}
	}
	const hace = permisoIntencion(i);
	if (hace && !locals.permisos.includes(hace)) return h.fin('Eso no lo tienes permitido.', cerebro, aviso);
	// «Necesito purgar los frenos, ¿qué tengo?» pregunta: no es para la lista de la compra ni una tarea
	if (dicho.includes('?') && ['compra', 'tarea_local'].includes(i.tipo)) i = { tipo: 'desconocido', texto: dicho };
	if (i.tipo === 'desconocido' || i.tipo === 'ayuda') return h.fin(/^(?:abr[oe]|orden[ae]|ord[eé]na)|\binventario\b/i.test(dicho.trim())
			? 'Dictar cajones y ordenarlos necesita la IA de casa, y ahora no está. Lo demás del inventario sí: dónde está algo, dónde guardarlo, qué has comprado o cuánto queda.'
			: 'Eso, sin la IA de casa, no lo sé hacer. Sí puedo decirte dónde está o dónde va algo, qué hay en un cajón, y apuntar una compra, lo que queda, un cambio de sitio o una avería.', cerebro, aviso);
	if (i.tipo === 'consulta') {
		if (i.tema === 'donde' && i.buscar) {
			const { texto, voz } = await h.mirar(pideSitio(dicho) ? 'donde_guardar' : 'buscar_inventario', { texto: i.buscar, cosa: i.buscar });
			return h.fin(paraEl(texto), cerebro, aviso, paraEl(voz));
		}
		return h.fin(sinHtml(await responderConsulta(locals, i, '')), cerebro, aviso);
	}
	if (['repostaje', 'km', 'mantenimiento', 'reparacion', 'averia', 'mejora'].includes(i.tipo) && !('vehiculoId' in i && i.vehiculoId)) return h.fin('¿De qué vehículo? Dímelo todo junto, por favor.', cerebro, aviso);
	if ('vehiculoId' in i && esAjeno(locals.yo, i.vehiculoId)) return h.fin('Ese vehículo es de otra persona: solo puedes verlo.', cerebro, aviso);
	const falta = faltanDatos(i);
	if (falta.length) return h.fin(`Me falta ${falta.join(' y ')}. Dímelo todo junto, por favor.`, cerebro, aviso);
	return h.fin(await h.proponerOrden(i), cerebro, aviso);
}

// ─── El visto bueno ──────────────────────────────────────────────────────────

/** Una propuesta suya (las de otra persona, como si no existieran). */
async function leerAccion(locals: Locals, id: number) {
	const a = await locals.db.select().from(s.botAcciones).where(eq(s.botAcciones.id, id)).get();
	const orden = a?.orden as unknown as OrdenJarvis | undefined;
	return a && orden?.jarvis && orden.usuarioId === (locals.yo?.id ?? 0) ? { ...a, orden } : null;
}
const marcar = async (locals: Locals, id: number, de: s.EstadoBot, a: s.EstadoBot) =>
	(await locals.db.update(s.botAcciones).set({ estado: a }).where(and(eq(s.botAcciones.id, id), eq(s.botAcciones.estado, de))).returning({ id: s.botAcciones.id })).length > 0;

const comoForm = (x: Record<string, string | string[]>) => {
	const fd = new FormData();
	for (const [k, v] of Object.entries(x)) for (const y of Array.isArray(v) ? v : [v]) fd.append(k, y);
	return fd;
};

export async function decidir(locals: Locals, env: EnvBot, id: number, que: 'ok' | 'no' | 'deshacer'): Promise<{ estado: s.EstadoBot; href?: string; error?: string }> {
	const a = await leerAccion(locals, id);
	if (!a) return { estado: 'cancelada', error: 'Esto ya no existe' };
	const ahora = async () => (await leerAccion(locals, id))!.estado;
	const { orden } = a;
	const era = () => ({ dicho: orden.dicho ?? '', respuesta: `Propuse ${orden.herramienta}`, pasos: [{ usa: orden.herramienta, con: JSON.stringify(orden.bot?.i ?? orden.compra ?? orden.hay ?? orden.faena ?? orden.ordenar ?? orden.ajuste ?? {}).slice(0, 400), sale: '' }] });
	if (que === 'no') {
		if (!(await marcar(locals, id, 'esperando', 'cancelada'))) return { estado: await ahora(), error: 'Ya estaba decidido' };
		await apuntarFallo(locals, { motivo: 'rechazado', ...era() });
		return { estado: 'cancelada' };
	}
	if (que === 'deshacer') {
		if (!(await marcar(locals, id, 'hecha', 'deshecha'))) return { estado: await ahora(), error: 'No hay nada que deshacer' };
		try {
			await deshacer(locals, env, a.hecho);
		} catch (e) {
			await marcar(locals, id, 'deshecha', 'hecha');
			return { estado: 'hecha', error: `No he podido deshacerlo: ${(e as Error).message}` };
		}
		await apuntarFallo(locals, { motivo: 'deshecho', ...era() });
		return { estado: 'deshecha' };
	}
	// Los permisos pueden haber cambiado desde que se propuso
	const hace = orden.bot ? permisoIntencion(orden.bot.i) : 'inventario';
	if (hace && !locals.permisos.includes(hace)) return { estado: a.estado, error: 'Eso ya no lo tienes permitido' };
	if (!(await marcar(locals, id, 'esperando', 'hecha'))) return { estado: await ahora(), error: 'Ya estaba decidido' };
	try {
		let r: { hecho: s.HechoBot[]; href: string };
		if (orden.compra) {
			const c = await registrarCompra(locals, comoForm(orden.compra));
			r = { hecho: c.hecho, href: c.articuloIds.length === 1 ? `/inventario/plano?ver=${c.articuloIds[0]}` : '/inventario' };
		} else if (orden.hay) {
			if (!orden.hay.cosas.length) throw new Error('La lista está vacía: dime qué hay');
			r = { hecho: await guardarLoQueHay(locals, orden.hay.sitio, orden.hay.cosas), href: `/inventario/mueble/${orden.hay.sitio.muebleId}` };
		} else if (orden.ordenar) {
			r = { hecho: await reubicar(locals, orden.ordenar), href: '/inventario/plano' };
		} else if (orden.ajuste) {
			r = { hecho: await ajustarArticulo(locals, orden.ajuste), href: `/inventario/plano?ver=${orden.ajuste.articuloId}` };
		} else if (orden.faena) {
			const f = await crearFaena(locals, comoForm(orden.faena));
			r = { hecho: [{ t: 'faena', id: f }], href: `/faenas/${f}` };
		} else r = await ejecutarOrden(locals, env, orden.bot!);
		await locals.db.update(s.botAcciones).set({ hecho: r.hecho }).where(eq(s.botAcciones.id, id));
		return { estado: 'hecha', href: r.href };
	} catch (e) {
		await marcar(locals, id, 'hecha', 'esperando');
		return { estado: 'esperando', error: (e as Error).message || 'No se ha podido apuntar' };
	}
}

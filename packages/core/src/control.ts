// Control del inventario: lo que caduca, lo que hay que comprobar, los juegos incompletos y los datos que hay que arreglar.
import { adivinarTipo } from './altaRapida';
import { diasEntre, sumarMeses } from './fechas';
import { bajoMinimo } from './inventario';
import { describirMedida, type Medida } from './medidas';

export interface ArticuloControl {
	id: number;
	tipo: string;
	nombre: string;
	categoria: string | null;
	estado: string;
	cantidad: number;
	stockMinimo: number | null;
	medidas: Medida[];
	controlMeses: number | null;
	caducidad: string | null;
	notas: string | null;
	muebleId: number | null;
	zonaId: number | null;
	/** De paso: no es del taller, así que no se le pide mínimo. */
	paso?: string | null;
}
export interface ControlHecho {
	articuloId: number;
	fecha: string;
	apta: boolean;
}

export interface EstadoControl {
	nivel: 'nunca' | 'no_apta' | 'vencido' | 'pronto' | 'ok';
	ultima: string | null;
	proxima: string | null;
}

/** Cómo está de comprobada una herramienta (null si no lleva control). */
export function estadoControl(a: { id: number; controlMeses: number | null }, controles: ControlHecho[], hoy: string, avisoDias = 30): EstadoControl | null {
	if (!a.controlMeses) return null;
	const ultima = controles.filter((c) => c.articuloId === a.id).reduce<ControlHecho | null>((m, c) => (!m || c.fecha >= m.fecha ? c : m), null);
	if (!ultima) return { nivel: 'nunca', ultima: null, proxima: null };
	const proxima = sumarMeses(ultima.fecha, a.controlMeses);
	const dias = diasEntre(hoy, proxima);
	return { nivel: !ultima.apta ? 'no_apta' : dias < 0 ? 'vencido' : dias <= avisoDias ? 'pronto' : 'ok', ultima: ultima.fecha, proxima };
}

/** «Extractor de válvulas (maletín rojo)» y «Extractor de válvulas» son lo mismo dos veces. */
const nombreBase = (n: string) =>
	n
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/\(.*?\)/g, ' ')
		.replace(/^maletin de /, '')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

// Empieza por el nombre de una herramienta: «Llave de filtro» no es un filtro, ni «Cinta métrica» una cinta que se gasta
const ES_UTIL = /^(llaves?|juego|kit|maletin|util|utiles|alicates?|extractor|extractores|comprobador|medidor|galgas?|bomba|desmontable|abocardador|curvadora|pistola|cargador|soldador|purgador|engrasador|cepillos?|agujas?|cortador|pinzas?|carraca|vasos?|puntas|cinta metrica|pasacables|tensor|retractor|peine|esmerilador|bateria|lampara|tijeras|cuter|revienta ?tuercas|rompe ?tuercas|corta ?\w+|saca ?\w+|quita ?\w+)\b/;

/** Una herramienta que en realidad se gasta (cinta, guantes, terminales): su tipo de verdad, o null si está bien. */
export function tipoSospechoso(a: { tipo: string; nombre: string }): 'consumible' | 'recambio' | null {
	if (a.tipo !== 'herramienta') return null;
	const n = nombreBase(a.nombre);
	if (ES_UTIL.test(n)) return null;
	const t = adivinarTipo(a.nombre.split(/\s+/).slice(0, 2).join(' '));
	return t === 'herramienta' ? null : t;
}

export interface RevisionInventario<A> {
	controles: { a: A; e: EstadoControl }[];
	caducan: { a: A; dias: number }[];
	incompletos: { a: A; faltan: string[] }[];
	perdidas: A[];
	reparar: A[];
	bajos: A[];
	sinMinimo: A[];
	repetidos: { nombre: string; lista: A[] }[];
	malTipo: { a: A; seria: 'consumible' | 'recambio' }[];
	porConfirmar: A[];
	sinSitio: A[];
	/** Lo que pide hacer algo ya (para el número de la pestaña). */
	urgentes: number;
}

export function revisarInventario<A extends ArticuloControl>(articulos: A[], controles: ControlHecho[], hoy: string): RevisionInventario<A> {
	const vivos = articulos.filter((a) => a.estado !== 'baja');
	const PESO = { no_apta: 0, vencido: 1, nunca: 2, pronto: 3, ok: 4 };
	const conControl = vivos
		.flatMap((a) => {
			const e = estadoControl(a, controles, hoy);
			return e ? [{ a, e }] : [];
		})
		.sort((x, y) => PESO[x.e.nivel] - PESO[y.e.nivel] || (x.e.proxima ?? '').localeCompare(y.e.proxima ?? ''));
	// Lo gastado del todo ya no caduca
	const caducan = vivos
		.flatMap((a) => (a.caducidad && a.cantidad > 0 ? [{ a, dias: diasEntre(hoy, a.caducidad) }] : []))
		.filter((x) => x.dias <= 90)
		.sort((x, y) => x.dias - y.dias);
	const porNombre = new Map<string, A[]>();
	for (const a of vivos) if (a.tipo === 'herramienta') porNombre.set(nombreBase(a.nombre), [...(porNombre.get(nombreBase(a.nombre)) ?? []), a]);
	const incompletos = vivos.flatMap((a) => {
		const faltan = a.medidas.filter((m) => m.faltan).map((m) => describirMedida({ ...m, valores: m.faltan!, faltan: null }));
		return faltan.length ? [{ a, faltan }] : [];
	});
	const perdidas = vivos.filter((a) => a.estado === 'perdida');
	const reparar = vivos.filter((a) => a.estado === 'reparar');
	const gastables = vivos.filter((a) => a.tipo !== 'herramienta');
	return {
		controles: conControl,
		caducan,
		incompletos,
		perdidas,
		reparar,
		bajos: gastables.filter((a) => bajoMinimo(a, a.cantidad)),
		sinMinimo: gastables.filter((a) => a.stockMinimo == null && !a.paso && !(a.tipo === 'recambio' && a.cantidad <= 0)),
		repetidos: [...porNombre.entries()].filter(([, l]) => l.length > 1).map(([nombre, lista]) => ({ nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), lista })),
		malTipo: vivos.flatMap((a) => {
			const seria = tipoSospechoso(a);
			return seria ? [{ a, seria }] : [];
		}),
		porConfirmar: vivos.filter((a) => /a confirmar|sin confirmar|por confirmar|probable/i.test(a.notas ?? '')),
		sinSitio: vivos.filter((a) => !a.muebleId && !a.zonaId),
		urgentes: conControl.filter((x) => x.e.nivel === 'no_apta' || x.e.nivel === 'vencido').length + caducan.filter((x) => x.dias <= 30).length + perdidas.length
	};
}

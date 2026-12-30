import { cifrar } from './buscar';

/**
 * Las frases corrientes del inventario, sin ninguna IA: para cuando el cerebro de casa no contesta.
 * Devuelve la misma herramienta y los mismos datos que habría pedido el modelo, o null si no la conoce.
 */
export interface OrdenSencilla {
	herramienta: 'que_hay_en' | 'donde_guardar' | 'buscar_inventario' | 'resumen_inventario' | 'apuntar_compra_hecha' | 'cambiar_cantidad' | 'cambiar_estado';
	con: Record<string, unknown>;
	/** Solo si aparece: «necesito X» y no lo hay es para la lista de la compra. */
	siLoHay?: boolean;
}

const sinArticulo = (x: string) => x.trim().replace(/^(?:el|la|los|las|un|una|unos|unas|mi|mis|alg[uú]n|alguna)\s+/i, '').replace(/[\s?.!,]+$/, '');
const mayus = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const NUM = '(?:\\d+(?:[.,]\\d+)?|(?:un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|diecis[eé]is|diecisiete|dieciocho|diecinueve|veinte|veinti[a-zéó]+|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien)(?:\\s+y\\s+(?:un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))?)';
const numero = (x: string): number | null => {
	if (/^una?$/i.test(x.trim())) return 1;
	const m = cifrar(x).match(/^\s*(\d+(?:[.,]\d+)?)\s*$/)?.[1];
	return m ? Number(m.replace(',', '.')) : null;
};
const PRECIO = new RegExp(`(?:\\s*\\b(?:por|a)\\s+|\\s+|^)(${NUM})\\s*(?:€|euros?\\b)(?:\\s+(?:con\\s+)?(\\d{2})\\b)?\\s*(cada\\s+un[oa]|la\\s+unidad|todo|en\\s+total|l[oa]s\\s+(?:dos|tres|cuatro))?`, 'i');
/** «A cuatro cincuenta cada uno», «9,95»: un precio aunque no diga euros. */
const SIN_EUROS = new RegExp(`(?:\\s*\\b(?:por|a)\\s+)(${NUM})(?:\\s+(?:con\\s+)?(\\d{2}|(?:diez|veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)(?:\\s+y\\s+cinco)?))?\\s+(cada\\s+un[oa]|la\\s+unidad)|^(\\d+[.,]\\d{2})$`, 'i');
const ENVASE = /^(?:botes?|latas?|botellas?|unidades|rollos?|sprays?)\s+de\s+/i;

/** «Necesito purgar los frenos» no busca nada que se llame así. */
const HACER = /^\p{L}+(?:ar|er|ir)(?:l[oa]s?)?(?:\s|$)/iu;

function compra(texto: string): OrdenSencilla | null {
	let t = texto.replace(/[.!\s]+$/, '');
	const sitio = t.match(/[,\s]+(?:y\s+)?(?:l[oa]s?\s+)?(?:he\s+)?(?:dejad[oa]s?|guardad[oa]s?|puest[oa]s?|metid[oa]s?|dejo|guardo|pongo|meto)\s+en\s+(.+)$/i);
	if (sitio) t = t.slice(0, sitio.index);
	// La tienda va con mayúscula; «en casa» o «en oferta» no lo son
	const tienda = t.match(/\s+en\s+(?:el\s+|la\s+)?(\p{Lu}[\p{L}\d&'.-]*(?:\s+\p{Lu}[\p{L}\d&'.-]*)*)/u);
	if (tienda) t = t.replace(tienda[0], '');
	const cosas: { nombre: string; cantidad?: number; precio_total?: number }[] = [];
	const precios: { de: number; euros: number; cada: boolean; suelto: boolean }[] = [];
	// El «y» de «seis y medio» o «treinta y dos euros» no separa cosas
	const trozos = t.split(/,\s+|\s+y\s+(?!medi[oa]\b|(?:un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\s*(?:€|euros?\b))/i);
	for (let trozo of trozos) {
		const u = trozo.match(new RegExp(`^(${NUM})\\s+(?:unidades|uds?|piezas)$`, 'i'));
		if (u && cosas.length) {
			cosas[cosas.length - 1].cantidad = numero(u[1]) ?? 1;
			continue;
		}
		const e = trozo.match(PRECIO);
		const s = e ? null : trozo.trim().match(SIN_EUROS);
		const p = e ?? (s && [s[0], s[1] ?? s[4], s[2] && String(numero(s[2])), s[3]]);
		if (p) trozo = trozo.replace(p[0]!, ' ').trim();
		const resto = trozo.trim();
		if (resto && !/^(?:cada\s+un[oa]|todo|en\s+total)$/i.test(resto)) {
			const c = resto.match(new RegExp(`^(${NUM}|un\\s+par\\s+de)\\s+(.+)$`, 'i'));
			const cantidad = c ? (/par/i.test(c[1]) ? 2 : numero(c[1])) : null;
			const nombre = (c && cantidad != null ? c[2] : resto.replace(/^(?:unos|unas|el|la|los|las|m[aá]s)\s+/i, '')).replace(ENVASE, '').trim();
			if (nombre.length < 2) return null;
			cosas.push({ nombre: mayus(nombre), ...(cantidad ? { cantidad } : {}) });
		}
		if (p) {
			const n = numero(p[1]!);
			if (n == null) return null;
			precios.push({ de: cosas.length - 1, euros: n + (p[2] ? Number(p[2]) / 100 : 0), cada: /cada|unidad/i.test(p[3] ?? ''), suelto: !resto || /todo|total|l[oa]s/i.test(p[3] ?? '') });
		}
	}
	if (!cosas.length || precios.some((p) => p.de < 0)) return null;
	const junto = cosas.length > 1 && precios.length === 1 && precios[0].suelto && !precios[0].cada;
	if (!junto) for (const p of precios) cosas[p.de].precio_total = Math.round(p.euros * (p.cada ? (cosas[p.de].cantidad ?? 1) : 1) * 100) / 100;
	return { herramienta: 'apuntar_compra_hecha', con: { cosas, ...(junto ? { total: precios[0].euros } : {}), ...(tienda ? { tienda: tienda[1] } : {}), ...(sitio ? { sitio: sitio[1].trim() } : {}) } };
}

export function ordenSencilla(dicho: string): OrdenSencilla | null {
	const t = dicho.trim().replace(/^(?:oye|hola|jarvis|a ver|vale)[\s,:]+/gi, '').replace(/^jarvis[\s,:]+/i, '').replace(/^¿\s*/, '');
	let m: RegExpMatchArray | null;
	if ((m = t.match(/^(?:dime\s+)?(?:qu[eé]\s+(?:hay|tengo|tenemos|guardo)|lo\s+que\s+hay)\s+(?:dentro\s+del?|en)\s+(.+?)[\s?.]*$/i))) return { herramienta: 'que_hay_en', con: { sitio: sinArticulo(m[1]) } };
	if (/^cu[aá]ntas\s+cosas\s+(?:hay|tengo|tenemos)/i.test(t)) return { herramienta: 'resumen_inventario', con: {} };
	if ((m = t.match(/^qu[eé]\s+(.+?)\s+(?:me|nos)\s+faltan?[\s?.]*$/i))) return { herramienta: 'resumen_inventario', con: { medidas_de: m[1] } };
	if ((m = t.match(/^qu[eé]\s+(?:me|le)\s+faltan?\s+(?:en|a|al|de)\s+(.+?)[\s?.]*$/i)) && /\b(?:juego|vasos?|llaves?|brocas?|allen|torx|puntas?)\b/i.test(m[1])) return { herramienta: 'resumen_inventario', con: { medidas_de: sinArticulo(m[1]) } };
	if ((m = t.match(/^qu[eé]\s+(?:tengo|tenemos|hay)\s+de\s+(.+?)[\s?.]*$/i))) return { herramienta: 'buscar_inventario', con: { texto: sinArticulo(m[1]) } };
	const guardar = /(?:guardo|guardamos|meto|pongo|dejo|va|van|coloco|guardar[ií]as?|pondr[ií]as?)/.source;
	if ((m = t.match(new RegExp(`^(?:tengo|he\\s+encontrado|acabo\\s+de\\s+encontrar)\\s+(.+?)(?:\\s+(?:en\\s+la\\s+mano|suelt[oa]s?|por\\s+aqu[ií]))?\\s*[,.;]?\\s+¿?\\s*d[oó]nde\\s+(?:l[oa]s?\\s+)?${guardar}[\\s?.]*$`, 'i')))) return { herramienta: 'donde_guardar', con: { cosa: sinArticulo(m[1]).replace(/^(?:botes?|latas?|botellas?)\s+de\s+/i, '') } };
	if ((m = t.match(new RegExp(`^d[oó]nde\\s+(?:l[oa]s?\\s+)?${guardar}\\s+(.+?)[\\s?.]*$`, 'i')))) return { herramienta: 'donde_guardar', con: { cosa: sinArticulo(m[1]).replace(/^(?:botes?|latas?|botellas?)\s+de\s+/i, '') } };
	if ((m = t.match(/^(?:hoy\s+|ayer\s+)?(?:me\s+)?(?:he\s+|hemos\s+)?(?:comprado|compr[eé]|compramos|pillado)\s+(?:hoy\s+|ayer\s+)?(.+)$/i))) return t.includes('?') ? null : compra(m[1]);
	if (!t.includes('?')) {
		if ((m = t.match(new RegExp(`^(?:(?:ya\\s+)?(?:solo\\s+)?(?:me\\s+|nos\\s+)?quedan?)\\s+(?:solo\\s+)?(${NUM})\\s+(.+?)[\\s.]*$`, 'i')))) return { herramienta: 'cambiar_cantidad', con: { que: m[2].replace(ENVASE, ''), quedan: numero(m[1]) } };
		if ((m = t.match(new RegExp(`^(?:he|hemos)\\s+(?:usado|gastado)\\s+(${NUM})\\s+(?!euros?\\b|€)(.+?)[\\s.]*$`, 'i')))) return { herramienta: 'cambiar_cantidad', con: { que: m[2].replace(ENVASE, ''), gastadas: numero(m[1]) } };
		if ((m = t.match(new RegExp(`^(?:he|hemos)\\s+(?:usado|gastado)\\s+(.+?)[\\s,;.]+(?:y\\s+)?(?:ya\\s+)?(?:solo\\s+)?(?:me\\s+)?quedan?\\s+(?:solo\\s+)?(${NUM})\\b`, 'i')))) return { herramienta: 'cambiar_cantidad', con: { que: sinArticulo(m[1]), quedan: numero(m[2]) } };
		if ((m = t.match(/^(?:ya\s+)?ha\s+aparecido\s+(.+?)[\s.]*$/i))) return { herramienta: 'cambiar_estado', con: { que: sinArticulo(m[1]), estado: 'bien' } };
		if ((m = t.match(/^se\s+(?:me\s+|nos\s+)?ha\s+(roto|estropeado|perdido)\s+(.+?)[\s.]*$/i))) return { herramienta: 'cambiar_estado', con: { que: sinArticulo(m[2]), estado: /perd/i.test(m[1]) ? 'perdida' : 'rota' } };
		if ((m = t.match(/^(?:he|hemos)\s+(perdido|tirado|vendido|arreglado|encontrado)\s+(.+?)[\s.]*$/i))) return { herramienta: 'cambiar_estado', con: { que: sinArticulo(m[2]), estado: /perd/i.test(m[1]) ? 'perdida' : /tir|vend/i.test(m[1]) ? 'tirada' : 'bien' } };
	}
	if (/^(?:cu[aá]nt|qu[eé]|hay|queda|tengo|tenemos)/i.test(t) && /\b(?:tareas?|aver[ií]as?|agenda|citas?|pendientes?|compr(?:ar|as?|ad[oa]s?)|gast\w*|kil[oó]metros|km|veh[ií]culos?|coches?|motos?|itv|seguros?|dinero|que\s+hacer)\b/i.test(t)) return null;
	// «Con qué aprieto a 25 Nm»: el buscador elige la dinamométrica por el par
	if ((m = t.match(/^con\s+qu[eé]\s.*?\b(?:a\s+)?(\d+(?:[.,]\d+)?\s*(?:nm|newtons?\s*(?:por\s+)?metros?))\b[\s?.]*$/i))) return { herramienta: 'buscar_inventario', con: { texto: m[1] } };
	// «Necesito la carraca, ¿dónde la tengo?» · «Torx 30, ¿dónde?» · «Llave de 13, que la necesito»
	if ((m = t.match(/^(?:necesito\s+|me\s+hace\s+falta\s+)?(.+?)\s*[,.;]?\s+¿?\s*(?:d[oó]nde(?:\s+(?:l[oa]s?\s+)?(?:tengo|tenemos|est[aá]n?|hay))?|(?:l[oa]s?\s+)?(?:tengo|tenemos|hay)|que\s+l[oa]s?\s+necesito)[\s?.]*$/i)) && !/^(?:d[oó]nde|qu[eé]|cu[aá]nt|tengo|c[oó]mo|cu[aá]l)/i.test(t) && !/¿|\bqu[eé]\b/i.test(m[1]) && !HACER.test(m[1])) return { herramienta: 'buscar_inventario', con: { texto: sinArticulo(m[1]) } };
	if ((m = t.match(/^(?:necesito|me\s+hace\s+falta)\s+([^?]+?)[\s.]*$/i)) && !HACER.test(m[1])) return { herramienta: 'buscar_inventario', con: { texto: sinArticulo(m[1]) }, siLoHay: true };
	if ((m = t.match(/^(?:d[oó]nde\s+(?:est[aá]n?|tengo|tenemos|hay|dej[eé]|guard[eé])|cu[aá]nt[oa]s\s+(?=.+\s(?:tengo|tenemos|hay|quedan|me\s+quedan|nos\s+quedan)\b)|qu[eé]\s+(?=.+\s(?:tengo|tenemos|hay)\b)|b[uú]scame|busca|dame|(?:tenemos|tengo|tienes|hay|(?:me\s+|nos\s+)?quedan?)(?=.*\?))\s*(.+?)(?:\s+(?:tengo|tenemos|hay|quedan|me\s+quedan|nos\s+quedan))?[\s?.]*$/i)))
		return { herramienta: 'buscar_inventario', con: { texto: sinArticulo(m[1].replace(/^(?:(?:el|la|los|las)\s+)?(?:tema\s+de|m[aá]s|metros?\s+de|(?:botes?|rollos?|cajas?|litros?)\s+de|(?:herramientas?|cosas)(?:\s+de)?)\s+(?=\S)/i, '')) } };
	return null;
}

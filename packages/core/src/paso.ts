// Lo que está «de paso»: se queda hasta un día y luego se monta, se devuelve o se va a casa. Sin fecha, se queda para siempre.
import { diasEntre, sumarDias, sumarMeses } from './fechas';
import { mismoSitio, type SitioCompra } from './compra';
import type { MotivoPaso } from './schema';

export const MOTIVOS: Record<MotivoPaso, { nombre: string; /** Cómo se dice que ya no está. */ salida: string }> = {
	montar: { nombre: 'Para montar', salida: 'Montado' },
	casa: { nombre: 'De casa', salida: 'Me lo he llevado' },
	devolver: { nombre: 'Para devolver o entregar', salida: 'Devuelto' }
};

/** Plazos de un toque. Nada se deja más de seis meses sin volver a decidirlo. */
export const PLAZOS: { texto: string; fecha: (hoy: string) => string }[] = [
	{ texto: '1 semana', fecha: (h) => sumarDias(h, 7) },
	{ texto: '1 mes', fecha: (h) => sumarMeses(h, 1) },
	{ texto: '3 meses', fecha: (h) => sumarMeses(h, 3) },
	{ texto: '6 meses', fecha: (h) => sumarMeses(h, 6) }
];
/** Una pieza comprada se monta el día que has puesto; sin día, en un mes se vuelve a mirar (y aún se puede devolver). */
export const plazoMontar = (hoy: string, diaPuesto: string | null = null) => (diaPuesto && diaPuesto >= hoy ? diaPuesto : sumarMeses(hoy, 1));

export interface ArticuloDePaso {
	id: number;
	paso: MotivoPaso | null;
	hasta: string | null;
	estado: string;
	cantidad: number;
}

/** Lo que está de paso, lo que antes se cumple primero. Lo que ya se ha gastado o dado de baja no cuenta. */
export function dePaso<A extends ArticuloDePaso>(articulos: A[], hoy: string): { a: A; dias: number | null }[] {
	return articulos
		.filter((a) => a.paso && a.cantidad > 0 && a.estado !== 'baja')
		.map((a) => ({ a, dias: a.hasta ? diasEntre(hoy, a.hasta) : null }))
		.sort((x, y) => (x.dias ?? 9999) - (y.dias ?? 9999));
}

/** Dónde se suelen dejar estas cosas: el sitio que más se repite entre las que hay y, si empatan, el último. */
export function sitioHabitual(articulos: (SitioCompra & { id: number; paso: MotivoPaso | null })[], paso: MotivoPaso): SitioCompra | null {
	const grupos: { s: SitioCompra; n: number; ultimo: number }[] = [];
	for (const a of articulos) {
		if (a.paso !== paso || (!a.muebleId && !a.zonaId)) continue;
		const g = grupos.find((x) => mismoSitio(x.s, a));
		if (g) ((g.n += 1), (g.ultimo = Math.max(g.ultimo, a.id)));
		else grupos.push({ s: { muebleId: a.muebleId, nivel: a.nivel, zonaId: a.zonaId, contenedorId: a.contenedorId }, n: 1, ultimo: a.id });
	}
	return grupos.sort((x, y) => y.n - x.n || y.ultimo - x.ultimo)[0]?.s ?? null;
}

const CADUCA = /\b(siliconas?|sellador\w*|sellante\w*|masillas?|espumas?|resinas?|adhesiv\w+|pegamentos?|cianocrilato|epoxi|cola|imprimaci\w+|pinturas?|barniz|esmalte|catalizador|parches?|liquido de frenos|dot ?[345]|refrigerante|anticongelante|botiquin|extintor|pilas?|comida|bebidas?|refrescos?)\b/;
/** Cosas que conviene apuntar con su caducidad al comprarlas. */
export const sueleCaducar = (nombre: string) => CADUCA.test(nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase());

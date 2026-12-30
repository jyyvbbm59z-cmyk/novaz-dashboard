// Fechas de negocio como 'YYYY-MM-DD'. Toda la aritmética en UTC para evitar saltos de horario.

const DIA_MS = 86_400_000;

function aUTC(iso: string): number {
	const [a, m, d] = iso.split('-').map(Number);
	return Date.UTC(a, m - 1, d);
}

function desdeUTC(ms: number): string {
	return new Date(ms).toISOString().slice(0, 10);
}

/** Fecha de hoy en la zona horaria indicada (por defecto, la del taller). */
export function hoy(zona = 'Europe/Madrid', ahora = new Date()): string {
	return new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}

/** Días de `desde` a `hasta` (negativo si `hasta` es anterior). */
export function diasEntre(desde: string, hasta: string): number {
	return Math.round((aUTC(hasta) - aUTC(desde)) / DIA_MS);
}

export function sumarDias(iso: string, dias: number): string {
	return desdeUTC(aUTC(iso) + dias * DIA_MS);
}

/** Suma meses respetando fin de mes: 31-ene + 1 mes = 28/29-feb. */
export function sumarMeses(iso: string, meses: number): string {
	const [a, m, d] = iso.split('-').map(Number);
	const total = a * 12 + (m - 1) + meses;
	const na = Math.floor(total / 12);
	const nm = total % 12;
	const ultimo = new Date(Date.UTC(na, nm + 1, 0)).getUTCDate();
	return desdeUTC(Date.UTC(na, nm, Math.min(d, ultimo)));
}

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MESES_DICHOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** «Mañana», «el sábado», «el 15», «el 3 de febrero», «en dos semanas» → la fecha que viene. null si no se entiende. */
export function fechaDicha(x: string, hoy: string): string | null {
	const t = x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(por|de) la manana/g, '').trim();
	if (esFechaISO(t)) return t;
	if (/pasado manana/.test(t)) return sumarDias(hoy, 2);
	if (/\bmanana\b/.test(t)) return sumarDias(hoy, 1);
	if (/\bhoy\b/.test(t)) return hoy;
	const n: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };
	const dentro = t.match(/(?:en|dentro de)\s+(\d+|un|una|dos|tres|cuatro|cinco|seis)\s+(dia|semana|mes)/);
	if (dentro) {
		const c = Number(dentro[1]) || n[dentro[1]];
		return dentro[2] === 'mes' ? sumarMeses(hoy, c) : sumarDias(hoy, dentro[2] === 'semana' ? c * 7 : c);
	}
	const [a, m, d] = hoy.split('-').map(Number);
	const sem = DIAS.findIndex((w) => new RegExp(`\\b${w}\\b`).test(t));
	const dia = t.match(/\b(\d{1,2})\b/);
	if (dia) {
		const mes = MESES_DICHOS.findIndex((w) => t.includes(w));
		const quiere = Number(dia[1]);
		const valida = (y: number, me: number) => {
			const r = desdeUTC(Date.UTC(y, me, quiere));
			return Number(r.slice(8)) === quiere ? r : null;
		};
		if (mes >= 0) return valida(mes + 1 < m || (mes + 1 === m && quiere < d) ? a + 1 : a, mes);
		for (let k = quiere < d ? 1 : 0; k < 4; k++) {
			const r = valida(a, m - 1 + k);
			if (r) return r;
		}
		return null;
	}
	// «El sábado» es el próximo; si hoy es sábado, el de la semana que viene
	if (sem >= 0) return sumarDias(hoy, (sem - new Date(aUTC(hoy)).getUTCDay() + 7) % 7 || 7);
	return null;
}

/** Para decirla: «sábado, 2 de enero». */
export function fechaHablada(iso: string): string {
	return new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(aUTC(iso)));
}

export function esFechaISO(s: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(aUTC(s));
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** '2026-10-09' → '9 oct 2026' */
export function fechaLarga(iso: string | null | undefined): string {
	if (!iso) return '—';
	const [a, m, d] = iso.split('-').map(Number);
	return `${d} ${MESES[m - 1]} ${a}`;
}

/** Texto humano para N días: "hoy", "mañana", "en 12 días", "hace 3 días". */
export function textoDias(dias: number): string {
	if (dias === 0) return 'hoy';
	if (dias === 1) return 'mañana';
	if (dias === -1) return 'ayer';
	if (dias > 0) return `en ${dias} días`;
	return `hace ${-dias} días`;
}

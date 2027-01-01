// Cerrar el taller: lo que un cartel no puede saber. Qué sigue fuera, qué se queda a medias y si toca sacar la basura.
import { diasEntre } from './fechas';
import type { LineaFaena } from './faenas';

/** Una faena está en marcha si ya se ha sacado algo, toca hoy o se dejó a medias. Las que solo están planeadas no cuentan. */
export const enMarcha = (f: { cerrada: string | null; fecha: string | null; falta: string | null; noArrancar: boolean; lineas: LineaFaena[] }, hoy: string) =>
	!f.cerrada && (f.noArrancar || Boolean(f.falta) || f.fecha === hoy || f.lineas.some((l) => l.sacada));

/** Cuántos días lleva la basura sin salir. Si nunca ha salido, se cuenta desde el primer cierre. */
export function estadoBasura(cierres: { fecha: string; basura: boolean }[], hoy: string, cadaDias: number): { dias: number | null; toca: boolean } {
	const fechas = (xs: { fecha: string }[]) => xs.map((c) => c.fecha).sort();
	const ultima = fechas(cierres.filter((c) => c.basura)).at(-1) ?? fechas(cierres)[0];
	if (!ultima) return { dias: null, toca: false };
	const dias = Math.max(0, diasEntre(ultima, hoy));
	return { dias, toca: dias >= cadaDias };
}

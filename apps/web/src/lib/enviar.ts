// `use:enhance` con avisos y momentos: las acciones devuelven { mensaje?, momento? }.
import { applyAction, deserialize } from '$app/forms';
import { invalidateAll } from '$app/navigation';
import type { SubmitFunction } from '@sveltejs/kit';
import type { EventoMomento } from '@novaz/core';
import { avisar } from './avisos.svelte';
import { dispararMomento } from './momentos';
import { envioCorrecto, envioFallido, registrar } from './uso';
import { normalizarRuta } from '@novaz/core';

export function enviar(opts: { alTerminar?: (datos: Record<string, unknown>) => void; reset?: boolean } = {}): SubmitFunction {
	return ({ formElement, formData, submitter, action }) => {
		const nombre = `${normalizarRuta(action.pathname)}${action.search}`;
		const botones = formElement.querySelectorAll<HTMLButtonElement>('button[type=submit], button:not([type])');
		botones.forEach((b) => (b.disabled = true));
		return async ({ result, update }) => {
			botones.forEach((b) => (b.disabled = false));
			if (result.type === 'success') {
				const datos = (result.data ?? {}) as Record<string, unknown>;
				await update({ reset: opts.reset ?? true });
				if (typeof datos.mensaje === 'string') avisar(datos.mensaje);
				if (typeof datos.momento === 'string') dispararMomento(datos.momento as EventoMomento, submitter ?? formElement);
				envioCorrecto(nombre, formData);
				opts.alTerminar?.(datos);
			} else if (result.type === 'failure') {
				const datos = (result.data ?? {}) as Record<string, unknown>;
				avisar(typeof datos.error === 'string' ? datos.error : 'Revisa los datos', 'error', 4500);
				envioFallido(nombre, typeof datos.error === 'string' ? datos.error : 'Revisa los datos');
				await update({ reset: false });
			} else if (result.type === 'error') {
				avisar(result.error?.message ?? 'Algo ha fallado', 'error', 5000);
				envioFallido(nombre, result.error?.message ?? 'Algo ha fallado');
			} else {
				await applyAction(result);
			}
		};
	};
}

/** Envío programático de una acción (por ejemplo al marcar un checkbox). `refrescar: false` si van varias seguidas: al final, `invalidateAll()`. */
export async function accion(ruta: string, campos: Record<string, string | number | boolean>, el?: Element | null, { refrescar = true } = {}) {
	const fd = new FormData();
	for (const [k, v] of Object.entries(campos)) fd.set(k, String(v));
	let result: ReturnType<typeof deserialize>;
	try {
		const res = await fetch(ruta, { method: 'POST', body: fd, headers: { 'x-sveltekit-action': 'true' } });
		const texto = await res.text();
		// Si la sesión de Access ha caducado llega su página de entrada (HTML), no la respuesta de la acción
		if (!texto.trimStart().startsWith('{')) throw new Error(res.ok ? 'Respuesta inesperada' : `HTTP ${res.status}`);
		result = deserialize(texto);
	} catch (e) {
		avisar('No se ha podido hacer: recarga la página (puede que haya caducado la sesión) y vuelve a probar', 'error');
		registrar({ evento: 'accion_error', nombre: ruta, datos: { mensaje: (e as Error).message } });
		return null;
	}
	if (result.type === 'success') {
		const datos = (result.data ?? {}) as Record<string, unknown>;
		if (typeof datos.mensaje === 'string') avisar(datos.mensaje);
		if (typeof datos.momento === 'string') dispararMomento(datos.momento as EventoMomento, el);
		registrar({ evento: 'accion_ok', nombre: ruta.split('?')[1] ? `${normalizarRuta(location.pathname)}?${ruta.split('?')[1]}` : ruta });
		if (refrescar) await invalidateAll();
		return datos;
	}
	if (result.type === 'failure') {
		const mensaje = String((result.data as Record<string, unknown>)?.error ?? 'Error');
		avisar(mensaje, 'error');
		registrar({ evento: 'accion_error', nombre: ruta, datos: { mensaje } });
	} else if (result.type === 'error') {
		avisar('Algo ha fallado', 'error');
		registrar({ evento: 'accion_error', nombre: ruta, datos: { mensaje: 'Algo ha fallado' } });
	}
	return null;
}

<script lang="ts">
	import { enhance } from '$app/forms';
	import Cabecera from '$comp/Cabecera.svelte';
	import { avisar } from '$lib/avisos.svelte';
	import { enviar } from '$lib/enviar';
	import { Check, ClipboardCopy, X } from '@lucide/svelte';

	let { data } = $props();
	const MOTIVOS: Record<(typeof data.fallos)[number]['motivo'], string> = {
		no_oido: 'No se oyó bien',
		liado: 'Se lió',
		sin_dato: 'No tenía el dato',
		inventado: 'Iba a inventárselo',
		error: 'Dio un error',
		rechazado: 'Dijiste que no',
		deshecho: 'Lo deshiciste',
		mal: 'Dijiste que estaba mal'
	};

	async function copiar() {
		const texto = [
			`Fallos de Jarvis para revisar (${data.fallos.length}). Con cada uno: corregir sus reglas o herramientas y añadirlo al examen.`,
			...data.fallos.map((f, k) =>
				[`\n${k + 1}. [${MOTIVOS[f.motivo]}] «${f.dicho}»`, f.respuesta && `   Contestó: ${f.respuesta}`, ...f.pasos.map((p) => `   Usó ${p.usa} ${p.con}${p.sale ? ` → ${p.sale.replace(/\s+/g, ' ')}` : ''}`), f.nota && `   Tendría que: ${f.nota}`].filter(Boolean).join('\n')
			)
		].join('\n');
		try {
			await navigator.clipboard.writeText(texto);
			avisar('Copiado: pégaselo a Claude para la revisión');
		} catch {
			avisar('El navegador no deja copiar', 'error');
		}
	}
</script>

<svelte:head><title>Fallos de Jarvis · {data.ajustes.nombreTaller}</title></svelte:head>

<div class="mx-auto max-w-2xl">
	<Cabecera titulo="Lo que no ha sabido hacer" volver={{ href: '/jarvis', texto: 'Jarvis' }}>
		{#if data.fallos.length}<button class="btn btn-acento" onclick={copiar}><ClipboardCopy size={17} /> Copiar para la revisión</button>{/if}
	</Cabecera>
	{#if !data.fallos.length}
		<div class="vacio">Nada pendiente. Cuando Jarvis no sepa algo, se equivoque o le digas «no es eso», aparecerá aquí.</div>
	{:else}
		<p class="mb-4 text-sm text-texto-2">Escribe qué tendría que haber hecho en los que no esté claro. Al subirlo de versión, cada uno pasa a ser una pregunta de su examen.</p>
		<ul class="flex flex-col gap-3">
			{#each data.fallos as f (f.id)}
				<li class="tarjeta p-4">
					<div class="flex items-start justify-between gap-3">
						<div class="min-w-0">
							<p class="text-xs text-texto-3">{MOTIVOS[f.motivo]}</p>
							<p class="mt-0.5 font-semibold">«{f.dicho}»</p>
						</div>
						<form method="POST" action="?/borrar" use:enhance={enviar()}>
							<input type="hidden" name="id" value={f.id} />
							<button class="btn btn-fantasma btn-icono -mt-1 -mr-2 text-texto-3" aria-label="Quitar de la lista"><X size={17} /></button>
						</form>
					</div>
					{#if f.respuesta}<p class="mt-1.5 line-clamp-4 text-sm text-texto-2">{f.respuesta}</p>{/if}
					<form method="POST" action="?/nota" use:enhance={enviar({ reset: false })} class="mt-3 flex gap-2">
						<input type="hidden" name="id" value={f.id} />
						<input class="input" name="nota" value={f.nota ?? ''} placeholder="Tendría que haber…" aria-label="Qué tendría que haber hecho" maxlength="1000" />
						<button class="btn btn-icono h-11 w-11" aria-label="Guardar la nota"><Check size={18} /></button>
					</form>
				</li>
			{/each}
		</ul>
		<form method="POST" action="?/revisados" use:enhance={enviar()} class="mt-6">
			<input type="hidden" name="ids" value={data.fallos.map((f) => f.id).join(',')} />
			<button class="btn"><Check size={17} /> Ya están revisados: archivar</button>
		</form>
	{/if}
</div>

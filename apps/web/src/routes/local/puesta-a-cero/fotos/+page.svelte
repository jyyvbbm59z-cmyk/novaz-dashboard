<script lang="ts">
	// Las fotos de las baldas, una a una: la app propone la lista de lo que sale y se corrige antes de guardarla.
	import AltaRapida from '$comp/AltaRapida.svelte';
	import Cabecera from '$comp/Cabecera.svelte';
	import { accion } from '$lib/enviar';
	import type { SitioPuesta } from '@novaz/core';
	import { ArrowRight, CircleCheck } from '@lucide/svelte';

	let { data } = $props();
	let modo = $state<'foto' | 'lista'>('foto');
	// Las que se dejan para luego van al final
	let luego = $state<string[]>([]);
	const cola = $derived([...data.porRepasar.filter((x) => !luego.includes(x.clave)), ...luego.flatMap((k) => data.porRepasar.find((x) => x.clave === k) ?? [])]);
	const actual = $derived(cola[0] ?? null);

	const repasada = async (x: SitioPuesta) => {
		await accion('/local/puesta-a-cero/fotos?/repasada', { muebleId: x.muebleId, ...(x.nivel != null ? { nivel: x.nivel } : {}) });
		modo = 'foto';
	};
	const dejar = (x: SitioPuesta) => ((luego = [...luego.filter((k) => k !== x.clave), x.clave]), (modo = 'foto'));
</script>

<svelte:head><title>Fotos por repasar · {data.ajustes.nombreTaller}</title></svelte:head>

<Cabecera titulo="Fotos por repasar" volver={{ href: '/local/puesta-a-cero', texto: 'Puesta a cero' }} />

{#if actual}
	<div class="mx-auto flex max-w-2xl flex-col gap-4 lg:mx-0">
		<p class="flex items-baseline justify-between gap-3">
			<span class="min-w-0 truncate"><span class="font-mono text-lg font-bold">{actual.codigo}</span> <span class="text-sm text-texto-3">{actual.nombre}</span></span>
			<span class="shrink-0 text-sm text-texto-3">{cola.length === 1 ? 'La última' : `Quedan ${cola.length}`}</span>
		</p>
		<a href="/archivos/{actual.foto}" target="_blank" class="block overflow-hidden rounded-xl"><img src="/archivos/{actual.foto}" alt="Lo que hay en {actual.codigo}" class="max-h-[45dvh] w-full bg-superficie-2 object-contain" /></a>
		{#key `${actual.clave}:${modo}`}
			<AltaRapida
				{modo}
				muebleId={actual.muebleId}
				destinos={[{ clave: actual.clave, codigo: actual.codigo, etiqueta: actual.nombre, nivel: actual.nivel, contenedorId: null }]}
				indice={0}
				articulos={data.articulos}
				foto="/archivos/{actual.foto}"
				alGuardar={() => repasada(actual)}
			/>
		{/key}
		<div class="flex flex-wrap gap-2">
			<button class="btn h-11 flex-1" onclick={() => (modo = modo === 'foto' ? 'lista' : 'foto')}>{modo === 'foto' ? 'Escribirla a mano' : 'Sacarla de la foto'}</button>
			<button class="btn h-11 flex-1" onclick={() => repasada(actual)}>No apuntar nada</button>
			{#if cola.length > 1}<button class="btn h-11 flex-1" onclick={() => dejar(actual)}>Luego <ArrowRight size={16} /></button>{/if}
		</div>
	</div>
{:else}
	<p class="vacio flex items-center justify-center gap-2"><CircleCheck size={18} class="nivel-ok" /> Todas las fotos están repasadas.</p>
{/if}

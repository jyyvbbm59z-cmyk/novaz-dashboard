<script lang="ts">
	// Dónde se deja algo: lo propuesto se ve ya puesto y se cambia tocando el plano.
	import ElegirSitio from '$comp/ElegirSitio.svelte';
	import Hoja from '$comp/Hoja.svelte';
	import { describirUbicacion, type SitioCompra } from '@novaz/core';
	import type { Contenedor, Mueble, Zona } from '@novaz/core/schema';
	import { MapPin } from '@lucide/svelte';

	let {
		plano,
		articulos,
		propuesto = null,
		titulo = '¿Dónde lo dejas?',
		nota = null
	}: {
		plano: { zonas: Zona[]; muebles: Mueble[]; contenedores: Contenedor[] };
		articulos: { nombre: string; muebleId: number | null; nivel: number | null; contenedorId: number | null }[];
		/** El sitio de siempre para estas cosas. */
		propuesto?: SitioCompra | null;
		titulo?: string;
		nota?: string | null;
	} = $props();

	let elegido = $state<SitioCompra | null>(null);
	let abierta = $state(false);
	const sitio = $derived(elegido ?? propuesto);
	const d = $derived(sitio ? describirUbicacion(sitio, plano.zonas, plano.muebles, plano.contenedores) : null);
</script>

<div class="campo">
	<span>{titulo}</span>
	{#each ['muebleId', 'nivel', 'zonaId', 'contenedorId'] as const as k (k)}<input type="hidden" name={k} value={sitio?.[k] ?? ''} />{/each}
	<button type="button" class="flex min-h-12 w-full items-center gap-3 rounded-lg border px-3 py-2 text-left {sitio ? 'border-borde bg-superficie-2' : 'border-dashed border-pronto/60'}" onclick={() => (abierta = true)}>
		<MapPin size={18} class={sitio ? 'text-acento' : 'text-pronto'} />
		{#if d}
			<span class="min-w-0 flex-1"><span class="block font-mono text-sm font-bold">{d.codigo}</span><span class="block truncate text-xs text-texto-3">{d.texto}</span></span>
			<span class="text-xs font-semibold text-acento">Cambiar</span>
		{:else}
			<span class="flex-1 text-sm">Elegir en el plano</span>
		{/if}
	</button>
	{#if nota}<span class="text-xs text-texto-3">{nota}</span>{/if}
</div>

<Hoja bind:abierta {titulo}>
	<ElegirSitio {plano} {articulos} alElegir={(s) => ((elegido = s), (abierta = false))} />
</Hoja>

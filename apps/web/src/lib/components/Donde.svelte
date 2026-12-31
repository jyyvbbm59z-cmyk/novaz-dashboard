<script lang="ts">
	// «¿Dónde está?»: el vuelo en 3D por el taller o, si se prefiere (o el aparato no puede), el plano animado.
	import { ArrowRight, Box, Map as Plano, X } from '@lucide/svelte';
	import type { ComponentProps } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { browser } from '$app/environment';
	import { vista } from '$lib/vista3d.svelte';
	import Localizador from './Localizador.svelte';
	import Taller3D from './Taller3D.svelte';

	type P = ComponentProps<typeof Taller3D>;
	type Art = P['articulos'][number] & { ubicacion: string | null };
	let { articulo, articulos, plano, alCerrar }: { articulo: Art; articulos: Art[]; plano: P['plano']; alCerrar?: () => void } = $props();

	const ancha = new MediaQuery('min-width: 1024px');
	const mueble = $derived(plano.muebles.find((m) => m.id === articulo.muebleId) ?? null);
	// Lo que hay en cada nivel, para el dibujo del plano
	const contenido = $derived.by(() => {
		const c: Record<number, string[]> = {};
		if (articulo.muebleId) for (const a of articulos) if (a.muebleId === articulo.muebleId && !a.contenedorId) (c[a.nivel ?? -1] ??= []).push(a.nombre);
		return c;
	});
	const contenedores = $derived(articulo.muebleId ? plano.contenedores.filter((c) => c.muebleId === articulo.muebleId) : []);
	const cuentaContenedor = $derived(articulos.reduce<Record<number, number>>((c, a) => (a.contenedorId ? { ...c, [a.contenedorId]: (c[a.contenedorId] ?? 0) + 1 } : c), {}));
</script>

{#if browser && vista.en3D && (mueble || articulo.zonaId)}
	<Taller3D {plano} {articulos} paradas={[articulo]} alFallar={() => (vista.puede = false)} clase="h-[64dvh] lg:h-[62dvh]">
		{#snippet acciones()}
			<button type="button" class="mando" onclick={() => (vista.en3D = false)} title="Ver en el plano"><Plano size={16} /> Plano</button>
			{#if alCerrar}<button type="button" class="mando" onclick={alCerrar} aria-label="Cerrar" title="Cerrar"><X size={16} /></button>{/if}
		{/snippet}
	</Taller3D>
	{#if mueble}
		<a href="/inventario/mueble/{mueble.id}?articulo={articulo.id}" class="btn mt-2 h-10 w-full text-sm">Abrir {mueble.codigo} · {mueble.nombre} <ArrowRight size={15} /></a>
	{/if}
{:else}
	<Localizador horizontal={ancha.current} {articulo} zonas={plano.zonas} muebles={plano.muebles} {contenido} {contenedores} {cuentaContenedor} {alCerrar} />
	{#if vista.puede && (mueble || articulo.zonaId)}
		<button type="button" class="btn mt-2 h-10 w-full text-sm" onclick={() => (vista.en3D = true)}><Box size={15} /> Ver en 3D</button>
	{/if}
{/if}

<script lang="ts">
	// Elegir dónde va algo tocando: el mueble en el plano y su balda en el dibujo de frente (dos toques, sin desplegables).
	import FrenteMueble from '$comp/FrenteMueble.svelte';
	import PlanoLocal from '$comp/PlanoLocal.svelte';
	import { codigoUbicacion, CONTENEDORES, nombreNivel, numerosNivel, PLANTAS, type SitioCompra } from '@novaz/core';
	import type { Contenedor, Mueble, Zona } from '@novaz/core/schema';
	import { ArrowLeft } from '@lucide/svelte';
	import { MediaQuery } from 'svelte/reactivity';

	let {
		plano,
		articulos,
		alElegir
	}: {
		plano: { zonas: Zona[]; muebles: Mueble[]; contenedores: Contenedor[] };
		articulos: { nombre: string; muebleId: number | null; nivel: number | null; contenedorId: number | null }[];
		alElegir: (s: SitioCompra) => void;
	} = $props();

	const ancha = new MediaQuery('min-width: 640px');
	let planta = $state(0);
	let muebleId = $state<number | null>(null);
	let zonaId = $state<number | null>(null);
	const plantas = $derived([...new Set(plano.zonas.map((z) => z.planta))].sort());
	const mueble = $derived(plano.muebles.find((m) => m.id === muebleId) ?? null);
	const zona = $derived(plano.zonas.find((z) => z.id === (mueble?.zonaId ?? zonaId)) ?? null);
	const niveles = $derived(mueble ? numerosNivel(mueble) : []);
	const conts = $derived(plano.contenedores.filter((c) => c.muebleId === muebleId));
	const contenido = $derived.by(() => {
		const c: Record<number, string[]> = {};
		for (const a of articulos) if (a.muebleId === muebleId && !a.contenedorId) (c[a.nivel ?? -1] ??= []).push(a.nombre);
		return c;
	});
	const elegir = (nivel: number | null, contenedorId: number | null = null) => alElegir({ muebleId, nivel, zonaId: mueble?.zonaId ?? null, contenedorId });
	function tocarMueble(id: number) {
		muebleId = id;
		zonaId = null;
		const m = plano.muebles.find((x) => x.id === id)!;
		// Con una sola balda (o ninguna) y sin cajas dentro no hay nada más que preguntar
		const ns = numerosNivel(m);
		if (ns.length <= 1 && !plano.contenedores.some((c) => c.muebleId === id)) elegir(ns[0] ?? null);
	}
</script>

{#if mueble}
	<div class="mb-3 flex items-center gap-2">
		<button type="button" class="btn btn-fantasma h-10 px-2" onclick={() => (muebleId = null)}><ArrowLeft size={16} /> Plano</button>
		<p class="min-w-0 flex-1 truncate text-sm font-semibold">{mueble.nombre} <span class="font-mono">{mueble.codigo}</span></p>
	</div>
	<div class="mx-auto mb-3 max-w-60"><FrenteMueble {mueble} {contenido} contenedores={conts} color={zona?.color} alTocarNivel={(n) => elegir(n)} alTocarContenedor={(id) => elegir(conts.find((c) => c.id === id)?.nivel ?? null, id)} clase="h-auto max-h-[38dvh] w-full" /></div>
	<ul class="tarjeta lista-filas">
		{#each niveles as n (n)}
			<li>
				<button type="button" class="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left hover:bg-superficie-2" onclick={() => elegir(n)}>
					<span class="w-8 shrink-0 text-center font-mono text-lg font-bold" style="color: {zona?.color}">{n}</span>
					<span class="min-w-0 flex-1"><span class="block text-sm font-medium first-letter:uppercase">{nombreNivel(mueble, n)}</span><span class="block truncate text-xs text-texto-3">{contenido[n]?.join(' · ') ?? 'Vacío'}</span></span>
				</button>
				{#each conts.filter((c) => c.nivel === n) as c (c.id)}
					<button type="button" class="flex min-h-10 w-full items-center gap-2 py-1.5 pr-3 pl-14 text-left text-sm text-texto-2 hover:bg-superficie-2" onclick={() => elegir(n, c.id)}><span class="font-mono font-bold">{c.letra}</span> {CONTENEDORES[c.tipo]}{c.nombre && c.nombre !== CONTENEDORES[c.tipo] ? ` · ${c.nombre}` : ''}</button>
				{/each}
			</li>
		{/each}
		<li><button type="button" class="min-h-11 w-full px-3 text-left text-sm text-texto-3 hover:bg-superficie-2" onclick={() => elegir(null)}>En el mueble, sin decir dónde</button></li>
	</ul>
{:else}
	<p class="mb-2 text-sm text-texto-2">Toca el mueble.</p>
	{#if plantas.length > 1}
		<div class="mb-2 grid grid-cols-2 gap-1 rounded-lg border border-borde bg-superficie-2 p-1">
			{#each plantas as p (p)}<button type="button" class="h-9 rounded-md text-sm font-semibold {planta === p ? 'bg-superficie-3 text-texto shadow-sm' : 'text-texto-3'}" onclick={() => ((planta = p), (zonaId = null))}>{PLANTAS[p] ?? `Planta ${p}`}</button>{/each}
		</div>
	{/if}
	<PlanoLocal zonas={plano.zonas} muebles={plano.muebles} {planta} zonaSeleccionada={zonaId} alTocarMueble={tocarMueble} alTocarZona={(id) => (zonaId = id)} horizontal={ancha.current} clase="max-h-[58dvh]" />
	{#if zona}
		<button type="button" class="btn mt-3 h-11 w-full" onclick={() => alElegir({ muebleId: null, nivel: null, zonaId: zona.id, contenedorId: null })}>En la zona {codigoUbicacion(zona, null)} · {zona.nombre}, sin mueble</button>
	{/if}
{/if}

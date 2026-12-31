<script lang="ts">
	// El taller en 3D. Sin `paradas` se explora (girar, acercar, tocar un mueble); con ellas, vuela hasta cada cosa.
	// La escena (three.js) se carga solo cuando hace falta.
	import { codigoUbicacion, CONTENEDORES, nivelValido, nombreNivel, PLANTAS } from '@novaz/core';
	import type { Contenedor, Mueble, Zona } from '@novaz/core/schema';
	import { RotateCcw } from '@lucide/svelte';
	import { onMount, untrack, type Snippet } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import type { Cosa, FaseVuelo, Taller } from '$lib/taller3d/escena';

	type Art = Omit<Cosa, 'zonaId'> & { zonaId: number | null; estado?: string | null };
	let {
		plano,
		articulos,
		paradas = null,
		indice = 0,
		planta = null,
		resaltados = [],
		alTocarMueble,
		alFallar,
		acciones,
		clase = 'h-[62dvh]'
	}: {
		plano: { zonas: Zona[]; muebles: Mueble[]; contenedores: Contenedor[] };
		articulos: Art[];
		paradas?: Art[] | null;
		/** Por cuál va. */
		indice?: number;
		/** Al explorar: solo una planta. */
		planta?: number | null;
		resaltados?: number[];
		alTocarMueble?: (id: number) => void;
		/** Este aparato no puede con el 3D. */
		alFallar?: () => void;
		/** Botones de arriba a la derecha. */
		acciones?: Snippet;
		clase?: string;
	} = $props();

	let lienzo = $state<HTMLCanvasElement>();
	let taller = $state.raw<Taller | null>(null);
	let fase = $state<FaseVuelo>('maqueta');
	let faltan = $state<number | null>(null);
	let largo = $state(0);

	const datos = () => ({
		...plano,
		cosas: articulos.filter((a) => a.estado !== 'baja').map(({ id, nombre, muebleId, nivel, contenedorId, zonaId, portada }) => ({ id, nombre, muebleId, nivel, contenedorId, zonaId, portada }))
	});
	/** El color de acento puede venir en cualquier formato: se pinta un punto y se lee. */
	function acento() {
		const x = document.createElement('canvas').getContext('2d')!;
		x.fillStyle = '#ebab00';
		x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--acento').trim();
		x.fillRect(0, 0, 1, 1);
		return `rgb(${[...x.getImageData(0, 0, 1, 1).data].slice(0, 3).join(',')})`;
	}

	onMount(() => {
		let vivo = true;
		void (async () => {
			try {
				const m = await import('$lib/taller3d/escena');
				await document.fonts?.ready;
				if (!vivo || !lienzo) return;
				if (!m.hay3D()) return alFallar?.();
				const t = new m.Taller(lienzo, datos(), { acento: acento(), reducido: prefersReducedMotion.current });
				t.alFase = (f) => {
					fase = f;
					if (f !== 'vuelo') faltan = null;
				};
				t.alAvance = (n) => (faltan = n);
				t.alTocar = (id) => alTocarMueble?.(id);
				taller = t;
				if (import.meta.env.DEV) (window as unknown as { taller: Taller }).taller = t;
			} catch (e) {
				console.error('No se ha podido abrir el taller en 3D', e);
				if (vivo) alFallar?.();
			}
		})();
		return () => {
			vivo = false;
			taller?.destruir();
		};
	});

	$effect(() => {
		const d = datos();
		untrack(() => taller?.actualizar(d));
	});
	// Se vuela al cambiar lo que se busca, no cada vez que se refrescan los datos
	const clave = $derived(paradas?.length ? paradas.map((a) => [a.id, a.muebleId, a.nivel, a.contenedorId, a.zonaId].join(':')).join() : null);
	let volando: string | null = null;
	$effect(() => {
		const [t, c, i] = [taller, clave, indice];
		if (!t || !c) return void (volando = null);
		untrack(() => {
			if (c !== volando) t.localizar(paradas!, i);
			else t.irA(i);
			volando = c;
			largo = t.metros(i);
		});
	});
	const claveVista = $derived(`${planta}|${resaltados.join()}`);
	$effect(() => {
		void claveVista;
		if (taller && !clave) untrack(() => taller?.explorar({ planta, resaltados }));
	});

	// Lo que se rotula
	const actual = $derived(paradas?.[indice] ?? null);
	const mueble = $derived(plano.muebles.find((m) => m.id === actual?.muebleId) ?? null);
	const zona = $derived(plano.zonas.find((z) => z.id === (mueble ? mueble.zonaId : actual?.zonaId)) ?? null);
	const contenedor = $derived(plano.contenedores.find((c) => c.id === actual?.contenedorId) ?? null);
	const nivel = $derived(mueble && nivelValido(mueble, actual?.nivel ?? null) ? actual!.nivel : null);
	const orden: FaseVuelo[] = ['maqueta', 'vuelo', 'llegada', 'abierto'];
	const llegado = (f: FaseVuelo) => orden.indexOf(fase) >= orden.indexOf(f);
	const pasos = $derived(
		[
			zona && { f: 'vuelo' as const, t: [zona.planta ? (PLANTAS[zona.planta] ?? 'Altillo') : null, zona.nombre === zona.codigo ? `Zona ${zona.codigo}` : zona.nombre].filter(Boolean).join(' · ') },
			mueble && { f: 'llegada' as const, t: mueble.nombre },
			mueble && nivel != null && { f: 'abierto' as const, t: nombreNivel(mueble, nivel) },
			contenedor && { f: 'abierto' as const, t: `${CONTENEDORES[contenedor.tipo]} ${contenedor.letra}${contenedor.nombre ? ` · ${contenedor.nombre}` : ''}` }
		].filter((x) => !!x)
	);
</script>

<!-- El fondo es siempre oscuro, para que resalte lo que se busca -->
<div class="taller relative w-full overflow-hidden rounded-lg {clase}">
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
	<div class="absolute inset-0" role="img" aria-label={actual ? `Camino hasta ${actual.nombre}` : 'El taller en 3D'} onclick={() => actual && fase !== 'abierto' && taller?.saltar()}>
		<canvas bind:this={lienzo} class="h-full w-full transition-opacity duration-500 {taller ? 'opacity-100' : 'opacity-0'}"></canvas>
	</div>
	{#if !taller}<p class="absolute inset-0 grid place-items-center text-sm text-white/60">Abriendo el taller…</p>{/if}

	<div class="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 p-3 {actual ? 'bg-linear-to-b from-black/70 to-transparent pb-8' : ''}">
		{#if actual}
			<div class="min-w-0 flex-1" aria-live="polite">
				<span class="codigo inline-block rounded-lg px-3 py-1 font-mono text-2xl font-extrabold text-white sm:text-3xl {fase === 'abierto' ? 'encendido' : ''}" style="--zona: {zona?.color ?? '#6b7177'}">{codigoUbicacion(zona, mueble, actual.nivel, contenedor) ?? '¿?'}</span>
				<p class="mt-1.5 line-clamp-2 max-w-md text-sm font-semibold text-white [text-shadow:0_1px_6px_#000]">{actual.nombre}</p>
			</div>
		{:else}<span class="flex-1"></span>{/if}
		<div class="pointer-events-auto flex gap-1.5">
			{#if actual}<button type="button" class="mando" onclick={() => taller?.repetir()} aria-label="Repetir el camino" title="Repetir"><RotateCcw size={16} /></button>{/if}
			{@render acciones?.()}
		</div>
	</div>

	{#if actual && taller}
		<div class="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end gap-1.5 bg-linear-to-t from-black/70 to-transparent p-3 pt-10">
			{#each pasos as p (p.t)}
				<span class="rounded-full border px-2.5 py-1 text-xs transition-all duration-500 {llegado(p.f) ? 'border-acento/70 bg-black/60 font-semibold text-white' : 'border-white/15 bg-black/30 text-white/45'}">{p.t}</span>
			{:else}
				<span class="text-sm text-white/80">Aún no tiene sitio en el plano.</span>
			{/each}
			<span class="ml-auto font-mono text-xs text-white/70 tabular-nums">{#if faltan != null}a {faltan} m{:else if fase === 'abierto'}{largo ? `${largo} m a pie` : ''}{:else}Toca para saltar{/if}</span>
		</div>
	{/if}
</div>

<style>
	.taller {
		background: #0b0d10;
	}
	.codigo {
		background: color-mix(in srgb, var(--zona) 45%, #14171b);
		transition:
			background 0.6s,
			box-shadow 0.6s;
	}
	.codigo.encendido {
		background: var(--zona);
		box-shadow: 0 0 32px color-mix(in srgb, var(--zona) 70%, transparent);
	}
	.taller :global(.mando) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.4rem;
		min-width: 2.5rem;
		height: 2.5rem;
		padding: 0 0.65rem;
		border: 1px solid rgb(255 255 255 / 0.18);
		border-radius: 0.6rem;
		background: rgb(12 14 17 / 0.72);
		color: #fff;
		font-size: 0.8rem;
		font-weight: 600;
	}
	.taller :global(.mando:hover) {
		background: rgb(40 44 50 / 0.9);
	}
</style>

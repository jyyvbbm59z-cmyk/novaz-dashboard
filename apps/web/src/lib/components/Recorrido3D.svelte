<script lang="ts">
	// El recorrido de una faena a pantalla completa: vuela a cada cosa en el orden en que menos se anda y, al cogerla, a la siguiente.
	import { Check, ChevronLeft, ChevronRight, X } from '@lucide/svelte';
	import type { ComponentProps } from 'svelte';
	import Taller3D from './Taller3D.svelte';

	type P = ComponentProps<typeof Taller3D>;
	type Art = P['articulos'][number];
	let {
		abierto = $bindable(false),
		paradas,
		articulos,
		plano,
		hecho,
		alHacer,
		texto = 'Ya lo tengo',
		alFallar
	}: {
		abierto?: boolean;
		paradas: Art[];
		articulos: Art[];
		plano: P['plano'];
		/** ¿Está ya cogida (o devuelta)? */
		hecho: (id: number) => boolean;
		alHacer: (id: number) => void;
		texto?: string;
		alFallar?: () => void;
	} = $props();

	let dlg = $state<HTMLDialogElement>();
	let indice = $state(0);
	let fin = $state(false);
	$effect(() => {
		if (abierto && dlg && !dlg.open) {
			indice = Math.max(0, paradas.findIndex((p) => !hecho(p.id)));
			fin = false;
			dlg.showModal();
		} else if (!abierto && dlg?.open) dlg.close();
	});
	const actual = $derived(paradas[indice]);
	const hechas = $derived(paradas.filter((p) => hecho(p.id)).length);
	function listo() {
		const id = actual.id;
		if (!hecho(id)) alHacer(id);
		// La siguiente que falte; si no quedan, se acabó
		const falta = (p: Art) => p.id !== id && !hecho(p.id);
		const sig = [...paradas.keys()].slice(indice + 1).find((i) => falta(paradas[i])) ?? paradas.findIndex(falta);
		if (sig < 0) fin = true;
		else indice = sig;
	}
</script>

<dialog bind:this={dlg} onclose={() => (abierto = false)} class="recorrido" aria-label="Recorrido por el taller">
	{#if abierto && actual}
		<div class="flex h-full flex-col">
			<div class="relative min-h-0 flex-1">
				<Taller3D {plano} {articulos} {paradas} {indice} {alFallar} clase="h-full rounded-none!">
					{#snippet acciones()}
						<button type="button" class="mando" onclick={() => (abierto = false)} aria-label="Cerrar"><X size={18} /></button>
					{/snippet}
				</Taller3D>
				{#if fin}
					<div class="absolute inset-0 grid place-items-center bg-black/70 p-6 text-center text-white">
						<div>
							<span class="mx-auto grid h-16 w-16 place-items-center rounded-full bg-ok text-white"><Check size={34} /></span>
							<p class="mt-4 text-2xl font-bold">{paradas.length === 1 ? 'Listo' : `Las ${paradas.length}, listas`}</p>
							<button type="button" class="btn btn-acento mt-5 h-12 px-8" onclick={() => (abierto = false)}>A trabajar</button>
						</div>
					</div>
				{/if}
			</div>
			<div class="{fin ? 'hidden' : ''} border-t border-white/10 bg-[#0b0d10] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
				<div class="mb-2.5 flex gap-1" aria-hidden="true">
					{#each paradas as p, i (p.id)}<span class="h-1.5 flex-1 rounded-full transition-colors {hecho(p.id) ? 'bg-ok' : i === indice ? 'bg-acento' : 'bg-white/15'}"></span>{/each}
				</div>
				<div class="flex items-center gap-2">
					<button type="button" class="paso" disabled={indice === 0} onclick={() => ((indice -= 1), (fin = false))} aria-label="Anterior"><ChevronLeft size={20} /></button>
					<button type="button" class="btn btn-acento h-13 flex-1 text-base" onclick={listo}><Check size={20} /> {hecho(actual.id) ? 'Siguiente' : texto} <span class="font-mono text-sm opacity-70">{hechas}/{paradas.length}</span></button>
					<button type="button" class="paso" disabled={indice === paradas.length - 1} onclick={() => (indice += 1)} aria-label="Siguiente"><ChevronRight size={20} /></button>
				</div>
			</div>
		</div>
	{/if}
</dialog>

<style>
	.recorrido {
		width: 100vw;
		height: 100dvh;
		max-width: none;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		background: #0b0d10;
	}
	.paso {
		display: grid;
		place-items: center;
		width: 3.25rem;
		height: 3.25rem;
		border: 1px solid rgb(255 255 255 / 0.18);
		border-radius: 0.7rem;
		color: #fff;
	}
	.paso:disabled {
		opacity: 0.3;
	}
</style>

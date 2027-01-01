<script lang="ts" module>
	export interface TareaPorCerrar {
		id: number;
		titulo: string;
		pasos: { texto: string; hecho: boolean }[];
	}
</script>

<script lang="ts">
	// Dar por hecha una tarea del local. Si le quedan pasos sin marcar, pregunta antes qué pasa con ellos.
	import { accion } from '$lib/enviar';
	import Hoja from './Hoja.svelte';

	let abierta = $state(false);
	let tarea = $state<TareaPorCerrar | null>(null);
	const faltan = $derived(tarea?.pasos.filter((p) => !p.hecho) ?? []);
	const algunoHecho = $derived(tarea?.pasos.some((p) => p.hecho) ?? false);

	export function cerrar(t: TareaPorCerrar, el?: HTMLElement) {
		if (t.pasos.every((p) => p.hecho)) return accion('/local?/estado', { id: t.id, estado: 'hecha' }, el);
		tarea = t;
		abierta = true;
	}
	async function decidir(que: 'hechos' | 'aparte', el: HTMLElement) {
		if (await accion('/local?/estado', { id: tarea!.id, estado: 'hecha', faltan: que }, el)) abierta = false;
	}
</script>

<Hoja bind:abierta titulo={faltan.length === 1 ? 'Queda un paso' : `Quedan ${faltan.length} pasos`}>
	{#if tarea}
		<p class="text-sm text-texto-2">«{tarea.titulo}» aún tiene sin marcar:</p>
		<ul class="my-3 flex list-disc flex-col gap-1 pl-5 text-sm">{#each faltan as p (p.texto)}<li>{p.texto}</li>{/each}</ul>
		<div class="flex flex-col gap-2">
			<button class="btn btn-acento h-12" onclick={(e) => decidir('hechos', e.currentTarget)}>{faltan.length === 1 ? 'También está hecho' : 'Están todos hechos'}</button>
			{#if algunoHecho}<button class="btn h-12" onclick={(e) => decidir('aparte', e.currentTarget)}>Cerrarla y pasar lo que falta a otra tarea</button>{/if}
			<button class="btn btn-fantasma h-11 text-texto-3" onclick={() => (abierta = false)}>Dejarla abierta</button>
		</div>
	{/if}
</Hoja>

<script lang="ts">
	import { page } from '$app/state';
	import Cabecera from '$comp/Cabecera.svelte';
	import FaenaForm from '$comp/FaenaForm.svelte';
	import Hoja from '$comp/Hoja.svelte';
	import { accion } from '$lib/enviar';
	import { diasEntre, faltanEnFaena, fechaLarga, sinVolver, textoDias } from '@novaz/core';
	import { ArrowRight, ClipboardList, Plus, RotateCcw, Trash2 } from '@lucide/svelte';

	let { data } = $props();
	// Desde la ficha de un vehículo: ?vehiculo=5&proc=12 (o &plan=3) abre el formulario ya relleno
	const nums = (k: string) => page.url.searchParams.getAll(k).map(Number).filter(Number.isInteger);
	let inicial = $state<{ vehiculo: number | null; procs: number[]; planes: number[]; pends: number[] }>((() => ({ vehiculo: nums('vehiculo')[0] ?? null, procs: nums('proc'), planes: nums('plan'), pends: nums('pend') }))());
	let hNueva = $state((() => page.url.searchParams.has('nueva') || nums('vehiculo').length > 0)());
	const alias = (id: number | null) => data.vehiculosMenu.find((v) => v.id === id)?.alias ?? null;
	type F = (typeof data.abiertas)[number];
	const resumen = (f: F) => {
		const utiles = f.lineas.filter((l) => l.articuloId != null);
		const fuera = sinVolver(f.lineas).length;
		const sacadas = utiles.filter((l) => l.sacada).length;
		const sinResolver = faltanEnFaena(f.lineas);
		return { total: utiles.length, sacadas, fuera, sinResolver };
	};
	function repetir(f: F) {
		inicial = { vehiculo: f.vehiculoId, procs: [...f.procedimientoIds], planes: [...f.planIds], pends: [] };
		hNueva = true;
	}
	function nueva() {
		inicial = { vehiculo: null, procs: [], planes: [], pends: [] };
		hNueva = true;
	}
</script>

<svelte:head><title>Faenas · {data.ajustes.nombreTaller}</title></svelte:head>

<Cabecera titulo="Faenas" antetitulo="Taller">
	<button class="btn btn-acento" onclick={nueva}><Plus size={16} /> Preparar faena</button>
</Cabecera>

{#if data.abiertas.length}
	<ul class="grid gap-3 sm:grid-cols-2">
		{#each data.abiertas as f (f.id)}
			{@const r = resumen(f)}
			<li class="tarjeta flex items-stretch overflow-hidden">
				<a href="/faenas/{f.id}" class="flex min-w-0 flex-1 flex-col gap-3 p-4 transition hover:bg-superficie-2">
					<span class="flex items-start gap-3">
						<span class="min-w-0 flex-1">
							{#if alias(f.vehiculoId)}<span class="etiqueta block">{alias(f.vehiculoId)}</span>{/if}
							<span class="block text-base font-semibold">{f.titulo}</span>
							{#if f.fecha}<span class="block text-sm {f.fecha < data.hoy ? 'nivel-vencido' : 'text-texto-2'}">{fechaLarga(f.fecha)} · {textoDias(diasEntre(data.hoy, f.fecha))}</span>{/if}
						</span>
						<ArrowRight size={16} class="mt-1 shrink-0 text-texto-3" />
					</span>
					{#if f.noArrancar || f.falta}<span class="text-sm">{#if f.noArrancar}<span class="block font-semibold nivel-vencido">No arrancar: hay algo sin apretar</span>{/if}{#if f.falta}<span class="block text-texto-2">{f.falta}</span>{/if}</span>{/if}
					<span>
						<span class="block h-1.5 overflow-hidden rounded-full bg-superficie-3"><span class="block h-full rounded-full bg-acento" style="width: {r.total ? (r.sacadas / r.total) * 100 : 0}%"></span></span>
						<span class="mt-1.5 block text-xs text-texto-3">
							{r.sacadas} de {r.total} sacadas{#if r.fuera}{' · '}<span class="nivel-urgente">{r.fuera} fuera de su sitio</span>{/if}{#if r.sinResolver}{' · '}<span class="nivel-pronto">{r.sinResolver} {r.sinResolver === 1 ? 'falta' : 'faltan'}</span>{/if}
						</span>
					</span>
				</a>
				<button class="flex w-11 shrink-0 items-center justify-center border-l border-borde text-texto-3 hover:text-vencido" aria-label="Borrar «{f.titulo}»" onclick={() => confirm(r.fuera ? `«${f.titulo}» tiene ${r.fuera} herramientas sin devolver. ¿Borrarla igualmente?` : `¿Borrar «${f.titulo}»?`) && accion('/faenas?/borrar', { id: f.id })}><Trash2 size={15} /></button>
			</li>
		{/each}
	</ul>
{:else}
	<div class="vacio">
		<ClipboardList size={28} class="mx-auto mb-3 text-texto-3" />
		<p class="mb-1 text-base text-texto-2">Prepara el trabajo antes de mancharte las manos</p>
		<p class="mx-auto mb-4 max-w-md text-sm">Eliges qué vas a hacer y sale la lista: qué herramienta sacar y de qué cajón, con qué dinamométrica va cada par y qué te falta comprar. Al terminar, compruebas que todo ha vuelto a su sitio.</p>
		<button class="btn btn-acento" onclick={nueva}><Plus size={16} /> Preparar la primera</button>
	</div>
{/if}

{#if data.cerradas.length}
	<p class="etiqueta mt-8 mb-2">Terminadas</p>
	<ul class="tarjeta lista-filas">
		{#each data.cerradas as f (f.id)}
			<li class="flex items-center gap-2 pr-2">
				<a href="/faenas/{f.id}" class="flex min-w-0 flex-1 items-center gap-3 px-4 py-2.5 hover:bg-superficie-2">
					<span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{f.titulo}</span><span class="block truncate text-xs text-texto-3">{[alias(f.vehiculoId), f.cerrada ? fechaLarga(f.cerrada) : null].filter(Boolean).join(' · ')}</span></span>
				</a>
				{#if f.procedimientoIds.length || f.planIds.length}<button class="btn h-8 px-2.5 text-xs" onclick={() => repetir(f)}><RotateCcw size={13} /> Repetir</button>{/if}
			</li>
		{/each}
	</ul>
{/if}

<Hoja bind:abierta={hNueva} titulo="Preparar faena">
	{#key inicial}<FaenaForm hoy={data.hoy} pends={inicial.pends} opciones={data.opciones} vehiculo={inicial.vehiculo} procs={inicial.procs} planes={inicial.planes} />{/key}
</Hoja>

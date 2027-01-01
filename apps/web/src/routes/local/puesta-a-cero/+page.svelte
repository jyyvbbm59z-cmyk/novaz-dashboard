<script lang="ts">
	// Puesta a cero: las zonas del local, cuántas van y por cuál seguir.
	import Cabecera from '$comp/Cabecera.svelte';
	import { fechaLarga, sumarDias, type ZonaPuesta } from '@novaz/core';
	import { ArrowRight, Check, ChevronRight, CircleCheck, Images, Tag } from '@lucide/svelte';

	let { data } = $props();
	const r = $derived(data.resumen);
	const sig = $derived(r.siguiente);
	const fin = $derived(sumarDias(data.hoy, r.total - r.hechas - 1));
	const fotos = (n: number) => (n === 1 ? '1 foto' : `${n} fotos`);
	const falta = (z: ZonaPuesta) =>
		z.paso === 'cerrar' ? 'Todo hecho: solo queda cerrarla' : `Falta ${[!z.tirado && 'tirar', !z.reforma && 'marcar la reforma', z.faltanFotos && fotos(z.faltanFotos)].filter(Boolean).join(', ')}`;
</script>

<svelte:head><title>Puesta a cero · {data.ajustes.nombreTaller}</title></svelte:head>

<Cabecera titulo="Puesta a cero" volver={{ href: '/local', texto: 'El local' }} />

<div class="mx-auto flex max-w-2xl flex-col gap-4 lg:mx-0">
	<section class="tarjeta p-4">
		<div class="flex items-baseline justify-between gap-3">
			<p><span class="cifra text-4xl">{r.hechas}</span> <span class="text-texto-2">de {r.total} zonas</span></p>
			{#if sig}<p class="text-right text-xs text-texto-3">Con una al día, acabas el {fechaLarga(fin)}</p>{/if}
		</div>
		<div class="mt-3 flex gap-1" aria-hidden="true">
			{#each r.zonas as z (z.zona.id)}<span class="h-2 flex-1 rounded-full {z.terminada ? 'bg-acento' : z.empezada ? 'bg-acento/40' : 'bg-superficie-3'}"></span>{/each}
		</div>
		{#if sig}
			<a href="/local/puesta-a-cero/{sig.zona.codigo}" class="btn btn-acento mt-4 h-14 w-full text-base">
				{sig.empezada ? 'Seguir con' : 'Empezar por'} {sig.zona.nombre} <ArrowRight size={20} />
			</a>
		{:else if r.total}
			<p class="mt-4 flex items-center gap-2 font-medium"><CircleCheck size={20} class="nivel-ok" /> El local está a cero.</p>
		{:else}
			<p class="mt-4 text-sm text-texto-2">Primero hacen falta las zonas del local: están en el <a href="/inventario/plano" class="text-acento">plano</a>.</p>
		{/if}
	</section>

	{#if r.porRepasar.length}
		<a href="/local/puesta-a-cero/fotos" class="tarjeta flex items-center gap-3 p-4 transition hover:border-texto-3/40">
			<Images size={20} class="shrink-0 text-acento" />
			<span class="min-w-0 flex-1"><span class="block text-sm font-medium">{r.porRepasar.length === 1 ? '1 foto' : `${r.porRepasar.length} fotos`} sin pasar al inventario</span><span class="block text-xs text-texto-3">Sin prisa: se hace sentado, en cualquier sitio</span></span>
			<ChevronRight size={18} class="shrink-0 text-texto-3" />
		</a>
	{/if}
	{#if data.reforma.abiertas}
		<a href="/local" class="tarjeta flex items-center gap-3 p-4 transition hover:border-texto-3/40">
			<Tag size={20} class="shrink-0 text-[#4f9be0]" />
			<span class="min-w-0 flex-1"><span class="block text-sm font-medium">{data.reforma.abiertas} {data.reforma.abiertas === 1 ? 'cosa pendiente' : 'cosas pendientes'} de la reforma</span><span class="block text-xs text-texto-3">{data.reforma.conCinta} con su cinta azul puesta</span></span>
			<ChevronRight size={18} class="shrink-0 text-texto-3" />
		</a>
	{/if}

	<ul class="tarjeta lista-filas overflow-hidden">
		{#each r.zonas as z (z.zona.id)}
			<li>
				<a href="/local/puesta-a-cero/{z.zona.codigo}" class="flex items-center gap-3 px-4 py-3 hover:bg-superficie-2">
					<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold text-white" style="background: {z.zona.color}">{z.zona.codigo}</span>
					<span class="min-w-0 flex-1">
						<span class="block truncate text-sm font-medium">{z.zona.nombre}</span>
						<span class="block truncate text-xs text-texto-3">{z.terminada ? `Hecha el ${fechaLarga(z.terminada)}` : z.empezada ? falta(z) : 'Sin empezar'}</span>
					</span>
					{#if z.terminada}<Check size={18} class="shrink-0 nivel-ok" />{:else}<ChevronRight size={18} class="shrink-0 text-texto-3" />{/if}
				</a>
			</li>
		{/each}
	</ul>
</div>

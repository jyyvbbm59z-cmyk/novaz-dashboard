<script lang="ts">
	// Cerrar el taller: solo sale lo que queda por mirar. Un botón al final y a casa.
	import { enhance } from '$app/forms';
	import AMedias from '$comp/AMedias.svelte';
	import Cabecera from '$comp/Cabecera.svelte';
	import { accion, enviar } from '$lib/enviar';
	import { euros, textoDias } from '@novaz/core';
	import { Check, CircleCheck, DoorClosed, QrCode, ReceiptText, Trash2, TriangleAlert } from '@lucide/svelte';

	let { data } = $props();
	let otraVez = $state(false);
	const cerrado = $derived(Boolean(data.cerrado) && !otraVez);
	let basura = $state((() => data.cerrado?.basura ?? false)());
	const fuera = $derived(data.faenas.reduce((n, f) => n + f.fuera.length, 0));
	const aMedias = $derived(data.faenas.filter((f) => f.falta || f.noArrancar || f.fuera.length));
	const puede = (p: (typeof data.permisos)[number]) => data.permisos.includes(p);
</script>

<svelte:head><title>Cerrar el taller · {data.ajustes.nombreTaller}</title></svelte:head>

<Cabecera titulo={cerrado ? 'Taller cerrado' : 'Cerrar el taller'} volver={{ href: '/local', texto: 'El local' }} />

<div class="mx-auto flex max-w-2xl flex-col gap-4 lg:mx-0">
	{#if cerrado}
		<section class="tarjeta flex flex-col gap-4 p-4">
			<p class="flex items-center gap-2 text-lg font-semibold"><CircleCheck size={24} class="nivel-ok" /> {data.cerrado?.fuera ? 'Hasta la próxima' : 'Todo en su sitio. Hasta la próxima'}</p>
			{#if data.hecho.cosas.length || data.hecho.gastado}
				<div>
					<h2 class="mb-1.5 text-sm font-semibold">Hoy</h2>
					<ul class="flex flex-col gap-1.5 text-sm text-texto-2">
						{#each data.hecho.cosas as c (c)}<li class="flex gap-2"><Check size={16} class="mt-0.5 shrink-0 nivel-ok" /> {c}</li>{/each}
						{#if data.hecho.gastado}<li class="flex gap-2"><ReceiptText size={16} class="mt-0.5 shrink-0 text-texto-3" /> {euros(data.hecho.gastado)} gastados</li>{/if}
					</ul>
				</div>
			{/if}
			{#if aMedias.length}
				<div>
					<h2 class="mb-1.5 text-sm font-semibold">El próximo día, por aquí</h2>
					<ul class="flex flex-col gap-2 text-sm">
						{#each aMedias as f (f.id)}
							<li>
								<a href="/faenas/{f.id}" class="block rounded-lg bg-superficie-2 px-3 py-2.5">
									<span class="block font-medium">{f.titulo}{#if f.vehiculo}<span class="font-normal text-texto-3">{' · '}{f.vehiculo}</span>{/if}</span>
									{#if f.falta}<span class="block text-texto-2">{f.falta}</span>{/if}
									{#if f.fuera.length}<span class="block nivel-urgente">{f.fuera.length} {f.fuera.length === 1 ? 'herramienta fuera' : 'herramientas fuera'}</span>{/if}
									{#if f.noArrancar}<span class="flex items-center gap-1.5 font-medium nivel-vencido"><TriangleAlert size={14} /> No arrancar</span>{/if}
								</a>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
			<div class="grid grid-cols-2 gap-2">
				<button class="btn h-12" onclick={() => ((basura = data.cerrado?.basura ?? false), (otraVez = true))}>Aún no me voy</button>
				<a href="/" class="btn btn-acento h-12">Ir al inicio</a>
			</div>
		</section>
	{:else}
		{#each data.faenas as f (f.id)}
			<section class="tarjeta overflow-hidden">
				<div class="flex items-center gap-3 px-4 py-3">
					<h2 class="min-w-0 flex-1 text-base font-semibold">{f.titulo}{#if f.vehiculo}<span class="font-normal text-texto-3">{' · '}{f.vehiculo}</span>{/if}</h2>
					<a href="/faenas/{f.id}" class="btn h-11 shrink-0 px-3 text-sm">Abrir</a>
				</div>
				{#if f.fuera.length}
					<div class="border-t border-borde">
						<p class="px-4 pt-3 pb-1 text-sm font-medium nivel-urgente">{f.fuera.length === 1 ? 'Falta 1 por volver' : `Faltan ${f.fuera.length} por volver`}</p>
						<ul class="lista-filas">
							{#each f.fuera as x (x.i)}
								<li>
									<button class="flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-superficie-2" aria-label="{x.nombre} ya está en su sitio" onclick={(e) => accion(`/faenas/${f.id}?/marcar`, { i: x.i, campo: 'vuelta', valor: true }, e.currentTarget)}>
										<span class="h-7 w-7 shrink-0 rounded-lg border-2 border-texto-3/60"></span>
										<span class="min-w-0 flex-1 text-sm font-medium">{x.nombre}</span>
										{#if x.codigo}<span class="shrink-0 font-mono text-sm font-bold text-texto-2">{x.codigo}</span>{/if}
									</button>
								</li>
							{/each}
						</ul>
						{#if f.fuera.length > 1}
							<div class="px-4 py-3"><button class="btn h-12 w-full" onclick={(e) => accion(`/faenas/${f.id}?/todas`, { campo: 'vuelta' }, e.currentTarget)}><Check size={18} /> Todo está en su sitio</button></div>
						{/if}
					</div>
				{/if}
				<div class="border-t border-borde p-4"><AMedias faenaId={f.id} falta={f.falta} noArrancar={f.noArrancar} /></div>
			</section>
		{/each}

		{#if data.seVan.length}
			<section class="tarjeta overflow-hidden">
				<h2 class="px-4 pt-3 pb-1 text-base font-semibold">Hoy se va contigo</h2>
				<ul class="lista-filas">
					{#each data.seVan as x (x.id)}
						<li class="flex items-center gap-3 py-2 pr-2 pl-4">
							<span class="min-w-0 flex-1">
								<span class="block text-sm font-medium">{x.nombre}</span>
								<span class="block text-xs text-texto-3">{[x.codigo, x.paso === 'devolver' ? 'para devolver' : 'de casa', x.dias ? textoDias(x.dias) : 'hoy'].filter(Boolean).join(' · ')}</span>
							</span>
							<button class="btn h-11 shrink-0 px-3 text-sm" onclick={(e) => accion('/inventario/paso?/salir', { id: x.id }, e.currentTarget)}>Me lo llevo</button>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<form method="POST" action="?/cerrar" use:enhance={enviar({ reset: false, alTerminar: () => { otraVez = false; scrollTo({ top: 0 }); } })} class="flex flex-col gap-4">
			<label class="tarjeta flex min-h-16 cursor-pointer items-center gap-4 p-4 {basura ? 'border-ok/60' : data.basura.toca ? 'border-urgente/60' : ''}">
				<Trash2 size={24} class="shrink-0 {basura ? 'nivel-ok' : data.basura.toca ? 'nivel-urgente' : 'text-texto-3'}" />
				<span class="min-w-0 flex-1">
					<span class="block font-semibold">Me llevo la basura</span>
					{#if data.basura.dias}<span class="block text-sm {data.basura.toca ? 'nivel-urgente' : 'text-texto-3'}">{data.basura.dias === 1 ? 'Hace 1 día que no sale' : `Hace ${data.basura.dias} días que no sale`}</span>{/if}
				</span>
				<input type="checkbox" name="basura" bind:checked={basura} class="h-7 w-7 shrink-0 accent-[var(--ok)]" />
			</label>

			{#if data.lista.length}
				<section class="tarjeta p-4">
					<h2 class="mb-2 text-base font-semibold">Y una última mirada</h2>
					<ul class="grid grid-cols-1 gap-x-6 gap-y-2 text-texto-2 sm:grid-cols-2">
						{#each data.lista as x (x)}<li class="flex items-baseline gap-2.5"><span class="h-1.5 w-1.5 shrink-0 -translate-y-0.5 rounded-full bg-acento"></span>{x}</li>{/each}
					</ul>
				</section>
			{/if}

			<button class="btn btn-acento h-16 text-lg"><DoorClosed size={24} /> {fuera ? `Cerrar con ${fuera} fuera` : 'Cerrar el taller'}</button>
		</form>

		<div class="flex flex-wrap justify-center gap-2">
			{#if puede('dinero')}<a href="/contabilidad/tickets" class="btn btn-fantasma h-11 text-sm text-texto-2"><ReceiptText size={16} /> Me queda un ticket</a>{/if}
			{#if puede('inventario')}<a href="/inventario/etiquetas?cierre" class="btn btn-fantasma h-11 text-sm text-texto-2"><QrCode size={16} /> QR para la puerta</a>{/if}
		</div>
	{/if}
</div>

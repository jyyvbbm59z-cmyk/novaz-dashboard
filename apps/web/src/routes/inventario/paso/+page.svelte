<script lang="ts">
	// De paso: piezas que esperan a montarse, cosas de casa y lo que hay que devolver. Todo con sitio y último día.
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import BotonSitio from '$comp/BotonSitio.svelte';
	import CampoPlazo from '$comp/CampoPlazo.svelte';
	import CampoSitio from '$comp/CampoSitio.svelte';
	import ColaFotos from '$comp/ColaFotos.svelte';
	import Hoja from '$comp/Hoja.svelte';
	import LocalizarHoja from '$comp/LocalizarHoja.svelte';
	import { avisar } from '$lib/avisos.svelte';
	import { accion, enviar } from '$lib/enviar';
	import { subirArchivo } from '$lib/imagenes';
	import { dePaso, fechaLarga, MOTIVOS, sitioHabitual, textoDias } from '@novaz/core';
	import type { MotivoPaso } from '@novaz/core/schema';
	import { Check, House, Package, Plus, Undo2, Wrench } from '@lucide/svelte';

	let { data } = $props();
	const cosas = $derived(dePaso(data.articulos, data.hoy));
	type Cosa = (typeof cosas)[number];
	const ICONO = { montar: Wrench, casa: House, devolver: Undo2 };
	const grupos = $derived(
		[
			{ titulo: 'Se les ha pasado el día', c: 'nivel-vencido', xs: cosas.filter((x) => x.dias != null && x.dias < 0) },
			{ titulo: 'Esta semana', c: 'nivel-pronto', xs: cosas.filter((x) => x.dias != null && x.dias >= 0 && x.dias <= 7) },
			{ titulo: 'Más adelante', c: 'text-texto', xs: cosas.filter((x) => x.dias == null || x.dias > 7) }
		].filter((g) => g.xs.length)
	);

	let hDejar = $state((() => page.url.searchParams.has('dejar'))());
	let paso = $state<MotivoPaso>('casa');
	let hasta = $state('');
	let fotos = $state<File[]>([]);
	function abrir() {
		paso = 'casa';
		hasta = '';
		fotos = [];
		hDejar = true;
	}
	async function dejado(d: Record<string, unknown>) {
		const id = Number(d.articuloId);
		hDejar = false;
		for (const f of fotos) await subirArchivo(f, { entidad: 'articulo', entidadId: id }).catch((e: Error) => avisar(`Foto: ${e.message}`, 'error'));
		if (fotos.length) await invalidateAll();
		fotos = [];
	}

	// Qué se hace con una cosa: ya no está, se queda más días o se queda del todo
	let hCosa = $state(false);
	let cosa = $state<Cosa['a'] | null>(null);
	let nuevoDia = $state('');
	function tocar(x: Cosa) {
		cosa = x.a;
		nuevoDia = '';
		hCosa = true;
	}
	async function hacer(que: 'salir' | 'quedarse' | 'alargar', el?: Element) {
		if (cosa && (await accion(`?/${que}`, { id: cosa.id, ...(que === 'alargar' ? { hasta: nuevoDia } : {}) }, el))) hCosa = false;
	}

	let hLoc = $state(false);
	let locId = $state<number | null>(null);
	const localizado = $derived(data.articulos.find((a) => a.id === locId) ?? null);
</script>

<svelte:head><title>De paso · {data.ajustes.nombreTaller}</title></svelte:head>

<div class="mb-6 flex flex-wrap items-center justify-between gap-3">
	<p class="max-w-xl text-sm text-texto-2">Lo que no vive aquí: piezas esperando a montarse, cosas de casa y lo que hay que devolver. Cada una con su sitio y su último día.</p>
	<button class="btn btn-acento h-11" onclick={abrir}><Plus size={16} /> Dejar algo</button>
</div>

{#each grupos as g (g.titulo)}
	<section class="mb-7">
		<h2 class="mb-2 text-base font-semibold {g.c}">{g.titulo} <span class="cifra text-texto-3">{g.xs.length}</span></h2>
		<ul class="tarjeta lista-filas">
			{#each g.xs as x (x.a.id)}
				{@const I = ICONO[x.a.paso!]}
				<li class="flex items-center">
					<button class="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left transition hover:bg-superficie-2" onclick={() => tocar(x)}>
						<span class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-superficie-3 text-texto-3">
							{#if x.a.portada}<img src="/archivos/{x.a.portada}?mini" alt="" class="h-full w-full bg-foto object-cover" />{:else}<I size={18} />{/if}
						</span>
						<span class="min-w-0 flex-1">
							<span class="line-clamp-2 text-sm leading-snug font-medium">{x.a.nombre}</span>
							<span class="line-clamp-2 text-xs text-texto-3">{#if x.dias != null}<span class="font-semibold {x.dias < 0 ? 'nivel-vencido' : x.dias <= 7 ? 'nivel-pronto' : 'text-texto-2'}">{textoDias(x.dias)}</span>{' · '}{/if}{x.a.paso === 'montar' && x.a.notas ? x.a.notas : `${MOTIVOS[x.a.paso!].nombre}${x.a.notas ? ` · ${x.a.notas}` : ''}`}</span>
						</span>
					</button>
					{#if x.a.sitio.codigo}<BotonSitio codigo={x.a.sitio.codigo} nombre={x.a.nombre} alPulsar={() => ((locId = x.a.id), (hLoc = true))} />{/if}
				</li>
			{/each}
		</ul>
	</section>
{:else}
	<div class="vacio">
		<Package size={28} class="mx-auto mb-3 text-texto-3" />
		<p class="mb-1 text-base text-texto-2">Nada de paso</p>
		<p class="mx-auto max-w-md text-sm">Cuando dejes algo que no es del taller, apúntalo con su día. Las piezas que compres para una avería aparecen aquí solas.</p>
	</div>
{/each}

<Hoja bind:abierta={hDejar} titulo="Dejar algo">
	<form method="POST" action="?/dejar" use:enhance={enviar({ alTerminar: dejado })} class="flex flex-col gap-5">
		<label class="campo"><span>¿Qué es?</span><input name="nombre" class="input h-12" required maxlength="120" placeholder="Caja de ropa de invierno" /></label>
		<div class="campo">
			<span>¿Por qué está aquí?</span>
			<input type="hidden" name="paso" value={paso} />
			<div class="grid grid-cols-3 gap-2">
				{#each [['casa', 'De casa'], ['devolver', 'Devolver'], ['montar', 'Montar']] as const as [v, t] (v)}
					{@const I = ICONO[v]}
					<button type="button" class="chip h-11 justify-center gap-2 text-sm {paso === v ? 'border-acento bg-acento/10 font-semibold text-texto' : ''}" aria-pressed={paso === v} onclick={() => (paso = v)}><I size={15} /> {t}</button>
				{/each}
			</div>
		</div>
		{#key paso}<CampoSitio plano={data.plano} articulos={data.articulos} propuesto={sitioHabitual(data.articulos, paso)} />{/key}
		<CampoPlazo hoy={data.hoy} bind:valor={hasta} />
		<div class="campo"><span>Foto</span><ColaFotos bind:fotos /></div>
		<label class="campo"><span>Nota</span><input name="notas" class="input" placeholder="De quién es, a qué tienda va…" /></label>
		<button class="btn btn-acento h-12">Guardar</button>
	</form>
</Hoja>

<Hoja bind:abierta={hCosa} titulo={cosa?.nombre ?? ''}>
	{#if cosa}
		<div class="flex flex-col gap-5">
			<p class="text-sm text-texto-2">{cosa.sitio.codigo ? `En ${cosa.sitio.codigo}` : 'Sin sitio'}{cosa.hasta ? ` · hasta el ${fechaLarga(cosa.hasta)}` : ''}</p>
			<button class="btn btn-acento h-12" onclick={(e) => hacer('salir', e.currentTarget)}><Check size={18} /> {MOTIVOS[cosa.paso ?? 'casa'].salida}</button>
			<div class="flex flex-col gap-3 rounded-lg border border-borde p-3">
				<CampoPlazo hoy={data.hoy} bind:valor={nuevoDia} titulo="Se queda más tiempo" />
				<button class="btn h-11" disabled={!nuevoDia} onclick={() => hacer('alargar')}>Cambiar el día</button>
			</div>
			<button class="self-start text-sm font-semibold text-acento hover:underline" onclick={() => hacer('quedarse')}>Se queda para siempre: es del taller</button>
		</div>
	{/if}
</Hoja>

<LocalizarHoja bind:abierta={hLoc} articulo={localizado} articulos={data.articulos} plano={data.plano} />

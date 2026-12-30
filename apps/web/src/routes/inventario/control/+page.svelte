<script lang="ts">
	// Control del inventario: lo que hay que comprobar, lo que caduca, lo que no aparece y los datos que conviene arreglar.
	import { enhance } from '$app/forms';
	import Hoja from '$comp/Hoja.svelte';
	import { accion, enviar } from '$lib/enviar';
	import { diasEntre, fechaLarga, revisarInventario, textoDias } from '@novaz/core';
	import { ArrowRight, CircleCheck, ClipboardCheck, ScanSearch } from '@lucide/svelte';

	let { data } = $props();
	const r = $derived(revisarInventario(data.articulos, data.controles, data.hoy));
	type Art = (typeof data.articulos)[number];
	const vivas = $derived(data.articulos.filter((a) => a.estado !== 'baja'));
	const sinRecontar = $derived(vivas.filter((a) => !a.ultimoRecuento || diasEntre(a.ultimoRecuento, data.hoy) > 180).length);
	const NIVEL: Record<string, { t: string; c: string }> = {
		no_apta: { t: 'No es apta', c: 'nivel-vencido' },
		vencido: { t: 'Comprobación caducada', c: 'nivel-vencido' },
		nunca: { t: 'Sin comprobar', c: 'nivel-urgente' },
		pronto: { t: 'Toca pronto', c: 'nivel-pronto' },
		ok: { t: 'Al día', c: 'nivel-ok' }
	};
	const ficha = (a: Art) => `/inventario?ver=${a.id}`;
	const limpio = $derived(!r.controles.some((x) => x.e.nivel !== 'ok') && !r.caducan.length && !r.incompletos.length && !r.perdidas.length && !r.reparar.length && !r.bajos.length);

	let hControl = $state(false);
	let controlando = $state<Art | null>(null);
	let verMinimos = $state(false);
</script>

<svelte:head><title>Control · {data.ajustes.nombreTaller}</title></svelte:head>

{#snippet cabeza(titulo: string, cuantos: number, nota: string | null = null)}
	<h2 class="text-base font-semibold">{titulo} <span class="cifra text-texto-3">{cuantos}</span></h2>
	{#if nota}<p class="mt-0.5 mb-2 text-sm text-texto-3">{nota}</p>{:else}<div class="mb-2"></div>{/if}
{/snippet}
{#snippet nombre(a: Art, detalle: string)}
	<a href={ficha(a)} class="min-w-0 flex-1 hover:underline"><span class="block text-sm font-medium">{a.nombre}</span><span class="block text-xs text-texto-3">{detalle}</span></a>
{/snippet}

<a href="/inventario/recuento" class="tarjeta mb-8 flex items-center gap-4 p-4 transition hover:border-texto-3/40">
	<ScanSearch size={22} class="shrink-0 text-acento" />
	<span class="min-w-0 flex-1"><span class="block font-semibold">Hacer recuento</span><span class="block text-sm text-texto-3">{sinRecontar ? `${sinRecontar} de ${vivas.length} cosas sin ver en los últimos seis meses` : 'Todo visto en los últimos seis meses'}</span></span>
	<ArrowRight size={16} class="shrink-0 text-texto-3" />
</a>

{#if limpio}<p class="mb-8 flex items-center gap-2 text-sm"><CircleCheck size={18} class="nivel-ok" /> Nada que reclamar: todo aparece, está completo y al día.</p>{/if}

<div class="grid grid-cols-1 items-start gap-x-8 gap-y-8 lg:grid-cols-2">
	{#if r.perdidas.length}
		<section>
			{@render cabeza('No aparecen', r.perdidas.length)}
			<ul class="tarjeta lista-filas">
				{#each r.perdidas as a (a.id)}
					<li class="flex items-center gap-3 px-4 py-2.5">{@render nombre(a, a.sitio.codigo ? `Su sitio es ${a.sitio.codigo}` : 'Sin sitio en el plano')}<button class="btn h-9 px-3 text-xs" onclick={() => accion('/inventario/control?/estado', { id: a.id })}>Ha aparecido</button></li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if r.caducan.length}
		<section>
			{@render cabeza('Caducan', r.caducan.length)}
			<ul class="tarjeta lista-filas">
				{#each r.caducan as { a, dias } (a.id)}
					<li class="flex items-center gap-3 px-4 py-2.5">{@render nombre(a, a.sitio.codigo ?? 'Sin sitio')}<span class="shrink-0 text-xs font-semibold {dias < 0 ? 'nivel-vencido' : dias <= 30 ? 'nivel-urgente' : 'nivel-pronto'}">{dias < 0 ? 'caducado' : 'caduca'} {textoDias(dias)}</span></li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if r.controles.length}
		<section>
			{@render cabeza('Comprobaciones periódicas', r.controles.length, 'Una dinamométrica descalibrada miente sin avisar. Compárala con otra o llévala a calibrar, y apúntalo.')}
			<ul class="tarjeta lista-filas">
				{#each r.controles as { a, e } (a.id)}
					<li class="flex items-center gap-3 px-4 py-2.5">
						<a href={ficha(a)} class="min-w-0 flex-1 hover:underline"><span class="block text-sm font-medium">{a.nombre}</span><span class="block text-xs {NIVEL[e.nivel].c}">{NIVEL[e.nivel].t}{e.proxima && e.nivel !== 'no_apta' ? ` · ${e.nivel === 'vencido' ? 'tocaba' : 'la próxima'} el ${fechaLarga(e.proxima)}` : ''}</span></a>
						<button class="btn h-9 px-3 text-xs" onclick={() => ((controlando = a), (hControl = true))}><ClipboardCheck size={14} /> Apuntar</button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if r.incompletos.length}
		<section>
			{@render cabeza('Juegos incompletos', r.incompletos.length)}
			<ul class="tarjeta lista-filas">
				{#each r.incompletos as { a, faltan } (a.id)}
					<li class="flex items-center gap-3 px-4 py-2.5">{@render nombre(a, `Falta: ${faltan.join(' · ')}`)}<button class="btn h-9 px-3 text-xs" onclick={async () => { for (const t of faltan) await accion('/compras?/anadir', { texto: t }); (await import('$lib/avisos.svelte')).avisar('En la lista de la compra'); }}>Comprar</button></li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if r.reparar.length}
		<section>
			{@render cabeza('A reparar', r.reparar.length)}
			<ul class="tarjeta lista-filas">{#each r.reparar as a (a.id)}<li class="flex items-center gap-3 px-4 py-2.5">{@render nombre(a, a.notas ?? a.sitio.codigo ?? '')}<button class="btn h-9 px-3 text-xs" onclick={() => accion('/inventario/control?/estado', { id: a.id })}>Arreglada</button></li>{/each}</ul>
		</section>
	{/if}
	{#if r.bajos.length}
		<section>
			{@render cabeza('Por debajo del mínimo', r.bajos.length, 'Ya están en la lista de la compra.')}
			<ul class="tarjeta lista-filas">{#each r.bajos as a (a.id)}<li class="flex items-center gap-3 px-4 py-2.5">{@render nombre(a, `Quedan ${a.cantidad.toLocaleString('es-ES')} de ${a.stockMinimo!.toLocaleString('es-ES')} ${a.unidad}`)}</li>{/each}</ul>
		</section>
	{/if}
</div>

<!-- Datos que conviene arreglar: no corren prisa, van aparte y plegados -->
{#if r.malTipo.length || r.sinMinimo.length || r.porConfirmar.length || r.repetidos.length || r.sinSitio.length}
	<h2 class="mt-12 mb-3 text-lg font-semibold">Para afinar el inventario</h2>
	<div class="tarjeta lista-filas">
		{#if r.sinSitio.length}
			<details class="group"><summary class="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm"><span class="flex-1 font-medium">Sin sitio en el plano</span><span class="cifra text-texto-3">{r.sinSitio.length}</span></summary>
				<ul class="flex flex-col gap-1.5 px-4 pb-4 text-sm">{#each r.sinSitio as a (a.id)}<li><a class="hover:underline" href={ficha(a)}>{a.nombre}</a></li>{/each}</ul></details>
		{/if}
		{#if r.malTipo.length}
			<details><summary class="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm"><span class="flex-1 font-medium">Apuntados como herramienta, pero se gastan</span><span class="cifra text-texto-3">{r.malTipo.length}</span></summary>
				<ul class="flex flex-col gap-2 px-4 pb-4 text-sm">{#each r.malTipo as { a, seria } (a.id)}<li class="flex items-center gap-3"><a class="min-w-0 flex-1 hover:underline" href={ficha(a)}>{a.nombre}</a><button class="btn h-8 px-2.5 text-xs" onclick={() => accion('/inventario/control?/tipo', { id: a.id, tipo: seria })}>Es {seria}</button></li>{/each}</ul></details>
		{/if}
		{#if r.sinMinimo.length}
			<details bind:open={verMinimos}><summary class="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm"><span class="flex-1 font-medium">Consumibles y recambios sin mínimo</span><span class="cifra text-texto-3">{r.sinMinimo.length}</span></summary>
				<form method="POST" action="/inventario/control?/minimos" use:enhance={enviar()} class="px-4 pb-4">
					<p class="mb-3 text-xs text-texto-3">Con un mínimo, al bajar de ahí aparecen solos en la compra. Rellena los que te importen.</p>
					<ul class="mb-3 flex flex-col gap-2">{#each r.sinMinimo as a (a.id)}<li><label class="flex items-center gap-3 text-sm"><span class="min-w-0 flex-1">{a.nombre}{' '}<span class="text-xs text-texto-3">· hay {a.cantidad.toLocaleString('es-ES')} {a.unidad}</span></span><input name="min_{a.id}" class="input h-9 w-20 text-right" inputmode="decimal" aria-label="Mínimo de {a.nombre}" /></label></li>{/each}</ul>
					<button class="btn btn-acento h-10">Guardar mínimos</button>
				</form></details>
		{/if}
		{#if r.porConfirmar.length}
			<details><summary class="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm"><span class="flex-1 font-medium">Con algo por confirmar</span><span class="cifra text-texto-3">{r.porConfirmar.length}</span></summary>
				<ul class="flex flex-col gap-2 px-4 pb-4 text-sm">{#each r.porConfirmar as a (a.id)}<li><a class="hover:underline" href={ficha(a)}>{a.nombre}</a><span class="block text-xs text-texto-3">{a.notas}</span></li>{/each}</ul></details>
		{/if}
		{#if r.repetidos.length}
			<details><summary class="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm"><span class="flex-1 font-medium">Tienes más de uno</span><span class="cifra text-texto-3">{r.repetidos.length}</span></summary>
				<ul class="flex flex-col gap-2 px-4 pb-4 text-sm">{#each r.repetidos as g (g.nombre)}<li>{g.nombre}<span class="block text-xs text-texto-3">{#each g.lista as a, i (a.id)}{i ? ' y ' : 'En '}<a class="font-mono hover:underline" href={ficha(a)}>{a.sitio.codigo ?? 'sin sitio'}</a>{/each}</span></li>{/each}</ul></details>
		{/if}
	</div>
{/if}

<Hoja bind:abierta={hControl} titulo="Apuntar comprobación">
	{#if controlando}
		<form method="POST" action="/inventario/control?/controlar" use:enhance={enviar({ alTerminar: () => (hControl = false) })} class="flex flex-col gap-4">
			<input type="hidden" name="articuloId" value={controlando.id} />
			<p class="text-sm font-medium">{controlando.nombre}</p>
			<fieldset class="grid grid-cols-2 gap-2">
				{#each [['si', 'Da la medida'], ['no', 'No la da']] as [v, t] (v)}<label class="chip h-11 cursor-pointer justify-center text-sm has-[:checked]:border-acento has-[:checked]:bg-acento/10 has-[:checked]:text-texto"><input type="radio" name="apta" value={v} checked={v === 'si'} class="sr-only" />{t}</label>{/each}
			</fieldset>
			<label class="campo"><span>Fecha</span><input type="date" name="fecha" class="input" value={data.hoy} max={data.hoy} /></label>
			<label class="campo"><span>Cómo se ha comprobado</span><input name="notas" class="input" placeholder="Contra la SHAHE a 50 N·m: 51" /></label>
			<button class="btn btn-acento h-12">Guardar</button>
		</form>
	{/if}
</Hoja>

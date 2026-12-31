<script lang="ts">
	// Una compra leída en la bandeja de tickets: se ve de un vistazo qué se va a apuntar, y se corrige tocándola.
	import { falta, type ArticuloBandeja, type LineaBandeja, type Propuesta } from '$lib/bandeja';
	import { anioDudoso, conceptoCompra, euros, parsearEuros, type DestinoCompra, type GastoApuntado } from '@novaz/core';
	import { Boxes, Check, ChevronDown, CircleAlert, FileText, LoaderCircle, Paperclip, RotateCw } from '@lucide/svelte';

	let {
		p,
		destino,
		gasto,
		url,
		imagen,
		hoy,
		articulos,
		categorias,
		vehiculos,
		conInventario,
		alReintentar
	}: {
		p: Propuesta;
		destino: DestinoCompra;
		/** El gasto que ya estaba apuntado, si es ese. */
		gasto: GastoApuntado | null;
		/** El documento, para mirarlo (null si era texto pegado). */
		url: string | null;
		imagen: boolean;
		hoy: string;
		articulos: ArticuloBandeja[];
		categorias: { id: number; nombre: string }[];
		vehiculos: { id: number; alias: string }[];
		conInventario: boolean;
		alReintentar: () => void;
	} = $props();

	const dia = (f: string) => f.split('-').reverse().join('/');
	const pendiente = $derived(p.estado === 'lista' || p.estado === 'guardando');
	const que = $derived(p.elegido ?? destino.que);
	const nueva = $derived(que === 'nuevo');
	const pega = $derived(nueva ? falta(p) : null);
	let tocada = $state(false);
	// Lo que está incompleto sale ya abierto
	let abierta = $state(false);
	$effect(() => {
		if (pega && !tocada) abierta = true;
	});
	const alInventario = $derived(conInventario ? p.lineas.filter((l) => l.guardar) : []);
	const suma = $derived(p.lineas.reduce((t, l) => t + (l.importeCent ?? 0), 0));
	const total = $derived(parsearEuros(p.total) ?? 0);
	const otroAnio = $derived(imagen && nueva && pendiente ? anioDudoso(p.fecha || null, hoy) : null);
	// Todas las líneas con precio y no suman el total: algo se ha leído mal, o hay un descuento
	const noCuadra = $derived(p.lineas.length > 0 && p.lineas.every((l) => l.importeCent != null) && total > 0 && suma !== total);
	const titulo = $derived(p.concepto.trim() || (p.lineas.length ? conceptoCompra(p.lineas) : '') || (p.tienda ? `Compra en ${p.tienda}` : 'Sin leer'));
	const dudosas = $derived(conInventario ? p.lineas.filter((l) => l.dudosa).length : 0);
	const nombreDe = (id: number) => articulos.find((a) => a.id === id)?.nombre ?? '';

	// Qué se hace con cada línea, en una sola lista: gasto, nueva, otra más de una ficha o esa misma ficha
	const valorDe = (l: LineaBandeja) => (!l.guardar ? (l.dudosa ? '' : 'gasto') : l.articuloId == null ? 'nueva' : `${l.yaContada || que === 'adjuntar' ? 'es' : 'mas'}:${l.articuloId}`);
	function cambiar(l: LineaBandeja, v: string) {
		const [modo, id] = v.split(':');
		l.guardar = modo !== 'gasto';
		l.articuloId = id ? Number(id) : null;
		l.yaContada = modo === 'es';
		l.dudosa = false;
	}
</script>

<article class="tarjeta overflow-hidden {pega && pendiente ? 'border-urgente/50' : ''} {pendiente && !nueva && que !== 'adjuntar' ? 'opacity-70' : ''}">
	<div class="flex items-stretch">
		{#if url}
			<a href={url} target="_blank" rel="noopener" class="flex w-16 shrink-0 items-center justify-center overflow-hidden bg-superficie-3 text-texto-3" aria-label="Ver el documento">
				{#if imagen}<img src={url} alt="" class="h-full max-h-28 w-full object-cover" />{:else}<FileText size={24} />{/if}
			</a>
		{/if}
		<button type="button" class="flex min-h-20 min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left" onclick={() => ((tocada = true), (abierta = !abierta))} aria-expanded={abierta} disabled={!pendiente}>
			<span class="min-w-0 flex-1">
				<span class="line-clamp-2 leading-snug font-semibold">{titulo}</span>
				<span class="mt-0.5 line-clamp-2 text-xs text-texto-3">{[p.tienda, p.fecha ? dia(p.fecha) : null, categorias.find((c) => String(c.id) === p.categoriaId)?.nombre].filter(Boolean).join(' · ')}</span>
				{#if alInventario.length && pendiente && (nueva || que === 'adjuntar')}
					<span class="mt-1 flex items-center gap-1.5 text-xs text-texto-2"><Boxes size={13} class="shrink-0" /> {alInventario.length === 1 ? '1 cosa' : `${alInventario.length} cosas`} del inventario</span>
				{/if}
				{#if dudosas && pendiente && (nueva || que === 'adjuntar')}
					<span class="mt-1 block text-xs nivel-urgente">{dudosas === 1 ? 'Una cosa podría ser una que ya tienes' : `${dudosas} cosas podrían ser de las que ya tienes`}: toca para decirlo</span>
				{/if}
			</span>
			<span class="cifra shrink-0 text-xl">{total ? euros(total) : '—'}</span>
			{#if p.estado === 'guardando'}<LoaderCircle size={18} class="shrink-0 animate-spin text-texto-3" />
			{:else if p.estado === 'hecha'}<Check size={20} class="shrink-0 text-ok" aria-label="Guardada" />
			{:else if pendiente}<ChevronDown size={18} class="shrink-0 text-texto-3 transition {abierta ? 'rotate-180' : ''}" />{/if}
		</button>
	</div>

	{#if otroAnio}
		<div class="flex items-center gap-3 border-t border-borde px-4 py-2 text-sm nivel-urgente">
			<CircleAlert size={16} class="shrink-0" /> <span class="min-w-0 flex-1">¿De {p.fecha.slice(0, 4)}? A veces el año se lee mal.</span>
			<button type="button" class="btn h-10 shrink-0 text-sm" onclick={() => (p.fecha = otroAnio!)}>Es de {otroAnio.slice(0, 4)}</button>
		</div>
	{/if}
	{#if noCuadra && nueva && pendiente && !abierta}
		<p class="flex items-center gap-2 border-t border-borde px-4 py-2.5 text-sm nivel-urgente"><CircleAlert size={16} class="shrink-0" /> Las líneas suman {euros(suma)}, no {euros(total)}. Tócala para mirarlo.</p>
	{/if}

	{#if p.estado === 'sin_archivo'}
		<div class="flex items-center gap-3 border-t border-borde px-4 py-2.5 text-sm">
			<CircleAlert size={16} class="shrink-0 text-urgente" /> <span class="flex-1">El gasto está apuntado, pero el ticket no se ha subido.</span>
			<button type="button" class="btn h-10 text-sm" onclick={alReintentar}><RotateCw size={15} /> Subirlo</button>
		</div>
	{:else if pendiente}
		{#if pega}
			<p class="flex items-center gap-2 border-t border-borde px-4 py-2.5 text-sm nivel-urgente"><CircleAlert size={16} class="shrink-0" /> {pega}</p>
		{:else if p.elegido === 'saltar'}
			<div class="flex items-center gap-3 border-t border-borde px-4 py-2 text-sm text-texto-3"><span class="flex-1">No se apunta.</span> <button type="button" class="btn h-10 text-sm" onclick={() => (p.elegido = destino.que === 'nuevo' ? null : 'nuevo')}>Apuntarla</button></div>
		{:else if que === 'adjuntar' && gasto}
			<div class="flex items-center gap-3 border-t border-borde px-4 py-2 text-sm">
				<Paperclip size={16} class="shrink-0 text-acento" /> <span class="min-w-0 flex-1">Ya lo tenías apuntado el {dia(gasto.fecha)} («{gasto.concepto}»). {url ? 'Le pongo el ticket.' : 'Le pongo el detalle.'}</span>
				<button type="button" class="btn h-10 shrink-0 text-sm" onclick={() => (p.elegido = 'nuevo')}>Es otro</button>
			</div>
		{:else if que === 'apuntada' && gasto}
			<div class="flex items-center gap-3 border-t border-borde px-4 py-2 text-sm text-texto-2"><span class="min-w-0 flex-1">Ya está apuntado, con su ticket. Lo salto.</span> <button type="button" class="btn h-10 shrink-0 text-sm" onclick={() => (p.elegido = 'nuevo')}>Es otro</button></div>
		{:else if que === 'repetida'}
			<div class="flex items-center gap-3 border-t border-borde px-4 py-2 text-sm text-texto-2"><span class="min-w-0 flex-1">Está dos veces en esta tanda. La salto.</span> <button type="button" class="btn h-10 shrink-0 text-sm" onclick={() => (p.elegido = 'nuevo')}>Es otra</button></div>
		{/if}

		{#if abierta}
			<div class="flex flex-col gap-3 border-t border-borde p-4">
				<div class="grid grid-cols-2 gap-3">
					<label class="campo"><span>Total (€)</span><input class="input cifra h-12 text-xl" inputmode="decimal" autocomplete="off" bind:value={p.total} placeholder="0,00" /></label>
					<label class="campo"><span>Fecha</span><input type="date" class="input h-12" bind:value={p.fecha} /></label>
					<label class="campo"><span>Tienda</span><input class="input" bind:value={p.tienda} autocomplete="off" /></label>
					<label class="campo"><span>Categoría</span><select class="input" bind:value={p.categoriaId}><option value="">La que toque</option>{#each categorias as c (c.id)}<option value={String(c.id)}>{c.nombre}</option>{/each}</select></label>
				</div>
				<label class="campo"><span>Qué es</span><input class="input" bind:value={p.concepto} autocomplete="off" placeholder={titulo} /></label>
				{#if vehiculos.length}
					<label class="campo"><span>Para</span><select class="input" bind:value={p.vehiculoId}><option value="">El taller</option>{#each vehiculos as v (v.id)}<option value={String(v.id)}>{v.alias}</option>{/each}</select></label>
				{/if}
				{#if p.combustible}
					{#if p.vehiculoId}
						<div class="grid grid-cols-2 gap-3">
							<label class="campo"><span>Litros</span><input class="input" inputmode="decimal" bind:value={p.litros} /></label>
							<label class="campo"><span>Km (si los sabes)</span><input class="input" inputmode="numeric" bind:value={p.km} /></label>
						</div>
						<label class="flex items-center gap-3 text-sm"><input type="checkbox" class="h-5 w-5 accent-[var(--acento)]" bind:checked={p.lleno} /> Depósito lleno</label>
					{:else}
						<p class="text-xs text-texto-3">Es un repostaje: elige el vehículo y cuenta para su consumo.</p>
					{/if}
				{/if}

				{#if p.lineas.length}
					<ul class="lista-filas rounded-lg border border-borde">
						{#each p.lineas as l, i (i)}
							<li class="px-3 py-2.5">
								<div class="flex items-baseline gap-3 text-sm">
									<span class="min-w-0 flex-1">{l.cantidad !== 1 ? `${l.cantidad.toLocaleString('es-ES')} × ` : ''}{l.nombre}</span>
									{#if l.importeCent != null}<span class="cifra shrink-0">{euros(l.importeCent)}</span>{/if}
								</div>
								{#if conInventario}
									<select class="input mt-1.5 h-10 py-0 text-sm {l.dudosa ? 'border-urgente' : l.guardar ? 'border-acento' : 'text-texto-3'}" value={valorDe(l)} onchange={(e) => cambiar(l, e.currentTarget.value)} aria-label="Qué hacer con {l.nombre}">
										{#if l.dudosa}<option value="">¿Es alguna de las que tienes?</option>{/if}
										<option value="gasto">Solo el gasto</option>
										<option value="nueva">Al inventario, nueva{l.junto ? ` (junto a ${l.junto})` : ''}</option>
										{#each l.parecidas as id (id)}
											<option value="es:{id}">Es esta: {nombreDe(id)} (le pongo el precio)</option>
											{#if que !== 'adjuntar'}<option value="mas:{id}">Otra más de: {nombreDe(id)}</option>{/if}
										{/each}
									</select>
								{/if}
							</li>
						{/each}
					</ul>
					{#if noCuadra}<p class="text-xs text-texto-3">Las líneas suman {euros(suma)}: {suma < total ? 'faltan' : 'sobran'} {euros(Math.abs(total - suma))} (envío, un descuento o algo mal leído).</p>{/if}
				{/if}

				{#if nueva}<button type="button" class="btn h-11 self-start text-sm" onclick={() => ((p.elegido = 'saltar'), (tocada = true), (abierta = false))}>No apuntar esta</button>{/if}
			</div>
		{/if}
	{/if}
</article>

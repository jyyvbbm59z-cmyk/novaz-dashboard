<script lang="ts">
	import { enhance } from '$app/forms';
	import EntradaForm from '$comp/EntradaForm.svelte';
	import Icono from '$comp/Icono.svelte';
	import MovimientoForm from '$comp/MovimientoForm.svelte';
	import RepostajeForm from '$comp/RepostajeForm.svelte';
	import PendienteForm from '$comp/PendienteForm.svelte';
	import Placa from '$comp/Placa.svelte';
	import SubirArchivos from '$comp/SubirArchivos.svelte';
	import { accion, enviar } from '$lib/enviar';
	import { ArrowLeft, Check, CircleAlert, Fuel, Gauge, Boxes, ClipboardList, ListChecks, NotebookPen, ReceiptText, ScanText, ShoppingCart, Warehouse } from '@lucide/svelte';
	import { onMount } from 'svelte';

	let { data } = $props();
	const cat = $derived(data.catalogo);

	let vehiculoId = $state<number | null>(null);
	// Gastos y repostajes son dinero: solo con ese permiso
	const dinero = $derived(data.permisos.includes('dinero'));
	const local = $derived(data.permisos.includes('local'));
	let que = $state<'entrada' | 'foto' | 'gasto' | 'km' | 'tarea' | 'pendiente' | 'repostaje' | null>(null);
	let hecho = $state(false);

	onMount(() => {
		const p = new URLSearchParams(location.search).get('vehiculo');
		if (p) vehiculoId = Number(p);
	});

	const finales = $derived(new Set(cat.estados.filter((e) => e.final).map((e) => e.id)));
	const vehiculos = $derived(
		data.vehiculosMenu
			.filter((v) => !finales.has(v.estadoId ?? -1))
			// Los tuyos primero (por actividad reciente); los de clientes, al final
			.sort((a, b) => Number(a.propietario === 'tercero') - Number(b.propietario === 'tercero') || (data.actividad[b.id] ?? '').localeCompare(data.actividad[a.id] ?? '') || a.alias.localeCompare(b.alias))
	);
	const vehiculo = $derived(data.vehiculosMenu.find((v) => v.id === vehiculoId));
	const obra = $derived(data.obras.find((o) => o.vehiculoId === vehiculoId));
	// Sin «Dinero», sus gastos van a la libreta de sus vehículos privados
	const libreta = $derived(!dinero && vehiculo?.usuarioId != null && vehiculo.usuarioId === data.yo?.id);
	const tipoDe = (id: number) => cat.tipos.find((t) => t.id === id);

	function listo() {
		hecho = true;
		que = null;
	}
	function elegir(id: number) {
		vehiculoId = id;
		que = null;
		hecho = false;
	}
</script>

<svelte:head><title>Registrar · {data.ajustes.nombreTaller}</title></svelte:head>

<div class="mx-auto max-w-xl">
	{#if !vehiculo}
		{#if data.permisos.includes('inventario')}<a href="/compras/nueva" class="tarjeta mb-3 flex items-center gap-4 border-acento/50 p-4 transition hover:border-acento active:scale-[0.99]">
			<span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-acento text-black"><ShoppingCart size={24} /></span>
			<span class="flex-1">
				<span class="block font-semibold">He comprado algo</span>
				<span class="block text-xs text-texto-3">{dinero ? 'El gasto y su sitio en el taller, de una vez' : 'Al inventario, en su sitio'}</span>
			</span>
		</a>{/if}
		{#if dinero}<a href="/contabilidad/tickets" class="tarjeta mb-3 flex items-center gap-4 p-4 transition hover:border-acento/50 active:scale-[0.99]">
			<span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-acento/15 text-acento"><ScanText size={24} /></span>
			<span class="flex-1">
				<span class="block font-semibold">Tickets y compras online</span>
				<span class="block text-xs text-texto-3">Fotos, capturas o PDF, varios a la vez</span>
			</span>
		</a>{/if}
		{#if dinero}<a href="/contabilidad/nuevo" class="tarjeta mb-6 flex items-center gap-4 p-4 transition hover:border-acento/50 active:scale-[0.99]">
			<span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-acento/15 text-acento"><ReceiptText size={24} /></span>
			<span class="flex-1">
				<span class="block font-semibold">Una factura o dinero</span>
				<span class="block text-xs text-texto-3">Luz, agua, IBI, un cobro, tu aportación… te guío paso a paso</span>
			</span>
		</a>{/if}
		{#if local}<a href="/local?nueva" class="tarjeta mb-6 {dinero ? '-mt-3' : ''} flex items-center gap-4 p-4 transition hover:border-acento/50 active:scale-[0.99]">
			<span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-superficie-3 text-texto-2"><Warehouse size={24} /></span>
			<span class="flex-1">
				<span class="block font-semibold">Algo del local</span>
				<span class="block text-xs text-texto-3">Una pared que pintar, una humedad, el extintor…</span>
			</span>
		</a>{/if}
		{#if data.permisos.includes('inventario')}
			<div class="-mt-3 mb-6 grid grid-cols-2 gap-2.5">
				<a href="/faenas?nueva" class="tarjeta flex items-center gap-3 p-4 text-sm font-semibold transition hover:border-acento/50 active:scale-[0.98]"><ClipboardList size={22} class="shrink-0 text-texto-2" /> Preparar una faena</a>
				<a href="/inventario?nueva" class="tarjeta flex items-center gap-3 p-4 text-sm font-semibold transition hover:border-acento/50 active:scale-[0.98]"><Boxes size={22} class="shrink-0 text-texto-2" /> Algo que ya tenía</a>
			</div>
		{/if}
		<h2 class="mb-3 text-lg">{dinero || local ? 'O de un vehículo' : '¿De qué vehículo?'}</h2>
		{#if !vehiculos.length}
			<div class="vacio">No hay vehículos. <a href="/flota/nuevo" class="text-acento">Da de alta el primero</a>.</div>
		{/if}
		<div class="grid grid-cols-2 gap-2.5">
			{#each vehiculos as v (v.id)}
				{@const est = cat.estados.find((e) => e.id === v.estadoId)}
				<button class="tarjeta flex flex-col items-start gap-2 p-4 text-left transition active:scale-[0.98]" onclick={() => elegir(v.id)}>
					<span class="flex w-full items-center justify-between gap-2">
						<Icono nombre={tipoDe(v.tipoId)?.icono} size={22} class="text-texto-3" />
						{#if v.propietario === 'tercero'}<span class="text-[0.65rem] font-semibold tracking-wide text-texto-3 uppercase">Cliente</span>{:else if est && /restaur/i.test(est.nombre)}<span class="text-[0.65rem] font-semibold tracking-wide uppercase" style="color: {est.color}">En obra</span>{/if}
					</span>
					<span class="w-full truncate text-lg font-semibold">{v.alias}</span>
					<Placa matricula={v.matricula} />
				</button>
			{/each}
		</div>
	{:else}
		<button class="mb-4 flex items-center gap-2 text-sm text-texto-3" onclick={() => (que ? (que = null) : (vehiculoId = null))}><ArrowLeft size={16} /> {que ? 'Atrás' : 'Cambiar vehículo'}</button>
		<div class="mb-5 flex items-center gap-3">
			<h1 class="truncate text-4xl">{vehiculo.alias}</h1>
			<Placa matricula={vehiculo.matricula} />
		</div>

		{#if hecho && !que}
			<div class="tarjeta mb-5 flex items-center gap-3 border-ok/40 p-4">
				<span class="flex h-9 w-9 items-center justify-center rounded-full bg-ok text-black"><Check size={20} strokeWidth={3} /></span>
				<span class="flex-1 font-medium">Hecho. ¿Algo más?</span>
				<a href="/flota/{vehiculo.id}" class="btn h-9">Ver ficha</a>
			</div>
		{/if}

		{#if !que}
			<div class="grid grid-cols-2 gap-2.5">
				{#each [['entrada', obra ? 'Diario de obra' : 'Entrada', NotebookPen], ['pendiente', 'Avería o mejora', CircleAlert], ...(dinero ? [['gasto', 'Gasto', ReceiptText]] : []), ...(obra || !dinero ? [] : [['repostaje', 'Repostaje', Fuel]]), ['km', 'Kilómetros', Gauge], ...(obra?.tareas.length ? [['tarea', 'Tarea hecha', ListChecks]] : [])] as [id, t, I] (id)}
					{@const C = I as typeof NotebookPen}
					<button class="tarjeta flex h-28 flex-col items-start justify-between p-4 text-left transition active:scale-[0.98] {id === 'entrada' ? 'border-acento/50' : ''}" onclick={() => (que = id as typeof que)}>
						<C size={26} class={id === 'entrada' ? 'text-acento' : 'text-texto-2'} />
						<span class="font-semibold">{t}</span>
					</button>
				{/each}
				{#if libreta}
					<a href="/flota/{vehiculo.id}?pestana=libreta" class="tarjeta flex h-28 flex-col items-start justify-between p-4 text-left transition active:scale-[0.98]">
						<ReceiptText size={26} class="text-texto-2" />
						<span class="font-semibold">Gasto <span class="text-xs font-normal text-texto-3">· tu libreta</span></span>
					</a>
				{/if}
				<SubirArchivos
					entidad={obra ? 'restauracion' : 'vehiculo'}
					entidadId={obra ? obra.id : vehiculo.id}
					vehiculoId={vehiculo.id}
					camara
					texto="Foto"
					clase="tarjeta flex h-28 flex-col items-start justify-between p-4 font-semibold [&_svg]:size-[26px] [&_svg]:text-texto-2"
					alSubir={() => (hecho = true)}
				/>
			</div>
		{:else if que === 'entrada'}
			<EntradaForm
				accion="?/entrada"
				vehiculoId={vehiculo.id}
				hoy={data.hoy}
				km={data.km[vehiculo.id] ?? null}
				categorias={cat.categorias}
				fases={obra?.fases ?? []}
				claseInicial={obra ? 'diario' : 'mantenimiento'}
				faseInicial={obra?.tareas[0]?.faseId ?? null}
				alGuardar={listo}
			/>
		{:else if que === 'gasto'}
			<MovimientoForm pagoPorDefecto={data.ajustes.pagoPorDefecto} accion="?/gasto" categorias={cat.categorias} hoy={data.hoy} vehiculoFijo={vehiculo.id} alGuardar={listo} />
		{:else if que === 'repostaje'}
			<RepostajeForm vehiculoId={vehiculo.id} hoy={data.hoy} km={data.km[vehiculo.id] ?? null} gasolineras={data.gasolineras} precioHoy={data.precioHoy[vehiculo.id] ?? null} alGuardar={listo} />
		{:else if que === 'pendiente'}
			<PendienteForm vehiculoId={vehiculo.id} hoy={data.hoy} km={data.km[vehiculo.id] ?? null} alGuardar={listo} />
		{:else if que === 'km'}
			<form method="POST" action="?/km" use:enhance={enviar({ alTerminar: listo })} class="flex flex-col gap-4">
				<input type="hidden" name="vehiculoId" value={vehiculo.id} />
				<label class="campo">
					<span>Km actuales {data.km[vehiculo.id] != null ? `(último: ${data.km[vehiculo.id]?.toLocaleString('es-ES')})` : ''}</span>
					<!-- svelte-ignore a11y_autofocus -->
					<input name="km" class="input cifra h-16 text-4xl" inputmode="numeric" required autofocus />
				</label>
				<input type="hidden" name="fecha" value={data.hoy} />
				<button class="btn btn-acento h-12">Guardar</button>
			</form>
		{:else if que === 'tarea' && obra}
			<p class="etiqueta mb-3">{obra.nombre}</p>
			<ul class="tarjeta lista-filas">
				{#each obra.tareas as t (t.id)}
					<li>
						<button class="flex w-full items-center gap-3 px-4 py-3.5 text-left" onclick={async (e) => { if (await accion('?/tarea', { id: t.id }, e.currentTarget)) listo(); }}>
							<span class="h-5 w-5 shrink-0 rounded-md border-2 border-texto-3"></span>
							<span class="flex-1"><span class="block text-sm font-medium">{t.titulo}</span><span class="text-xs text-texto-3">{t.fase}</span></span>
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</div>

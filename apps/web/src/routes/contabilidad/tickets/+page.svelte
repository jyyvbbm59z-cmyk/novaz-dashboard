<script lang="ts">
	// Bandeja de tickets: se sueltan varios a la vez (fotos, capturas, PDF, texto), se leen y se apuntan todos de un toque.
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import TarjetaCompra from '$comp/TarjetaCompra.svelte';
	import { avisar } from '$lib/avisos.svelte';
	import { camposDe, falta, propuestaDe, type Propuesta } from '$lib/bandeja';
	import { esAdjuntable, esPdf, prepararDocumento, TIPOS_JUSTIFICANTE } from '$lib/documentos';
	import { accion } from '$lib/enviar';
	import { subirArchivo } from '$lib/imagenes';
	import { registrar } from '$lib/uso';
	import { destinosCompras, ETIQUETA_PAGO, euros, parsearEuros, type CompraLeida } from '@novaz/core';
	import type { FormaPago } from '@novaz/core/schema';
	import { Camera, Check, CircleAlert, ClipboardPaste, FileUp, LoaderCircle, RotateCw, X } from '@lucide/svelte';
	import { onDestroy, untrack } from 'svelte';

	let { data } = $props();

	interface Doc {
		clave: number;
		nombre: string;
		archivo: File | null;
		texto: string | null;
		url: string | null;
		estado: 'espera' | 'leyendo' | 'leido' | 'error';
		mensaje: string | null;
	}
	let n = 0;
	let docs = $state<Doc[]>([]);
	let propuestas = $state<Propuesta[]>([]);
	let pago = $state<FormaPago>(untrack(() => data.ajustes.pagoPorDefecto));
	const categorias = $derived(data.catalogo.categorias.filter((c) => c.tipo === 'gasto'));

	const pendientes = $derived(propuestas.filter((p) => p.estado === 'lista' || p.estado === 'guardando'));
	const hechas = $derived(propuestas.filter((p) => p.estado === 'hecha' || p.estado === 'sin_archivo'));
	const destinos = $derived.by(() => {
		const xs = destinosCompras(
			pendientes.map((p) => ({ importeCent: parsearEuros(p.total), fecha: p.fecha || null, proveedor: p.tienda || null, pedido: p.pedido, combustible: p.combustible })),
			data.gastos
		);
		return new Map(pendientes.map((p, i) => [p.clave, xs[i]]));
	});
	const destinoDe = (p: Propuesta) => destinos.get(p.clave) ?? { que: 'nuevo' as const };
	const gastoDe = (p: Propuesta) => {
		const d = destinoDe(p);
		return 'gastoId' in d ? (data.gastos.find((g) => g.id === d.gastoId) ?? null) : null;
	};
	const queHacer = (p: Propuesta) => p.elegido ?? destinoDe(p).que;
	const nuevas = $derived(pendientes.filter((p) => queHacer(p) === 'nuevo' && !falta(p)));
	const paraAdjuntar = $derived(pendientes.filter((p) => queHacer(p) === 'adjuntar'));
	const incompletas = $derived(pendientes.filter((p) => queHacer(p) === 'nuevo' && falta(p)).length);
	const listas = $derived([...nuevas, ...paraAdjuntar]);
	const importe = $derived(nuevas.reduce((t, p) => t + (parsearEuros(p.total) ?? 0), 0));
	const leyendo = $derived(docs.filter((d) => d.estado === 'espera' || d.estado === 'leyendo').length);
	const sinTicket = $derived(data.gastos.filter((g) => !g.conTicket).length);

	// ── Leer: de dos en dos, y mientras tanto se pueden seguir añadiendo ──
	let activos = 0;
	function anadir(archivos: Iterable<File>) {
		for (const f of archivos) docs.push({ clave: ++n, nombre: f.name || 'Foto', archivo: f, texto: null, url: esAdjuntable(f) ? URL.createObjectURL(f) : null, estado: 'espera', mensaje: null });
		seguir();
	}
	function anadirTexto(t: string) {
		docs.push({ clave: ++n, nombre: 'Texto pegado', archivo: null, texto: t, url: null, estado: 'espera', mensaje: null });
		seguir();
	}
	function seguir() {
		while (activos < 2) {
			const d = docs.find((x) => x.estado === 'espera');
			if (!d) return;
			activos++;
			d.estado = 'leyendo';
			leer(d).finally(() => {
				activos--;
				seguir();
			});
		}
	}
	async function leer(d: Doc) {
		const desde = performance.now();
		try {
			const doc = d.archivo ? await prepararDocumento(d.archivo) : { texto: d.texto! };
			const fd = new FormData();
			for (const i of doc.imagenes ?? []) fd.append('imagen', i);
			if (doc.texto) fd.set('texto', doc.texto);
			const r = await fetch('/api/leer-compras', { method: 'POST', body: fd }).catch(() => {
				throw new Error('Sin conexión. Prueba otra vez cuando haya cobertura.');
			});
			if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { message?: string } | null)?.message ?? 'No he podido leerlo');
			const compras = (await r.json()) as CompraLeida[];
			if (!compras.length) throw new Error('No he encontrado ninguna compra. ¿Se ve bien?');
			propuestas.push(...compras.map((c) => propuestaDe(c, d.clave, data.articulos, categorias)));
			d.estado = 'leido';
			d.mensaje = doc.aviso ?? null;
			registrar({ evento: 'ticket_ok', duracionMs: Math.round(performance.now() - desde), datos: { compras: compras.length, lineas: compras.reduce((t, c) => t + c.lineas.length, 0) } });
		} catch (e) {
			d.estado = 'error';
			d.mensaje = (e as Error).message;
			registrar({ evento: 'ticket_error', duracionMs: Math.round(performance.now() - desde), datos: { mensaje: d.mensaje.slice(0, 160) } });
		}
	}
	function reintentar(d: Doc) {
		d.estado = 'espera';
		d.mensaje = null;
		seguir();
	}
	function aMano(d: Doc) {
		propuestas.push(propuestaDe(null, d.clave, data.articulos, categorias));
		d.estado = 'leido';
		d.mensaje = null;
	}
	function quitar(d: Doc) {
		if (d.url) URL.revokeObjectURL(d.url);
		docs = docs.filter((x) => x.clave !== d.clave);
	}

	function elegidos(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		anadir(input.files ?? []);
		input.value = '';
	}
	let encima = $state(false);
	function soltar(e: DragEvent) {
		e.preventDefault();
		encima = false;
		anadir(e.dataTransfer?.files ?? []);
	}
	let texto = $state('');
	let pegando = $state(false);
	function pegar(e: ClipboardEvent) {
		if ((e.target as HTMLElement).closest('input, textarea')) return;
		const archivos = [...(e.clipboardData?.files ?? [])];
		const t = e.clipboardData?.getData('text/plain').trim() ?? '';
		if (archivos.length) anadir(archivos);
		else if (t.length > 20) anadirTexto(t);
	}

	// ── Guardar ──
	let guardando = $state(false);
	async function subir(p: Propuesta) {
		const f = docs.find((d) => d.clave === p.doc)?.archivo;
		if (!f || !esAdjuntable(f)) return void (p.estado = 'hecha');
		try {
			// Algunos móviles dan el PDF sin tipo
			await subirArchivo(esPdf(f) && !f.type ? new File([f], f.name, { type: 'application/pdf' }) : f, { entidad: 'movimiento', entidadId: p.movimientoId! });
			p.estado = 'hecha';
		} catch (e) {
			p.estado = 'sin_archivo';
			avisar(`Ticket: ${(e as Error).message}`, 'error');
		}
	}
	async function guardarTodo() {
		if (guardando) return;
		guardando = true;
		// Se decide antes de empezar: al ir guardando cambian los gastos con los que se compara
		const tanda = listas.map((p) => ({ p, gastoId: queHacer(p) === 'adjuntar' ? (gastoDe(p)?.id ?? null) : null }));
		let bien = 0;
		for (const { p, gastoId } of tanda) {
			p.estado = 'guardando';
			const r = await accion(gastoId ? '?/completar' : '?/guardar', camposDe(p, pago, data.conInventario, gastoId), null, { refrescar: false });
			if (!r) {
				p.estado = 'lista';
				continue;
			}
			p.movimientoId = Number(r.movimientoId);
			bien++;
			await subir(p);
		}
		await invalidateAll();
		guardando = false;
		if (bien) avisar(bien === 1 ? 'Guardado' : `${bien} guardados`);
	}

	const aMedias = () => guardando || leyendo > 0 || listas.length + incompletas > 0;
	beforeNavigate((nav) => {
		if (!aMedias()) return;
		// Al cerrar la pestaña pregunta el navegador
		if (nav.willUnload || !confirm('Hay tickets sin guardar. ¿Salir y perderlos?')) nav.cancel();
	});
	onDestroy(() => docs.forEach((d) => d.url && URL.revokeObjectURL(d.url)));
</script>

<svelte:head><title>Tickets · {data.ajustes.nombreTaller}</title></svelte:head>
<svelte:window onpaste={pegar} ondragover={(e) => (e.preventDefault(), (encima = true))} ondragleave={(e) => !e.relatedTarget && (encima = false)} ondrop={soltar} />

<div class="mx-auto flex max-w-2xl flex-col gap-4">
	<section class="rounded-xl border border-dashed p-4 transition {encima ? 'border-acento bg-acento/10' : 'border-borde'}">
		<h2 class="text-xl">Tickets y compras online</h2>
		<p class="mt-1 text-sm text-texto-3">Fotos, capturas de «Mis pedidos», facturas en PDF… Todos los que quieras a la vez.</p>
		<div class="mt-3 grid grid-cols-2 gap-2">
			<label class="btn btn-acento h-14 cursor-pointer focus-within:outline-2"><Camera size={19} /> Hacer foto<input type="file" accept="image/*" capture="environment" class="sr-only" onchange={elegidos} /></label>
			<label class="btn h-14 cursor-pointer focus-within:outline-2"><FileUp size={19} /> Elegir archivos<input type="file" accept={TIPOS_JUSTIFICANTE} multiple class="sr-only" onchange={elegidos} /></label>
		</div>
		{#if pegando}
			<textarea class="input mt-2 min-h-28" bind:value={texto} placeholder="Copia la página de «Mis pedidos» o el correo de la compra y pégalo aquí"></textarea>
			<div class="mt-2 flex gap-2">
				<button type="button" class="btn btn-acento h-11 flex-1" disabled={texto.trim().length < 10} onclick={() => (anadirTexto(texto.trim()), (texto = ''), (pegando = false))}>Leer el texto</button>
				<button type="button" class="btn h-11" onclick={() => (pegando = false)}>Cerrar</button>
			</div>
		{:else}
			<button type="button" class="mt-2 flex h-11 items-center gap-2 px-1 text-sm text-texto-2" onclick={() => (pegando = true)}><ClipboardPaste size={16} /> Pegar el texto de un pedido</button>
		{/if}
		{#if !docs.length && sinTicket}<p class="mt-1 px-1 text-xs text-texto-3">Tienes {sinTicket} {sinTicket === 1 ? 'gasto' : 'gastos'} sin ticket. Si aparece aquí el suyo, se lo pongo sin repetir el gasto.</p>{/if}
	</section>

	{#each docs.filter((d) => d.estado !== 'leido' || d.mensaje) as d (d.clave)}
		<div class="tarjeta flex min-h-14 flex-wrap items-center justify-end gap-x-3 gap-y-2 px-4 py-2.5 text-sm" role="status">
			{#if d.estado === 'error'}<CircleAlert size={18} class="shrink-0 text-urgente" />{:else if d.estado === 'leido'}<CircleAlert size={18} class="shrink-0 text-texto-3" />{:else}<LoaderCircle size={18} class="shrink-0 text-texto-3 {d.estado === 'leyendo' ? 'animate-spin' : 'opacity-40'}" />{/if}
			<span class="min-w-0 flex-1 {d.estado === 'error' ? 'basis-4/5 sm:basis-0' : ''}"><span class="block truncate font-medium">{d.nombre}</span><span class="block text-xs text-texto-3">{d.mensaje ?? (d.estado === 'leyendo' ? 'Leyendo…' : 'En cola')}</span></span>
			{#if d.estado === 'error'}
				<button type="button" class="btn btn-icono h-10 w-10 shrink-0" onclick={() => reintentar(d)} aria-label="Leer otra vez {d.nombre}"><RotateCw size={16} /></button>
				<button type="button" class="btn h-10 shrink-0 text-sm" onclick={() => aMano(d)}>A mano</button>
				<button type="button" class="btn btn-fantasma btn-icono h-10 w-9 shrink-0" onclick={() => quitar(d)} aria-label="Quitar {d.nombre}"><X size={16} /></button>
			{/if}
		</div>
	{/each}

	{#each [...pendientes, ...hechas] as p (p.clave)}
		{@const d = docs.find((x) => x.clave === p.doc)}
		<TarjetaCompra {p} destino={destinoDe(p)} gasto={gastoDe(p)} url={d?.url ?? null} imagen={Boolean(d?.archivo && !esPdf(d.archivo))} hoy={data.hoy} articulos={data.articulos} {categorias} vehiculos={data.vehiculosMenu} conInventario={data.conInventario} alReintentar={() => subir(p)} />
	{/each}

	{#if pendientes.length}
		<div class="flex flex-wrap items-center justify-between gap-3 text-sm">
			<span class="text-texto-2">Pagado con</span>
			<div class="grid grid-cols-3 gap-1 rounded-lg border border-borde bg-superficie-2 p-1">
				{#each Object.entries(ETIQUETA_PAGO) as [k, t] (k)}<button type="button" class="min-h-10 rounded-md px-3 text-xs font-semibold {pago === k ? 'bg-superficie-3 text-texto shadow-sm' : 'text-texto-3'}" aria-pressed={pago === k} onclick={() => (pago = k as FormaPago)}>{t}</button>{/each}
			</div>
		</div>
		{#if listas.length || guardando}<div class="sticky bottom-24 z-10 lg:bottom-4">
			<button type="button" class="btn btn-acento h-14 w-full text-base shadow-[0_10px_28px_-8px_var(--acento)]" disabled={guardando} onclick={guardarTodo}>
				{#if guardando}<LoaderCircle size={18} class="animate-spin" /> Guardando…
				{:else}{[nuevas.length ? `Apuntar ${nuevas.length === 1 ? 'el gasto' : `${nuevas.length} gastos`} · ${euros(importe)}` : null, paraAdjuntar.length ? `${nuevas.length ? '+ ' : 'Poner '}${paraAdjuntar.length} ${paraAdjuntar.length === 1 ? 'ticket' : 'tickets'}` : null].filter(Boolean).join(' ')}{/if}
			</button>
		</div>{/if}
		{#if incompletas}<p class="text-center text-xs text-texto-3">{incompletas === 1 ? 'A una le falta algo: se queda aquí' : `A ${incompletas} les falta algo: se quedan aquí`} hasta que lo rellenes.</p>{/if}
	{:else if hechas.length && !leyendo}
		<p class="flex items-center justify-center gap-2 text-sm text-texto-2"><Check size={17} class="text-ok" /> Todo guardado. <a href="/contabilidad/movimientos" class="text-acento">Ver los movimientos</a></p>
	{/if}
</div>

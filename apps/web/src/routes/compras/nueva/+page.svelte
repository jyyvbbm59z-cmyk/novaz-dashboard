<script lang="ts">
	// «He comprado algo»: qué es, cuánto ha costado y dónde va, en una sola pantalla y con un solo guardado.
	import { invalidateAll } from '$app/navigation';
	import ElegirSitio from '$comp/ElegirSitio.svelte';
	import Hoja from '$comp/Hoja.svelte';
	import LeerTicket from '$comp/LeerTicket.svelte';
	import { avisar } from '$lib/avisos.svelte';
	import { accion } from '$lib/enviar';
	import { fotoParaLeer, subirArchivo } from '$lib/imagenes';
	import { articuloExistente, casarTicket, describirCompra, describirUbicacion, ETIQUETA_PAGO, euros, eurosInput, mismoSitio, notasTicket, parsearEuros, posiblesIguales, separarPrecio, sueleCaducar, sugerirSitios, type ObjetoDetectado, type SitioCompra, type TicketLeido } from '@novaz/core';
	import type { FormaPago, TipoArticulo } from '@novaz/core/schema';
	import { Camera, Check, LoaderCircle, MapPin, Minus, Plus, Trash2 } from '@lucide/svelte';
	import { untrack } from 'svelte';

	let { data } = $props();

	interface Fila {
		clave: number;
		nombre: string;
		cantidad: number;
		precio: string;
		/** Elegidos a mano; null = lo que propone la app. */
		tipo: TipoArticulo | null;
		sitio: SitioCompra | null;
		sinSitio: boolean;
		/** Es otra igual que esta que ya hay (sin tocar: la que se llame exactamente igual; null = ninguna). */
		igualId?: number | null;
		guardar: boolean;
		foto: File | null;
		caducidad: string;
	}
	let n = 0;
	const nueva = (x: Partial<Fila> = {}): Fila => ({ clave: n++, nombre: '', cantidad: 1, precio: '', tipo: null, sitio: null, sinSitio: false, igualId: undefined, guardar: true, foto: null, caducidad: '', ...x });
	const inicial = untrack(() => data.item);
	let filas = $state<Fila[]>([nueva(inicial ? { nombre: inicial.texto, cantidad: inicial.cantidad && inicial.cantidad > 0 ? inicial.cantidad : 1 } : {})]);

	let fecha = $state(untrack(() => data.hoy));
	let tienda = $state('');
	let pago = $state<FormaPago>(untrack(() => data.ajustes.pagoPorDefecto));
	let vehiculoId = $state('');
	let notas = $state('');
	let ivaPct = $state<number | null>(null);
	let fotoTicket = $state<File | null>(null);
	/** Total del ticket, si no es la suma (descuentos…); null = la suma. */
	let total = $state<string | null>(null);

	// Lo que la app deduce de cada cosa: qué es, si ya la hay y dónde iría
	const vistas = $derived(
		filas.map((f) => {
			const que = describirCompra(f.nombre, data.articulos);
			const iguales = posiblesIguales(f.nombre, data.articulos);
			const igual = (f.igualId === undefined ? articuloExistente({ nombre: f.nombre, marca: null }, data.articulos) : data.articulos.find((a) => a.id === f.igualId)) ?? null;
			const sugeridos = sugerirSitios(f.nombre, data.articulos);
			const colocada = Boolean(igual && (igual.muebleId || igual.zonaId));
			const sitio: SitioCompra | null = colocada ? igual : f.sinSitio ? null : (f.sitio ?? (sugeridos[0]?.seguro ? sugeridos[0] : null));
			return { que, iguales, igual, colocada, sitio, sugeridos, tipo: igual?.tipo ?? f.tipo ?? que.tipo };
		})
	);
	const suma = $derived(filas.reduce((t, f) => t + (parsearEuros(f.precio) ?? 0), 0));
	const totalCent = $derived(total != null ? (parsearEuros(total) ?? 0) : suma);
	const listas = $derived(filas.filter((f) => f.nombre.trim()));
	const describir = (s: SitioCompra) => describirUbicacion(s, data.plano.zonas, data.plano.muebles, data.plano.contenedores);
	/** Los sitios que se ofrecen de un toque: los que propone la app, el que has elegido tú y los de las otras cosas de esta compra. */
	function opciones(i: number) {
		const v = vistas[i];
		const xs: { s: SitioCompra; porque: string | null }[] = v.sugeridos.map((s) => ({ s, porque: s.porque[0] }));
		for (const s of [filas[i].sitio, ...filas.map((f, k) => (k === i ? null : f.sitio))]) if (s && !xs.some((x) => mismoSitio(x.s, s))) xs.push({ s, porque: null });
		return xs;
	}

	// El precio puede ir al final del nombre: «Batería DeWalt 18V 5Ah 89 €»
	function alSalir(f: Fila) {
		const { texto, precioCent } = separarPrecio(f.nombre);
		if (precioCent && !f.precio) ((f.nombre = texto), (f.precio = eurosInput(precioCent)));
	}

	function ticket(t: TicketLeido, foto: File) {
		const { filas: casadas, nuevas } = casarTicket(
			listas.map((f) => ({ ...f, importeCent: parsearEuros(f.precio) })),
			t
		);
		filas = [
			...casadas.map(({ importeCent, ...f }) => ({ ...f, precio: importeCent != null ? eurosInput(importeCent) : f.precio })),
			...nuevas.map((l) => {
				// Del ticket va al inventario lo que se guarda (herramienta) o lo que ya llevas en él; el resto, solo gasto
				const iguales = posiblesIguales(l.nombre, data.articulos);
				const igual = iguales.length === 1 ? iguales[0] : null;
				return nueva({ nombre: l.nombre, cantidad: l.cantidad, precio: eurosInput(l.importeCent), igualId: igual?.id, guardar: iguales.length > 0 || describirCompra(l.nombre, data.articulos).tipo === 'herramienta' });
			})
		];
		if (!filas.length) filas = [nueva()];
		if (t.fecha) fecha = t.fecha;
		if (t.proveedor) tienda = t.proveedor;
		if (t.ivaPct != null) ivaPct = t.ivaPct;
		notas = notasTicket(t);
		fotoTicket = foto;
		const sumado = filas.reduce((x, f) => x + (parsearEuros(f.precio) ?? 0), 0);
		total = t.importeCent != null && t.importeCent !== sumado ? eurosInput(t.importeCent) : null;
	}

	// Foto de la cosa: la IA escribe el nombre y la foto se queda en su ficha
	let mirando = $state(false);
	async function fotoCosa(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const f = input.files?.[0];
		input.value = '';
		if (!f) return;
		mirando = true;
		try {
			const fd = new FormData();
			fd.set('imagen', await fotoParaLeer(f));
			const r = await fetch('/api/leer-balda', { method: 'POST', body: fd });
			if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { message?: string } | null)?.message ?? 'No he podido mirar la foto');
			const objs = (await r.json()) as ObjetoDetectado[];
			const nuevas = objs.map((o) => nueva({ nombre: o.marca && !o.nombre.toLowerCase().includes(o.marca.toLowerCase()) ? `${o.nombre} ${o.marca}` : o.nombre, cantidad: o.cantidad, tipo: o.tipo, foto: objs.length === 1 ? f : null }));
			// Si ya habías escrito qué es, la foto es solo la foto
			if (listas.length === 1 && nuevas.length === 1) filas[filas.indexOf(listas[0])].foto = f;
			else filas = [...listas, ...nuevas];
		} catch (err) {
			// Sin nombre, pero la foto no se pierde
			filas[filas.length - 1].foto = f;
			avisar(`${(err as Error).message} La foto sí se guarda: escribe tú qué es.`, 'error', 5000);
		} finally {
			mirando = false;
		}
	}

	let eligiendo = $state<number | null>(null);
	let hSitio = $state(false);
	function elegido(s: SitioCompra) {
		if (eligiendo != null) ((filas[eligiendo].sitio = s), (filas[eligiendo].sinSitio = false));
		hSitio = false;
	}

	let guardando = $state(false);
	let hecho = $state<{ id: number | null; nombre: string; codigo: string | null }[] | null>(null);
	let gastado = $state(0);
	async function guardar(e: SubmitEvent) {
		e.preventDefault();
		filas.forEach(alSalir);
		const xs = filas.map((f, i) => ({ f, v: vistas[i] })).filter(({ f }) => f.nombre.trim());
		if (!xs.length || guardando) return;
		const malo = xs.find(({ f }) => f.precio.trim() && parsearEuros(f.precio) == null);
		if (malo || (total != null && total.trim() && parsearEuros(total) == null)) return avisar('Ese precio no se entiende', 'error');
		guardando = true;
		const importe = totalCent;
		const r = await accion('?/guardar', {
			cosas: JSON.stringify(xs.map(({ f, v }) => ({ nombre: v.igual?.nombre ?? f.nombre.trim(), cantidad: f.cantidad, importeCent: parsearEuros(f.precio), tipo: v.tipo, marca: v.que.marca, categoria: v.que.categoria, articuloId: v.igual?.id ?? null, guardar: f.guardar, caducidad: f.caducidad || null, sitio: v.sitio && { muebleId: v.sitio.muebleId, nivel: v.sitio.nivel, zonaId: v.sitio.zonaId, contenedorId: v.sitio.contenedorId } }))),
			fecha,
			pago,
			...(tienda.trim() ? { proveedor: tienda.trim() } : {}),
			...(total != null && importe ? { total: eurosInput(importe) } : {}),
			...(vehiculoId ? { vehiculoId } : {}),
			...(notas ? { notas } : {}),
			...(ivaPct != null ? { ivaPct } : {}),
			...(inicial ? { itemId: inicial.id } : {})
		});
		if (r) {
			const ids = [...(r.articuloIds as number[])];
			const fotos: Promise<unknown>[] = [];
			const mal = (e: Error) => avisar(`Foto: ${e.message}`, 'error');
			if (fotoTicket && r.movimientoId) fotos.push(subirArchivo(fotoTicket, { entidad: 'movimiento', entidadId: Number(r.movimientoId), vehiculoId: Number(vehiculoId) || null }).catch(mal));
			hecho = xs.map(({ f, v }) => {
				const id = f.guardar ? (ids.shift() ?? null) : null;
				if (id && f.foto) fotos.push(subirArchivo(f.foto, { entidad: 'articulo', entidadId: id }).catch(mal));
				return { id, nombre: v.igual?.nombre ?? f.nombre, codigo: v.sitio && id ? describir(v.sitio).codigo : null };
			});
			gastado = r.movimientoId ? importe : 0;
			await Promise.all(fotos);
			if (fotos.length) await invalidateAll();
			scrollTo({ top: 0 });
		}
		guardando = false;
	}
	function otra() {
		filas = [nueva()];
		tienda = notas = vehiculoId = '';
		fotoTicket = total = ivaPct = null;
		fecha = data.hoy;
		hecho = null;
	}
	const TIPOS: [TipoArticulo, string][] = [
		['herramienta', 'Herramienta'],
		['consumible', 'Consumible'],
		['recambio', 'Recambio']
	];
</script>

<svelte:head><title>He comprado algo · {data.ajustes.nombreTaller}</title></svelte:head>

<div class="mx-auto max-w-xl">
	<h1 class="mb-4 text-3xl">{hecho ? 'Apuntado' : 'He comprado algo'}</h1>

	{#if hecho}
		<ul class="tarjeta lista-filas mb-4">
			{#each hecho as h, i (i)}
				<li class="flex min-h-14 items-center gap-3 px-4 py-2.5">
					<Check size={18} class="shrink-0 text-ok" />
					<span class="min-w-0 flex-1"><span class="block truncate text-sm font-medium">{h.nombre}</span><span class="block text-xs text-texto-3">{h.codigo ? 'En su sitio' : h.id ? 'En el inventario, sin sitio todavía' : 'Solo el gasto'}</span></span>
					{#if h.codigo}<a href="/inventario/plano?ver={h.id}" class="btn h-10 font-mono text-sm"><MapPin size={15} /> {h.codigo}</a>{:else if h.id}<a href="/inventario?ver={h.id}" class="btn h-10 text-sm">Ver ficha</a>{/if}
				</li>
			{/each}
		</ul>
		{#if gastado}<p class="mb-4 text-sm text-texto-2">Gasto apuntado: <strong class="cifra text-base text-texto">{euros(gastado)}</strong></p>{/if}
		<div class="flex gap-2">
			<button class="btn btn-acento h-12 flex-1" onclick={otra}><Plus size={17} /> Otra compra</button>
			<a href="/inventario" class="btn h-12 flex-1">Al inventario</a>
		</div>
	{:else}
		<form onsubmit={guardar} class="flex flex-col gap-4">
			{#if data.verDinero}<LeerTicket alLeer={ticket} />{/if}

			{#each filas as f, i (f.clave)}
				{@const v = vistas[i]}
				<section class="tarjeta flex flex-col gap-3 p-4">
					<div class="flex items-end gap-2">
						<label class="campo min-w-0 flex-1">
							<span>Qué es</span>
							<!-- svelte-ignore a11y_autofocus -->
							<input class="input h-12 text-base" bind:value={f.nombre} oninput={() => (f.igualId = undefined)} onblur={() => alSalir(f)} autofocus={i === 0 && !inicial} autocomplete="off" enterkeyhint="next" placeholder="Batería DeWalt 18V 5Ah" />
						</label>
						{#if filas.length > 1}
							<button type="button" class="btn btn-fantasma btn-icono h-12 w-11 shrink-0 text-texto-3" onclick={() => filas.splice(i, 1)} aria-label="Quitar {f.nombre}"><Trash2 size={17} /></button>
						{:else}
							<label class="btn btn-icono h-12 w-12 shrink-0 cursor-pointer {f.foto ? 'text-ok' : ''}" title="Foto de la cosa: la IA escribe qué es">
								{#if mirando}<LoaderCircle size={19} class="animate-spin" />{:else if f.foto}<Check size={19} />{:else}<Camera size={19} />{/if}
								<input type="file" accept="image/*" capture="environment" class="sr-only" onchange={fotoCosa} disabled={mirando} aria-label="Foto de la cosa" />
							</label>
						{/if}
					</div>

					<div class="flex items-end gap-3">
						{#if data.verDinero}
							<label class="campo min-w-0 flex-1"><span>Precio (€)</span><input class="input cifra h-12 text-xl" inputmode="decimal" autocomplete="off" bind:value={f.precio} placeholder="0,00" /></label>
						{/if}
						<div class="campo shrink-0">
							<span id="cant-{f.clave}">Cantidad</span>
							<div class="flex h-12 items-center rounded-lg border border-borde bg-superficie-2">
								<button type="button" class="flex h-full w-11 items-center justify-center text-texto-2" onclick={() => (f.cantidad = Math.max(1, f.cantidad - 1))} aria-label="Una menos"><Minus size={16} /></button>
								<input type="number" min="0.01" step="any" required class="cifra w-12 bg-transparent text-center text-lg outline-none" bind:value={f.cantidad} aria-labelledby="cant-{f.clave}" />
								<button type="button" class="flex h-full w-11 items-center justify-center text-texto-2" onclick={() => (f.cantidad += 1)} aria-label="Una más"><Plus size={16} /></button>
							</div>
						</div>
					</div>

					{#if f.nombre.trim().length > 2}
						{#if !f.guardar}
							<p class="flex items-center justify-between gap-3 text-sm text-texto-3">Solo se apunta el gasto. <button type="button" class="btn h-10 text-sm" onclick={() => (f.guardar = true)}>Guardarla en el inventario</button></p>
						{:else}
							{#if v.iguales.length}
								<div class="flex flex-col gap-1.5">
									{#each v.iguales as a (a.id)}
										<button type="button" class="flex min-h-11 items-center gap-2.5 rounded-lg border px-3 py-1.5 text-left text-sm {v.igual?.id === a.id ? 'border-acento bg-acento/10' : 'border-borde text-texto-2'}" aria-pressed={v.igual?.id === a.id} onclick={() => (f.igualId = v.igual?.id === a.id ? null : a.id)}>
											<span class="flex h-5 w-5 shrink-0 items-center justify-center rounded border {v.igual?.id === a.id ? 'border-acento bg-acento text-black' : 'border-texto-3'}">{#if v.igual?.id === a.id}<Check size={14} strokeWidth={3} />{/if}</span>
											<span class="min-w-0 flex-1">Otra igual que «{a.nombre}» <span class="text-xs text-texto-3">· tienes {a.cantidad.toLocaleString('es-ES')}{a.unidad !== 'ud' ? ` ${a.unidad}` : ''}</span></span>
										</button>
									{/each}
								</div>
							{/if}

							<div class="campo">
								<span>Dónde va</span>
								{#if v.colocada && v.igual}
									<p class="flex h-11 items-center gap-2 text-sm"><MapPin size={16} class="text-acento" /> <span class="font-mono font-bold">{v.igual.codigo}</span> <span class="text-texto-3">con {v.igual.cantidad === 1 ? 'la que tienes' : 'las que tienes'}</span></p>
								{:else}
									<div class="flex flex-col gap-1.5">
										{#each opciones(i) as o (JSON.stringify([o.s.muebleId, o.s.nivel, o.s.zonaId, o.s.contenedorId]))}
											{@const d = describir(o.s)}
											{@const on = v.sitio != null && mismoSitio(v.sitio, o.s)}
											<button type="button" class="flex min-h-12 items-center gap-3 rounded-lg border px-3 py-1.5 text-left {on ? 'border-acento bg-acento/10' : 'border-borde'}" aria-pressed={on} onclick={() => ((f.sitio = { muebleId: o.s.muebleId, nivel: o.s.nivel, zonaId: o.s.zonaId, contenedorId: o.s.contenedorId }), (f.sinSitio = false))}>
												<span class="shrink-0 font-mono text-sm font-bold {on ? 'text-texto' : 'text-texto-2'}">{d.codigo}</span>
												<span class="min-w-0 flex-1 text-xs text-texto-3"><span class="block truncate">{d.texto}</span>{#if o.porque}<span class="block truncate">junto a {o.porque}</span>{/if}</span>
												{#if on}<Check size={17} class="shrink-0 text-acento" />{/if}
											</button>
										{/each}
										<div class="flex gap-1.5">
											<button type="button" class="btn h-11 flex-1 text-sm" onclick={() => ((eligiendo = i), (hSitio = true))}><MapPin size={15} /> {v.sitio || v.sugeridos.length ? 'Otro sitio' : 'Elegir en el plano'}</button>
											<button type="button" class="btn h-11 flex-1 text-sm {v.sitio ? '' : 'border-acento bg-acento/10'}" aria-pressed={!v.sitio} onclick={() => ((f.sinSitio = true), (f.sitio = null))}>Ya la colocaré</button>
										</div>
									</div>
								{/if}
							</div>

							{#if v.tipo !== 'herramienta' && sueleCaducar(f.nombre)}
								<label class="campo"><span>Caduca el <span class="font-normal text-texto-3">· lo pone en el bote</span></span><input type="date" class="input h-11" bind:value={f.caducidad} /></label>
							{/if}

							<div class="flex flex-wrap items-center gap-1.5">
								{#if !v.igual}
									{#each TIPOS as [t, nombre] (t)}
										<button type="button" class="chip h-9 px-3 text-xs {v.tipo === t ? 'border-acento bg-acento/10 text-texto' : 'text-texto-3'}" aria-pressed={v.tipo === t} onclick={() => (f.tipo = t)}>{nombre}</button>
									{/each}
								{/if}
								{#if data.verDinero}<button type="button" class="ml-auto h-9 px-1 text-xs text-texto-3 underline underline-offset-2" onclick={() => (f.guardar = false)}>Solo el gasto</button>{/if}
							</div>
						{/if}
					{/if}
				</section>
			{/each}

			<button type="button" class="btn h-11" onclick={() => filas.push(nueva())}><Plus size={16} /> Otra cosa en la misma compra</button>

			<details class="tarjeta px-4">
				<summary class="flex min-h-12 cursor-pointer items-center justify-between gap-3 text-sm select-none">
					<span class="truncate text-texto-2">{fecha === data.hoy ? 'Hoy' : fecha.split('-').reverse().join('/')}{data.verDinero ? ` · ${ETIQUETA_PAGO[pago]}` : ''}{tienda ? ` · ${tienda}` : ''}{fotoTicket ? ' · con ticket' : ''}</span>
					<span class="shrink-0 text-xs text-texto-3">Cambiar</span>
				</summary>
				<div class="flex flex-col gap-3 pb-4">
					<div class="grid grid-cols-2 gap-3">
						<label class="campo"><span>Fecha</span><input type="date" class="input" bind:value={fecha} required /></label>
						<label class="campo"><span>Tienda</span><input class="input" bind:value={tienda} /></label>
					</div>
					{#if data.verDinero}
						<div class="campo">
							<span>Sale de</span>
							<div class="grid grid-cols-3 gap-1 rounded-lg border border-borde bg-superficie-2 p-1">
								{#each Object.entries(ETIQUETA_PAGO) as [k, t] (k)}<button type="button" class="min-h-9 rounded-md px-1 text-xs font-semibold {pago === k ? 'bg-superficie-3 text-texto shadow-sm' : 'text-texto-3'}" aria-pressed={pago === k} onclick={() => (pago = k as FormaPago)}>{t}</button>{/each}
							</div>
						</div>
					{/if}
					{#if data.vehiculosMenu.length}
						<label class="campo"><span>Para</span><select class="input" bind:value={vehiculoId}><option value="">El taller</option>{#each data.vehiculosMenu as x (x.id)}<option value={String(x.id)}>{x.alias}</option>{/each}</select></label>
					{/if}
				</div>
			</details>

			{#if data.verDinero && (filas.length > 1 || total != null)}
				<label class="flex items-center justify-between gap-3 text-sm"><span>Total pagado</span><input class="input cifra h-12 w-36 text-right text-xl" inputmode="decimal" value={total ?? eurosInput(suma || null)} oninput={(e) => (total = e.currentTarget.value || null)} aria-label="Total pagado" /></label>
			{/if}

			<div class="sticky bottom-24 z-10 lg:bottom-4">
				<button class="btn btn-acento h-14 w-full text-base shadow-[0_10px_28px_-8px_var(--acento)]" disabled={!listas.length || guardando}>
					{#if guardando}<LoaderCircle size={18} class="animate-spin" /> Guardando…{:else}Guardar{listas.length > 1 ? ` las ${listas.length}` : ''}{data.verDinero && totalCent ? ` · ${euros(totalCent)}` : ''}{/if}
				</button>
			</div>
			{#if data.verDinero && listas.length && !totalCent}<p class="-mt-2 text-center text-xs text-texto-3">Sin precio se guarda en el inventario y no se apunta ningún gasto.</p>{/if}
		</form>
	{/if}
</div>

<Hoja bind:abierta={hSitio} titulo="¿Dónde la pones?">
	{#if hSitio}<ElegirSitio plano={data.plano} articulos={data.articulos} alElegir={elegido} />{/if}
</Hoja>

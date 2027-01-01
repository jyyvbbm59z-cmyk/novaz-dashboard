<script lang="ts">
	// Una faena en marcha: sacar (en el orden del recorrido), seguir los pasos y devolver. No se cierra con algo fuera.
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import AMedias from '$comp/AMedias.svelte';
	import Cabecera from '$comp/Cabecera.svelte';
	import Hoja from '$comp/Hoja.svelte';
	import LocalizarHoja from '$comp/LocalizarHoja.svelte';
	import { accion, enviar } from '$lib/enviar';
	import { onMount } from 'svelte';
	import Recorrido3D from '$comp/Recorrido3D.svelte';
	import { vista } from '$lib/vista3d.svelte';
	import { buscarInventario, describirMedida, diasEntre, textoDias, elegirDinamometrica, leerPar, ordenDeRecogida, PLANTAS, resolverHerramienta, sinVolver, type LineaFaena } from '@novaz/core';
	import { Box, CalendarDays, Check, ChevronDown, CircleCheck, Hand, MapPin, PackageOpen, Plus, Search, ShoppingCart, Trash2, Undo2 } from '@lucide/svelte';

	let { data } = $props();
	const f = $derived(data.faena);
	const base = $derived(`/faenas/${f.id}`);
	const abierta = $derived(!f.cerrada);
	const vehiculo = $derived(data.vehiculosMenu.find((v) => v.id === f.vehiculoId) ?? null);
	type Art = (typeof data.articulos)[number];
	type Fila = { i: number; l: LineaFaena; a: Art | null };

	// Lo que se acaba de tocar se ve al momento, sin esperar al servidor
	let tocadas = $state<Record<string, boolean>>({});
	const filas = $derived<Fila[]>(
		f.lineas.map((l, i) => ({
			i,
			l: { ...l, sacada: tocadas[`${i}:sacada`] ?? l.sacada, vuelta: tocadas[`${i}:vuelta`] ?? l.vuelta },
			a: data.articulos.find((a) => a.id === l.articuloId) ?? null
		}))
	);
	async function marcar(fila: Fila, campo: 'sacada' | 'vuelta') {
		const valor = !fila.l[campo];
		tocadas[`${fila.i}:${campo}`] = valor;
		if (campo === 'sacada' && !valor) tocadas[`${fila.i}:vuelta`] = false;
		await accion(`${base}?/marcar`, { i: fila.i, campo, valor });
		delete tocadas[`${fila.i}:${campo}`];
		delete tocadas[`${fila.i}:vuelta`];
	}
	const conSitio = $derived(filas.filter((x) => x.a));
	const aMano = $derived(filas.filter((x) => !x.a && x.l.aMano));
	const porAclarar = $derived(filas.filter((x) => !x.a && !x.l.aMano));
	const sacadas = $derived(conSitio.filter((x) => x.l.sacada).length);
	const devolver = $derived(conSitio.filter((x) => x.l.clase !== 'recambio' && x.l.sacada));
	const pendientes = $derived(sinVolver(filas.map((x) => x.l)).length);

	// Sacar o devolver: si ya está todo fuera, se abre en devolver
	let modo = $state<'sacar' | 'devolver'>((() => (data.faena.lineas.some((l) => l.vuelta) ? 'devolver' : 'sacar'))());
	const enLista = $derived(modo === 'sacar' ? conSitio : devolver);
	// En qué orden pasar por los muebles andando lo menos posible. Se calcula en el aparato: en el servidor saldría caro
	let listo = $state(false);
	onMount(() => void (listo = true));
	const muebleIds = $derived([...new Set(conSitio.flatMap((x) => x.a!.muebleId ?? []))].join());
	const orden = $derived(new Map(listo && muebleIds ? ordenDeRecogida(muebleIds.split(',').map(Number), data.plano.muebles, data.plano.zonas).map((id, i) => [id, i]) : []));
	const grupos = $derived.by(() => {
		const m = new Map<string, { titulo: string; codigo: string | null; orden: number; planta: number; filas: Fila[] }>();
		for (const x of enLista) {
			const a = x.a!;
			const mueble = data.plano.muebles.find((y) => y.id === a.muebleId);
			const zona = data.plano.zonas.find((z) => z.id === (mueble ? mueble.zonaId : a.zonaId));
			const clave = mueble ? `m${mueble.id}` : zona ? `z${zona.id}` : 'nada';
			const g = m.get(clave) ?? { titulo: mueble?.nombre ?? zona?.nombre ?? (a.ubicacion ? 'Sin sitio en el plano' : 'Sin sitio'), codigo: mueble ? `${zona ? `${zona.codigo}·` : ''}${mueble.codigo}` : (zona?.codigo ?? null), orden: a.muebleId != null ? (orden.get(a.muebleId) ?? 999) : 1000, planta: a.planta, filas: [] };
			g.filas.push(x);
			m.set(clave, g);
		}
		for (const g of m.values()) g.filas.sort((x, y) => (x.a!.nivel ?? 99) - (y.a!.nivel ?? 99) || x.a!.nombre.localeCompare(y.a!.nombre, 'es'));
		return [...m.values()].sort((a, b) => a.orden - b.orden);
	});
	// El mismo orden, volando de una cosa a otra
	let hRecorrido = $state(false);
	const paradas = $derived([...new Map(grupos.flatMap((g) => g.filas).filter((x) => x.a!.muebleId || x.a!.zonaId).map((x) => [x.a!.id, x.a!])).values()]);
	const campoModo = $derived(modo === 'sacar' ? ('sacada' as const) : ('vuelta' as const));
	const hechoRecorrido = (id: number) => enLista.filter((x) => x.a!.id === id).every((x) => x.l[campoModo]);
	const hacerRecorrido = (id: number) => enLista.filter((x) => x.a!.id === id && !x.l[campoModo]).forEach((x) => void marcar(x, campoModo));
	const n = (x: number) => x.toLocaleString('es-ES', { maximumFractionDigits: 2 });
	const ESTADO: Record<string, string> = { reparar: 'a reparar', prestada: 'prestada', perdida: 'no la encontrabas', baja: 'de baja' };

	// Aclarar algo que la app no sabe con qué se hace aquí
	let hAclarar = $state(false);
	let aclarando = $state<Fila | null>(null);
	let busca = $state('');
	const propuestas = $derived(aclarando ? resolverHerramienta(aclarando.l.texto, data.articulos).opciones : []);
	const candidatas = $derived(busca.trim().length > 1 ? buscarInventario(busca, data.articulos.filter((a) => a.estado !== 'baja'), 12) : propuestas);
	function aclarar(x: Fila) {
		aclarando = x;
		busca = '';
		hAclarar = true;
	}
	async function resolver(articuloId: number | null) {
		if (!aclarando) return;
		if (await accion(`${base}?/resolver`, { i: aclarando.i, articuloId: articuloId ?? '' })) hAclarar = false;
	}

	let hAnadir = $state(false);
	let buscaAnadir = $state('');
	const paraAnadir = $derived(buscaAnadir.trim().length > 1 ? buscarInventario(buscaAnadir, data.articulos.filter((a) => a.estado !== 'baja' && !f.lineas.some((l) => l.articuloId === a.id)), 12) : []);

	let hLoc = $state(false);
	let locId = $state<number | null>(null);
	const localizado = $derived(data.articulos.find((a) => a.id === locId) ?? null);

	// Pasos: con qué llave se da cada par (solo ayuda visual: lo hecho se guarda en este dispositivo mientras trabajas)
	let hechos = $state<Record<string, boolean>>({});
	const conQue = (par?: string | null) => {
		const p = leerPar(par);
		return p ? (elegirDinamometrica(Math.max(...p.nm), data.articulos)[0]?.articulo.nombre ?? 'sin dinamométrica que llegue') : null;
	};

	let hCerrar = $state(false);
	let historial = $state(true);
	const faltan = $derived(filas.filter((x) => sinVolver([x.l]).length));
	const gastos = $derived(filas.filter((x) => x.l.clase === 'recambio' && x.a));
</script>

<svelte:head><title>{f.titulo} · {data.ajustes.nombreTaller}</title></svelte:head>

<Cabecera titulo={f.titulo} antetitulo={vehiculo?.alias ?? 'Faena'} volver={{ href: '/faenas', texto: 'Faenas' }} />

{#if !abierta}
	<p class="tarjeta mb-5 flex items-center gap-3 border-ok/40 p-4 text-sm"><CircleCheck size={18} class="nivel-ok" /> Cerrada el {f.cerrada?.split('-').reverse().join('/')}.</p>
{/if}

{#if abierta}
	<label class="tarjeta mb-5 flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
		<CalendarDays size={18} class="shrink-0 {f.fecha && f.fecha < data.hoy ? 'nivel-vencido' : 'text-acento'}" />
		<span class="min-w-0 flex-1 font-medium">{f.fecha ? (f.fecha < data.hoy ? 'Se te pasó el día' : 'Lo haces') : 'Ponle día'}{#if f.fecha}<span class="font-normal text-texto-3">{' · '}{textoDias(diasEntre(data.hoy, f.fecha))}</span>{/if}</span>
		<input type="date" class="input h-10 w-auto" min={data.hoy} value={f.fecha ?? ''} aria-label="Qué día lo haces" onchange={(e) => accion(`${base}?/dia`, { fecha: e.currentTarget.value })} />
	</label>
{/if}

<div class="grid grid-cols-1 items-start gap-6 pb-24 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:pb-0">
	<div class="flex min-w-0 flex-col gap-5">
		{#if porAclarar.length && abierta}
			<section class="tarjeta border-pronto/40">
				<p class="border-b border-borde px-4 py-3 text-sm font-semibold">{porAclarar.every((x) => x.l.clase === 'recambio') ? 'No lo tienes en el inventario' : porAclarar.some((x) => x.l.clase === 'recambio') ? 'No lo tienes, o no sé cuál usas' : 'No sé con qué lo haces'}</p>
				<ul class="lista-filas">
					{#each porAclarar as x (x.i)}
						<li class="flex flex-wrap items-center gap-2 px-4 py-2.5">
							<span class="min-w-40 flex-1"><span class="block text-sm font-medium">{x.l.texto}</span>{#if x.l.detalle}<span class="block text-xs text-texto-3">{x.l.detalle}</span>{/if}</span>
							<span class="flex gap-1.5">
								{#if x.l.clase === 'herramienta'}<button class="btn h-9 px-3 text-xs" onclick={() => aclarar(x)}><Search size={14} /> Elegir</button>{/if}
								<button class="btn h-9 px-3 text-xs" onclick={() => accion(`${base}?/comprar`, { i: x.i })}><ShoppingCart size={14} /> Comprar</button>
								{#if x.l.clase !== 'herramienta'}<button class="btn btn-fantasma btn-icono h-9 w-9 text-texto-3" aria-label="Quitar {x.l.texto}" onclick={() => accion(`${base}?/quitar`, { i: x.i })}><Trash2 size={14} /></button>{/if}
							</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if abierta}
			<div class="flex flex-wrap items-center gap-2">
				<div class="grid flex-1 grid-cols-2 gap-1 rounded-lg border border-borde bg-superficie-2 p-1">
					<button class="flex items-center justify-center gap-2 rounded-md py-2 text-sm font-semibold {modo === 'sacar' ? 'bg-superficie-3 text-texto shadow-sm' : 'text-texto-3'}" aria-pressed={modo === 'sacar'} onclick={() => (modo = 'sacar')}><PackageOpen size={16} /> Sacar <span class="cifra">{sacadas}/{conSitio.length}</span></button>
					<button class="flex items-center justify-center gap-2 rounded-md py-2 text-sm font-semibold {modo === 'devolver' ? 'bg-superficie-3 text-texto shadow-sm' : 'text-texto-3'}" aria-pressed={modo === 'devolver'} onclick={() => (modo = 'devolver')}><Undo2 size={16} /> Devolver <span class="cifra">{devolver.length - pendientes}/{devolver.length}</span></button>
				</div>
				<button class="btn h-11" onclick={() => ((buscaAnadir = ''), (hAnadir = true))}><Plus size={16} /> Añadir</button>
			</div>
		{/if}

		{#if abierta && vista.puede && paradas.some((p) => !hechoRecorrido(p.id))}
			<button class="btn btn-acento h-12" onclick={() => (hRecorrido = true)}><Box size={18} /> {modo === 'sacar' ? 'Recorrido para sacarlo' : 'Recorrido para devolverlo'}</button>
		{/if}

		{#each grupos as g (g.codigo ?? g.titulo)}
			<section>
				<p class="mb-2 flex items-center gap-2 text-sm">
					{#if g.codigo}<span class="rounded-md bg-superficie-3 px-1.5 py-0.5 font-mono text-xs font-bold">{g.codigo}</span>{/if}
					<span class="font-semibold">{g.titulo}</span>{#if g.planta}<span class="text-xs text-texto-3">{PLANTAS[g.planta]}</span>{/if}
				</p>
				<ul class="tarjeta lista-filas">
					{#each g.filas as x (x.i)}
						{@const a = x.a!}
						{@const campo = modo === 'sacar' ? 'sacada' : 'vuelta'}
						{@const falta = x.l.clase === 'recambio' && a.cantidad < (x.l.necesita ?? 1)}
						<li class="flex items-stretch">
							<button class="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-left transition hover:bg-superficie-2" disabled={!abierta} aria-pressed={x.l[campo]} onclick={() => marcar(x, campo)}>
								<span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 transition {x.l[campo] ? 'border-transparent bg-ok text-black' : 'border-texto-3/60'}">{#if x.l[campo]}<Check size={17} strokeWidth={3} />{/if}</span>
								<span class="min-w-0 flex-1">
									<span class="block text-sm font-medium {x.l[campo] ? 'text-texto-3' : ''}">{a.nombre}</span>
									{#if x.l.detalle || x.l.necesita}
										<span class="block text-xs {x.l.clase === 'par' ? 'text-texto-2' : 'text-texto-3'}">{[x.l.necesita ? `${n(x.l.necesita)} ${x.l.unidad ?? ''}`.trim() : null, x.l.detalle].filter(Boolean).join(' · ')}</span>
									{/if}
									{#if falta}<span class="block text-xs nivel-urgente">{a.cantidad > 0 ? `solo quedan ${n(a.cantidad)} ${a.unidad}` : 'no queda'}</span>{/if}
									{#if a.estado !== 'ok'}<span class="block text-xs nivel-urgente">{ESTADO[a.estado]}{a.prestadaA ? ` a ${a.prestadaA}` : ''}</span>{/if}
								</span>
								{#if a.nivel != null || a.sitio.codigo}<span class="shrink-0 font-mono text-sm font-bold text-texto-2">{a.sitio.codigo?.split('·').slice(2).join('·') || ''}</span>{/if}
							</button>
							{#if falta && abierta && modo === 'sacar'}<button class="flex w-11 shrink-0 items-center justify-center border-l border-borde text-texto-3 hover:text-texto" aria-label="Apuntar {a.nombre} en la compra" onclick={() => accion(`${base}?/comprar`, { i: x.i })}><ShoppingCart size={16} /></button>{/if}
							{#if x.l.clase === 'herramienta' && abierta && modo === 'sacar'}<button class="flex w-11 shrink-0 items-center justify-center border-l border-borde text-texto-3 hover:text-texto" aria-label="Usar otra en vez de {a.nombre}" title="Usar otra" onclick={() => aclarar(x)}><Search size={15} /></button>{/if}
							<button class="flex w-11 shrink-0 items-center justify-center border-l border-borde text-texto-3 hover:text-acento" aria-label="Dónde está {a.nombre}" onclick={() => ((locId = a.id), (hLoc = true))}><MapPin size={16} /></button>
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<p class="vacio">{modo === 'devolver' ? 'Aún no has sacado nada.' : 'Nada del inventario en esta faena.'}</p>
		{/each}
		{#if abierta && enLista.length > 3 && (modo === 'sacar' ? sacadas < conSitio.length : pendientes > 0)}
			<button class="self-start text-sm font-semibold text-acento hover:underline" onclick={() => accion(`${base}?/todas`, { campo: modo === 'sacar' ? 'sacada' : 'vuelta' })}>{modo === 'sacar' ? 'Ya lo tengo todo' : 'Todo está en su sitio'}</button>
		{/if}

		{#if aMano.length}
			<p class="flex gap-2 text-sm text-texto-2"><Hand size={16} class="mt-0.5 shrink-0 text-texto-3" /><span>Ten a mano: {aMano.map((x) => x.l.texto.toLocaleLowerCase('es')).join(', ')}.</span></p>
		{/if}
	</div>

	<!-- Los pasos -->
	<div class="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6">
		{#each data.pendientes as p (p.id)}
			<section class="tarjeta p-4">
				<p class="text-sm font-semibold">{p.titulo}</p>
				{#if p.detalle}<p class="mt-1 text-sm whitespace-pre-line text-texto-2">{p.detalle}</p>{/if}
			</section>
		{/each}
		{#each data.procs as p, k (p.id)}
			<details class="tarjeta group" open={k === 0}>
				<summary class="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold">{p.titulo}<ChevronDown size={16} class="ml-auto text-texto-3 transition group-open:rotate-180" /></summary>
				<ol class="flex flex-col border-t border-borde py-1.5">
					{#each p.pasos as paso, i (i)}
						{@const clave = `${p.id}:${i}`}
						<li>
							<label class="flex cursor-pointer gap-3 px-4 py-2 text-sm">
								<input type="checkbox" class="peer sr-only" bind:checked={hechos[clave]} />
								<span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-superficie-3 font-mono text-xs font-bold text-texto-2 peer-checked:bg-ok peer-checked:text-black peer-focus-visible:outline-2">{i + 1}</span>
								<span class="min-w-0 flex-1 peer-checked:text-texto-3">
									{paso.texto}
									{#if paso.par}<span class="mt-1 flex flex-wrap items-baseline gap-x-2 text-xs"><span class="font-mono font-bold nivel-urgente">{paso.par}</span>{#if conQue(paso.par)}<span class="text-texto-3">{conQue(paso.par)}</span>{/if}</span>{/if}
								</span>
							</label>
						</li>
					{/each}
				</ol>
				{#if p.notas}<p class="border-t border-borde px-4 py-3 text-xs text-texto-3">{p.notas}</p>{/if}
			</details>
		{/each}
		{#each data.planes as p (p.id)}
			<section class="tarjeta p-4">
				<p class="mb-2 text-sm font-semibold">{p.codigo ? `${p.codigo} · ` : ''}{p.nombre}</p>
				<ul class="flex flex-col gap-1.5 text-sm text-texto-2">{#each p.tareas as t (t)}<li class="flex gap-2"><span class="text-texto-3">·</span>{t}</li>{/each}</ul>
			</section>
		{/each}
		{#if abierta && (sacadas || f.falta || f.noArrancar)}
			<section class="tarjeta p-4">
				<h2 class="mb-3 text-sm font-semibold">Si se queda a medias</h2>
				<AMedias faenaId={f.id} falta={f.falta} noArrancar={f.noArrancar} />
			</section>
		{/if}
		{#if abierta}
			<button class="btn btn-acento hidden h-12 lg:inline-flex" onclick={() => (hCerrar = true)}>Terminar{pendientes ? ` · ${pendientes} por devolver` : ''}</button>
		{/if}
	</div>
</div>

{#if abierta}
	<div class="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-20 flex items-center gap-3 rounded-2xl border border-borde bg-superficie-3/95 p-2.5 pl-4 shadow-2xl backdrop-blur lg:hidden">
		<span class="flex-1 text-sm">{pendientes ? `${pendientes} fuera de su sitio` : sacadas ? 'Todo en su sitio' : `${conSitio.length} por sacar`}</span>
		<button class="btn {sacadas && !pendientes ? 'btn-acento' : ''} h-10" onclick={() => (hCerrar = true)}>Terminar</button>
	</div>
{/if}

<Hoja bind:abierta={hAclarar} titulo={aclarando ? `¿Con qué haces «${aclarando.l.clase === 'herramienta' && aclarando.l.articuloId ? (aclarando.l.detalle?.split(' · ')[0] ?? aclarando.l.texto) : aclarando.l.texto}»?` : ''}>
	<div class="flex flex-col gap-3">
		<input bind:value={busca} class="input" placeholder="Buscar en tu inventario" aria-label="Buscar en tu inventario" />
		{#if candidatas.length}
			<ul class="tarjeta lista-filas">
				{#each candidatas as a (a.id)}
					<li><button class="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-superficie-2" onclick={() => resolver(a.id)}>
						<span class="min-w-0 flex-1"><span class="block text-sm font-medium">{a.nombre}</span>{#if a.medidas.length}<span class="block truncate text-xs text-texto-3">{a.medidas.map(describirMedida).join(' · ')}</span>{/if}</span>
						<span class="font-mono text-xs text-texto-3">{a.sitio.codigo ?? ''}</span>
					</button></li>
				{/each}
			</ul>
		{:else}<p class="text-sm text-texto-3">{busca.trim().length > 1 ? 'Nada con ese nombre.' : 'No se parece a nada de lo que tienes apuntado.'}</p>{/if}
		<button class="btn h-11" onclick={() => resolver(null)}><Hand size={16} /> No hace falta buscarlo: lo tengo a mano</button>
		<p class="text-xs text-texto-3">Se recuerda para todas las faenas que pidan lo mismo.</p>
	</div>
</Hoja>

<Hoja bind:abierta={hAnadir} titulo="Añadir a la faena">
	<div class="flex flex-col gap-3">
		<input bind:value={buscaAnadir} class="input" placeholder="Llave de impacto, guantes…" aria-label="Buscar en tu inventario" />
		<ul class="tarjeta lista-filas {paraAnadir.length ? '' : 'hidden'}">
			{#each paraAnadir as a (a.id)}
				<li><button class="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-superficie-2" onclick={async () => { if (await accion(`${base}?/anadir`, { articuloId: a.id })) hAnadir = false; }}>
					<span class="min-w-0 flex-1 truncate text-sm font-medium">{a.nombre}</span><span class="font-mono text-xs text-texto-3">{a.sitio.codigo ?? ''}</span>
				</button></li>
			{/each}
		</ul>
	</div>
</Hoja>

<Hoja bind:abierta={hCerrar} titulo="Terminar la faena">
	<form method="POST" action="{base}?/cerrar" use:enhance={enviar({ alTerminar: () => { hCerrar = false; goto('/faenas'); } })} class="flex flex-col gap-5">
		{#if faltan.length}
			<fieldset class="campo">
				<span class="nivel-urgente">Falta por devolver</span>
				<ul class="tarjeta lista-filas">
					{#each faltan as x (x.i)}
						<li class="flex flex-wrap items-center gap-2 px-3.5 py-2.5 text-sm">
							<span class="min-w-0 basis-full sm:flex-1 sm:basis-auto"><span class="block font-medium">{x.a?.nombre ?? x.l.texto}</span><span class="font-mono text-xs text-texto-3">{x.a?.sitio.codigo ?? ''}</span></span>
							<button type="button" class="btn h-9 px-3 text-xs" onclick={() => marcar(x, 'vuelta')}><Check size={14} /> Está</button>
							<label class="chip h-9 cursor-pointer px-3 text-xs has-[:checked]:border-vencido has-[:checked]:text-vencido"><input type="checkbox" name="perdidas" value={x.l.articuloId} class="sr-only" />No la encuentro</label>
						</li>
					{/each}
				</ul>
				<span class="text-xs text-texto-3">Mira dentro del vano motor y debajo del vehículo antes de arrancar.</span>
			</fieldset>
		{:else}
			<p class="flex items-center gap-2 text-sm"><CircleCheck size={18} class="nivel-ok" /> Todas las herramientas han vuelto a su sitio.</p>
		{/if}
		{#if gastos.length}
			<fieldset class="campo">
				<span>Qué has gastado</span>
				{#each gastos as x (x.i)}
					<label class="flex items-center gap-3 text-sm"><span class="min-w-0 flex-1 truncate">{x.a!.nombre}</span><input name="uso_{x.i}" class="input h-10 w-24 text-right" inputmode="decimal" value={x.l.sacada ? n(Math.min(x.l.necesita ?? 1, Math.max(x.a!.cantidad, 0))) : '0'} /><span class="w-10 text-texto-3">{x.a!.unidad}</span></label>
				{/each}
			</fieldset>
		{/if}
		{#if data.puedeHistorial}
			<div class="rounded-lg border border-borde p-3">
				<label class="flex items-center gap-3 text-sm font-medium"><input type="checkbox" name="historial" bind:checked={historial} class="h-5 w-5 accent-[var(--acento)]" /> Apuntarla en el historial de {vehiculo?.alias ?? 'su vehículo'}</label>
				{#if historial}
					<div class="mt-3 flex flex-col gap-3">
						{#each data.pendientes.filter((p) => p.estado === 'pendiente') as p (p.id)}<label class="flex items-center gap-3 text-sm"><input type="checkbox" name="pendIds" value={p.id} checked class="h-5 w-5 accent-[var(--acento)]" /> Arreglado: {p.titulo}</label>{/each}
						{#each data.planes as p (p.id)}<label class="flex items-center gap-3 text-sm"><input type="checkbox" name="planIds" value={p.id} checked class="h-5 w-5 accent-[var(--acento)]" /> Revisión hecha: {p.codigo ? `${p.codigo} · ` : ''}{p.nombre}</label>{/each}
						<label class="campo"><span>Kilómetros</span><input name="km" class="input" inputmode="numeric" /></label>
						<label class="campo"><span>Notas</span><textarea name="notas" class="input" rows="2" placeholder="Qué has visto, qué queda pendiente…"></textarea></label>
					</div>
				{/if}
			</div>
		{/if}
		<button class="btn btn-acento h-12">Cerrar la faena</button>
	</form>
</Hoja>

<Recorrido3D bind:abierto={hRecorrido} {paradas} articulos={data.articulos} plano={data.plano} hecho={hechoRecorrido} alHacer={hacerRecorrido} texto={modo === 'sacar' ? 'Ya lo tengo' : 'Ya está en su sitio'} alFallar={() => ((hRecorrido = false), (vista.puede = false))} />
<LocalizarHoja bind:abierta={hLoc} articulo={localizado} articulos={data.articulos} plano={data.plano} />

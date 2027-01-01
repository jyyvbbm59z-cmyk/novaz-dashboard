<script lang="ts">
	// Una zona de la puesta a cero, con el móvil en la mano: tirar, marcar la reforma y fotografiar las baldas.
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import Cabecera from '$comp/Cabecera.svelte';
	import CerrarTarea from '$comp/CerrarTarea.svelte';
	import SubirArchivos from '$comp/SubirArchivos.svelte';
	import { avisar } from '$lib/avisos.svelte';
	import { accion } from '$lib/enviar';
	import { subirArchivo } from '$lib/imagenes';
	import type { SitioPuesta } from '@novaz/core';
	import { ArrowRight, Camera, Check, ChevronDown, CircleCheck, LoaderCircle, Minus, Plus, Undo2 } from '@lucide/svelte';
	import { SvelteMap } from 'svelte/reactivity';

	let { data } = $props();
	const z = $derived(data.zona);
	const base = $derived(`/local/puesta-a-cero/${z.zona.codigo}`);

	// El paso abierto: el que toca, salvo que se abra otro a mano
	let elegido = $state<string | null>(null);
	const abierto = $derived(elegido ?? z.paso);
	const alternar = (p: string) => (elegido = abierto === p ? 'ninguno' : p);
	// Al cambiar de zona (la página se reutiliza) se empieza de nuevo. Solo el número: «z» cambia cada vez que se guarda algo
	const zonaId = $derived(data.zona.zona.id);
	$effect(() => {
		void zonaId;
		elegido = null;
		pegatinas = 0;
		nueva = '';
		preferido = null;
	});

	// 1 · Tirar
	let pegatinas = $state(0);
	async function paso(cual: 'tirado' | 'reforma', hecho: boolean, el?: HTMLElement) {
		await accion(`${base}?/paso`, { paso: cual, hecho, ...(cual === 'tirado' ? { pegatinas } : {}) }, el);
		elegido = null;
	}

	// 2 · Marcar lo que falta de la reforma
	let nueva = $state('');
	let apuntando = $state(false);
	let cerrador = $state<CerrarTarea>();
	async function apuntar(e: SubmitEvent) {
		e.preventDefault();
		if (!nueva.trim() || apuntando) return;
		apuntando = true;
		if (await accion(`${base}?/nueva`, { titulo: nueva.trim() })) nueva = '';
		apuntando = false;
	}

	// 3 · Fotos: se dispara y se pasa a la siguiente; la subida va por detrás
	const subiendo = new SvelteMap<string, string>();
	let preferido = $state<string | null>(null);
	let camara = $state<HTMLInputElement>();
	const faltan = $derived(z.sitios.filter((x) => x.estado === 'falta' && !subiendo.has(x.clave)));
	const objetivo = $derived(z.sitios.find((x) => x.clave === preferido) ?? faltan[0] ?? null);
	const porMueble = $derived(data.muebles.map((m) => ({ ...m, sitios: z.sitios.filter((x) => x.muebleId === m.id) })).filter((m) => m.sitios.length));
	const ESTADO = { falta: 'Falta', foto: 'Con foto', vacia: 'Vacío', saltada: 'Sin foto', apuntada: '' } as const;
	const sitioDe = (x: SitioPuesta) => ({ muebleId: x.muebleId, ...(x.nivel != null ? { nivel: x.nivel } : {}) });

	// La cámara del móvil tarda: se guarda para qué balda era al abrirla
	let paraFoto: SitioPuesta | null = null;
	function hacerFoto(x: SitioPuesta) {
		paraFoto = x;
		camara?.click();
	}
	async function alElegir(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const f = input.files?.[0];
		const x = paraFoto;
		input.value = '';
		if (!f || !x) return;
		const url = URL.createObjectURL(f);
		const ruta = `${base}?/balda`;
		subiendo.set(x.clave, url);
		preferido = null;
		try {
			const r = await accion(ruta, sitioDe(x), null, { refrescar: false });
			if (!r) return;
			await subirArchivo(f, { entidad: 'balda', entidadId: Number(r.baldaId), pie: x.codigo });
			await invalidateAll();
		} catch (err) {
			avisar(`La foto de ${x.codigo} no se ha subido: ${(err as Error).message}`, 'error', 6000);
		} finally {
			subiendo.delete(x.clave);
			URL.revokeObjectURL(url);
		}
	}
	async function sinFoto(x: SitioPuesta, estado: 'vacia' | 'saltada') {
		preferido = null;
		await accion(`${base}?/balda`, { ...sitioDe(x), estado });
	}
	beforeNavigate((n) => {
		if (subiendo.size && n.to?.url.pathname !== n.from?.url.pathname && !confirm('Hay fotos subiéndose. ¿Salir y perderlas?')) n.cancel();
	});
</script>

<svelte:head><title>{z.zona.nombre} · Puesta a cero</title></svelte:head>

<Cabecera titulo={z.zona.nombre} antetitulo="Puesta a cero · {data.hechas} de {data.total} zonas" volver={{ href: '/local/puesta-a-cero', texto: 'Todas las zonas' }} />

{#snippet cabeza(n: number, clave: string, titulo: string, hecho: boolean, nota: string)}
	<button class="flex w-full items-center gap-3 px-4 py-3.5 text-left" onclick={() => alternar(clave)} aria-expanded={abierto === clave}>
		<span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold {hecho ? 'bg-acento text-black' : 'border-2 border-texto-3 text-texto-2'}">{#if hecho}<Check size={17} strokeWidth={3.5} />{:else}{n}{/if}</span>
		<span class="min-w-0 flex-1"><span class="block font-semibold">{titulo}</span>{#if nota}<span class="block truncate text-xs text-texto-3">{nota}</span>{/if}</span>
		<ChevronDown size={18} class="shrink-0 text-texto-3 transition-transform {abierto === clave ? 'rotate-180' : ''}" />
	</button>
{/snippet}

<div class="mx-auto flex max-w-2xl flex-col gap-3 lg:mx-0">
	{#if z.terminada}
		<section class="tarjeta flex flex-col gap-3 p-4">
			<p class="flex items-center gap-2 text-lg font-semibold"><CircleCheck size={22} class="nivel-ok" /> Zona a cero</p>
			{#if data.siguiente}
				<p class="text-sm text-texto-2">Por hoy vale. Si te quedan ganas, la siguiente es {data.siguiente.nombre}.</p>
				<a href="/local/puesta-a-cero/{data.siguiente.codigo}" class="btn btn-acento h-12">Ir a {data.siguiente.nombre} <ArrowRight size={18} /></a>
			{:else}
				<p class="text-sm text-texto-2">Era la última. El local está a cero.</p>
			{/if}
		</section>
	{/if}

	<section class="tarjeta overflow-hidden">
		{@render cabeza(1, 'tirar', 'Tirar lo que sobra', Boolean(z.tirado), '')}
		{#if abierto === 'tirar'}
			<div class="flex flex-col gap-3 border-t border-borde px-4 py-4">
				<ul class="flex list-disc flex-col gap-1 pl-5 text-sm text-texto-2">
					<li>Coge una bolsa grande: cajas, bolsas, restos y botes secos, fuera.</li>
					<li>Lo del ecoparque, junto a la puerta. Un solo viaje al final.</li>
					<li>Si dudas, pegatina roja con la fecha de hoy y sigue.</li>
				</ul>
				{#if z.tirado}
					<button class="btn h-11" onclick={() => paso('tirado', false)}><Undo2 size={16} /> Aún queda por tirar</button>
				{:else}
					<div class="flex items-center justify-between gap-3 rounded-lg bg-superficie-2 px-3 py-2">
						<span class="text-sm">Pegatinas rojas puestas</span>
						<span class="flex items-center gap-1">
							<button class="btn btn-icono h-11 w-11" onclick={() => (pegatinas = Math.max(0, pegatinas - 1))} disabled={!pegatinas} aria-label="Una menos"><Minus size={18} /></button>
							<span class="cifra w-9 text-center text-xl">{pegatinas}</span>
							<button class="btn btn-icono h-11 w-11" onclick={() => pegatinas++} aria-label="Una más"><Plus size={18} /></button>
						</span>
					</div>
					{#if pegatinas}<p class="text-xs text-texto-3">Dentro de dos meses te recuerdo mirarlas: lo que no hayas tocado, fuera.</p>{/if}
					<button class="btn btn-acento h-14 text-base" onclick={(e) => paso('tirado', true, e.currentTarget)}><Check size={20} /> Ya está tirado</button>
				{/if}
			</div>
		{/if}
	</section>

	<section class="tarjeta overflow-hidden">
		{@render cabeza(2, 'reforma', 'Marcar lo que falta de la reforma', Boolean(z.reforma), data.aqui.length ? `${data.aqui.length} ${data.aqui.length === 1 ? 'apuntada' : 'apuntadas'} en esta zona` : '')}
		{#if abierto === 'reforma'}
			<div class="flex flex-col gap-4 border-t border-borde px-4 py-4">
				<p class="text-sm text-texto-2">Un trozo de cinta azul en cada cosa sin acabar, con el número que te dé la app.</p>
				<form onsubmit={apuntar} class="flex gap-2">
					<input bind:value={nueva} class="input h-12 min-w-0 flex-1" placeholder="¿Qué falta aquí?" aria-label="Qué falta aquí" enterkeyhint="done" />
					<button class="btn btn-acento h-12" disabled={!nueva.trim() || apuntando}><Plus size={18} /> Apuntar</button>
				</form>
				{#if data.aqui.length}
					<ul class="flex flex-col gap-2">
						{#each data.aqui as t (t.id)}
							<li class="flex items-center gap-3 rounded-lg bg-superficie-2 p-2.5">
								{#if t.marca}
									<span class="cinta cifra" aria-label="Cinta {t.marca}">{t.marca}</span>
								{:else}
									<button class="cinta cinta-sin" onclick={() => accion(`${base}?/cinta`, { id: t.id })} aria-label="Dar número a «{t.titulo}»">Nº</button>
								{/if}
								<span class="min-w-0 flex-1">
									<span class="block text-sm font-medium">{t.titulo}</span>
									{#if t.detalle}<span class="line-clamp-2 block text-xs text-texto-3">{t.detalle}</span>{/if}
								</span>
								{#if data.fotos[t.id]?.length}
									<img src="/archivos/{data.fotos[t.id][0].clave}?mini" alt="" class="h-11 w-11 shrink-0 rounded-lg bg-foto object-cover" />
								{:else}
									<SubirArchivos entidad="local" entidadId={t.id} camara texto="" clase="btn btn-icono h-11 w-11 shrink-0" />
								{/if}
								<button class="btn btn-icono h-11 w-11 shrink-0" onclick={(e) => cerrador?.cerrar(t, e.currentTarget)} aria-label="«{t.titulo}» ya está hecha"><Check size={18} /></button>
							</li>
						{/each}
					</ul>
				{/if}
				{#if data.sinSitio.length}
					<div>
						<p class="etiqueta mb-2">De la lista de la reforma: ¿alguna está aquí?</p>
						<ul class="lista-filas rounded-lg border border-borde">
							{#each data.sinSitio as t (t.id)}
								<li class="flex items-center gap-2 py-1.5 pr-1.5 pl-3">
									<span class="min-w-0 flex-1 text-sm">{t.titulo}</span>
									<button class="btn h-10 shrink-0 px-3 text-xs" onclick={() => accion(`${base}?/cinta`, { id: t.id })}>Está aquí</button>
									<button class="btn btn-icono h-10 w-10 shrink-0" onclick={(e) => cerrador?.cerrar(t, e.currentTarget)} aria-label="«{t.titulo}» ya está hecha"><Check size={16} /></button>
								</li>
							{/each}
						</ul>
					</div>
				{/if}
				{#if z.reforma}
					<button class="btn h-11" onclick={() => paso('reforma', false)}><Undo2 size={16} /> Aún queda por marcar</button>
				{:else}
					<button class="btn btn-acento h-14 text-base" onclick={(e) => paso('reforma', true, e.currentTarget)}><Check size={20} /> {data.aqui.length ? 'Ya está todo marcado' : 'Aquí no falta nada'}</button>
				{/if}
			</div>
		{/if}
	</section>

	{#if z.sitios.length}
		{@const vistas = z.sitios.length - faltan.length}
		<section class="tarjeta">
			{@render cabeza(3, 'fotos', 'Una foto de cada balda', !faltan.length, `${vistas} de ${z.sitios.length}`)}
			{#if abierto === 'fotos'}
				<div class="flex flex-col gap-4 border-t border-borde px-4 py-4">
					{#if objetivo}
						<div class="sticky top-16 z-10 flex flex-col gap-2 rounded-xl border border-acento/50 bg-superficie p-3 shadow-lg">
							<p class="flex items-baseline gap-2"><span class="font-mono text-lg font-bold">{objetivo.codigo}</span><span class="min-w-0 truncate text-sm text-texto-3 first-letter:uppercase">{objetivo.nombre}</span></p>
							<button class="btn btn-acento h-14 text-base" onclick={() => hacerFoto(objetivo)}><Camera size={22} /> Hacer la foto</button>
							<div class="grid grid-cols-2 gap-2">
								<button class="btn h-11" onclick={() => sinFoto(objetivo, 'vacia')}>Está vacío</button>
								<button class="btn h-11" onclick={() => sinFoto(objetivo, 'saltada')}>No hace falta</button>
							</div>
						</div>
					{/if}
					{#each porMueble as m (m.id)}
						{@const quedan = m.sitios.filter((x) => x.estado === 'falta' && !subiendo.has(x.clave)).length}
						<div>
							<div class="mb-2 flex items-center justify-between gap-2">
								<p class="min-w-0 truncate text-sm font-medium"><span class="font-mono font-bold">{m.codigo}</span> {m.nombre}</p>
								{#if quedan > 1}<button class="shrink-0 py-1 text-xs font-semibold text-acento" onclick={() => accion(`${base}?/resto`, { muebleId: m.id, estado: 'vacia' })}>{quedan === m.sitios.length ? 'Está todo vacío' : 'El resto, vacío'}</button>{/if}
							</div>
							<ul class="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
								{#each m.sitios as x (x.clave)}
									<li>
										<button
											class="relative flex aspect-square w-full flex-col items-center justify-center overflow-hidden rounded-lg border-2 text-center {objetivo?.clave === x.clave ? 'border-acento' : 'border-transparent'} {x.estado === 'falta' ? 'bg-superficie-3' : 'bg-superficie-2 text-texto-3'}"
											onclick={() => (preferido = x.clave)}
											aria-label="{x.codigo}, {x.nombre}"
										>
											{#if subiendo.has(x.clave) || x.foto}
												<img src={subiendo.get(x.clave) ?? `/archivos/${x.foto}?mini`} alt="" class="absolute inset-0 h-full w-full bg-foto object-cover" />
												{#if subiendo.has(x.clave)}<span class="absolute inset-0 flex items-center justify-center bg-black/50 text-white"><LoaderCircle size={22} class="animate-spin" /></span>{/if}
												<span class="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 font-mono text-xs font-bold text-white">{x.nivel ?? m.codigo}</span>
											{:else}
												<span class="font-mono text-lg font-bold">{x.nivel ?? m.codigo}</span>
												<span class="text-[0.68rem]">{x.estado === 'apuntada' ? `${x.cosas} ${x.cosas === 1 ? 'cosa' : 'cosas'}` : ESTADO[x.estado]}</span>
											{/if}
										</button>
									</li>
								{/each}
							</ul>
						</div>
					{/each}
				</div>
			{/if}
		</section>
	{/if}

	{#if z.paso === 'cerrar'}
		<button class="btn btn-acento h-16 text-lg" disabled={subiendo.size > 0} onclick={(e) => accion(`${base}?/terminar`, {}, e.currentTarget)}><CircleCheck size={22} /> Zona terminada</button>
	{:else if z.terminada}
		<button class="btn btn-fantasma h-11 text-texto-3" onclick={() => confirm('¿Empezar otra vez esta zona? Las fotos y lo apuntado se quedan.') && accion(`${base}?/reabrir`, {})}><Undo2 size={16} /> Repetir esta zona</button>
	{/if}
</div>

<input bind:this={camara} type="file" accept="image/*" capture="environment" class="hidden" onchange={alElegir} aria-label="Hacer la foto de la balda" />
<CerrarTarea bind:this={cerrador} />

<style>
	.cinta {
		display: flex;
		width: 2.75rem;
		height: 2.75rem;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		border-radius: 0.25rem;
		background: #2f7fc9;
		color: #fff;
		font-size: 1.35rem;
	}
	.cinta-sin {
		border: 2px dashed #2f7fc9;
		background: transparent;
		color: #4f9be0;
		font-size: 0.9rem;
		font-weight: 700;
	}
</style>

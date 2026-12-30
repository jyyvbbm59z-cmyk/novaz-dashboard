<script lang="ts">
	import { jarvis } from '$lib/jarvis.svelte';
	import { ArrowRight, Check, CircleAlert, Mic, RotateCcw, SendHorizontal, Square, ThumbsDown, Undo2, Volume2, VolumeX } from '@lucide/svelte';
	import { onMount, tick } from 'svelte';

	let { data } = $props();
	let texto = $state('');
	let final = $state<HTMLElement>();
	let sinVoz = $state(false);

	const vehiculo = $derived(data.vehiculosMenu.find((v) => v.propietario !== 'tercero')?.alias ?? data.vehiculosMenu[0]?.alias);
	const puede = (p: (typeof data.permisos)[number]) => data.permisos.includes(p);
	const ejemplos = $derived(
		[
			puede('inventario') && '¿Tenemos cinta de carrocero?',
			puede('inventario') && 'He comprado una batería DeWalt de 5 amperios por 89 euros',
			puede('inventario') && (data.voz ? 'Abro el cajón 3 del C1 y te digo lo que hay' : '¿Dónde guardo los tacos del 6?'),
			puede('vehiculos') && vehiculo && `¿Qué le toca a ${vehiculo}?`,
			puede('vehiculos') && vehiculo && `Apunta que ${vehiculo} tiene el espejo izquierdo roto`,
			'¿Qué hay para hoy?'
		]
			.filter((x): x is string => Boolean(x))
			.slice(0, 4)
	);
	const rotulo = $derived(
		{ quieto: jarvis.dictando ? 'Toca y sigue, o di «ya está»' : jarvis.pendientes.length ? 'Toca y di «vale» o qué cambio' : 'Toca y habla', oyendo: 'Te escucho…', entendiendo: 'Paso tu voz a texto…', pensando: `${jarvis.paso || 'Lo pienso'}…`, hablando: 'Toca para contestar' }[jarvis.estado]
	);

	function mandar(e: SubmitEvent) {
		e.preventDefault();
		const x = texto;
		if (!x.trim() || jarvis.ocupado) return;
		texto = '';
		if (jarvis.estado === 'oyendo') jarvis.cancelar();
		void jarvis.decir(x);
	}
	$effect(() => {
		void [jarvis.mensajes.length, jarvis.estado];
		void tick().then(() => jarvis.mensajes.length && final?.scrollIntoView({ block: 'end', behavior: 'smooth' }));
	});
	onMount(() => {
		// Las voces del aparato llegan un poco después que la página
		const mirar = () => (sinVoz = !data.voz && !jarvis.tieneVoz);
		const t = setTimeout(mirar, 1500);
		globalThis.speechSynthesis?.addEventListener?.('voiceschanged', mirar);
		return () => {
			clearTimeout(t);
			globalThis.speechSynthesis?.removeEventListener?.('voiceschanged', mirar);
			// Fuera de aquí no se queda escuchando
			if (jarvis.estado === 'oyendo') jarvis.cancelar();
		};
	});
</script>

<svelte:head><title>Jarvis · {data.ajustes.nombreTaller}</title></svelte:head>

<div class="mx-auto flex min-h-[calc(100dvh-11rem)] max-w-xl flex-col">
	<header class="mb-4 flex items-center justify-between gap-3">
		<h1 class="titulo-pagina">Jarvis</h1>
		<div class="flex gap-1">
			{#if jarvis.mensajes.length}<button class="btn btn-fantasma text-texto-3" onclick={() => jarvis.olvidar()}><RotateCcw size={16} /> Empezar de nuevo</button>{/if}
			{#if !sinVoz}<button class="btn btn-fantasma btn-icono text-texto-3" onclick={() => jarvis.cambiarMudo()} aria-pressed={jarvis.mudo} aria-label={jarvis.mudo ? 'Que conteste en voz alta' : 'Que conteste solo por escrito'}>
				{#if jarvis.mudo}<VolumeX size={19} />{:else}<Volume2 size={19} />{/if}
			</button>{/if}
		</div>
	</header>

	<div class="flex flex-1 flex-col gap-4" aria-live="polite">
		{#if !jarvis.mensajes.length}
			<div class="my-auto pb-4">
				<p class="mb-4 text-texto-2">Pregúntame por el taller o cuéntame lo que has hecho. Antes de apuntar nada te lo enseño, y tú dices si vale.</p>
				<div class="flex flex-col gap-2">
					{#each ejemplos as x (x)}
						<button class="tarjeta px-4 py-3 text-left text-sm transition hover:border-acento/50 active:scale-[0.99]" onclick={() => jarvis.decir(x)} disabled={jarvis.estado !== 'quieto'}>{x}</button>
					{/each}
				</div>
				{#if data.fallos}<a href="/jarvis/fallos" class="mt-5 inline-flex items-center gap-1.5 text-sm text-texto-3 transition hover:text-texto">Lo que no he sabido hacer ({data.fallos}) <ArrowRight size={14} /></a>{/if}
			</div>
		{/if}
		{#each jarvis.mensajes as m, i (i)}
			{#if m.rol === 'yo'}
				<p class="ml-10 self-end rounded-2xl rounded-br-md bg-superficie-3 px-4 py-2.5 text-[0.95rem]">{m.texto}</p>
			{:else}
				<div class="mr-4 flex flex-col gap-2.5">
					{#if !m.propuestas.length}<p class="text-[1.05rem] leading-relaxed whitespace-pre-line">{m.texto}</p>{/if}
					{#each m.propuestas as p (p.id)}
						<section class="tarjeta p-4 {p.estado === 'esperando' ? 'border-acento/60' : ''} {p.estado === 'cancelada' || p.estado === 'deshecha' ? 'opacity-55' : ''}">
							<h2 class="font-semibold">{p.titulo}</h2>
							{#each p.lineas as l (l)}<p class="mt-1 text-sm text-texto-2">{l}</p>{/each}
							{#if p.error}<p class="mt-2 flex items-start gap-1.5 text-sm text-vencido" role="alert"><CircleAlert size={16} class="mt-0.5 shrink-0" />{p.error}</p>{/if}
							<div class="mt-3 flex items-center gap-2">
								{#if p.estado === 'esperando'}
									<button class="btn btn-acento h-12 flex-1 text-base" disabled={p.ocupada} onclick={() => jarvis.pulsar(p.id, 'ok')}><Check size={19} /> {p.dictado ? 'Ya está, guárdalo' : 'Vale'}</button>
									<button class="btn h-12 px-6 text-base" disabled={p.ocupada} onclick={() => jarvis.pulsar(p.id, 'no')}>No</button>
								{:else if p.estado === 'hecha'}
									<span class="flex items-center gap-1.5 text-sm font-semibold text-ok"><Check size={17} /> Apuntado</span>
									<button class="btn btn-fantasma ml-auto text-texto-3" disabled={p.ocupada} onclick={() => jarvis.pulsar(p.id, 'deshacer')}><Undo2 size={16} /> Deshacer</button>
									{#if p.href}<a class="btn" href={p.href}>Verlo</a>{/if}
								{:else}
									<span class="text-sm text-texto-3">{p.estado === 'deshecha' ? 'Deshecho' : 'No se apunta'}</span>
								{/if}
							</div>
						</section>
					{/each}
					{#if m.enlaces.length}
						<div class="flex flex-wrap gap-2">
							{#each m.enlaces as e (e.href)}<a class="chip h-9 max-w-full px-3.5 text-sm" href={e.href}><span class="truncate">{e.texto}</span><ArrowRight size={14} class="shrink-0" /></a>{/each}
						</div>
					{/if}
					{#if m.aviso}<p class="text-xs text-texto-3">{m.aviso}</p>{/if}
					{#if m.a}
						<button class="-ml-2 flex h-9 w-fit items-center gap-1.5 px-2 text-xs text-texto-3 transition hover:text-texto" disabled={m.mal} onclick={() => jarvis.estaMal(m)}>
							{#if m.mal}<Check size={14} /> Apuntado para corregirlo{:else}<ThumbsDown size={14} /> No es eso{/if}
						</button>
					{/if}
				</div>
			{/if}
		{/each}
		<div bind:this={final} class="h-px scroll-mb-64"></div>
	</div>

	<div class="sticky bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 -mx-4 bg-linear-to-t from-fondo from-75% to-transparent px-4 pt-6 pb-3 lg:bottom-0">
		{#if jarvis.aviso}<p class="mb-3 text-center text-sm text-urgente" role="alert">{jarvis.aviso}</p>{/if}
		<div class="flex flex-col items-center gap-2">
			<button
				class="relative flex h-20 w-20 items-center justify-center rounded-full transition active:scale-95 {jarvis.ocupado ? 'bg-superficie-3 text-texto-2' : 'text-[#111]'}"
				style={jarvis.ocupado ? '' : 'background: var(--acento)'}
				onclick={() => jarvis.micro()}
				aria-label={jarvis.estado === 'oyendo' ? 'Ya está, contesta' : jarvis.ocupado ? 'Cancelar' : 'Hablar con Jarvis'}
			>
				{#if jarvis.estado === 'oyendo'}<span class="absolute inset-0 -z-10 rounded-full bg-acento/30" style="transform: scale({1 + jarvis.nivel * 0.6})"></span>{/if}
				{#if jarvis.estado === 'oyendo' || jarvis.ocupado}<Square size={26} fill="currentColor" />{:else}<Mic size={34} strokeWidth={2} />{/if}
				{#if jarvis.ocupado}<span class="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-acento"></span>{/if}
			</button>
			<p class="h-5 text-sm text-texto-3" role="status">{rotulo}</p>
		</div>
		<form class="mt-2 flex gap-2" onsubmit={mandar}>
			<input class="input" bind:value={texto} placeholder="O escríbemelo" aria-label="Escribe a Jarvis" autocomplete="off" maxlength="1000" enterkeyhint="send" />
			<button class="btn btn-icono h-11 w-11" disabled={!texto.trim() || jarvis.ocupado} aria-label="Enviar"><SendHorizontal size={19} /></button>
		</form>
	</div>
</div>

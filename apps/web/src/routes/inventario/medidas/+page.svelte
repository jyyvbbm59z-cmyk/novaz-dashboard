<script lang="ts">
	// «¿Con qué aflojo un 17?»: qué herramienta cubre cada medida, dónde está, qué huecos hay y qué dinamométrica toca.
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import BotonSitio from '$comp/BotonSitio.svelte';
	import LocalizarHoja from '$comp/LocalizarHoja.svelte';
	import { accion } from '$lib/enviar';
	import { cobertura, CUADRADILLOS, describirMedida, elegirDinamometrica, herramientasPara, leerValores, ROSCAS, SISTEMAS, textoMedida, type SistemaMedida } from '@novaz/core';
	import { ShoppingCart } from '@lucide/svelte';

	let { data } = $props();
	// Llave y vaso van juntos: el tornillo es el mismo
	const GRUPOS: { clave: string; texto: string; sistemas: SistemaMedida[] }[] = [
		{ clave: 'hex', texto: 'Hexagonal', sistemas: ['vaso', 'llave'] },
		{ clave: 'allen', texto: 'Allen', sistemas: ['allen'] },
		{ clave: 'torx', texto: 'Torx', sistemas: ['torx'] },
		{ clave: 'ts', texto: 'Torx 5 puntas', sistemas: ['torx_seguridad'] },
		{ clave: 'etorx', texto: 'Torx hembra', sistemas: ['etorx'] },
		{ clave: 'xzn', texto: 'XZN', sistemas: ['xzn'] },
		{ clave: 'ph', texto: 'Phillips', sistemas: ['ph'] },
		{ clave: 'pz', texto: 'Pozidriv', sistemas: ['pz'] },
		{ clave: 'plana', texto: 'Plana', sistemas: ['plana'] },
		{ clave: 'broca', texto: 'Brocas', sistemas: ['broca'] },
		{ clave: 'filtro', texto: 'Filtro de aceite', sistemas: ['filtro'] },
		{ clave: 'par', texto: 'Par de apriete', sistemas: ['dinamometrica'] }
	];
	const q = page.url.searchParams;
	let clave = $state(GRUPOS.some((g) => g.clave === q.get('s')) ? q.get('s')! : 'hex');
	let v = $state<number | null>(q.get('v') ? Number(q.get('v')) : null);
	let cuad = $state<string | null>(null);
	let respuesta = $state<HTMLElement>();
	let par = $state(q.get('nm') ?? '');
	const grupo = $derived(GRUPOS.find((g) => g.clave === clave)!);
	function guardarUrl() {
		const p = new URLSearchParams({ s: clave, ...(v != null ? { v: String(v) } : {}), ...(clave === 'par' && par ? { nm: par } : {}) });
		goto(`?${p}`, { replaceState: true, noScroll: true, keepFocus: true });
	}
	function elegirGrupo(c: string) {
		clave = c;
		v = null;
		cuad = null;
		guardarUrl();
	}
	function elegir(x: number, c?: string) {
		if (c) clave = c;
		v = x;
		guardarUrl();
		// En el móvil la respuesta queda debajo de los botones
		setTimeout(() => respuesta?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 50);
	}

	// Las medidas que se ofrecen: las habituales y las que tengas aunque sean raras
	const medidas = $derived.by(() => {
		const propias = data.articulos.flatMap((a) => (a.estado === 'baja' ? [] : a.medidas.filter((m) => grupo.sistemas.includes(m.sistema)).flatMap((m) => { const x = leerValores(m.valores); return [...x.sueltas, ...x.tramos.flat()]; })));
		return [...new Set([...grupo.sistemas.flatMap((s) => SISTEMAS[s].habituales), ...propias])].sort((a, b) => a - b);
	});
	const como = (x: number) => herramientasPara(grupo.sistemas, x, data.articulos, cuad).find((c) => c.articulo.estado === 'ok')?.como ?? null;
	const resultado = $derived(v == null ? [] : herramientasPara(grupo.sistemas, v, data.articulos, cuad));
	const buenas = $derived(resultado.filter((r) => r.como !== 'falta'));
	const huecos = $derived(resultado.filter((r) => r.como === 'falta'));
	const rosca = $derived(v == null ? [] : ROSCAS.filter((r) => (clave === 'hex' ? [...r.hex, r.jis].some((x) => x === v) : clave === 'allen' ? r.allen === v : clave === 'broca' ? r.broca === v : false)));

	const nm = $derived(Number(par.replace(',', '.')) || null);
	const llaves = $derived(nm ? elegirDinamometrica(nm, data.articulos) : []);
	const dinas = $derived(data.articulos.filter((a) => a.estado !== 'baja' && a.medidas.some((m) => m.sistema === 'dinamometrica')));
	const tope = $derived(Math.max(1, ...dinas.flatMap((a) => a.medidas.flatMap((m) => (m.sistema === 'dinamometrica' ? leerValores(m.valores).tramos.map((t) => t[1]) : [])))));

	const mapa = $derived(cobertura(data.articulos));
	const apuntadas = $derived(data.articulos.filter((a) => a.medidas.length).length);

	let hLoc = $state(false);
	let locId = $state<number | null>(null);
	const localizado = $derived(data.articulos.find((a) => a.id === locId) ?? null);
	const localizar = (id: number) => ((locId = id), (hLoc = true));
	const nombreFalta = (s: SistemaMedida, x: number, c?: string | null) => `${s === 'vaso' ? 'Vaso' : s === 'llave' ? 'Llave' : SISTEMAS[s].nombre} ${textoMedida(s, x)}${c ? ` de ${c}"` : ''}`;
	const comprar = (texto: string) => accion('/compras?/anadir', { texto }).then((r) => r && import('$lib/avisos.svelte').then((m) => m.avisar(`${texto}: en la lista de la compra`)));
	const n = (x: number) => x.toLocaleString('es-ES', { maximumFractionDigits: 2 });
	const NO_OK: Record<string, string> = { reparar: 'a reparar', prestada: 'prestada', perdida: 'no la encuentras' };
</script>

<svelte:head><title>Medidas · {data.ajustes.nombreTaller}</title></svelte:head>

{#snippet fila(a: (typeof data.articulos)[number], detalle: string, aviso: string | null)}
	<li class="flex items-center">
		<button class="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left hover:bg-superficie-2" onclick={() => goto(`/inventario?ver=${a.id}`)}>
			<span class="min-w-0 flex-1">
				<span class="block text-sm font-medium">{a.nombre}</span>
				<span class="block text-xs text-texto-3">{detalle}</span>
				{#if aviso}<span class="block text-xs nivel-pronto">{aviso}</span>{/if}
				{#if a.estado !== 'ok'}<span class="block text-xs nivel-urgente">{NO_OK[a.estado]}</span>{:else if data.fuera[a.id]}<span class="block text-xs nivel-pronto">fuera, en «{data.fuera[a.id].titulo}»</span>{/if}
			</span>
		</button>
		{#if a.sitio.codigo}<BotonSitio codigo={a.sitio.codigo} nombre={a.nombre} alPulsar={() => localizar(a.id)} />{/if}
	</li>
{/snippet}

{#if !apuntadas}
	<p class="vacio mb-6">Todavía no hay medidas apuntadas. Se ponen en la ficha de cada herramienta, en «Medidas que cubre».</p>
{/if}

<div class="-mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" style="scrollbar-width: none">
	{#each GRUPOS as g (g.clave)}
		<button class="chip h-10 shrink-0 px-3.5 text-sm {clave === g.clave ? 'border-acento bg-acento/10 font-semibold text-texto' : ''}" aria-pressed={clave === g.clave} onclick={() => elegirGrupo(g.clave)}>{g.texto}</button>
	{/each}
</div>

<div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
	{#if clave === 'par'}
		<section class="min-w-0">
			<label class="campo max-w-xs"><span>Par que quieres dar (N·m)</span><input class="input cifra h-14 text-3xl" inputmode="decimal" bind:value={par} onchange={guardarUrl} placeholder="23" /></label>
			<!-- Cada dinamométrica en la misma escala: lo claro es su zona fiable -->
			<ul class="mt-5 flex flex-col gap-3">
				{#each dinas as a (a.id)}
					{@const [min, max] = a.medidas.filter((m) => m.sistema === 'dinamometrica').flatMap((m) => leerValores(m.valores).tramos)[0] ?? [0, 0]}
					{@const fiable = Math.max(min, max * 0.2)}
					<li>
						<div class="mb-1 flex items-baseline justify-between gap-3 text-xs"><span class="truncate font-medium text-texto-2">{a.nombre}</span><span class="shrink-0 font-mono text-texto-3">{n(min)}–{n(max)}</span></div>
						<div class="relative h-3 rounded-full bg-superficie-3">
							<span class="absolute inset-y-0 rounded-full bg-acento/25" style="left: {Math.sqrt(min / tope) * 100}%; right: {100 - Math.sqrt(max / tope) * 100}%"></span>
							<span class="absolute inset-y-0 rounded-full bg-acento" style="left: {Math.sqrt(fiable / tope) * 100}%; right: {100 - Math.sqrt(max / tope) * 100}%"></span>
							{#if nm && nm <= tope}<span class="absolute -inset-y-1 w-0.5 bg-texto" style="left: {Math.sqrt(nm / tope) * 100}%"></span>{/if}
						</div>
					</li>
				{/each}
			</ul>
			<p class="mt-3 text-xs text-texto-3">Apagado, lo que queda por debajo del 20 % de su máximo: ahí la norma ISO 6789 no garantiza la precisión.</p>
		</section>
		<section class="min-w-0">
			{#if nm}
				{#if llaves.length}
					<ul class="tarjeta lista-filas">
						{#each llaves as l, i (l.articulo.id)}{@render fila(l.articulo, `${i === 0 && l.zona === 'bien' ? 'La mejor para este par · ' : ''}${n(l.min)}–${n(l.max)} N·m${l.cuadradillo ? ` · cuadradillo de ${l.cuadradillo}"` : ''}`, l.zona === 'bajo' ? `Llega, pero ${n(nm)} N·m está por debajo del 20 % de su máximo: poco fiable` : null)}{/each}
					</ul>
				{:else}
					<p class="vacio">Ninguna de tus dinamométricas llega a {n(nm)} N·m.</p>
				{/if}
			{:else}<p class="text-sm text-texto-3">Escribe el par y sale con cuál darlo.</p>{/if}
		</section>
	{:else}
		<section class="min-w-0">
			<div class="flex flex-wrap gap-1.5">
				{#each medidas as x (x)}
					{@const c = como(x)}
					<button
						class="flex h-12 min-w-12 items-center justify-center rounded-lg border px-2 font-mono text-base font-bold transition active:scale-95 {v === x ? 'border-acento bg-acento text-black' : c === 'si' ? 'border-borde bg-superficie-3 text-texto' : c === 'tramo' ? 'border-borde bg-superficie-2 text-texto-2' : 'border-dashed border-borde text-texto-3/70'}"
						aria-pressed={v === x}
						aria-label="{textoMedida(grupo.sistemas[0], x)}: {c === 'si' ? 'la tienes' : c === 'tramo' ? 'seguramente la tienes' : 'no la tienes'}"
						onclick={() => elegir(x)}>{textoMedida(grupo.sistemas[0], x).replace(' mm', '')}</button
					>
				{/each}
			</div>
			<p class="mt-2 text-xs text-texto-3">Con borde discontinuo, las que no tienes.</p>
			{#if clave === 'hex'}
				<div class="mt-4 flex flex-wrap items-center gap-1.5 text-xs text-texto-3">
					<span class="mr-1">Vasos de</span>
					{#each [null, ...CUADRADILLOS.slice(0, 3)] as c (c)}<button class="chip h-8 px-3 {cuad === c ? 'border-acento bg-acento/10 text-texto' : ''}" aria-pressed={cuad === c} onclick={() => (cuad = c)}>{c ? `${c}"` : 'cualquiera'}</button>{/each}
				</div>
			{/if}
		</section>

		<section class="min-w-0 scroll-mt-28 scroll-mb-28" bind:this={respuesta} aria-live="polite">
			{#if v == null}
				<p class="mb-3 text-sm text-texto-3">Toca una medida y sale qué herramienta la lleva y dónde está.</p>
			{:else}
				<h2 class="mb-2 text-lg font-semibold">{clave === 'hex' ? `Tornillo de ${textoMedida('vaso', v)}` : textoMedida(grupo.sistemas[0], v)}</h2>
				{#if buenas.length}
					<ul class="tarjeta lista-filas">
						{#each buenas as r, i (`${r.articulo.id}-${i}`)}{@render fila(r.articulo, describirMedida(r.medida), r.como === 'tramo' ? 'Está dentro de su tramo, pero nadie lo ha comprobado' : null)}{/each}
					</ul>
				{:else}
					<p class="vacio">No tienes nada para esta medida.</p>
				{/if}
				{#each huecos as h (h.articulo.id)}<p class="mt-2 text-xs nivel-urgente">{nombreFalta(h.medida.sistema, v!, h.medida.cuadradillo)}: falta en «{h.articulo.nombre}».</p>{/each}
				{#if !buenas.length || huecos.length}
					<button class="btn mt-3 h-10 text-sm" onclick={() => comprar(nombreFalta(huecos[0]?.medida.sistema ?? grupo.sistemas[0], v!, huecos[0]?.medida.cuadradillo ?? cuad))}><ShoppingCart size={15} /> Apuntar en la compra</button>
				{/if}
				{#each rosca as r (r.m)}
					<p class="mt-3 text-xs text-texto-3">Suele ser un tornillo M{r.m}{clave === 'hex' && r.jis === v && !(r.hex as readonly number[]).includes(v) ? ' japonés (JIS)' : ''}.</p>
				{/each}
			{/if}
		</section>
	{/if}
</div>

{#if clave === 'hex' || clave === 'allen' || clave === 'broca'}
	<section class="mt-10">
		<h2 class="mb-1 text-lg font-semibold">Si sabes la rosca</h2>
		<p class="mb-3 text-sm text-texto-3">Cabeza habitual de cada tornillo métrico, y la broca para hacer su rosca a paso normal.</p>
		<div class="overflow-x-auto">
			<table class="tabla w-full max-w-2xl text-sm">
				<thead><tr><th>Rosca</th><th>Europeo</th><th>Japonés</th><th>Allen</th><th>Broca</th></tr></thead>
				<tbody>
					{#each ROSCAS as r (r.m)}
						<tr>
							<td class="font-mono font-bold">M{r.m} × {n(r.paso)}</td>
							<td>{#each r.hex as x, i (x)}{i ? ' o ' : ''}<button class="font-mono text-acento hover:underline" onclick={() => elegir(x, 'hex')}>{x}</button>{/each}</td>
							<td><button class="font-mono text-acento hover:underline" onclick={() => elegir(r.jis, 'hex')}>{r.jis}</button></td>
							<td><button class="font-mono text-acento hover:underline" onclick={() => elegir(r.allen, 'allen')}>{r.allen}</button></td>
							<td><button class="font-mono text-acento hover:underline" onclick={() => elegir(r.broca, 'broca')}>{n(r.broca)}</button></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
{/if}

{#if mapa.length}
	<section class="mt-10">
		<h2 class="mb-1 text-lg font-semibold">Qué cubre el taller</h2>
		<p class="mb-4 text-sm text-texto-3">Cada sistema entre tu medida más pequeña y la más grande. En rojo, lo que falta en medio: tócalo para apuntarlo en la compra. Apagado, lo que el juego debería traer y nadie ha comprobado.</p>
		<ul class="flex flex-col gap-4">
			{#each mapa as m (m.clave)}
				<li class="grid gap-1.5 sm:grid-cols-[13rem_1fr] sm:items-start sm:gap-4">
					<span class="text-sm font-medium sm:pt-1">{m.titulo}{#if !m.huecos.length}{@const dudas = m.celdas.filter((c) => c.estado === 'tramo').length}<span class="block text-xs font-normal {dudas ? 'text-texto-3' : 'nivel-ok'}">{dudas ? `${dudas} por comprobar` : 'completo'}</span>{/if}</span>
					<span class="flex flex-wrap gap-1">
						{#each m.celdas as c (c.v)}
							{#if c.estado === 'si' || c.estado === 'tramo'}
								<span class="flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 font-mono text-xs font-bold {c.estado === 'si' ? 'bg-superficie-3 text-texto' : 'bg-superficie-2 text-texto-3'}" title={c.cuantas > 1 ? `En ${c.cuantas} herramientas` : undefined}>{n(c.v)}{#if c.cuantas > 1}<sup class="ml-0.5 text-[0.6rem] font-normal text-texto-3">{c.cuantas}</sup>{/if}</span>
							{:else}
								<button class="flex h-8 min-w-8 items-center justify-center rounded-md border border-dashed border-vencido/60 px-1.5 font-mono text-xs font-bold nivel-vencido hover:bg-vencido/10" aria-label="Falta {nombreFalta(m.sistema, c.v, m.cuadradillo)}: apuntar en la compra" onclick={() => comprar(nombreFalta(m.sistema, c.v, m.cuadradillo))}>{n(c.v)}</button>
							{/if}
						{/each}
					</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<LocalizarHoja bind:abierta={hLoc} articulo={localizado} articulos={data.articulos} plano={data.plano} alVerFicha={(id) => goto(`/inventario?ver=${id}`)} />

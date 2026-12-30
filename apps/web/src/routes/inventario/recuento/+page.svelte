<script lang="ts">
	import { enhance } from '$app/forms';
	import { enviar } from '$lib/enviar';
	import { diasEntre, fechaLarga } from '@novaz/core';
	import { Check, X } from '@lucide/svelte';

	let { data } = $props();
	const todo = $derived(data.articulos.filter((a) => a.estado !== 'baja'));
	let que = $state<'todo' | 'herramientas' | 'reserva'>('todo');
	const herramientas = $derived(todo.filter((a) => que === 'todo' || (a.tipo === 'herramienta') === (que === 'herramientas')));
	// De lo que se gasta interesa cuánto queda, no solo si está
	let contado = $state<Record<number, string>>({});
	const numero = (t: string) => (t.trim() === '' ? NaN : Number(t.replace(',', '.')));
	const cantidades = $derived(Object.entries(contado).filter(([, v]) => Number.isFinite(numero(v)) && numero(v) >= 0).map(([k, v]) => `${k}:${numero(v)}`).join(','));
	const num = (x: number) => x.toLocaleString('es-ES', { maximumFractionDigits: 3, useGrouping: false });
	// Recorrido mueble a mueble («Z1·E2»); lo que no está en el plano, por su texto
	const grupoDe = (a: (typeof herramientas)[number]) => (a.sitio.codigo ? a.sitio.codigo.split('·').slice(0, 2).join('·') : `~${a.ubicacion ?? 'Sin ubicar'}`);
	const titulo = (k: string, a: (typeof herramientas)[number]) => {
		if (k.startsWith('~')) return k.slice(1);
		const m = data.plano.muebles.find((x) => x.id === a.sitio.muebleId);
		const z = data.plano.zonas.find((x) => x.id === a.sitio.zonaId);
		return `${k} · ${m ? m.nombre : (z?.nombre ?? '')}`;
	};
	let marcas = $state<Record<number, 'esta' | 'falta'>>({});
	const grupos = $derived.by(() => {
		const m = new Map<string, typeof herramientas>();
		for (const a of herramientas) {
			const k = grupoDe(a);
			m.set(k, [...(m.get(k) ?? []), a]);
		}
		return [...m.entries()].sort((a, b) => Number(a[0].startsWith('~')) - Number(b[0].startsWith('~')) || a[0].localeCompare(b[0], 'es'));
	});
	const hechas = $derived(Object.keys(marcas).length + (cantidades ? cantidades.split(',').length : 0));
	const presentes = $derived(Object.entries(marcas).filter(([, v]) => v === 'esta').map(([k]) => k).join(','));
	const faltan = $derived(Object.entries(marcas).filter(([, v]) => v === 'falta').map(([k]) => k).join(','));
	const marcarGrupo = (lista: typeof herramientas) => {
		for (const a of lista) {
			if (a.tipo !== 'herramienta') contado[a.id] ||= num(Math.max(a.cantidad, 0));
			else if (!marcas[a.id]) marcas[a.id] = data.fuera[a.id] ? marcas[a.id] : 'esta';
		}
		marcas = Object.fromEntries(Object.entries(marcas).filter(([, v]) => v));
	};
</script>

<svelte:head><title>Recuento · {data.ajustes.nombreTaller}</title></svelte:head>

<p class="mb-4 max-w-2xl text-sm text-texto-3">
	Recorre el taller mueble a mueble: marca las herramientas que están (✓) o faltan (✗) y escribe cuánto queda de lo que se gasta. Puedes guardar a medias y seguir otro día.
</p>
<div class="mb-5 flex flex-wrap gap-1.5">
	{#each [['todo', 'Todo'], ['herramientas', 'Herramientas'], ['reserva', 'Recambios y consumibles']] as [v, t] (v)}<button class="chip h-9 px-3.5 text-sm {que === v ? 'border-acento bg-acento/10 font-semibold text-texto' : ''}" aria-pressed={que === v} onclick={() => (que = v as typeof que)}>{t}</button>{/each}
</div>

{#if !herramientas.length}
	<div class="vacio">Todavía no hay nada que contar.</div>
{:else}
	<div class="flex flex-col gap-5 pb-24">
		{#each grupos as [ubic, lista] (ubic)}
			<section>
				<div class="mb-2 flex items-center justify-between gap-2">
					<p class="etiqueta">📍 {titulo(ubic, lista[0])} · {lista.length}</p>
					<button class="text-xs font-semibold text-acento" onclick={() => marcarGrupo(lista)}>Todo está aquí</button>
				</div>
				<ul class="tarjeta lista-filas">
					{#each lista as a (a.id)}
						<li class="flex items-center gap-3 px-3 py-2">
							<span class="min-w-0 flex-1">
								<span class="block truncate text-sm font-medium">{a.nombre}{a.cantidad > 1 ? ` ×${a.cantidad}` : ''}</span>
								<span class="text-xs text-texto-3">{a.ultimoRecuento ? `Visto el ${fechaLarga(a.ultimoRecuento)}${diasEntre(a.ultimoRecuento, data.hoy) > 180 ? ' · hace mucho' : ''}` : 'Sin recontar'}{a.estado === 'prestada' ? ` · prestada a ${a.prestadaA ?? '¿?'}` : a.estado === 'perdida' ? ' · no la encontrabas' : ''}{data.fuera[a.id] ? ` · fuera, en «${data.fuera[a.id].titulo}»` : ''}</span>
							</span>
							{#if a.tipo !== 'herramienta'}
								<input class="input h-10 w-20 text-right font-mono" inputmode="decimal" placeholder={num(Math.max(a.cantidad, 0))} bind:value={contado[a.id]} aria-label="Cuánto queda de {a.nombre}" /><span class="w-8 text-xs text-texto-3">{a.unidad}</span>
							{:else}
							<button class="btn btn-icono h-10 w-10 {marcas[a.id] === 'esta' ? 'border-transparent bg-ok text-black' : ''}" onclick={() => (marcas[a.id] = 'esta')} aria-label="Está" aria-pressed={marcas[a.id] === 'esta'}><Check size={18} strokeWidth={3} /></button>
							<button class="btn btn-icono h-10 w-10 {marcas[a.id] === 'falta' ? 'border-transparent bg-vencido text-white' : ''}" onclick={() => (marcas[a.id] = 'falta')} aria-label="Falta" aria-pressed={marcas[a.id] === 'falta'}><X size={18} strokeWidth={3} /></button>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
	<form method="POST" action="/inventario?/recuento" use:enhance={enviar({ alTerminar: () => ((marcas = {}), (contado = {})) })} class="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-40 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-borde bg-superficie-3/95 p-2.5 pl-4 shadow-2xl backdrop-blur lg:bottom-6">
		<input type="hidden" name="presentes" value={presentes} />
		<input type="hidden" name="faltan" value={faltan} />
		<input type="hidden" name="cantidades" value={cantidades} />
		<span class="flex-1 text-sm"><strong>{hechas}</strong> de {herramientas.length}{faltan ? ` · ${faltan.split(',').length} faltan` : ''}</span>
		<button class="btn btn-acento h-10" disabled={!hechas}>Guardar</button>
	</form>
{/if}

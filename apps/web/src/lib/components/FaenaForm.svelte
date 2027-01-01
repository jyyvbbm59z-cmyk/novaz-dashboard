<script lang="ts">
	// Preparar una faena: qué vehículo, qué se le va a hacer y qué más hace falta. De ahí sale la lista de lo que hay que sacar.
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { enviar } from '$lib/enviar';
	import { Clock } from '@lucide/svelte';

	interface Opcion {
		id: number;
		alias: string;
		procedimientos: { id: number; titulo: string; tiempoMin: number | null }[];
		pendientes: { id: number; titulo: string; tipo: string }[];
		revisiones: { planId: number; titulo: string; detalle: string; nivel: string }[];
	}
	let { opciones, hoy, vehiculo = null, procs = [], planes = [], pends = [] }: { opciones: Opcion[]; hoy: string; vehiculo?: number | null; procs?: number[]; planes?: number[]; pends?: number[] } = $props();

	let vehiculoId = $state((() => vehiculo ?? (opciones.length === 1 ? opciones[0].id : null))());
	let procIds = $state((() => [...procs])());
	let planIds = $state((() => [...planes])());
	let pendIds = $state((() => [...pends])());
	let extras = $state('');
	const elegido = $derived(opciones.find((o) => o.id === vehiculoId) ?? null);
	const minutos = $derived(elegido?.procedimientos.filter((p) => procIds.includes(p.id)).reduce((t, p) => t + (p.tiempoMin ?? 0), 0) ?? 0);
	const listo = $derived(procIds.length + planIds.length + pendIds.length > 0 || extras.trim().length > 1);
	const tiempo = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
	function elegir(id: number | null) {
		vehiculoId = id;
		procIds = [];
		planIds = [];
		pendIds = [];
	}
</script>

<form method="POST" action="/faenas?/crear" use:enhance={enviar({ alTerminar: (d) => goto(`/faenas/${d.faenaId}`) })} class="flex flex-col gap-5">
	<input type="hidden" name="vehiculoId" value={vehiculoId ?? ''} />
	{#if opciones.length}
		<div class="campo">
			<span>¿A qué?</span>
			<div class="flex flex-wrap gap-2">
				{#each opciones as o (o.id)}
					<button type="button" class="chip h-10 px-3.5 text-sm {vehiculoId === o.id ? 'border-acento bg-acento/10 font-semibold text-texto' : ''}" aria-pressed={vehiculoId === o.id} onclick={() => elegir(vehiculoId === o.id ? null : o.id)}>{o.alias}</button>
				{/each}
				<button type="button" class="chip h-10 px-3.5 text-sm {vehiculoId == null ? 'border-acento bg-acento/10 font-semibold text-texto' : ''}" aria-pressed={vehiculoId == null} onclick={() => elegir(null)}>Otra cosa</button>
			</div>
		</div>
	{/if}

	{#if elegido}
		{#if elegido.pendientes.length}
			<fieldset class="campo">
				<span>Averías y mejoras pendientes</span>
				<ul class="tarjeta lista-filas">
					{#each elegido.pendientes as p (p.id)}
						<li>
							<label class="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 text-sm hover:bg-superficie-2">
								<input type="checkbox" name="pendIds" value={p.id} bind:group={pendIds} class="h-5 w-5 accent-[var(--acento)]" />
								<span class="min-w-0 flex-1 font-medium">{p.titulo}</span>
								<span class="shrink-0 text-xs text-texto-3">{p.tipo === 'mejora' ? 'mejora' : 'avería'}</span>
							</label>
						</li>
					{/each}
				</ul>
			</fieldset>
		{/if}
		{#if elegido.procedimientos.length}
			<fieldset class="campo">
				<span>Qué vas a hacer</span>
				<ul class="tarjeta lista-filas">
					{#each elegido.procedimientos as p (p.id)}
						<li>
							<label class="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 text-sm hover:bg-superficie-2">
								<input type="checkbox" name="procIds" value={p.id} bind:group={procIds} class="h-5 w-5 accent-[var(--acento)]" />
								<span class="min-w-0 flex-1 font-medium">{p.titulo}</span>
								{#if p.tiempoMin}<span class="shrink-0 text-xs text-texto-3">{tiempo(p.tiempoMin)}</span>{/if}
							</label>
						</li>
					{/each}
				</ul>
			</fieldset>
		{/if}
		{#if elegido.revisiones.length}
			<fieldset class="campo">
				<span>Revisiones (para llevar sus recambios)</span>
				<ul class="tarjeta lista-filas">
					{#each elegido.revisiones as r (r.planId)}
						<li>
							<label class="flex cursor-pointer items-center gap-3 px-3.5 py-2.5 text-sm hover:bg-superficie-2">
								<input type="checkbox" name="planIds" value={r.planId} bind:group={planIds} class="h-5 w-5 accent-[var(--acento)]" />
								<span class="min-w-0 flex-1 font-medium">{r.titulo}</span>
								<span class="shrink-0 text-xs {r.nivel === 'ok' ? 'text-texto-3' : `nivel-${r.nivel}`}">{r.detalle}</span>
							</label>
						</li>
					{/each}
				</ul>
			</fieldset>
		{/if}
		{#if !elegido.procedimientos.length && !elegido.pendientes.length}
			<p class="text-sm text-texto-3">{elegido.alias} aún no tiene procedimientos con sus herramientas. Los apuntas en su <a class="text-acento hover:underline" href="/flota/{elegido.id}?pestana=ficha">ficha</a>; mientras, escribe abajo lo que vas a necesitar.</p>
		{/if}
	{/if}

	<label class="campo">
		<span>{elegido?.procedimientos.length ? 'Y además' : 'Qué necesitas'}</span>
		<textarea name="extras" class="input" rows="3" bind:value={extras} placeholder={'Llave de 13, Torx T30, carraca de 3/8\nGuantes, cinta aislante'}></textarea>
		<span class="text-xs text-texto-3">Con la medida basta: la app busca cuál de tus herramientas la cubre y dónde está.</span>
	</label>
	<label class="campo"><span>¿Qué día?</span><input type="date" name="fecha" class="input h-12" min={hoy} /><span class="text-xs text-texto-3">Sale en la agenda y en el inicio, con lo que te falte por comprar. Lo puedes cambiar luego.</span></label>
	{#if !procIds.length && !planIds.length && !pendIds.length}<label class="campo"><span>Nombre (opcional)</span><input name="titulo" class="input" placeholder="Cambiar la bombilla del faro" /></label>{/if}
	<button class="btn btn-acento h-12" disabled={!listo}>Preparar la lista{#if minutos}<span class="flex items-center gap-1 text-sm font-normal opacity-80"><Clock size={14} /> {tiempo(minutos)}</span>{/if}</button>
</form>

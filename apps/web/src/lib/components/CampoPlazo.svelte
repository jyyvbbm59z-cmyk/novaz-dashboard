<script lang="ts">
	// Hasta qué día: plazos de un toque, o la fecha que sea.
	import { fechaLarga, PLAZOS } from '@novaz/core';

	let { nombre = 'hasta', hoy, valor = $bindable(''), titulo = '¿Hasta cuándo?' }: { nombre?: string; hoy: string; valor?: string; titulo?: string } = $props();
</script>

<div class="campo">
	<span>{titulo}</span>
	<div class="grid grid-cols-4 gap-2">
		{#each PLAZOS as p (p.texto)}
			{@const f = p.fecha(hoy)}
			<button type="button" class="chip h-11 justify-center px-1 text-sm {valor === f ? 'border-acento bg-acento/10 font-semibold text-texto' : ''}" aria-pressed={valor === f} onclick={() => (valor = f)}>{p.texto}</button>
		{/each}
	</div>
	<label class="mt-1 flex items-center gap-3 text-sm text-texto-3"><span class="shrink-0">o el día</span><input type="date" name={nombre} class="input h-11 flex-1" min={hoy} required bind:value={valor} /></label>
	{#if valor}<span class="text-xs text-texto-3">Te lo recuerdo el {fechaLarga(valor)}.</span>{/if}
</div>

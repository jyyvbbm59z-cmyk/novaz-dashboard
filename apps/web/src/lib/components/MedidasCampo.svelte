<script lang="ts">
	// Qué medidas cubre una herramienta: una fila por sistema y cuadradillo. Se envía como JSON en «medidas».
	import { CUADRADILLOS, SISTEMAS, SISTEMAS_MEDIDA, type Medida, type SistemaMedida } from '@novaz/core';
	import { Plus, X } from '@lucide/svelte';

	let { medidas = $bindable([]) }: { medidas?: Medida[] } = $props();
	const CON_CUADRADILLO: SistemaMedida[] = ['vaso', 'dinamometrica', 'cuadradillo', 'allen', 'torx', 'torx_seguridad', 'etorx', 'xzn'];
	const EJEMPLO: Partial<Record<SistemaMedida, string>> = { llave: '8-19; 21; 22', vaso: '8-24', dinamometrica: '20-110', torx: '8-40', broca: '1-10' };
</script>

<div class="campo">
	<span>Medidas que cubre</span>
	<input type="hidden" name="medidas" value={JSON.stringify(medidas)} />
	{#each medidas as m, i (i)}
		<div class="flex flex-col gap-2 rounded-lg border border-borde p-2.5">
			<div class="flex gap-2">
				<select class="input h-10 min-w-0 flex-1 text-sm" bind:value={m.sistema} aria-label="Sistema">{#each SISTEMAS_MEDIDA as s (s)}<option value={s}>{SISTEMAS[s].nombre}</option>{/each}</select>
				{#if CON_CUADRADILLO.includes(m.sistema)}
					<select class="input h-10 w-24 text-sm" value={m.cuadradillo ?? ''} onchange={(e) => (m.cuadradillo = e.currentTarget.value || null)} aria-label="Cuadradillo"><option value="">—</option>{#each CUADRADILLOS as c (c)}<option value={c}>{c}"</option>{/each}</select>
				{/if}
				<button type="button" class="btn btn-fantasma btn-icono h-10 w-10 text-texto-3" aria-label="Quitar esta medida" onclick={() => (medidas = medidas.filter((_, k) => k !== i))}><X size={16} /></button>
			</div>
			{#if m.sistema !== 'cuadradillo'}
				<div class="grid grid-cols-2 gap-2">
					<label class="campo"><span>{m.sistema === 'dinamometrica' ? 'De – a (N·m)' : 'Lleva'}</span><input class="input h-10 font-mono text-sm" bind:value={m.valores} placeholder={EJEMPLO[m.sistema] ?? '3-8'} /></label>
					{#if m.sistema !== 'dinamometrica'}<label class="campo"><span>Le faltan</span><input class="input h-10 font-mono text-sm" value={m.faltan ?? ''} oninput={(e) => (m.faltan = e.currentTarget.value || null)} placeholder="ninguna" /></label>{/if}
				</div>
			{/if}
		</div>
	{/each}
	<button type="button" class="btn h-9 self-start text-sm" onclick={() => (medidas = [...medidas, { sistema: 'vaso', cuadradillo: null, valores: '', faltan: null }])}><Plus size={15} /> {medidas.length ? 'Otra medida' : 'Añadir medidas'}</button>
	{#if medidas.length}<span class="text-xs text-texto-3">Tramos con guion y sueltas con punto y coma: 8-19; 21; 22.</span>{/if}
</div>

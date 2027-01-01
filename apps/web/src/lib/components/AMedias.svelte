<script lang="ts">
	// La tarjeta de «trabajo a medias»: por dónde seguir y si hay algo sin apretar. Se guarda al salir del campo.
	import { accion } from '$lib/enviar';
	import { TriangleAlert } from '@lucide/svelte';

	let { faenaId, falta, noArrancar }: { faenaId: number; falta: string | null; noArrancar: boolean } = $props();
	let texto = $state((() => falta ?? '')());
	let aviso = $state((() => noArrancar)());
	const guardar = () => accion(`/faenas/${faenaId}?/seguir`, { falta: texto, noArrancar: aviso });
</script>

<div class="flex flex-col gap-3">
	<label class="campo">
		<span>¿Qué falta para seguir?</span>
		<textarea class="input" rows="2" bind:value={texto} onchange={guardar} maxlength="200" placeholder="Purgar los frenos. Los tornillos, en la bandeja"></textarea>
	</label>
	<label class="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm font-medium {aviso ? 'border-vencido bg-vencido/10' : 'border-borde'}">
		<input type="checkbox" bind:checked={aviso} onchange={guardar} class="h-5 w-5 shrink-0 accent-[var(--vencido)]" />
		<span class="min-w-0 flex-1">Hay algo sin apretar: no arrancar</span>
		<TriangleAlert size={18} class="shrink-0 {aviso ? 'nivel-vencido' : 'text-texto-3'}" />
	</label>
</div>

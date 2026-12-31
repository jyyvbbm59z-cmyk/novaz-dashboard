<script lang="ts">
	// El código de ubicación de una fila del inventario: tocarlo enseña dónde está. El resto de la fila abre la ficha.
	import { MapPin } from '@lucide/svelte';

	let { codigo, nombre, alPulsar }: { codigo: string; nombre: string; alPulsar: () => void } = $props();
</script>

<!-- Ocupa todo el alto de la fila, para acertar con el dedo -->
<button type="button" class="group flex shrink-0 items-center self-stretch pr-3 pl-1" onclick={alPulsar} aria-label="Dónde está {nombre}: {codigo}" title="Ver dónde está">
	<span class="chip h-8 gap-1 px-2 font-mono text-[0.68rem] font-semibold text-texto-2 sm:gap-1.5 sm:px-2.5 sm:text-xs transition group-hover:border-acento group-hover:text-texto"><MapPin size={13} class="shrink-0" />{codigo}</span>
</button>

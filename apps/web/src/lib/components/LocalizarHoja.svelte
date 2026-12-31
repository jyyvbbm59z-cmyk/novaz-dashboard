<script lang="ts">
	// Tocar la ubicación de algo del inventario: hoja con el vuelo por el taller hasta donde está.
	// Al cerrarla se vuelve a la lista tal cual; «Ver ficha» abre su detalle.
	import Hoja from '$comp/Hoja.svelte';
	import Donde from '$comp/Donde.svelte';
	import type { Contenedor, Mueble, Zona } from '@novaz/core/schema';
	import { FileText } from '@lucide/svelte';

	type Art = { id: number; nombre: string; muebleId: number | null; nivel: number | null; zonaId: number | null; contenedorId: number | null; ubicacion: string | null; portada: string | null; estado?: string | null };
	let {
		abierta = $bindable(false),
		articulo,
		articulos,
		plano,
		alVerFicha
	}: {
		abierta?: boolean;
		articulo: Art | null;
		/** Todo el inventario: para dibujar lo que hay en cada balda del mueble. */
		articulos: Art[];
		plano: { zonas: Zona[]; muebles: Mueble[]; contenedores: Contenedor[] };
		alVerFicha?: (id: number) => void;
	} = $props();

</script>

<Hoja bind:abierta titulo="¿Dónde está?" ancho="max-w-4xl">
	{#if articulo}
		{#key articulo.id}
			<Donde {articulo} {articulos} {plano} />
		{/key}
		{#if alVerFicha}
			{@const id = articulo.id}
			<button class="btn mt-3 h-11 w-full" onclick={() => alVerFicha(id)}><FileText size={16} /> Ver ficha</button>
		{/if}
	{/if}
</Hoja>

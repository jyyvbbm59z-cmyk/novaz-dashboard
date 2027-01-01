<script lang="ts">
	import { page } from '$app/state';
	import Pestanas from '$comp/Pestanas.svelte';
	import { dePaso, revisarInventario } from '@novaz/core';
	let { data, children } = $props();
	const ruta = $derived(page.url.pathname);
	const de = (tipo: boolean) => data.articulos.filter((a) => (a.tipo === 'herramienta') === tipo && (tipo || (!a.paso && a.estado !== 'baja'))).length;
	const urgentes = $derived(revisarInventario(data.articulos, data.controles, data.hoy).urgentes);
	const pasados = $derived(dePaso(data.articulos, data.hoy).filter((x) => x.dias != null && x.dias < 0).length);
	// El recuento cuelga de Control y los muebles y etiquetas, del plano
	const SECCIONES = $derived([
		{ href: '/inventario', texto: 'Herramientas', cuenta: de(true), activa: ruta === '/inventario' },
		{ href: '/inventario/reserva', texto: 'Recambios y consumibles', cuenta: de(false), activa: ruta === '/inventario/reserva' },
		{ href: '/inventario/paso', texto: 'De paso', cuenta: pasados || null, activa: ruta === '/inventario/paso' },
		{ href: '/inventario/medidas', texto: 'Medidas', cuenta: null, activa: ruta === '/inventario/medidas' },
		{ href: '/inventario/plano', texto: 'Plano', cuenta: null, activa: /^\/inventario\/(plano|mueble|etiquetas)/.test(ruta) },
		{ href: '/inventario/control', texto: 'Control', cuenta: urgentes || null, activa: /^\/inventario\/(control|recuento)/.test(ruta) }
	]);
</script>

<!-- En el móvil el nombre ya está en el selector de arriba: el título solo quitaría sitio -->
<p class="etiqueta mb-1 hidden lg:block">Taller</p>
<h1 class="titulo-pagina mb-5 max-lg:sr-only">Inventario</h1>
<Pestanas fija pestanas={SECCIONES} />
<div class="mt-6 min-h-[60dvh]">{@render children()}</div>

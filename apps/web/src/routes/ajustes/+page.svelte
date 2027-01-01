<script lang="ts">
	import { enhance } from '$app/forms';
	import Logo from '$comp/Logo.svelte';
	import SubirArchivos from '$comp/SubirArchivos.svelte';
	import { accion, enviar } from '$lib/enviar';
	import { probarMomento } from '$lib/momentos';
	import { EFECTOS, ETIQUETAS_EVENTO, EVENTOS_MOMENTO, eurosInput, SONIDOS, type Efecto, type Sonido } from '@novaz/core';
	import { page } from '$app/state';
	import { Bot, Download, Play, Send } from '@lucide/svelte';

	let { data } = $props();
	const a = $derived(data.ajustes);

	const PRESETS = ['#ebab00', '#f2a33a', '#ff6b35', '#e5534b', '#e8ff59', '#4cc38a', '#2fb8a6', '#4f8cff', '#9b6dff', '#ecebe8'];
	let acento = $state((() => data.ajustes.acento)());
	$effect(() => {
		document.documentElement.style.setProperty('--acento', acento);
	});

	const ETQ_EFECTO: Record<Efecto, string> = { ninguno: 'Ninguno', pulso: 'Pulso', confeti: 'Confeti', fuegos: 'Fuegos artificiales' };
	const ETQ_SONIDO: Record<Sonido, string> = { ninguno: 'Silencio', clic: 'Clic', campana: 'Campana', llave: 'Carraca', aplausos: 'Aplausos', personalizado: 'Mi sonido…' };

	let logoVersion = $state(0);
	let momentos = $state(structuredClone((() => $state.snapshot(data.ajustes.momentos))()));
</script>

<svelte:head><title>Ajustes · {a.nombreTaller}</title></svelte:head>

<div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
	<!-- Identidad -->
	<form method="POST" action="?/general" use:enhance={enviar({ reset: false })} class="tarjeta flex flex-col gap-4 p-5">
		<h2 class="text-2xl">Identidad</h2>
		<div class="grid grid-cols-2 gap-3">
			<label class="campo"><span>Nombre</span><input name="nombreTaller" class="input" value={a.nombreTaller} required /></label>
			<label class="campo"><span>Lema</span><input name="lema" class="input" value={a.lema} /></label>
		</div>
		<div class="campo">
			<span>Color de acento</span>
			<div class="flex flex-wrap items-center gap-2">
				{#each PRESETS as c (c)}
					<button type="button" class="h-9 w-9 rounded-full border-2 transition {acento === c ? 'scale-110 border-texto' : 'border-transparent'}" style="background:{c}" onclick={() => (acento = c)} aria-label="Color {c}"></button>
				{/each}
				<label class="relative h-9 w-9 cursor-pointer overflow-hidden rounded-full border border-borde" title="Personalizado" style="background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red)">
					<input type="color" bind:value={acento} class="absolute inset-0 opacity-0" />
				</label>
				<input name="acento" bind:value={acento} class="input h-9 w-28 font-mono text-sm" />
			</div>
		</div>
		<fieldset class="campo">
			<span>Logo de la app</span>
			<div class="grid grid-cols-2 gap-2">
				{#each [['novaz', 'Logo de Novaz'], ['texto', 'Tuerca y nombre']] as [v, t] (v)}
					<label class="flex h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-borde bg-superficie-2 p-2 text-xs text-texto-2 has-[:checked]:border-acento has-[:checked]:bg-acento/10">
						<input type="radio" name="logoApp" value={v} checked={a.logoApp === v} class="sr-only" />
						<Logo nombre={a.nombreTaller} compacto marca={v as 'novaz' | 'texto'} />
						{t}
					</label>
				{/each}
			</div>
		</fieldset>
		<label class="campo">
			<span>Tema</span>
			<select name="tema" class="input" value={a.tema}>
				<option value="oscuro">Oscuro</option><option value="claro">Claro</option><option value="sistema">Según el sistema</option>
			</select>
		</label>
		<button class="btn btn-acento w-fit">Guardar</button>
	</form>

	<!-- Avisos -->
	<form method="POST" action="?/avisos" use:enhance={enviar({ reset: false })} class="tarjeta flex flex-col gap-4 p-5">
		<h2 class="text-2xl">Avisos</h2>
		<div class="grid grid-cols-2 gap-3">
			<label class="campo"><span>Urgente a partir de (días)</span><input name="urgenteDias" class="input" inputmode="numeric" value={a.urgenteDias} /></label>
			<label class="campo"><span>Zona horaria</span><input name="zonaHoraria" class="input" value={a.zonaHoraria} /></label>
		</div>
		<p class="text-xs text-texto-3">El chat de Telegram de cada persona va en su ficha de <a href="/ajustes/usuarios" class="text-acento">Usuarios</a> (o en <a href="/perfil" class="text-acento">Mi perfil</a>). El parte le llega a cada uno con solo lo suyo.</p>
		<fieldset class="flex flex-col gap-2">
			<span class="text-sm font-medium">Qué manda el bot <span class="font-normal text-texto-3">(por defecto: cada uno lo cambia en Mi perfil)</span></span>
			{#each [['parte', 'Un informe cada mañana', 'Vencimientos, mantenimiento, taller, finanzas y coste de la flota. Lo que entra en aviso ese día va marcado.'], ['umbrales', 'Solo cuando algo vence', 'Un aviso a 30, 7 y 1 días y el día que vence. Si no pasa nada, silencio.']] as [v, t, d] (v)}
				<label class="flex cursor-pointer items-start gap-3 rounded-lg border border-borde p-3 text-sm has-[:checked]:border-acento has-[:checked]:bg-acento/5">
					<input type="radio" name="modoAvisos" value={v} checked={(v === 'parte') === a.parteDiario} class="mt-0.5 h-4 w-4 accent-[var(--acento)]" />
					<span><span class="font-medium">{t}</span><span class="block text-xs text-texto-3">{d}</span></span>
				</label>
			{/each}
		</fieldset>
		<label class="flex items-center gap-3 text-sm"><input type="checkbox" name="resumenSemanal" checked={a.resumenSemanal} class="h-5 w-5 accent-[var(--acento)]" /> Los lunes, además, cómo van las obras</label>
		<div class="flex flex-wrap gap-2">
			<button class="btn btn-acento">Guardar</button>
			<button class="btn" formaction="?/probarTelegram"><Send size={16} /> {a.parteDiario ? 'Enviarme mi informe de hoy' : 'Probar'}</button>
		</div>
		{#if data.bot}
			<div class="flex flex-col gap-2 rounded-lg border border-borde p-3 text-sm">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<span>
						<span class="font-medium">Bot en las dos direcciones</span>
						<span class="block text-xs text-texto-3">Escríbele, mándale notas de voz o fotos de tickets: te dice lo que ha entendido y lo apunta cuando le das OK.</span>
					</span>
					{#if data.bot.conectado && !data.bot.error}
						<span class="chip shrink-0 nivel-ok">Conectado</span>
					{:else}
						<button class="btn h-9 shrink-0 text-sm" formaction="?/conectarBot"><Bot size={16} /> {data.bot.conectado ? 'Reconectar' : 'Conectar el bot'}</button>
					{/if}
				</div>
				{#if data.bot.otraUrl}<p class="text-xs text-texto-3">Ahora mismo está conectado a otra dirección ({data.bot.otraUrl}).</p>{/if}
				{#if data.bot.error}
					<p class="rounded-md bg-urgente/10 p-2 text-xs text-texto-2">
						Telegram no consigue entregar los mensajes: <span class="font-mono">{data.bot.error}</span>.
						{#if /30[12]|40[13]/.test(data.bot.error)}
							Cloudflare Access le está cerrando la puerta: en Zero Trust → Access → Aplicaciones, añade una aplicación para
							<span class="font-mono">{page.url.host}/api/telegram</span> con una política <strong>Bypass</strong> para «Everyone». La app comprueba el secreto de Telegram y tu chat ID.
						{/if}
					</p>
				{/if}
			</div>
		{/if}
		{#if !data.telegramConfigurado}
			<p class="rounded-lg border border-urgente/40 bg-urgente/10 p-3 text-xs text-texto-2">
				La app no encuentra el token del bot. En Cloudflare → Workers y Pages → <strong>novaz-dashboard</strong> (y también en <strong>novaz-avisos</strong>) →
				Configuración → Variables y secretos → añade <code>TELEGRAM_TOKEN</code> con tipo <strong>Secreto</strong> (no Texto).
			</p>
		{/if}
	</form>

	<!-- Cierre del taller -->
	<form method="POST" action="?/cierre" use:enhance={enviar({ reset: false })} class="tarjeta flex flex-col gap-4 p-5 lg:col-span-2">
		<div>
			<h2 class="text-2xl">Cerrar el taller</h2>
			<p class="text-sm text-texto-3">Lo que sale en <a href="/local/cierre" class="text-acento">Cerrar</a> al irte. Las herramientas fuera y los trabajos a medias salen solos.</p>
		</div>
		<label class="campo"><span>La última mirada, una cosa por línea</span><textarea name="cierreLista" class="input" rows="6" value={a.cierreLista.join('\n')}></textarea></label>
		<label class="campo sm:max-w-xs"><span>La basura sale cada (días)</span><input name="basuraDias" class="input" inputmode="numeric" value={a.basuraDias} /></label>
		<button class="btn btn-acento w-fit">Guardar</button>
	</form>

	<!-- Contabilidad -->
	<form method="POST" action="?/contabilidad" use:enhance={enviar({ reset: false })} class="tarjeta flex flex-col gap-4 p-5 lg:col-span-2">
		<div>
			<h2 class="text-2xl">Contabilidad</h2>
			<p class="text-sm text-texto-3">Cada gasto o ingreso genera su asiento. El IVA y la cuenta salen de la categoría (editable en Categorías).</p>
		</div>
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
			<label class="campo">
				<span>Los gastos se pagan por defecto con</span>
				<select name="pagoPorDefecto" class="input" value={a.pagoPorDefecto}>
					<option value="banco">Banco de la empresa (572)</option>
					<option value="caja">Caja (570)</option>
					<option value="socio">Mi bolsillo: la empresa me lo debe (551)</option>
				</select>
			</label>
			<label class="campo"><span>Impuesto de sociedades (%)</span><input name="tipoImpuestoSociedades" class="input" inputmode="decimal" value={a.tipoImpuestoSociedades} /></label>
		</div>
		<button class="btn btn-acento w-fit">Guardar</button>
	</form>

	<!-- Facturación -->
	<form method="POST" action="?/facturacion" use:enhance={enviar({ reset: false })} class="tarjeta flex flex-col gap-4 p-5 lg:col-span-2">
		<div>
			<h2 class="text-2xl">Facturación</h2>
			<p class="text-sm text-texto-3">Aparece en tus facturas e informes de trabajos.</p>
		</div>
		<div class="flex flex-wrap items-center gap-4 rounded-lg border border-borde bg-superficie-2 p-3">
			<div class="flex h-16 w-40 items-center justify-center rounded-md bg-white p-2">
				{#if a.logoFactura !== 'ninguno'}
					{#key logoVersion}<img src="/ajustes/logo-factura?v={logoVersion}" alt="Logo de las facturas" class="max-h-full max-w-full object-contain" />{/key}
				{:else}<span class="text-xs text-neutral-500">Sin logo</span>{/if}
			</div>
			<div class="flex flex-1 flex-col gap-2">
				<p class="text-sm font-medium">Logo de las facturas</p>
				<div class="flex flex-wrap gap-2">
					<SubirArchivos entidad="ajuste" entidadId={0} acepta="image/png,image/jpeg" comprimir={false} texto="Subir otro" clase="btn h-8 text-xs" alSubir={async (r) => { await accion('?/logo', { valor: r.url.replace('/archivos/', '') }); logoVersion++; }} />
					{#if a.logoFactura !== 'novaz'}<button type="button" class="btn h-8 text-xs" onclick={async () => { await accion('?/logo', { valor: 'novaz' }); logoVersion++; }}>Usar el de Novaz</button>{/if}
					{#if a.logoFactura !== 'ninguno'}<button type="button" class="btn btn-fantasma h-8 text-xs" onclick={async () => { await accion('?/logo', { valor: 'ninguno' }); logoVersion++; }}>Sin logo</button>{/if}
				</div>
				<p class="text-xs text-texto-3">PNG con fondo transparente o JPG. Se ajusta solo al tamaño.</p>
			</div>
		</div>
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
			<label class="campo sm:col-span-2"><span>Nombre o razón social</span><input name="razonSocial" class="input" value={a.fiscal.razonSocial} /></label>
			<label class="campo"><span>NIF</span><input name="nif" class="input font-mono uppercase" value={a.fiscal.nif} /></label>
			<label class="campo sm:col-span-3"><span>Dirección</span><input name="direccion" class="input" value={a.fiscal.direccion} /></label>
			<label class="campo"><span>Email</span><input name="email" type="email" class="input" value={a.fiscal.email} /></label>
			<label class="campo"><span>Teléfono</span><input name="telefono" class="input" value={a.fiscal.telefono} /></label>
			<label class="campo"><span>IBAN (forma de pago)</span><input name="iban" class="input font-mono uppercase" value={a.fiscal.iban} /></label>
			<label class="campo"><span>Serie de facturas</span><input name="serie" class="input font-mono uppercase" value={a.serieFactura} /></label>
			<label class="campo"><span>Tarifa por hora (€)</span><input name="tarifaHora" class="input" inputmode="decimal" value={eurosInput(a.tarifaHoraCent)} /></label>
			<label class="campo sm:col-span-3"><span>Pie de factura</span><input name="pie" class="input" value={a.pieFactura} /></label>
		</div>
		<button class="btn btn-acento w-fit">Guardar</button>
	</form>

	<!-- Momentos -->
	<form method="POST" action="?/momentos" use:enhance={enviar({ reset: false })} class="tarjeta flex flex-col gap-4 p-5 lg:col-span-2">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div>
				<h2 class="text-2xl">Momentos</h2>
				<p class="text-sm text-texto-3">Efectos y sonidos para celebrar lo que se termina. Sí, puede dar palmas.</p>
			</div>
			<label class="flex items-center gap-3 text-sm"><input type="checkbox" name="momentosActivos" checked={a.momentosActivos} class="h-5 w-5 accent-[var(--acento)]" /> Activados</label>
		</div>
		<ul class="lista-filas">
			{#each EVENTOS_MOMENTO as ev (ev)}
				<li class="grid grid-cols-2 items-center gap-2 py-3 sm:grid-cols-[1fr_11rem_11rem_auto]">
					<span class="col-span-2 text-sm font-medium sm:col-span-1">{ETIQUETAS_EVENTO[ev]}</span>
					<select name="{ev}_efecto" class="input h-9 text-sm" bind:value={momentos[ev].efecto}>
						{#each EFECTOS as e (e)}<option value={e}>{ETQ_EFECTO[e]}</option>{/each}
					</select>
					<select name="{ev}_sonido" class="input h-9 text-sm" bind:value={momentos[ev].sonido}>
						{#each SONIDOS as so (so)}<option value={so}>{ETQ_SONIDO[so]}</option>{/each}
					</select>
					<input type="hidden" name="{ev}_url" value={momentos[ev].sonidoUrl ?? ''} />
					<span class="col-span-2 flex items-center gap-2 sm:col-span-1">
						{#if momentos[ev].sonido === 'personalizado'}
							<SubirArchivos entidad="ajuste" entidadId={0} acepta="audio/*" texto={momentos[ev].sonidoUrl ? 'Cambiar' : 'Subir audio'} clase="btn h-9 text-xs" alSubir={(r) => (momentos[ev].sonidoUrl = r.url)} />
						{/if}
						<button type="button" class="btn btn-icono h-9 w-9" onclick={(e) => probarMomento(momentos[ev], e.currentTarget)} aria-label="Probar"><Play size={15} /></button>
					</span>
				</li>
			{/each}
		</ul>
		<button class="btn btn-acento w-fit">Guardar momentos</button>
	</form>

	<!-- Datos -->
	<section class="tarjeta flex flex-col gap-3 p-5 lg:col-span-2">
		<h2 class="text-2xl">Tus datos</h2>
		<p class="text-sm text-texto-3">Copia completa de la base de datos en JSON. Además, el worker de avisos guarda una copia semanal en R2.</p>
		<a href="/api/exportar" class="btn w-fit" download><Download size={16} /> Exportar todo (JSON)</a>
	</section>
</div>

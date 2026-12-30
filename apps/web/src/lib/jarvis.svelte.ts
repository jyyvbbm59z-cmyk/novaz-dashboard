// La conversación con Jarvis en este aparato: oye, pregunta al servidor, habla y espera el «vale».
// Vive fuera de la página para que siga ahí al ir a mirar algo y volver.
import { goto, invalidateAll } from '$app/navigation';
import { esQueja, leerRespuesta } from '@novaz/core';

export interface PropuestaVista {
	id: number;
	titulo: string;
	lineas: string[];
	dictado?: boolean;
	estado: 'esperando' | 'hecha' | 'cancelada' | 'deshecha';
	href?: string;
	error?: string;
	ocupada?: boolean;
}
export interface Mensaje {
	rol: 'yo' | 'jarvis';
	texto: string;
	propuestas: PropuestaVista[];
	enlaces: { texto: string; href: string }[];
	aviso?: string;
	/** Lo que se dijo para que contestara esto, por si está mal. */
	a?: string;
	mal?: boolean;
}
type Evento =
	| { t: 'paso'; texto: string }
	| { t: 'propuesta'; propuesta: { id: number; titulo: string; lineas: string[]; dictado?: boolean }; sustituye: number[] }
	| { t: 'enlace'; texto: string; href: string }
	| { t: 'fin'; texto: string; voz: string; aviso?: string };

const SILENCIO_MS = 1400; // callado este rato, da la frase por acabada
const SIN_HABLAR_MS = 7000; // si no dices nada, deja de escuchar
// Dictando se va más despacio: sacar algo de la caja, mirarlo, decirlo
const SILENCIO_DICTADO_MS = 2600;
const SIN_HABLAR_DICTADO_MS = 20_000;
const MAX_MS = 60_000;
const CLAVE_MUDO = 'jarvis-mudo';

class Jarvis {
	mensajes = $state<Mensaje[]>([]);
	estado = $state<'quieto' | 'oyendo' | 'entendiendo' | 'pensando' | 'hablando'>('quieto');
	paso = $state('');
	nivel = $state(0);
	aviso = $state('');
	mudo = $state(typeof localStorage !== 'undefined' && localStorage.getItem(CLAVE_MUDO) === '1');
	#turno = 0; // cada cosa nueva invalida lo que estuviera a medias
	#parar: (() => void) | null = null;
	#corte: AbortController | null = null;
	#corteVoz: AbortController | null = null;
	#sonando: AudioBufferSourceNode | null = null;
	#sinVozHasta = 0;

	get ocupado() {
		return this.estado === 'entendiendo' || this.estado === 'pensando';
	}
	/** Lo último que ha propuesto y espera respuesta. */
	get pendientes() {
		const ultimo = this.mensajes.findLast((m) => m.rol === 'jarvis');
		return ultimo?.propuestas.filter((p) => p.estado === 'esperando') ?? [];
	}

	/** Con una caja abierta, apuntando lo que dice. */
	get dictando() {
		return this.pendientes.some((p) => p.dictado);
	}

	/** El botón del micrófono: empieza, termina de escuchar o manda callar. */
	micro() {
		this.aviso = '';
		if (this.estado === 'oyendo') return this.#parar?.();
		if (this.estado === 'hablando') this.callar();
		if (this.ocupado) return this.cancelar();
		void this.escuchar();
	}
	/** Desde cualquier página: se abre y ya está escuchando. */
	abrir() {
		void goto('/jarvis');
		if (this.estado === 'quieto' || this.estado === 'hablando') this.micro();
	}
	cancelar() {
		this.#turno++;
		this.#corte?.abort();
		this.#parar?.();
		this.callar();
		this.estado = 'quieto';
		this.paso = '';
	}
	olvidar() {
		this.cancelar();
		this.mensajes = [];
		this.aviso = '';
	}
	cambiarMudo() {
		this.mudo = !this.mudo;
		localStorage.setItem(CLAVE_MUDO, this.mudo ? '1' : '0');
		if (this.mudo) this.callar();
	}

	// ─── Oír ───────────────────────────────────────────────────────────────────
	async escuchar(seguido = false) {
		const turno = ++this.#turno;
		desbloquearVoz();
		if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
			this.aviso = 'Este navegador no deja usar el micrófono. Escríbemelo.';
			return;
		}
		let flujo: MediaStream;
		try {
			flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
		} catch (e) {
			this.aviso = (e as Error).name === 'NotAllowedError' ? 'No tengo permiso para usar el micrófono. Dámelo en los ajustes del navegador, o escríbemelo.' : 'No encuentro ningún micrófono. Escríbemelo.';
			return;
		}
		const soltar = () => flujo.getTracks().forEach((x) => x.stop());
		if (turno !== this.#turno) return soltar();

		const ctx = new AudioContext();
		void ctx.resume();
		const an = ctx.createAnalyser();
		an.fftSize = 1024;
		ctx.createMediaStreamSource(flujo).connect(an);
		const tipo = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((x) => MediaRecorder.isTypeSupported(x));
		const grab = new MediaRecorder(flujo, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 32_000 });
		const trozos: Blob[] = [];
		grab.ondataavailable = (e) => e.data.size && trozos.push(e.data);
		pitido(ctx, 880);
		grab.start(250);
		this.estado = 'oyendo';
		navigator.vibrate?.(20);

		// ¿Está hablando? Se compara con el ruido de fondo, que en un taller nunca es cero
		const muestras = new Float32Array(an.fftSize);
		const empezo = performance.now();
		let fondo = 0.01;
		let hablo = false;
		let seguidas = 0;
		let ultimaVoz = empezo;
		let acabado = false;
		const acabar = () => {
			if (acabado) return;
			acabado = true;
			clearInterval(reloj);
			this.#parar = null;
			this.nivel = 0;
			if (grab.state !== 'inactive') grab.stop();
		};
		let aMano = false;
		const silencio = this.dictando ? SILENCIO_DICTADO_MS : SILENCIO_MS;
		const espera = this.dictando ? SIN_HABLAR_DICTADO_MS : seguido ? SIN_HABLAR_MS : SIN_HABLAR_MS + 2000;
		this.#parar = () => {
			aMano = true;
			acabar();
		};
		const reloj = setInterval(() => {
			an.getFloatTimeDomainData(muestras);
			const v = Math.sqrt(muestras.reduce((t, x) => t + x * x, 0) / muestras.length);
			const ahora = performance.now();
			this.nivel = Math.min(1, v * 9);
			// El pitido de empezar no cuenta
			if (ahora - empezo < 250) return;
			const voz = v > Math.max(0.012, fondo * 2.2);
			// El fondo baja deprisa y sube despacio (un compresor que arranca)
			if (!voz) fondo = v < fondo ? v : fondo * 0.95 + v * 0.05;
			else fondo = Math.min(fondo * 1.004, 0.08);
			seguidas = voz ? seguidas + 1 : 0;
			if (seguidas >= 3) hablo = true;
			if (voz) ultimaVoz = ahora;
			if ((hablo && ahora - ultimaVoz > silencio) || (!hablo && ahora - empezo > espera) || ahora - empezo > MAX_MS) acabar();
		}, 50);

		await new Promise<void>((ok) => (grab.onstop = () => ok()));
		pitido(ctx, 587);
		soltar();
		setTimeout(() => void ctx.close(), 300);
		if (turno !== this.#turno) return;
		if (!hablo && !aMano) {
			this.estado = 'quieto';
			if (!seguido) this.aviso = 'No te he oído. Toca y habla cerca del micrófono.';
			return;
		}
		this.estado = 'entendiendo';
		const corte = (this.#corte = new AbortController());
		try {
			const r = await fetch('/api/jarvis/oir', { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: new Blob(trozos, { type: grab.mimeType }), signal: corte.signal });
			const d = (await r.json().catch(() => ({}))) as { texto?: string; message?: string };
			if (turno !== this.#turno) return;
			if (!r.ok || !d.texto) {
				this.estado = 'quieto';
				this.aviso = d.message ?? 'No te he entendido. Prueba otra vez.';
				if (r.ok) this.#fallo('no_oido', '(no se ha entendido el audio)', '');
				return;
			}
			await this.decir(d.texto, true);
		} catch {
			if (turno !== this.#turno) return;
			this.estado = 'quieto';
			this.aviso = 'Sin conexión. Prueba otra vez.';
		}
	}

	// ─── Preguntar ─────────────────────────────────────────────────────────────
	async decir(texto: string, hablado = false) {
		texto = texto.trim();
		if (!texto) return;
		desbloquearVoz();
		const turno = ++this.#turno;
		this.callar();
		this.aviso = '';
		const pendientes = this.pendientes.map((p) => p.id);
		const dictando = this.dictando;
		const respuesta = leerRespuesta(texto, dictando);
		const historial = this.mensajes.slice(-8).map((m) => ({ rol: m.rol, texto: m.texto + (m.propuestas.some((p) => p.estado === 'hecha') ? ' (Dijo que sí y ya está apuntado)' : m.propuestas.some((p) => p.estado === 'cancelada') ? ' (Dijo que no)' : '') }));
		this.mensajes.push({ rol: 'yo', texto, propuestas: [], enlaces: [] });

		if (esQueja(texto) && texto.length < 80) {
			const malo = this.mensajes.findLast((m) => m.rol === 'jarvis' && m.a);
			if (malo) {
				for (const id of pendientes) await this.resolver(id, 'no');
				await this.estaMal(malo, texto);
				if (turno !== this.#turno) return;
				return this.#contestar('Lo apunto para corregirlo. Dímelo de otra forma.', false);
			}
		}
		if (respuesta && respuesta !== 'deshacer' && pendientes.length) {
			this.estado = 'pensando';
			this.paso = respuesta === 'si' ? 'Lo apunto' : '';
			const fallos: string[] = [];
			for (const id of pendientes) {
				const error = await this.resolver(id, respuesta === 'si' ? 'ok' : 'no');
				if (error) fallos.push(error);
			}
			if (turno !== this.#turno) return;
			return this.#contestar(fallos.length ? `No he podido: ${fallos.join('. ')}` : respuesta === 'no' ? 'Vale, no apunto nada.' : dictando ? 'Guardado. ¿Lo ordenamos? Di «dime dónde va cada cosa».' : 'Hecho.', hablado && dictando && respuesta === 'si' && !fallos.length);
		}
		if (respuesta === 'deshacer') {
			const ultima = this.mensajes.flatMap((m) => m.propuestas).findLast((p) => p.estado === 'hecha');
			if (ultima) {
				this.estado = 'pensando';
				this.paso = 'Lo deshago';
				const error = await this.resolver(ultima.id, 'deshacer');
				if (turno !== this.#turno) return;
				return this.#contestar(error ?? `Deshecho: ${ultima.titulo.replace(/ · /g, ', ')}.`, false);
			}
			return this.#contestar('No hay nada que deshacer en esta conversación.', false);
		}

		this.estado = 'pensando';
		this.paso = 'Lo pienso';
		const m: Mensaje = { rol: 'jarvis', texto: '', propuestas: [], enlaces: [], a: texto };
		const corte = (this.#corte = new AbortController());
		try {
			const r = await fetch('/api/jarvis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texto, historial, pendientes }), signal: corte.signal });
			if (!r.ok || !r.body) throw new Error();
			let resto = '';
			let voz = '';
			const lector = r.body.pipeThrough(new TextDecoderStream()).getReader();
			for (;;) {
				const { value, done } = await lector.read();
				if (done) break;
				if (turno !== this.#turno) return;
				const lineas = (resto + value).split('\n');
				resto = lineas.pop() ?? '';
				for (const l of lineas) {
					const e = JSON.parse(l) as Evento;
					if (e.t === 'paso') this.paso = e.texto;
					else if (e.t === 'enlace') {
						if (!m.enlaces.some((x) => x.href === e.href)) m.enlaces.push({ texto: e.texto, href: e.href });
					} else if (e.t === 'propuesta') {
						for (const x of this.mensajes) for (const p of x.propuestas) if (e.sustituye.includes(p.id)) p.estado = 'cancelada';
						// La lista que se va dictando es siempre la misma: baja al último mensaje
						for (const x of this.mensajes) x.propuestas = x.propuestas.filter((p) => p.id !== e.propuesta.id);
						m.propuestas.push({ ...e.propuesta, estado: 'esperando' });
					} else {
						m.texto = e.texto;
						m.aviso = e.aviso;
						voz = e.voz;
					}
				}
			}
			if (turno !== this.#turno) return;
			if (!m.texto) throw new Error();
			m.enlaces = m.enlaces.slice(0, 2);
			this.mensajes.push(m);
			this.#hablar(voz, hablado && /\?\s*$/.test(m.texto));
		} catch {
			if (turno !== this.#turno) return;
			this.#contestar('No he podido contestar: parece que no hay conexión. No he apuntado nada.', false);
		}
	}
	#contestar(texto: string, seguir: boolean) {
		this.mensajes.push({ rol: 'jarvis', texto, propuestas: [], enlaces: [] });
		this.#hablar(texto, seguir);
	}

	/** No era eso: queda guardado para la próxima revisión. */
	async estaMal(m: Mensaje, nota = '') {
		if (m.mal) return;
		m.mal = true;
		if (!(await this.#fallo('mal', m.a ?? '', [m.texto, ...m.propuestas.map((p) => `[${p.titulo}: ${p.lineas.join('; ')}]`)].join(' '), nota))) m.mal = false;
	}
	async #fallo(motivo: 'mal' | 'no_oido', dicho: string, respuesta: string, nota = '') {
		const r = await fetch('/api/jarvis/fallo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ motivo, dicho, respuesta, nota }) }).catch(() => null);
		return r?.ok ?? false;
	}

	/** El visto bueno (botón o voz). Devuelve el error, si lo hay. */
	async resolver(id: number, que: 'ok' | 'no' | 'deshacer'): Promise<string | null> {
		const p = this.mensajes.flatMap((m) => m.propuestas).find((x) => x.id === id);
		if (!p || p.ocupada) return null;
		p.ocupada = true;
		p.error = undefined;
		try {
			const r = await fetch('/api/jarvis/decidir', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, que }) });
			const d = (await r.json()) as { estado: PropuestaVista['estado']; href?: string; error?: string; message?: string };
			if (!r.ok) throw new Error(d.message);
			p.estado = d.estado;
			p.href = d.href ?? p.href;
			p.error = d.error;
			if (!d.error && que !== 'no') void invalidateAll();
			return d.error ?? null;
		} catch (e) {
			p.error = (e as Error).message || 'Sin conexión: no sé si ha llegado. Míralo antes de repetirlo.';
			return p.error;
		} finally {
			p.ocupada = false;
		}
	}
	/** Pulsar el botón: si estaba escuchando o hablando, ya tiene la respuesta. */
	pulsar(id: number, que: 'ok' | 'no' | 'deshacer') {
		if (this.estado === 'oyendo' || this.estado === 'hablando') this.cancelar();
		void this.resolver(id, que);
	}

	// ─── Hablar ────────────────────────────────────────────────────────────────
	#hablar(voz: string, seguir: boolean) {
		const turno = this.#turno;
		this.paso = '';
		const luego = () => {
			if (turno !== this.#turno) return;
			this.estado = 'quieto';
			if (seguir) void this.escuchar(true);
		};
		if (this.mudo || !voz) return luego();
		this.estado = 'hablando';
		void this.#conSuVoz(voz, turno, luego).then((sono) => {
			if (!sono && turno === this.#turno && this.estado === 'hablando') this.#conLaDelAparato(voz, luego);
		});
	}
	/** La voz de Jarvis, que la pone el servidor de casa. false: no la hay, que hable el aparato. */
	async #conSuVoz(voz: string, turno: number, luego: () => void): Promise<boolean> {
		const ctx = altavoz();
		if (!ctx || Date.now() < this.#sinVozHasta) return false;
		const corte = (this.#corteVoz = new AbortController());
		const vale = () => turno === this.#turno && this.estado === 'hablando' && !corte.signal.aborted;
		const traer = async (x: string) => {
			let audio = dichas.get(x);
			if (!audio) {
				const r = await fetch('/api/jarvis/voz', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texto: x }), signal: corte.signal });
				if (!r.ok) throw new Error();
				audio = await ctx.decodeAudioData(await r.arrayBuffer());
				// «Hecho.» y compañía se repiten todo el rato
				if (x.length < 90 && dichas.size < 60) dichas.set(x, audio);
			}
			return audio;
		};
		// Frase a frase: empieza con la primera mientras se prepara la siguiente
		const frases = porFrases(voz);
		let sono = false;
		try {
			let siguiente = traer(frases[0]);
			for (let k = 0; k < frases.length; k++) {
				const audio = await siguiente;
				if (!vale()) return true;
				if (k + 1 < frases.length) {
					siguiente = traer(frases[k + 1]);
					siguiente.catch(() => {}); // si falla, se ve al llegar a ella
				}
				if (!sono) {
					// Sin un toque antes, el navegador no deja sonar nada
					await Promise.race([ctx.resume(), new Promise((ok) => setTimeout(ok, 400))]);
					if (ctx.state !== 'running') return false;
					if (!vale()) return true;
				}
				const f = ctx.createBufferSource();
				f.buffer = audio;
				f.connect(ctx.destination);
				this.#sonando = f;
				sono = true;
				await new Promise<void>((ok) => {
					f.onended = () => ok();
					f.start();
				});
				if (!vale()) return true;
			}
		} catch {
			if (corte.signal.aborted) return true;
			// No insistir en cada frase si en casa no hay voz
			this.#sinVozHasta = Date.now() + 60_000;
			// A medias no se repite desde el principio con otra voz: lo que falta está escrito
			if (!sono) return false;
		}
		this.#sonando = null;
		if (vale()) luego();
		return true;
	}
	#conLaDelAparato(voz: string, luego: () => void) {
		const quien = vozEspanola();
		if (!quien) return luego();
		const u = new SpeechSynthesisUtterance(voz);
		u.voice = quien;
		u.lang = quien.lang;
		u.rate = 1.08;
		let vigia: ReturnType<typeof setTimeout>;
		const una = () => {
			clearTimeout(vigia);
			u.onend = u.onerror = null;
			luego();
		};
		u.onend = una;
		u.onerror = una;
		// Hay navegadores que a veces no avisan de que han terminado
		vigia = setTimeout(una, 4000 + voz.length * 110);
		speechSynthesis.speak(u);
	}
	callar() {
		this.#corteVoz?.abort();
		const f = this.#sonando;
		this.#sonando = null;
		f?.stop();
		if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
		if (this.estado === 'hablando') this.estado = 'quieto';
	}
	get tieneVoz() {
		return vozEspanola() !== null;
	}
}

/** Una voz española del propio aparato. Las que hablan por internet mandan fuera lo que dicen: esas no. */
function vozEspanola(): SpeechSynthesisVoice | null {
	if (typeof speechSynthesis === 'undefined') return null;
	const es = speechSynthesis.getVoices().filter((v) => v.localService && /^es\b/i.test(v.lang));
	return es.find((v) => /^es[-_]ES/i.test(v.lang)) ?? es[0] ?? null;
}
const dichas = new Map<string, AudioBuffer>();
let salida: AudioContext | null = null;
/** Parte lo que va a decir en frases; las muy cortas van con la siguiente, que sueltas suenan a tirones. */
function porFrases(x: string): string[] {
	const r: string[] = [];
	for (const f of x.split(/(?<=[.?!:;])\s+/)) {
		if (r.length && r[r.length - 1].length < 25) r[r.length - 1] += ` ${f}`;
		else r.push(f);
	}
	return r;
}
/** Uno para siempre: en iPhone, el que se despierta con un toque sigue pudiendo sonar después. */
function altavoz(): AudioContext | null {
	if (typeof AudioContext === 'undefined') return null;
	return (salida ??= new AudioContext());
}
let desbloqueada = false;
/** En iPhone la voz solo suena si la primera vez sale de un toque. */
function desbloquearVoz() {
	void altavoz()?.resume();
	if (desbloqueada || typeof speechSynthesis === 'undefined') return;
	desbloqueada = true;
	const u = new SpeechSynthesisUtterance(' ');
	u.volume = 0;
	speechSynthesis.speak(u);
}
function pitido(ctx: AudioContext, hz: number) {
	const o = ctx.createOscillator();
	const g = ctx.createGain();
	o.frequency.value = hz;
	g.gain.setValueAtTime(0.06, ctx.currentTime);
	g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
	o.connect(g).connect(ctx.destination);
	o.start();
	o.stop(ctx.currentTime + 0.15);
}

export const jarvis = new Jarvis();

// El taller en 3D: se mira entero o se vuela por él hasta el cajón donde está lo que se busca.
// El vuelo sigue la misma ruta que haría uno andando (rodea muebles, entra por las puertas y sube la escalera).
import { conRejilla, frenteDe, frenteDeMueble, huella, ordenLetra, plantaDe, PLANO_LOCAL as P, rejillaBalda, REJILLA, rutaPorParadas, suavizarRuta, VISTA_PLANO, type PtRuta } from '@novaz/core';
import type { Contenedor, Mueble, Zona } from '@novaz/core/schema';
import {
	AdditiveBlending,
	Box3,
	BoxGeometry,
	BufferAttribute,
	BufferGeometry,
	CanvasTexture,
	Color,
	CylinderGeometry,
	DoubleSide,
	EdgesGeometry,
	Fog,
	Group,
	HalfFloatType,
	InstancedMesh,
	LineBasicMaterial,
	LineSegments,
	Material,
	Mesh,
	MeshBasicMaterial,
	Matrix4,
	MeshStandardMaterial,
	AgXToneMapping,
	Object3D,
	PerspectiveCamera,
	PlaneGeometry,
	PMREMGenerator,
	Points,
	PointsMaterial,
	Raycaster,
	RepeatWrapping,
	Scene,
	Shape,
	ShapeGeometry,
	Sprite,
	SpriteMaterial,
	SRGBColorSpace,
	Texture,
	TextureLoader,
	Vector2,
	Vector3,
	WebGLRenderer,
	WebGLRenderTarget,
	LinearMipmapLinearFilter
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Horno, repartir, type Zona3 } from './horno';
import { alfombra, altillo, escalera, objetos, paredes, persiana, pilares, suelo, techo, texturaHalo } from './local';
import { comunes, superficie, texturas } from './materiales';
import { muebleAbrible, mueblePlegado, ranuras, type MuebleAbrible, type Ranura } from './muebles';
import { Lote } from './piezas';

export interface Cosa {
	id: number;
	nombre: string;
	muebleId: number | null;
	nivel: number | null;
	contenedorId: number | null;
	zonaId?: number | null;
	/** Clave de su foto. */
	portada: string | null;
}
export type FaseVuelo = 'maqueta' | 'vuelo' | 'llegada' | 'abierto';
export interface Datos {
	zonas: Zona[];
	muebles: Mueble[];
	contenedores: Contenedor[];
	cosas: Cosa[];
}

const COTA = P.altillo.cota;
const suave = (k: number) => k * k * (3 - 2 * k);
const salida = (k: number) => 1 - (1 - k) ** 3;
const rebote = (k: number) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
const mezcla = (a: number, b: number, k: number) => a + (b - a) * k;
const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Textura de un solo uso: se libera con su objeto (las fotos y los halos se comparten). */
function propia(c: HTMLCanvasElement) {
	const t = new CanvasTexture(c);
	t.colorSpace = SRGBColorSpace;
	t.userData.propio = true;
	return t;
}

/** Una curva por la que se anda a velocidad constante. */
class Camino {
	private acum = [0];
	readonly largo: number;
	constructor(readonly pts: Vector3[]) {
		for (let i = 1; i < pts.length; i++) this.acum.push(this.acum[i - 1] + pts[i].distanceTo(pts[i - 1]));
		this.largo = this.acum[this.acum.length - 1] || 0.001;
	}
	en(metros: number, out = new Vector3()): Vector3 {
		const m = limitar(metros, 0, this.largo);
		let a = 0;
		let b = this.acum.length - 1;
		while (b - a > 1) {
			const c = (a + b) >> 1;
			if (this.acum[c] <= m) a = c;
			else b = c;
		}
		return out.lerpVectors(this.pts[a], this.pts[b] ?? this.pts[a], (m - this.acum[a]) / (this.acum[b] - this.acum[a] || 1));
	}
}

export class Taller {
	private r: WebGLRenderer;
	private escena = new Scene();
	private cam = new PerspectiveCamera(45, 1, 0.05, 90);
	private control: OrbitControls;
	private marco = 0;
	private vivo = true;
	private ultimo = 0;
	private pendiente = true;
	/** Mientras haya algo en marcha se dibuja sin parar. */
	private continuo = 0;
	private turno = 0;
	private limpiar: (() => void)[] = [];

	// Las superficies, por capas: se apagan y se quitan enteras
	private acento = new Color();
	private com = comunes(this.acento);
	private uHorno: { value: Texture | null } = { value: null };
	private sup = (cortable = true) => superficie(this.com, { cortable, horno: this.uHorno });
	private mat = {
		suelo: superficie(this.com, { cortable: false, espejo: true, horno: this.uHorno }),
		bajo: this.sup(),
		alto: this.sup(),
		techo: this.sup(),
		altillo: this.sup(),
		baranda: this.sup(),
		cosas0: this.sup(),
		cosas1: this.sup(),
		muebles0: this.sup(),
		muebles1: this.sup(),
		persiana: this.sup()
	};
	/** El mueble buscado en la maqueta. */
	private matSenalado = this.sup();
	/** El que se abre: con su propio mapa de luz. */
	private matAbierto = superficie(this.com, { cortable: false });
	private vidrio = new MeshStandardMaterial({ color: '#dfeef0', transparent: true, opacity: 0.16, roughness: 0.06, depthWrite: false });
	private horno: Horno | null = null;
	private hornoAbierto: Horno | null = null;
	/** Lo que tapa el mueble abierto no se pinta: plano por delante de él. */
	private corte: { en: Vector3; k: number } | null = null;
	private halo: Texture;
	private planta1 = new Group();
	private persiana = new Group();
	private fijos: Mesh[] = [];
	private mallas = new Map<number, Mesh>();
	private cometa: Sprite;
	private rastro = new Group();
	private abierto: { m: Mueble; a: MuebleAbrible; extra: Group; resto: Group } | null = null;
	private heroe: Group | null = null;
	private chispas: Points | null = null;
	private senales = new Group();
	private etiquetas = new Group();
	private tocables: Mesh[] = [];
	private cargador = new TextureLoader();
	private fotos = new Map<string, Promise<Texture | null>>();
	private destino: { muebleId: number | null; zonaId: number | null } | null = null;
	private viendoPlanta: number | null = null;
	private resaltados: number[] = [];
	private yaVolo = false;

	alFase: (f: FaseVuelo, parada: number) => void = () => {};
	alTocar: (muebleId: number) => void = () => {};
	/** Metros que faltan, mientras vuela. */
	alAvance: (metros: number) => void = () => {};

	constructor(
		private lienzo: HTMLCanvasElement,
		private d: Datos,
		opts: { acento: string; reducido: boolean }
	) {
		this.acento.set(opts.acento || '#ebab00');
		this.matSenalado.emissive = this.acento;
		this.matSenalado.emissiveIntensity = 0.45;
		this.reducido = opts.reducido;
		this.r = new WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
		this.r.toneMapping = AgXToneMapping;
		this.r.toneMappingExposure = 1.36;
		this.com.uTexturas.value = texturas(this.r).texture;
		this.escena.background = new Color('#111315');
		this.escena.fog = new Fog('#111315', 26, 60);
		const pm = new PMREMGenerator(this.r);
		this.escena.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
		this.escena.environmentIntensity = 0.9;
		pm.dispose();

		this.halo = texturaHalo();
		this.cometa = new Sprite(new SpriteMaterial({ map: this.halo, color: this.acento, blending: AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
		this.cometa.visible = false;
		this.escena.add(this.cometa, this.rastro, this.senales, this.etiquetas);

		this.construir();
		this.control = new OrbitControls(this.cam, lienzo);
		Object.assign(this.control, { enableDamping: true, dampingFactor: 0.08, minDistance: 0.6, maxDistance: 32, maxPolarAngle: Math.PI * 0.495 });
		this.control.addEventListener('change', () => (this.pendiente = true));
		this.escuchar();
		this.redimensionar();
		this.marco = requestAnimationFrame(this.pintar);
	}
	private reducido: boolean;

	// ─── Construcción ────────────────────────────────────────────────────────

	private planta(m: { zonaId: number | null }) {
		return plantaDe(m, this.d.zonas);
	}
	private mirada(m: Mueble) {
		return frenteDe(m, this.d.muebles, this.d.zonas).angulo;
	}
	private centro(m: Mueble) {
		const h = huella(m);
		// Lo colgado (paneles) sube a la altura de la mano si no se sabe más
		const y = this.planta(m) * COTA + (m.tipo === 'panel' && m.modelo !== 'malla' ? 0.9 : 0);
		return new Vector3(h.x + h.ancho / 2, y, h.y + h.alto / 2);
	}

	private construir() {
		const anadir = (l: Lote, mat: Material, padre: Object3D = this.escena) => {
			if (l.vacio) return;
			const m = l.malla(mat);
			padre.add(m);
			this.fijos.push(m);
		};
		const w = paredes();
		pilares(w.bajo, w.alto);
		anadir(suelo(), this.mat.suelo);
		anadir(w.bajo, this.mat.bajo);
		anadir(w.alto, this.mat.alto);
		anadir(techo(), this.mat.techo);
		this.escena.add(this.planta1);
		const a = altillo();
		anadir(a.postes, this.mat.bajo);
		anadir(a.tablero, this.mat.altillo, this.planta1);
		anadir(a.baranda, this.mat.baranda, this.planta1);
		anadir(escalera(), this.mat.baranda);
		for (const pl of [0, 1]) {
			const padre = pl ? this.planta1 : this.escena;
			const o = objetos(pl);
			anadir(o.l, pl ? this.mat.cosas1 : this.mat.cosas0, padre);
			if (!o.vidrio.vacio) padre.add(o.vidrio.malla(this.vidrio));
			const f = alfombra(pl);
			if (f) padre.add(f);
		}
		const p = persiana();
		this.persiana.position.set(p.x, p.y, p.z);
		this.persiana.rotation.y = p.giro;
		const m = p.l.malla(this.mat.persiana);
		this.persiana.add(m);
		this.escena.add(this.persiana, this.grupoMuebles);
		this.fijos.push(m);
		this.montarMuebles();
	}

	private grupoMuebles = new Group();
	/** Todos los muebles cerrados, cada uno en su malla: el que se abre solo tiene que esconderse. */
	private montarMuebles() {
		this.soltar(this.grupoMuebles);
		this.tocables = [];
		this.mallas.clear();
		for (const m of this.d.muebles) {
			if (m.zonaId == null) continue;
			const pl = this.planta(m);
			const c = this.centro(m);
			const a = this.mirada(m);
			const { W, H } = frenteDeMueble(m);
			const alto = Math.max(H, 0.3);
			const toque = new Mesh(new BoxGeometry(W + 0.05, alto + 0.05, m.fondo + 0.05), new MeshBasicMaterial({ visible: false }));
			toque.position.set(c.x, c.y + alto / 2, c.z);
			toque.rotation.y = (a * Math.PI) / 180;
			toque.userData = { muebleId: m.id, planta: pl };
			toque.updateMatrixWorld();
			this.tocables.push(toque);
			const l = new Lote();
			l.en(c.x, c.y, c.z, a, () => mueblePlegado(l, m));
			this.grupoMuebles.add(toque);
			if (l.vacio) continue;
			const malla = l.malla(pl ? this.mat.muebles1 : this.mat.muebles0);
			malla.visible = m.id !== this.abierto?.m.id;
			malla.userData.planta = pl;
			this.mallas.set(m.id, malla);
			this.grupoMuebles.add(malla);
		}
		this.hornear();
	}

	// ─── La luz ──────────────────────────────────────────────────────────────

	private movil = matchMedia('(pointer: coarse)').matches;
	private luzDe = (hacen: Mesh[], reciben: Mesh[], lado: number, n: number, frente: Vector3 | null = null) => {
		const A = P.altillo;
		const bajo: Zona3 = { x0: A.x + 0.5, x1: A.x + A.ancho - 0.4, z0: 0.9, z1: A.y + A.alto - 0.5, y: COTA - 0.29 };
		const M = P.tabiques[1].x1;
		const almacen: Zona3 = { x0: 0.3, x1: M - 0.3, z0: P.tabiques[0].y1 + 0.3, z1: P.fondo - 0.3, y: P.techoAlmacen - 0.02 };
		const local: Zona3 = { x0: 0.3, x1: P.ancho - 0.3, z0: 0.6, z1: P.fondo - 0.4, y: 0.06 };
		repartir(reciben, lado);
		return new Horno(this.r, hacen, reciben, lado, n, new Vector3(P.ancho / 2, 1.2, P.fondo / 2), Math.hypot(P.ancho, P.fondo) / 2 + 0.6, [bajo, almacen], local, frente);
	};
	/** Lo que hace sombra: todo menos la parte alta de las paredes y el techo, que en la maqueta no están. */
	private get opacos() {
		const fuera = new Set<Material>([this.mat.alto, this.mat.techo, this.mat.persiana]);
		return this.fijos.filter((m) => !fuera.has(m.material as Material));
	}
	private hornear() {
		const muebles = [...this.mallas.values()];
		this.horno?.tirar();
		this.horno = this.luzDe([...this.opacos, ...muebles], [...this.fijos, ...muebles], this.movil ? 1536 : 2048, this.movil ? 150 : 280);
		this.horno.paso(this.movil ? 10 : 24);
		this.uHorno.value = this.horno.mapa.texture;
		this.pendiente = true;
	}
	/** La luz del mueble que se abre, con todo ya en su sitio final. */
	private hornearAbierto() {
		const mias: Mesh[] = [];
		this.abierto!.a.grupo.traverse((o) => void ((o as Mesh).material === this.matAbierto && mias.push(o as Mesh)));
		const otros = [...this.mallas].filter(([id]) => id !== this.abierto!.m.id).map(([, x]) => x);
		const antes = this.hornoAbierto;
		this.hornoAbierto = this.luzDe([...this.opacos, ...otros, ...mias], mias, 1024, this.movil ? 130 : 260, new Vector3(0, 0, 1).applyQuaternion(this.abierto!.a.grupo.quaternion));
		this.hornoAbierto.paso(10);
		this.matAbierto.propios.uHorno.value = this.hornoAbierto.mapa.texture;
		antes?.tirar();
		this.pendiente = true;
	}
	private soltar(g: Object3D) {
		for (const h of [...g.children]) {
			h.traverse((o) => {
				const m = o as Mesh;
				m.geometry?.dispose();
				const mm = m.material as Material | undefined;
				// Los materiales de capa y las fotos se reaprovechan
				if (!mm || !(mm.userData.propio || (o as Sprite).isSprite)) return;
				const t = (mm as MeshBasicMaterial).map;
				if (t?.userData.propio) t.dispose();
				mm.dispose();
			});
			g.remove(h);
		}
	}

	/** Datos nuevos (se ha movido un mueble, se ha cambiado algo de sitio). */
	actualizar(d: Datos) {
		const forma = (x: Datos) => JSON.stringify([x.zonas, x.muebles]);
		const igual = forma(d) === forma(this.d);
		this.d = d;
		if (igual) return;
		this.montarMuebles();
		if (!this.destino) this.explorar({ planta: this.viendoPlanta, resaltados: this.resaltados, quieto: true });
	}

	// ─── Tiempo ──────────────────────────────────────────────────────────────

	private tareas = new Set<(ahora: number) => void>();
	/** Anima de 0 a 1; devuelve false si entre medias ha empezado otra cosa. */
	private anima(ms: number, f: (k: number) => void, curva = suave): Promise<boolean> {
		const t = this.turno;
		if (ms <= 0) {
			f(1);
			return Promise.resolve(t === this.turno && this.vivo);
		}
		return new Promise((ok) => {
			let t0 = 0;
			const paso = (ahora: number) => {
				if (t !== this.turno || !this.vivo) return (this.tareas.delete(paso), ok(false));
				t0 ||= ahora;
				const k = Math.min((ahora - t0) / ms, 1);
				f(curva(k));
				if (k >= 1) (this.tareas.delete(paso), ok(true));
			};
			this.tareas.add(paso);
		});
	}
	private espera = (ms: number) => this.anima(ms, () => {});

	private lentos = 0;
	private pintar = (ahora: number) => {
		if (!this.vivo) return;
		this.marco = requestAnimationFrame(this.pintar);
		const dt = Math.min((ahora - this.ultimo) / 1000, 0.1);
		this.ultimo = ahora;
		for (const t of [...this.tareas]) t(ahora);
		if (this.tareas.size || this.continuo) this.pendiente = true;
		if (this.control.enabled) this.control.update();
		this.latir(ahora / 1000);
		for (const h of [this.hornoAbierto, this.horno]) {
			if (!h || h.listo) continue;
			h.paso(dt > 0.03 ? 2 : 8);
			this.pendiente = true;
			break;
		}
		// Quieto se ve a toda resolución
		if (!this.pendiente && !this.tareas.size && this.r.getPixelRatio() < this.nitidez) {
			this.r.setPixelRatio(this.nitidez);
			this.redimensionar();
		}
		if (!this.pendiente) return;
		this.pendiente = false;
		this.despejar();
		this.com.uCorte.value = this.corte ? Math.max(0, this.corte.en.clone().sub(this.cam.position).dot(this.cam.getWorldDirection(new Vector3()))) * this.corte.k : 0;
		this.reflejar();
		this.r.render(this.escena, this.cam);
		// Si el móvil no llega, menos resolución (nunca menos de 1,25)
		if (this.tareas.size && dt > 0.034) {
			if (++this.lentos === 24 && this.r.getPixelRatio() > 1.25) {
				this.r.setPixelRatio(Math.max(1.25, this.r.getPixelRatio() * 0.75));
				this.redimensionar();
				this.lentos = 0;
			}
		} else this.lentos = Math.max(0, this.lentos - 1);
	};

	private espejo = new WebGLRenderTarget(16, 16, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
	private camEspejo = new PerspectiveCamera();
	/** El taller visto desde debajo del suelo: es lo que se refleja en el hormigón pulido. */
	private reflejar() {
		const t = this.r.getDrawingBufferSize(this.com.uPantalla.value);
		const k = this.movil ? 0.33 : 0.5;
		this.espejo.setSize(Math.ceil(t.x * k), Math.ceil(t.y * k));
		this.com.uEspejo.value = null;
		const c = this.camEspejo;
		this.cam.updateMatrixWorld();
		c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false;
		// Dos simetrías (la del suelo y la de la imagen): así los triángulos siguen mirando hacia fuera
		c.matrixWorld.makeScale(1, -1, 1).multiply(this.cam.matrixWorld).multiply(new Matrix4().makeScale(-1, 1, 1));
		c.matrixWorldInverse.copy(c.matrixWorld).invert();
		c.projectionMatrix.copy(this.cam.projectionMatrix);
		c.projectionMatrixInverse.copy(this.cam.projectionMatrixInverse);
		const quitar = [this.etiquetas, this.rastro, this.senales].filter((o) => o.visible);
		const hay = this.mat.suelo.visible;
		this.mat.suelo.visible = false;
		for (const o of quitar) o.visible = false;
		this.r.setRenderTarget(this.espejo);
		this.r.render(this.escena, c);
		this.r.setRenderTarget(null);
		this.mat.suelo.visible = hay;
		for (const o of quitar) o.visible = true;
		this.com.uEspejo.value = this.espejo.texture;
	}

	private texRastro: CanvasTexture | null = null;
	/** Lo que se mueve solo: el rastro que fluye, la foto que flota, las chispas y las señales. */
	private latir(t: number) {
		if (this.reducido) return;
		if (this.texRastro && this.rastro.visible) this.texRastro.offset.x = -t * 0.9;
		if (this.heroe) {
			const h = this.heroe;
			h.position.y = h.userData.y + Math.sin(t * 1.6) * 0.012;
			h.quaternion.copy(this.cam.quaternion);
			h.rotateY(Math.sin(t * 0.9) * 0.1);
		}
		if (this.chispas) {
			const p = this.chispas.geometry.getAttribute('position') as BufferAttribute;
			const { alto, semillas } = this.chispas.userData as { alto: number; semillas: number[] };
			for (let i = 0; i < p.count; i++) p.setY(i, ((semillas[i] + t * 0.16 * (0.5 + semillas[i])) % 1) * alto);
			p.needsUpdate = true;
		}
		for (const s of this.senales.children) if (s.userData.pulso) ((s as Mesh).material as MeshBasicMaterial).opacity = 0.32 + 0.16 * Math.sin(t * 3 + s.position.z);
	}

	// ─── Capas ───────────────────────────────────────────────────────────────

	private estadoCapa: Record<string, [number, number]> = {};
	/** Cuánto hay de una capa (0 = no está) y cuánta luz le da. */
	private poner(capa: string, v: number, luz: number) {
		this.estadoCapa[capa] = [v, luz];
		const m = this.mat[capa as keyof typeof this.mat];
		m.propios.uVista.value = v > 0.99 ? 1 : v;
		m.propios.uBrillo.value = luz;
		m.visible = v > 0.01;
		this.pendiente = true;
	}
	/** Lleva varias capas a la vez a [cuánto hay, cuánta luz]. */
	private capas(fin: Partial<Record<keyof typeof this.mat, [number, number]>>) {
		const ini = Object.fromEntries(Object.keys(fin).map((c) => [c, this.estadoCapa[c] ?? [1, 1]]));
		return (k: number) => {
			for (const [c, [v, l]] of Object.entries(fin)) this.poner(c, mezcla(ini[c][0], v, k), mezcla(ini[c][1], l, k));
			this.planta1.visible = (this.estadoCapa.altillo?.[0] ?? 1) > 0.01;
		};
	}
	/** Todo presente, con la misma luz. */
	private todo(luz: number, cambios: Partial<Record<keyof typeof this.mat, [number, number]>> = {}) {
		return { ...(Object.fromEntries(Object.keys(this.mat).map((c) => [c, [1, luz]])) as Record<keyof typeof this.mat, [number, number]>), ...cambios };
	}

	// ─── Cámara ──────────────────────────────────────────────────────────────

	private get alargada() {
		return this.cam.aspect < 1;
	}
	/** Desde una dirección, la distancia justa para que quepa el local (o una planta). */
	private vistaGeneral(planta: number | null): { pos: Vector3; mira: Vector3 } {
		const soloAlto = planta === 1;
		const caja = soloAlto ? new Box3(new Vector3(P.altillo.x, COTA, 0), new Vector3(P.ancho, COTA + 1.6, 12.6)) : new Box3(new Vector3(-0.2, 0, -0.4), new Vector3(P.ancho + 0.2, planta === 0 ? 2 : 3.6, VISTA_PLANO.y + VISTA_PLANO.h - 0.6));
		const mira = caja.getCenter(new Vector3());
		const dir = (this.alargada ? new Vector3(-0.07, 1, -0.5) : new Vector3(-1, 0.98, -0.42)).normalize();
		const cam = this.cam.clone();
		let d = 6;
		const esq = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new Vector3(i & 1 ? caja.max.x : caja.min.x, i & 2 ? caja.max.y : caja.min.y, i & 4 ? caja.max.z : caja.min.z));
		for (; d < 40; d += 0.4) {
			cam.position.copy(mira).addScaledVector(dir, d);
			cam.lookAt(mira);
			cam.updateMatrixWorld();
			if (esq.every((e) => {
				const p = e.clone().project(cam);
				return Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.93;
			})) break;
		}
		return { pos: mira.clone().addScaledVector(dir, d), mira };
	}
	private mirando = new Vector3(3.6, 0, 8);
	private camara(pos: Vector3, mira: Vector3) {
		this.cam.position.copy(pos);
		this.mirando.copy(mira);
		this.cam.lookAt(mira);
		this.pendiente = true;
	}
	/** De donde está la cámara a otro sitio, en arco. */
	private volarA(pos: Vector3, mira: Vector3, subir = 0) {
		const p0 = this.cam.position.clone();
		const m0 = this.mirando.clone();
		const p = new Vector3();
		const m = new Vector3();
		return (k: number) => {
			p.lerpVectors(p0, pos, k);
			p.y += Math.sin(Math.PI * k) * subir;
			this.camara(p, m.lerpVectors(m0, mira, k));
		};
	}
	private soltarCamara() {
		this.control.target.copy(this.mirando);
		this.control.enabled = true;
		this.control.update();
	}

	// ─── Mirar el taller entero ──────────────────────────────────────────────

	/** La maqueta: todo a la vista, con lo buscado señalado con haces de luz. */
	explorar(o: { planta?: number | null; resaltados?: number[]; quieto?: boolean } = {}) {
		this.turno++;
		const cambia = this.destino != null || this.viendoPlanta !== (o.planta ?? null) || !o.quieto;
		this.destino = null;
		this.viendoPlanta = o.planta ?? null;
		this.resaltados = o.resaltados ?? [];
		this.recoger();
		const v = this.vistaGeneral(this.viendoPlanta);
		const p = this.viendoPlanta;
		const buscando = this.resaltados.length > 0;
		const resto = buscando ? 0.5 : 1;
		const [abajo, arriba]: [number, number][] = [[1, p === 1 ? 0.3 : resto], [p === 0 ? 0 : 1, resto]];
		const capas = this.capas({
			suelo: [1, p === 1 ? 0.3 : 1],
			bajo: [1, p === 1 ? 0.3 : 1],
			alto: [0, 1],
			techo: [0, 1],
			altillo: [p === 0 ? 0 : 1, 1],
			baranda: [p === 0 ? 0 : 1, 1],
			cosas0: abajo,
			muebles0: abajo,
			cosas1: arriba,
			muebles1: arriba,
			persiana: [1, 1]
		});
		this.senalar();
		this.rotular();
		if (!cambia && o.quieto) return capas(1);
		this.control.enabled = false;
		const vuelo = this.volarA(v.pos, v.mira);
		void this.anima(this.reducido || !this.yaPinto ? 0 : 900, (k) => (capas(k), vuelo(k))).then((ok) => ok && this.soltarCamara());
		this.yaPinto = true;
	}
	private yaPinto = false;

	/** Los muebles que estaban encendidos, como los demás. */
	private apagarSenalados() {
		for (const m of this.mallas.values()) m.material = m.userData.planta ? this.mat.muebles1 : this.mat.muebles0;
	}
	private senalar() {
		this.soltar(this.senales);
		this.apagarSenalados();
		for (const id of this.resaltados) {
			const m = this.d.muebles.find((x) => x.id === id);
			if (!m) continue;
			if (this.viendoPlanta != null && this.planta(m) !== this.viendoPlanta) continue;
			const c = this.centro(m);
			const H = frenteDeMueble(m).H;
			const haz = this.haz(0.16, 3.4);
			haz.position.set(c.x, c.y + H, c.z);
			haz.userData.pulso = true;
			this.senales.add(haz);
			const malla = this.mallas.get(id);
			if (malla) malla.material = this.matSenalado;
		}
	}
	/** Un haz de luz hacia arriba que se deshace. */
	private haz(radio: number, alto: number) {
		const c = document.createElement('canvas');
		c.width = 4;
		c.height = 128;
		const x = c.getContext('2d')!;
		const g = x.createLinearGradient(0, 0, 0, 128);
		g.addColorStop(0, 'rgba(255,255,255,0)');
		g.addColorStop(1, 'rgba(255,255,255,.95)');
		x.fillStyle = g;
		x.fillRect(0, 0, 4, 128);
		const geo = new CylinderGeometry(radio * 1.5, radio * 0.6, alto, 24, 1, true);
		geo.translate(0, alto / 2, 0);
		const m = new MeshBasicMaterial({ map: propia(c), color: this.acento, transparent: true, opacity: 0.4, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false });
		m.userData.propio = true;
		return new Mesh(geo, m);
	}

	/** El código de cada mueble, siempre legible, con el color de su zona. */
	private rotular() {
		this.soltar(this.etiquetas);
		for (const m of this.d.muebles) {
			const z = this.d.zonas.find((x) => x.id === m.zonaId);
			if (!z) continue;
			const pl = z.planta;
			if (this.viendoPlanta != null && pl !== this.viendoPlanta) continue;
			const senalado = this.resaltados.includes(m.id);
			if (this.resaltados.length && !senalado) continue;
			const s = this.rotulo(m.codigo, senalado ? `#${this.acento.getHexString()}` : z.color, senalado);
			const c = this.centro(m);
			s.position.set(c.x, c.y + frenteDeMueble(m).H + 0.22, c.z);
			this.etiquetas.add(s);
		}
	}
	/** De los rótulos que se pisan queda el más cercano. */
	private despejar() {
		if (!this.etiquetas.children.length) return;
		this.cam.updateMatrixWorld();
		const puestos: { x: number; y: number; w: number; h: number }[] = [];
		const v = new Vector3();
		const t = 1 / Math.tan((this.cam.fov * Math.PI) / 360);
		for (const s of [...this.etiquetas.children].sort((a, b) => a.position.distanceToSquared(this.cam.position) - b.position.distanceToSquared(this.cam.position))) {
			v.copy(s.position).project(this.cam);
			// Sin atenuación, la escala del rótulo es su tamaño a un metro
			const r = { x: v.x, y: v.y, w: (s.scale.x * t) / this.cam.aspect, h: s.scale.y * t };
			s.visible = !puestos.some((p) => Math.abs(p.x - r.x) < (p.w + r.w) / 2 && Math.abs(p.y - r.y) < (p.h + r.h) / 2);
			if (s.visible) puestos.push(r);
		}
	}
	private rotulo(texto: string, color: string, grande = false) {
		const c = document.createElement('canvas');
		const x = c.getContext('2d')!;
		const f = '800 44px "JetBrains Mono Variable", ui-monospace, monospace';
		x.font = f;
		const w = Math.ceil(x.measureText(texto).width) + 36;
		c.width = w;
		c.height = 64;
		x.font = f;
		x.fillStyle = color;
		x.beginPath();
		x.roundRect(2, 2, w - 4, 60, 18);
		x.fill();
		x.fillStyle = grande ? '#17130a' : '#ffffff';
		x.textBaseline = 'middle';
		x.fillText(texto, 18, 34);
		const t = propia(c);
		const s = new Sprite(new SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false, toneMapped: false }));
		const h = (grande ? 0.044 : 0.026) * (this.alargada ? 0.85 : 1);
		s.scale.set((h * w) / 64, h, 1);
		s.renderOrder = 10;
		return s;
	}

	// ─── Localizar: el vuelo ─────────────────────────────────────────────────

	private paradas: { cosa: Cosa; ruta: PtRuta[] }[] = [];
	private enParada = 0;

	/** Prepara el vuelo a una cosa o el recorrido por varias, en ese orden. */
	localizar(cosas: Cosa[], desde = 0) {
		const rutas = rutaPorParadas(
			cosas.map((c) => (c.muebleId != null ? { muebleId: c.muebleId } : { zonaId: c.zonaId ?? -1 })),
			this.d.muebles,
			this.d.zonas
		);
		this.paradas = cosas.map((cosa, i) => ({ cosa, ruta: suavizarRuta(rutas[i]) }));
		void this.volar(desde, true);
	}
	repetir() {
		void this.volar(this.enParada, this.enParada === 0);
	}
	siguiente() {
		if (this.enParada < this.paradas.length - 1) void this.volar(this.enParada + 1, false);
	}
	irA(i: number) {
		if (i >= 0 && i < this.paradas.length) void this.volar(i, false);
	}
	/** Lo que se anda hasta una parada (desde la puerta o desde la anterior). */
	metros(i: number) {
		const r = this.paradas[i]?.ruta ?? [];
		return Math.round(r.reduce((s, p, j) => (j ? s + Math.hypot(p.x - r[j - 1].x, p.y - r[j - 1].y, p.h - r[j - 1].h) : 0), 0));
	}
	/** Directo al final, sin película. */
	saltar() {
		this.turno++;
		void this.llegar(this.enParada, true);
	}

	private async volar(i: number, desdeLaCalle: boolean) {
		const mismo = !desdeLaCalle && this.abierto && this.paradas[i]?.cosa.muebleId === this.abierto.m.id;
		this.turno++;
		const antes = this.enParada;
		this.enParada = i;
		const p = this.paradas[i];
		if (!p) return;
		this.control.enabled = false;
		this.soltar(this.senales);
		this.soltar(this.etiquetas);
		this.resaltados = [];
		this.apagarSenalados();
		this.destino = { muebleId: p.cosa.muebleId, zonaId: p.cosa.zonaId ?? null };
		if (this.reducido || p.ruta.length < 2) return void this.llegar(i, true);
		// Otra cosa del mismo mueble: sin salir de él
		if (mismo && antes !== i) {
			this.alFase('llegada', i);
			return void this.llegar(i, false);
		}
		this.recoger();
		if (!desdeLaCalle) this.persiana.scale.y = 0.04;
		// Después de verlo una vez en la sesión, más corto
		const prisa = this.yaVolo ? 0.62 : 1;
		this.yaVolo = true;
		const planta = this.plantaDestino(p.cosa);
		const camino = new Camino(p.ruta.map((q) => new Vector3(q.x, q.h, q.y)));
		this.trazar(p.ruta);

		if (desdeLaCalle) {
			this.alFase('maqueta', i);
			const v = this.vistaGeneral(null);
			this.camara(v.pos, v.mira);
			this.capas(this.todo(1, { alto: [0, 1], techo: [0, 1] }))(1);
			this.persiana.scale.y = 1;
			// Un barrido de luz recorre el taller y se detiene donde está
			const obj = this.punto(p.cosa);
			const barrido = this.com.uBarrido.value;
			const quita: [number, number] = [planta ? 1 : 0, 0.4];
			const capas = this.capas(this.todo(0.4, { alto: [0, 1], techo: [0, 1], altillo: quita, baranda: quita, cosas1: quita, muebles1: quita }));
			const [z0, z1] = [-0.4, P.fondo + 1];
			const haz = this.haz(0.2, 5);
			haz.position.copy(obj);
			haz.scale.set(1, 0.001, 1);
			this.senales.add(haz);
			const giro = v.pos.clone().sub(v.mira);
			const eje = new Vector3(0, 1, 0);
			if (
				!(await this.anima(1500 * prisa, (k) => {
					capas(Math.min(1, k * 1.6));
					barrido.set(mezcla(z0, z1, k), 5 * Math.sin(Math.PI * k));
					const pasado = limitar((barrido.x - obj.z) * 1.2, 0, 1);
					haz.scale.y = Math.max(0.001, salida(pasado));
					this.camara(v.mira.clone().add(giro.clone().applyAxisAngle(eje, k * 0.16)), v.mira);
				}))
			)
				return;
			if (!(await this.espera(320 * prisa))) return;
		}

		// Cae a la altura de los ojos, detrás de la luz, y la sigue
		this.alFase('vuelo', i);
		const ini = camino.en(0).clone();
		const sig = camino.en(0.6);
		const atras = desdeLaCalle ? new Vector3(ini.x - 0.1, 0, ini.z - 3.4) : ini.clone().add(ini.clone().sub(sig).setY(0).normalize().multiplyScalar(0.9));
		const ojos = 1.62;
		const guia = new Camino([atras, ...camino.pts]);
		const previo = guia.largo - camino.largo;
		const dentro = this.capas(this.todo(1));
		const bajada = this.volarA(new Vector3(atras.x, atras.y + ojos, atras.z), new Vector3(sig.x, sig.y + 1.1, sig.z), desdeLaCalle ? 1.2 : 0.2);
		if (
			!(await this.anima((desdeLaCalle ? 1250 : 700) * prisa, (k) => {
				bajada(k);
				dentro(limitar((k - 0.45) / 0.5, 0, 1));
				if (desdeLaCalle) this.persiana.scale.y = Math.max(0.04, 1 - salida(limitar((k - 0.35) / 0.65, 0, 1)));
				for (const s of this.senales.children) ((s as Mesh).material as MeshBasicMaterial).opacity *= 0.9;
			}))
		)
			return;
		this.soltar(this.senales);
		this.cometa.visible = true;
		const metrosPorS = 3.6 / prisa;
		const dur = limitar((camino.largo / metrosPorS) * 1000, 900, 5200);
		const parar = 1.5;
		const [cp, cm, luz] = [new Vector3(), new Vector3(), new Vector3()];
		const vista = this.mirando.clone();
		if (
			!(await this.anima(
				dur,
				(k) => {
					// La luz va por delante y la cámara por su mismo camino: así nunca atraviesa una pared
					const s = k * (camino.largo + 0.001);
					this.alAvance(Math.max(0, Math.round(camino.largo - s)));
					camino.en(Math.min(camino.largo, s + 1.7 * Math.min(1, k * 5)), luz);
					this.iluminar(luz.x, luz.y + 0.12, luz.z);
					this.rastroHasta((s + 1.7) / camino.largo);
					guia.en(limitar(s + previo - 0.7, 0, Math.max(0.1, guia.largo - parar)), cp);
					cp.y += ojos - 0.1;
					camino.en(Math.min(camino.largo, s + 1.5), cm);
					cm.y += mezcla(1.0, 0.85, k);
					vista.lerp(cm, 0.13);
					this.camara(cp, vista);
				},
				(k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2)
			))
		)
			return;
		await this.llegar(i, false);
	}

	private plantaDestino(c: Cosa) {
		const m = this.d.muebles.find((x) => x.id === c.muebleId);
		return plantaDe(m ?? { zonaId: c.zonaId ?? null }, this.d.zonas);
	}
	/** Donde está algo, a ras de su mueble (o el centro de su zona). */
	private punto(c: Cosa) {
		const m = this.d.muebles.find((x) => x.id === c.muebleId);
		if (m) return this.centro(m);
		const z = this.d.zonas.find((x) => x.id === c.zonaId);
		return z ? new Vector3(z.x + z.ancho / 2, z.planta * COTA, z.y + z.alto / 2) : new Vector3(3.6, 0, 8);
	}
	private iluminar(x: number, y: number, z: number) {
		this.cometa.position.set(x, y, z);
		this.cometa.scale.setScalar(0.3);
		this.com.uLuz.value.set(x, y, z, 1.6);
	}

	/** La cinta de luz del suelo. */
	private trazar(ruta: PtRuta[]) {
		this.soltar(this.rastro);
		const n = ruta.length;
		const pos = new Float32Array(n * 6);
		const uv = new Float32Array(n * 4);
		const ind: number[] = [];
		let s = 0;
		for (let i = 0; i < n; i++) {
			const [a, b] = [ruta[Math.max(0, i - 1)], ruta[Math.min(n - 1, i + 1)]];
			const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
			const [nx, ny] = [(-(b.y - a.y) / l) * 0.07, ((b.x - a.x) / l) * 0.07];
			const p = ruta[i];
			if (i) s += Math.hypot(p.x - ruta[i - 1].x, p.y - ruta[i - 1].y, p.h - ruta[i - 1].h);
			// Por la escalera, por encima de los peldaños
			const y = p.h + 0.025 + (p.h > 0.02 && p.h < COTA - 0.02 ? 0.1 : 0);
			pos.set([p.x + nx, y, p.y + ny, p.x - nx, y, p.y - ny], i * 6);
			uv.set([s / 0.55, 0, s / 0.55, 1], i * 4);
			if (i < n - 1) ind.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
		}
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(pos, 3));
		g.setAttribute('uv', new BufferAttribute(uv, 2));
		g.setIndex(ind);
		if (!this.texRastro) {
			const c = document.createElement('canvas');
			c.width = 64;
			c.height = 32;
			const x = c.getContext('2d')!;
			const v = x.createLinearGradient(0, 0, 0, 32);
			v.addColorStop(0, 'rgba(255,255,255,0)');
			v.addColorStop(0.5, 'rgba(255,255,255,.5)');
			v.addColorStop(1, 'rgba(255,255,255,0)');
			x.fillStyle = v;
			x.fillRect(0, 0, 64, 32);
			// Puntas de flecha que corren hacia el destino
			x.strokeStyle = '#fff';
			x.lineWidth = 6;
			x.beginPath();
			x.moveTo(20, 6);
			x.lineTo(40, 16);
			x.lineTo(20, 26);
			x.stroke();
			this.texRastro = new CanvasTexture(c);
			this.texRastro.wrapS = RepeatWrapping;
		}
		const m = new MeshBasicMaterial({ map: this.texRastro, color: this.acento, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false });
		m.userData.propio = true;
		const malla = new Mesh(g, m);
		malla.frustumCulled = false;
		malla.userData.total = ind.length;
		this.rastro.add(malla);
		this.rastroHasta(0);
	}
	private rastroHasta(k: number) {
		const m = this.rastro.children[0] as Mesh | undefined;
		if (m) m.geometry.setDrawRange(0, Math.floor((limitar(k, 0, 1) * m.userData.total) / 6) * 6);
	}

	/** Guarda lo que hubiera abierto y vuelve a juntar los muebles. */
	private recoger() {
		this.quitarHeroe();
		this.corte = null;
		this.com.uLuz.value.w = 0;
		this.com.uBarrido.value.y = 0;
		this.cometa.visible = false;
		this.soltar(this.rastro);
		this.persiana.scale.y = 1;
		this.recogerAbierto();
	}
	private quitarHeroe() {
		this.continuo = 0;
		for (const o of [this.heroe, this.chispas]) if (o) (this.soltar(o), this.escena.remove(o), (o as Points).geometry?.dispose());
		this.heroe = this.chispas = null;
		this.soltar(this.senales);
	}

	/** Se llega: el resto se vuelve de cristal, se abre el cajón y sale la foto de lo que se busca. */
	private async llegar(i: number, deGolpe: boolean) {
		const p = this.paradas[i];
		if (!p) return;
		const c = p.cosa;
		const ms = (x: number) => (deGolpe ? 0 : x);
		const planta = this.plantaDestino(c);
		const m = this.d.muebles.find((x) => x.id === c.muebleId) ?? null;
		this.soltar(this.senales);
		this.control.enabled = false;
		if (deGolpe) {
			this.trazar(p.ruta);
			this.persiana.scale.y = 0.04;
		}
		this.rastroHasta(1);
		this.alFase('llegada', i);
		// Lo demás baja la luz; lo que quede por delante del mueble se corta (el suelo que se pisa, no)
		const encima: [number, number] = [planta ? 1 : 0, 0.5];
		this.mat.altillo.propios.uCortable.value = planta ? 0 : 1;
		const cristal = this.capas(this.todo(0.5, { suelo: [1, 0.62], bajo: [1, 0.62], alto: [1, 0.62], techo: [0, 0.5], altillo: planta ? [1, 0.62] : encima, baranda: encima, cosas1: encima, muebles1: encima }));
		const cortar = (en: Vector3) => (this.corte = { en, k: deGolpe ? 1 : 0 });
		const apagar = (k: number) => {
			if (this.corte) this.corte.k = k;
			this.com.uLuz.value.w = Math.min(this.com.uLuz.value.w, 1.6 * (1 - k));
			this.cometa.scale.setScalar(0.4 * (1 - k) + 0.001);
			const cinta = this.rastro.children[0] as Mesh | undefined;
			if (cinta) (cinta.material as MeshBasicMaterial).opacity = mezcla(1, 0.4, k);
		};

		if (!m) {
			// Solo se sabe la zona
			const z = this.d.zonas.find((x) => x.id === c.zonaId);
			const o = this.punto(c);
			if (z) {
				const mat = new MeshBasicMaterial({ color: this.acento, transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
				mat.userData.propio = true;
				const s = new Mesh(new PlaneGeometry(z.ancho - 0.1, z.alto - 0.1), mat);
				s.rotation.x = -Math.PI / 2;
				s.position.set(o.x, o.y + 0.02, o.z);
				s.userData.pulso = true;
				this.senales.add(s);
			}
			cortar(new Vector3(o.x - 1, o.y + 1, o.z - 1.1));
			const vuelo = this.volarA(new Vector3(o.x - 2.4, o.y + 3.2, o.z - 2.8), new Vector3(o.x, o.y + 0.7, o.z));
			if (!(await this.anima(ms(1000), (k) => (vuelo(k), cristal(k), apagar(k))))) return;
			await this.sacarFoto(c, o.clone().setY(o.y + 0.02), o.clone().setY(o.y + 1.15), 0.42, ms(700));
			return this.terminar(i);
		}

		const reusa = this.abierto?.m.id === m.id;
		if (reusa) {
			this.quitarHeroe();
			this.soltar(this.abierto!.extra);
			this.soltar(this.abierto!.resto);
		} else {
			this.recogerAbierto();
			const a = muebleAbrible(m, this.matAbierto);
			const cen = this.centro(m);
			a.grupo.position.copy(cen);
			a.grupo.rotation.y = (this.mirada(m) * Math.PI) / 180;
			const extra = new Group();
			a.grupo.add(extra);
			this.escena.add(a.grupo);
			const resto = new Group();
			a.grupo.add(resto);
			this.abierto = { m, a, extra, resto };
			const cerrado = this.mallas.get(m.id);
			if (cerrado) cerrado.visible = false;
		}
		const ab = this.abierto!;
		ab.a.grupo.updateMatrixWorld(true);
		const nivel = c.nivel != null && ranuras(m).has(c.nivel) ? c.nivel : null;
		const rs = ranuras(m);
		const { W, H } = frenteDeMueble(m);
		const r: Ranura = (nivel != null ? rs.get(nivel) : null) ?? { x: 0, y: H * 0.55, z: 0, w: W * 0.8, h: 0.3, d: m.fondo * 0.8, modo: 'balda' };
		const cajon = nivel != null ? ab.a.cajones.get(nivel) : undefined;
		const conPuertas = ab.a.puertas.filter((q) => nivel != null && q.niveles.includes(nivel));
		// Lo de dentro: el resto de cosas del cajón, con su foto, y la que se busca
		const destinoLocal = nivel != null ? this.llenar(ab.extra, m, nivel, r, c) : new Vector3(r.x, r.y, r.z);
		// Y lo que se ve en las demás baldas (dentro de los cajones cerrados, no)
		for (const [n, x] of rs) if (n !== nivel && !ab.a.cajones.has(n)) this.llenar(ab.resto, m, n, x, null);
		if (cajon) (ab.extra.removeFromParent(), cajon.add(ab.extra));
		else ab.a.grupo.add(ab.extra);

		// Encuadre: de frente y un poco desde arriba (más, cuanto más hondo es lo que hay que ver)
		const sale = cajon ? ab.a.recorrido : r.modo === 'balda' && nivel !== 0 ? 0.12 : 0;
		const cen0 = ab.a.grupo.position;
		const sitio = ab.a.grupo.localToWorld(destinoLocal.clone().add(new Vector3(0, 0, sale)));
		const frente = new Vector3(0, 0, 1).applyQuaternion(ab.a.grupo.quaternion);
		cortar(cen0.clone().addScaledVector(frente, m.fondo / 2 + ab.a.recorrido + 0.32).setY(cen0.y + H / 2));
		const lado = new Vector3(1, 0, 0).applyQuaternion(ab.a.grupo.quaternion);
		const fotoLado = limitar(W * 0.42, 0.3, 0.42);
		// La ficha, sin tapar lo que hay: encima de cajones y cestas; en una balda alta, colgando por delante de ella
		const enAlto = r.modo !== 'cajon' && r.y > fotoLado + 0.15;
		const fotoEn = sitio
			.clone()
			.add(new Vector3(0, r.modo === 'cajon' ? fotoLado / 2 + 0.24 : enAlto ? -fotoLado / 2 - 0.05 : fotoLado / 2 + 0.3, 0))
			.addScaledVector(frente, r.modo === 'cajon' ? -0.06 : m.fondo / 2 + 0.1);
		const baseY = ab.a.grupo.position.y;
		const arriba = Math.max(baseY + H, fotoEn.y + fotoLado * 0.7);
		const altoVer = (arriba - baseY + 0.2) * 1.08;
		const anchoVer = Math.max(W, fotoLado) * (conPuertas.length ? 1.9 : 1) + 0.2;
		const tan = Math.tan((this.cam.fov * Math.PI) / 360);
		const picado = cajon || esAbierta(r) ? 0.62 : 0.28;
		const dist = Math.max(altoVer / 2 / tan, anchoVer / 2 / (tan * this.cam.aspect)) * 0.94 + m.fondo * 0.45;
		const mira = new Vector3(sitio.x, 0, sitio.z).lerp(new Vector3(ab.a.grupo.position.x, 0, ab.a.grupo.position.z), 0.6).setY((baseY + arriba) / 2 + altoVer * (this.alargada ? 0.09 : 0.05));
		const pos = mira.clone().addScaledVector(frente, dist * Math.cos(picado)).addScaledVector(lado, dist * 0.16);
		pos.y += dist * Math.sin(picado);
		// La luz se calcula con el cajón ya fuera y las puertas abiertas; luego se cierran y se abren a la vista
		const ahora = { z: [...ab.a.cajones.values()].map((g) => g.position.z), g: ab.a.puertas.map((q) => q.hoja.rotation.y) };
		for (const [n, g] of ab.a.cajones) g.position.z = n === nivel ? ab.a.recorrido : 0;
		for (const q of ab.a.puertas) q.hoja.rotation.y = conPuertas.includes(q) ? q.signo * 1.95 : 0;
		ab.a.grupo.updateMatrixWorld(true);
		this.hornearAbierto();
		[...ab.a.cajones.values()].forEach((g, j) => (g.position.z = ahora.z[j]));
		ab.a.puertas.forEach((q, j) => (q.hoja.rotation.y = ahora.g[j]));
		const vuelo = this.volarA(pos, mira, reusa ? 0 : 0.15);
		if (!(await this.anima(ms(reusa ? 650 : 1050), (k) => (vuelo(k), cristal(k), apagar(k))))) return;
		this.cometa.visible = false;

		// Abrir (y cerrar el que estuviera abierto)
		const otros = [...ab.a.cajones].filter(([n, g]) => n !== nivel && g.position.z > 0.001).map(([, g]) => ({ g, z: g.position.z }));
		const z0 = cajon?.position.z ?? 0;
		const g0 = ab.a.puertas.map((q) => q.hoja.rotation.y);
		const aro = nivel != null ? this.aro(r, m, ab.a.grupo, cajon) : null;
		if (
			!(await this.anima(
				ms(720),
				(k) => {
					for (const o of otros) o.g.position.z = o.z * (1 - k);
					if (cajon) cajon.position.z = mezcla(z0, ab.a.recorrido, k);
					ab.a.puertas.forEach((q, j) => (q.hoja.rotation.y = mezcla(g0[j], conPuertas.includes(q) ? q.signo * 1.95 : 0, k)));
					if (aro) (aro.material as LineBasicMaterial).opacity = k;
				},
				salida
			))
		)
			return;
		await this.sacarFoto(c, sitio, fotoEn, fotoLado, ms(820));
		this.terminar(i);
	}
	private recogerAbierto() {
		if (!this.abierto) return;
		const cerrado = this.mallas.get(this.abierto.m.id);
		if (cerrado) cerrado.visible = true;
		this.soltar(this.abierto.extra);
		this.soltar(this.abierto.a.grupo);
		this.escena.remove(this.abierto.a.grupo);
		this.abierto = null;
	}
	private terminar(i: number) {
		this.alFase('abierto', i);
		this.soltarCamara();
	}

	/** El marco de luz del cajón o la balda. */
	private aro(r: Ranura, m: Mueble, grupo: Group, cajon?: Group) {
		const mat = new LineBasicMaterial({ color: this.acento, transparent: true, opacity: 0, toneMapped: false });
		mat.userData.propio = true;
		const h = Math.min(r.h, 0.5);
		const l = new LineSegments(new EdgesGeometry(new BoxGeometry(r.w + 0.03, h, cajon ? 0.03 : r.d + 0.03)), mat);
		l.position.set(r.x, r.y + h / 2, cajon ? m.fondo / 2 : r.z);
		const g = new Group();
		g.add(l);
		(cajon ?? grupo).add(g);
		this.abierto!.extra.add(g);
		return l;
	}

	private foto(clave: string | null | undefined, mini: boolean): Promise<Texture | null> {
		if (!clave) return Promise.resolve(null);
		const url = `/archivos/${clave}${mini ? '?mini' : ''}`;
		let t = this.fotos.get(url);
		if (!t) {
			t = this.cargador.loadAsync(url).then(
				(x) => ((x.colorSpace = SRGBColorSpace), (x.anisotropy = 4), x),
				() => null
			);
			this.fotos.set(url, t);
		}
		return t;
	}
	/** La herramienta suelta, recortada: la foto en varias capas para que tenga canto, y su sombra pegada al fondo. */
	private pieza(lado: number, x: Cosa, tumbada: boolean, buscada: boolean) {
		const g = new Group();
		void this.foto(x.portada, true).then((t) => {
			if (!this.vivo || !g.parent) return;
			this.pendiente = true;
			if (!t) {
				const f = this.ficha(lado * 0.8, null, x.nombre, false);
				f.position.z = 0.006;
				return void g.add(f);
			}
			const im = t.image as { width: number; height: number };
			const k = lado / Math.max(im.width, im.height);
			const plano = new PlaneGeometry(im.width * k, im.height * k);
			if (tumbada) {
				const s = new Mesh(plano, this.silueta(t, '#000000', 0.62, 3.2));
				s.position.set(lado * 0.02, -lado * 0.025, 0.001);
				s.scale.setScalar(1.05);
				g.add(s);
			}
			if (buscada) {
				// Su hueco en la espuma, encendido: la pieza está arriba
				const s = new Mesh(plano.clone(), this.silueta(t, `#${this.acento.getHexString()}`, 0.95, 0));
				s.position.z = 0.003;
				return void g.add(s);
			}
			const n = 6;
			const mat = new MeshBasicMaterial({ map: t, alphaTest: 0.4, alphaToCoverage: true, side: DoubleSide });
			mat.userData.propio = true;
			const m = new InstancedMesh(tumbada ? plano.clone() : plano, mat, n);
			const canto = Math.min(0.014, lado * 0.09);
			for (let i = 0; i < n; i++) {
				m.setMatrixAt(i, new Matrix4().makeTranslation(0, 0, 0.002 + (canto * i) / (n - 1)));
				m.setColorAt(i, new Color().setScalar(i === n - 1 ? 0.96 : 0.22 + 0.3 * (i / n)));
			}
			g.add(m);
		});
		return g;
	}
	/** Lo que se busca, en el aire y a buen tamaño: la propia pieza, con un resplandor detrás que la separa del fondo. */
	private flotante(lado: number, x: Cosa) {
		const g = new Group();
		void this.foto(x.portada, false).then((t) => {
			if (!this.vivo || !g.parent) return;
			this.pendiente = true;
			if (!t) return void g.add(this.ficha(lado * 0.8, null, x.nombre, true));
			const im = t.image as { width: number; height: number };
			const k = lado / Math.max(im.width, im.height);
			const plano = new PlaneGeometry(im.width * k, im.height * k);
			const nivel = Math.log2(Math.max(im.width, im.height) / 480);
			for (const [borrosa, escala, color, op] of [[5 + nivel, 1.3, '#ffffff', 0.75], [2.6 + nivel, 1.05, `#${this.acento.getHexString()}`, 0.95]] as const) {
				const s = new Mesh(plano.clone(), this.silueta(t, color, op, borrosa));
				s.scale.setScalar(escala);
				s.position.z = -0.012 * escala;
				s.renderOrder = 1;
				g.add(s);
			}
			const mat = new MeshBasicMaterial({ map: t, transparent: true, side: DoubleSide, toneMapped: false });
			mat.userData.propio = true;
			const p = new Mesh(plano, mat);
			p.renderOrder = 2;
			g.add(p);
		});
		return g;
	}
	/** La forma de una foto recortada, de un solo color y más o menos borrosa. */
	private silueta(map: Texture, color: string, opacity: number, borrosa: number) {
		const m = new MeshBasicMaterial({ map, color, opacity, transparent: true, depthWrite: false, side: DoubleSide });
		m.userData.propio = true;
		m.customProgramCacheKey = () => `silueta${borrosa}`;
		m.onBeforeCompile = (s) => (s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `diffuseColor.a*=texture2D(map,vMapUv,${borrosa.toFixed(1)}).a;${borrosa > 4 ? 'vec2 bo=min(vMapUv,1.-vMapUv); diffuseColor.a*=smoothstep(0.,.25,min(bo.x,bo.y));' : ''}`));
		return m;
	}
	/** Sombra redonda bajo lo que está de pie. */
	private pisada(w: number, d: number) {
		const m = new MeshBasicMaterial({ map: this.halo, color: '#000000', opacity: 0.6, transparent: true, depthWrite: false });
		m.userData.propio = true;
		const p = new Mesh(new PlaneGeometry(w, d), m);
		p.rotation.x = -Math.PI / 2;
		return p;
	}
	/** Una ficha clara con la foto (las herramientas negras no se verían sobre un fondo oscuro). */
	private ficha(lado: number, clave: string | null | undefined, nombre: string, grande: boolean) {
		const g = new Group();
		const r = lado * 0.09;
		const s = new Shape();
		const a = lado / 2;
		s.moveTo(-a + r, -a).lineTo(a - r, -a).quadraticCurveTo(a, -a, a, -a + r).lineTo(a, a - r).quadraticCurveTo(a, a, a - r, a).lineTo(-a + r, a).quadraticCurveTo(-a, a, -a, a - r).lineTo(-a, -a + r).quadraticCurveTo(-a, -a, -a + r, -a);
		const papel = new MeshBasicMaterial({ color: '#f1eee6', toneMapped: false, side: DoubleSide, transparent: true });
		papel.userData.propio = true;
		const fondo = new Mesh(new ShapeGeometry(s, 6), papel);
		g.add(fondo);
		if (grande) {
			const borde = new MeshBasicMaterial({ color: this.acento, toneMapped: false, side: DoubleSide, transparent: true });
			borde.userData.propio = true;
			const b = new Mesh(new ShapeGeometry(s, 6), borde);
			b.scale.setScalar(1.05);
			b.position.z = -0.003;
			g.add(b);
		}
		void this.foto(clave, !grande).then((t) => {
			if (!this.vivo || !g.parent) return;
			const mat = new MeshBasicMaterial({ transparent: true, toneMapped: false, side: DoubleSide });
			mat.userData.propio = true;
			let [w, h] = [1, 1];
			if (t) {
				const im = t.image as { width: number; height: number };
				const k = Math.max(im.width, im.height);
				[w, h] = [im.width / k, im.height / k];
				mat.map = t;
			} else mat.map = this.escrito(nombre);
			const p = new Mesh(new PlaneGeometry(lado * 0.88 * w, lado * 0.88 * h), mat);
			p.position.z = 0.002;
			g.add(p);
			this.pendiente = true;
		});
		return g;
	}
	/** Sin foto: su nombre. */
	private escrito(nombre: string) {
		const c = document.createElement('canvas');
		c.width = c.height = 256;
		const x = c.getContext('2d')!;
		x.fillStyle = '#23262a';
		x.font = '600 34px Inter, system-ui, sans-serif';
		x.textAlign = 'center';
		const lineas: string[] = [];
		for (const p of nombre.split(' ')) {
			const u = lineas.at(-1);
			if (u != null && x.measureText(`${u} ${p}`).width < 230) lineas[lineas.length - 1] = `${u} ${p}`;
			else lineas.push(p);
		}
		lineas.slice(0, 5).forEach((l, i, t) => x.fillText(l, 128, 140 + (i - (t.length - 1) / 2) * 40, 240));
		const t = propia(c);
		return t;
	}

	/** Pone lo que hay en ese nivel (cajas y cosas con su foto) y devuelve dónde está lo que se busca. */
	private llenar(g: Group, m: Mueble, nivel: number, r: Ranura, buscada: Cosa | null): Vector3 {
		const cajas = this.d.contenedores.filter((x) => x.muebleId === m.id && x.nivel === nivel).sort((a, b) => ordenLetra(a.letra, b.letra));
		const sueltas = this.d.cosas.filter((x) => x.muebleId === m.id && x.nivel === nivel && !x.contenedorId);
		let en = new Vector3(r.x, r.y, r.z);
		if (cajas.length) {
			const rej = conRejilla(m.tipo) ? rejillaBalda(cajas, true) : null;
			const cw = r.w / REJILLA.columnas;
			const uh = Math.min(r.h * 0.86, 0.6) / REJILLA.alturas;
			cajas.forEach((c, i) => {
				const p = rej?.get(c.id);
				const w = p ? p.ancho * cw - 0.015 : r.w / cajas.length - 0.02;
				const h = p ? p.alto * uh - 0.008 : Math.min(r.h * 0.6, 0.18);
				const x = p ? r.x - r.w / 2 + (p.columna - 1 + p.ancho / 2) * cw : r.x - r.w / 2 + ((i + 0.5) * r.w) / cajas.length;
				const y = r.y + (p ? p.piso * uh : 0);
				const es = c.id === buscada?.contenedorId;
				const l = new Lote().de('goma').canto(0.012);
				l.caja(w, h, r.d * 0.82, x, y + h / 2, r.z, es ? '#f0a814' : '#5d666e').caja(w + 0.006, 0.012, r.d * 0.82 + 0.006, x, y + h - 0.01, r.z, es ? '#ffc74d' : '#79838c');
				g.add(l.malla(this.matAbierto));
				const t = this.cartel(c.nombre || c.letra, w * 0.86, Math.min(h * 0.55, 0.09), es);
				t.position.set(x, y + h * 0.48, r.z + r.d * 0.41 + 0.004);
				g.add(t);
				if (es) en = new Vector3(x, y + h, r.z);
			});
		}
		if (sueltas.length && !(cajas.length && buscada?.contenedorId)) {
			// La que se busca, primero en el centro; las demás alrededor
			const n = Math.min(sueltas.length, 40);
			const lista = [...sueltas.filter((x) => x.id === buscada?.id), ...sueltas.filter((x) => x.id !== buscada?.id)].slice(0, n);
			if (r.modo === 'cajon') {
				const filas = Math.max(1, Math.round(Math.sqrt((n * r.d) / r.w)));
				const cols = Math.ceil(n / filas);
				const [cw, cd] = [r.w / cols, r.d / filas];
				const lado = Math.min(cw, cd) * 0.92;
				const huecos = Array.from({ length: cols * filas }, (_, i) => ({ x: r.x - r.w / 2 + ((i % cols) + 0.5) * cw, z: r.z - r.d / 2 + (Math.floor(i / cols) + 0.5) * cd })).sort((a, b) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z));
				lista.forEach((x, i) => {
					const h = huecos[i];
					const es = x.id === buscada?.id;
					if (es) en = new Vector3(h.x, r.y + 0.03, h.z);
					const f = this.pieza(lado, x, true, es);
					f.rotation.x = -Math.PI / 2;
					f.position.set(h.x, r.y + 0.012, h.z);
					g.add(f);
				});
			} else {
				const lado = Math.min(r.h * 0.8, 0.26, (r.w / Math.min(n, 6)) * 0.95);
				const cols = Math.max(1, Math.floor(r.w / (lado * 1.04)));
				lista.forEach((x, i) => {
					const fila = Math.floor(i / cols);
					const enFila = Math.min(cols, n - fila * cols);
					// En la fila, del centro hacia fuera
					const k = i % cols;
					const orden = (k % 2 ? 1 : -1) * Math.ceil(k / 2);
					const px = r.x + (orden + (enFila % 2 ? 0 : 0.5)) * lado * 1.04;
					const z = r.modo === 'panel' ? r.z : r.z + r.d / 2 - 0.05 - fila * 0.07;
					const es = x.id === buscada?.id;
					if (es) en = new Vector3(px, r.y, z);
					if (cajas.length && !es) return;
					const f = this.pieza(lado, x, false, es);
					f.position.set(limitar(px, r.x - r.w / 2 + lado / 2, r.x + r.w / 2 - lado / 2), r.y + lado / 2 + 0.004, z);
					f.rotation.x = r.modo === 'panel' ? 0 : -0.12;
					if (r.modo !== 'panel') {
						const s = this.pisada(lado * 1.05, 0.09);
						s.position.set(f.position.x, r.y + 0.003, z);
						g.add(s);
					}
					g.add(f);
				});
			}
		}
		return en;
	}
	private cartel(texto: string, w: number, h: number, es: boolean) {
		const c = document.createElement('canvas');
		c.height = 64;
		c.width = Math.round((64 * w) / h);
		const x = c.getContext('2d')!;
		x.fillStyle = es ? '#17130a' : '#eceae4';
		let t = 44;
		do x.font = `700 ${t}px Inter, system-ui, sans-serif`;
		while (x.measureText(texto).width > c.width - 8 && (t -= 2) > 14);
		x.textAlign = 'center';
		x.textBaseline = 'middle';
		x.fillText(texto, c.width / 2, 33, c.width - 4);
		const tx = propia(c);
		const mat = new MeshBasicMaterial({ map: tx, transparent: true, toneMapped: false });
		mat.userData.propio = true;
		return new Mesh(new PlaneGeometry(w, h), mat);
	}

	/** La foto sale de su sitio entre chispas y se queda flotando de cara. */
	private async sacarFoto(c: Cosa, desde: Vector3, hasta: Vector3, lado: number, ms: number) {
		const g = new Group();
		this.escena.add(g);
		this.heroe = g;
		g.add(this.flotante(lado, c));
		const haz = this.haz(lado * 0.42, Math.max(0.12, hasta.y - desde.y));
		haz.visible = hasta.y > desde.y;
		haz.position.copy(desde);
		this.senales.add(haz);
		const n = 34;
		const semillas = Array.from({ length: n }, (_, i) => (i * 0.618) % 1);
		const pos = new Float32Array(n * 3);
		for (let i = 0; i < n; i++) {
			const [a, r] = [i * 2.4, lado * (0.25 + 0.45 * semillas[i])];
			pos.set([Math.cos(a) * r, 0, Math.sin(a) * r], i * 3);
		}
		const pg = new BufferGeometry();
		pg.setAttribute('position', new BufferAttribute(pos, 3));
		const pm = new PointsMaterial({ map: this.halo, color: this.acento, size: 0.026, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false });
		pm.userData.propio = true;
		this.chispas = new Points(pg, pm);
		this.chispas.position.copy(desde);
		this.chispas.userData = { alto: Math.max(0.3, hasta.y - desde.y + lado * 0.6), semillas };
		this.escena.add(this.chispas);
		if (!this.reducido) this.continuo = 1;
		g.quaternion.copy(this.cam.quaternion);
		return this.anima(
			ms,
			(k) => {
				g.position.lerpVectors(desde, hasta, k);
				g.userData.y = g.position.y;
				g.scale.setScalar(Math.max(0.02, k));
				(haz.material as MeshBasicMaterial).opacity = 0.09 * Math.min(1, k * 1.4);
			},
			rebote
		);
	}

	// ─── Tocar y medidas ─────────────────────────────────────────────────────

	private escuchar() {
		const ray = new Raycaster();
		let abajo: { x: number; y: number; t: number } | null = null;
		const d = (e: PointerEvent) => (abajo = { x: e.clientX, y: e.clientY, t: performance.now() });
		const u = (e: PointerEvent) => {
			const a = abajo;
			abajo = null;
			if (!a || this.destino || Math.hypot(e.clientX - a.x, e.clientY - a.y) > 7 || performance.now() - a.t > 600) return;
			const r = this.lienzo.getBoundingClientRect();
			ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.cam);
			const t = ray.intersectObjects(this.tocables.filter((m) => this.viendoPlanta == null || m.userData.planta === this.viendoPlanta))[0];
			if (t) this.alTocar(t.object.userData.muebleId);
		};
		const perdido = (e: Event) => e.preventDefault();
		this.lienzo.addEventListener('pointerdown', d);
		this.lienzo.addEventListener('pointerup', u);
		this.lienzo.addEventListener('webglcontextlost', perdido);
		const ro = new ResizeObserver(() => this.redimensionar());
		ro.observe(this.lienzo.parentElement ?? this.lienzo);
		this.limpiar.push(() => ro.disconnect(), () => this.lienzo.removeEventListener('pointerdown', d), () => this.lienzo.removeEventListener('pointerup', u), () => this.lienzo.removeEventListener('webglcontextlost', perdido));
	}
	private primera = true;
	private nitidez = Math.min(window.devicePixelRatio || 1, 2);
	redimensionar() {
		const p = this.lienzo.parentElement ?? this.lienzo;
		const [w, h] = [p.clientWidth, p.clientHeight];
		if (!w || !h) return;
		if (this.primera) (this.r.setPixelRatio(this.nitidez), (this.primera = false));
		this.r.setSize(w, h, false);
		this.cam.aspect = w / h;
		this.cam.fov = this.alargada ? 58 : 44;
		this.cam.updateProjectionMatrix();
		this.pendiente = true;
	}
	destruir() {
		this.vivo = false;
		this.turno++;
		cancelAnimationFrame(this.marco);
		for (const f of this.limpiar) f();
		this.control.dispose();
		this.escena.traverse((o) => {
			const m = o as Mesh;
			m.geometry?.dispose();
			for (const x of [m.material].flat()) (x as Material | undefined)?.dispose?.();
		});
		for (const t of this.fotos.values()) void t.then((x) => x?.dispose());
		this.espejo.dispose();
		this.horno?.tirar();
		this.hornoAbierto?.tirar();
		this.com.uTexturas.value?.dispose();
		this.escena.environment?.dispose();
		this.r.dispose();
		this.r.forceContextLoss();
	}
	/** Para las pruebas: qué hay en pantalla. */
	get estado() {
		return { destino: this.destino, parada: this.enParada, abierto: this.abierto?.m.codigo ?? null, dibujos: this.r.info.render.calls, triangulos: this.r.info.render.triangles, camara: this.cam.position.toArray().map((v) => Math.round(v * 100) / 100) };
	}
}

/** Se mira desde arriba: cajones, cestas y tableros. */
const esAbierta = (r: Ranura) => r.modo === 'cajon';

/** ¿Puede este aparato con el 3D? */
export function hay3D(): boolean {
	try {
		const c = document.createElement('canvas');
		return !!(c.getContext('webgl2') ?? null);
	} catch {
		return false;
	}
}

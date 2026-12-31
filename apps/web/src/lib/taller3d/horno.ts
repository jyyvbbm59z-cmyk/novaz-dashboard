// La luz, calculada de verdad pero una sola vez: se ilumina el taller desde muchos sitios (el cielo entero, una claraboya y
// los techos bajos del altillo y el almacén), se mira desde cada uno qué queda en sombra y se guarda la suma en un mapa.
// Después cada imagen solo lee ese mapa: sombras suaves y de contacto sin que el móvil las calcule cada vez.
import {
	CustomBlending,
	DepthTexture,
	DoubleSide,
	HalfFloatType,
	LinearFilter,
	Matrix4,
	Mesh,
	MeshBasicMaterial,
	NearestFilter,
	NoBlending,
	OneFactor,
	OrthographicCamera,
	PerspectiveCamera,
	PlaneGeometry,
	Scene,
	ShaderMaterial,
	UnsignedIntType,
	Vector3,
	WebGLRenderTarget,
	type BufferAttribute,
	type Camera,
	type WebGLRenderer
} from 'three';
import type { Cara } from './piezas';

/** Coloca todas las caras en un cuadrado, a la mayor resolución que quepa. */
export function repartir(mallas: Mesh[], lado: number) {
	// Los metros de cada cara se guardan: las mallas se vuelven a colocar cada vez que cambia algo
	for (const { geometry: g } of mallas) {
		const a = g.getAttribute('enLuz') as BufferAttribute;
		if (g.userData.metros) a.array.set(g.userData.metros);
		else g.userData.metros = a.array.slice();
	}
	const caras = mallas.flatMap((m) => (m.geometry.userData.caras as Cara[]).map((c) => ({ c, luz: m.geometry.getAttribute('enLuz') as BufferAttribute, x: 0, y: 0, giro: c.h > c.w })));
	const HUECO = 4;
	caras.sort((a, b) => Math.min(b.c.w, b.c.h) - Math.min(a.c.w, a.c.h));
	const px = (m: number, s: number) => Math.min(lado - HUECO, Math.max(2, Math.ceil(m * s))) + HUECO;
	const cabe = (s: number) => {
		let [x, y, alto] = [0, 0, 0];
		for (const f of caras) {
			const w = px(Math.max(f.c.w, f.c.h), s);
			const h = px(Math.min(f.c.w, f.c.h), s);
			if (x + w > lado) ((x = 0), (y += alto), (alto = 0));
			alto ||= h;
			if (y + h > lado) return false;
			((f.x = x), (f.y = y));
			x += w;
		}
		return true;
	};
	let [a, b] = [1, 900];
	while (b - a > 0.5) {
		const s = (a + b) / 2;
		if (cabe(s)) a = s;
		else b = s;
	}
	cabe(a);
	for (const f of caras) {
		const [w, h] = [px(Math.max(f.c.w, f.c.h), a) - HUECO, px(Math.min(f.c.w, f.c.h), a) - HUECO];
		for (let i = f.c.ini; i < f.c.fin; i++) {
			const [u, v] = [f.luz.getX(i) / f.c.w, f.luz.getY(i) / f.c.h];
			f.luz.setXY(i, (f.x + HUECO / 2 + (f.giro ? v : u) * w) / lado, (f.y + HUECO / 2 + (f.giro ? u : v) * h) / lado);
		}
		f.luz.needsUpdate = true;
	}
}

const SOMBRA = 2048;
const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
const pantalla = new Mesh(new PlaneGeometry(2, 2));
pantalla.frustumCulled = false;
const VERTICE = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';

interface Muestra {
	dir?: Vector3;
	punto?: Vector3;
	/** Rebote: el suelo iluminado alumbra hacia arriba. */
	rebote?: boolean;
	/** Relleno: alumbra lo que recibe sin que lo tape nada más. */
	relleno?: boolean;
	luz: [number, number, number];
}
const vdc = (i: number) => {
	let [r, f] = [0, 0.5];
	for (let k = i; k; k >>= 1, f /= 2) r += (k & 1) * f;
	return r;
};
/** De dónde viene la luz. Van barajadas: con pocas ya se parece al resultado. */
export interface Zona3 {
	x0: number;
	x1: number;
	z0: number;
	z1: number;
	y: number;
}
function muestras(n: number, lamparas: Zona3[], local: Zona3, frente: Vector3 | null): Muestra[] {
	const out: Muestra[] = [];
	const [cielo, sol] = [Math.round(n * 0.43), Math.round(n * 0.15)];
	for (let i = 0; i < cielo; i++) {
		const y = 0.12 + 0.88 * ((i + 0.5) / cielo);
		const a = i * 2.39996;
		const r = Math.sqrt(1 - y * y);
		const k = (0.62 * 1.8) / cielo;
		out.push({ dir: new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), luz: [k * 0.94, k * 0.99, k * 1.07] });
	}
	for (let i = 0; i < sol; i++) {
		const [a, r] = [i * 2.39996, 0.16 * Math.sqrt((i + 0.5) / sol)];
		const k = 0.78 / sol;
		out.push({ dir: new Vector3(-0.55 + Math.cos(a) * r, 1, -0.42 + Math.sin(a) * r).normalize(), luz: [k * 1.1, k, k * 0.86] });
	}
	// Techos bajos: su propia luz, repartida por el techo entero (no se ve de dónde sale)
	lamparas.forEach(({ x0, x1, z0, z1, y }, j) => {
		const techo = Math.round(n * (j ? 0.09 : 0.16));
		for (let i = 0; i < techo; i++) {
			const k = (0.55 * (x1 - x0) * (z1 - z0)) / (techo * Math.PI);
			out.push({ punto: new Vector3(x0 + (x1 - x0) * vdc(i + 1), y, z0 + ((z1 - z0) * (i + 0.5)) / techo), luz: [k * 1.03, k, k * 0.93] });
		}
	});
	// Como en un estudio: una pantalla grande y suave desde donde se mira
	const relleno = frente ? Math.round(n * 0.14) : 0;
	for (let i = 0; i < relleno; i++) {
		const [a, r] = [i * 2.39996, 0.55 * Math.sqrt((i + 0.5) / relleno)];
		const k = 0.36 / relleno;
		out.push({ relleno: true, dir: new Vector3(frente!.x - frente!.z * Math.cos(a) * r, 0.75 + Math.sin(a) * r, frente!.z + frente!.x * Math.cos(a) * r).normalize(), luz: [k, k, k * 0.98] });
	}
	const rebotes = Math.round(n * 0.17);
	for (let i = 0; i < rebotes; i++) {
		const k = (0.24 * (local.x1 - local.x0) * (local.z1 - local.z0)) / (rebotes * Math.PI);
		out.push({ rebote: true, punto: new Vector3(local.x0 + (local.x1 - local.x0) * vdc(i + 1), local.y, local.z0 + ((local.z1 - local.z0) * (i + 0.5)) / rebotes), luz: [k * 1.02, k, k * 0.96] });
	}
	return out.map((m, i) => ({ m, o: (i * 0.618034) % 1 })).sort((a, b) => a.o - b.o).map((x) => x.m);
}

export class Horno {
	readonly mapa: WebGLRenderTarget;
	private suma: WebGLRenderTarget;
	private sombra: WebGLRenderTarget;
	private hacen = new Scene();
	private reciben = new Scene();
	private lista: Muestra[];
	private hechas = 0;
	private soloHondo = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide });
	private horneo = new ShaderMaterial({
		uniforms: { hondo: { value: null }, luzM: { value: new Matrix4() }, de: { value: new Vector3() }, punto: { value: 0 }, luz: { value: new Vector3() } },
		vertexShader: 'attribute vec2 enLuz; varying vec3 p; varying vec3 n; void main(){ p=(modelMatrix*vec4(position,1.)).xyz; n=normalize(mat3(modelMatrix)*normal); gl_Position=vec4(enLuz*2.-1.,0.,1.); }',
		fragmentShader: `uniform highp sampler2D hondo; uniform mat4 luzM; uniform vec3 de, luz; uniform float punto; varying vec3 p; varying vec3 n;
			void main(){ vec3 N=normalize(n), L=de; float k=1.;
				if(punto>.5){ L=de-p; float d=length(L); L/=d; k=punto>1.5? max(-L.y,0.)/max(d*d,1.) : max(L.y,0.)/max(d*d,.12); }
				float c=dot(N,L); float v=0.;
				if(c>0. && k>0.){ vec4 q=luzM*vec4(p+N*.012+L*.006,1.); q.xyz=q.xyz/q.w*.5+.5;
					v=(q.x<0.||q.x>1.||q.y<0.||q.y>1.)? (punto>.5?0.:1.) : step(q.z-(punto>.5?.00002:.0003),texture2D(hondo,q.xy).r); }
				gl_FragColor=vec4(luz*max(c,0.)*k*v,1.); }`,
		blending: CustomBlending,
		blendSrc: OneFactor,
		blendDst: OneFactor,
		depthTest: false,
		depthWrite: false,
		side: DoubleSide
	});
	/** Pasa la suma al mapa: la normaliza, le da la luz de rebote y rellena los bordes para que no se cuele el negro. */
	private revelado = new ShaderMaterial({
		uniforms: { suma: { value: null }, k: { value: 1 }, paso: { value: 0 } },
		vertexShader: VERTICE,
		fragmentShader: `uniform sampler2D suma; uniform float k, paso; varying vec2 u;
			void main(){ vec4 s=texture2D(suma,u);
				if(s.a<.5){ s=vec4(0.); for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){ vec4 t=texture2D(suma,u+vec2(x,y)*paso); if(t.a>.5) s+=t/float(x*x+y*y); } }
				vec3 c=s.a>0.? s.rgb/s.a*k : vec3(0.);
				gl_FragColor=vec4(c*1.02+vec3(.045,.046,.048),1.); }`,
		blending: NoBlending,
		depthTest: false,
		depthWrite: false
	});

	/** `hacen` sombra y `reciben` luz. Lo que se mueva después conserva la luz de donde esté ahora. */
	constructor(
		private r: WebGLRenderer,
		hacen: Mesh[],
		reciben: Mesh[],
		lado: number,
		n: number,
		private centro: Vector3,
		private radio: number,
		lamparas: Zona3[],
		local: Zona3,
		frente: Vector3 | null = null
	) {
		const op = { type: HalfFloatType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter } as const;
		this.suma = new WebGLRenderTarget(lado, lado, op);
		this.mapa = new WebGLRenderTarget(lado, lado, { ...op, minFilter: LinearFilter, magFilter: LinearFilter });
		this.sombra = new WebGLRenderTarget(SOMBRA, SOMBRA, { depthTexture: new DepthTexture(SOMBRA, SOMBRA, UnsignedIntType), minFilter: NearestFilter, magFilter: NearestFilter });
		const gemela = (m: Mesh) => {
			m.updateWorldMatrix(true, false);
			const g = new Mesh(m.geometry);
			g.matrixAutoUpdate = g.matrixWorldAutoUpdate = false;
			g.matrixWorld.copy(m.matrixWorld);
			g.frustumCulled = false;
			return g;
		};
		const mias = new Set(reciben);
		this.hacen.add(...hacen.map((m) => Object.assign(gemela(m), { userData: { mia: mias.has(m) } })));
		this.reciben.add(...reciben.map(gemela));
		this.hacen.overrideMaterial = this.soloHondo;
		this.reciben.overrideMaterial = this.horneo;
		this.horneo.uniforms.hondo.value = this.sombra.depthTexture;
		this.revelado.uniforms.suma.value = this.suma.texture;
		this.revelado.uniforms.paso.value = 1 / lado;
		this.lista = muestras(n, lamparas, local, frente);
		const antes = r.getClearAlpha();
		r.setClearAlpha(0);
		r.setRenderTarget(this.suma);
		r.clear();
		r.setClearAlpha(antes);
		r.setRenderTarget(null);
	}
	get listo() {
		return this.hechas >= this.lista.length;
	}
	/** Unas cuantas luces más. */
	paso(cuantas: number) {
		if (this.listo) return;
		const { r } = this;
		const auto = r.autoClear;
		const orto = new OrthographicCamera(-this.radio, this.radio, this.radio, -this.radio, 0.1, 60);
		const foco = new PerspectiveCamera(140, 1, 0.03, 20);
		r.autoClear = false;
		for (const m of this.lista.slice(this.hechas, this.hechas + cuantas)) {
			let c: Camera = orto;
			if (m.dir) orto.position.copy(this.centro).addScaledVector(m.dir, 28);
			else (c = foco), foco.position.copy(m.punto!);
			c.up.set(0, 0, 1);
			c.lookAt(m.dir ? this.centro : new Vector3(m.punto!.x, m.rebote ? 9 : -9, m.punto!.z + 0.0001));
			c.updateMatrixWorld();
			for (const g of this.hacen.children) g.visible = !m.relleno || g.userData.mia;
			r.setRenderTarget(this.sombra);
			r.clear();
			r.render(this.hacen, c);
			const u = this.horneo.uniforms;
			u.luzM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
			u.de.value.copy(m.dir ?? m.punto);
			u.punto.value = m.dir ? 0 : m.rebote ? 2 : 1;
			u.luz.value.set(...m.luz);
			r.setRenderTarget(this.suma);
			r.render(this.reciben, cam);
			this.hechas++;
		}
		// En la suma, la transparencia cuenta las pasadas: el color ya va repartido entre todas
		this.revelado.uniforms.k.value = this.lista.length;
		pantalla.material = this.revelado;
		r.setRenderTarget(this.mapa);
		r.render(pantalla, cam);
		r.setRenderTarget(null);
		r.autoClear = auto;
		if (this.listo) this.apagar();
	}
	private apagar() {
		this.suma.dispose();
		this.sombra.depthTexture?.dispose();
		this.sombra.dispose();
		this.horneo.dispose();
		this.revelado.dispose();
		this.soloHondo.dispose();
	}
	tirar() {
		if (!this.listo) this.apagar();
		this.hechas = this.lista.length;
		this.mapa.dispose();
	}
}

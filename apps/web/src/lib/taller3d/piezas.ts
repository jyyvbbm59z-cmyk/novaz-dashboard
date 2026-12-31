// Geometría para el móvil: todo lo que comparte material se funde en una malla. Cada vértice lleva su color, su material
// (capa de la textura), sus metros de textura y su sitio en el mapa de luz, donde se guarda la iluminación ya calculada.
import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Mesh, Quaternion, ShapeUtils, Vector2, Vector3, type Material } from 'three';

/** El orden es el de las capas de la textura (materiales.ts). */
export const CAPAS = ['pintura', 'hormigon', 'madera', 'chapa', 'acero', 'goma', 'cuero', 'espuma', 'asfalto'] as const;
export type Capa = (typeof CAPAS)[number];
export type Giro = [number, number, number];
/** Un trozo del mapa de luz: los vértices que lo usan y lo que mide en metros. */
export interface Cara {
	ini: number;
	fin: number;
	w: number;
	h: number;
}

const v = new Vector3();
const c = new Color();
const q = new Quaternion();
const e = new Euler();
const UNO = new Vector3(1, 1, 1);
/** Acero a la vista: tiradores, tubos… */
export const ACERO = '#c9cdd1';

type P3 = [number, number, number];
interface Punto {
	p: P3;
	n: P3;
	uv: [number, number];
	l: [number, number];
}

/** Una tanda de piezas que acaba siendo una sola malla. */
export class Lote {
	private pos: number[] = [];
	private nor: number[] = [];
	private col: number[] = [];
	private uv: number[] = [];
	private luz: number[] = [];
	private cap: number[] = [];
	private caras: Cara[] = [];
	private m = new Matrix4();
	private t = new Matrix4();
	private capa: Capa = 'chapa';
	private num = 0;
	private semilla = 0;
	private radio = 0.005;

	/** De qué es lo que se añada a partir de aquí. */
	de(capa: Capa) {
		this.capa = capa;
		return this;
	}
	/** Cuánto se redondean las aristas (cojines: varios centímetros). */
	canto(radio = 0.005) {
		this.radio = radio;
		return this;
	}
	private empezar(local: Matrix4 | null, color: string) {
		this.t.copy(this.m);
		if (local) this.t.multiply(local);
		c.set(color);
		this.num = CAPAS.indexOf(color === ACERO ? 'acero' : this.capa);
		// Cada pieza coge otro trozo de la textura: así no se ve repetida
		this.semilla = (this.semilla + 0.618) % 1;
	}
	private vertice(a: Punto) {
		v.set(...a.p).applyMatrix4(this.t);
		this.pos.push(v.x, v.y, v.z);
		v.set(...a.n).transformDirection(this.t);
		this.nor.push(v.x, v.y, v.z);
		this.col.push(c.r, c.g, c.b);
		this.uv.push(a.uv[0] + this.semilla * 7, a.uv[1] + this.semilla * 13);
		this.luz.push(a.l[0], a.l[1]);
		this.cap.push(this.num);
	}
	/** Triángulo mirando hacia donde diga la suma de sus normales. */
	private tri(a: Punto, b: Punto, d: Punto) {
		const [x, y] = [a.p, b.p];
		const z = d.p;
		const u = [y[0] - x[0], y[1] - x[1], y[2] - x[2]];
		const w = [z[0] - x[0], z[1] - x[1], z[2] - x[2]];
		const s = (u[1] * w[2] - u[2] * w[1]) * (a.n[0] + b.n[0] + d.n[0]) + (u[2] * w[0] - u[0] * w[2]) * (a.n[1] + b.n[1] + d.n[1]) + (u[0] * w[1] - u[1] * w[0]) * (a.n[2] + b.n[2] + d.n[2]);
		this.vertice(a);
		if (s >= 0) (this.vertice(b), this.vertice(d));
		else (this.vertice(d), this.vertice(b));
	}
	private cuadro(a: Punto, b: Punto, d: Punto, f: Punto) {
		this.tri(a, b, d);
		this.tri(a, d, f);
	}
	private cara(w: number, h: number, f: () => void) {
		const ini = this.luz.length / 2;
		f();
		this.caras.push({ ini, fin: this.luz.length / 2, w, h });
	}

	/** Caja centrada en x, y, z, con las aristas matadas para que cojan luz. */
	caja(w: number, h: number, d: number, x: number, y: number, z: number, color: string, giro?: Giro) {
		if (giro) q.setFromEuler(e.set(...giro));
		else q.identity();
		this.empezar(new Matrix4().compose(new Vector3(x, y, z), q, UNO), color);
		const m: P3 = [Math.max(w, 0.001) / 2, Math.max(h, 0.001) / 2, Math.max(d, 0.001) / 2];
		const min = Math.min(...m) * 2;
		const b = min < 0.01 ? 0 : Math.min(this.radio, min * (this.radio > 0.01 ? 0.42 : 0.22));
		const punto = (i: number, si: number, u: number, su: number, k: number, sk: number): Punto => {
			const p: P3 = [0, 0, 0];
			const n: P3 = [0, 0, 0];
			p[i] = si * m[i];
			p[u] = su * (m[u] - b);
			p[k] = sk * (m[k] - b);
			n[i] = si;
			// La veta, a lo largo
			const [a, t] = m[u] >= m[k] ? [u, k] : [k, u];
			const [lu, lk] = u < k ? [u, k] : [k, u];
			return { p, n, uv: [p[a] + m[a], p[t] + m[t]], l: [p[lu] + m[lu], p[lk] + m[lk]] };
		};
		for (let i = 0; i < 3; i++) {
			const [u, k] = [(i + 1) % 3, (i + 2) % 3];
			const [lu, lk] = u < k ? [u, k] : [k, u];
			for (const s of [-1, 1])
				this.cara(m[lu] * 2, m[lk] * 2, () => {
					this.cuadro(punto(i, s, u, -1, k, -1), punto(i, s, u, 1, k, -1), punto(i, s, u, 1, k, 1), punto(i, s, u, -1, k, 1));
					if (!b) return;
					// Los biseles que da esta cara a la siguiente; usan la luz de esta
					for (const su of [-1, 1]) {
						const [a1, a2] = [punto(i, s, u, su, k, -1), punto(i, s, u, su, k, 1)];
						const [b1, b2] = [punto(u, su, i, s, k, -1), punto(u, su, i, s, k, 1)];
						for (const [bb, aa] of [[b1, a1], [b2, a2]]) ((bb.l = aa.l), (bb.uv = aa.uv));
						this.cuadro(a1, a2, b2, b1);
						if (i === 0)
							for (const sk of [-1, 1]) {
								const a = punto(i, s, u, su, k, sk);
								const y = punto(u, su, i, s, k, sk);
								const z = punto(k, sk, i, s, u, su);
								y.l = z.l = a.l;
								y.uv = z.uv = a.uv;
								this.tri(a, y, z);
							}
					}
				});
		}
		return this;
	}
	/** Cilindro a lo largo de un eje. */
	cil(r: number, largo: number, eje: 'x' | 'y' | 'z', x: number, y: number, z: number, color: string) {
		q.setFromEuler(e.set(eje === 'z' ? Math.PI / 2 : 0, 0, eje === 'x' ? Math.PI / 2 : 0));
		this.empezar(new Matrix4().compose(new Vector3(x, y, z), q, UNO), color);
		const N = r > 0.08 ? 32 : r > 0.02 ? 18 : 10;
		const H = largo / 2;
		const b = Math.min(0.006, r * 0.2, H * 0.4);
		const vuelta = 2 * Math.PI * r;
		const lado = (i: number, s: number): Punto => {
			const a = (i / N) * 2 * Math.PI;
			return { p: [Math.cos(a) * r, s * (H - b), Math.sin(a) * r], n: [Math.cos(a), 0, Math.sin(a)], uv: [s * H + H, (i / N) * vuelta], l: [(i / N) * vuelta, s * H + H] };
		};
		this.cara(vuelta, largo, () => {
			for (let i = 0; i < N; i++) this.cuadro(lado(i, -1), lado(i + 1, -1), lado(i + 1, 1), lado(i, 1));
		});
		for (const s of [-1, 1]) {
			const tapa = (i: number, k: number): Punto => {
				const a = (i / N) * 2 * Math.PI;
				const [px, pz] = [Math.cos(a) * k, Math.sin(a) * k];
				return { p: [px, s * H, pz], n: [0, s, 0], uv: [px + r, pz + r], l: [px + r, pz + r] };
			};
			this.cara(2 * r, 2 * r, () => {
				for (let i = 0; i < N; i++) {
					this.tri(tapa(0, 0), tapa(i, r - b), tapa(i + 1, r - b));
					const [a1, a2] = [tapa(i, r - b), tapa(i + 1, r - b)];
					const [b1, b2] = [lado(i, s), lado(i + 1, s)];
					for (const [bb, aa] of [[b1, a1], [b2, a2]]) ((bb.l = aa.l), (bb.uv = aa.uv));
					this.cuadro(a1, a2, b2, b1);
				}
			});
		}
		return this;
	}
	/** Una planta (puntos x, y del plano) levantada desde `y0` hasta `y0 + alto`. */
	prisma(planta: [number, number][], y0: number, alto: number, color: string) {
		this.empezar(null, color);
		const xs = planta.map((p) => p[0]);
		const zs = planta.map((p) => p[1]);
		const [x0, z0] = [Math.min(...xs), Math.min(...zs)];
		const area = ShapeUtils.area(planta.map(([a, b]) => new Vector2(a, b)));
		const tris = ShapeUtils.triangulateShape(planta.map(([a, b]) => new Vector2(a, b)), []);
		for (const s of y0 > 0.5 ? [1, -1] : [1])
			this.cara(Math.max(...xs) - x0, Math.max(...zs) - z0, () => {
				const p = (i: number): Punto => ({ p: [planta[i][0], s > 0 ? y0 + alto : y0, planta[i][1]], n: [0, s, 0], uv: [planta[i][0], planta[i][1]], l: [planta[i][0] - x0, planta[i][1] - z0] });
				for (const [a, b, d] of tris) this.tri(p(a), p(b), p(d));
			});
		planta.forEach((a, i) => {
			const b = planta[(i + 1) % planta.length];
			const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
			if (L < 1e-4) return;
			const g = area > 0 ? 1 : -1;
			const n: P3 = [(g * (b[1] - a[1])) / L, 0, (-g * (b[0] - a[0])) / L];
			const p = (o: [number, number], u: number, y: number): Punto => ({ p: [o[0], y0 + y, o[1]], n, uv: [u, y0 + y], l: [u, y] });
			this.cara(L, alto, () => this.cuadro(p(a, 0, 0), p(b, L, 0), p(b, L, alto), p(a, 0, alto)));
		});
		return this;
	}
	/** Lo que se añada dentro va en coordenadas de un objeto puesto en x, y, z y girado. */
	en(x: number, y: number, z: number, grados: number, f: () => void) {
		const antes = this.m.clone();
		this.m.multiply(new Matrix4().makeTranslation(x, y, z)).multiply(new Matrix4().makeRotationY((grados * Math.PI) / 180));
		f();
		this.m.copy(antes);
		return this;
	}
	get vacio() {
		return !this.pos.length;
	}
	malla(material: Material): Mesh {
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
		g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
		g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
		g.setAttribute('metros', new BufferAttribute(new Float32Array(this.uv), 2));
		g.setAttribute('enLuz', new BufferAttribute(new Float32Array(this.luz), 2));
		g.setAttribute('capa', new BufferAttribute(new Float32Array(this.cap), 1));
		g.userData.caras = this.caras;
		return new Mesh(g, material);
	}
}

/** Aclara u oscurece un color. */
export const tono = (color: string, k: number) => `#${new Color(color).multiplyScalar(k).getHexString()}`;

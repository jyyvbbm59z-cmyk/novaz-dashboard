// Geometría barata para el móvil: todo lo que comparte material se funde en una sola malla con el color en los vértices.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Euler, ExtrudeGeometry, Matrix4, Mesh, Quaternion, Shape, Vector2, Vector3, type Material } from 'three';

const plana = (g: BufferGeometry) => {
	const s = g.index ? g.toNonIndexed() : g;
	return { p: s.getAttribute('position').array as Float32Array, n: s.getAttribute('normal').array as Float32Array };
};
const CAJA = plana(new BoxGeometry(1, 1, 1));
const CILINDRO = plana(new CylinderGeometry(1, 1, 1, 18));

const v = new Vector3();
const c = new Color();
const q = new Quaternion();
const e = new Euler();

export type Giro = [number, number, number];

/** Una tanda de piezas que acaba siendo una sola malla. */
export class Lote {
	private pos: number[] = [];
	private nor: number[] = [];
	private col: number[] = [];
	private m = new Matrix4();

	private meter(g: { p: Float32Array; n: Float32Array }, local: Matrix4, color: string) {
		const t = new Matrix4().multiplyMatrices(this.m, local);
		const nm = new Matrix4().copy(t).invert().transpose();
		c.set(color);
		for (let i = 0; i < g.p.length; i += 3) {
			v.set(g.p[i], g.p[i + 1], g.p[i + 2]).applyMatrix4(t);
			this.pos.push(v.x, v.y, v.z);
			v.set(g.n[i], g.n[i + 1], g.n[i + 2]).transformDirection(nm);
			this.nor.push(v.x, v.y, v.z);
			this.col.push(c.r, c.g, c.b);
		}
	}
	/** Caja centrada en x, y, z. */
	caja(w: number, h: number, d: number, x: number, y: number, z: number, color: string, giro?: Giro) {
		if (giro) q.setFromEuler(e.set(...giro));
		else q.identity();
		this.meter(CAJA, new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001))), color);
		return this;
	}
	/** Cilindro a lo largo de un eje. */
	cil(r: number, largo: number, eje: 'x' | 'y' | 'z', x: number, y: number, z: number, color: string) {
		q.setFromEuler(e.set(eje === 'z' ? Math.PI / 2 : 0, 0, eje === 'x' ? Math.PI / 2 : 0));
		this.meter(CILINDRO, new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(r, largo, r)), color);
		return this;
	}
	/** Una planta (puntos x, y del plano) levantada desde `y0` hasta `y0 + alto`. */
	prisma(planta: [number, number][], y0: number, alto: number, color: string) {
		const g = new ExtrudeGeometry(new Shape(planta.map(([x, y]) => new Vector2(x, -y))), { depth: alto, bevelEnabled: false });
		g.rotateX(-Math.PI / 2);
		this.meter(plana(g), new Matrix4().makeTranslation(0, y0, 0), color);
		g.dispose();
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
	malla(material: Material, sombra = true): Mesh {
		const g = new BufferGeometry();
		g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
		g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
		g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
		const m = new Mesh(g, material);
		m.castShadow = m.receiveShadow = sombra;
		return m;
	}
}

/** Aclara u oscurece un color. */
export const tono = (color: string, k: number) => `#${new Color(color).multiplyScalar(k).getHexString()}`;

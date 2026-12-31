// ¿En 3D o en plano? Se recuerda en este aparato; si no puede con el 3D, plano sin preguntar.
const CLAVE = 'novaz:vista-taller';
const leer = () => {
	try {
		return localStorage.getItem(CLAVE) !== 'plano';
	} catch {
		return true;
	}
};
class Vista {
	#en3D = $state(true);
	/** Falso si el aparato ha fallado al abrirlo. */
	puede = $state(true);
	constructor() {
		if (typeof window !== 'undefined') this.#en3D = leer();
	}
	get en3D() {
		return this.#en3D && this.puede;
	}
	set en3D(v: boolean) {
		this.#en3D = v;
		try {
			localStorage.setItem(CLAVE, v ? '3d' : 'plano');
		} catch {
			/* sin almacenamiento: solo para esta vez */
		}
	}
}
export const vista = new Vista();

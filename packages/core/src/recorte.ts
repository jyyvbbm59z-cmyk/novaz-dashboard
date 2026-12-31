// Encontrar el ticket dentro de la foto y repartirlo en columnas, para que llegue a la lectura lo más grande posible.

export interface Zona {
	x: number;
	y: number;
	ancho: number;
	alto: number;
}

const CELDA = 10;

/**
 * Dónde está el texto en una foto en grises (0–255, unos 1000 px de lado mayor): trazos oscuros y finos sobre papel claro, muchos y juntos.
 * null si no hay una zona clara o si ya ocupa casi toda la foto: entonces se manda entera.
 */
export function zonaDeTexto(gris: Uint8Array | Uint8ClampedArray, ancho: number, alto: number): Zona | null {
	const cols = Math.floor(ancho / CELDA);
	const filas = Math.floor(alto / CELDA);
	if (cols < 10 || filas < 10) return null;

	// Suma acumulada: la media de alrededor de cualquier punto sale de cuatro restas
	const W = ancho + 1;
	const suma = new Float64Array(W * (alto + 1));
	for (let y = 0; y < alto; y++) {
		let fila = 0;
		for (let x = 0; x < ancho; x++) {
			fila += gris[y * ancho + x];
			suma[(y + 1) * W + x + 1] = suma[y * W + x + 1] + fila;
		}
	}
	const R = 8;
	const trazos = new Uint16Array(cols * filas);
	for (let y = 0; y < filas * CELDA; y++) {
		const y0 = Math.max(0, y - R);
		const y1 = Math.min(alto, y + R + 1);
		for (let x = 0; x < cols * CELDA; x++) {
			const x0 = Math.max(0, x - R);
			const x1 = Math.min(ancho, x + R + 1);
			const media = (suma[y1 * W + x1] - suma[y0 * W + x1] - suma[y1 * W + x0] + suma[y0 * W + x0]) / ((y1 - y0) * (x1 - x0));
			// En proporción a la luz que hay: vale para una foto oscura, y las rayas de una mesa metálica contrastan menos que la tinta
			if (media > 60 && media - gris[y * ancho + x] > media * 0.2) trazos[Math.floor(y / CELDA) * cols + Math.floor(x / CELDA)]++;
		}
	}
	const area = CELDA * CELDA;
	const suelto = trazos.map((n) => (n >= area * 0.06 && n <= area * 0.6 ? 1 : 0));
	// El texto va apretado; las rayas y los brillos, desperdigados
	const texto = suelto.map((si, i) => {
		if (!si) return 0;
		const cx = i % cols;
		const cy = (i - cx) / cols;
		let cerca = 0;
		for (let y = Math.max(0, cy - 2); y <= Math.min(filas - 1, cy + 2); y++) for (let x = Math.max(0, cx - 2); x <= Math.min(cols - 1, cx + 2); x++) cerca += suelto[y * cols + x];
		return cerca >= 9 ? 1 : 0;
	});
	const total = texto.reduce((t, n) => t + n, 0);
	if (total < 25) return null;

	// Se juntan las celdas cercanas: entre líneas y apartados de un ticket hay huecos
	const HX = 6;
	const HY = 7;
	const visto = new Uint8Array(cols * filas);
	let mejor: { n: number; x0: number; x1: number; y0: number; y1: number } | null = null;
	for (let i = 0; i < texto.length; i++) {
		if (!texto[i] || visto[i]) continue;
		const g = { n: 0, x0: cols, x1: 0, y0: filas, y1: 0 };
		const cola = [i];
		visto[i] = 1;
		while (cola.length) {
			const c = cola.pop()!;
			const cx = c % cols;
			const cy = (c - cx) / cols;
			g.n++;
			g.x0 = Math.min(g.x0, cx);
			g.x1 = Math.max(g.x1, cx);
			g.y0 = Math.min(g.y0, cy);
			g.y1 = Math.max(g.y1, cy);
			for (let y = Math.max(0, cy - HY); y <= Math.min(filas - 1, cy + HY); y++)
				for (let x = Math.max(0, cx - HX); x <= Math.min(cols - 1, cx + HX); x++) {
					const k = y * cols + x;
					if (texto[k] && !visto[k]) ((visto[k] = 1), cola.push(k));
				}
		}
		if (!mejor || g.n > mejor.n) mejor = g;
	}
	// Si queda bastante texto fuera, no está claro cuál es el ticket
	if (!mejor || mejor.n < total * 0.75) return null;
	const mx = Math.max(2, Math.round((mejor.x1 - mejor.x0) * 0.08));
	const my = Math.max(2, Math.round((mejor.y1 - mejor.y0) * 0.03));
	const x = Math.max(0, mejor.x0 - mx) * CELDA;
	const y = Math.max(0, mejor.y0 - my) * CELDA;
	const z = { x, y, ancho: Math.min(ancho, (mejor.x1 + mx + 1) * CELDA) - x, alto: Math.min(alto, (mejor.y1 + my + 1) * CELDA) - y };
	return z.ancho * z.alto > ancho * alto * 0.8 ? null : z;
}

/**
 * Cómo repartir algo alto y estrecho en columnas, una al lado de otra, para que quepa más grande en `lado` × `lado`.
 * Si ni así se lee (la captura de todo un historial), en varias imágenes.
 */
export function repartir(ancho: number, alto: number, lado = 1600, maxImagenes = 4): { imagenes: number; columnas: number; escala: number } {
	let mejor = { imagenes: 1, columnas: 1, escala: 0 };
	for (let imagenes = 1; imagenes <= maxImagenes; imagenes++) {
		for (let columnas = 1; columnas <= 4; columnas++) {
			const escala = Math.min(1, lado / (ancho * columnas), lado / (alto / imagenes / columnas));
			if (escala > mejor.escala + 0.02) mejor = { imagenes, columnas, escala };
		}
		if (ancho * mejor.escala >= Math.min(ancho, 520)) break;
	}
	return mejor;
}

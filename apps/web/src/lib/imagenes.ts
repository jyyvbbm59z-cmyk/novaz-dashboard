// Compresión en el navegador antes de subir: ahorra datos móviles y espacio en R2.
import { repartir, zonaDeTexto } from '@novaz/core';

async function aBlob(bmp: ImageBitmap, max: number, calidad: number, tipo = 'image/webp'): Promise<Blob> {
	const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
	const w = Math.round(bmp.width * escala);
	const h = Math.round(bmp.height * escala);
	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
	return new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error('No se pudo comprimir'))), tipo, calidad));
}

export async function prepararArchivo(f: File): Promise<{ archivo: File; mini: File | null }> {
	if (!f.type.startsWith('image/') || f.type === 'image/gif') return { archivo: f, mini: null };
	try {
		const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
		const [grande, mini] = await Promise.all([aBlob(bmp, 2000, 0.82), aBlob(bmp, 480, 0.72)]);
		bmp.close();
		const base = f.name.replace(/\.[^.]+$/, '') || 'foto';
		return {
			archivo: grande.size < f.size ? new File([grande], `${base}.webp`, { type: 'image/webp' }) : f,
			mini: new File([mini], `${base}.mini.webp`, { type: 'image/webp' })
		};
	} catch {
		return { archivo: f, mini: null };
	}
}

export async function subirArchivo(
	f: File,
	destino: { entidad: string; entidadId: number; vehiculoId?: number | null; pie?: string },
	comprimir = true
): Promise<{ id: number; clave: string; url: string }> {
	const { archivo, mini } = comprimir ? await prepararArchivo(f) : { archivo: f, mini: null };
	const fd = new FormData();
	fd.set('archivo', archivo);
	if (mini) fd.set('mini', mini);
	fd.set('entidad', destino.entidad);
	fd.set('entidadId', String(destino.entidadId));
	if (destino.vehiculoId) fd.set('vehiculoId', String(destino.vehiculoId));
	if (destino.pie) fd.set('pie', destino.pie);
	const r = await fetch('/api/adjuntos', { method: 'POST', body: fd });
	if (!r.ok) {
		const cuerpo = (await r.json().catch(() => null)) as { message?: string } | null;
		throw new Error(cuerpo?.message ?? `Error ${r.status}`);
	}
	return r.json();
}

/** Foto de un ticket lista para leer: JPEG de 1600 px como mucho (legible y ligera). */
export async function fotoParaLeer(f: File): Promise<File> {
	try {
		const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
		const b = await aBlob(bmp, 1600, 0.85, 'image/jpeg');
		bmp.close();
		return new File([b], 'ticket.jpg', { type: 'image/jpeg' });
	} catch {
		return f;
	}
}

const aGris = (bmp: ImageBitmap) => {
	const escala = Math.min(1, 1000 / Math.max(bmp.width, bmp.height));
	const c = document.createElement('canvas');
	c.width = Math.round(bmp.width * escala);
	c.height = Math.round(bmp.height * escala);
	const g = c.getContext('2d', { willReadFrequently: true })!;
	// Sin esto, al reducir se marcan las rayas de la mesa y parecen texto
	g.imageSmoothingQuality = 'high';
	g.drawImage(bmp, 0, 0, c.width, c.height);
	const { data } = g.getImageData(0, 0, c.width, c.height);
	const gris = new Uint8Array(c.width * c.height);
	for (let i = 0; i < gris.length; i++) gris[i] = data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11;
	return { gris, ancho: c.width, alto: c.height, escala };
};

/**
 * Un ticket o una captura, lo más grande que se pueda: sin la mesa de alrededor y, si es alto y estrecho, en columnas
 * que se leen de izquierda a derecha y se solapan un poco. Casi siempre es una imagen; solo un historial larguísimo da más.
 */
export async function ticketParaLeer(f: File, maxImagenes = 4): Promise<File[]> {
	let bmp: ImageBitmap;
	try {
		bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
	} catch {
		throw new Error('Este formato de imagen no se puede abrir aquí. Prueba con JPG, PNG o PDF.');
	}
	const { gris, ancho, alto, escala: e } = aGris(bmp);
	const z = zonaDeTexto(gris, ancho, alto);
	const zona = z ? { x: z.x / e, y: z.y / e, ancho: z.ancho / e, alto: z.alto / e } : { x: 0, y: 0, ancho: bmp.width, alto: bmp.height };
	const { imagenes, columnas, escala } = repartir(zona.ancho, zona.alto, 1600, maxImagenes);
	const partes = imagenes * columnas;
	const paso = zona.alto / partes;
	const solape = partes > 1 ? paso * 0.04 : 0;
	const hueco = columnas > 1 ? 24 : 0;
	const w = Math.round(zona.ancho * escala);
	const h = Math.round((paso + solape) * escala);
	const salida: File[] = [];
	for (let i = 0; i < imagenes; i++) {
		const c = document.createElement('canvas');
		c.width = w * columnas + hueco * (columnas - 1);
		c.height = h;
		const g = c.getContext('2d')!;
		g.imageSmoothingQuality = 'high';
		g.fillStyle = '#fff';
		g.fillRect(0, 0, c.width, c.height);
		for (let k = 0; k < columnas; k++) {
			const y = zona.y + (i * columnas + k) * paso;
			const trozo = Math.min(paso + solape, zona.y + zona.alto - y);
			g.drawImage(bmp, zona.x, y, zona.ancho, trozo, k * (w + hueco), 0, w, trozo * escala);
		}
		const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.88));
		if (!b) throw new Error('No se ha podido preparar la foto');
		salida.push(new File([b], `ticket-${i + 1}.jpg`, { type: 'image/jpeg' }));
	}
	bmp.close();
	return salida;
}

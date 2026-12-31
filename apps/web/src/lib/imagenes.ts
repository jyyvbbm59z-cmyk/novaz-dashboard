// Compresión en el navegador antes de subir: ahorra datos móviles y espacio en R2.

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

/**
 * Lo mismo, para capturas y tickets muy largos: encogidos enteros no se leen, así que van en trozos que se solapan un poco.
 * De arriba abajo y cinco como mucho.
 */
export async function trozosParaLeer(f: File): Promise<File[]> {
	let bmp: ImageBitmap;
	try {
		bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
	} catch {
		throw new Error('Este formato de imagen no se puede abrir aquí. Prueba con JPG, PNG o PDF.');
	}
	const n = Math.min(5, Math.ceil(bmp.height / bmp.width / 1.6));
	if (bmp.height / bmp.width <= 2.4) {
		bmp.close();
		return [await fotoParaLeer(f)];
	}
	const alto = bmp.height / n;
	const solape = alto * 0.04;
	const trozos: File[] = [];
	for (let i = 0; i < n; i++) {
		const y = Math.max(0, Math.round(i * alto - solape));
		const parte = await createImageBitmap(bmp, 0, y, bmp.width, Math.min(bmp.height - y, Math.round(alto + solape * 2)));
		trozos.push(new File([await aBlob(parte, 1600, 0.85, 'image/jpeg')], `ticket-${i + 1}.jpg`, { type: 'image/jpeg' }));
		parte.close();
	}
	bmp.close();
	return trozos;
}

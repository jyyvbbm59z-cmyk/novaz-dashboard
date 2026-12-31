// De un justificante (foto, captura, PDF, CSV o página guardada) a lo que se manda a leer: páginas o texto.
import { lineasDePdf } from '@novaz/core';
import { trozosParaLeer } from './imagenes';

/** Lo que admite el selector de archivos. */
export const TIPOS_JUSTIFICANTE = 'image/*,application/pdf,text/csv,text/plain,text/html,.csv,.txt,.html,.htm';
const MAX_PAGINAS = 5;

export interface Documento {
	imagenes?: File[];
	texto?: string;
	/** Lo que se ha quedado fuera, si algo se ha quedado. */
	aviso?: string;
}

export const esPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
/** Se puede guardar con el gasto (el texto no: ya queda en las notas). */
export const esAdjuntable = (f: File) => f.type.startsWith('image/') || esPdf(f);

export async function prepararDocumento(f: File): Promise<Documento> {
	if (esPdf(f)) return leerPdf(f);
	if (f.type.startsWith('image/')) return { imagenes: await trozosParaLeer(f) };
	if (/^text\/|^application\/(csv|vnd\.ms-excel)$/.test(f.type) || /\.(csv|txt|html?)$/i.test(f.name)) {
		const t = await f.text();
		const texto = /<(html|body|table|div)\b/i.test(t) ? textoDeHtml(t) : t;
		if (!texto.trim()) throw new Error('El archivo está vacío');
		return { texto };
	}
	throw new Error('No sé leer este tipo de archivo. Valen fotos, capturas, PDF, CSV y texto.');
}

/** El texto de una página guardada, con sus saltos de línea y sin ejecutar nada. */
function textoDeHtml(html: string) {
	const doc = new DOMParser().parseFromString(html.replace(/<\/(p|div|tr|li|h\d|section|table)>|<br\s*\/?>/gi, '$&\n').replace(/<\/t[dh]>/gi, ' | $&'), 'text/html');
	doc.querySelectorAll('script,style,noscript,template').forEach((n) => n.remove());
	return (doc.body.textContent ?? '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function leerPdf(f: File): Promise<Documento> {
	const [pdfjs, trabajador] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
	pdfjs.GlobalWorkerOptions.workerSrc = trabajador.default;
	const tarea = pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) });
	try {
		const pdf = await tarea.promise.catch((e: Error) => {
			throw new Error(e.name === 'PasswordException' ? 'El PDF tiene contraseña: guárdalo sin ella y vuelve a probar' : 'El PDF está dañado o no se puede abrir');
		});
		const paginas: string[] = [];
		for (let n = 1; n <= pdf.numPages; n++) {
			const { items } = await (await pdf.getPage(n)).getTextContent();
			paginas.push(lineasDePdf(items.flatMap((i) => ('str' in i ? [{ texto: i.str, x: i.transform[4], y: i.transform[5], ancho: i.width }] : []))));
		}
		const texto = paginas.join('\n\n').trim();
		// Con texto de verdad se lee mejor que mirándolo; un escaneo apenas trae nada
		if (texto.replace(/\s/g, '').length >= 60) return { texto };

		const imagenes: File[] = [];
		for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGINAS); n++) {
			const pagina = await pdf.getPage(n);
			const base = pagina.getViewport({ scale: 1 });
			const vista = pagina.getViewport({ scale: 1600 / Math.max(base.width, base.height) });
			const canvas = document.createElement('canvas');
			canvas.width = Math.round(vista.width);
			canvas.height = Math.round(vista.height);
			await pagina.render({ canvas, viewport: vista }).promise;
			const b = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.85));
			if (b) imagenes.push(new File([b], `pagina-${n}.jpg`, { type: 'image/jpeg' }));
		}
		return { imagenes, ...(pdf.numPages > MAX_PAGINAS ? { aviso: `Es un escaneo de ${pdf.numPages} páginas: solo he leído las ${MAX_PAGINAS} primeras` } : {}) };
	} finally {
		await tarea.destroy();
	}
}

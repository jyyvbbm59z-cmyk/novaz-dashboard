// La IA de casa: un servicio en el servidor del taller que piensa (modelo local), pasa la voz a texto y habla. No ve la base de datos:
// solo recibe la conversación y lo que la app le enseña. Si no contesta, cada cual sigue con su plan B.
import { env } from '$env/dynamic/private';

export interface Llamada {
	id: string;
	type: 'function';
	function: { name: string; arguments: string };
}
export interface MensajeIa {
	role: 'system' | 'user' | 'assistant' | 'tool';
	content: string | null;
	tool_calls?: Llamada[];
	tool_call_id?: string;
}

export class SinCerebro extends Error {}

export const hayCerebro = () => Boolean(env.JARVIS_URL);

async function llamar(ruta: string, init: RequestInit, segundos: number): Promise<Response> {
	if (!env.JARVIS_URL) throw new SinCerebro('no está conectada');
	const headers = new Headers(init.headers);
	if (env.JARVIS_CLAVE) headers.set('authorization', `Bearer ${env.JARVIS_CLAVE}`);
	// Si el túnel de casa va detrás de Cloudflare Access
	if (env.JARVIS_ACCESS_ID && env.JARVIS_ACCESS_SECRETO) {
		headers.set('cf-access-client-id', env.JARVIS_ACCESS_ID);
		headers.set('cf-access-client-secret', env.JARVIS_ACCESS_SECRETO);
	}
	let r: Response;
	try {
		r = await fetch(new URL(ruta, env.JARVIS_URL), { ...init, headers, signal: AbortSignal.timeout(segundos * 1000), redirect: 'manual' });
	} catch (e) {
		throw new SinCerebro((e as Error).name === 'TimeoutError' ? 'tarda demasiado' : 'no contesta');
	}
	if (r.status === 503) throw new SinCerebro('está ocupado con otro trabajo');
	if (!r.ok) throw new SinCerebro(`responde con error ${r.status}`);
	return r;
}
const pedir = async (ruta: string, init: RequestInit, segundos: number) => (await llamar(ruta, init, segundos)).json() as Promise<Record<string, unknown>>;

/** Un paso: lo que dice el modelo o las herramientas que quiere usar. */
export async function pensar(mensajes: MensajeIa[], herramientas: unknown[]): Promise<MensajeIa> {
	const r = await pedir('/pensar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: mensajes, ...(herramientas.length ? { tools: herramientas } : {}) }) }, 45);
	const m = (r.choices as { message: MensajeIa }[] | undefined)?.[0]?.message;
	if (!m) throw new SinCerebro('no ha dicho nada');
	return { role: 'assistant', content: m.content ?? '', ...(m.tool_calls?.length ? { tool_calls: m.tool_calls } : {}) };
}

/** Que elija entre lo que se le da: la respuesta sale siempre con esa forma. */
export async function elegir<T>(mensajes: MensajeIa[], esquema: Record<string, unknown>): Promise<T> {
	const r = await pedir('/elegir', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: mensajes, esquema }) }, 40);
	if (!r.eleccion) throw new SinCerebro('no ha sabido elegir');
	return r.eleccion as T;
}

/** Voz a texto. La pista (vehículos, marcas) le ayuda con los nombres propios. */
export async function oir(audio: ArrayBuffer, pista: string): Promise<string> {
	const r = await pedir('/oir', { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'x-pista': encodeURIComponent(pista) }, body: audio }, 40);
	return String(r.texto ?? '').trim();
}

/** Texto a voz (WAV). Poco margen: si tarda, mejor que hable el aparato. */
export async function hablar(texto: string): Promise<ArrayBuffer> {
	return (await llamar('/hablar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texto }) }, 8)).arrayBuffer();
}

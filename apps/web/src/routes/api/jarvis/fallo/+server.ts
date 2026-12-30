import { error, json } from '@sveltejs/kit';
import { apuntarFallo } from '$lib/server/jarvis';

/** «No es eso»: lo que dijo y lo que contestó, para corregirlo en la próxima versión. */
export const POST = async ({ request, locals }) => {
	const c = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const t = (k: string) => (typeof c?.[k] === 'string' ? (c[k] as string).trim() : '');
	if (!t('dicho') || !['mal', 'no_oido'].includes(t('motivo'))) error(400, 'No sé qué ha fallado');
	await apuntarFallo(locals, { motivo: t('motivo') as 'mal' | 'no_oido', dicho: t('dicho'), respuesta: t('respuesta'), nota: t('nota') });
	return json({ ok: true });
};

import { error, json } from '@sveltejs/kit';
import { decidir } from '$lib/server/jarvis';

/** El «vale», el «no» o el «deshazlo» de una propuesta. */
export const POST = async ({ request, locals, platform }) => {
	const c = (await request.json().catch(() => null)) as { id?: unknown; que?: unknown } | null;
	if (!Number.isInteger(c?.id) || !['ok', 'no', 'deshacer'].includes(String(c?.que))) error(400, 'No sé qué decides');
	return json(await decidir(locals, { ...platform!.env }, c!.id as number, c!.que as 'ok' | 'no' | 'deshacer'));
};

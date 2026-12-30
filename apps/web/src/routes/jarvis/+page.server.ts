import * as s from '@novaz/core/schema';
import { count, eq } from 'drizzle-orm';
import { hayCerebro } from '$lib/server/cerebro';

export const load = async ({ locals }) => ({
	voz: hayCerebro(),
	fallos: locals.permisos.includes('ajustes') ? ((await locals.db.select({ n: count() }).from(s.jarvisFallos).where(eq(s.jarvisFallos.revisado, false)).get())?.n ?? 0) : 0
});

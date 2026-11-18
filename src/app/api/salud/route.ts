import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { NO_STORE } from '@/lib/http';

export const dynamic = 'force-dynamic';

/** Railway espera a que esto conteste 200 antes de cambiar a la versión nueva. */
export async function GET() {
  try {
    await db.execute(sql`select 1 as ok`);
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (err) {
    console.error('[salud] la base no contesta', err);
    return Response.json({ ok: false }, { status: 503, headers: NO_STORE });
  }
}

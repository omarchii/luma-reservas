import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { setting } from '@/db/schema';

export const runtime = 'nodejs';

/**
 * Solo para las pruebas en navegador (`E2E=1`, lo pone playwright.config.ts) y nunca en producción: quita el ajuste
 * «contacto» del estudio y lo devuelve tal cual. Desde el panel no se puede dejar vacío (el teléfono, el WhatsApp y el correo
 * se piden), y la base de pruebas solo la abre el servidor. Lo usa la foto de «Aceptar los textos» sin contacto del estudio
 * (C2; capturas-textos.alumna.ts).
 */
const existe = () => process.env.E2E === '1' && process.env.NODE_ENV !== 'production';

type Fila = typeof setting.$inferSelect;

/** Quita el ajuste y contesta cómo estaba, para devolverlo con PUT. */
export async function DELETE() {
  if (!existe()) return new Response(null, { status: 404 });
  const [antes] = await db.delete(setting).where(eq(setting.key, 'contacto')).returning();
  return Response.json({ antes: antes ?? null });
}

/** Lo devuelve como estaba (lo que contestó DELETE). */
export async function PUT(request: Request) {
  if (!existe()) return new Response(null, { status: 404 });
  const { antes } = (await request.json()) as { antes: (Omit<Fila, 'updatedAt'> & { updatedAt: string }) | null };
  if (antes?.key === 'contacto') await db.insert(setting).values({ ...antes, updatedAt: new Date(antes.updatedAt) }).onConflictDoNothing();
  return Response.json({ ok: true });
}

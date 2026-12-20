import { and, eq, like } from 'drizzle-orm';
import { db } from '@/db';
import { student, studentVerification } from '@/db/schema';

export const runtime = 'nodejs';

/**
 * Solo para las pruebas en navegador (`E2E=1`, lo pone playwright.config.ts) y nunca en producción: lo que la prueba del
 * pase vencido (contrasena.alumna.ts) no puede hacer desde la pantalla, porque la base de pruebas solo la abre el servidor.
 * `?correo=` dice de qué alumna.
 *   DELETE  borra el pase de la contraseña de la alumna, como si hubieran pasado los 15 minutos.
 *   PUT     deja `password_offered_at` vacío: tras el código le sale otra vez «Crea tu contraseña» (sale una vez por cuenta,
 *           y la prueba corre en los dos proyectos de la alumna).
 */
const existe = () => process.env.E2E === '1' && process.env.NODE_ENV !== 'production';

async function alumnaDe(request: Request) {
  const correo = new URL(request.url).searchParams.get('correo');
  if (!correo) return null;
  const [fila] = await db.select({ id: student.id }).from(student).where(eq(student.email, correo));
  return fila?.id ?? null;
}

export async function DELETE(request: Request) {
  if (!existe()) return new Response(null, { status: 404 });
  const id = await alumnaDe(request);
  if (!id) return new Response(null, { status: 400 });
  const borrados = await db
    .delete(studentVerification)
    .where(and(like(studentVerification.identifier, 'contrasena:%'), eq(studentVerification.value, id)))
    .returning({ id: studentVerification.id });
  return Response.json({ borrados: borrados.length });
}

export async function PUT(request: Request) {
  if (!existe()) return new Response(null, { status: 404 });
  const id = await alumnaDe(request);
  if (!id) return new Response(null, { status: 400 });
  await db.update(student).set({ passwordOfferedAt: null }).where(eq(student.id, id));
  return Response.json({ ok: true });
}

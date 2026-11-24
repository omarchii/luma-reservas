import { db } from '@/db';
import type { Crop } from '@/lib/photos/process';
import type { ActionResult } from '@/lib/action-result';
import { UserFacingError } from '@/lib/errors';
import { RECROP_FAILED, TOO_MANY_UPLOADS } from '@/lib/photos/limits';
import { recropPhoto, type MobileView } from '@/lib/photos/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { uploadAllowed } from '@/lib/photos/upload-limit';
import { GENERIC_ERROR } from '@/lib/messages';
import { getPanelSession, type Member } from '@/lib/session';
import { assertWritable } from '@/lib/view-as';

export const runtime = 'nodejs';

/** El cuerpo es solo `{ photoId, recorte, recorteCel, uso }`: con 4 KB sobra. */
const MAX_BODY = 4 * 1024;

type Data = { id: string; url: string; large: string; original: string | null; crop: Crop | null; mobile: MobileView | null };

function reply(body: ActionResult<Data>, status = 200) {
  return Response.json(body, { status });
}

/** "Acomodar": recorta otra vez una foto ya subida y devuelve la foto nueva. */
export async function POST(request: Request) {
  const session = await getPanelSession();
  if (!session) return reply({ ok: false, message: 'Tu sesión terminó. Vuelve a entrar.' }, 401);
  // Acomodar guarda archivos nuevos en el almacén: en "Ver como" (o si terminó solo) no se permite.
  let member: Member;
  try {
    member = assertWritable(session);
  } catch (err) {
    return reply({ ok: false, message: err instanceof Error ? err.message : GENERIC_ERROR }, 403);
  }

  // Cada acomodo procesa una foto entera: cuenta igual que una subida.
  if (!uploadAllowed(member.id)) return reply({ ok: false, message: TOO_MANY_UPLOADS }, 429);

  // Sin tamaño declarado no se lee el cuerpo: así nadie manda algo enorme sin límite.
  const length = request.headers.get('content-length');
  if (length === null || !/^\d+$/.test(length.trim())) return reply({ ok: false, message: RECROP_FAILED }, 411);
  if (Number(length) > MAX_BODY) return reply({ ok: false, message: RECROP_FAILED }, 413);

  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return reply({ ok: false, message: RECROP_FAILED }, 413);
    body = JSON.parse(text);
  } catch {
    return reply({ ok: false, message: RECROP_FAILED }, 400);
  }
  const { photoId, recorte, recorteCel, uso } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (typeof photoId !== 'string') return reply({ ok: false, message: 'Esa foto ya no está. Súbela de nuevo.' }, 400);

  try {
    const data = await recropPhoto(db, member, getPhotoStorage(), { photoId, crop: recorte, mobileCrop: recorteCel, purpose: typeof uso === 'string' ? uso : undefined });
    return reply({ ok: true, data });
  } catch (err) {
    if (err instanceof UserFacingError) return reply({ ok: false, message: err.message }, 400);
    console.error('No se pudo acomodar una foto', err);
    return reply({ ok: false, message: RECROP_FAILED }, 500);
  }
}

import { db } from '@/db';
import type { Crop } from '@/lib/photos/process';
import type { ActionResult } from '@/lib/action-result';
import { UserFacingError } from '@/lib/errors';
import { MAX_UPLOAD_BYTES, TOO_BIG, TOO_MANY_UPLOADS, UPLOAD_FAILED } from '@/lib/photos/limits';
import { uploadPhoto, type MobileView } from '@/lib/photos/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { uploadAllowed } from '@/lib/photos/upload-limit';
import { GENERIC_ERROR } from '@/lib/messages';
import { getPanelSession, type Member } from '@/lib/session';
import { assertWritable } from '@/lib/view-as';

export const runtime = 'nodejs';

function reply(body: ActionResult<{ id: string; url: string; large: string; original: string | null; crop: Crop | null; mobile: MobileView | null }>, status = 200) {
  return Response.json(body, { status });
}

export async function POST(request: Request) {
  const session = await getPanelSession();
  if (!session) return reply({ ok: false, message: 'Tu sesión terminó. Vuelve a entrar.' }, 401);
  // Subir una foto guarda en el almacén: en "Ver como" (o si terminó solo) no se permite.
  let member: Member;
  try {
    member = assertWritable(session);
  } catch (err) {
    return reply({ ok: false, message: err instanceof Error ? err.message : GENERIC_ERROR }, 403);
  }

  if (!uploadAllowed(member.id)) return reply({ ok: false, message: TOO_MANY_UPLOADS }, 429);

  // Sin tamaño declarado no se lee el cuerpo: así nadie manda un archivo enorme sin límite.
  const length = request.headers.get('content-length');
  if (length === null || !/^\d+$/.test(length.trim())) return reply({ ok: false, message: 'No pudimos leer la foto. Vuelve a elegirla e intenta de nuevo.' }, 411);
  if (Number(length) > MAX_UPLOAD_BYTES + 512 * 1024) return reply({ ok: false, message: TOO_BIG }, 413);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply({ ok: false, message: UPLOAD_FAILED }, 400);
  }
  const file = form.get('foto');
  if (!(file instanceof File)) return reply({ ok: false, message: 'Elige una foto.' }, 400);
  if (file.size > MAX_UPLOAD_BYTES) return reply({ ok: false, message: TOO_BIG }, 413);

  const json = (name: string): unknown => {
    try {
      return JSON.parse(String(form.get(name) ?? 'null'));
    } catch {
      return null;
    }
  };

  try {
    const data = await uploadPhoto(db, member, getPhotoStorage(), {
      data: Buffer.from(await file.arrayBuffer()),
      purpose: String(form.get('uso') ?? ''),
      crop: json('recorte'),
      mobileCrop: json('recorteCel'),
    });
    return reply({ ok: true, data });
  } catch (err) {
    if (err instanceof UserFacingError) return reply({ ok: false, message: err.message }, 400);
    console.error('No se pudo subir una foto', err);
    return reply({ ok: false, message: UPLOAD_FAILED }, 500);
  }
}

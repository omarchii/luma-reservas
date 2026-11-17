import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { UserFacingError } from '@/lib/errors';
import { MAX_UPLOAD_BYTES } from '@/lib/photos/process';
import { uploadPhoto } from '@/lib/photos/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { getCurrentMember } from '@/lib/session';

export const runtime = 'nodejs';

const UPLOAD_FAILED = 'No se pudo subir la foto. Tu foto anterior sigue igual. Intenta de nuevo.';
const TOO_BIG = 'La foto pesa más de 15 MB. Elige otra o mándatela por WhatsApp para que se haga más ligera.';

function reply(body: ActionResult<{ id: string; url: string; large: string }>, status = 200) {
  return Response.json(body, { status });
}

export async function POST(request: Request) {
  const member = await getCurrentMember();
  if (!member) return reply({ ok: false, message: 'Tu sesión terminó. Vuelve a entrar.' }, 401);

  if (Number(request.headers.get('content-length') ?? 0) > MAX_UPLOAD_BYTES + 512 * 1024) return reply({ ok: false, message: TOO_BIG }, 413);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply({ ok: false, message: UPLOAD_FAILED }, 400);
  }
  const file = form.get('foto');
  if (!(file instanceof File)) return reply({ ok: false, message: 'Elige una foto.' }, 400);
  if (file.size > MAX_UPLOAD_BYTES) return reply({ ok: false, message: TOO_BIG }, 413);

  let crop: unknown = null;
  try {
    crop = JSON.parse(String(form.get('recorte') ?? 'null'));
  } catch {
    crop = null;
  }

  try {
    const data = await uploadPhoto(db, member, getPhotoStorage(), {
      data: Buffer.from(await file.arrayBuffer()),
      purpose: String(form.get('uso') ?? ''),
      crop,
    });
    return reply({ ok: true, data });
  } catch (err) {
    if (err instanceof UserFacingError) return reply({ ok: false, message: err.message }, 400);
    console.error('No se pudo subir una foto', err);
    return reply({ ok: false, message: UPLOAD_FAILED }, 500);
  }
}

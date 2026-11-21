import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, notification, photo, profileChangeRequest, publication, teamMember, user } from '@/db/schema';
import type { EmailMessage } from '@/lib/email/drivers';
import { ConflictError } from '@/lib/errors';
import { closeNotifications, countUnread, listNotifications, markAllRead } from '@/lib/notifications/service';
import { buildPublicSite } from '@/lib/publish/site';
import { setUserPermission, syncCatalog, type Actor } from '@/lib/permissions/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import {
  approveProfileChange,
  countPendingRequests,
  getMyProfile,
  getRequestForReview,
  hasOpenRequest,
  listPendingRequests,
  rejectProfileChange,
  submitProfileChange as submitReal,
  type RequestEmailDeps,
  undoApproval,
  withdrawProfileChange,
} from '@/lib/team/requests';
import { ADJUST_REASONS } from '@/lib/team/adjust-reasons';
import { updateTeamMember } from '@/lib/team/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
/** Por defecto las pruebas no mandan nada: así no quedan envíos sueltos. Las de correo pasan el suyo. */
const sinCorreo: RequestEmailDeps = { send: async () => {}, defer: () => {} };
const submitProfileChange = (d: Db, actor: Actor, raw: unknown, deps: RequestEmailDeps = sinCorreo) => submitReal(d, actor, raw, deps);
let coach: Actor;
let duena: Actor;
let duena2: Actor;
let fichaId: string;
const storage = memoryStorage();

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  duena = await makeMember(db, { name: 'Ximena' });
  duena2 = await makeMember(db, { name: 'Valeria' });
  coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
  const [row] = await db
    .insert(teamMember)
    .values({ name: 'Gaby', role: 'Instructora', certification: 'Pilates Reformer', bio: 'Bio vieja.', kind: 'instructora', sortOrder: 1, userId: coach.id })
    .returning({ id: teamMember.id });
  fichaId = row.id;
});

async function ficha() {
  const [row] = await db.select().from(teamMember).where(eq(teamMember.id, fichaId));
  return row;
}

/** Lo que vio quien revisa: la fecha de la última corrección de la solicitud. */
async function visto(id: string) {
  const review = await getRequestForReview(db, storage, duena, id);
  return { seenUpdatedAt: review!.request.updatedAt.toISOString(), seenMemberVersion: review!.member.version };
}
const ahora = () => ({ seenUpdatedAt: new Date().toISOString(), seenMemberVersion: 1 });

const cambio = (bio: string) => ({ bio, certification: 'Pilates Reformer', photoId: null });

describe('submitProfileChange', () => {
  it('no toca la ficha hasta que se aprueba', async () => {
    await submitProfileChange(db, coach, cambio('Bio nueva.'));
    expect((await ficha()).bio).toBe('Bio vieja.');
    const mine = await getMyProfile(db, storage, coach);
    expect(mine?.open).toMatchObject({ status: 'en_revision', bio: 'Bio nueva.', certification: null, photoId: null });
    expect(mine?.member.bio).toBe('Bio vieja.');
  });

  it('avisa dentro del panel a cada dueña, al pedir y al corregir', async () => {
    const r = await submitProfileChange(db, coach, cambio('Uno.'));
    const [n] = await listNotifications(db, duena.id);
    expect(n).toMatchObject({ message: 'Gaby pidió cambiar la presentación', href: `/panel/equipo/solicitudes/${r.id}`, readAt: null });
    expect(await countUnread(db, duena2.id)).toBe(1);
    expect(await countUnread(db, coach.id)).toBe(0);

    const again = await submitProfileChange(db, coach, { bio: 'Dos.', certification: 'Pilates Reformer', photoId: null });
    expect(again.replaced).toBe(true);
    // El aviso viejo se cierra y llega uno nuevo: siempre queda uno sin leer por dueña.
    expect(await countUnread(db, duena.id)).toBe(1);
    expect((await listNotifications(db, duena.id))[0].message).toBe('Gaby corrigió su solicitud: ahora pide cambiar la presentación');
    const rows = await db.select().from(profileChangeRequest);
    expect(rows).toHaveLength(1);
    expect(rows[0].bio).toBe('Dos.');
  });

  it('corregir con la misma propuesta no guarda ni vuelve a avisar', async () => {
    const r = await submitProfileChange(db, coach, cambio('Uno.'));
    const [before] = await db.select().from(profileChangeRequest);
    const notices = (await listNotifications(db, duena.id)).length;
    const again = await submitProfileChange(db, coach, cambio('Uno.'));
    expect(again).toEqual({ id: r.id, replaced: true });
    const [after] = await db.select().from(profileChangeRequest);
    expect(after.updatedAt.getTime()).toBe(before.updatedAt.getTime());
    expect(await listNotifications(db, duena.id)).toHaveLength(notices);
    expect(await countUnread(db, duena.id)).toBe(1);
  });

  it('pide cambiar algo', async () => {
    await expect(submitProfileChange(db, coach, cambio('Bio vieja.'))).rejects.toThrow('No cambiaste nada');
  });

  it('respeta los límites', async () => {
    const err = await submitProfileChange(db, coach, { bio: 'x'.repeat(181), certification: '', photoId: null }).catch((e) => e);
    expect(err.field).toBe('bio');
  });

  it('pide tener la ficha ligada', async () => {
    const otra = await makeMember(db, { name: 'Vero', role: 'coach' });
    await expect(submitProfileChange(db, otra, { bio: 'Hola.', certification: '', photoId: null })).rejects.toThrow('no está ligada');
    expect(await getMyProfile(db, storage, otra)).toBeNull();
  });

  it('quien no puede proponer, no propone', async () => {
    await expect(submitProfileChange(db, duena, { bio: 'Hola.', certification: '', photoId: null })).rejects.toThrow('No tienes permiso');
  });
});

/** Envío de prueba: guarda lo que "salió" y deja esperar a que terminen los envíos de después de responder. */
function correos(opts: { falla?: boolean } = {}) {
  const sent: EmailMessage[] = [];
  const pending: Promise<unknown>[] = [];
  const send = vi.fn(async (m: EmailMessage) => {
    if (opts.falla) throw new Error('sin conexión');
    sent.push(m);
  });
  return { sent, send, deps: { send, defer: (p: Promise<unknown>) => void pending.push(p) }, listos: () => Promise.all(pending) };
}

describe('correo al proponer un cambio', () => {
  it('le llega a cada dueña con el aviso encendido, con el botón a la solicitud', async () => {
    const c = correos();
    const r = await submitProfileChange(db, coach, cambio('Bio nueva.'), c.deps);
    await c.listos();
    expect(c.send).toHaveBeenCalledTimes(2);
    const [xime, vale] = [duena, duena2].map((d) => c.sent.find((m) => m.to === `${d.id}@prueba.mx`)!);
    expect(xime.subject).toBe('Gaby propone un cambio a su perfil');
    expect(xime.text).toContain('Hola, Ximena');
    expect(vale.text).toContain('Hola, Valeria');
    expect(xime.text).toContain(`/panel/equipo/solicitudes/${r.id}`);
  });

  it('no le llega a quien lo apagó, ni a una cuenta desactivada, ni a quien la mandó', async () => {
    await db.update(user).set({ emailOnRequests: false }).where(eq(user.id, duena2.id));
    await makeMember(db, { name: 'Inés', active: false });
    // Una coach que también puede revisar: no se avisa a sí misma.
    const ana = await makeMember(db, { name: 'Ana', role: 'coach', permissions: ['perfil.proponer', 'perfil.aprobar'] });
    await db.insert(teamMember).values({ name: 'Ana', role: 'Instructora', certification: '', bio: 'Hola.', kind: 'instructora', sortOrder: 2, userId: ana.id });
    const c = correos();
    await submitProfileChange(db, ana, { bio: 'Hola de nuevo.', certification: '', photoId: null }, c.deps);
    await c.listos();
    expect(c.sent.map((m) => m.to)).toEqual([`${duena.id}@prueba.mx`]);
  });

  it('no le llega a quien aún no acepta su invitación', async () => {
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, duena2.id));
    const c = correos();
    await submitProfileChange(db, coach, cambio('Bio nueva.'), c.deps);
    await c.listos();
    expect(c.sent.map((m) => m.to)).toEqual([`${duena.id}@prueba.mx`]);
    // El aviso dentro del panel sí le queda, para cuando entre.
    expect(await countUnread(db, duena2.id)).toBe(1);
  });

  it('corregir una propuesta abierta no manda correo', async () => {
    await submitProfileChange(db, coach, cambio('Uno.'), correos().deps);
    const c = correos();
    const again = await submitProfileChange(db, coach, cambio('Dos.'), c.deps);
    await c.listos();
    expect(again.replaced).toBe(true);
    expect(c.send).not.toHaveBeenCalled();
  });

  it('si el correo no sale, la solicitud igual queda', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const c = correos({ falla: true });
      const r = await submitProfileChange(db, coach, cambio('Bio nueva.'), c.deps);
      await c.listos();
      expect(c.send).toHaveBeenCalledTimes(2);
      expect(r.replaced).toBe(false);
      expect((await getMyProfile(db, storage, coach))?.open?.id).toBe(r.id);
      expect(log).toHaveBeenCalledWith(expect.stringContaining('[correo] no salió el aviso de solicitud'), expect.any(Error));
    } finally {
      log.mockRestore();
    }
  });
});

describe('retirar', () => {
  it('cierra la solicitud abierta y sus avisos', async () => {
    await submitProfileChange(db, coach, cambio('Uno.'));
    await withdrawProfileChange(db, coach);
    expect(await countPendingRequests(db, duena)).toBe(0);
    expect((await getMyProfile(db, storage, coach))?.open).toBeNull();
    expect(await countUnread(db, duena.id)).toBe(0);
  });

  it('dice si la ficha tiene una solicitud en revisión (para avisar antes de cambiar la ficha)', async () => {
    expect(await hasOpenRequest(db, fichaId)).toBe(false);
    await submitProfileChange(db, coach, cambio('Uno.'));
    expect(await hasOpenRequest(db, fichaId)).toBe(true);
    await withdrawProfileChange(db, coach);
    expect(await hasOpenRequest(db, fichaId)).toBe(false);
  });

  it('si la ficha se liga a otra cuenta, no ve lo que pidió la anterior', async () => {
    const { id } = await submitProfileChange(db, coach, cambio('Uno.'));
    await rejectProfileChange(db, duena, id, 'Muy corta.', await visto(id));
    const otra = await makeMember(db, { name: 'Vero', role: 'coach' });
    await db.update(teamMember).set({ userId: otra.id }).where(eq(teamMember.id, fichaId));
    const mine = await getMyProfile(db, storage, otra);
    expect(mine?.member.id).toBe(fichaId);
    expect(mine?.open).toBeNull();
    expect(mine?.last).toBeNull();
  });

  it('después de retirar ya no muestra la respuesta anterior', async () => {
    const { id } = await submitProfileChange(db, coach, cambio('Uno.'));
    await rejectProfileChange(db, duena, id, 'Muy corta.', await visto(id));
    expect((await getMyProfile(db, storage, coach))?.last?.status).toBe('rechazada');
    await submitProfileChange(db, coach, cambio('Dos.'));
    await withdrawProfileChange(db, coach);
    const mine = await getMyProfile(db, storage, coach);
    expect(mine?.open).toBeNull();
    expect(mine?.last).toBeNull();
  });
});

describe('aprobar y rechazar', () => {
  async function abrir(bio = 'Bio nueva.') {
    const r = await submitProfileChange(db, coach, { bio, certification: 'Certificada en Reformer', photoId: null });
    return r.id;
  }

  it('lista lo pendiente con frases simples', async () => {
    await abrir();
    expect(await listPendingRequests(db, duena)).toEqual([expect.objectContaining({ name: 'Gaby', changes: ['la presentación', 'la certificación'] })]);
  });

  it('aprobar pasa el cambio a la ficha, con ajuste de texto, y avisa a la coach', async () => {
    const id = await abrir();
    await approveProfileChange(db, duena, id, { bio: 'Bio nueva, ajustada.' }, await visto(id));
    const f = await ficha();
    expect(f).toMatchObject({ bio: 'Bio nueva, ajustada.', certification: 'Certificada en Reformer', version: 2 });
    const review = await getRequestForReview(db, storage, duena, id);
    expect(review?.request).toMatchObject({ status: 'aprobada', bio: 'Bio nueva, ajustada.', reviewedBy: duena.id });
    expect((await getMyProfile(db, storage, coach))?.last?.status).toBe('aprobada');

    // A las dueñas se les cierra el aviso; a la coach le llega la respuesta.
    expect(await countUnread(db, duena2.id)).toBe(0);
    const [n] = await listNotifications(db, coach.id);
    expect(n).toMatchObject({ message: 'Aprobaron tu cambio de la presentación y la certificación. Se verá en la página cuando se publique.', href: '/panel/mi-perfil' });
  });

  it('si al ajustar queda igual que la ficha, se aprueba sin subir la versión y se anota en palabras simples', async () => {
    const id = await abrir();
    await approveProfileChange(db, duena, id, { bio: 'Bio vieja.', certification: 'Pilates Reformer' }, await visto(id));
    expect(await ficha()).toMatchObject({ bio: 'Bio vieja.', certification: 'Pilates Reformer', version: 1 });
    expect((await getRequestForReview(db, storage, duena, id))?.request.status).toBe('aprobada');
    const [log] = await db.select().from(auditLog).where(eq(auditLog.action, 'perfil.aprobar'));
    expect(log).toMatchObject({ entity: 'solicitud', entityId: id, summary: 'Aprobó la solicitud de Gaby, pero su perfil ya decía eso: no cambió nada' });
  });

  it('quien pierde "aprobar" deja de tener avisos de solicitudes por revisar', async () => {
    await abrir();
    expect(await countUnread(db, duena2.id)).toBe(1);
    await setUserPermission(db, duena, duena2.id, 'perfil.aprobar', false);
    expect(await countUnread(db, duena2.id)).toBe(0);
    // A quien conserva el permiso no se le toca.
    expect(await countUnread(db, duena.id)).toBe(1);
  });

  it('no se aprueba si la coach ya no puede proponer cambios', async () => {
    const id = await abrir();
    const seen = await visto(id);
    await setUserPermission(db, duena, coach.id, 'perfil.proponer', false);
    await expect(approveProfileChange(db, duena, id, {}, seen)).rejects.toThrow('Esta persona ya no puede proponer cambios. Pídele un ajuste para cerrar la solicitud.');
    expect((await ficha()).bio).toBe('Bio vieja.');
  });

  it('aprobar algo que no cambia nada le dice a la coach que ya estaba así', async () => {
    const id = (await submitProfileChange(db, coach, cambio('Otra bio.'))).id;
    // La ficha pasa a decir lo mismo que pide la coach (la versión sube, así que se vuelve a abrir).
    await db.update(teamMember).set({ bio: 'Otra bio.', version: 2 }).where(eq(teamMember.id, fichaId));
    await approveProfileChange(db, duena, id, {}, await visto(id));
    const [n] = await listNotifications(db, coach.id);
    expect(n.message).toBe('Revisaron tu propuesta; tu perfil ya estaba así.');
  });

  it('si solo un campo ajustado queda igual, se cambia el otro', async () => {
    const id = await abrir();
    await approveProfileChange(db, duena, id, { bio: 'Bio vieja.' }, await visto(id));
    expect(await ficha()).toMatchObject({ bio: 'Bio vieja.', certification: 'Certificada en Reformer', version: 2 });
    const [log] = await db.select().from(auditLog).where(eq(auditLog.action, 'perfil.aprobar'));
    expect(log).toMatchObject({ entity: 'equipo', entityId: fichaId, summary: 'Aprobó el cambio de la certificación de Gaby' });
    // Solo el campo que de verdad cambió, para que "Vas a publicar" diga quién lo aprobó.
    expect(log.fields).toEqual(['certification']);
  });

  it('aprobar con foto cambia la foto', async () => {
    const img = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'equipo', 'center', coach.id);
    const r = await submitProfileChange(db, coach, { bio: 'Bio vieja.', certification: 'Pilates Reformer', photoId: p.id });
    await approveProfileChange(db, duena, r.id, {}, await visto(r.id));
    expect((await ficha()).photoId).toBe(p.id);
    const [log] = await db.select().from(auditLog).where(eq(auditLog.action, 'perfil.aprobar'));
    expect(log.fields).toEqual(['photo']);
  });

  it('la coach solo propone fotos que ella subió', async () => {
    const img = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const ajena = await storePhoto(db, storage, img, 'equipo', 'center', duena.id);
    const err = await submitProfileChange(db, coach, { bio: 'Bio vieja.', certification: 'Pilates Reformer', photoId: ajena.id }).catch((e) => e);
    expect(err.message).toBe('Esa foto ya no está. Súbela de nuevo.');
    expect(err.field).toBe('photoId');
    expect(await countPendingRequests(db, duena)).toBe(0);
  });

  it('la coach no puede proponer una foto de la galería', async () => {
    const img = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'galeria_vertical', 'center', coach.id);
    await expect(submitProfileChange(db, coach, { bio: 'Bio vieja.', certification: 'Pilates Reformer', photoId: p.id })).rejects.toThrow(
      'Esa foto no es para este espacio. Súbela de nuevo desde aquí.',
    );
    expect(await countPendingRequests(db, duena)).toBe(0);
  });

  it('si se borró la foto que era lo único que pedía, no se aprueba', async () => {
    const img = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'equipo', 'center', coach.id);
    const r = await submitProfileChange(db, coach, { bio: 'Bio vieja.', certification: 'Pilates Reformer', photoId: p.id });
    await db.delete(photo).where(eq(photo.id, p.id));
    await expect(approveProfileChange(db, duena, r.id, {}, await visto(r.id))).rejects.toThrow(
      'La foto que mandó la coach ya no existe. Pídele que la suba de nuevo.',
    );
    expect((await ficha()).version).toBe(1);
    // Rechazarla sí se puede, con una frase que tiene sentido.
    await rejectProfileChange(db, duena, r.id, 'Ajusta esto, por favor.', await visto(r.id));
    expect((await listNotifications(db, coach.id))[0].message).toBe('Ximena te pidió un ajuste a tu cambio. Entra para leerlo.');
  });

  it('no se aprueba dos veces ni la propia', async () => {
    const id = await abrir();
    const seen = await visto(id);
    await approveProfileChange(db, duena, id, {}, seen);
    await expect(approveProfileChange(db, duena, id, {}, seen)).rejects.toThrow('ya se revisó');
    // Conflicto: la pantalla ofrece "Ver la versión nueva".
    await expect(approveProfileChange(db, duena, id, {}, seen)).rejects.toBeInstanceOf(ConflictError);
    await expect(rejectProfileChange(db, duena, id, 'Ajusta esto, por favor.', seen)).rejects.toBeInstanceOf(ConflictError);

    const both = await makeMember(db, { name: 'Andrea', role: 'coach', permissions: ['perfil.proponer', 'perfil.aprobar'] });
    await db.insert(teamMember).values({ name: 'Andrea', role: 'Instructora', kind: 'instructora', sortOrder: 2, userId: both.id });
    const own = await submitProfileChange(db, both, { bio: 'Mía.', certification: '', photoId: null });
    expect(await countUnread(db, both.id)).toBe(0); // no se avisa a sí misma
    await expect(approveProfileChange(db, both, own.id, {}, await visto(own.id))).rejects.toThrow('No puedes aprobar tu propia solicitud');
  });

  it('si la ficha ya es de otra cuenta, la solicitud no se resuelve', async () => {
    const id = await abrir();
    const seen = await visto(id);
    // La ficha pasó a otra cuenta sin pasar por linkTeamMember (que retiraría la solicitud).
    const otra = await makeMember(db, { role: 'coach' });
    await db.update(teamMember).set({ userId: otra.id }).where(eq(teamMember.id, fichaId));
    await expect(approveProfileChange(db, duena, id, {}, seen)).rejects.toThrow('Esta solicitud ya no corresponde a la cuenta de la coach.');
    await expect(approveProfileChange(db, duena, id, {}, seen)).rejects.toBeInstanceOf(ConflictError);
    expect((await ficha()).bio).toBe('Bio vieja.');
    // Rechazarla sí se puede, para que no se quede atorada.
    await rejectProfileChange(db, duena, id, 'Ajusta esto, por favor.', seen);
    expect((await getRequestForReview(db, storage, duena, id))?.request.status).toBe('rechazada');
    expect(await countPendingRequests(db, duena)).toBe(0);
    expect((await ficha()).bio).toBe('Bio vieja.');
  });

  it('el ajuste respeta los límites', async () => {
    const id = await abrir();
    await expect(approveProfileChange(db, duena, id, { bio: 'x'.repeat(181) }, await visto(id))).rejects.toThrow('hasta 180 letras');
    expect((await ficha()).bio).toBe('Bio vieja.');
  });

  it('pedir un ajuste exige el mensaje', async () => {
    const id = await abrir();
    await expect(rejectProfileChange(db, duena, id, '   ', await visto(id))).rejects.toThrow('Escríbele qué ajustar.');
    const err = await rejectProfileChange(db, duena, id, '   ', await visto(id)).catch((e) => e);
    expect(err.field).toBe('rejectReason');
  });

  it('el aviso a la coach dice quién le pidió el ajuste', async () => {
    const id = await abrir();
    await rejectProfileChange(db, duena, id, 'Muy larga, ¿la acortas?', await visto(id));
    expect((await listNotifications(db, coach.id))[0].message).toBe('Ximena te pidió un ajuste a tu cambio de la presentación y la certificación. Entra para leerlo.');
    expect((await getMyProfile(db, storage, coach))?.last?.reviewer?.name).toBe(duena.name);
  });

  it('los motivos de un toque escriben un mensaje completo', () => {
    expect(ADJUST_REASONS.map((r) => r.label)).toEqual(['Foto movida o oscura', 'Texto muy largo', 'Falta un dato', 'Otra cosa']);
    expect(ADJUST_REASONS[0].message).toMatch(/foto/);
  });

  it('rechazar guarda el motivo, no toca la ficha y avisa a la coach', async () => {
    const id = await abrir();
    await rejectProfileChange(db, duena, id, 'Usa tu foto del estudio, por favor.', await visto(id));
    expect((await ficha()).bio).toBe('Bio vieja.');
    expect((await getMyProfile(db, storage, coach))?.last).toMatchObject({ status: 'rechazada', rejectReason: 'Usa tu foto del estudio, por favor.' });
    expect((await listNotifications(db, coach.id))[0].message).toBe('Ximena te pidió un ajuste a tu cambio de la presentación y la certificación. Entra para leerlo.');
  });

  it('si la coach corrigió después de abrirla, no se aprueba ni se rechaza', async () => {
    const id = await abrir('Uno.');
    const seen = await visto(id);
    await submitProfileChange(db, coach, { bio: 'Dos.', certification: 'Certificada en Reformer', photoId: null });
    const msg = 'La coach corrigió su solicitud hace un momento. Revísala de nuevo.';
    const approve = await approveProfileChange(db, duena, id, {}, seen).catch((e) => e);
    expect(approve).toBeInstanceOf(ConflictError);
    expect(approve.message).toBe(msg);
    const reject = await rejectProfileChange(db, duena, id, 'Ajusta esto, por favor.', seen).catch((e) => e);
    expect(reject).toBeInstanceOf(ConflictError);
    expect(reject.message).toBe(msg);
    // Una fecha que no es fecha tampoco pasa.
    await expect(approveProfileChange(db, duena, id, {}, { seenUpdatedAt: 'ayer', seenMemberVersion: 1 })).rejects.toThrow(msg);
    expect((await ficha()).bio).toBe('Bio vieja.');
    expect(await countPendingRequests(db, duena)).toBe(1);

    // Con lo nuevo a la vista, sí se aprueba.
    await approveProfileChange(db, duena, id, {}, await visto(id));
    expect((await ficha()).bio).toBe('Dos.');
  });

  it('si alguien editó la ficha después de abrir la solicitud, no se resuelve', async () => {
    const id = await abrir();
    const seen = await visto(id);
    const current = await ficha();
    await updateTeamMember(
      db,
      duena2,
      fichaId,
      { name: 'Gabriela', role: current.role, certification: current.certification, bio: current.bio, kind: current.kind, photoId: null },
      { expectedVersion: current.version },
    );
    const msg = 'El perfil de la coach cambió hace un momento. Revísalo de nuevo.';
    const approve = await approveProfileChange(db, duena, id, {}, seen).catch((e) => e);
    expect(approve).toBeInstanceOf(ConflictError);
    expect(approve.message).toBe(msg);
    await expect(rejectProfileChange(db, duena, id, 'Ajusta esto, por favor.', seen)).rejects.toThrow(msg);
    expect((await ficha()).bio).toBe('Bio vieja.');

    await approveProfileChange(db, duena, id, {}, await visto(id));
    expect(await ficha()).toMatchObject({ name: 'Gabriela', bio: 'Bio nueva.', version: 3 });
  });

  it('sin lo que vio quien revisa, cuenta como que alguien cambió algo', async () => {
    const id = await abrir();
    for (const bad of [undefined, null, {}, { seenUpdatedAt: 'x' }, { seenUpdatedAt: new Date().toISOString(), seenMemberVersion: '1' }]) {
      const err = await approveProfileChange(db, duena, id, {}, bad as never).catch((e) => e);
      expect(err).toBeInstanceOf(ConflictError);
      await expect(rejectProfileChange(db, duena, id, 'Ajusta esto, por favor.', bad as never)).rejects.toBeInstanceOf(ConflictError);
    }
    expect(await countPendingRequests(db, duena)).toBe(1);
  });

  // PGlite corre las transacciones de una en una: estas dos pruebas revisan el resultado final,
  // no los bloqueos (SELECT ... FOR UPDATE), que solo se notan en un Postgres de verdad.
  it('aprobar y rechazar al mismo tiempo: solo una gana', async () => {
    const id = await abrir();
    const seen = await visto(id);
    const results = await Promise.allSettled([approveProfileChange(db, duena, id, {}, seen), rejectProfileChange(db, duena2, id, 'Ajusta esto, por favor.', seen)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const failed = results.find((r) => r.status === 'rejected');
    expect(String((failed as PromiseRejectedResult).reason.message)).toContain('ya se revisó');
  });

  it('aprobar mientras otra dueña edita la ficha no pierde ningún cambio', async () => {
    const id = await abrir();
    const current = (await ficha())!;
    const seen = await visto(id);
    await Promise.all([
      approveProfileChange(db, duena, id, {}, seen),
      updateTeamMember(
        db,
        duena2,
        fichaId,
        { name: 'Gabriela', role: current.role, certification: current.certification, bio: current.bio, kind: current.kind, photoId: null },
        { expectedVersion: current.version, force: true },
      ),
    ]);
    const f = await ficha();
    expect(f.name).toBe('Gabriela');
    expect(f.version).toBe(3);
  });

  it('un id raro no llega a la base', async () => {
    expect(await getRequestForReview(db, storage, duena, 'no-es-un-id')).toBeNull();
    await expect(approveProfileChange(db, duena, 'no-es-un-id', {}, ahora())).rejects.toThrow('No encontramos esa solicitud');
    await expect(rejectProfileChange(db, duena, 'no-es-un-id', 'Ajusta esto, por favor.', ahora())).rejects.toThrow('No encontramos esa solicitud');
  });

  it('solo quien puede aprobar', async () => {
    const id = await abrir();
    const recepcion = await makeMember(db, { role: 'recepcion' });
    await expect(approveProfileChange(db, recepcion, id, {}, await visto(id))).rejects.toThrow('No tienes permiso');
    await expect(rejectProfileChange(db, recepcion, id, 'Ajusta esto, por favor.', await visto(id))).rejects.toThrow('No tienes permiso');
    // Ver la lista, el número y la solicitud también es solo para quien aprueba.
    await expect(listPendingRequests(db, coach)).rejects.toThrow('No tienes permiso');
    await expect(countPendingRequests(db, recepcion)).rejects.toThrow('No tienes permiso');
    await expect(getRequestForReview(db, storage, coach, id)).rejects.toThrow('No tienes permiso');
  });
});

describe('deshacer la aprobación', () => {
  async function aprobada(bio = 'Bio nueva.') {
    const { id } = await submitProfileChange(db, coach, { bio, certification: 'Certificada en Reformer', photoId: null });
    await approveProfileChange(db, duena, id, {}, await visto(id));
    return id;
  }
  const solicitud = async (id: string) => (await db.select().from(profileChangeRequest).where(eq(profileChangeRequest.id, id)))[0];

  it('al aprobar se guarda cómo estaba la ficha y la versión que quedó', async () => {
    const id = await aprobada();
    expect((await solicitud(id)).before).toEqual({
      bio: 'Bio vieja.',
      certification: 'Pilates Reformer',
      photoId: null,
      version: 2,
      proposal: { bio: 'Bio nueva.', certification: 'Certificada en Reformer' },
    });
  });

  it('la revisión dice que sí se puede deshacer y que el cambio está por publicar', async () => {
    const id = await aprobada();
    const review = await getRequestForReview(db, storage, duena, id);
    expect(review).toMatchObject({ undoBlocker: null, outcome: 'sin_publicar' });
  });

  it('devuelve la ficha y deja la solicitud por revisar', async () => {
    const id = await aprobada();
    await undoApproval(db, duena, id);
    expect(await ficha()).toMatchObject({ bio: 'Bio vieja.', certification: 'Pilates Reformer', photoId: null, version: 3 });
    expect(await solicitud(id)).toMatchObject({ status: 'en_revision', reviewedBy: null, reviewedAt: null, before: null });
    expect(await listPendingRequests(db, duena)).toHaveLength(1);
    expect((await getMyProfile(db, storage, coach))?.open?.id).toBe(id);
    const [log] = await db.select().from(auditLog).where(eq(auditLog.action, 'perfil.deshacer_aprobacion'));
    // Solo los campos que de verdad regresan: la foto no cambió.
    expect(log).toMatchObject({ entity: 'equipo', entityId: fichaId, fields: ['bio', 'certification'], summary: 'Deshizo la aprobación del cambio de Gaby' });
  });

  it('borra el aviso de la coach si no lo leyó y vuelve a avisar a quienes aprueban, menos a quien deshizo', async () => {
    const id = await aprobada();
    expect((await listNotifications(db, coach.id)).map((n) => n.message)).toContain('Aprobaron tu cambio de la presentación y la certificación. Se verá en la página cuando se publique.');
    await undoApproval(db, duena, id);
    expect(await listNotifications(db, coach.id)).toHaveLength(0);
    expect(await countUnread(db, duena.id)).toBe(0);
    expect(await countUnread(db, duena2.id)).toBe(1);
    const [n] = await listNotifications(db, duena2.id);
    expect(n).toMatchObject({ message: 'Gaby pidió cambiar la presentación y la certificación', href: `/panel/equipo/solicitudes/${id}` });
    // Y se puede volver a aprobar.
    await approveProfileChange(db, duena, id, {}, await visto(id));
    expect(await ficha()).toMatchObject({ bio: 'Bio nueva.', version: 4 });
  });

  it('si la coach ya leyó el aviso, se queda y dice que se deshizo', async () => {
    const id = await aprobada();
    await markAllRead(db, coach.id);
    await undoApproval(db, duena, id);
    const [n] = await listNotifications(db, coach.id);
    expect(n).toMatchObject({ message: 'Se deshizo la aprobación de tu cambio. Tu solicitud sigue por revisar.' });
    expect(n.readAt).not.toBeNull();
  });

  it('el aviso de la respuesta no se cierra con los de las dueñas', async () => {
    const id = await aprobada();
    await closeNotifications(db, id);
    const rows = await db.select().from(notification).where(eq(notification.userId, coach.id));
    expect(rows).toEqual([expect.objectContaining({ refId: `respuesta:${id}`, readAt: null })]);
  });

  it('devuelve la foto de antes, si todavía existe', async () => {
    const img = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const vieja = await storePhoto(db, storage, img, 'equipo', 'center', duena.id);
    await db.update(teamMember).set({ photoId: vieja.id }).where(eq(teamMember.id, fichaId));
    const nueva = await storePhoto(db, storage, img, 'equipo', 'center', coach.id);
    const otra = await submitProfileChange(db, coach, { bio: 'Bio vieja.', certification: 'Pilates Reformer', photoId: nueva.id });
    await approveProfileChange(db, duena, otra.id, {}, await visto(otra.id));
    expect((await ficha()).photoId).toBe(nueva.id);
    await undoApproval(db, duena, otra.id);
    expect((await ficha()).photoId).toBe(vieja.id);

    // Si la foto de antes ya se borró, no se deshace, y la pantalla dice por qué.
    await approveProfileChange(db, duena, otra.id, {}, await visto(otra.id));
    await db.delete(photo).where(eq(photo.id, vieja.id));
    const gone = 'Ya no se puede deshacer: la foto que tenía antes ya no está.';
    expect((await getRequestForReview(db, storage, duena, otra.id))?.undoBlocker).toBe(gone);
    await expect(undoApproval(db, duena, otra.id)).rejects.toThrow(gone);
    expect((await ficha()).photoId).toBe(nueva.id);
  });

  it('la solicitud vuelve con lo que mandó la coach, sin los ajustes de la dueña', async () => {
    const { id } = await submitProfileChange(db, coach, { bio: 'Bio de la coach.', certification: 'Certificada en Reformer', photoId: null });
    await approveProfileChange(db, duena, id, { bio: 'Bio ajustada por la dueña.' }, await visto(id));
    expect(await solicitud(id)).toMatchObject({ bio: 'Bio ajustada por la dueña.' });
    await undoApproval(db, duena, id);
    expect(await solicitud(id)).toMatchObject({ status: 'en_revision', bio: 'Bio de la coach.', certification: 'Certificada en Reformer' });
    expect((await getRequestForReview(db, storage, duena, id))?.request.bio).toBe('Bio de la coach.');
  });

  it('no se deshace si la ficha cambió después', async () => {
    const id = await aprobada();
    const f = await ficha();
    await updateTeamMember(db, duena, fichaId, { name: f.name, role: f.role, certification: f.certification, bio: 'Otra cosa.', kind: f.kind, photoId: f.photoId }, { expectedVersion: f.version });
    await expect(undoApproval(db, duena, id)).rejects.toThrow('Ya no se puede deshacer: el perfil cambió después de aprobarlo.');
    expect((await getRequestForReview(db, storage, duena, id))?.undoBlocker).toBe('Ya no se puede deshacer: el perfil cambió después de aprobarlo.');
  });

  /** Una copia de la página como está ahora, como la que guarda cada publicación. */
  const publicar = async (status: 'lista' | 'publicando') =>
    db.insert(publication).values({ status, snapshot: await buildPublicSite(db), requestedBy: duena.id, finishedAt: status === 'lista' ? new Date() : null });

  it('si se publicó antes de aprobar, sí se deshace', async () => {
    await publicar('lista');
    const id = await aprobada();
    expect((await getRequestForReview(db, storage, duena, id))?.undoBlocker).toBeNull();
    await undoApproval(db, duena, id);
    expect(await ficha()).toMatchObject({ bio: 'Bio vieja.' });
  });

  it('si se publicó después de aprobar, no se deshace', async () => {
    const id = await aprobada();
    await publicar('lista');
    const review = await getRequestForReview(db, storage, duena, id);
    expect(review).toMatchObject({ undoBlocker: 'Ya no se puede deshacer: el cambio ya se publicó.', outcome: 'publicado' });
    await expect(undoApproval(db, duena, id)).rejects.toThrow('Ya no se puede deshacer: el cambio ya se publicó.');
  });

  it('si se está publicando con el cambio, tampoco', async () => {
    const id = await aprobada();
    await publicar('publicando');
    await expect(undoApproval(db, duena, id)).rejects.toThrow('Ya no se puede deshacer: el cambio ya se publicó.');
  });

  it('no se deshace si la ficha ya no es de la cuenta de la coach', async () => {
    const id = await aprobada();
    const otra = await makeMember(db, { name: 'Otra', role: 'coach' });
    await db.update(teamMember).set({ userId: otra.id }).where(eq(teamMember.id, fichaId));
    const msg = 'Ya no se puede deshacer: la ficha ya no es de la cuenta de la coach.';
    expect((await getRequestForReview(db, storage, duena, id))?.undoBlocker).toBe(msg);
    await expect(undoApproval(db, duena, id)).rejects.toThrow(msg);
  });

  it('no se deshace si la coach ya no puede proponer cambios', async () => {
    const id = await aprobada();
    const msg = 'Ya no se puede deshacer: esta persona ya no puede proponer cambios.';
    await setUserPermission(db, duena, coach.id, 'perfil.proponer', false);
    expect((await getRequestForReview(db, storage, duena, id))?.undoBlocker).toBe(msg);
    await expect(undoApproval(db, duena, id)).rejects.toThrow(msg);
  });

  it('no se deshace si la cuenta de la coach está desactivada', async () => {
    const id = await aprobada();
    await db.update(user).set({ active: false }).where(eq(user.id, coach.id));
    await expect(undoApproval(db, duena, id)).rejects.toThrow('Ya no se puede deshacer: esta persona ya no puede proponer cambios.');
  });

  it('no se deshace si la coach mandó otra propuesta', async () => {
    const id = await aprobada();
    await submitProfileChange(db, coach, cambio('Bio más nueva.'));
    await expect(undoApproval(db, duena, id)).rejects.toThrow('Ya no se puede deshacer: la coach mandó otra propuesta.');
  });

  it('una aprobación que no cambió nada no se deshace', async () => {
    const { id } = await submitProfileChange(db, coach, { bio: 'Bio nueva.', certification: 'Pilates Reformer', photoId: null });
    await approveProfileChange(db, duena, id, { bio: 'Bio vieja.' }, await visto(id));
    expect((await solicitud(id)).before).toBeNull();
    expect((await getRequestForReview(db, storage, duena, id))?.outcome).toBe('sin_cambios');
    await expect(undoApproval(db, duena, id)).rejects.toThrow('Esta aprobación no cambió nada, así que no hay nada que deshacer.');
  });

  it('una aprobación de antes de 0010 (sin cómo estaba) que sí cambió la ficha no dice que no cambió nada', async () => {
    const id = await aprobada();
    // Antes de 0010 no se guardaba cómo estaba la ficha: el registro es lo único que dice si cambió.
    await db.update(profileChangeRequest).set({ before: null }).where(eq(profileChangeRequest.id, id));
    const review = await getRequestForReview(db, storage, duena, id);
    expect(review).toMatchObject({ outcome: 'sin_publicar', undoBlocker: 'Esta aprobación es de antes de que se pudiera deshacer, así que no se puede deshacer.' });
    await expect(undoApproval(db, duena, id)).rejects.toThrow('es de antes de que se pudiera deshacer');
    expect(await ficha()).toMatchObject({ bio: 'Bio nueva.' });

    // Ya publicada como está hoy, dice que ya está en la página.
    await publicar('lista');
    expect((await getRequestForReview(db, storage, duena, id))?.outcome).toBe('publicado');
  });

  it('una aprobación vieja de otra persona o de otra hora no cuenta como el cambio de esta solicitud', async () => {
    const id = await aprobada();
    await db.update(profileChangeRequest).set({ before: null }).where(eq(profileChangeRequest.id, id));
    await db.update(auditLog).set({ actorId: duena2.id }).where(eq(auditLog.entityId, fichaId));
    expect((await getRequestForReview(db, storage, duena, id))?.outcome).toBe('desconocido');
    await db.update(auditLog).set({ actorId: duena.id, createdAt: new Date(Date.now() - 60 * 60_000) }).where(eq(auditLog.entityId, fichaId));
    expect((await getRequestForReview(db, storage, duena, id))?.outcome).toBe('desconocido');
  });

  it('sin nada en el registro no se puede saber si cambió', async () => {
    const id = await aprobada();
    await db.update(profileChangeRequest).set({ before: null }).where(eq(profileChangeRequest.id, id));
    await db.delete(auditLog);
    const review = await getRequestForReview(db, storage, duena, id);
    expect(review).toMatchObject({ outcome: 'desconocido', undoBlocker: 'Esta aprobación es de antes de que se pudiera deshacer, así que no se puede deshacer.' });
  });

  it('una solicitud por revisar o con ajuste pedido no se deshace', async () => {
    const { id } = await submitProfileChange(db, coach, cambio('Bio nueva.'));
    expect((await getRequestForReview(db, storage, duena, id))?.undoBlocker).toBeNull();
    await expect(undoApproval(db, duena, id)).rejects.toThrow('no hay nada que deshacer');
    await rejectProfileChange(db, duena, id, 'Ajusta esto, por favor.', await visto(id));
    await expect(undoApproval(db, duena, id)).rejects.toThrow('no hay nada que deshacer');
  });

  it('solo quien puede aprobar, y con un id que existe', async () => {
    const id = await aprobada();
    await expect(undoApproval(db, coach, id)).rejects.toThrow('No tienes permiso');
    await expect(undoApproval(db, duena, 'no-es-un-id')).rejects.toThrow('No encontramos esa solicitud');
    expect(await ficha()).toMatchObject({ bio: 'Bio nueva.' });
  });
});

describe('cuando revisa Soporte', () => {
  it('el ajuste le llega a la coach firmado por Gerencia, sin nombre ni foto de Soporte', async () => {
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    const { id } = await submitProfileChange(db, coach, cambio('Uno.'));
    await rejectProfileChange(db, soporte, id, 'Muy corta.', await visto(id));
    const [n] = await listNotifications(db, coach.id);
    expect(n.message).toBe('Gerencia te pidió un ajuste a tu cambio de la presentación. Entra para leerlo.');
    const mine = await getMyProfile(db, storage, coach);
    expect(mine?.last).toMatchObject({ status: 'rechazada', reviewer: null });
  });

  it('si revisa alguien del estudio, sale su nombre', async () => {
    const { id } = await submitProfileChange(db, coach, cambio('Uno.'));
    await rejectProfileChange(db, duena, id, 'Muy corta.', await visto(id));
    const [n] = await listNotifications(db, coach.id);
    expect(n.message).toBe('Ximena te pidió un ajuste a tu cambio de la presentación. Entra para leerlo.');
  });
});

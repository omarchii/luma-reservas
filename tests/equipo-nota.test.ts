import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { eq, inArray } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { classSession, teamMember } from '@/db/schema';
import { deliverPending, type DeliveryDeps } from '@/lib/avisos/entrega';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { sendReminders } from '@/lib/booking/clock';
import type { EmailMessage } from '@/lib/email/drivers';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { loadCamino } from '@/lib/alumna/camino';
import { loadClase } from '@/lib/alumna/clase';
import { loadEspera, loadFilas } from '@/lib/alumna/espera';
import { loadHorario } from '@/lib/alumna/horario';
import { loadMisClases } from '@/lib/alumna/mis-clases';
import { loadMovimientos } from '@/lib/alumna/movimientos';
import { loadRail } from '@/lib/alumna/rail';
import { abrirBandeja, listInbox } from '@/lib/avisos/bandeja';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { claseParaEquipo } from '@/lib/equipo/dia';
import { guardarNota } from '@/lib/equipo/nota';
import { memoryStorage } from '@/lib/photos/storage';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

vi.mock('server-only', () => ({}));

/** Para meter algo «entre la lectura y la escritura» de guardarNota: corre una vez, después de leer las reglas. */
const enMedio = vi.hoisted(() => ({ fn: null as null | (() => Promise<void>) }));
vi.mock('@/lib/booking/rules', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/booking/rules')>();
  return {
    ...real,
    getBookingRules: async (...args: Parameters<typeof real.getBookingRules>) => {
      const r = await real.getBookingRules(...args);
      const f = enMedio.fn;
      enMedio.fn = null;
      if (f) await f();
      return r;
    },
  };
});

let db: Db;
let studio: Studio;
let cls: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
});

const notaDe = async (id: string) => {
  const [c] = await db.select().from(classSession).where(eq(classSession.id, id));
  return c;
};

describe('nota de la clase', () => {
  it('la escriben Recepción y la coach de la clase; vacía la borra', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect(await guardarNota(db, recepcion, { classId: cls, text: '  Ana llega 10 min tarde  ' }, at('2026-11-24', '10:00'))).toEqual({ note: 'Ana llega 10 min tarde' });
    expect(await notaDe(cls)).toMatchObject({ staffNote: 'Ana llega 10 min tarde', staffNoteBy: recepcion.id, staffNoteAt: at('2026-11-24', '10:00') });
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await guardarNota(db, coach, { classId: cls, text: '' }, at('2026-11-24', '11:00'));
    expect(await notaDe(cls)).toMatchObject({ staffNote: null, staffNoteBy: null, staffNoteAt: null });
  });

  it('solo espacios también la borra (la CHECK de la base no lo atraparía)', async () => {
    const gerencia = await makeEquipo(db, 'duena');
    await guardarNota(db, gerencia, { classId: cls, text: 'Traer toallas' }, at('2026-11-24', '10:00'));
    expect(await guardarNota(db, gerencia, { classId: cls, text: '   \n\t ' }, at('2026-11-24', '10:05'))).toEqual({ note: null });
    expect(await notaDe(cls)).toMatchObject({ staffNote: null, staffNoteBy: null, staffNoteAt: null });
  });

  it('es una sola por clase: quien guarda al último la reemplaza', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await guardarNota(db, recepcion, { classId: cls, text: 'Primera' }, at('2026-11-24', '10:00'));
    await guardarNota(db, coach, { classId: cls, text: 'Segunda' }, at('2026-11-24', '10:30'));
    expect(await notaDe(cls)).toMatchObject({ staffNote: 'Segunda', staffNoteBy: coach.id, staffNoteAt: at('2026-11-24', '10:30') });
  });

  it('140 letras sí (después de quitar espacios); 141 no', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    expect(await guardarNota(db, recepcion, { classId: cls, text: ` ${'x'.repeat(140)} ` }, at('2026-11-24', '10:00'))).toEqual({ note: 'x'.repeat(140) });
  });

  it('cuenta por letras, como la base: 140 emojis pasan y se guardan; 141 no', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const emojis = (n: number) => '\u{1F9D8}'.repeat(n); // una letra para la base, dos unidades para `.length`
    expect(emojis(140).length).toBe(280);
    await guardarNota(db, recepcion, { classId: cls, text: emojis(140) }, at('2026-11-24', '10:00'));
    expect((await notaDe(cls)).staffNote).toBe(emojis(140));
    await expect(guardarNota(db, recepcion, { classId: cls, text: emojis(141) }, at('2026-11-24', '10:05'))).rejects.toThrow('Es muy larga. Usa hasta 140 letras.');
    expect((await notaDe(cls)).staffNote).toBe(emojis(140));
  });

  it('con la clase cancelada, a quien la ve se le dice que el estudio la canceló (antes que lo del permiso)', async () => {
    await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-24', '09:00'));
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(guardarNota(db, recepcion, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('El estudio canceló esta clase.');
    const soloVe = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] });
    await expect(guardarNota(db, soloVe, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('El estudio canceló esta clase.');
    // A quien no la ve, sigue sin existir.
    const otra = await makeEquipo(db, 'coach');
    await expect(guardarNota(db, otra, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('No encontramos esa clase.');
    expect((await notaDe(cls)).staffNote).toBeNull();
  });

  it('si la cancelan entre la lectura y la escritura, no escribe y dice que el estudio la canceló', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    enMedio.fn = async () => {
      await db.update(classSession).set({ status: 'cancelada', cancelledAt: at('2026-11-24', '10:00') }).where(eq(classSession.id, cls));
    };
    await expect(guardarNota(db, recepcion, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('El estudio canceló esta clase.');
    expect(enMedio.fn).toBeNull(); // sí corrió en medio
    expect(await notaDe(cls)).toMatchObject({ staffNote: null, staffNoteBy: null, staffNoteAt: null });
  });

  it('si le cambian la coach entre la lectura y la escritura, la de antes no escribe («Esta clase ya no es tuya.»); Recepción sí', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    enMedio.fn = async () => {
      await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, cls));
    };
    await expect(guardarNota(db, coach, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('Esta clase ya no es tuya.');
    expect(enMedio.fn).toBeNull(); // sí corrió en medio
    expect(await notaDe(cls)).toMatchObject({ staffNote: null, staffNoteBy: null, staffNoteAt: null });
    // Quien la ve por «Ver todas las clases» no depende de la coach.
    const recepcion = await makeEquipo(db, 'recepcion');
    enMedio.fn = async () => {
      await db.update(classSession).set({ coachId: studio.coachId }).where(eq(classSession.id, cls));
    };
    expect(await guardarNota(db, recepcion, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).toEqual({ note: 'hola' });
  });

  it('una coach a la que le quitaron la clase y luego la cancelaron: dice que el estudio la canceló', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    enMedio.fn = async () => {
      await db.update(classSession).set({ status: 'cancelada', cancelledAt: at('2026-11-24', '10:00') }).where(eq(classSession.id, cls));
    };
    await expect(guardarNota(db, coach, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('El estudio canceló esta clase.');
  });

  it('más de 140 letras no; una coach que no la da, tampoco', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(guardarNota(db, recepcion, { classId: cls, text: 'x'.repeat(141) }, at('2026-11-24', '10:00'))).rejects.toThrow('Es muy larga. Usa hasta 140 letras.');
    const otra = await makeEquipo(db, 'coach');
    await expect(guardarNota(db, otra, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('No encontramos esa clase.');
    expect((await notaDe(cls)).staffNote).toBeNull();
  });

  it('quien ve la clase sin «Escribir la nota» no puede; una clase que no existe, tampoco', async () => {
    const soloVe = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] });
    await expect(guardarNota(db, soloVe, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('No tienes permiso');
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(guardarNota(db, recepcion, { classId: 'no-es-uuid', text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('No encontramos esa clase.');
    await expect(guardarNota(db, recepcion, { classId: '00000000-0000-4000-8000-000000000000', text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('No encontramos esa clase.');
  });
});

/** Las notas del equipo nunca llegan a la cuenta de la alumna (carril del panel, 2026-12-01). */
describe('la coach escribe la nota solo en sus clases (decisión del usuario, 2026-12-06)', () => {
  it('con «Ver todas las clases» lee la nota de otra clase, pero no la escribe; en la suya, sí', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const deMary = await makeClass(db, studio, '2026-11-26', '08:00');
    await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, deMary));
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['clases.ver_todas', 'clases.ver_propias', 'clases.nota'] });
    await guardarNota(db, await makeEquipo(db, 'recepcion'), { classId: deMary, text: 'Trae toalla' }, at('2026-11-24', '10:00'));
    // La lee (la ve por «Ver todas las clases»)...
    const vista = await claseParaEquipo(db, coach, deMary, at('2026-11-24', '10:00'), { storage: memoryStorage() });
    expect(vista.nota).toBe('Trae toalla');
    expect(vista.acceso).toMatchObject({ ver: true, esSuya: false, nota: false });
    // ...pero no la escribe.
    await expect(guardarNota(db, coach, { classId: deMary, text: 'otra cosa' }, at('2026-11-24', '10:00'))).rejects.toThrow('Esta clase no es tuya.');
    expect((await notaDe(deMary)).staffNote).toBe('Trae toalla');
    // En la suya sí.
    expect(await guardarNota(db, coach, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).toEqual({ note: 'hola' });
  });

  it('con «Ver todas las clases», si le quitan la clase entre la lectura y la escritura, no escribe', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['clases.ver_todas', 'clases.ver_propias', 'clases.nota'] });
    enMedio.fn = async () => {
      await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, cls));
    };
    await expect(guardarNota(db, coach, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('Esta clase ya no es tuya.');
    expect((await notaDe(cls)).staffNote).toBeNull();
  });

  it('Recepción y Gerencia la escriben en cualquiera', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, cls));
    expect(await guardarNota(db, await makeEquipo(db, 'recepcion'), { classId: cls, text: 'uno' }, at('2026-11-24', '10:00'))).toEqual({ note: 'uno' });
    // Una Gerencia que también da clases (con su ficha) escribe en las que no da.
    const gerencia = await makeEquipo(db, 'duena', { coachId: studio.coachId });
    expect(await guardarNota(db, gerencia, { classId: cls, text: 'dos' }, at('2026-11-24', '10:00'))).toEqual({ note: 'dos' });
  });
});

describe('la nota es por permiso, no por puesto (decisión 12)', () => {
  async function claseDeMary() {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, cls));
    return cls;
  }

  it('Recepción a la que se le quitó «en todas» la escribe solo en las que da: en otra, «Esta clase no es tuya.»', async () => {
    const deMary = await claseDeMary();
    const recepcion = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'clases.nota'] });
    await expect(guardarNota(db, recepcion, { classId: deMary, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('Esta clase no es tuya.');
    expect((await notaDe(deMary)).staffNote).toBeNull();
  });

  it('con «en todas» la escribe en cualquiera que vea, sea cual sea su puesto', async () => {
    const deMary = await claseDeMary();
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['clases.ver_todas', 'clases.ver_propias', 'clases.nota_todas'] });
    expect(await guardarNota(db, coach, { classId: deMary, text: 'Trae toalla' }, at('2026-11-24', '10:00'))).toEqual({ note: 'Trae toalla' });
  });

  it('sin ninguna de las dos no la escribe y tampoco la lee; con cualquiera, la lee', async () => {
    await guardarNota(db, await makeEquipo(db, 'recepcion'), { classId: cls, text: 'Trae toalla' }, at('2026-11-24', '10:00'));
    const soloVe = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas'] });
    await expect(guardarNota(db, soloVe, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('No tienes permiso');
    expect((await claseParaEquipo(db, soloVe, cls, at('2026-11-24', '10:00'), { storage: memoryStorage() })).nota).toBeNull();
    const conNota = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['clases.ver_propias', 'clases.nota'] });
    expect((await claseParaEquipo(db, conNota, cls, at('2026-11-24', '10:00'), { storage: memoryStorage() })).nota).toBe('Trae toalla');
    // Solo con «en todas», sin la de las que da: también la lee.
    const soloTodas = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'clases.nota_todas'] });
    expect((await claseParaEquipo(db, soloTodas, cls, at('2026-11-24', '10:00'), { storage: memoryStorage() })).nota).toBe('Trae toalla');
  });

  it('con «en todas» pero solo «Ver sus clases», si le quitan la clase entre la lectura y la escritura, no escribe', async () => {
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId, permissions: ['clases.ver_propias', 'clases.nota_todas'] });
    enMedio.fn = async () => {
      await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, cls));
    };
    await expect(guardarNota(db, coach, { classId: cls, text: 'hola' }, at('2026-11-24', '10:00'))).rejects.toThrow('Esta clase ya no es tuya.');
    expect(enMedio.fn).toBeNull(); // sí corrió en medio
    expect((await notaDe(cls)).staffNote).toBeNull();
  });
});

describe('la nota no sale del panel', () => {
  const archivos = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? archivos(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
    });
  const raiz = join(__dirname, '..', 'src');
  const deLaAlumna = () => {
    const donde = ['app/alumna', 'lib/alumna', 'lib/avisos', 'lib/publish', 'app/api'].flatMap((d) => archivos(join(raiz, d)));
    donde.push(join(raiz, 'lib/booking/notices.ts'));
    return donde;
  };

  it('ningún archivo de la alumna, de los avisos ni de la web pública la lee', () => {
    const conNota = deLaAlumna().filter((p) => /staffNote|staff_note/.test(readFileSync(p, 'utf8')));
    expect(conNota).toEqual([]);
  });

  it('ni trae la fila entera de la clase (una columna nueva se colaría sola)', () => {
    // `lockClass` y `lockClasses` devuelven la fila entera (son de las operaciones de `booking/`, no de las lecturas).
    const filaEntera = /select\(\)\s*\.from\(classSession\)|:\s*classSession\s*[,}]|lockClass\(|lockClasses\(|getTableColumns\(classSession\)|query\.classSession/;
    const conFila = deLaAlumna().filter((p) => filaEntera.test(readFileSync(p, 'utf8')));
    expect(conFila).toEqual([]);
    // Y la que la bloquea no se usa ni de nombre en lo de la alumna ni en los avisos.
    const conLock = ['app/alumna', 'lib/alumna', 'lib/avisos'].flatMap((d) => archivos(join(raiz, d))).filter((p) => /\blockClass/.test(readFileSync(p, 'utf8')));
    expect(conLock).toEqual([]);
  });

  it('con la nota guardada antes, ningún aviso ni correo la trae (reserva, fila, lugar ofrecido, recordatorio, clase cancelada)', async () => {
    const SECRETA = 'NOTA-SECRETA-de-los-avisos';
    const recepcion = await makeEquipo(db, 'recepcion');
    const llena = await makeClass(db, studio, '2026-11-25', '09:00');
    // La nota va primero: todo aviso de abajo se arma con ella ya en la clase.
    for (const id of [cls, llena]) await guardarNota(db, recepcion, { classId: id, text: SECRETA }, at('2026-11-23', '09:00'));
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, at('2026-11-23', '10:00'));
    await book(db, alumna(ana), { studentId: ana, classId: cls }, at('2026-11-23', '10:00'));
    const [primera] = await fillClass(db, llena, at('2026-11-23', '10:00'));
    await joinWaitlist(db, alumna(ana), { studentId: ana, classId: llena }, at('2026-11-23', '11:00'));
    // Se libera un lugar: a Ana se le ofrece.
    await cancelBooking(db, alumna(primera.studentId), { studentId: primera.studentId, bookingId: primera.bookingId }, at('2026-11-24', '10:00'));

    const emails: EmailMessage[] = [];
    const deps: DeliveryDeps = {
      sendEmail: async (m) => {
        emails.push(m);
      },
      push: null,
      origin: 'https://reservas.lumapilates.mx',
      assetsBase: 'https://app.lumapilates.mx/correo',
      clock: () => 0,
    };
    // El recordatorio (3 horas antes de las 8:00) y su entrega; luego el estudio cancela las dos clases.
    expect(await sendReminders(db, at('2026-11-25', '05:30'))).toBeGreaterThan(0);
    await deliverPending(db, at('2026-11-25', '05:31'), deps);
    await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '06:00'));
    await cancelClass(db, SISTEMA, { classId: llena }, at('2026-11-25', '06:00'));
    await deliverPending(db, at('2026-11-25', '06:01'), deps);

    const avisos = [...(await listInbox(db, ana)), ...(await listInbox(db, primera.studentId))];
    const tipos = new Set(avisos.map((a) => a.kind));
    for (const k of ['reserva_hecha', 'recordatorio', 'clase_cancelada']) expect(tipos).toContain(k);
    expect(tipos.has('lugar_liberado') || tipos.has('lugar_para_todas')).toBe(true);
    expect(emails.length).toBeGreaterThan(0);
    const todo = JSON.stringify([avisos, emails]);
    expect(todo).not.toContain(SECRETA);
  });

  it('con una nota guardada, nada de lo que lee la alumna la trae (Mis clases, la clase, la lista, el horario, la bandeja y más)', async () => {
    const SECRETA = 'NOTA-SECRETA-del-equipo';
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, at('2026-11-23', '10:00'));
    const reserva = await book(db, alumna(ana), { studentId: ana, classId: cls }, at('2026-11-23', '10:00'));
    const llena = await makeClass(db, studio, '2026-11-25', '09:00');
    await fillClass(db, llena, at('2026-11-23', '10:00'));
    const fila = await joinWaitlist(db, alumna(ana), { studentId: ana, classId: llena }, at('2026-11-23', '11:00'));
    await db.update(classSession).set({ staffNote: SECRETA }).where(inArray(classSession.id, [cls, llena]));
    const now = at('2026-11-24', '10:00');
    const storage = memoryStorage();
    const todo = JSON.stringify([
      reserva,
      fila,
      await loadMisClases(db, ana, now),
      await loadClase(db, cls, ana, now, { storage }),
      await loadEspera(db, llena, ana, now, { storage }),
      await loadFilas(db, ana, now),
      await loadHorario(db, ana, now, { storage }),
      await loadRail(db, ana, now, { storage }),
      await loadCamino(db, ana, now),
      await loadMovimientos(db, ana, now),
      await loadCambio(db, ana, reserva.bookingId, now),
      await listInbox(db, ana),
      await abrirBandeja(db, ana, now),
    ]);
    // Que de verdad se leyó algo de esas clases (si no, la prueba pasaría vacía).
    expect(todo).toContain(cls);
    expect(todo).toContain(llena);
    expect(todo).not.toContain(SECRETA);
  });
});

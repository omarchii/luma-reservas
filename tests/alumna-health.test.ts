import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { setting, student, studentHealth } from '@/db/schema';
import * as health from '@/lib/alumna/health';
import { getHealth, needsHealthPrompt, saveHealth, withdrawHealth } from '@/lib/alumna/health';
import { HEALTH_CONSENT_VERSION } from '@/lib/alumna/legal';
import { loadAlumna } from '@/lib/alumna/student';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY } from '@/lib/legal/texts';
import { createTestDb } from './helpers/db';

const NOW = new Date('2026-11-25T15:00:00Z');
const LATER = new Date('2026-12-02T15:00:00Z');
const SALUD = { hasInjury: true, injury: ' Rodilla derecha operada en 2024 ', pregnant: false, emergencyName: 'Laura Martínez', emergencyPhone: '998 310 2244', consent: true };

let db: Db;
let id: string;

beforeEach(async () => {
  db = await createTestDb();
  id = randomUUID();
  await db.insert(student).values({ id, name: 'Sofía', email: 'sofia@prueba.mx' });
});

const row = async () => (await db.select().from(studentHealth).where(eq(studentHealth.studentId, id)))[0];
const asked = async () => (await db.select({ at: student.healthAskedAt }).from(student).where(eq(student.id, id)))[0].at;
/** Ya terminó el alta (Conócete) sin fila de salud: lo de una alumna de antes o la que borró sus datos. Tu salud la guarda después. */
const yaPasoElAlta = () => db.update(student).set({ healthAskedAt: NOW }).where(eq(student.id, id));

describe('guardar lo de salud', () => {
  it('con el permiso marcado, guarda los datos y el permiso con su fecha y versión', async () => {
    await saveHealth(db, id, SALUD, NOW);
    expect(await row()).toMatchObject({ hasInjury: true, injury: 'Rodilla derecha operada en 2024', pregnant: false, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentVersion: HEALTH_CONSENT_VERSION, consentWithdrawnAt: null });
    expect((await row()).consentAt?.toISOString()).toBe(NOW.toISOString());
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: true, injury: 'Rodilla derecha operada en 2024', consentAt: NOW });
  });

  it('ya pasada el alta (Tu salud), lesión y embarazo también se contestan siempre, como en el alta', async () => {
    await yaPasoElAlta();
    await expect(saveHealth(db, id, { ...SALUD, hasInjury: null, injury: '' }, NOW)).rejects.toMatchObject({ field: 'hasInjury', message: 'Revisa los datos.' });
    await expect(saveHealth(db, id, { ...SALUD, pregnant: null }, NOW)).rejects.toMatchObject({ field: 'pregnant', message: 'Revisa los datos.' });
    expect(await row()).toBeUndefined();
    await saveHealth(db, id, { ...SALUD, hasInjury: false, injury: '' }, LATER);
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: false, injury: '', pregnant: false });
    // Con datos ya guardados tampoco se pueden dejar sin contestar.
    await expect(saveHealth(db, id, { ...SALUD, hasInjury: null, injury: '', pregnant: null }, LATER)).rejects.toMatchObject({ field: 'hasInjury' });
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: false, pregnant: false });
  });

  it('con «Sí» pide cuál; con «No» no guarda el texto', async () => {
    await expect(saveHealth(db, id, { ...SALUD, injury: '   ' }, NOW)).rejects.toMatchObject({ field: 'injury', message: 'Cuéntanos cuál, en pocas palabras.' });
    expect(await row()).toBeUndefined();
    await saveHealth(db, id, { ...SALUD, hasInjury: false, injury: 'quedó escrito antes de marcar No' }, NOW);
    expect(await row()).toMatchObject({ hasInjury: false, injury: '' });
  });

  it('sin marcar el permiso no guarda nada', async () => {
    await expect(saveHealth(db, id, { ...SALUD, consent: false }, NOW)).rejects.toMatchObject({ field: 'consent', message: 'Marca la casilla para guardar tus datos de salud.' });
    expect(await row()).toBeUndefined();
    expect(await asked()).toBeNull();
  });

  it('deja anotado que ya se le pidió, y no se le vuelve a pedir', async () => {
    expect(needsHealthPrompt((await loadAlumna(db, id))!)).toBe(true);
    await saveHealth(db, id, SALUD, NOW);
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
    expect(needsHealthPrompt((await loadAlumna(db, id))!)).toBe(false);
  });

  it('actualizarla después cambia los datos y conserva la fecha del permiso', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await saveHealth(db, id, { ...SALUD, hasInjury: false, injury: '', pregnant: true }, LATER);
    const h = await row();
    expect(h).toMatchObject({ hasInjury: false, injury: '', pregnant: true });
    expect(h.consentAt?.toISOString()).toBe(NOW.toISOString());
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
  });

  it('el contacto de emergencia puede ir vacío, pero no con un celular a medias', async () => {
    await saveHealth(db, id, { ...SALUD, emergencyName: '', emergencyPhone: '' }, NOW);
    expect(await row()).toMatchObject({ emergencyName: '', emergencyPhone: '' });
    await expect(saveHealth(db, id, { ...SALUD, emergencyPhone: '998 31' }, LATER)).rejects.toMatchObject({ field: 'emergencyPhone' });
  });

  it('si retiró el permiso, guardar de nuevo lo da otra vez con fecha nueva', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await db.update(studentHealth).set({ consentWithdrawnAt: new Date('2026-11-30T15:00:00Z') }).where(eq(studentHealth.studentId, id));
    expect((await getHealth(db, id))?.consentAt).toBeNull();
    await saveHealth(db, id, SALUD, LATER);
    const h = await row();
    expect(h.consentAt?.toISOString()).toBe(LATER.toISOString());
    expect(h.consentWithdrawnAt).toBeNull();
  });

  it('si el permiso es de una versión vieja del texto, guardar lo renueva con fecha y versión nuevas', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await db.update(studentHealth).set({ consentVersion: '2025-01' }).where(eq(studentHealth.studentId, id));
    await saveHealth(db, id, SALUD, LATER);
    const h = await row();
    expect(h.consentAt?.toISOString()).toBe(LATER.toISOString());
    expect(h).toMatchObject({ consentVersion: HEALTH_CONSENT_VERSION, consentWithdrawnAt: null });
  });

  it('con datos ya guardados, sin marcar el permiso no cambia nada', async () => {
    await saveHealth(db, id, SALUD, NOW);
    const before = await row();
    await expect(saveHealth(db, id, { ...SALUD, hasInjury: false, injury: '', consent: false }, LATER)).rejects.toMatchObject({ field: 'consent' });
    expect(await row()).toEqual(before);
  });

  it('si llega algo que no es un formulario, el error va en español', async () => {
    await expect(saveHealth(db, id, null, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.' });
    expect(await row()).toBeUndefined();
  });

  it('si el texto del permiso cambió en los textos legales, guardar lo renueva con su versión', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value: { ...DEFAULT_LEGAL_TEXTS, permisoSalud: { version: '2027-01', texto: 'Texto revisado por el abogado.' } } });
    await saveHealth(db, id, SALUD, LATER);
    const h = await row();
    expect(h).toMatchObject({ consentVersion: '2027-01', consentWithdrawnAt: null });
    expect(h.consentAt?.toISOString()).toBe(LATER.toISOString());
  });
});

describe('en el alta (Conócete), lo de salud es obligatorio', () => {
  // «no va a estar el ahora no, siempre tiene que responder»: lesión, embarazo y la casilla; el contacto puede ir vacío.
  const NO_NO = { hasInjury: false, injury: '', pregnant: false, emergencyName: '', emergencyPhone: '', consent: true };

  it('sin contestar la lesión no guarda nada y Conócete sigue pendiente', async () => {
    await expect(saveHealth(db, id, { ...NO_NO, hasInjury: null }, NOW)).rejects.toMatchObject({ field: 'hasInjury', message: 'Revisa los datos.' });
    expect(await row()).toBeUndefined();
    expect(await asked()).toBeNull();
  });

  it('sin contestar el embarazo no guarda nada y Conócete sigue pendiente', async () => {
    await expect(saveHealth(db, id, { ...NO_NO, pregnant: null }, NOW)).rejects.toMatchObject({ field: 'pregnant', message: 'Revisa los datos.' });
    expect(await row()).toBeUndefined();
    expect(needsHealthPrompt((await loadAlumna(db, id))!)).toBe(true);
  });

  it('sin la casilla del permiso no guarda nada y Conócete sigue pendiente', async () => {
    await expect(saveHealth(db, id, { ...NO_NO, consent: false }, NOW)).rejects.toMatchObject({ field: 'consent' });
    expect(await row()).toBeUndefined();
    expect(await asked()).toBeNull();
  });

  it('con «No» y «No», la casilla y el contacto vacío, guarda y termina el alta', async () => {
    await saveHealth(db, id, NO_NO, NOW);
    expect(await row()).toMatchObject({ hasInjury: false, injury: '', pregnant: false, emergencyName: '', emergencyPhone: '', consentWithdrawnAt: null });
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
  });

  it('el contacto, si viene, se revisa como siempre: con el celular a medias no termina', async () => {
    await expect(saveHealth(db, id, { ...NO_NO, emergencyName: 'Laura', emergencyPhone: '998 31' }, NOW)).rejects.toMatchObject({ field: 'emergencyPhone' });
    expect(await asked()).toBeNull();
    await saveHealth(db, id, { ...NO_NO, emergencyName: 'Laura', emergencyPhone: '998 310 2244' }, NOW);
    expect(await row()).toMatchObject({ emergencyName: 'Laura', emergencyPhone: '+52 998 310 2244' });
  });

  it('no hay manera de terminar el alta sin guardar lo de salud («Ahora no, se lo digo a mi coach» ya no existe)', () => {
    expect(Object.keys(health)).not.toContain('skipHealth');
  });
});

describe('borrar mis datos de salud', () => {
  it('deja lesión y embarazo como «no contestó», retira el permiso y conserva el contacto de emergencia', async () => {
    await saveHealth(db, id, SALUD, NOW);
    expect(await withdrawHealth(db, id, LATER)).toBe(true);
    const h = await row();
    expect(h).toMatchObject({ hasInjury: null, injury: '', pregnant: null, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentVersion: HEALTH_CONSENT_VERSION });
    // La fecha en que lo dio se queda (el check de la tabla la pide para retirarlo); se anota cuándo lo retiró.
    expect(h.consentAt?.toISOString()).toBe(NOW.toISOString());
    expect(h.consentWithdrawnAt?.toISOString()).toBe(LATER.toISOString());
    expect(await getHealth(db, id)).toEqual({ hasInjury: null, injury: '', pregnant: null, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentAt: null, withdrawnAt: LATER });
  });

  it('con el permiso retirado, nadie lee lesión ni embarazo aunque quedara algo en la base, y borrar lo limpia', async () => {
    await saveHealth(db, id, SALUD, NOW);
    // Como si algo se hubiera quedado: la fila con el permiso retirado pero con sus respuestas.
    await db.update(studentHealth).set({ consentWithdrawnAt: LATER }).where(eq(studentHealth.studentId, id));
    expect(await getHealth(db, id)).toEqual({ hasInjury: null, injury: '', pregnant: null, emergencyName: 'Laura Martínez', emergencyPhone: '+52 998 310 2244', consentAt: null, withdrawnAt: LATER });
    // «Borrar» borra de verdad, aunque el permiso ya estuviera retirado; la fecha en que lo retiró se queda.
    expect(await withdrawHealth(db, id, new Date('2026-12-09T15:00:00Z'))).toBe(true);
    expect(await row()).toMatchObject({ hasInjury: null, injury: '', pregnant: null });
    expect((await row()).consentWithdrawnAt?.toISOString()).toBe(LATER.toISOString());
  });

  it('sin datos guardados no hace nada', async () => {
    expect(await withdrawHealth(db, id, NOW)).toBe(false);
    expect(await row()).toBeUndefined();
  });

  it('borrar dos veces conserva la primera fecha', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await withdrawHealth(db, id, LATER);
    expect(await withdrawHealth(db, id, new Date('2026-12-09T15:00:00Z'))).toBe(true);
    expect((await row()).consentWithdrawnAt?.toISOString()).toBe(LATER.toISOString());
  });

  it('no se le vuelve a pedir Conócete', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await withdrawHealth(db, id, LATER);
    expect((await asked())?.toISOString()).toBe(NOW.toISOString());
    expect(needsHealthPrompt((await loadAlumna(db, id))!)).toBe(false);
  });

  it('después de borrar, guardar de nuevo da el permiso con fecha nueva', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await withdrawHealth(db, id, LATER);
    const NEXT = new Date('2026-12-09T15:00:00Z');
    await saveHealth(db, id, { ...SALUD, hasInjury: false, injury: '' }, NEXT);
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: false, pregnant: false, consentAt: NEXT, withdrawnAt: null });
    expect((await row()).consentWithdrawnAt).toBeNull();
  });
});

describe('quién lee lo de salud', () => {
  it('solo src/lib/alumna/health.ts toca la tabla de salud: así el permiso retirado vale para todos', () => {
    const src = join(__dirname, '..', 'src');
    const files = (readdirSync(src, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => /\.(ts|tsx)$/.test(f));
    const readers = files.filter((f) => !f.startsWith('db/schema/') && /\bstudentHealth\b|student_health/.test(readFileSync(join(src, f), 'utf8')));
    expect(readers).toEqual(['lib/alumna/health.ts']);
  });
});

describe('las fechas de Tu salud (I13)', () => {
  it('con el permiso en pie entrega su fecha y ninguna de borrado', async () => {
    await saveHealth(db, id, SALUD, NOW);
    expect(await getHealth(db, id)).toMatchObject({ consentAt: NOW, withdrawnAt: null });
  });

  it('al borrar entrega la fecha del borrado, y borrar otra vez no la mueve', async () => {
    await saveHealth(db, id, SALUD, NOW);
    await withdrawHealth(db, id, LATER);
    expect(await getHealth(db, id)).toMatchObject({ consentAt: null, withdrawnAt: LATER });
    await withdrawHealth(db, id, new Date('2026-12-09T15:00:00Z'));
    expect((await getHealth(db, id))?.withdrawnAt?.toISOString()).toBe(LATER.toISOString());
  });

  it('si nunca guardó nada no hay fechas: no hay fila', async () => {
    await yaPasoElAlta();
    expect(await getHealth(db, id)).toBeNull();
  });
});

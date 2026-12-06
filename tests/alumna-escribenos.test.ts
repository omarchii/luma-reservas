import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { setting, student, studentPackage } from '@/db/schema';
import { whatsappLink } from '@/lib/alumna/contacto';
import { TOPICS, loadEscribenos, saldoHint, saldoLinea, topicHints, topicMessage } from '@/lib/alumna/escribenos';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { SETTING_SCHEMAS } from '@/lib/settings/schemas';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

// Lunes 30 de noviembre, 9:00 AM en Cancún.
const NOW = at('2026-11-30', '09:00');

describe('el mensaje ya escrito', () => {
  const base = { fullName: 'Sofía Martínez', paquete: null, clase: null, now: NOW };

  it('con su paquete y su siguiente clase', () => {
    expect(topicMessage('paquete', { ...base, paquete: { name: '12 clases', classes: 12 } })).toBe('Hola, soy Sofía Martínez. Tengo una duda sobre mi paquete de 12 clases.');
    expect(topicMessage('paquete', { ...base, paquete: { name: 'Ilimitado', classes: null } })).toBe('Hola, soy Sofía Martínez. Tengo una duda sobre mi paquete Ilimitado.');
    expect(topicMessage('paquete', { ...base, paquete: { name: 'Clase suelta', classes: 1 } })).toBe('Hola, soy Sofía Martínez. Tengo una duda sobre mi paquete.');
    expect(topicMessage('clase', { ...base, clase: { startsAt: at('2026-11-30', '10:00') } })).toBe('Hola, soy Sofía Martínez. Necesito ayuda con mi clase de hoy a las 10:00 AM.');
    expect(topicMessage('clase', { ...base, clase: { startsAt: at('2026-12-01', '18:00') } })).toBe('Hola, soy Sofía Martínez. Necesito ayuda con mi clase de mañana a las 6:00 PM.');
    expect(topicMessage('clase', { ...base, clase: { startsAt: at('2026-12-08', '08:00') } })).toBe('Hola, soy Sofía Martínez. Necesito ayuda con mi clase del martes 8 de diciembre a las 8:00 AM.');
  });

  it('«a la 1:00», en la mañana y en la tarde', () => {
    expect(topicMessage('clase', { ...base, clase: { startsAt: at('2026-11-30', '13:00') } })).toBe('Hola, soy Sofía Martínez. Necesito ayuda con mi clase de hoy a la 1:00 PM.');
    expect(topicMessage('clase', { ...base, clase: { startsAt: at('2026-12-01', '01:30') } })).toBe('Hola, soy Sofía Martínez. Necesito ayuda con mi clase de mañana a la 1:30 AM.');
  });

  it('sin paquete o sin clase, la frase se acorta', () => {
    expect(topicMessage('paquete', base)).toBe('Hola, soy Sofía Martínez. Tengo una duda sobre mi paquete.');
    expect(topicMessage('clase', base)).toBe('Hola, soy Sofía Martínez. Necesito ayuda con una clase.');
    expect(topicMessage('salud', base)).toBe('Hola, soy Sofía Martínez. Quiero contarles algo de mi salud antes de mi clase.');
    // «Otra cosa» deja el mensaje abierto para que ella siga escribiendo.
    expect(topicMessage('otra', base)).toBe('Hola, soy Sofía Martínez. ');
    expect(topicMessage('otra', { ...base, fullName: '' })).toBe('Hola. ');
  });
});

describe('«Quizá ya está aquí»', () => {
  it('el plazo para cancelar sale de las reglas', () => {
    expect(topicHints('clase', { cancelarHoras: 6 })).toEqual([{ title: 'Cambiar o cancelar', detail: 'Sin costo hasta 6 horas antes, en Mis clases', href: '/mis-clases' }]);
    expect(topicHints('clase', { cancelarHoras: 1 })[0].detail).toBe('Sin costo hasta 1 hora antes, en Mis clases');
    expect(topicHints('clase', { cancelarHoras: 0 })[0].detail).toBe('Sin costo hasta que empiece la clase, en Mis clases');
  });

  it('salud lleva a Tu salud (dice «En Mis datos», como el dibujo); «Tu paquete» solo si llega su saldo; «Otra cosa» no trae nada', () => {
    expect(topicHints('salud', { cancelarHoras: 6 })).toEqual([{ title: 'Anotarlo tú misma', detail: 'En Mis datos; solo lo ven tu coach y la gerencia', href: '/cuenta/salud' }]);
    expect(topicHints('paquete', { cancelarHoras: 6 })).toEqual([]);
    expect(topicHints('paquete', { cancelarHoras: 6 }, { paquete: { detail: 'Vence el 30 de diciembre y te quedan 7', href: '/mis-clases' } })).toEqual([
      { title: 'Tu paquete', detail: 'Vence el 30 de diciembre y te quedan 7', href: '/mis-clases' },
    ]);
    expect(topicHints('otra', { cancelarHoras: 6 })).toEqual([]);
  });

  it('«Tu paquete» dice su saldo como el dibujo; sin paquete, nada', () => {
    expect(saldoLinea({ kind: 'clases', quedan: 7, de: 8, vence: '2026-12-30' })).toBe('Vence el 30 de diciembre y te quedan 7');
    expect(saldoLinea({ kind: 'clases', quedan: 1, de: null, vence: '2027-01-05' })).toBe('Vence el 5 de enero y te queda 1');
    expect(saldoLinea({ kind: 'ilimitado', vence: '2026-12-30' })).toBe('Ilimitado, vence el 30 de diciembre');
    expect(saldoLinea({ kind: 'terminado' })).toBe('Ya no te quedan clases');
    expect(saldoLinea({ kind: 'nunca' })).toBeNull();
  });

  it('«Tu paquete» lleva a Mis clases; terminado, a Paquetes (como Tu cuenta)', () => {
    expect(saldoHint({ kind: 'clases', quedan: 7, de: 8, vence: '2026-12-30' })?.href).toBe('/mis-clases');
    expect(saldoHint({ kind: 'ilimitado', vence: '2026-12-30' })?.href).toBe('/mis-clases');
    expect(saldoHint({ kind: 'terminado' })).toEqual({ detail: 'Ya no te quedan clases', href: '/paquetes' });
    expect(saldoHint({ kind: 'nunca' })).toBeNull();
  });

  it('los cuatro temas, en el orden del diseño', () => {
    expect(TOPICS.map((t) => [t.id, t.title, t.detail])).toEqual([
      ['paquete', 'Un pago o mi paquete', 'Cobros, recibos, vigencia'],
      ['clase', 'Cambiar o cancelar una clase', 'Si ya pasó el tiempo para hacerlo aquí'],
      ['salud', 'Una lesión o embarazo', 'Para que tu coach lo sepa'],
      ['otra', 'Otra cosa', 'Lo que necesites'],
    ]);
  });
});

describe('loadEscribenos', () => {
  it('arma cada tema con su mensaje, su liga de WhatsApp y el contacto del estudio', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const id = await makeStudent(db);
    await db.update(student).set({ lastName: 'Martínez' }).where(eq(student.id, id));
    await db.insert(setting).values([
      { key: 'contacto', value: SEED_SETTINGS.contacto },
      { key: 'direccion', value: SEED_SETTINGS.direccion },
      { key: 'horario', value: SEED_SETTINGS.horario },
    ]);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    const manana = await makeClass(db, studio, '2026-12-01', '10:00');
    await book(db, alumna(id), { studentId: id, classId: manana }, NOW);

    const e = await loadEscribenos(db, { id, name: 'Sofía', lastName: 'Martínez' }, NOW);

    // Como lo deja el esquema del horario al leerlo (normalizeRows).
    expect(e.horario).toEqual(SETTING_SCHEMAS.horario.parse(SEED_SETTINGS.horario).renglones.map((r) => `${r.dias} · ${r.horas}`));
    // El número sin lada, como Mis datos; las ligas conservan el +52.
    expect(e.telefono).toEqual({ texto: '998 407 8307', url: 'tel:+529984078307' });
    // «Abrir el chat» de la columna del estudio: con el mensaje de «Otra cosa».
    expect(e.whatsapp).toEqual({ texto: '998 407 8307', url: whatsappLink('529984078307', 'Hola, soy Sofía Martínez. ') });
    expect(e.donde).toEqual({ lineas: [SEED_SETTINGS.direccion.direccion, 'Cancún'], mapa: SEED_SETTINGS.direccion.enlaceMapa });
    const [paquete, clase] = e.topics;
    // «Tu paquete», con su saldo (una clase ya reservada: le quedan 11).
    expect(paquete.hints).toEqual([{ title: 'Tu paquete', detail: 'Vence el 30 de diciembre y te quedan 11', href: '/mis-clases' }]);
    expect(paquete.message).toBe('Hola, soy Sofía Martínez. Tengo una duda sobre mi paquete de 12 clases.');
    expect(clase.message).toBe('Hola, soy Sofía Martínez. Necesito ayuda con mi clase de mañana a las 10:00 AM.');
    expect(clase.whatsappUrl).toBe(`https://wa.me/529984078307?text=${encodeURIComponent(clase.message)}`);
    expect(clase.hints[0].detail).toBe('Sin costo hasta 6 horas antes, en Mis clases');

    // Si ya empezó y no ha terminado (va tarde, la razón más común para escribir), el mensaje habla de esa clase.
    const tarde = await loadEscribenos(db, { id, name: 'Sofía', lastName: 'Martínez' }, at('2026-12-01', '10:20'));
    expect(tarde.topics[1].message).toBe('Hola, soy Sofía Martínez. Necesito ayuda con mi clase de hoy a las 10:00 AM.');
  });

  it('«Tu paquete» con el paquete en pausa: la fecha ya corrida por la pausa y las mismas clases', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const id = await makeStudent(db);
    const p = await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    // En pausa desde hoy, cinco días: sus días no corren y vence cinco días después.
    const r = await requestFreeze(db, alumna(id), { studentId: id, packageId: p, fromDate: '2026-11-30', toDate: '2026-12-04', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: r.requestId, accept: true }, NOW);
    const e = await loadEscribenos(db, { id, name: 'Sofía', lastName: '' }, NOW);
    expect(e.topics[0].hints).toEqual([{ title: 'Tu paquete', detail: 'Vence el 4 de enero y te quedan 12', href: '/mis-clases' }]);
  });

  it('el paquete es el que le sirve hoy: vencido o sin vigencia aún, no se nombra', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const id = await makeStudent(db);
    // Empieza mañana: hoy no le sirve.
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12', startsOn: '2026-12-01' }, NOW);
    const e = await loadEscribenos(db, { id, name: 'Sofía', lastName: '' }, NOW);
    expect(e.topics[0].message).toBe('Hola, soy Sofía. Tengo una duda sobre mi paquete.');
  });

  it('sin WhatsApp en Datos del estudio, no hay botón', async () => {
    const db = await createTestDb();
    const id = await makeStudent(db);
    const e = await loadEscribenos(db, { id, name: 'Sofía', lastName: '' }, NOW);
    expect(e.topics.every((t) => t.whatsappUrl === null)).toBe(true);
    expect(e.telefono).toBeNull();
    expect(e.whatsapp).toBeNull();
    expect(e.donde).toBeNull();
    // Sin paquete, «Tu paquete» no sale.
    expect(e.topics[0].hints).toEqual([]);
    expect(e.topics[0].message).toBe('Hola, soy Sofía. Tengo una duda sobre mi paquete.');
  });

  it('con dos paquetes que vencen el mismo día, nombra el que elegiría reservar (el Ilimitado)', async () => {
    const db = await createTestDb();
    await makeStudio(db);
    const id = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    // Con fecha fija: los dos corren a la vez (sin fila).
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: 'ilimitado', startsOn: '2026-11-30' }, NOW);
    await db.update(studentPackage).set({ expiresOn: '2027-03-01' }).where(eq(studentPackage.studentId, id));
    const e = await loadEscribenos(db, { id, name: 'Sofía', lastName: '' }, NOW);
    expect(e.topics[0].message).toBe('Hola, soy Sofía. Tengo una duda sobre mi paquete Ilimitado.');
  });

  it('si el Ilimitado ya llegó a su tope de hoy, nombra el de 12', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const id = await makeStudent(db);
    const doce = await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    // Con fecha fija: los dos corren a la vez (sin fila).
    const ili = await grantPackage(db, SISTEMA, { studentId: id, typeKey: 'ilimitado', startsOn: '2026-11-30' }, NOW);
    await db.update(studentPackage).set({ expiresOn: '2027-03-01' }).where(eq(studentPackage.studentId, id));
    const hoy = await makeClass(db, studio, '2026-11-30', '10:00');
    await book(db, alumna(id), { studentId: id, classId: hoy }, NOW);
    const e = await loadEscribenos(db, { id, name: 'Sofía', lastName: '' }, NOW);
    expect(doce).not.toBe(ili);
    expect(e.topics[0].message).toBe('Hola, soy Sofía. Tengo una duda sobre mi paquete de 12 clases.');
  });

  it('solo Ilimitado, en su tope de hoy: lo nombra', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const id = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: 'ilimitado' }, NOW);
    const hoy = await makeClass(db, studio, '2026-11-30', '10:00');
    await book(db, alumna(id), { studentId: id, classId: hoy }, NOW);
    const e = await loadEscribenos(db, { id, name: 'Sofía', lastName: '' }, NOW);
    expect(e.topics[0].message).toBe('Hola, soy Sofía. Tengo una duda sobre mi paquete Ilimitado.');
  });
});

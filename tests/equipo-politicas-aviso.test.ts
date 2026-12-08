import { and, eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, student, studentNotification } from '@/db/schema';
import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { avisoReglaDe, notices } from '@/lib/booking/notices';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { NADA_QUE_AVISAR, avisarCambioRegla, cambiarRegla, leerPoliticas } from '@/lib/equipo/politicas';
import { at, makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

const NOW = at('2026-12-08', '10:00');
const LUEGO = at('2026-12-09', '18:00');
const DIA = '2026-12-12';

describe('el aviso de cuándo cancelar sin costo', () => {
  it('con fecha dice desde cuándo y lo de antes; si ya vale, lo de ahora; con 0, hasta que empiece', () => {
    expect(notices.cancelarCambia(5, 24, { desde: DIA, antes: 6 })).toEqual({
      kind: 'regla_cambia',
      title: 'Cambia cuándo puedes cancelar sin costo',
      body: 'Desde el 12 dic, cancelas sin costo hasta 24 horas antes de tu clase. Antes de esa fecha, sigue siendo hasta 6 horas antes.',
      href: '/mis-clases',
      dedupeKey: 'regla:cancelarHoras:5:2026-12-12:6',
    });
    expect(notices.cancelarCambia(6, 1, null)).toMatchObject({
      title: 'Cambió cuándo puedes cancelar sin costo',
      body: 'Ahora cancelas sin costo hasta 1 hora antes de tu clase.',
      dedupeKey: 'regla:cancelarHoras:6',
    });
    expect(notices.cancelarCambia(7, 0, null).body).toBe('Ahora cancelas sin costo hasta que empiece tu clase.');
    expect(notices.cancelarCambia(8, 2, { desde: DIA, antes: 0 }).body).toBe('Desde el 12 dic, cancelas sin costo hasta 2 horas antes de tu clase. Antes de esa fecha, sigue siendo hasta que empiece.');
  });

  it('si el cambio ya no llega: sigue lo de antes', () => {
    expect(notices.cancelarYaNoCambia(9, 6)).toEqual({
      kind: 'regla_cambia',
      title: 'Ya no cambia cuándo puedes cancelar sin costo',
      body: 'Sigues cancelando sin costo hasta 6 horas antes de tu clase.',
      href: '/mis-clases',
      dedupeKey: 'regla:cancelarHoras:9',
    });
    expect(notices.cancelarYaNoCambia(9, 0).body).toBe('Sigues cancelando sin costo hasta que empiece tu clase.');
  });

  it('la clave dice la versión y, si anunció un cambio que viene, desde cuándo y lo de antes', () => {
    expect(avisoReglaDe(notices.cancelarCambia(5, 24, { desde: DIA, antes: 6 }).dedupeKey)).toEqual({ version: 5, programado: { desde: DIA, antes: 6 } });
    expect(avisoReglaDe(notices.cancelarCambia(6, 24, null).dedupeKey)).toEqual({ version: 6, programado: null });
    expect(avisoReglaDe(notices.cancelarYaNoCambia(7, 6).dedupeKey)).toEqual({ version: 7, programado: null });
    expect(avisoReglaDe('textos:permisoSalud:2026-12-08')).toBeNull();
  });
});

describe('avisar a las alumnas', () => {
  let db: Db;
  let g: Equipo;
  let usan: string[];
  const leer = async (now = NOW) => (await leerPoliticas(db, g, now)).grupos.flatMap((x) => x.reglas).find((r) => r.clave === 'cancelarHoras')!;
  const alumnaCon = async (nombre: string, termsAcceptedAt: Date | null, active = true) => {
    const id = await makeStudent(db, nombre);
    await db.update(student).set({ termsAcceptedAt, active }).where(eq(student.id, id));
    return id;
  };
  const avisos = (title: string) =>
    db.select().from(studentNotification).where(and(eq(studentNotification.kind, 'regla_cambia'), eq(studentNotification.title, title)));
  const bitacora = async () => (await db.select().from(auditLog).where(eq(auditLog.action, 'politica.avisar')).orderBy(auditLog.createdAt)).map((a) => a.summary);
  beforeEach(async () => {
    db = await createTestDb();
    g = await makeEquipo(db, 'duena');
    usan = [await alumnaCon('Ana', NOW), await alumnaCon('Bea', NOW)];
    await alumnaCon('Cami', NOW, false); // desactivada
    await alumnaCon('Dani', null); // aún no acepta los términos
  });

  it('a las que usan la app, solo en la campana y ya entregado; una vez por versión; queda en la bitácora', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    expect(r.aviso).toEqual({ tipo: 'cambia', alumnas: 2 });
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: r.regla.marca }, NOW)).toEqual({ avisadas: 2 });
    const llegaron = await db.select().from(studentNotification).where(eq(studentNotification.kind, 'regla_cambia'));
    expect(llegaron.map((a) => a.studentId).sort()).toEqual([...usan].sort());
    for (const a of llegaron) {
      expect(a).toMatchObject({ title: 'Cambia cuándo puedes cancelar sin costo', href: '/mis-clases', emailResult: 'no_aplica', pushResult: 'no_aplica' });
      expect(a.deliveredAt).not.toBeNull();
    }
    // Otra vez, sin cambiar nada: ya lo tienen.
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: r.regla.marca }, NOW)).toEqual({ avisadas: 0 });
    expect(await bitacora()).toEqual(['Avisó en la campana a 2 alumnas: «Cancela sin perder su clase»']);
  });

  it('con una marca que ya no es, choca; Recepción no avisa; una regla sin fecha no se avisa', async () => {
    await expect(avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: 'vieja' }, NOW)).rejects.toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    const m = (await leer()).marca;
    await expect(avisarCambioRegla(db, await makeEquipo(db, 'recepcion'), { clave: 'cancelarHoras', marca: m }, NOW)).rejects.toThrow(SIN_PERMISO);
    await expect(avisarCambioRegla(db, g, { clave: 'pausaDiasMax', marca: m }, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.', field: 'clave' });
    expect(await db.select().from(studentNotification)).toHaveLength(0);
  });

  it('«Quitar el cambio» del que ya se les avisó: avisable; les llega «Ya no cambia» solo a las que lo sabían', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: r.regla.marca }, NOW);
    // Eli empieza a usar la app después del aviso: no sabía del cambio.
    const eli = await alumnaCon('Eli', LUEGO);
    // Mientras, otra regla cambia (sube la versión de las reglas) y no estorba.
    const pausa = (await leerPoliticas(db, g, LUEGO)).grupos.flatMap((x) => x.reglas).find((x) => x.clave === 'pausaDiasMax')!;
    await cambiarRegla(db, g, { clave: 'pausaDiasMax', valor: 20, marca: pausa.marca }, LUEGO);

    const q = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 6, marca: (await leer(LUEGO)).marca }, LUEGO);
    expect(q).toMatchObject({ cambio: true, aviso: { tipo: 'yaNoCambia', alumnas: 2 }, regla: { valor: 6, programado: null } });
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: q.regla.marca }, LUEGO)).toEqual({ avisadas: 2 });
    const yaNo = await avisos('Ya no cambia cuándo puedes cancelar sin costo');
    expect(yaNo.map((a) => a.studentId).sort()).toEqual([...usan].sort());
    expect(yaNo.map((a) => a.studentId)).not.toContain(eli);
    for (const a of yaNo) {
      expect(a).toMatchObject({ body: 'Sigues cancelando sin costo hasta 6 horas antes de tu clase.', href: '/mis-clases', emailResult: 'no_aplica', pushResult: 'no_aplica' });
      expect(a.deliveredAt).not.toBeNull();
    }
    // Otra vez: ya lo tienen, y a Eli tampoco le llega ni éste ni otro.
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: q.regla.marca }, LUEGO)).toEqual({ avisadas: 0 });
    expect(await db.select().from(studentNotification).where(eq(studentNotification.studentId, eli))).toHaveLength(0);
    expect(await bitacora()).toEqual([
      'Avisó en la campana a 2 alumnas: «Cancela sin perder su clase»',
      'Avisó en la campana a 2 alumnas que ya no cambia «Cancela sin perder su clase»',
    ]);
  });

  it('«Quitar el cambio» del que no se les avisó: no hay aviso, y el servidor se niega a mandarlo', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    const q = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 6, marca: r.regla.marca }, NOW);
    expect(q).toMatchObject({ cambio: true, aviso: null, regla: { valor: 6, programado: null } });
    await expect(avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: q.regla.marca }, NOW)).rejects.toMatchObject({ message: NADA_QUE_AVISAR });
    expect(await db.select().from(studentNotification)).toHaveLength(0);
  });

  it('sin ningún cambio guardado, no hay nada que avisar', async () => {
    await expect(avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: (await leer()).marca }, NOW)).rejects.toMatchObject({ message: NADA_QUE_AVISAR });
    expect(await db.select().from(studentNotification)).toHaveLength(0);
  });

  it('el mismo aviso no sale dos veces aunque entre los dos pedidos se guarde otra regla', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: r.regla.marca }, NOW)).toEqual({ avisadas: 2 });
    const pausa = (await leerPoliticas(db, g, LUEGO)).grupos.flatMap((x) => x.reglas).find((x) => x.clave === 'pausaDiasMax')!;
    await cambiarRegla(db, g, { clave: 'pausaDiasMax', valor: 20, marca: pausa.marca }, LUEGO);
    await alumnaCon('Eli', LUEGO);
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: r.regla.marca }, LUEGO)).toEqual({ avisadas: 0 });
    expect(await db.select().from(studentNotification)).toHaveLength(2);
  });

  it('avisado A, B lo reemplaza sin avisar y se quita B: «Ya no cambia», solo a las que sabían de A', async () => {
    const a = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: a.regla.marca }, NOW);
    const eli = await alumnaCon('Eli', LUEGO);
    const b = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 30, marca: a.regla.marca, desde: '2026-12-20' }, LUEGO);
    expect(b.aviso).toEqual({ tipo: 'cambia', alumnas: 3 });
    const q = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 6, marca: b.regla.marca }, LUEGO);
    expect(q.aviso).toEqual({ tipo: 'yaNoCambia', alumnas: 2 });
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: q.regla.marca }, LUEGO)).toEqual({ avisadas: 2 });
    expect((await avisos('Ya no cambia cuándo puedes cancelar sin costo')).map((x) => x.studentId).sort()).toEqual([...usan].sort());
    expect(await db.select().from(studentNotification).where(eq(studentNotification.studentId, eli))).toHaveLength(0);
  });

  it('a la que tenía el aviso y luego se desactivó no le llega «Ya no cambia»', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: r.regla.marca }, NOW);
    await db.update(student).set({ active: false }).where(eq(student.id, usan[1]));
    const q = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 6, marca: r.regla.marca }, LUEGO);
    expect(q.aviso).toEqual({ tipo: 'yaNoCambia', alumnas: 1 });
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: q.regla.marca }, LUEGO)).toEqual({ avisadas: 1 });
    expect((await avisos('Ya no cambia cuándo puedes cancelar sin costo')).map((x) => x.studentId)).toEqual([usan[0]]);
  });

  it('avisado, bajado sin avisar y vuelto a lo de antes con «vale hoy»: la hoja sabe que es «Ya no cambia» y a cuántas', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: r.regla.marca }, NOW);
    await alumnaCon('Eli', LUEGO);
    const b = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 4, marca: r.regla.marca }, LUEGO);
    const s = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 6, marca: b.regla.marca, desde: '2026-12-09' }, LUEGO);
    expect(s.aviso).toEqual({ tipo: 'yaNoCambia', alumnas: 2 });
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: s.regla.marca }, LUEGO)).toEqual({ avisadas: 2 });
  });

  it('«Quitar el cambio» cuando lo último que se les dijo fue otra cosa: no es avisable', async () => {
    // Se les avisó que ya valían 8 horas; luego se programó 24 sin avisar y se quitó.
    const r8 = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 8, marca: (await leer()).marca, desde: '2026-12-08' }, NOW);
    await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: r8.regla.marca }, NOW);
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: r8.regla.marca, desde: DIA }, LUEGO);
    const q = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 8, marca: r.regla.marca }, LUEGO);
    expect(q).toMatchObject({ cambio: true, aviso: null });
  });

  it('bajarla después de avisar un cambio que viene no es «Ya no cambia»: les llega lo de ahora, a todas las que usan la app', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: r.regla.marca }, NOW);
    const eli = await alumnaCon('Eli', LUEGO);
    const b = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 4, marca: r.regla.marca }, LUEGO);
    expect(b.aviso).toEqual({ tipo: 'cambia', alumnas: 3 });
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: b.regla.marca }, LUEGO)).toEqual({ avisadas: 3 });
    const ahora = await avisos('Cambió cuándo puedes cancelar sin costo');
    expect(ahora.map((a) => a.studentId).sort()).toEqual([...usan, eli].sort());
    expect(ahora[0].body).toBe('Ahora cancelas sin costo hasta 4 horas antes de tu clase.');
  });

  it('si el día del cambio ya llegó, volver a lo de antes no es «Ya no cambia»', async () => {
    const r = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 24, marca: (await leer()).marca, desde: DIA }, NOW);
    await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: r.regla.marca }, NOW);
    const despues = at('2026-12-13', '10:00');
    const b = await cambiarRegla(db, g, { clave: 'cancelarHoras', valor: 6, marca: (await leer(despues)).marca }, despues);
    expect(b.aviso).toEqual({ tipo: 'cambia', alumnas: 2 });
    expect(await avisarCambioRegla(db, g, { clave: 'cancelarHoras', marca: b.regla.marca }, despues)).toEqual({ avisadas: 2 });
    expect(await avisos('Ya no cambia cuándo puedes cancelar sin costo')).toHaveLength(0);
    expect((await avisos('Cambió cuándo puedes cancelar sin costo')).map((a) => a.body)).toEqual([
      'Ahora cancelas sin costo hasta 6 horas antes de tu clase.',
      'Ahora cancelas sin costo hasta 6 horas antes de tu clase.',
    ]);
  });
});

describe('la bitácora de cambiar y avisar', () => {
  /*
   * `avisoQueToca` decide por la última entrada `politica.cambiar` o `politica.avisar`. Las dos se escriben con la fila de
   * reglas bloqueada y con `horaReal` (`clock_timestamp()`), así que su orden es el del candado y no el del inicio de su
   * transacción (re-revisión de la 2b-B, R-1). La carrera en sí (un cambio que empezó antes y tomó el candado después de
   * un aviso) no se reproduce en PGlite, que corre una transacción a la vez: va a la tarea 9, con Postgres real. Aquí, que
   * `horaReal` escribe la hora de la base al escribir.
   */
  it('con horaReal, la entrada lleva la hora de la base al escribirla, no la del inicio de la transacción', async () => {
    const db = await createTestDb();
    await db.transaction(async (tx) => {
      await logAudit(tx, { actorId: null, action: 'prueba.inicio', entity: 'prueba', summary: 'al empezar' });
      await tx.execute(sql`select pg_sleep(0.05)`);
      await logAudit(tx, { actorId: null, action: 'prueba.real', entity: 'prueba', summary: 'después', horaReal: true });
      await logAudit(tx, { actorId: null, action: 'prueba.sin', entity: 'prueba', summary: 'después, sin hora real' });
    });
    const hora = async (action: string) => (await db.select().from(auditLog).where(eq(auditLog.action, action)))[0].createdAt.getTime();
    expect(await hora('prueba.sin')).toBe(await hora('prueba.inicio'));
    expect((await hora('prueba.real')) - (await hora('prueba.inicio'))).toBeGreaterThanOrEqual(40);
  });
});

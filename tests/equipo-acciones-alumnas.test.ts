import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { student, studentHealth } from '@/db/schema';
import { NO_ALUMNA } from '@/lib/equipo/alumna-datos';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { makeStudent, makeStudio } from './helpers/booking';
import { ponContacto } from './helpers/contacto';
import { createTestDb, makeMember } from './helpers/db';
import { vioDe } from './helpers/vio';

// Las acciones leen la sesión de Next: aquí se reemplaza por una de prueba. Los correos no salen.
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/email', async (orig) => ({ ...(await orig<typeof import('@/lib/email')>()), sendEmail: vi.fn(async () => {}) }));

const A = await import('@/app/panel/alumnas/actions');
const BAD = { ok: false, message: 'Revisa los datos.' };
const efectivo = (cents: number) => ({ cortesia: false, precioVisto: cents, pagos: [{ method: 'efectivo', amountCents: cents }] });
let db: Db;
let ana: string;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  await db.insert(studentHealth).values({
    studentId: ana,
    hasInjury: true,
    injury: 'Rodilla',
    pregnant: false,
    consentAt: new Date(),
    consentVersion: '1',
  });
  await ponContacto(db, ana, 'Luis', '998 000 0000');
  state.session = null;
});
const miembro = async (id: string) => (await loadMember(db, id)) as Member;
const entra = async (real: { id: string }, viewed?: { id: string }) => {
  state.session = { real: await miembro(real.id), viewed: viewed ? await miembro(viewed.id) : null, viewAsEnded: false, sessionId: 's' };
};

describe('acciones de Alumnas', () => {
  it('alta: el doble envío devuelve la misma; el correo repetido llega con su campo y su código; la ficha se busca por correo', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    const datos = { name: 'Lucía', lastName: 'Gómez', phone: '9981115530', email: 'lucia@correo.mx' };
    const altaId = crypto.randomUUID();
    const r = await A.darDeAltaAction({ altaId, datos });
    expect(r.ok).toBe(true);
    expect(await A.darDeAltaAction({ altaId, datos })).toEqual(r);
    expect(await A.darDeAltaAction({ altaId: crypto.randomUUID(), datos })).toEqual({
      ok: false,
      message: 'Ese correo ya es de otra alumna.',
      field: 'email',
      code: 'correo_existe',
    });
    expect(await A.alumnaPorCorreoAction('LUCIA@correo.mx')).toMatchObject({ ok: true, data: { name: 'Lucía' } });
    expect(await A.darDeAltaAction({ altaId: crypto.randomUUID(), datos: { ...datos, phone: '12' } })).toMatchObject({
      ok: false,
      field: 'datos.phone',
      message: 'Revisa el celular: le faltan o le sobran números.',
    });
    expect(await A.darDeAltaAction({ datos })).toEqual(BAD); // sin `altaId`
  });

  it('alta con paquete: vende en la misma vuelta y el doble envío devuelve la misma venta', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    const input = {
      altaId: crypto.randomUUID(),
      datos: { name: 'Sofía', lastName: 'Paz', phone: '9981112233', email: 'sofia@correo.mx' },
      paquete: { ventaId: crypto.randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: efectivo(210000) },
    };
    const r = await A.darDeAltaAction(input);
    expect(r).toMatchObject({ ok: true, data: { totalCents: 210000 } });
    expect(await A.darDeAltaAction(input)).toEqual(r);
  });

  it('el alta y la llegada con paquete piden `vio` (plan de Ajustes, C4): sin él, o con uno raro, no pasan', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    const datos = { name: 'Rosa', lastName: 'Vega', phone: '9981114455', email: 'rosa@correo.mx' };
    const paquete = { ventaId: crypto.randomUUID(), typeKey: '12', pago: efectivo(210000) };
    const vioBueno = await vioDe(db, '12');
    for (const vio of [undefined, { clases: 0, vigenciaDias: 30 }, { clases: 12 }, { clases: 12, vigenciaDias: 0 }, null]) {
      const p = vio === undefined ? paquete : { ...paquete, vio };
      expect(await A.darDeAltaAction({ altaId: crypto.randomUUID(), datos, paquete: p }), `alta ${JSON.stringify(vio)}`).toEqual(BAD);
      expect(await A.recibirAlumnaAction({ classId: crypto.randomUUID(), alumna: { tipo: 'existe', studentId: ana }, paquete: p, llegada: true }), `llegada ${JSON.stringify(vio)}`).toEqual(BAD);
    }
    // Con `vio` el alta vende; la llegada pasa el esquema (falla después, porque la clase no existe, no por la forma).
    expect(await A.darDeAltaAction({ altaId: crypto.randomUUID(), datos, paquete: { ...paquete, vio: vioBueno } })).toMatchObject({ ok: true });
    expect(await A.recibirAlumnaAction({ classId: crypto.randomUUID(), alumna: { tipo: 'existe', studentId: ana }, paquete: { ...paquete, ventaId: crypto.randomUUID(), vio: vioBueno }, llegada: true })).not.toEqual(BAD);
  });

  it('llegó sin reserva: el celular mal escrito de una alumna nueva llega a su campo (C12)', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    const nueva = { tipo: 'nueva', datos: { name: 'Lucía', lastName: 'Gómez', phone: '12', email: 'lucia@correo.mx' } };
    const r = await A.recibirAlumnaAction({
      classId: crypto.randomUUID(),
      alumna: nueva,
      paquete: { ventaId: crypto.randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: efectivo(210000) },
      llegada: true,
    });
    expect(r).toMatchObject({ ok: false, field: 'alumna.datos.phone', message: 'Revisa el celular: le faltan o le sobran números.' });
    expect(await A.recibirAlumnaAction({ classId: crypto.randomUUID(), alumna: { tipo: 'otra' }, llegada: true })).toEqual(BAD);
    expect(await A.recibirAlumnaAction({ classId: crypto.randomUUID(), alumna: { tipo: 'existe', studentId: ana } })).toEqual(BAD); // sin `llegada`
  });

  it('datos que no son de fiar: «Revisa los datos.»', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await A.fichaAlumnaAction(5 as never)).toEqual(BAD);
    expect(await A.historialAlumnaAction('../x' as never)).toEqual(BAD);
    expect(await A.listaAlumnasAction({ filtro: 'raras', q: '' } as never)).toEqual(BAD);
    expect(await A.alumnaPorCorreoAction({ email: 'a@b.mx' } as never)).toEqual(BAD);
    expect(await A.devolverClaseAction({ studentId: ana, bookingId: 'x', motivo: 'se_enfermo' })).toEqual(BAD);
    expect(await A.devolverClaseAction({ studentId: ana, bookingId: crypto.randomUUID(), motivo: 'porque' } as never)).toEqual(BAD);
    expect(await A.devolverClaseAction({ studentId: ana, bookingId: crypto.randomUUID(), motivo: 'se_enfermo', dias: 10 })).toEqual(BAD);
    const vio = { quedan: 3, vence: '2026-12-30' };
    expect(await A.ajustarPaqueteAction({ studentId: ana, packageId: crypto.randomUUID(), quedan: 201, motivo: 'otro', vio })).toEqual(BAD);
    expect(await A.ajustarPaqueteAction({ studentId: ana, packageId: crypto.randomUUID(), vence: '2026-02-30', motivo: 'otro', vio })).toEqual(BAD);
    // Sin lo que vio al abrir (caso 16 del dinero), no llega al servicio.
    expect(await A.ajustarPaqueteAction({ studentId: ana, packageId: crypto.randomUUID(), quedan: 2, motivo: 'otro' } as never)).toEqual(BAD);
    expect(await A.ajustarPaqueteAction({ studentId: ana, packageId: crypto.randomUUID(), quedan: 2, motivo: 'otro', vio: { quedan: -1, vence: '2026-12-30' } })).toEqual(BAD);
    expect(await A.deshacerCambioAction({ studentId: ana, adjustmentId: 'x' })).toEqual(BAD);
    expect(await A.guardarNotaAlumnaAction({ studentId: ana, text: 'a\u0000b' })).toEqual(BAD);
    expect(await A.corregirDatosAction({ studentId: 'no es id', name: 'Ana' })).toEqual(BAD);
    const ventaId = crypto.randomUUID();
    expect(
      await A.venderPaqueteAction({ studentId: ana, ventaId, typeKey: '12', vio: await vioDe(db, '12'), pago: { cortesia: false, precioVisto: 1, pagos: [{ method: 'cheque', amountCents: 1 }] } }),
    ).toMatchObject({ ok: false, message: 'Elige cómo paga.' });
    expect(await A.venderPaqueteAction({ studentId: ana, ventaId, typeKey: '12', vio: await vioDe(db, '12'), pago: { cortesia: false, precioVisto: 1, pagos: [] } })).toMatchObject({
      ok: false,
      message: 'Elige cómo paga.',
    });
    expect(
      await A.venderPaqueteAction({
        studentId: ana,
        ventaId,
        typeKey: '12',
        vio: await vioDe(db, '12'),
        pago: {
          cortesia: false,
          precioVisto: 2,
          pagos: [
            { method: 'efectivo', amountCents: 1 },
            { method: 'efectivo', amountCents: 1 },
          ],
        },
      }),
    ).toMatchObject({ ok: false, message: 'Cada forma de pago va una sola vez.' });
    expect(await A.venderPaqueteAction({ studentId: ana, ventaId: 'x', typeKey: '12', vio: await vioDe(db, '12'), pago: efectivo(210000) })).toEqual(BAD);
    // Sin `vio` (lo que la hoja enseñó) ya no se vende (plan de Ajustes, C4).
    expect(await A.venderPaqueteAction({ studentId: ana, ventaId: crypto.randomUUID(), typeKey: '12', pago: efectivo(210000) })).toEqual(BAD);
    // El carácter nulo en el paquete no llega a la base (saldría «Algo salió mal»), ni al vender ni en el alta ni en la llegada.
    expect(await A.venderPaqueteAction({ studentId: ana, ventaId: crypto.randomUUID(), typeKey: '1\u00002', vio: { clases: 12, vigenciaDias: 30 }, pago: efectivo(210000) })).toEqual(BAD);
    const datos = { name: 'Lucía', lastName: 'Gómez', phone: '9981115530', email: 'lucia@correo.mx' };
    expect(
      await A.darDeAltaAction({ altaId: crypto.randomUUID(), datos, paquete: { ventaId: crypto.randomUUID(), typeKey: '\u0000', vio: { clases: 12, vigenciaDias: 30 }, pago: efectivo(210000) } }),
    ).toEqual(BAD);
  });

  it('sin permiso no guarda ni lee (la coach no ve alumnas)', async () => {
    await entra(await makeMember(db, { role: 'coach' }));
    const f = await A.fichaAlumnaAction(ana);
    expect(f.ok).toBe(false);
    const v = await A.venderPaqueteAction({ studentId: ana, ventaId: crypto.randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: efectivo(210000) });
    expect(v.ok).toBe(false);
  });

  it('en «Ver como» no guarda; lo de salud en la ficha solo si la cuenta real lo puede ver', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    const recepcion = await makeMember(db, { role: 'recepcion' });
    await entra(gerencia, recepcion);
    expect(await A.guardarNotaAlumnaAction({ studentId: ana, text: 'hola' })).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    const f = await A.fichaAlumnaAction(ana);
    expect(f.ok && f.data.salud).toBeNull(); // la persona vista (Recepción) no ve salud
    await entra(gerencia);
    const g = await A.fichaAlumnaAction(ana);
    expect(g.ok && g.data.salud).toMatchObject({ lesion: 'Rodilla' });
  });

  it('corregir datos, vender, la nota, la lista y lo que ha pasado, de punta a punta', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    expect(await A.corregirDatosAction({ studentId: ana, lastName: 'Ruiz' })).toEqual({ ok: true, data: undefined });
    expect((await db.select().from(student).where(eq(student.id, ana)))[0].lastName).toBe('Ruiz');
    const venta = { studentId: ana, ventaId: crypto.randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: efectivo(210000) };
    const r = await A.venderPaqueteAction(venta);
    expect(r).toMatchObject({ ok: true, data: { totalCents: 210000, pagos: [{ method: 'efectivo', amountCents: 210000 }] } });
    expect(await A.venderPaqueteAction(venta)).toEqual(r); // doble clic: la misma venta
    // Caso 15 del dinero: la respuesta se perdió y cambió la forma de pago; la pantalla sabe con qué forma quedó (`actual`).
    expect(await A.venderPaqueteAction({ ...venta, pago: { cortesia: false, precioVisto: 210000, pagos: [{ method: 'tarjeta', amountCents: 210000 }] } })).toEqual({
      ok: false,
      message: 'No pudimos guardar esta venta. Vuelve a abrir «Vender paquete».',
      actual: { cortesia: false, totalCents: 210000, pagos: [{ method: 'efectivo', amountCents: 210000 }] },
    });
    const mixto = {
      cortesia: false,
      precioVisto: 60000,
      pagos: [
        { method: 'efectivo', amountCents: 10000 },
        { method: 'transferencia', amountCents: 50000 },
      ],
    };
    expect(await A.venderPaqueteAction({ studentId: ana, ventaId: crypto.randomUUID(), typeKey: '3', vio: await vioDe(db, '3'), pago: mixto })).toMatchObject({
      ok: true,
      data: { totalCents: 60000 },
    });
    expect(await A.guardarNotaAlumnaAction({ studentId: ana, text: 'Prefiere el reformer 3' })).toMatchObject({ ok: true });
    const lista = await A.listaAlumnasAction({ filtro: 'todas', q: 'Ana' });
    expect(lista.ok && lista.data.alumnas.length).toBeGreaterThan(0);
    const h = await A.historialAlumnaAction(ana);
    expect(h.ok && h.data.length).toBeGreaterThan(0);
  });
});

describe('paquetesParaVenderAction (plan de Alumnas, tarea 1)', () => {
  it('sin alumna (la alumna nueva) y con alumna; la coach recibe la lista vacía, no un error', async () => {
    await entra(await makeMember(db, { role: 'recepcion' }));
    const sin = await A.paquetesParaVenderAction(null);
    expect(sin.ok && sin.data.paquetes.map((p) => p.key)).toEqual(['muestra', '12', '3', 'ilimitado']);
    expect(sin.ok && sin.data.puede).toEqual({ vender: true, cortesia: false, alta: true });
    const con = await A.paquetesParaVenderAction(ana);
    expect(con.ok && con.data.paquetes.length).toBe(4);
    await entra(await makeMember(db, { role: 'coach' }));
    expect(await A.paquetesParaVenderAction(ana)).toEqual({ ok: true, data: { paquetes: [], puede: { vender: false, cortesia: false, alta: false } } });
  });

  it('lo que no es de fiar: «Revisa los datos.»; una alumna que no existe: «No encontramos a esa alumna.»', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    for (const malo of [undefined, '', 'a b', 42, {}, 'x'.repeat(65)]) expect(await A.paquetesParaVenderAction(malo as never)).toEqual(BAD);
    expect(await A.paquetesParaVenderAction('noexiste')).toEqual({ ok: false, message: NO_ALUMNA });
  });

  it('en «Ver como» lee con los permisos de la persona que se ve', async () => {
    const gerencia = await makeMember(db, { role: 'duena' });
    await entra(gerencia, await makeMember(db, { role: 'recepcion' }));
    const r = await A.paquetesParaVenderAction(null);
    expect(r.ok && r.data.puede).toEqual({ vender: true, cortesia: false, alta: true });
    await entra(gerencia);
    const g = await A.paquetesParaVenderAction(null);
    expect(g.ok && g.data.puede).toEqual({ vender: true, cortesia: true, alta: true });
  });
});

import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { user, verification } from '@/db/schema';
import { leerCuentaPersona } from '@/app/panel/usuarios/[id]/leer-cuenta';
import { getRoleTemplate, syncCatalog } from '@/lib/permissions/service';
import { listarPuestos } from '@/lib/puestos/leer';
import { createTestDb, makeMember } from './helpers/db';

const AHORA = new Date('2026-12-09T18:00:00Z');
let db: Awaited<ReturnType<typeof createTestDb>>;
let duena: Awaited<ReturnType<typeof makeMember>>;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  duena = await makeMember(db, { name: 'Ximena', role: 'duena' });
});

describe('leerCuentaPersona', () => {
  it('una de Recepción activa: su puesto con su plantilla, sus permisos y cuándo entró', async () => {
    const dani = await makeMember(db, { name: 'Dani', role: 'recepcion' });
    await db.update(user).set({ lastSignInAt: new Date('2026-12-08T23:10:00Z'), emailVerified: true }).where(eq(user.id, dani.id));
    const r = await leerCuentaPersona(db, duena, dani.id, AHORA);
    expect(r?.cuenta.estado).toBe('activa');
    expect(r?.cuenta.puesto?.nombre).toBe('Recepción');
    expect(r?.cuenta.puesto?.plantilla.sort()).toEqual((await getRoleTemplate(db, 'recepcion')).sort());
    expect(r?.cuenta.ultimaVez).toMatch(/^Ayer/);
    expect(r?.cuenta.invitacion).toBeNull();
    expect(r?.cuenta.esSoporte).toBe(false);
  });

  it('invitación enviada: el día en que se mandó', async () => {
    const ross = await makeMember(db, { name: 'Ross', role: 'coach' });
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, ross.id));
    await db.insert(verification).values({ id: 'v1', identifier: 'h1', value: ross.id, expiresAt: new Date('2026-12-14T00:00:00Z'), createdAt: new Date('2026-12-07T16:00:00Z') });
    const r = await leerCuentaPersona(db, duena, ross.id, AHORA);
    expect(r?.cuenta.estado).toBe('invitada');
    expect(r?.cuenta.nuncaEntro).toBe(true);
    expect(r?.cuenta.invitacion).toMatch(/^el lunes 7/);
  });

  it('desactivada que nunca puso contraseña', async () => {
    const bere = await makeMember(db, { name: 'Bere', role: 'coach', active: false });
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, bere.id));
    const r = await leerCuentaPersona(db, duena, bere.id, AHORA);
    expect(r?.cuenta.estado).toBe('desactivada');
    expect(r?.cuenta.nuncaEntro).toBe(true);
  });

  it('sin puesto: sin plantilla y sin permisos', async () => {
    const paola = await makeMember(db, { name: 'Paola', role: 'coach' });
    await db.update(user).set({ role: null }).where(eq(user.id, paola.id));
    const r = await leerCuentaPersona(db, duena, paola.id, AHORA);
    expect(r?.cuenta.puesto).toBeNull();
    expect(r?.cuenta.permisos).toEqual([]);
  });

  it('Soporte se ve a sí misma (duda 2), pero no ve a otra de Soporte ni otra persona la ve', async () => {
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    const otra = await makeMember(db, { name: 'Otra', support: true });
    const suya = await leerCuentaPersona(db, soporte, soporte.id, AHORA);
    expect(suya?.cuenta.esSoporte).toBe(true);
    expect(suya?.cuenta.puesto).toBeNull();
    expect(await leerCuentaPersona(db, soporte, otra.id, AHORA)).toBeNull();
    expect(await leerCuentaPersona(db, duena, soporte.id, AHORA)).toBeNull();
  });

  it('los puestos en el orden de listarPuestos, con su frase', async () => {
    const dani = await makeMember(db, { name: 'Dani', role: 'recepcion' });
    const r = await leerCuentaPersona(db, duena, dani.id, AHORA);
    expect(r?.puestos.map((p) => p.clave)).toEqual((await listarPuestos(db)).map((p) => p.clave));
    expect(r?.puestos.find((p) => p.clave === 'recepcion')?.frase).toBe('Todas las clases, reservar por una alumna y contestar pausas.');
  });

  it('una cuenta que no existe', async () => {
    expect(await leerCuentaPersona(db, duena, 'no-existe', AHORA)).toBeNull();
  });
});

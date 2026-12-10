import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, puesto, roleTemplate, user } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { sortByCatalog, type PermissionKey } from '@/lib/permissions/catalog';
import { getUserPermissions, setUserPermission, syncCatalog, type Actor } from '@/lib/permissions/service';
import {
  PUESTO_NOMBRE_FIJO,
  PUESTO_NOMBRE_LARGO,
  PUESTO_REPETIDO,
  PUESTO_SIN_NOMBRE,
  PUESTO_SIN_PERMISOS,
  PUESTO_YA_NO_EXISTE,
  claveNueva,
  crearPuesto,
  guardarPuesto,
  quitarPuesto,
} from '@/lib/puestos/cambiar';
import { listarPuestos, puestoPorClave } from '@/lib/puestos/leer';
import { createTestDb, makeMember } from './helpers/db';

// `cambiar.ts` y `leer.ts` son server-only. `contarMal` hace que la primera cuenta de la gente no vea a nadie: así se
// prueba lo que pasa si alguien entra al puesto entre contar y borrar (la llave frena el borrado).
const state = vi.hoisted(() => ({ contarMal: false }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/puestos/leer', async (orig) => {
  const real = await orig<typeof import('@/lib/puestos/leer')>();
  return {
    ...real,
    genteDePuestos: async (...args: Parameters<typeof real.genteDePuestos>) => {
      if (state.contarMal) {
        state.contarMal = false;
        return new Map();
      }
      return real.genteDePuestos(...args);
    },
  };
});

const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';
const NO_SE_QUITA = 'Este puesto no se quita.';
const NO_EXISTE = 'p_noexiste00';
/** Se ven igual que «Redes» (ya existe), «Soporte» (del filtro) o «Gerencia» (de siempre), con algo que no se ve. */
const OTRA_VEZ_REDES_O_DEL_FILTRO = ['Re\u200bdes', 'Redes\u200e', 'Re\u00addes', 'Redes\ufe0f', 'Soporte\u200b', '\u2060Gerencia'];
/** El último, solo un acento suelto: sin su letra, para comparar queda vacío. */
const SIN_NADA_A_LA_VISTA = ['\u00ad', '\u3164', '\u2800', '\u0301'];

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  state.contarMal = false;
});

/** El mensaje y el campo de un error, o «no falló». */
async function fallo(p: Promise<unknown>): Promise<{ message: string; field?: string }> {
  try {
    await p;
  } catch (e) {
    const err = e as { message: string; field?: string };
    return { message: err.message, field: err.field };
  }
  return { message: 'no falló' };
}
const bitacora = (action: string) => db.select().from(auditLog).where(eq(auditLog.action, action)).orderBy(auditLog.createdAt);
const rastro = (quitar: PermissionKey[], dar: PermissionKey[]) => [...sortByCatalog(quitar).map((k) => `quitó:${k}`), ...sortByCatalog(dar).map((k) => `dio:${k}`)];

describe('crearPuesto', () => {
  it('crea el puesto con su nombre limpio, una clave nueva y con qué empieza; deja bitácora', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const r = await crearPuesto(db, g, { nombre: '  Redes   sociales ', permisos: ['web.publicar', 'estudio.ver', 'estudio.ver'] });
    expect(r.nombre).toBe('Redes sociales');
    expect(r.clave).toMatch(/^p_[a-z0-9]{10}$/);
    expect(await puestoPorClave(db, r.clave)).toMatchObject({
      clave: r.clave,
      nombre: 'Redes sociales',
      deSiempre: false,
      orden: 1000,
      permisos: sortByCatalog(['estudio.ver', 'web.publicar']),
    });
    const [fila] = await db.select().from(puesto).where(eq(puesto.clave, r.clave));
    expect(fila).toMatchObject({ nombreComparar: 'redes sociales', creadoPor: g.id });
    const [b] = await bitacora('puesto.crear');
    expect(b).toMatchObject({ actorId: g.id, entity: 'puesto', entityId: r.clave, summary: 'Creó el puesto Redes sociales' });
    expect(b.fields).toEqual(rastro([], ['estudio.ver', 'web.publicar']));
  });

  it('el nombre: vacío, de más de 24 letras, repetido sin ver mayúsculas, acentos ni espacios, y los del filtro (duda 1)', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const con = (nombre: string) => fallo(crearPuesto(db, g, { nombre, permisos: ['estudio.ver'] }));
    expect(await con('   ')).toEqual({ message: PUESTO_SIN_NOMBRE, field: 'nombre' });
    expect(await con('\u200b')).toEqual({ message: PUESTO_SIN_NOMBRE, field: 'nombre' });
    expect(await con('a'.repeat(25))).toEqual({ message: PUESTO_NOMBRE_LARGO, field: 'nombre' });
    await crearPuesto(db, g, { nombre: 'b'.repeat(24), permisos: ['estudio.ver'] }); // 24, sí
    await crearPuesto(db, g, { nombre: 'Diseño', permisos: ['estudio.ver'] });
    for (const nombre of ['GERENCIA', 'recepcion', ' Coach ', 'diseno', 'DISEÑO  ', 'Soporte', 'Sin  puesto', 'todas', 'COACHES']) {
      expect(await con(nombre)).toEqual({ message: PUESTO_REPETIDO, field: 'nombre' });
    }
    expect((await listarPuestos(db)).map((p) => p.nombre).sort()).toEqual(['Coach', 'Diseño', 'Gerencia', 'Recepción', 'b'.repeat(24)].sort());
  });

  it('lo que no se ve no hace otro nombre: ni repetido, ni del filtro, ni vacío', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const con = (nombre: string) => fallo(crearPuesto(db, g, { nombre, permisos: ['estudio.ver'] }));
    await crearPuesto(db, g, { nombre: 'Redes', permisos: ['estudio.ver'] });
    for (const nombre of OTRA_VEZ_REDES_O_DEL_FILTRO) expect(await con(nombre)).toEqual({ message: PUESTO_REPETIDO, field: 'nombre' });
    for (const nombre of SIN_NADA_A_LA_VISTA) expect(await con(nombre)).toEqual({ message: PUESTO_SIN_NOMBRE, field: 'nombre' });
    expect(await listarPuestos(db)).toHaveLength(4);
    expect((await crearPuesto(db, g, { nombre: 'Diseño'.normalize('NFD'), permisos: ['estudio.ver'] })).nombre).toBe('Diseño'.normalize('NFC'));
    expect((await crearPuesto(db, g, { nombre: 'Redes\tsociales', permisos: ['estudio.ver'] })).nombre).toBe('Redes sociales');
  });

  it('el largo cuenta letras aunque el acento venga aparte: 24 caben y 25 no', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    expect((await crearPuesto(db, g, { nombre: 'a\u0301'.repeat(24), permisos: ['estudio.ver'] })).nombre).toBe('\u00e1'.repeat(24));
    expect(await fallo(crearPuesto(db, g, { nombre: 'a\u0301'.repeat(25), permisos: ['estudio.ver'] }))).toEqual({ message: PUESTO_NOMBRE_LARGO, field: 'nombre' });
  });

  it('empieza con al menos un permiso; uno que no existe no pasa; nada se crea', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    expect(await fallo(crearPuesto(db, g, { nombre: 'Redes', permisos: [] }))).toEqual({ message: PUESTO_SIN_PERMISOS });
    expect(await fallo(crearPuesto(db, g, { nombre: 'Redes', permisos: ['no.existe'] }))).toEqual({ message: 'Ese permiso no existe.' });
    expect(await listarPuestos(db)).toHaveLength(3);
  });

  it('pide «Manejar las cuentas del equipo», también si se lo quitaron después de entrar', async () => {
    const mary = await makeMember(db, { name: 'Mary', role: 'recepcion' });
    expect((await fallo(crearPuesto(db, mary, { nombre: 'Redes', permisos: ['estudio.ver'] }))).message).toBe(SIN_PERMISO);
    const g = await makeMember(db, { name: 'Ximena' });
    const otra = await makeMember(db, { name: 'Valeria' });
    await setUserPermission(db, otra, g.id, 'cuentas.gestionar', false);
    // Su sesión todavía dice que puede; la base, no.
    expect((await fallo(crearPuesto(db, g, { nombre: 'Redes', permisos: ['estudio.ver'] }))).message).toBe(SIN_PERMISO);
    expect(await listarPuestos(db)).toHaveLength(3);
  });

  it('guardar y quitar piden lo mismo: sin el permiso en la sesión o en la base, no, y nada cambia', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const otra = await makeMember(db, { name: 'Valeria' });
    const { clave } = await crearPuesto(db, g, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const visto = (await puestoPorClave(db, clave))!;
    const noPuede = async (quien: Actor) => {
      expect(await fallo(guardarPuesto(db, quien, { clave, nombre: 'Fotos', permisos: ['web.publicar'], marca: visto.marca }))).toEqual({ message: SIN_PERMISO });
      expect(await fallo(quitarPuesto(db, quien, { clave }))).toEqual({ message: SIN_PERMISO });
      expect(await puestoPorClave(db, clave)).toEqual(visto);
    };
    await noPuede(await makeMember(db, { name: 'Mary', role: 'recepcion' }));
    // Su sesión todavía no dice que puede, aunque la base sí: lo frena assertCan.
    await noPuede({ ...g, permissions: new Set() });
    // Al revés, se lo quitaron después de entrar: lo frena assertActorStillCan.
    await setUserPermission(db, otra, g.id, 'cuentas.gestionar', false);
    await noPuede(g);
    // Y con la cuenta desactivada.
    await db.update(user).set({ active: false }).where(eq(user.id, otra.id));
    await noPuede(otra);
    expect(await bitacora('puesto.cambiar')).toEqual([]);
    expect(await bitacora('puesto.quitar')).toEqual([]);
  });

  it('claveNueva: «p_» y 10 letras o números; nunca la de uno de los tres', () => {
    for (let i = 0; i < 200; i++) {
      const c = claveNueva();
      expect(c).toMatch(/^p_[a-z0-9]{10}$/);
      expect(['duena', 'recepcion', 'coach']).not.toContain(c);
    }
  });
});

describe('guardarPuesto', () => {
  it('cambia con qué empieza uno de los tres; quien ya lo tiene se queda como está', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const vero = await makeMember(db, { name: 'Vero', role: 'recepcion' });
    const suyos = [...(await getUserPermissions(db, vero.id))].sort();
    const visto = (await puestoPorClave(db, 'recepcion'))!;
    const nuevos: PermissionKey[] = ['alumnas.ver', 'clases.ver_todas'];
    const r = await guardarPuesto(db, g, { clave: 'recepcion', permisos: nuevos, marca: visto.marca });
    const ahora = (await puestoPorClave(db, 'recepcion'))!;
    expect(r).toEqual({ clave: 'recepcion', nombre: 'Recepción', cambioNombre: false, marca: ahora.marca });
    expect(ahora.permisos).toEqual(sortByCatalog(nuevos));
    expect([...(await getUserPermissions(db, vero.id))].sort()).toEqual(suyos);
    const [b] = await bitacora('puesto.cambiar');
    expect(b).toMatchObject({ actorId: g.id, entity: 'puesto', entityId: 'recepcion', summary: 'Cambió con qué empieza Recepción' });
    expect(b.fields).toEqual(rastro(visto.permisos.filter((k) => !nuevos.includes(k)), nuevos.filter((k) => !visto.permisos.includes(k))));
  });

  it('el nombre de los tres no se cambia; mandar el mismo, sí', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const visto = (await puestoPorClave(db, 'coach'))!;
    expect(await fallo(guardarPuesto(db, g, { clave: 'coach', nombre: 'Instructora', permisos: visto.permisos, marca: visto.marca }))).toEqual({ message: PUESTO_NOMBRE_FIJO });
    expect((await puestoPorClave(db, 'coach'))!.nombre).toBe('Coach');
    const r = await guardarPuesto(db, g, { clave: 'coach', nombre: ' Coach ', permisos: ['clases.ver_propias'], marca: visto.marca });
    expect(r).toMatchObject({ nombre: 'Coach', cambioNombre: false });
  });

  it('uno agregado se renombra ahí mismo: cuenta como cambio aunque no toque un interruptor', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const { clave } = await crearPuesto(db, g, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const visto = (await puestoPorClave(db, clave))!;
    const r = await guardarPuesto(db, g, { clave, nombre: 'Contenido', permisos: ['estudio.ver'], marca: visto.marca });
    expect(r).toMatchObject({ clave, nombre: 'Contenido', cambioNombre: true });
    expect(r.marca).toBe((await puestoPorClave(db, clave))!.marca);
    const [b] = await bitacora('puesto.cambiar');
    expect(b).toMatchObject({ summary: 'Le cambió el nombre al puesto Redes: ahora se llama Contenido', fields: ['nombre'] });
    // Solo mayúsculas: es el mismo nombre para comparar, se deja; y con un permiso más, la frase dice las dos cosas.
    const r2 = await guardarPuesto(db, g, { clave, nombre: 'CONTENIDO', permisos: ['estudio.ver', 'web.publicar'], marca: r.marca });
    expect(r2).toMatchObject({ nombre: 'CONTENIDO', cambioNombre: true });
    const [, b2] = await bitacora('puesto.cambiar');
    expect(b2.summary).toBe('Le cambió el nombre al puesto Contenido (ahora CONTENIDO) y con qué empieza');
    expect(b2.fields).toEqual(['nombre', 'dio:web.publicar']);
  });

  it('con el nombre de otro puesto o uno del filtro: «Ya hay un puesto…», en el campo, y no cambia', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const { clave } = await crearPuesto(db, g, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const visto = (await puestoPorClave(db, clave))!;
    for (const nombre of ['Gerencia', 'sin puesto']) {
      expect(await fallo(guardarPuesto(db, g, { clave, nombre, permisos: visto.permisos, marca: visto.marca }))).toEqual({ message: PUESTO_REPETIDO, field: 'nombre' });
    }
    expect((await puestoPorClave(db, clave))!.nombre).toBe('Redes');
  });

  it('renombrar con algo que no se ve: repetido, del filtro o vacío no pasan; el mismo nombre no es un cambio', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    await crearPuesto(db, g, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const { clave } = await crearPuesto(db, g, { nombre: 'Fotos', permisos: ['estudio.ver'] });
    const visto = (await puestoPorClave(db, clave))!;
    const a = (nombre: string) => guardarPuesto(db, g, { clave, nombre, permisos: visto.permisos, marca: visto.marca });
    for (const nombre of OTRA_VEZ_REDES_O_DEL_FILTRO) expect(await fallo(a(nombre))).toEqual({ message: PUESTO_REPETIDO, field: 'nombre' });
    for (const nombre of SIN_NADA_A_LA_VISTA) expect(await fallo(a(nombre))).toEqual({ message: PUESTO_SIN_NOMBRE, field: 'nombre' });
    expect(await fallo(a('a\u0301'.repeat(25)))).toEqual({ message: PUESTO_NOMBRE_LARGO, field: 'nombre' });
    expect(await a('Fo\u200btos')).toEqual({ clave, nombre: 'Fotos', cambioNombre: false, marca: visto.marca });
    expect(await puestoPorClave(db, clave)).toEqual(visto);
    expect(await bitacora('puesto.cambiar')).toEqual([]);
    expect(await a('Redes\tsociales')).toMatchObject({ nombre: 'Redes sociales', cambioNombre: true });
  });

  it('con la marca vieja: «Alguien cambió esto mientras lo veías.», con lo de ahora, y no guarda', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const otra = await makeMember(db, { name: 'Valeria' });
    const { clave } = await crearPuesto(db, g, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const visto = (await puestoPorClave(db, clave))!;
    await guardarPuesto(db, g, { clave, permisos: ['estudio.ver', 'galeria.editar'], marca: visto.marca });
    const err = await guardarPuesto(db, otra, { clave, nombre: 'Fotos', permisos: ['web.publicar'], marca: visto.marca }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect((err as CambioMientrasError).actual).toMatchObject({ clave, nombre: 'Redes', permisos: sortByCatalog(['estudio.ver', 'galeria.editar']) });
    expect((await puestoPorClave(db, clave))!.nombre).toBe('Redes');
  });

  it('sin nada distinto no deja bitácora; uno que ya no existe; empieza con al menos un permiso', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const { clave } = await crearPuesto(db, g, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const visto = (await puestoPorClave(db, clave))!;
    expect(await guardarPuesto(db, g, { clave, nombre: 'Redes', permisos: ['estudio.ver'], marca: visto.marca })).toEqual({ clave, nombre: 'Redes', cambioNombre: false, marca: visto.marca });
    expect(await bitacora('puesto.cambiar')).toEqual([]);
    expect(await fallo(guardarPuesto(db, g, { clave: NO_EXISTE, permisos: ['estudio.ver'], marca: visto.marca }))).toEqual({ message: PUESTO_YA_NO_EXISTE });
    expect(await fallo(guardarPuesto(db, g, { clave, permisos: [], marca: visto.marca }))).toEqual({ message: PUESTO_SIN_PERMISOS });
  });
});

describe('quitarPuesto', () => {
  it('sin nadie: lo quita con lo que tenía prendido (cascada), deja bitácora y el nombre queda libre', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const { clave } = await crearPuesto(db, g, { nombre: 'Redes', permisos: ['estudio.ver', 'web.publicar'] });
    expect(await quitarPuesto(db, g, { clave })).toEqual({ tipo: 'quitado', nombre: 'Redes' });
    expect(await puestoPorClave(db, clave)).toBeNull();
    expect(await db.select().from(roleTemplate).where(eq(roleTemplate.role, clave))).toEqual([]);
    const [b] = await bitacora('puesto.quitar');
    expect(b).toMatchObject({ actorId: g.id, entity: 'puesto', entityId: clave, summary: 'Quitó el puesto Redes' });
    // Con qué empezaba, para volver a crearlo igual: no hay «Deshacer».
    expect(b.fields).toEqual(rastro(['estudio.ver', 'web.publicar'], []));
    await crearPuesto(db, g, { nombre: 'Redes', permisos: ['estudio.ver'] }); // «Lo puedes volver a crear cuando quieras.»
  });

  it('con gente: no lo quita y dice a quiénes; cuentan las activas, las de invitación enviada y las desactivadas', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const { clave } = await crearPuesto(db, g, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const sofi = await makeMember(db, { name: 'Sofi', role: 'coach' });
    const ana = await makeMember(db, { name: 'Ana', role: 'coach' });
    const lu = await makeMember(db, { name: 'Lu', role: 'coach', active: false });
    await db.update(user).set({ role: clave }).where(eq(user.id, sofi.id));
    await db.update(user).set({ role: clave, emailVerified: false }).where(eq(user.id, ana.id));
    await db.update(user).set({ role: clave }).where(eq(user.id, lu.id));
    expect(await quitarPuesto(db, g, { clave })).toEqual({
      tipo: 'tieneGente',
      nombre: 'Redes',
      total: 3,
      personas: [
        { id: ana.id, nombre: 'Ana' },
        { id: lu.id, nombre: 'Lu' },
        { id: sofi.id, nombre: 'Sofi' },
      ],
    });
    expect(await puestoPorClave(db, clave)).not.toBeNull();
    expect(await bitacora('puesto.quitar')).toEqual([]);
  });

  it('si la llave frena el borrado (alguien entró entre contar y borrar), vuelve a contar y da «todavía tiene…»', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    const { clave } = await crearPuesto(db, g, { nombre: 'Redes', permisos: ['estudio.ver'] });
    const sofi = await makeMember(db, { name: 'Sofi', role: 'coach' });
    await db.update(user).set({ role: clave }).where(eq(user.id, sofi.id));
    state.contarMal = true; // la primera cuenta no la ve; la llave sí
    expect(await quitarPuesto(db, g, { clave })).toEqual({ tipo: 'tieneGente', nombre: 'Redes', total: 1, personas: [{ id: sofi.id, nombre: 'Sofi' }] });
    expect(await puestoPorClave(db, clave)).not.toBeNull();
    expect(await bitacora('puesto.quitar')).toEqual([]);
  });

  it('los tres de siempre no se quitan; uno que ya no existe; pide «Manejar las cuentas del equipo»', async () => {
    const g = await makeMember(db, { name: 'Ximena' });
    expect(await fallo(quitarPuesto(db, g, { clave: 'coach' }))).toEqual({ message: NO_SE_QUITA });
    expect(await puestoPorClave(db, 'coach')).not.toBeNull();
    expect(await fallo(quitarPuesto(db, g, { clave: NO_EXISTE }))).toEqual({ message: PUESTO_YA_NO_EXISTE });
    const mary = await makeMember(db, { name: 'Mary', role: 'recepcion' });
    expect((await fallo(quitarPuesto(db, mary, { clave: 'coach' }))).message).toBe(SIN_PERMISO);
  });
});

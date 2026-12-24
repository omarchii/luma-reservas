import { and, eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { student, studentPackage } from '@/db/schema';
import { ultimaFecha } from '@/lib/acuity/aplicar';
import { fotoDeLaBase } from '@/lib/acuity/foto';
import { armarPlan, celularesDeLosDatos, correosDeLosDatos, MUESTRA_TOMADA } from '@/lib/acuity/plan';
import { hasTakenClass } from '@/lib/alumna/precios';
import { borrarAlumna, planBorrarAlumna } from '@/lib/apertura/borrar-alumna';
import { aplicarLimpieza, verSeco } from '@/lib/apertura/limpieza';
import { MUESTRA_YA_USADA, muestraConMismoCelular, muestraTomada } from '@/lib/booking/muestra';
import { guardarMarca } from '@/lib/booking/muestra-marcas';
import { grantPackage, MUESTRA_UNA_VEZ } from '@/lib/booking/packages';
import { paquetesParaVender } from '@/lib/equipo/para-vender';
import { readState } from '@/lib/system-state';
import { datosDePrueba, EXPORTADO_EL } from './helpers/acuity';
import { AHORA as LIMPIEZA, baseConPruebas } from './helpers/base-limpia';
import { SISTEMA, at, idDeAlumna, makeStudio } from './helpers/booking';
import { AHORA, ELLA, rastros } from './helpers/borrar-alumna';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/* Una alumna borrada que ya tomó la clase muestra no la vuelve a tomar: queda una marca que no dice quién es. */

let db: Db;
beforeEach(async () => {
  vi.stubEnv('BETTER_AUTH_SECRET', 'una-clave-de-prueba-larga-y-al-azar');
  db = await createTestDb();
  await makeStudio(db);
});
afterEach(() => vi.unstubAllEnvs());

type Marcas = Record<string, { correos: string[]; celulares: string[] }>;
const marcas = () => readState<Marcas>(db, 'muestra.borradas');
const crear = async (d: { email?: string; phone?: string | null } = {}) => {
  const id = idDeAlumna();
  await db.insert(student).values({ id, ...ELLA, ...d });
  return id;
};
const muestra = (studentId: string) => grantPackage(db, SISTEMA, { studentId, typeKey: 'muestra' }, AHORA);
const borrar = async (correo = ELLA.email) => {
  const p = (await planBorrarAlumna(db, correo, AHORA, { renuncia: true }))!;
  await borrarAlumna(db, { correo, codigo: p.codigo, renuncia: true }, AHORA);
  return p;
};
const tomadaYBorrada = async () => {
  const id = await crear();
  await muestra(id);
  expect((await borrar()).muestra).toBe(true);
};
/** Lo que dice cada lugar que pregunta por la muestra. */
async function preguntas(id: string) {
  const v = await paquetesParaVender(db, await makeEquipo(db, 'duena'), id);
  const m = v.paquetes.find((p) => p.isTrial)!;
  return { alumna: await hasTakenClass(db, id), panel: m.yaLaTomo, conOtra: m.conOtraCuenta };
}

describe('si vuelve', () => {
  it.each([
    ['con el mismo correo y otro celular', { phone: '+52 998 000 0001' }],
    ['con su correo en mayúsculas', { email: ELLA.email.toUpperCase(), phone: null }],
  ])('%s, no la toma otra vez', async (_, d) => {
    await tomadaYBorrada();
    const id = await crear(d);
    expect(await preguntas(id)).toEqual({ alumna: true, panel: true, conOtra: null });
    expect(await muestraTomada(db, id)).toBe(true);
    await expect(muestra(id)).rejects.toThrow(MUESTRA_UNA_VEZ);
  });

  it.each(['+52 998 765 4321', '9987654321', '(998) 765-43-21', '+5219987654321'])('con otro correo y su celular escrito «%s», tampoco', async (phone) => {
    await tomadaYBorrada();
    const id = await crear({ email: 'otro@ejemplo.mx', phone });
    expect(await preguntas(id)).toEqual({ alumna: true, panel: true, conOtra: 'Alumna borrada' });
    await expect(muestra(id)).rejects.toThrow(MUESTRA_YA_USADA);
  });

  it('un celular de otro país con los mismos 10 números, sin celular, o de otra persona: sí la toma', async () => {
    await tomadaYBorrada();
    for (const [i, phone] of ['+1 998 765 4321', null, '+52 998 000 0002'].entries()) {
      const id = await crear({ email: `otra${i}@ejemplo.mx`, phone });
      expect(await preguntas(id)).toEqual({ alumna: false, panel: false, conOtra: null });
      await muestra(id);
    }
  });

  it('la que nunca la tomó, o a la que se la anularon, no deja marca y sí puede', async () => {
    const id = await crear();
    await muestra(id);
    await db.update(studentPackage).set({ voidedAt: AHORA, voidReason: 'Prueba' }).where(eq(studentPackage.studentId, id));
    expect((await borrar()).muestra).toBe(false);
    expect(await marcas()).toBeNull();
    await muestra(await crear());
  });

  it('la que cambió de celular antes de borrarse: vale el último; con el de antes y otro correo no se reconoce', async () => {
    const id = await crear({ phone: '+52 998 000 0003' });
    await muestra(id);
    await db.update(student).set({ phone: ELLA.phone }).where(eq(student.id, id));
    await borrar();
    expect((await muestraConMismoCelular(db, await crear({ email: 'a@ejemplo.mx' })))?.nombre).toBe('Alumna borrada');
    expect(await muestraConMismoCelular(db, await crear({ email: 'b@ejemplo.mx', phone: '+52 998 000 0003' }))).toBeNull();
  });

  it('si vuelve, cambia de celular y se borra otra vez, la marca suma el nuevo y conserva el de antes', async () => {
    await tomadaYBorrada();
    await crear({ phone: '+52 998 000 0004' });
    expect((await borrar()).muestra).toBe(true);
    const [m] = Object.values((await marcas())!);
    expect([m.correos.length, m.celulares.length]).toEqual([1, 2]);
  });
});

describe('la marca', () => {
  it('no dice quién es: ni nombre, correo, celular ni id, y depende de la clave', async () => {
    const id = await crear();
    await muestra(id);
    await borrar();
    expect(await rastros(db, ['xiomara', 'zarzuela', '7654321', '765 4321'])).toEqual([]);
    const texto = JSON.stringify(await marcas());
    expect(texto).not.toContain(id);
    const { createHash } = await import('node:crypto');
    for (const enc of ['hex', 'base64url'] as const) for (const x of [ELLA.email, '529987654321', '9987654321']) expect(texto).not.toContain(createHash('sha256').update(x).digest(enc));
    const [m] = Object.values((await marcas())!);
    expect(m.correos[0]).toMatch(/^[\w-]{43}$/);
  });

  it('sin la clave del servidor se niega a borrar y no cambia nada; a la que no la tomó sí la borra', async () => {
    const id = await crear();
    await muestra(id);
    await crear({ email: 'nunca@ejemplo.mx', phone: null });
    vi.stubEnv('BETTER_AUTH_SECRET', '');
    const p = (await planBorrarAlumna(db, ELLA.email, AHORA, { renuncia: true }))!;
    expect(p.detiene.join()).toContain('BETTER_AUTH_SECRET');
    await expect(borrarAlumna(db, { correo: ELLA.email, codigo: p.codigo, renuncia: true }, AHORA)).rejects.toThrow('No se borró nada');
    expect(await marcas()).toBeNull();
    expect((await db.select().from(student).where(eq(student.id, id)))[0].name).toBe(ELLA.name);
    await borrar('nunca@ejemplo.mx');
  });

  it('con marcas guardadas y sin clave, preguntar falla en vez de decir que no la tomó', async () => {
    await tomadaYBorrada();
    const id = await crear();
    vi.stubEnv('BETTER_AUTH_SECRET', '');
    await expect(muestraTomada(db, id)).rejects.toThrow('BETTER_AUTH_SECRET');
  });

  it('con otra clave no reconoce las de antes, el seco lo avisa, y las nuevas no las borran', async () => {
    await tomadaYBorrada();
    vi.stubEnv('BETTER_AUTH_SECRET', 'otra-clave-distinta');
    const id = await crear();
    expect(await muestraTomada(db, id)).toBe(false);
    await muestra(id);
    expect((await borrar()).marcasConOtraClave).toBe(true);
    expect(Object.keys((await marcas())!)).toHaveLength(2);
    vi.stubEnv('BETTER_AUTH_SECRET', 'una-clave-de-prueba-larga-y-al-azar');
    expect(await muestraTomada(db, await crear())).toBe(true);
  });
});

it('Acuity: la muestra de una borrada no se trae, por correo o por celular', async () => {
  const conLa = (telefono: string) => {
    const d = datosDePrueba();
    return { ...d, clientas: d.clientas.map((c) => ({ ...c, telefono })), paquetes: d.paquetes.map((p) => ({ ...p, producto: 'Clase muestra', restantes: 1 })), mapa: d.mapa.map((m) => ({ ...m, producto: 'Clase muestra', tipoLuma: 'muestra' })) } as typeof d;
  };
  const CORTE = '2026-12-30';
  const fuera = async (telefono: string) => {
    const datos = conLa(telefono);
    const foto = await fotoDeLaBase(db, correosDeLosDatos(datos), CORTE, ultimaFecha(datos, CORTE), at('2026-12-29', '22:30'), celularesDeLosDatos(datos));
    return armarPlan(datos, foto, { corte: CORTE, exportHora: EXPORTADO_EL, descuentaAlReservar: true }).fuera.map((f) => f.motivo);
  };
  expect(await fuera('998 765 4321')).not.toContain(MUESTRA_TOMADA);
  await tomadaYBorrada();
  expect(await fuera('998 765 4321')).toContain(MUESTRA_TOMADA);
  expect(await fuera('998 000 0009')).not.toContain(MUESTRA_TOMADA);
  await db.transaction((tx) => guardarMarca(tx, { email: 'ana@ejemplo.mx', phone: null }));
  expect(await fuera('998 000 0009')).toContain(MUESTRA_TOMADA);
});

it('base:limpia borra las marcas de antes de abrir (decidido el 2026-12-22), y las alumnas de prueba que borra no dejan ninguna', async () => {
  const d = await createTestDb();
  await baseConPruebas(d);
  const [t] = (await d.execute(sql`select key from package_type where is_trial limit 1`)).rows as { key: string }[];
  const [s] = await d.select().from(student).limit(1);
  await grantPackage(d, SISTEMA, { studentId: s.id, typeKey: t.key }, LIMPIEZA);
  await d.transaction((tx) => guardarMarca(tx, { email: 'de.verdad@ejemplo.mx', phone: '+52 998 000 0010' }));
  expect(await readState(d, 'muestra.borradas')).not.toBeNull();
  const nadie = async () => { throw new Error('no debía preguntar'); };
  const o = { conservar: [], pagosDePrueba: [], avisosDePrueba: [], otraVez: false };
  const seco = await verSeco(d, o, LIMPIEZA, nadie);
  if (!seco.codigo) throw new Error('El seco no dio código');
  await aplicarLimpieza(d, o, seco.codigo, LIMPIEZA, nadie);
  expect(await d.select().from(student).where(and(eq(student.id, s.id)))).toEqual([]);
  expect(await readState(d, 'muestra.borradas')).toBeNull();
});

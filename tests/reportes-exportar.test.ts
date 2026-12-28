import { createRequire } from 'node:module';
import type { PGlite } from '@electric-sql/pglite';
import { eq, getTableName, inArray, is, sql, type SQL } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import {
  acuityImportPackage, acuityImportRun, auditLog, booking, classSession, creditMovement, freezeRequest, packageAdjustment, packageType, sale, saleLine, setting, student,
  studentAccount, studentHealth, studentNote, studentNotification, studentPackage, studentSession, studentVerification, teamMember,
} from '@/db/schema';
import { NOMBRE_BORRADA, correoDeBorrada } from '@/lib/alumna-borrada';
import { grantPackage } from '@/lib/booking/packages';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { CLASIFICACION } from '@/lib/reportes/columnas';
import { armarExcel, type Archivo } from '@/lib/reportes/exportar';
import { periodoDe } from '@/lib/reportes/periodo';
import { SISTEMA, at, makeClass, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';

vi.mock('server-only', () => ({}));

/* El archivo de Excel (spec de reportes, §10.1, §10.2 y §10.4; pruebas 8, 9 y 10 de §11). Cada prueba abre el .xlsx de verdad. */

// `fflate` viene con la librería, no con el proyecto: se toma de donde ella la toma.
const { unzipSync } = createRequire(createRequire(import.meta.url).resolve('write-excel-file/node'))('fflate') as { unzipSync: (b: Uint8Array) => Record<string, Uint8Array> };

// ——— Leer un .xlsx ———

const sinEscape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const DE_FABRICA: Record<string, string> = { 9: '0%', 18: 'h:mm AM/PM', 49: '@' };
const columnaN = (letras: string) => [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;

/** Un texto sale como texto, un número como número y una fecha u hora como «día …», «hora …»: así no se confunden. */
type Celda = string | number | null;
type Libro = { nombres: string[]; hojas: Record<string, Celda[][]>; formatos: Record<string, (string | null)[][]>; archivos: string[]; todo: string };

function abrir(contenido: Buffer): Libro {
  const zip = unzipSync(new Uint8Array(contenido));
  const leer = (f: string) => new TextDecoder('utf-8', { fatal: true }).decode(zip[f]);
  const xml = Object.fromEntries(Object.keys(zip).map((f) => [f, leer(f)]));
  const textos = [...xml['xl/sharedStrings.xml'].matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => sinEscape([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  const propios = Object.fromEntries([...xml['xl/styles.xml'].matchAll(/<numFmt\b[^>]*>/g)].map((m) => [/numFmtId="(\d+)"/.exec(m[0])![1], sinEscape(/formatCode="([^"]*)"/.exec(m[0])![1])]));
  const estilos = [.../<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml['xl/styles.xml'])![1].matchAll(/<xf\b[^>]*>/g)].map((m) => {
    const id = /numFmtId="(\d+)"/.exec(m[0])?.[1] ?? '0';
    return propios[id] ?? DE_FABRICA[id] ?? null;
  });
  const destino = Object.fromEntries([...xml['xl/_rels/workbook.xml.rels'].matchAll(/<Relationship\b[^>]*>/g)].map((m) => [/Id="([^"]*)"/.exec(m[0])![1], /Target="([^"]*)"/.exec(m[0])![1]]));
  const libro: Libro = { nombres: [], hojas: {}, formatos: {}, archivos: Object.keys(zip), todo: Object.entries(xml).flat().map(sinEscape).join('\n') };
  for (const [tag] of xml['xl/workbook.xml'].matchAll(/<sheet\b[^>]*>/g)) {
    const nombre = sinEscape(/name="([^"]*)"/.exec(tag)![1]);
    const hoja = xml[`xl/${destino[/r:id="([^"]*)"/.exec(tag)![1]].replace(/^\/?(xl\/)?/, '')}`];
    const filas: Celda[][] = [];
    const formatos: (string | null)[][] = [];
    for (const [, fila, dentro] of hoja.matchAll(/<row\b[^>]*?\br="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
      const f: Celda[] = [];
      const fmt: (string | null)[] = [];
      for (const [, letras, atributos, valor] of dentro.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const n = columnaN(letras);
        const formato = estilos[Number(/\bs="(\d+)"/.exec(atributos)?.[1] ?? -1)] ?? null;
        fmt[n] = formato;
        // Ninguna celda es una fórmula.
        expect(valor ?? '').not.toContain('<f');
        const v = /<v>([^<]*)<\/v>/.exec(valor ?? '')?.[1];
        if (v === undefined) continue;
        if (/\bt="s"/.test(atributos)) f[n] = textos[Number(v)];
        else {
          const cuando = () => new Date(Math.round((Number(v) - 25569) * 1440) * 60_000).toISOString();
          f[n] =
            formato === 'dd/mm/yyyy' ? `día ${cuando().replace('T00:00:00.000Z', '')}`
            : formato === 'dd/mm/yyyy h:mm AM/PM' ? `día ${cuando().slice(0, 16).replace('T', ' ')}`
            : formato === 'h:mm AM/PM' ? `hora ${cuando().slice(11, 16)}`
            : Number(v);
        }
      }
      filas[Number(fila) - 1] = Array.from(f, (x) => x ?? null);
      formatos[Number(fila) - 1] = Array.from(fmt, (x) => x ?? null);
    }
    libro.nombres.push(nombre);
    libro.hojas[nombre] = filas;
    libro.formatos[nombre] = formatos;
  }
  return libro;
}

/** Cada renglón con el título de su columna. */
const renglones = (l: Libro, hoja: string) => {
  const [titulos, ...filas] = l.hojas[hoja];
  return filas.map((f) => Object.fromEntries(titulos.map((t, i) => [t, f[i] ?? null])));
};
const titulos = (l: Libro) => Object.fromEntries(l.nombres.filter((n) => n !== 'Notas').map((n) => [n, l.hojas[n][0]]));
const notas = (l: Libro) => Object.fromEntries(l.hojas['Notas']) as Record<string, string>;

// ——— La escena ———

/** Viernes 12 de marzo de 2027, 9:30 PM: en UTC ya es el 13. */
const NOW = at('2027-03-12', '21:30');
const MARZO = periodoDe({ tipo: 'mes', dia: '2027-03-01' }, '2027-03-12')!;
const ARCHIVOS: Archivo[] = ['clases', 'alumnas', 'paquetes', 'todo'];
const pedido = (archivo: Archivo) => ({ archivo, ...(archivo === 'clases' || archivo === 'paquetes' ? { periodo: MARZO } : {}) });
const RARA = 'Luz\u0001\u000b 🌸 <b> & "_x0041_"';

type Escena = { db: Db; studio: Studio; e: Equipo; p: Record<string, string>; c: Record<string, string> };

/** Siete alumnas y una borrada, un paquete de cada origen y una clase y una reserva de cada estado. */
async function escena(db: Db): Promise<Escena> {
  const studio = await makeStudio(db);
  await db.update(teamMember).set({ name: 'Valeria de Santiago Ruiz' }).where(eq(teamMember.id, studio.coachId));
  // Un precio que no se confunde con otro número.
  await db.update(packageType).set({ priceCents: 7654300 });
  const e = await makeEquipo(db, 'duena');
  const datos = (id: string, name: string, lastName: string, n: number) => ({
    id, name, lastName, email: `${id}@prueba.mx`, phone: `+52 998 000 000${n}`, birthDate: `1987-0${n}-12`, memberSince: '2027-01-05', createdAt: at('2027-01-05', '10:00'),
  });
  await db.insert(student).values([
    datos('ana', 'Ana', 'Prueba', 3),
    datos('bea', 'Bea', 'Desactivada', 4),
    datos('caro', '=HYPERLINK("http://mala.mx","Caro")', '', 5),
    datos('dani', '+Dani', '-Ruiz', 6),
    datos('eva', '@Eva', '=1+1', 7),
    datos('fer', 'Fer', 'Vieja', 9),
    { ...datos('luz', RARA, '', 8), phone: null, birthDate: '2000-02-29', memberSince: null },
    { id: 'borrada', name: NOMBRE_BORRADA, email: correoDeBorrada(), memberSince: '2027-01-06' },
  ]);
  const enero = at('2027-01-05', '10:00');
  const p: Record<string, string> = {};
  const vender = async (clave: string, studentId: string, typeKey: string, cortesia = false) => {
    p[clave] = (await ventaDeCajaDePrueba(db, { studentId, typeKey, cortesia, now: enero })).packageId;
  };
  const dar = async (clave: string, studentId: string, origin: string, typeKey = '3') => {
    await grantPackage(db, SISTEMA, { studentId, typeKey }, enero);
    const [{ id }] = await db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, studentId)).orderBy(sql`${studentPackage.createdAt} desc, ctid desc`).limit(1);
    p[clave] = id;
    await db.update(studentPackage).set({ origin }).where(eq(studentPackage.id, id));
  };
  await vender('compra', 'ana', '12');
  await vender('desactivada', 'bea', '12');
  await vender('cortesia', 'dani', '3', true);
  await dar('regalo', 'eva', 'regalo');
  await dar('ilimitado', 'luz', 'script', 'ilimitado');
  await dar('acuity', 'caro', 'script');
  await dar('borrada', 'borrada', 'recepcion');
  await dar('muestra', 'dani', 'recepcion', 'muestra');
  await vender('acabado', 'fer', '3');
  await db.update(studentPackage).set({ startsOn: '2027-01-05', expiresOn: '2027-03-15' });
  await db.update(studentPackage).set({ expiresOn: '2027-03-02' }).where(eq(studentPackage.id, p.desactivada));
  // Hace más de 30 días y sin otro: «No han vuelto».
  await db.update(studentPackage).set({ expiresOn: '2027-01-20' }).where(eq(studentPackage.id, p.acabado));
  await db.update(studentPackage).set({ expiresOn: '2027-03-01' }).where(eq(studentPackage.id, p.regalo));
  await db.update(studentPackage).set({ voidedAt: at('2027-02-01', '10:00'), voidReason: 'Error' }).where(eq(studentPackage.id, p.borrada));
  // A una cuenta desactivada ya no se le da nada: se desactivan al final.
  await db.update(student).set({ active: false }).where(inArray(student.id, ['bea', 'borrada']));
  const [run] = await db.insert(acuityImportRun).values({ planHash: 'x', corte: '2027-01-01', appliedAt: enero, conteos: {} }).returning({ id: acuityImportRun.id });
  await db.insert(acuityImportPackage).values({ runId: run.id, packageId: p.acuity, code: 'ABC', product: '3 clases', remaining: 3, bookingsFromCut: 0, expectedBalance: 3 });

  const c: Record<string, string> = {
    dada: await makeClass(db, studio, '2027-03-01', '20:00'),
    sinCupo: await makeClass(db, studio, '2027-03-02', '08:00'),
    cancelada: await makeClass(db, studio, '2027-03-03', '08:00'),
    porVenir: await makeClass(db, studio, '2027-03-31', '20:00'),
  };
  await db.update(classSession).set({ closedAt: at('2027-03-01', '20:50'), cupo: 6 }).where(eq(classSession.id, c.dada));
  await db.update(classSession).set({ closedAt: at('2027-03-02', '08:50') }).where(eq(classSession.id, c.sinCupo));
  await db.update(classSession).set({ status: 'cancelada', cancelledAt: enero, cancelOrigen: 'clase', closedAt: enero, cupo: 5 }).where(eq(classSession.id, c.cancelada));
  const reserva = (studentId: string, classId: string, paquete: string, n: number, cambios: Partial<typeof booking.$inferInsert> = {}) => ({
    studentId, classId, packageId: p[paquete], reformerId: studio.reformers[n - 1].id, createdAt: at('2027-02-28', `20:0${n}`), ...cambios,
  });
  await db.insert(booking).values([
    reserva('ana', c.dada, 'compra', 1, { status: 'tomada', attendance: 'llego' }),
    reserva('bea', c.dada, 'desactivada', 2, { status: 'tomada' }),
    reserva('dani', c.dada, 'muestra', 3, { status: 'tomada', attendance: 'llego' }),
    reserva('eva', c.dada, 'regalo', 4, { status: 'falta', attendance: 'falta' }),
    reserva('eva', c.sinCupo, 'regalo', 4, { status: 'cancelada_tarde', cancelledAt: at('2027-03-01', '22:15') }),
    reserva('ana', c.cancelada, 'compra', 1, { status: 'cancelada', cancelledAt: enero }),
    reserva('ana', c.porVenir, 'compra', 5),
  ]);
  return { db, studio, e, p, c };
}

const libro = async (x: Pick<Escena, 'db' | 'e'>, archivo: Archivo) => abrir((await armarExcel(x.db, x.e, pedido(archivo), NOW)).contenido);

// ——— Las pruebas ———

describe('hojas, columnas y valores', () => {
  let x: Escena;
  beforeAll(async () => {
    x = await escena(await createTestDb({ compartida: true }));
  });

  it('las hojas y las columnas exactas de cada archivo, con Notas al final', async () => {
    const de = async (a: Archivo) => {
      const l = await libro(x, a);
      expect(l.nombres.at(-1)).toBe('Notas');
      return titulos(l);
    };
    const grupo = (desde: string) => ['Nombre', 'Celular', desde, 'Paquete', 'Le quedan'];
    expect(await de('clases')).toEqual({
      'Por día y hora': ['Día', 'Hora', 'Clases', 'Vinieron', 'Lugares', 'Ocupación'],
      'Por coach': ['Coach', 'Clases', 'Vinieron', 'Lugares', 'Ocupación', 'Faltaron'],
      'Quién repite': ['Nombre', 'Faltas', 'Cancelaciones tardías'],
    });
    expect(await de('alumnas')).toEqual({ 'Sin venir': grupo('Desde'), 'No han vuelto': grupo('Se le acabó'), 'Por vencer': grupo('Vence') });
    expect(await de('paquetes')).toEqual({
      Renovación: ['Nombre', 'Celular', 'Paquete', 'Se le acabó', 'Resultado', 'Renovó con'],
      'Muestra a paquete': ['Nombre', 'Celular', 'Clase muestra', 'Resultado'],
    });
    expect(await de('todo')).toEqual({
      Alumnas: ['Clave', 'Nombre', 'Apellido', 'Celular', 'Correo', 'Cumpleaños', 'Alumna desde', 'Cuenta activa'],
      Paquetes: ['Clave', 'Clave de la alumna', 'Nombre de la alumna', 'Paquete', 'Clases', 'Le quedan', 'Empieza', 'Vence', 'Cómo llegó', 'Anulado'],
      Clases: ['Clave', 'Fecha', 'Hora', 'Duración', 'Coach', 'Estado', 'Lugares', 'Vinieron', 'Faltaron', 'Cancelaron tarde'],
      Reservas: ['Clave', 'Clave de la clase', 'Fecha', 'Hora', 'Coach', 'Clave de la alumna', 'Nombre de la alumna', 'Reformer', 'Clave del paquete', 'Estado', 'Cuándo se hizo', 'Cuándo se canceló'],
    });
  });

  it('los nombres de los archivos', async () => {
    const nombre = async (archivo: Archivo, s?: Parameters<typeof periodoDe>[0]) =>
      (await armarExcel(x.db, x.e, { archivo, periodo: s && periodoDe(s, '2027-03-12')! }, NOW)).nombre;
    expect(await nombre('clases', { tipo: 'mes', dia: '2027-01-15' })).toBe('luma-clases-2027-01.xlsx');
    expect(await nombre('paquetes', { tipo: 'semana', dia: '2027-03-03' })).toBe('luma-paquetes-2027-03-01-a-2027-03-07.xlsx');
    expect(await nombre('clases', { tipo: 'fechas', desde: '2027-03-02', hasta: '2027-03-02' })).toBe('luma-clases-2027-03-02.xlsx');
    // A las 9:30 PM de Cancún, el día sigue siendo el 12.
    expect(await nombre('todo')).toBe('luma-todo-2027-03-12.xlsx');
    expect(await nombre('alumnas')).toBe('luma-alumnas-2027-03-12.xlsx');
    await expect(armarExcel(x.db, x.e, { archivo: 'clases' }, NOW)).rejects.toThrow('le falta el periodo');
  });

  it('Alumnas: la desactivada y la borrada, solo clave, nombre y estado; el cumpleaños, texto sin año', async () => {
    const l = await libro(x, 'todo');
    const de = Object.fromEntries(renglones(l, 'Alumnas').map((r) => [r.Clave, r]));
    expect(de.ana).toEqual({
      Clave: 'ana', Nombre: 'Ana', Apellido: 'Prueba', Celular: '+52 998 000 0003', Correo: 'ana@prueba.mx', Cumpleaños: '12 mar', 'Alumna desde': 'día 2027-01-05', 'Cuenta activa': 'Sí',
    });
    const nada = { Celular: null, Correo: null, Cumpleaños: null, 'Alumna desde': null, 'Cuenta activa': 'No' };
    expect(de.bea).toEqual({ Clave: 'bea', Nombre: 'Bea', Apellido: 'Desactivada', ...nada });
    expect(de.borrada).toEqual({ Clave: 'borrada', Nombre: NOMBRE_BORRADA, Apellido: null, ...nada });
    expect(de.luz.Cumpleaños).toBe('29 feb');
    // Y en ninguna otra parte del archivo, ni de los otros.
    for (const a of ARCHIVOS) expect((await libro(x, a)).todo).not.toMatch(/000 0004|bea@|12 abr|alumna-borrada/);
  });

  it('Paquetes: cómo llegó cada uno, lo que le queda y los anulados', async () => {
    const l = await libro(x, 'todo');
    const de = Object.fromEntries(renglones(l, 'Paquetes').map((r) => [r.Clave, r]));
    expect(Object.keys(de).sort()).toEqual(Object.values(x.p).sort());
    expect(de[x.p.compra]).toEqual({
      Clave: x.p.compra, 'Clave de la alumna': 'ana', 'Nombre de la alumna': 'Ana Prueba', Paquete: '12 clases', Clases: 12, 'Le quedan': 12,
      Empieza: 'día 2027-01-05', Vence: 'día 2027-03-15', 'Cómo llegó': 'Compra', Anulado: 'No',
    });
    const llego = (clave: string) => de[x.p[clave]]['Cómo llegó'];
    expect(['cortesia', 'regalo', 'ilimitado', 'acuity', 'borrada'].map(llego)).toEqual(['Cortesía', 'Regalo', 'Lo dio el estudio', 'Compra', 'Lo dio el estudio']);
    expect(de[x.p.ilimitado]).toMatchObject({ Clases: 'Ilimitado', 'Le quedan': 'Ilimitado' });
    expect(de[x.p.borrada]).toMatchObject({ 'Nombre de la alumna': NOMBRE_BORRADA, Anulado: 'Sí' });
    // La desactivada conserva sus paquetes, con su clave y su nombre.
    expect(de[x.p.desactivada]).toMatchObject({ 'Clave de la alumna': 'bea', 'Nombre de la alumna': 'Bea Desactivada' });
  });

  it('Clases y Reservas: cada estado, a la hora de Cancún, con la coach completa', async () => {
    const l = await libro(x, 'todo');
    const clase = (clave: string, dia: string, hora: string, estado: string, lugares: number | null, vinieron: number, faltaron: number, tarde: number) => ({
      Clave: x.c[clave], Fecha: `día ${dia}`, Hora: `hora ${hora}`, Duración: 50, Coach: 'Valeria de Santiago Ruiz', Estado: estado, Lugares: lugares, Vinieron: vinieron, Faltaron: faltaron, 'Cancelaron tarde': tarde,
    });
    expect(renglones(l, 'Clases')).toEqual([
      clase('dada', '2027-03-01', '20:00', 'Dada', 6, 3, 1, 0),
      // Cerrada sin cupo: los reformers en uso.
      clase('sinCupo', '2027-03-02', '08:00', 'Dada', 5, 0, 0, 1),
      clase('cancelada', '2027-03-03', '08:00', 'Cancelada', null, 0, 0, 0),
      clase('porVenir', '2027-03-31', '20:00', 'Por venir', null, 0, 0, 0),
    ]);
    // La hoja las trae todas; el reporte, no.
    expect(notas(l).Canceladas).toContain('las horas que quitó un horario nuevo');
    const r = renglones(l, 'Reservas');
    expect(r.map((f) => [f['Clave de la alumna'], f.Fecha, f.Hora, f.Reformer, f.Estado, f['Cuándo se hizo'], f['Cuándo se canceló']])).toEqual([
      ['ana', 'día 2027-03-01', 'hora 20:00', 1, 'Vino', 'día 2027-02-28 20:01', null],
      ['bea', 'día 2027-03-01', 'hora 20:00', 2, 'Sin marcar', 'día 2027-02-28 20:02', null],
      ['dani', 'día 2027-03-01', 'hora 20:00', 3, 'Vino', 'día 2027-02-28 20:03', null],
      ['eva', 'día 2027-03-01', 'hora 20:00', 4, 'Faltó', 'día 2027-02-28 20:04', null],
      ['eva', 'día 2027-03-02', 'hora 08:00', 4, 'Cancelada tarde', 'día 2027-02-28 20:04', 'día 2027-03-01 22:15'],
      ['ana', 'día 2027-03-03', 'hora 08:00', 1, 'Cancelada', 'día 2027-02-28 20:01', 'día 2027-01-05 10:00'],
      ['ana', 'día 2027-03-31', 'hora 20:00', 5, 'Reservada', 'día 2027-02-28 20:05', null],
    ]);
    expect(r[0]).toMatchObject({ 'Clave de la clase': x.c.dada, 'Clave del paquete': x.p.compra, Coach: 'Valeria de Santiago Ruiz', 'Nombre de la alumna': 'Ana Prueba' });
  });

  it('los reportes: clases, alumnas y paquetes, con sus números y sus notas', async () => {
    const c = await libro(x, 'clases');
    expect(c.hojas['Por día y hora'].slice(1)).toEqual([['Lunes', 'hora 20:00', 1, 3, 6, 0.5], ['Martes', 'hora 08:00', 1, 0, 5, 0]]);
    expect(c.formatos['Por día y hora'][1][5]).toBe('0%');
    expect(c.hojas['Por coach'].slice(1)).toEqual([['Valeria de Santiago Ruiz', 2, 3, 11, 0.27, 1]]);
    expect(c.hojas['Quién repite'].slice(1)).toEqual([['@Eva =1+1', 1, 1]]);
    expect(c.todo).not.toMatch(/998 000|@prueba\.mx/);
    expect(notas(c)).toMatchObject({
      'Se bajó': 'día 2027-03-12 21:30', Periodo: 'Del 1 mar 2027 al 12 mar 2027. Va en curso: llega hasta hoy',
      'Sin marcar': 'En 1 lugar nadie marcó si llegó; cuentan como que vinieron.', 'Canceladas por el estudio': '1. No cuentan en lo demás.',
    });

    const a = await libro(x, 'alumnas');
    expect(renglones(a, 'Por vencer')).toContainEqual({ Nombre: 'Ana Prueba', Celular: '+52 998 000 0003', Vence: 'día 2027-03-15', Paquete: '12 clases', 'Le quedan': 12 });
    expect(renglones(a, 'Por vencer').find((r) => String(r.Nombre).startsWith('Luz'))).toMatchObject({ Celular: null, 'Le quedan': 'Ilimitado' });
    expect(a.hojas['Sin venir'].length).toBeGreaterThan(1);

    const p = await libro(x, 'paquetes');
    expect(renglones(p, 'Renovación')).toEqual([
      { Nombre: 'Bea Desactivada', Celular: null, Paquete: '12 clases', 'Se le acabó': 'día 2027-03-02', Resultado: 'Todavía a tiempo', 'Renovó con': null },
      { Nombre: '@Eva =1+1', Celular: '+52 998 000 0007', Paquete: '3 clases', 'Se le acabó': 'día 2027-03-01', Resultado: 'Todavía a tiempo', 'Renovó con': null },
    ]);
    expect(renglones(p, 'Muestra a paquete')).toEqual([{ Nombre: '+Dani -Ruiz', Celular: '+52 998 000 0006', 'Clase muestra': 'día 2027-03-01', Resultado: 'Todavía a tiempo' }]);
  });

  it('un nombre con «=», «+», «-» o «@», el teléfono, las claves y el cumpleaños van como texto', async () => {
    const l = await libro(x, 'todo');
    const nombres = renglones(l, 'Alumnas').map((r) => r.Nombre);
    expect(nombres).toEqual(expect.arrayContaining(['=HYPERLINK("http://mala.mx","Caro")', '+Dani', '@Eva']));
    expect(renglones(l, 'Alumnas').map((r) => r.Apellido)).toEqual(expect.arrayContaining(['-Ruiz', '=1+1']));
    // `abrir` ya revisó que ninguna celda sea fórmula; «@» evita que lo sea si alguien la edita.
    const [t, ...filas] = l.hojas.Alumnas;
    for (const [i, f] of filas.entries()) {
      for (const [n, v] of f.entries()) if (typeof v === 'string' && t[n] !== 'Alumna desde') expect(l.formatos.Alumnas[i + 1][n]).toBe('@');
    }
  });

  it('lo que rompe el XML se quita, y los emojis y signos se quedan', async () => {
    const l = await libro(x, 'todo');
    // `_x005F_` es como Excel guarda un «_» que parecería un escape: al abrirlo se lee «_x0041_».
    const luz = renglones(l, 'Alumnas').find((r) => r.Clave === 'luz')!;
    expect(String(luz.Nombre).replace('_x005F_', '_')).toBe('Luz 🌸 <b> & "_x0041_"');
    expect(l.todo).not.toMatch(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/);
  });

  it('los nombres de hoja valen en Excel, y el archivo no trae propiedades ni comentarios', async () => {
    for (const a of ARCHIVOS) {
      const l = await libro(x, a);
      for (const n of l.nombres) expect(n).toMatch(/^[^[\]/\\:*?]{1,31}$/);
      expect(new Set(l.nombres.map((n) => n.toLowerCase())).size).toBe(l.nombres.length);
      expect(l.archivos.filter((f) => /docProps|comment|drawing\d|media|custom/i.test(f))).toEqual([]);
    }
  });

  it('ninguna fecha ni hora se recorre con otra zona horaria', async () => {
    const antes = process.env.TZ;
    const leer = async () => Object.fromEntries(await Promise.all(ARCHIVOS.map(async (a) => [a, (await libro(x, a)).hojas])));
    try {
      const vistas = [];
      for (const [zona, minutos] of [['America/Cancun', 300], ['Pacific/Kiritimati', -840], ['Pacific/Pago_Pago', 660]] as const) {
        process.env.TZ = zona;
        // Que la zona sí cambió: si no, la prueba no probaría nada.
        expect(new Date('2027-03-12T00:00:00Z').getTimezoneOffset()).toBe(minutos);
        vistas.push(await leer());
      }
      expect(vistas[1]).toEqual(vistas[0]);
      expect(vistas[2]).toEqual(vistas[0]);
    } finally {
      if (antes === undefined) delete process.env.TZ;
      else process.env.TZ = antes;
    }
  });
});

describe('permisos y solo leer', () => {
  it('sin su permiso se niega antes de leer nada; «todo» pide los dos', async () => {
    const db = await createTestDb();
    const nadie = new Proxy({}, { get: () => { throw new Error('leyó la base'); } }) as Db;
    const con = (permissions: PermissionKey[]) => makeEquipo(db, 'recepcion', { permissions });
    const [clases, alumnas, ambos] = [await con(['clases.ver_todas']), await con(['alumnas.ver']), await con(['clases.ver_todas', 'alumnas.ver'])];
    const niega = (e: Equipo, a: Archivo) => expect(armarExcel(nadie, e, pedido(a), NOW)).rejects.toThrow(SIN_PERMISO);
    await niega(alumnas, 'clases');
    await niega(clases, 'alumnas');
    await niega(clases, 'paquetes');
    await niega(clases, 'todo');
    await niega(alumnas, 'todo');
    // Con su permiso y ningún otro, sí.
    for (const [e, a] of [[clases, 'clases'], [alumnas, 'alumnas'], [alumnas, 'paquetes'], [ambos, 'todo']] as const) {
      expect((await armarExcel(db, e, pedido(a), NOW)).contenido.length).toBeGreaterThan(0);
    }
  });

  it('con la base vacía salen las hojas con sus títulos, y ningún archivo cambia una tabla', async () => {
    const db = await createTestDb();
    const e = await makeEquipo(db, 'duena');
    const foto = async () => Object.fromEntries(await Promise.all(TABLAS.map(async (t) => [getTableName(t), (await db.execute(sql`select * from ${t}`)).rows])));
    for (const a of ARCHIVOS) for (const filas of Object.values((await libro({ db, e }, a)).hojas).slice(0, -1)) expect(filas).toHaveLength(1);
    await escena(db);
    const antes = await foto();
    for (const a of ARCHIVOS) await libro({ db, e }, a);
    expect(await foto()).toEqual(antes);
  });
});

// ——— Lo que nunca sale ———

const TABLAS = (Object.values(schema) as unknown[]).filter((t): t is PgTable => is(t, PgTable));
const tabla = (nombre: string) => TABLAS.find((t) => getTableName(t) === nombre)!;
const columnas = (nombre: string) => getTableConfig(tabla(nombre)).columns;
const columnasDe = (nombre: string) => columnas(nombre).map((c) => c.name);
const permitida = (columna: string) => {
  const [t, c] = columna.split('.');
  return CLASIFICACION[t]?.[c] === 'permitida';
};

const NO_ES_ALIAS = 'on|where|left|right|inner|full|cross|natural|join|group|order|having|limit|offset|union|for|using|returning|set';
/**
 * Las tablas y las columnas que nombra una consulta, con comillas (las de Drizzle) o sin ellas (SQL a mano), también por su
 * alias. Con duda, cuenta de más: una columna sin tabla se cuenta en todas las de la consulta que la tienen.
 */
function loQueLee(consulta: string): { tablas: string[]; columnas: string[] } {
  const q = consulta.toLowerCase().replace(/'(?:[^']|'')*'/g, "''").replace(/count\(\*\)/g, 'count()');
  const tablas = [...new Set(q.match(/\w+/g))].filter((t) => tabla(t));
  const alias = new Map(tablas.map((t) => [t, t]));
  const sinTablas = q.replace(new RegExp(`\\b(from|join)\\s+(?:"?public"?\\.)?"?(\\w+)"?(?:\\s+(?:as\\s+)?(?!(?:${NO_ES_ALIAS})\\b)"?(\\w+)"?)?`, 'g'), (todo: string, _: string, t: string, a?: string) => {
    if (!alias.has(t)) return todo;
    if (a) alias.set(a, t);
    return ' ';
  });
  // Ninguna fila entera: ni «*», ni la tabla como si fuera un dato («to_jsonb(s)», «s::text»).
  expect(sinTablas, consulta).not.toMatch(/\*|json/);
  const columnas = new Set<string>();
  for (const [, de, c] of sinTablas.matchAll(/(?:"?(\w+)"?\s*\.\s*)?"?(\w+)"?/g)) {
    const t = de && alias.get(de);
    if (!de) expect([...alias.keys()], `${c}, entera, en ${consulta}`).not.toContain(c);
    for (const suya of t ? [t] : tablas) if (columnasDe(suya).includes(c)) columnas.add(`${suya}.${c}`);
  }
  return { tablas, columnas: [...columnas] };
}


/**
 * Las prohibidas que cada reporte sí lee para su cuenta (quién entra, qué día se acabó): no salen en el archivo. «Bajar
 * todo» no lee ninguna. Una más rompe la prueba: antes de sumarla aquí, ver que no salga.
 */
const FIN_Y_RENOVACION = [
  'credit_movement.id', 'credit_movement.booking_id', 'credit_movement.reason', 'credit_movement.note',
  'package_adjustment.package_id', 'package_adjustment.orden', 'package_adjustment.classes_delta', 'package_adjustment.vencidas_quitadas', 'package_adjustment.created_at', 'package_adjustment.undone_at',
  'package_type.id', 'package_type.classes', 'package_type.is_trial', 'sale.id', 'sale.replaced_by', 'sale.created_at', 'sale_line.sale_id', 'sale_line.classes',
  'student_package.type_id', 'student_package.created_at', 'setting.key',
];
const PARA_LA_CUENTA: Record<Archivo, string[]> = {
  clases: ['class_session.cancel_origen'],
  alumnas: [
    ...FIN_Y_RENOVACION, 'credit_movement.student_id', 'freeze_request.student_id', 'freeze_request.package_id', 'freeze_request.from_date', 'freeze_request.status',
    'student.created_at', 'student.image', 'student_package.follows_id', 'student_package.validity_days',
  ],
  paquetes: FIN_Y_RENOVACION,
  todo: [],
};

describe('la clasificación de las columnas (§10.2)', () => {
  it('nombra todas las columnas de sus tablas, ni una más ni una menos', () => {
    for (const [nombre, suyas] of Object.entries(CLASIFICACION)) {
      expect(tabla(nombre), nombre).toBeDefined();
      expect(Object.keys(suyas).sort(), nombre).toEqual(columnas(nombre).map((c) => c.name).sort());
    }
  });

  it('están todas las tablas que se leen, y ninguna columna prohibida se pide sin estar en la lista', async () => {
    const db = await createTestDb();
    const x = await escena(db);
    const consultas: string[] = [];
    const espia = drizzle({ client: (db as unknown as { $client: PGlite }).$client, schema, logger: { logQuery: (q) => void consultas.push(q) } }) as unknown as Db;
    const tablas = new Set<string>();
    const prohibidas: Record<string, string[]> = {};
    for (const a of ARCHIVOS) {
      consultas.length = 0;
      await armarExcel(espia, x.e, pedido(a), NOW);
      expect(consultas.length).toBeGreaterThan(0);
      const suyas = consultas.map(loQueLee);
      for (const t of suyas.flatMap((l) => l.tablas)) tablas.add(t);
      expect(suyas.flatMap((l) => l.columnas).length, a).toBeGreaterThan(5);
      prohibidas[a] = [...new Set(suyas.flatMap((l) => l.columnas))].filter((c) => !permitida(c)).sort();
      // En «todo», el nacimiento nunca sale entero de la base; los demás no lo piden.
      for (const q of consultas) expect(q.replace(/to_char\((?:"student"\.)?"birth_date", 'MM-DD'\)/g, '')).not.toContain('birth_date');
    }
    expect([...tablas].sort()).toEqual(Object.keys(CLASIFICACION).sort());
    expect(prohibidas).toEqual(Object.fromEntries(Object.entries(PARA_LA_CUENTA).map(([a, cs]) => [a, [...cs].sort()])));
  });
});

describe('señuelos (§10.2)', () => {
  /**
   * Las que no aceptan cualquier valor, o que con uno cualquiera cambiarían quién entra en un reporte: el primero y el que lo
   * cambia después. `null`: se queda como está.
   */
  const A_MANO: Record<string, [SQL | null, SQL | null]> = {
    'class_session.cancel_origen': [null, sql`'dia'`],
    'credit_movement.actor_kind': [null, sql`'alumna'`],
    'credit_movement.reason': [null, sql`case when reason = 'alta' then 'devolucion' else reason end`],
    'freeze_request.from_date': [null, sql`from_date - 1`],
    'freeze_request.reason': [null, sql`case when reason = 'otro' then reason else 'viaje' end`],
    'freeze_request.status': [null, sql`case when status = 'aceptada' then status else 'retirada' end`],
    'package_adjustment.classes_delta': [sql`3`, sql`5`],
    'package_adjustment.created_at': [null, sql`created_at - interval '1 day'`],
    'package_adjustment.reason': [null, sql`'otro'`],
    // Uno deshecho cuenta si quitó clases: por eso primero sin deshacer, y después deshecho pero sin haberlas quitado.
    'package_adjustment.undone_at': [null, sql`timestamptz '2093-08-19 18:00Z'`],
    'package_adjustment.vencidas_quitadas': [sql`7`, sql`0`],
    'package_type.classes': [null, sql`case when classes > 1 then classes + 1 else classes end`],
    'package_type.is_trial': [null, null],
    'sale.created_at': [null, sql`created_at - interval '1 day'`],
    'sale.void_kind': [null, sql`'rehecha'`],
    'sale_line.position': [null, sql`position + 791913`],
    'sale_line.classes': [null, sql`case when classes > 1 then classes + 1 else classes end`],
    'student.created_at': [null, sql`created_at - interval '1 day'`],
    'student.schedule_view': [sql`'dia'`, sql`'semana'`],
    'student_health.injury': [sql`'SEÑUELO student_health.injury'`, sql`''`],
    'student_package.created_at': [null, sql`created_at - interval '1 day'`],
    'team_member.kind': [null, sql`'fundadora'`],
  };
  /**
   * Las que no se pueden cambiar solas sin cambiar la cuenta o romper una regla de la tabla. Se buscan por su valor: el dinero,
   * con un precio que no se confunde, y las palabras fijas («caja», «pagada», «ajustar»).
   */
  const FIJAS = [
    'package_adjustment.kind', 'package_adjustment.orden', 'package_type.is_trial',
    'sale.channel', 'sale.status', 'sale.expires_at', 'sale.list_total_cents', 'sale.discount_cents', 'sale.total_cents',
    'sale_line.kind', 'sale_line.list_price_cents', 'sale_line.discount_cents', 'sale_line.total_cents',
  ];

  type Columna = { t: PgTable; id: string; c: ReturnType<typeof columnas>[number] };
  /** Llaves: se quedan, para que cada dato prohibido siga ligado a su alumna. Se buscan aparte. */
  const llave = (t: PgTable, c: Columna['c']) =>
    c.primary || getTableConfig(t).foreignKeys.some((f) => f.reference().columns.some((x) => x.name === c.name) && getTableName(f.reference().foreignTable) !== 'user');
  /** Toda columna de la base que no puede salir, la lea o no el Excel. */
  const PROHIBIDAS: Columna[] = TABLAS.flatMap((t) =>
    getTableConfig(t).columns.map((c) => ({ t, id: `${getTableName(t)}.${c.name}`, c })).filter(({ id }) => !permitida(id)),
  );
  const CON_VALOR = PROHIBIDAS.filter(({ t, c }) => !llave(t, c));

  /** El primer valor (`vuelta` 0) o el que lo cambia. Los de texto, distintos en cada fila. */
  function valores({ id, c }: Columna, vuelta: 0 | 1): SQL[] {
    const mano = A_MANO[id]?.[vuelta];
    if (id in A_MANO) return mano ? [mano] : [];
    const nulo = vuelta === 1 && !c.notNull ? [sql`null`] : [];
    const deTipo: Record<string, SQL> = {
      PgText: sql`${`${vuelta ? 'OTRO ' : ''}SEÑUELO ${id} `}::text || ctid::text`,
      PgTimestamp: vuelta ? sql`timestamptz '2093-08-19 18:00Z'` : sql`timestamptz '2091-05-17 18:00Z'`,
      PgDateString: vuelta ? sql`date '2093-08-19'` : sql`date '2091-05-17'`,
      PgInteger: vuelta ? sql`791946` : sql`791913`,
      PgBigInt53: vuelta ? sql`791946` : sql`791913`,
      PgBoolean: vuelta ? sql`false` : sql`true`,
      PgJsonb: vuelta ? sql`'{"x":"OTRO SEÑUELO"}'::jsonb` : sql`'{"x":"SEÑUELO"}'::jsonb`,
    };
    return deTipo[c.columnType] ? [...nulo, deTipo[c.columnType]] : nulo;
  }

  /** Pone los valores. Lo que una regla de la tabla no deja, se intenta solo en las filas que ya traen algo. */
  async function sembrar(db: Db, vuelta: 0 | 1) {
    // Sin los candados de la base ni las llaves: lo que se prueba es que no salga, esté donde esté.
    await db.execute(sql`set session_replication_role = replica`);
    const poner = async (x: Columna) => {
      const col = sql.identifier(x.c.name);
      for (const valor of valores(x, vuelta)) {
        for (const donde of [sql``, sql` where ${col} is not null`]) {
          try {
            await db.execute(sql`update ${x.t} set ${col} = ${valor}${donde}`);
            return true;
          } catch {
            // La que sigue.
          }
        }
      }
      return false;
    };
    const faltan: Columna[] = [];
    for (const x of CON_VALOR) if (!(await poner(x))) faltan.push(x);
    // Unas dependen de otras («¿lesión?» no puede ser No mientras diga cuál).
    for (const x of faltan) await poner(x);
    await db.execute(sql`set session_replication_role = origin`);
  }

  const foto = async (db: Db) => {
    const out = new Map<string, string>();
    for (const { t, id, c } of CON_VALOR) {
      const { rows } = await db.execute<{ v: string | null }>(sql`select ${sql.identifier(c.name)}::text as v from ${t}`);
      out.set(id, JSON.stringify(rows.map((r) => r.v).sort()));
    }
    return out;
  };

  it('nada prohibido sale en ningún archivo, en ninguna parte del zip', async () => {
    const db = await createTestDb();
    const x = await escena(db);
    const ahora = NOW;
    // Cada alumna y cada paquete llevan de todo: así cualquier hoja que lo leyera lo enseñaría.
    for (const { id } of await db.select({ id: student.id }).from(student)) {
      await db.insert(studentHealth).values({ studentId: id, hasInjury: true, injury: 'x', pregnant: true, consentAt: ahora, consentVersion: 'x' });
      await db.insert(studentNote).values({ studentId: id, text: 'x' });
      await db.insert(studentAccount).values({ id: `cuenta-${id}`, accountId: 'x', providerId: 'x', userId: id, accessToken: 'x', refreshToken: 'x', idToken: 'x', password: 'x' });
      await db.insert(studentSession).values({ id: `sesion-${id}`, userId: id, token: `x-${id}`, expiresAt: ahora, ipAddress: 'x', userAgent: 'x' });
      await db.insert(studentNotification).values({ studentId: id, kind: 'x', title: 'x', body: 'x', href: 'x', dedupeKey: 'x' });
    }
    await db.insert(studentVerification).values({ id: 'codigo', identifier: 'x', value: 'x', expiresAt: ahora });
    await db.insert(auditLog).values({ action: 'x', entity: 'x', summary: 'x' });
    await db.insert(setting).values({ key: 'otro', value: { nota: 'SEÑUELO ajuste' } });
    for (const { id: packageId, studentId } of await db.select({ id: studentPackage.id, studentId: studentPackage.studentId }).from(studentPackage)) {
      const pausa = { packageId, studentId, fromDate: '2027-02-01', toDate: '2027-02-05', decidedAt: ahora };
      await db.insert(freezeRequest).values([{ ...pausa, reason: 'enfermedad', status: 'aceptada' }, { ...pausa, reason: 'otro', reasonNote: 'x', status: 'no_aceptada', teamNote: 'x' }]);
      await db.insert(packageAdjustment).values(
        (['se_enfermo', 'salud_viaje'] as const).map((reason) => ({ studentId, packageId, kind: 'ajustar' as const, reason, expiresBefore: '2027-03-15', expiresAfter: '2027-03-15', movimientosDespues: 9, createdAt: ahora })),
      );
      await db.insert(creditMovement).values({ packageId, studentId, delta: 0, reason: 'ajuste', actorKind: 'equipo', actorId: 'x', note: 'x', createdAt: ahora });
    }
    await db.execute(sql`set session_replication_role = replica`);
    const [venta] = await db.select({ id: sale.id }).from(sale).limit(1);
    await db.update(sale).set({ status: 'anulada', voidedAt: ahora, voidKind: 'anulada', voidedBy: 'x', voidNote: 'x' }).where(eq(sale.id, venta.id));
    await db.update(studentPackage).set({ voidedBy: 'x' }).where(eq(studentPackage.id, x.p.borrada));
    const [tipo] = await db.select({ id: packageType.id }).from(packageType).limit(1);
    await db.insert(saleLine).values({
      saleId: venta.id, position: 2, kind: 'paquete', packageTypeId: tipo.id, name: 'x', validityDays: 30, isTrial: false, listPriceCents: 7654300, discountCents: 0, totalCents: 7654300, deliveryIssue: 'x',
    });

    const leer = async () => Object.fromEntries(await Promise.all(ARCHIVOS.map(async (a) => [a, await libro(x, a)] as const)));
    await sembrar(db, 0);
    const antes = await foto(db);
    const libros = await leer();

    // Las llaves que no se piden (la venta, el tipo de paquete, el movimiento…) tampoco salen.
    const deLlave = async (de: { t: PgTable; c: Columna['c'] }[]) =>
      new Set((await Promise.all(de.map(({ t, c }) => db.execute<{ v: string | null }>(sql`select ${sql.identifier(c.name)}::text as v from ${t}`)))).flatMap((r) => r.rows.map((f) => f.v)));
    const salen = await deLlave(TABLAS.flatMap((t) => getTableConfig(t).columns.filter((c) => llave(t, c) && permitida(`${getTableName(t)}.${c.name}`)).map((c) => ({ t, c }))));
    const noSalen = [...(await deLlave(PROHIBIDAS.filter(({ t, c }) => llave(t, c))))].filter((v): v is string => v !== null && v.length >= 20 && !salen.has(v));
    expect(noSalen.length).toBeGreaterThan(20);

    for (const [a, l] of Object.entries(libros)) {
      // Una hoja vacía no probaría nada.
      for (const n of l.nombres) expect(l.hojas[n].length, `${a}, ${n}`).toBeGreaterThan(1);
      expect(noSalen.filter((v) => l.todo.includes(v)), a).toEqual([]);
      // Las claves al azar podrían traer «1987» por casualidad.
      const todo = l.todo.replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, '');
      expect(todo, a).not.toMatch(/SEÑUELO|SE&#|2091|7919/);
      // Los motivos de salud, las listas cerradas, el año de nacimiento (también como número de Excel) y el dinero.
      expect(todo, a).not.toMatch(/enferm|se_enfermo|salud|viaje|embaraz|lesi[oó]n|error_nuestro/i);
      expect(todo, a).not.toMatch(/1987|>31\d{3}(\.\d+)?</);
      expect(todo, a).not.toMatch(/76[,.]?543|7654300|MXN|precio|pesos/i);
      expect(todo, a).not.toMatch(/\b(caja|pagada|anulada|ajustar)\b/);
    }

    // Y con todo lo prohibido cambiado (las fechas, los sí o no, los números y lo que estaba lleno), los archivos salen
    // idénticos: así tampoco se cuela una marca, como un «sí» de embarazo.
    await sembrar(db, 1);
    const despues = await foto(db);
    const iguales = CON_VALOR.map((c) => c.id).filter((id) => antes.get(id) === despues.get(id));
    expect(iguales.filter((id) => id.split('.')[0] in CLASIFICACION).sort()).toEqual([...FIJAS].sort());
    for (const id of ['student_health.has_injury', 'student_health.injury', 'student_health.pregnant', 'student_health.consent_at', 'student_note.text', 'student_account.password', 'student_session.token', 'student_notification.body', 'audit_log.summary']) {
      expect(iguales).not.toContain(id);
    }
    const otros = await leer();
    for (const a of ARCHIVOS) expect(otros[a].todo, a).toBe(libros[a].todo);
  });
});

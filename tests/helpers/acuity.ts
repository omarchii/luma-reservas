import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession, packageType, reformer, student } from '@/db/schema';
import { escribirCsv } from '@/lib/acuity/csv';
import { ARCHIVOS, ENCABEZADOS, type Archivo, type DatosAcuity, type ReservaAcuity } from '@/lib/acuity/formato';
import type { ClaseFoto, FotoBase } from '@/lib/acuity/foto';
import type { TipoLuma } from '@/lib/acuity/paquetes';
import { book } from '@/lib/booking/book';
import { generateSessions } from '@/lib/booking/clock';
import { grantPackage } from '@/lib/booking/packages';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { studioInstant } from '@/lib/booking/time';
import { writeState } from '@/lib/system-state';
import { SISTEMA, idDeAlumna, makeSlots, makeStudio, type Studio } from './booking';

/** Una fila de un CSV del formato propio: columna → valor. */
export type FilaCsv = Record<string, string>;

/** Hora del export de omisión (R1: la misma en `paquetes.csv` y `reservas.csv`). */
export const EXPORTADO_EL = '2026-12-29T22:00:00-05:00';

/**
 * Los cinco archivos con valores válidos y datos inventados: una clienta `ana@ejemplo.mx`, un paquete `P-1` de
 * `8 clases` con 5 restantes que vence el 2027-01-31, una reserva `A-1` el 2027-01-04 a las 08:00 con `P-1`, el mapa
 * `8 clases → 8` y una sola decisión: el tipo de esa reserva es de grupo (R7: sin `tipo_grupo` el seco se niega).
 */
export const OMISION: Record<Archivo, FilaCsv[]> = {
  clientas: [{ correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Prueba', telefono: '998 123 4567' }],
  paquetes: [
    {
      codigo: 'P-1', correo: 'ana@ejemplo.mx', nombre_de_quien: 'Ana Prueba', producto: '8 clases', restantes: '5',
      vence_el: '2027-01-31', comprado_el: '2026-12-01', tipos: 'Reformer grupal', exportado_el: EXPORTADO_EL,
    },
  ],
  reservas: [
    {
      id_acuity: 'A-1', correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Prueba', telefono: '998 123 4567',
      inicio: '2027-01-04 08:00', tipo: 'Reformer grupal', coach: 'Coach Uno', codigo: 'P-1', pagada: 'no',
      pagado_en_linea: '0', reservada_el: '2026-12-20T10:15:00-05:00', cancelada: 'no', exportado_el: EXPORTADO_EL,
    },
  ],
  mapa: [{ producto: '8 clases', tipo_luma: '8', nombre_en_luma: '' }],
  decisiones: [{ caso: 'tipo_grupo', clave: 'Reformer grupal', decision: '', dato: '' }],
};

/**
 * Los mismos datos de omisión que `OMISION`, ya como `DatosAcuity` (sin pasar por archivos): lo que `leerDatos` da
 * para la carpeta de omisión. Cada lista de `parcial` reemplaza entera a la de omisión.
 */
export function datosDePrueba(parcial: Partial<DatosAcuity> = {}): DatosAcuity {
  return {
    clientas: [{ correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Prueba', telefono: '998 123 4567', fila: 2 }],
    paquetes: [
      {
        codigo: 'P-1', correo: 'ana@ejemplo.mx', nombreDeQuien: 'Ana Prueba', producto: '8 clases', restantes: 5,
        venceEl: '2027-01-31', compradoEl: '2026-12-01', tipos: ['Reformer grupal'], fila: 2,
      },
    ],
    reservas: [
      {
        idAcuity: 'A-1', correo: 'ana@ejemplo.mx', nombre: 'Ana', apellido: 'Prueba', telefono: '998 123 4567',
        fecha: '2027-01-04', hora: '08:00', tipo: 'Reformer grupal', coach: 'Coach Uno', codigo: 'P-1', pagada: false,
        pagadoEnLineaCents: 0, reservadaEl: '2026-12-20T10:15:00-05:00', cancelada: false, fila: 2,
      },
    ],
    mapa: [{ producto: '8 clases', tipoLuma: '8', nombreEnLuma: '', motivo: '' }],
    decisiones: [{ caso: 'tipo_grupo', tipo: 'Reformer grupal' }],
    exportadoEl: EXPORTADO_EL,
    ...parcial,
  };
}

/** Una carpeta nueva y vacía en el temporal del sistema (nunca dentro del repo). */
export function carpetaTemporal(): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), 'acuity-'));
}

/**
 * Escribe los cinco archivos en `carpeta` (la crea si no existe). Lo que no venga en `parcial` va con `OMISION`.
 * Cada archivo puede venir como filas (se escriben con el encabezado del formato) o como texto crudo, para probar
 * encabezados y CSV mal formados. `null` no escribe ese archivo.
 */
export async function escribirDatos(
  carpeta: string,
  parcial: Partial<Record<Archivo, FilaCsv[] | string | null>> = {},
): Promise<string> {
  await mkdir(carpeta, { recursive: true });
  for (const archivo of Object.keys(ARCHIVOS) as Archivo[]) {
    const dato = archivo in parcial ? parcial[archivo] : OMISION[archivo];
    if (dato === null || dato === undefined) continue;
    const texto = typeof dato === 'string' ? dato : escribirCsv([...ENCABEZADOS[archivo]], dato);
    await writeFile(path.join(carpeta, ARCHIVOS[archivo]), texto, 'utf8');
  }
  return carpeta;
}

/** El corte de las pruebas del plan y la hora de la foto de omisión (la noche anterior, antes del corte). */
export const CORTE = '2026-12-30';
export const AHORA = studioInstant('2026-12-29', '22:30').toISOString();

const tipoDePrueba = (key: string, classes: number | null, validityDays: number, isTrial = false): TipoLuma => ({
  id: `t-${key}`, key, name: classes === null ? 'Ilimitado' : key === 'suelta' ? 'Clase suelta' : key === 'muestra' ? 'Clase muestra' : `${key} clases`,
  classes, validityDays, isTrial,
});
/** Los tipos de LÜMA de las pruebas: suelta, 8, 12, ilimitado y muestra (como en `acuity-paquetes.test.ts`). */
export const TIPOS_DE_PRUEBA: TipoLuma[] = [
  tipoDePrueba('suelta', 1, 30), tipoDePrueba('8', 8, 30), tipoDePrueba('12', 12, 45),
  tipoDePrueba('ilimitado', null, 30), tipoDePrueba('muestra', 1, 7, true),
];

/** Una clase de la foto, en pie, con `Coach Uno` y 5 lugares. */
export function claseDePrueba(fecha: string, hora: string, parcial: Partial<ClaseFoto> = {}): ClaseFoto {
  const key = studioInstant(fecha, hora).toISOString();
  return { key, classId: `c-${fecha}-${hora}`, fecha, hora, startsAt: key, coach: 'Coach Uno', programada: true, libres: 5, ...parcial };
}

/** Un mapa de clases por su llave, como lo trae la foto. */
export function clasesDePrueba(...clases: ClaseFoto[]): Map<string, ClaseFoto> {
  return new Map(clases.map((c) => [c.key, c]));
}

/**
 * Una foto de la base válida y vacía: nadie existe en LÜMA, sin muestras, sin ofertas, nada importado antes, reglas de
 * arranque (`ilimitadoPorDia = 1`), clases a las 08:00 y 09:00 del día de la reserva de omisión (2027-01-04) y
 * `ahora` la noche del 29 de diciembre. Cada campo de `parcial` reemplaza entero al de omisión.
 */
export function fotoDePrueba(parcial: Partial<FotoBase> = {}): FotoBase {
  return {
    ahora: AHORA,
    clasesHasta: '2027-01-12',
    tipos: TIPOS_DE_PRUEBA,
    reglas: { ...DEFAULT_BOOKING_RULES, ilimitadoPorDia: 1 },
    existentes: new Map(),
    parecidas: [],
    clases: clasesDePrueba(claseDePrueba('2027-01-04', '08:00'), claseDePrueba('2027-01-04', '09:00')),
    ocupadas: new Map(),
    usadasDia: new Map(),
    paquetesLuma: new Map(),
    muestras: { correos: new Set(), celulares: new Set() },
    apartadas: new Map(),
    enEspera: new Map(),
    codigosImportados: new Map(),
    idsImportados: new Map(),
    ...parcial,
  };
}

/** Los datos de la escena de `escenaAcuity`: cuatro alumnas de Acuity (plan, T9 paso 1). */
export const ESCENA = {
  corte: '2026-12-30',
  ahora: studioInstant('2026-12-29', '22:00'),
  /** Hasta dónde el reloj ya creó clases: la reserva del 12 de enero cae después (caso 3). */
  clasesHasta: '2027-01-08',
  /** La clase de A-1, con un solo lugar libre (tres de los cuatro reformers en uso ya están reservados). */
  claseLlena: { fecha: '2027-01-04', hora: '08:00' },
} as const;

const reservaEscena = (id: string, correo: string, nombre: string, fecha: string, hora: string, codigo: string, extra: Partial<ReservaAcuity> = {}): ReservaAcuity => ({
  idAcuity: id, correo, nombre, apellido: 'Prueba', telefono: '', fecha, hora, tipo: 'Reformer grupal', coach: 'Gaby',
  codigo, pagada: false, pagadoEnLineaCents: 0, reservadaEl: `2026-12-2${id.slice(-1)}T10:00:00-05:00`, cancelada: false, fila: 2, ...extra,
});

/**
 * Los datos de Acuity de la escena:
 * - `nueva@ejemplo.mx` (no existe en LÜMA): `P-1` de 8 clases con R = 5 y dos reservas en enero, A-1 (4 de enero, 8:00)
 *   y A-2 (12 de enero, 18:00, después de `clases_hasta`). Se le dan 7 clases.
 * - `eva@ejemplo.mx` (ya existe en LÜMA, con otro nombre y otro celular): `P-2` Ilimitado y A-3 (5 de enero, 8:00).
 * - `sinclase@ejemplo.mx`: `P-3` de 8 clases con R = 3 y A-4 a las 7:00 del 6 de enero, una hora que el horario no tiene.
 * - `suelta@ejemplo.mx`: A-5 sin código, pagada en línea (7 de enero, 18:00): nace `suelta:A-5`.
 */
export function datosDeEscena(): DatosAcuity {
  return datosDePrueba({
    clientas: [
      { correo: 'nueva@ejemplo.mx', nombre: 'Nora', apellido: 'Nueva', telefono: '998 111 2222', fila: 2 },
      { correo: 'eva@ejemplo.mx', nombre: 'Evita', apellido: 'Otra', telefono: '998 555 0000', fila: 3 },
      { correo: 'sinclase@ejemplo.mx', nombre: 'Sara', apellido: 'Sinclase', telefono: '998 333 4444', fila: 4 },
      { correo: 'suelta@ejemplo.mx', nombre: 'Susi', apellido: 'Suelta', telefono: '998 666 7777', fila: 5 },
    ],
    paquetes: [
      { codigo: 'P-1', correo: 'nueva@ejemplo.mx', nombreDeQuien: 'Nora Nueva', producto: '8 clases', restantes: 5, venceEl: '2027-01-31', compradoEl: '2026-12-01', tipos: ['Reformer grupal'], fila: 2 },
      { codigo: 'P-2', correo: 'eva@ejemplo.mx', nombreDeQuien: 'Evita Otra', producto: 'Ilimitado', restantes: 'ilimitado', venceEl: '2027-01-29', compradoEl: '2026-12-30', tipos: ['Reformer grupal'], fila: 3 },
      { codigo: 'P-3', correo: 'sinclase@ejemplo.mx', nombreDeQuien: 'Sara Sinclase', producto: '8 clases', restantes: 3, venceEl: '2027-01-20', compradoEl: '2026-12-10', tipos: ['Reformer grupal'], fila: 4 },
    ],
    reservas: [
      reservaEscena('A-1', 'nueva@ejemplo.mx', 'Nora', '2027-01-04', '08:00', 'P-1'),
      reservaEscena('A-2', 'nueva@ejemplo.mx', 'Nora', '2027-01-12', '18:00', 'P-1'),
      reservaEscena('A-3', 'eva@ejemplo.mx', 'Evita', '2027-01-05', '08:00', 'P-2'),
      reservaEscena('A-4', 'sinclase@ejemplo.mx', 'Sara', '2027-01-06', '07:00', 'P-3'),
      reservaEscena('A-5', 'suelta@ejemplo.mx', 'Susi', '2027-01-07', '18:00', '', { pagada: true, pagadoEnLineaCents: 25000 }),
    ],
    mapa: [
      { producto: '8 clases', tipoLuma: '8', nombreEnLuma: '', motivo: '' },
      { producto: 'Ilimitado', tipoLuma: 'ilimitado', nombreEnLuma: '', motivo: '' },
    ],
  });
}

export type Escena = { studio: Studio; eva: string; llenas: string[]; claseLlenaId: string };

/**
 * La base de la escena de T9: el estudio de prueba con 4 reformers en uso (el quinto fuera de uso), los tipos `8` y
 * `suelta` además de los de siempre, un horario de dos turnos (8:00 y 18:00, todos los días), clases creadas hasta
 * `ESCENA.clasesHasta`, la cuenta de Eva (`eva@ejemplo.mx`, «Eva Existente», +52 998 000 1111) y tres alumnas de LÜMA
 * que ya tienen lugar en la clase de A-1, que queda con uno solo libre.
 */
export async function escenaAcuity(db: Db): Promise<Escena> {
  const studio = await makeStudio(db);
  await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, studio.reformers[4].id));
  await db.insert(packageType).values([
    { key: '8', name: '8 clases', priceCents: 150000, classes: 8, validityDays: 30, sortOrder: 5 },
    { key: 'suelta', name: 'Clase suelta', priceCents: 25000, classes: 1, validityDays: 30, sortOrder: 6 },
  ]);
  await makeSlots(
    db,
    [0, 1, 2, 3, 4, 5, 6].flatMap((weekday) => [
      { weekday, startTime: '08:00', coachId: studio.coachId },
      { weekday, startTime: '18:00', coachId: studio.coachId },
    ]),
  );
  await generateSessions(db, ESCENA.ahora, { hasta: ESCENA.clasesHasta });
  await writeState(db, 'reservas.clases_hasta', ESCENA.clasesHasta);

  const eva = idDeAlumna();
  await db.insert(student).values({ id: eva, name: 'Eva', lastName: 'Existente', email: 'eva@ejemplo.mx', phone: '+52 998 000 1111' });

  const [cl] = await db
    .select({ id: classSession.id })
    .from(classSession)
    .where(eq(classSession.startsAt, studioInstant(ESCENA.claseLlena.fecha, ESCENA.claseLlena.hora)));
  const llenas: string[] = [];
  for (let i = 1; i <= 3; i++) {
    const id = idDeAlumna();
    await db.insert(student).values({ id, name: `Llena ${i}`, email: `llena${i}@ejemplo.mx` });
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, ESCENA.ahora);
    await book(db, SISTEMA, { studentId: id, classId: cl.id }, ESCENA.ahora);
    llenas.push(id);
  }
  return { studio, eva, llenas, claseLlenaId: cl.id };
}

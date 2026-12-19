import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { escribirCsv } from '@/lib/acuity/csv';
import { ARCHIVOS, ENCABEZADOS, type Archivo, type DatosAcuity } from '@/lib/acuity/formato';
import type { ClaseFoto, FotoBase } from '@/lib/acuity/foto';
import type { TipoLuma } from '@/lib/acuity/paquetes';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { studioInstant } from '@/lib/booking/time';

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
    codigosImportados: new Map(),
    idsImportados: new Map(),
    ...parcial,
  };
}

/**
 * pnpm acuity:comparar --antes <carpeta> --despues <carpeta> --corte <AAAA-MM-DD> [--ahora <ISO>]
 *
 * Compara el export del corte con uno posterior (spec §10.3; plan, T6 y T10) y escribe `diferencias-<hora>.csv` en
 * `--despues`, con lo que hay que hacer en el panel dicho en palabras. `--ahora` es la hora en que se va a seguir la
 * lista (sin él, la de este momento). De la base solo lee, en solo lectura, los tipos de paquete y las reglas del estudio
 * (no las de arranque): el tope del Ilimitado por día y las horas para cancelar que valen en `--ahora`.
 */
import './_env';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { asc } from 'drizzle-orm';
import { closeDb, db } from '@/db';
import { packageType } from '@/db/schema';
import { compararExports, type TipoDiferencia } from '@/lib/acuity/comparar';
import { escribirCsv } from '@/lib/acuity/csv';
import { ErrorAcuity } from '@/lib/acuity/errores';
import { leerDatos } from '@/lib/acuity/formato';
import { ACUITY_DESCUENTA_AL_RESERVAR, type TipoLuma } from '@/lib/acuity/paquetes';
import { assertFueraDelRepo } from '@/lib/acuity/rutas';
import { cancelarHorasEn } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { laHora, studioDate, studioTime } from '@/lib/booking/time';
import { diaDeMes } from '@/lib/fechas-es';
import { elCorte, exigir, marcaDeHora, salirConError } from './acuity-comun';

const USO =
  'Uso: pnpm acuity:comparar --antes <carpeta del export del corte> --despues <carpeta del export nuevo> --corte 2026-12-30 ' +
  '[--ahora 2026-12-30T08:00:00-05:00 (cuándo se seguirá la lista; sin él, ahora)]';

const NOMBRE_DEL_TIPO: Record<TipoDiferencia, string> = {
  paquete_nuevo: 'Paquete nuevo',
  paquete_cambia_de_duena: 'El paquete cambió de dueña',
  reserva_cancelada: 'Reserva cancelada',
  reserva_movida: 'Reserva movida',
  reserva_nueva: 'Reserva nueva',
  reserva_revisar: 'Reserva por revisar',
  vencimiento: 'Cambió el vencimiento',
  restantes: 'Cambiaron las clases',
  paquete_quitado: 'Paquete quitado',
};

async function main() {
  const { values } = parseArgs({
    options: {
      antes: { type: 'string' },
      despues: { type: 'string' },
      corte: { type: 'string' },
      ahora: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(USO);
    return;
  }

  try {
    exigir(values, ['antes', 'despues', 'corte'], USO);
    const corte = elCorte(values.corte!);
    const ahoraDada = values.ahora?.trim();
    const ahora = ahoraDada ? new Date(ahoraDada) : new Date();
    if (Number.isNaN(ahora.getTime())) throw new ErrorAcuity([`--ahora no es una hora válida (${ahoraDada}); escríbela como 2026-12-30T08:00:00-05:00.`]);
    const antesDir = assertFueraDelRepo(values.antes!.trim());
    const despuesDir = assertFueraDelRepo(values.despues!.trim());
    const [antes, despues] = await Promise.all([leerDatos(antesDir), leerDatos(despuesDir)]);

    // Lo único que se lee de la base, en solo lectura: los tipos de paquete del estudio y sus reglas.
    const { tipos, ilimitadoPorDia, cancelarHoras } = await db.transaction(
      async (tx) => {
        const tipos: TipoLuma[] = await tx
          .select({ id: packageType.id, key: packageType.key, name: packageType.name, classes: packageType.classes, validityDays: packageType.validityDays, isTrial: packageType.isTrial })
          .from(packageType)
          .orderBy(asc(packageType.sortOrder), asc(packageType.key));
        const reglas = await getBookingRules(tx);
        return { tipos, ilimitadoPorDia: reglas.ilimitadoPorDia, cancelarHoras: cancelarHorasEn(reglas, ahora) };
      },
      { accessMode: 'read only' },
    );

    console.log(`Lista para seguir el ${diaDeMes(studioDate(ahora))} a ${laHora(studioTime(ahora))} (hora de Cancún); cancelar sin perder la clase: hasta ${cancelarHoras} h antes.`);
    const c = compararExports(antes, despues, corte, tipos, { ahora, cancelarHoras, ilimitadoPorDia, descuentaAlReservar: ACUITY_DESCUENTA_AL_RESERVAR });
    const csv = escribirCsv(
      ['que_paso', 'correo', 'codigo', 'id_acuity', 'antes', 'despues', 'que_hacer', 'donde'],
      c.diferencias.map((d) => ({
        que_paso: NOMBRE_DEL_TIPO[d.tipo], correo: d.correo, codigo: d.codigo ?? '', id_acuity: d.idAcuity ?? '',
        antes: d.antes, despues: d.despues, que_hacer: d.queHacer, donde: d.acciones.length > 0 ? 'En el panel' : 'A mano',
      })),
    );
    const archivo = path.join(despuesDir, `diferencias-${marcaDeHora(new Date())}.csv`);
    await writeFile(archivo, csv, 'utf8');

    const n = c.diferencias.length;
    console.log(n === 0 ? 'Sin diferencias: no hay nada que corregir en el panel.' : `${n} ${n === 1 ? 'diferencia' : 'diferencias'}: ${archivo}`);
    if (c.pendientes.length > 0) {
      console.log(`El export de después tiene ${c.pendientes.length} pendientes (no frenan la comparación):`);
      for (const p of c.pendientes) console.log(`- ${p.clave}: ${p.detalle}`);
    }
    for (const a of c.avisos) console.log(`Aviso: ${a}`);
  } finally {
    await closeDb();
  }
}

main().catch(salirConError);

/**
 * pnpm acuity:seco --datos <carpeta> --corte <AAAA-MM-DD> [--export-hora <ISO>]
 *
 * El seco (spec §10.1; plan, T10): lee los cinco archivos de `--datos` y la base **solo con `select`**, dentro de una
 * transacción de solo lectura, arma el plan y escribe el informe en `<datos>/informe-<hora>/` (resumen.md, las listas y
 * plan.json). No escribe nada en la base. Imprime la ruta del informe, los conteos y el código del plan (`hash`), que
 * pide `acuity:aplicar`.
 */
import './_env';
import { parseArgs } from 'node:util';
import { closeDb, db } from '@/db';
import { ultimaFecha } from '@/lib/acuity/aplicar';
import { ErrorAcuity } from '@/lib/acuity/errores';
import { leerDatos } from '@/lib/acuity/formato';
import { fotoDeLaBase } from '@/lib/acuity/foto';
import { escribirInforme } from '@/lib/acuity/informe';
import { ACUITY_DESCUENTA_AL_RESERVAR } from '@/lib/acuity/paquetes';
import { comoResolverPendientes } from '@/lib/acuity/pendientes';
import { armarPlan, celularesDeLosDatos, correosDeLosDatos } from '@/lib/acuity/plan';
import { assertFueraDelRepo } from '@/lib/acuity/rutas';
import { conteosEnPalabras, elCorte, exigir, laBase, laHoraConZona, salirConError } from './acuity-comun';

const USO = 'Uso: pnpm acuity:seco --datos <carpeta> --corte 2026-12-30 [--export-hora 2026-12-29T22:00:00-05:00]';

async function main() {
  const { values } = parseArgs({
    options: {
      datos: { type: 'string' },
      corte: { type: 'string' },
      'export-hora': { type: 'string' }, // solo si los archivos no la traen (paquetes.csv y reservas.csv sin filas)
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(USO);
    return;
  }

  try {
    exigir(values, ['datos', 'corte'], USO);
    const corte = elCorte(values.corte!);
    // La hora del export viene en los archivos (R1); --export-hora solo la pone si no viene, y no puede contradecirla.
    const dada = values['export-hora']?.trim() ? laHoraConZona(values['export-hora'], 'export-hora', '2026-12-29T22:00:00-05:00') : null;
    const carpeta = assertFueraDelRepo(values.datos!.trim());
    const datos = await leerDatos(carpeta);

    if (dada && datos.exportadoEl && dada !== datos.exportadoEl) {
      throw new ErrorAcuity([`Los archivos dicen que el export es del ${datos.exportadoEl} y --export-hora dice ${dada}: quita --export-hora.`]);
    }
    const exportHora = datos.exportadoEl ?? dada;

    const ahora = new Date();
    const correos = correosDeLosDatos(datos);
    const hasta = ultimaFecha(datos, corte); // el mismo `hasta` que usa aplicar
    const foto = await db.transaction((tx) => fotoDeLaBase(tx, correos, corte, hasta, ahora, celularesDeLosDatos(datos)), { accessMode: 'read only' });
    const plan = armarPlan(datos, foto, { corte, exportHora, descuentaAlReservar: ACUITY_DESCUENTA_AL_RESERVAR });
    const informe = await escribirInforme(carpeta, plan, { datos, ahora });

    console.log(`Seco listo (no se escribió nada en la base ${laBase().nombre}).`);
    console.log(`Informe: ${informe}`);
    console.log(conteosEnPalabras(plan.conteos).join('\n'));
    const n = plan.pendientes.length;
    if (n > 0) console.log(`Pendientes: ${n}. ${comoResolverPendientes(plan.pendientes).replace(/^r/, 'R')}.`);
    else console.log('Pendientes: ninguno.');
    console.log(`Código del plan: ${plan.hash}`);
  } finally {
    await closeDb();
  }
}

main().catch(salirConError);

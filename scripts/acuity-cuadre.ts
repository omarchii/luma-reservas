/**
 * pnpm acuity:cuadre --corrida <id>
 *
 * El cuadre suelto de una corrida (spec §10.3; plan, T10), en una transacción de solo lectura. Vale **antes de abrir**:
 * después, lo que hagan las alumnas cambia los saldos y las reservas (R24). Imprime «Cuadra.» o la lista de fallas y,
 * después, los datos que no son falla (los avisos del reloj).
 */
import './_env';
import { parseArgs } from 'node:util';
import { closeDb, db } from '@/db';
import { cuadrar } from '@/lib/acuity/cuadre';
import { ErrorAcuity } from '@/lib/acuity/errores';
import { exigir, renglonesDelCuadre, salirConError } from './acuity-comun';

const USO = 'Uso: pnpm acuity:cuadre --corrida <id de la corrida que dio acuity:aplicar>';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function main() {
  const { values } = parseArgs({
    options: {
      corrida: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(USO);
    return;
  }

  try {
    exigir(values, ['corrida'], USO);
    const id = values.corrida!.trim();
    if (!UUID.test(id)) throw new ErrorAcuity([`«${id}» no es el id de una corrida (se ve así: 3f2a…-…; está en aplicado-<hora>.md).`]);
    const datos: string[] = []; // los avisos del reloj: se enseñan, pero no son falla
    const fallas = await db.transaction((tx) => cuadrar(tx, id, undefined, { datos }), { accessMode: 'read only' });
    const { cuadra, renglones } = renglonesDelCuadre(fallas, datos);
    if (!cuadra) throw new ErrorAcuity(renglones);
    console.log(renglones.join('\n'));
  } finally {
    await closeDb();
  }
}

main().catch(salirConError);

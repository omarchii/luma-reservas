/**
 * pnpm acuity:aplicar --datos <carpeta> --corte <AAAA-MM-DD> --plan <código del plan> [--produccion]
 *
 * La corrida real (spec §10.2 y §12; plan, T10 y apéndice R, R15): toma el `plan.json` del informe más reciente de
 * `--datos` con ese código, y lo aplica en una sola transacción (`aplicarPlan`), que cuadra antes de confirmar. Al
 * terminar escribe `aplicado-<hora>.md`, junto a ese `plan.json`, con el resultado y la lista de recepción.
 *
 * Si la base no es local (por su host, o porque se corre con `USAR_URL_PUBLICA=1`), se niega sin `--produccion`, y con
 * él pide escribir SI antes de tocar nada. Esa revisión va antes de abrir cualquier conexión.
 */
import './_env';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { closeDb, db } from '@/db';
import { aplicarPlan, type ResultadoAplicar } from '@/lib/acuity/aplicar';
import { ErrorAcuity } from '@/lib/acuity/errores';
import { leerDatos, type DatosAcuity } from '@/lib/acuity/formato';
import { leerPlan, NOMBRE_DEL_MOTIVO, queHacer } from '@/lib/acuity/informe';
import { comoResolverPendientes } from '@/lib/acuity/pendientes';
import type { Plan } from '@/lib/acuity/plan';
import { assertFueraDelRepo } from '@/lib/acuity/rutas';
import { dayLabelShort, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { diaDeMes } from '@/lib/fechas-es';
import { conteosEnPalabras, elCorte, exigir, laBase, marcaDeHora, salirConError } from './acuity-comun';

const USO = 'Uso: pnpm acuity:aplicar --datos <carpeta> --corte 2026-12-30 --plan <código del plan que dio el seco> [--produccion]';
const NO_ES_LOCAL = 'La base no es local: agrega --produccion si de verdad es la de producción.';

/** El `plan.json` más reciente de `<carpeta>/informe-*` con ese código (comprobado con `leerPlan`), y su carpeta. */
async function buscarPlan(carpeta: string, hash: string): Promise<{ plan: Plan; dir: string }> {
  let nombres: string[];
  try {
    nombres = (await readdir(carpeta, { withFileTypes: true })).filter((e) => e.isDirectory() && e.name.startsWith('informe-')).map((e) => e.name);
  } catch {
    throw new ErrorAcuity([`No se pudo leer la carpeta ${carpeta}.`]);
  }
  const candidatos: { dir: string; cuando: number }[] = [];
  for (const nombre of nombres) {
    const dir = path.join(carpeta, nombre);
    try {
      const archivo = path.join(dir, 'plan.json');
      const { hash: suyo } = JSON.parse(await readFile(archivo, 'utf8')) as { hash?: unknown };
      if (suyo === hash) candidatos.push({ dir, cuando: (await stat(archivo)).mtimeMs });
    } catch {
      // Un informe sin plan.json, o que no se puede leer, no es el que se busca.
    }
  }
  if (candidatos.length === 0) throw new ErrorAcuity([`No hay ningún informe con el plan ${hash} en ${carpeta}: corre primero acuity:seco y copia el código que imprime.`]);
  candidatos.sort((a, b) => b.cuando - a.cuando || (a.dir < b.dir ? 1 : -1));
  const { dir } = candidatos[0];
  return { plan: await leerPlan(dir), dir }; // leerPlan vuelve a comprobar que el código cuadra con el contenido
}

/** Pide escribir SI por la consola. */
async function confirmar(pregunta: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(pregunta)).trim() === 'SI';
  } finally {
    rl.close();
  }
}

const celda = (s: string | number) => String(s).replaceAll('|', '/').replaceAll('\n', ' ');

/** `aplicado-<hora>.md`: el resultado de la corrida y la lista de recepción (las reservas que no entraron). */
function aplicadoMd(plan: Plan, datos: DatosAcuity, r: ResultadoAplicar, base: string, ahora: Date): string {
  const alumnas = new Map(plan.alumnas.map((a) => [a.correo, a]));
  const citas = new Map(datos.reservas.map((x) => [x.idAcuity, x]));
  const persona = (correo: string, id: string) => {
    const a = alumnas.get(correo);
    if (a) return { nombre: `${a.nombre} ${a.apellido}`.trim(), telefono: a.telefono ?? '' };
    const c = citas.get(id);
    return { nombre: c ? `${c.nombre} ${c.apellido}`.trim() : '', telefono: c?.telefono.trim() ?? '' };
  };
  const noEntraron = plan.reservas
    .filter((x) => !x.entra)
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.hora < b.hora ? -1 : a.hora > b.hora ? 1 : a.correo < b.correo ? -1 : 1));

  const l = [
    `# Importación de Acuity aplicada: corte del ${diaDeMes(plan.corte)}`,
    '',
    `Se aplicó el ${diaDeMes(studioDate(ahora))} a las ${timeLabel(studioTime(ahora))} (hora de Cancún) en la base ${base}, y cuadró antes de confirmarse.`,
    '',
    `- Corrida: \`${r.runId}\` (para \`pnpm acuity:cuadre --corrida ${r.runId}\`, que vale antes de abrir)`,
    `- Código del plan: \`${plan.hash}\``,
    `- Alumnas nuevas: ${r.creadas}`,
    `- Alumnas que ya tenían cuenta: ${r.existentes}`,
    `- Paquetes dados: ${r.paquetes}`,
    `- Reservas que entraron: ${r.entraron}`,
    `- Reservas que no entraron: ${r.noEntraron}`,
    '',
    '## Lista de recepción',
    '',
  ];
  if (noEntraron.length === 0) l.push('Todas las reservas entraron: no hay a quién llamar.');
  else {
    l.push('| Correo | Nombre | Celular | Día | Hora en Acuity | Por qué no entró | Qué hacer |', '|---|---|---|---|---|---|---|');
    for (const x of noEntraron) {
      const p = persona(x.correo, x.idAcuity);
      l.push(
        `| ${[x.correo, p.nombre, p.telefono, `${dayLabelShort(x.fecha)} ${x.fecha.slice(0, 4)}`, timeLabel(x.hora), x.motivo ? NOMBRE_DEL_MOTIVO[x.motivo] : '', queHacer(x, plan)].map(celda).join(' | ')} |`,
      );
    }
  }
  return `${l.join('\n')}\n`;
}

async function main() {
  const { values } = parseArgs({
    options: {
      datos: { type: 'string' },
      corte: { type: 'string' },
      plan: { type: 'string' },
      produccion: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(USO);
    return;
  }

  try {
    exigir(values, ['datos', 'corte', 'plan'], USO);
    // Antes de leer nada y de abrir conexión: ¿es la base local?
    const base = laBase();
    if (!base.local && !values.produccion) throw new ErrorAcuity([NO_ES_LOCAL]);

    const corte = elCorte(values.corte!);
    const hash = values.plan!.trim();
    const carpeta = assertFueraDelRepo(values.datos!.trim());
    const { plan, dir } = await buscarPlan(carpeta, hash);
    if (plan.corte !== corte) throw new ErrorAcuity([`El plan ${hash} es del corte ${plan.corte}, no del ${corte}.`]);
    if (plan.pendientes.length > 0) {
      const n = plan.pendientes.length;
      throw new ErrorAcuity([`El plan tiene ${n} ${n === 1 ? 'pendiente' : 'pendientes'}: ${comoResolverPendientes(plan.pendientes)}.`]);
    }
    const datos = await leerDatos(carpeta);

    if (!base.local) {
      console.log(`Plan: ${plan.hash}`);
      console.log(`Informe: ${dir}`);
      console.log(conteosEnPalabras(plan.conteos).join('\n'));
      console.log(`Base: ${base.nombre}`);
      if (!(await confirmar('Esto escribe en esa base. Escribe SI para aplicar: '))) {
        throw new ErrorAcuity(['No se aplicó nada.']);
      }
    }

    const ahora = new Date();
    const r = await aplicarPlan(db, datos, { corte, exportHora: plan.exportHora, planHash: plan.hash, planSeco: plan, carpeta }, ahora);
    // Ya está confirmada en la base: de aquí en adelante, ningún error puede dar a entender que no entró.
    console.log(`Listo: se aplicó y cuadró. Corrida ${r.runId}.`);
    console.log(`${r.creadas} alumnas nuevas, ${r.existentes} con cuenta, ${r.paquetes} paquetes, ${r.entraron} reservas entraron y ${r.noEntraron} no.`);
    const archivo = path.join(dir, `aplicado-${marcaDeHora(ahora)}.md`);
    try {
      await writeFile(archivo, aplicadoMd(plan, datos, r, base.nombre, ahora), 'utf8');
    } catch (e) {
      throw new ErrorAcuity([
        `La corrida SÍ entró y cuadró (corrida ${r.runId}): no la vuelvas a correr.`,
        `Lo que falló es escribir ${archivo} (${e instanceof Error ? e.message : String(e)}).`,
        'La lista de recepción es la de reservas-no-entran.csv del mismo informe.',
      ]);
    }
    console.log(`Resultado y lista de recepción: ${archivo}`);
  } finally {
    await closeDb();
  }
}

main().catch(salirConError);

/**
 * pnpm acuity:sacar --carpeta <ruta> --corte <AAAA-MM-DD> [--hasta <AAAA-MM-DD>] --tipos-grupo "<tipo>|<tipo>"
 *                   [--ilimitados "<producto>|<producto>"] [--help]
 *
 * Camino A (spec §4): saca los datos de Acuity por su API, solo lectura (GET), y escribe clientas.csv, paquetes.csv,
 * reservas.csv, avisos.txt y crudo/ (las respuestas tal cual) en una carpeta FUERA del repo. Las llaves van en la
 * consola (ACUITY_USER_ID, ACUITY_API_KEY), nunca en un .env del repo: por eso este script no carga scripts/_env.ts.
 * Sin --hasta, el último día es el corte más 365 días (R1).
 */
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { escribirCsv } from '@/lib/acuity/csv';
import { crearClienteAcuity, hastaPorOmision, instanteDeCancun, sacarDelApi } from '@/lib/acuity/desde-api';
import { ErrorAcuity } from '@/lib/acuity/errores';
import { ARCHIVOS, ENCABEZADOS } from '@/lib/acuity/formato';
import { assertFueraDelRepo } from '@/lib/acuity/rutas';
import { isRealDate } from '@/lib/booking/time';

const USO =
  'Uso: pnpm acuity:sacar --carpeta <carpeta nueva, fuera del repo> --corte 2026-12-30 [--hasta 2027-12-30 (sin él, el corte más 365 días)] ' +
  '--tipos-grupo "<tipo de clase de grupo>|<otro>" [--ilimitados "<producto ilimitado>|<otro>"]. ' +
  'Las llaves van en la consola: ACUITY_USER_ID y ACUITY_API_KEY.';

/** Un día real escrito AAAA-MM-DD (como `elCorte` de acuity-comun, que este comando no carga: no lee la base). */
function elDia(valor: string, opcion: string): string {
  const v = valor.trim();
  if (!isRealDate(v)) throw new ErrorAcuity([`--${opcion} debe ser un día como 2026-12-30 (llegó «${v}»).`]);
  return v;
}

const separar = (v: string | undefined) => (v ?? '').split('|').map((s) => s.trim()).filter(Boolean);

async function main() {
  const { values } = parseArgs({
    options: {
      carpeta: { type: 'string' },
      corte: { type: 'string' },
      hasta: { type: 'string' },
      'tipos-grupo': { type: 'string' },
      ilimitados: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(USO);
    return;
  }
  const faltan = (['carpeta', 'corte', 'tipos-grupo'] as const).filter((k) => !values[k]?.trim());
  if (faltan.length > 0) throw new ErrorAcuity([...faltan.map((k) => `Falta --${k}.`), USO]);
  // Los días, antes de las llaves y de tocar nada (el API exige un día real; R1).
  const corte = elDia(values.corte!, 'corte');
  const hasta = values.hasta?.trim() ? elDia(values.hasta, 'hasta') : hastaPorOmision(corte);
  if (hasta < corte) throw new ErrorAcuity([`--hasta (${hasta}) no puede ser antes del corte (${corte}).`]);
  const carpeta = assertFueraDelRepo(values.carpeta!);
  const userId = process.env.ACUITY_USER_ID;
  const apiKey = process.env.ACUITY_API_KEY;
  if (!userId || !apiKey) throw new ErrorAcuity(['Faltan ACUITY_USER_ID y ACUITY_API_KEY en la consola.']);

  const destinos = [ARCHIVOS.clientas, ARCHIVOS.paquetes, ARCHIVOS.reservas, 'avisos.txt', 'crudo'];
  const yaHay = destinos.filter((f) => existsSync(path.join(carpeta, f)));
  if (yaHay.length > 0) throw new ErrorAcuity(yaHay.map((f) => `Ya existe ${f} en ${carpeta}: usa una carpeta nueva.`));

  const exportadoEl = instanteDeCancun(new Date());
  const r = await sacarDelApi(crearClienteAcuity({ userId, apiKey }), corte, hasta, {
    tiposGrupo: separar(values['tipos-grupo']),
    exportadoEl,
    ilimitados: separar(values.ilimitados),
  });

  await mkdir(path.join(carpeta, 'crudo'), { recursive: true });
  await writeFile(path.join(carpeta, ARCHIVOS.clientas), escribirCsv([...ENCABEZADOS.clientas], r.clientas));
  await writeFile(path.join(carpeta, ARCHIVOS.paquetes), escribirCsv([...ENCABEZADOS.paquetes], r.paquetes));
  await writeFile(path.join(carpeta, ARCHIVOS.reservas), escribirCsv([...ENCABEZADOS.reservas], r.reservas));
  await writeFile(path.join(carpeta, 'avisos.txt'), r.avisos.length > 0 ? `${r.avisos.join('\n')}\n` : '');
  for (const [nombre, json] of Object.entries(r.crudo)) {
    await writeFile(path.join(carpeta, 'crudo', `${nombre}.json`), JSON.stringify(json, null, 2));
  }
  console.log(
    `Listo (${corte} a ${hasta}, export ${exportadoEl}): ${r.clientas.length} clientas, ${r.paquetes.length} códigos, ` +
      `${r.reservas.length} citas, ${r.avisos.length} avisos. Carpeta: ${carpeta}`,
  );
}

main().catch((e) => {
  if (e instanceof ErrorAcuity) console.error(e.lista.join('\n'));
  else console.error(e);
  process.exit(1);
});

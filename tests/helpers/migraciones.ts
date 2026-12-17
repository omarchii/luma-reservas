import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/** La carpeta de las migraciones de verdad. */
export const CARPETA_MIGRACIONES = path.join(process.cwd(), 'drizzle');
type Journal = { entries: { idx: number; tag: string; when: number }[] } & Record<string, unknown>;

/**
 * Una carpeta temporal con las migraciones de antes de la que termina en `_<nombre>` (por nombre, no por número): la base
 * queda como estaba antes de ella. El migrador de Drizzle corre todas las del `_journal.json` más nuevas que la última
 * aplicada; con la carpeta de verdad, después, solo corre esa (y las que vengan detrás). Quien la pide la borra.
 */
export function carpetaAntesDe(nombre: string): string {
  const journal = JSON.parse(readFileSync(path.join(CARPETA_MIGRACIONES, 'meta', '_journal.json'), 'utf-8')) as Journal;
  const hasta = journal.entries.findIndex((e) => e.tag.endsWith(`_${nombre}`));
  if (hasta < 1) throw new Error(`No encontré la migración ${nombre} en drizzle/meta/_journal.json`);
  const dir = mkdtempSync(path.join(tmpdir(), `luma-antes-${nombre}-`));
  mkdirSync(path.join(dir, 'meta'));
  const antes = journal.entries.slice(0, hasta);
  writeFileSync(path.join(dir, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries: antes }));
  for (const e of antes) copyFileSync(path.join(CARPETA_MIGRACIONES, `${e.tag}.sql`), path.join(dir, `${e.tag}.sql`));
  return dir;
}

/** Cuántas migraciones trae `drizzle/meta/_journal.json`: las pruebas que cuentan las aplicadas no se atan a un número. */
export function migracionesDelDiario(): number {
  const journal = JSON.parse(readFileSync(path.join(CARPETA_MIGRACIONES, 'meta', '_journal.json'), 'utf-8')) as Journal;
  return journal.entries.length;
}

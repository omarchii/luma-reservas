import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { existeElMuestrario } from '@/lib/panel/muestrario';

describe('el muestrario de las piezas', () => {
  it('solo existe en las pruebas de navegador y nunca en producción', () => {
    expect(existeElMuestrario({ E2E: '1', NODE_ENV: 'development' })).toBe(true);
    expect(existeElMuestrario({ E2E: '1', NODE_ENV: 'production' })).toBe(false);
    expect(existeElMuestrario({ NODE_ENV: 'development' })).toBe(false);
    expect(existeElMuestrario({ E2E: 'true', NODE_ENV: 'test' })).toBe(false);
  });

  // Next pinta el layout y la página a la vez: la puerta del layout no basta.
  it('cada página del muestrario, y su layout, pasa por la puerta', () => {
    const dir = join(__dirname, '..', 'src', 'app', 'panel', 'muestrario');
    const archivos = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /(^|[\\/])(page|layout)\.tsx$/.test(f));
    expect(archivos.length).toBeGreaterThanOrEqual(2);
    const sinPuerta = archivos.filter((f) => !readFileSync(join(dir, f), 'utf8').includes('await puertaDelMuestrario();'));
    expect(sinPuerta).toEqual([]);
  });
});

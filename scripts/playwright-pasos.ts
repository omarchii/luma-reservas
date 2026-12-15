import fs from 'node:fs';
import path from 'node:path';
import type { Reporter, TestCase, TestResult, TestStep } from '@playwright/test/reporter';

/**
 * Los pasos de cada intento que falla o que se reintenta, en un archivo de texto: para saber en qué paso se quedó una
 * prueba que falla en la CI por «Test timeout», sin grabar trazas (que cuestan en cada prueba, pasen o no). Playwright ya
 * lleva la cuenta de los pasos (clics, expect, esperas, fixtures, test.step) para los informes; aquí solo se escriben los
 * de un intento que no pasó a la primera. Donde se quedó: el paso más adentro con ✘ («Test timeout» en un tope de tiempo) o
 * «SIN TERMINAR».
 *
 * Queda en <outputDir>/pasos/<prueba>-intento<n>.txt (test-results/pasos en la CI). La CI lo sube cifrado junto con el
 * error-context.md (scripts/trazas-empacar.sh) y se baja con pnpm trazas <id de corrida>. No cuesta nada en una corrida sin fallas.
 */
export default class Pasos implements Reporter {
  onTestEnd(test: TestCase, result: TestResult) {
    const fallo = result.status !== 'passed' && result.status !== 'skipped';
    if (!fallo && result.retry === 0) return;
    const proyecto = test.parent.project();
    if (!proyecto) return;
    const inicio = result.startTime.getTime();
    const sinColor = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');
    const donde = (s: TestStep) => (s.location ? ` (${path.relative(proyecto.testDir, s.location.file).replace(/\\/g, '/')}:${s.location.line})` : '');
    const renglones = [
      `${test.titlePath().filter(Boolean).join(' › ')}`,
      `${path.relative(proyecto.testDir, test.location.file).replace(/\\/g, '/')}:${test.location.line} · proyecto ${proyecto.name} · intento ${result.retry + 1} · ${result.status} · ${(result.duration / 1000).toFixed(1)} s`,
      ...result.errors.map((e) => sinColor(e.message ?? e.value ?? '').replace(/^(?!Error)/, 'Error: ').split('\n').slice(0, 6).join('\n  ')),
      '',
      'Pasos (segundos desde el inicio del intento · lo que tardó):',
    ];
    const pasos = (lista: TestStep[], nivel: number) => {
      for (const s of lista) {
        const desde = ((s.startTime.getTime() - inicio) / 1000).toFixed(2).padStart(7);
        const tardo = s.duration < 0 ? 'SIN TERMINAR' : `${(s.duration / 1000).toFixed(2)} s`;
        renglones.push(`${desde}  ${'  '.repeat(nivel)}${s.title} [${s.category}] · ${tardo}${donde(s)}`);
        if (s.error) renglones.push(`         ${'  '.repeat(nivel)}✘ ${sinColor(s.error.message ?? '').split('\n')[0].replace(/^Error: /, '')}`);
        pasos(s.steps, nivel + 1);
      }
    };
    pasos(result.steps, 0);
    const nombre = `${path.basename(test.location.file).replace(/\.ts$/, '')}-${test.location.line}-${proyecto.name}-${test.title}`
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9-]+/g, '-')
      .slice(0, 110) + `-${(test.id.split('-')[1] ?? test.id).slice(0, 8)}`; // el id es «<hash del archivo>-<hash de la prueba>»: la segunda parte distingue las del mismo renglón (las de un for)
    const carpeta = path.join(proyecto.outputDir, 'pasos');
    fs.mkdirSync(carpeta, { recursive: true });
    fs.writeFileSync(path.join(carpeta, `${nombre}-intento${result.retry + 1}.txt`), renglones.join('\n') + '\n');
  }

  printsToStdio() {
    return false;
  }
}

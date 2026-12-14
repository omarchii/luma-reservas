import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserEnv } from '@/components/alumna/avisos/push-cliente';
import { INSTALADA_MQ, estaInstalada } from '@/lib/alumna/instalada';

afterEach(() => vi.unstubAllGlobals());

/** Una ventana y un navegador de mentira: qué consultas valen y si iPhone dice `standalone`. */
const aparato = (consultas: string[], standalone?: boolean) => {
  vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: consultas.includes(q) }) });
  vi.stubGlobal('navigator', { userAgent: 'x', maxTouchPoints: 0, ...(standalone === undefined ? {} : { standalone }) });
};

/** Como estaba en pon-luma.tsx:64 y push-cliente.ts:23 en 24bac33d, tal cual. */
const antes = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

describe('estaInstalada', () => {
  it('la consulta es la misma cadena de antes', () => {
    expect(INSTALADA_MQ).toBe('(display-mode: standalone)');
  });
  it('abierta desde el inicio, o iPhone con navigator.standalone; si no, no', () => {
    for (const consultas of [[], [INSTALADA_MQ]])
      for (const standalone of [undefined, false, true]) {
        aparato(consultas, standalone);
        expect(estaInstalada(), `${consultas.join()} ${standalone}`).toBe(antes());
        expect(browserEnv().standalone).toBe(antes());
      }
    aparato([INSTALADA_MQ]);
    expect(estaInstalada()).toBe(true);
    aparato([], true);
    expect(estaInstalada()).toBe(true);
    aparato([]);
    expect(estaInstalada()).toBe(false);
  });
});

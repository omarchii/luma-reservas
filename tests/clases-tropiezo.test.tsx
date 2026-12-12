import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/* Sin navegador: la transición corre al momento y se espera con `enCurso`; el botón deja su `onClick` a la mano. */
const puesto = vi.hoisted(() => ({ enCurso: [] as unknown[], tocar: () => {}, refresh: vi.fn(), hay: vi.fn<() => Promise<boolean>>() }));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), useTransition: () => [false, (f: () => unknown) => void puesto.enCurso.push(f())], useEffect: () => {} }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: puesto.refresh }), useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/panel/releer-con-red', () => ({ hayConexion: puesto.hay }));
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick }: { children: ReactNode; onClick: () => void }) => {
    puesto.tocar = onClick;
    return <button type="button">{children}</button>;
  },
}));
import ErrorDeClases from '@/app/panel/clases/error';
import { ErrorAlCargar } from '@/app/panel/clases/tropiezo';

const tocar = async () => {
  puesto.tocar();
  await Promise.all(puesto.enCurso);
};
beforeEach(() => {
  vi.clearAllMocks();
  puesto.enCurso = [];
});

describe('«Intentar de nuevo»: sin red, Next cambiaría la página por la del navegador', () => {
  const retry = vi.fn();
  for (const [nombre, pintar, leer] of [
    ['el error de la pantalla', () => <ErrorAlCargar que="las clases" />, puesto.refresh],
    ['el de toda la parte (`error.tsx`)', () => <ErrorDeClases error={null} retry={retry} reset={() => {}} />, retry],
  ] as const) {
    it(`${nombre}: pregunta antes si el servidor contesta; si no, no pide nada y se puede volver a tocar`, async () => {
      expect(renderToStaticMarkup(pintar())).toMatch(/role="alert"[\s\S]*No pudimos cargar las clases[\s\S]*Intentar de nuevo/);
      puesto.hay.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      await tocar();
      expect(leer).not.toHaveBeenCalled();
      await tocar();
      expect(leer).toHaveBeenCalledTimes(1);
    });
  }
});

import { AnimatePresence } from 'motion/react';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';

/*
 * El aviso de la publicación que falló, si llega con el Inicio abierto, entra suave (nace transparente); si ya estaba al
 * cargar, o con «reducir movimiento», quieto. La tarjeta que ya estaba al cargar vive en un `AnimatePresence initial={false}`,
 * que a todo lo de adentro le quita el efecto al nacer: el aviso se sale de ese contexto (`PresenceContext.Provider value={null}`).
 *
 * Sin DOM en las pruebas (Vitest corre en node y no hay jsdom ni testing-library), no se puede volver a dibujar la lista con la
 * falla nueva. Se dibuja en el servidor justo lo que pasa en ese momento: la tarjeta que ya estaba (dentro del
 * `AnimatePresence` sin efecto inicial) con el aviso que acaba de llegar (`avisoQuieto` en false). Motion escribe en el
 * `style` lo de `initial`: `opacity:0` si va a entrar suave.
 */

const pub = vi.hoisted(() => ({ view: { canPublish: true, readOnly: false, count: 3, lastFailed: { numero: 4 }, running: null } }));
const mov = vi.hoisted(() => ({ reducido: false }));
vi.mock('@/components/publish/publish-provider', () => ({ usePublish: () => ({ view: pub.view, openReview: () => {} }) }));
vi.mock('server-only', () => ({}));
vi.mock('@/app/panel/inicio/actions', () => ({ enteradaAction: vi.fn(), noSeEnteroAction: vi.fn(), yaSeEnteroAction: vi.fn() }));
vi.mock('@/app/panel/pausas/actions', () => ({ pausaAction: vi.fn(), contestarPausaAction: vi.fn() }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));
vi.mock('motion/react', async (original) => ({ ...(await original<typeof import('motion/react')>()), useReducedMotion: () => mov.reducido }));

const { ListaTeEsperan, UnaTarjeta } = await import('@/app/panel/inicio/te-esperan');

const AHORA = new Date('2026-12-09T13:52:00Z');
const AVISO = 'La última vez no se pudo publicar';
const sinFallo: Extract<Tarjeta, { tipo: 'publicar' }> = { tipo: 'publicar', cuantos: 3, createdAt: null };
const conFallo: Extract<Tarjeta, { tipo: 'publicar' }> = { ...sinFallo, fallo: true };

/** El `<p>` del aviso, de su apertura hasta el texto. */
const elAviso = (h: string) => {
  const i = h.indexOf(AVISO);
  expect(i).toBeGreaterThan(-1);
  return h.slice(h.lastIndexOf('<p ', i), i);
};
/** La tarjeta que ya estaba al cargar, como la pone la lista, con el aviso que llega (o que ya estaba, con `quieto`). */
const tarjetaQueYaEstaba = (t: Tarjeta, quieto: boolean) =>
  renderToStaticMarkup(
    <ul>
      <AnimatePresence initial={false}>
        <UnaTarjeta t={t} ahora={AHORA} conApellido={false} sola avisoQuieto={quieto} alAbrir={() => {}} alQuitar={() => {}} />
      </AnimatePresence>
    </ul>,
  );
const lista = (publicar: Extract<Tarjeta, { tipo: 'publicar' }>): ReactElement => <ListaTeEsperan datos={[]} quien="estudio" permisos={[]} ahora={AHORA} publicar={publicar} />;

afterEach(() => {
  mov.reducido = false;
});

describe('el aviso de la publicación que falló entra suave', () => {
  it('sin falla, la tarjeta de publicar no trae aviso', () => {
    expect(renderToStaticMarkup(lista(sinFallo))).not.toContain(AVISO);
    expect(tarjetaQueYaEstaba(sinFallo, false)).not.toContain(AVISO);
  });

  it('la falla que llega con el Inicio abierto nace transparente, aunque su tarjeta ya estaba al cargar', () => {
    const aviso = elAviso(tarjetaQueYaEstaba(conFallo, false));
    expect(aviso).toContain('opacity:0');
    expect(aviso).toContain('translateY(-4px)');
  });

  it('la que ya estaba al cargar la página, quieta', () => {
    expect(elAviso(tarjetaQueYaEstaba(conFallo, true))).not.toContain('opacity:0');
    expect(elAviso(renderToStaticMarkup(lista(conFallo)))).not.toContain('opacity:0');
  });

  it('con «reducir movimiento», quieta también la que llega', () => {
    mov.reducido = true;
    expect(elAviso(tarjetaQueYaEstaba(conFallo, false))).not.toContain('opacity:0');
  });
});

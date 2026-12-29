import type * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { buscar, enMontaje, montar, type Elemento } from './helpers/ganchos';

// Con los ganchos en chico solo dentro de `montar`; fuera (`renderToStaticMarkup`), los de React.
vi.mock('react', async (o) => {
  const real = await o<typeof React>();
  return { ...real, useState: ((v: unknown) => (enMontaje() ? ganchos.useState(v) : real.useState(v))) as typeof real.useState };
});
const { ganchos } = await import('./helpers/ganchos');
const { Avatar } = await import('@/components/kit/avatar');
const { PersonAvatar } = await import('@/components/shell/person-avatar');

const GOOGLE = 'https://lh3.googleusercontent.com/a/foto-de-prueba=s96-c';
type Props = Parameters<typeof Avatar>[0];
const foto = (arbol: unknown) => buscar(arbol, (e) => e.type === 'img');
const pasa = () => new Promise<void>((r) => queueMicrotask(r));
/** Lo que React hace al poner la foto en la página: le da el elemento a su `ref`. */
const poner = (img: Elemento, el: { complete: boolean; naturalWidth: number }) => (img.props.ref as (e: unknown) => void)(el);
const abrir = (inicial: Props) => {
  let props = inicial;
  const m = montar(() => Avatar(props));
  return { get arbol() { return m.arbol; }, con: (p: Props) => void (props = p), quitar: m.quitar };
};
const pinta = (p: Props) => renderToStaticMarkup(<Avatar {...p} />);

describe('Avatar: si la foto no carga, la inicial de siempre', () => {
  it('sin foto, la inicial; con foto, la foto', () => {
    expect(pinta({ name: 'regina' })).toContain('>R</span>');
    expect(pinta({ name: 'Regina', src: '/fotos/r-sm.webp' })).toContain('src="/fotos/r-sm.webp"');
  });

  it('falla con la página abierta (`onError`): sale igual que si no tuviera foto', async () => {
    const m = abrir({ name: 'Regina', src: GOOGLE, className: 'size-10' });
    (foto(m.arbol)!.props.onError as () => void)();
    await pasa();
    expect(renderToStaticMarkup(m.arbol as React.ReactElement)).toBe(pinta({ name: 'Regina', className: 'size-10' }));
  });

  it('falló antes de hidratar (ya completa y sin ancho): la inicial, sin esperar `onError`', async () => {
    const m = abrir({ name: 'Regina', src: GOOGLE });
    poner(foto(m.arbol)!, { complete: true, naturalWidth: 0 });
    await pasa();
    expect(foto(m.arbol)).toBeNull();
  });

  it.each([
    ['todavía no carga (o espera, con `lazy`)', { complete: false, naturalWidth: 0 }],
    ['ya cargó', { complete: true, naturalWidth: 96 }],
  ])('%s: se queda la foto', async (_, el) => {
    const m = abrir({ name: 'Regina', src: GOOGLE });
    poner(foto(m.arbol)!, el);
    await pasa();
    expect(foto(m.arbol)).not.toBeNull();
  });

  it('si le llega otra foto, la intenta', async () => {
    const m = abrir({ name: 'Regina', src: GOOGLE });
    m.con({ name: 'Sofía', src: '/fotos/s-sm.webp' }); // la falla de la primera llega con la segunda ya puesta
    (foto(m.arbol)!.props.onError as () => void)();
    await pasa();
    expect(foto(m.arbol)?.props.src).toBe('/fotos/s-sm.webp');
  });

  it('`sinFoto`: sus clases van solo en la inicial', () => {
    expect(pinta({ name: 'Regina', sinFoto: 'bg-surface' })).toContain('bg-surface');
    expect(pinta({ name: 'Regina', sinFoto: 'bg-surface' })).not.toContain('bg-arena');
    expect(pinta({ name: 'Regina', src: GOOGLE, sinFoto: 'bg-surface' })).not.toContain('bg-surface');
  });
});

describe('la foto de Google se pide sin decir de qué página viene', () => {
  it('la de Google, sin Referer; las nuestras, como siempre', () => {
    expect(pinta({ name: 'Regina', src: GOOGLE })).toContain('referrerPolicy="no-referrer"');
    expect(pinta({ name: 'Regina', src: 'https://fotos.lumapilates.mx/r-sm.webp' })).not.toContain('referrerPolicy');
    expect(pinta({ name: 'Regina', src: 'https://lh3.googleusercontent.com.malo.test/x' })).not.toContain('referrerPolicy');
  });
});

describe('PersonAvatar: si su foto no carga, la inicial de su tono', () => {
  it.each(['claro', 'carbon'] as const)('%s', (tono) => {
    const conFoto = PersonAvatar({ person: { name: 'Ximena', photoUrl: '/fotos/x-sm.webp' }, tono, className: 'w-10' }) as Elemento;
    const clases = (h: string) => /class="([^"]*)"/.exec(h)![1].split(' ').sort();
    const caida = clases(pinta({ ...(conFoto.props as Props), src: null }));
    const siempre = clases(renderToStaticMarkup(<PersonAvatar person={{ name: 'Ximena', photoUrl: null }} tono={tono} className="w-10" />));
    // `size-11` y `h-auto`: el tamaño de fábrica del Avatar, que `w-10` y `aspect-square` dejan igual. `text-ink`: el color de la página.
    expect(caida.filter((c) => !['size-11', 'h-auto', 'text-ink'].includes(c))).toEqual(siempre);
  });
});

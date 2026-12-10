import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AdjustNotice } from '@/app/panel/mi-perfil/adjust-notice';
import type { ProfileData } from '@/app/panel/mi-perfil/profile-data';
import { ProposalSteps } from '@/components/kit/proposal-steps';

const fila = (stage: Parameters<typeof ProposalSteps>[0]['stage']) => renderToStaticMarkup(<ProposalSteps stage={stage} />);
/** El título del paso marcado como el de ahora (el `li` con aria-current). */
const actual = (html: string) => /<li aria-current="step"[^>]*>.*?<span>([^<]+)/.exec(html)?.[1] ?? null;

describe('Mi perfil: los tres pasos en fila (bloque 5, .b5-ps)', () => {
  it('marca quién tiene el turno: ella (sin cambios, escribiendo o si no se lo aceptaron), Gerencia y la página', () => {
    expect(actual(fila('idle'))).toBe('Tú propones');
    expect(actual(fila('editing'))).toBe('Tú propones');
    expect(actual(fila('review'))).toBe('Gerencia revisa');
    expect(actual(fila('adjust'))).toBe('Tú propones');
    expect(actual(fila('approved'))).toBe('Sale en la página');
  });

  it('solo los nombres, sin la frase de abajo de cada paso', () => {
    const html = fila('review');
    expect(html).toContain('Tú propones');
    expect(html).not.toContain('Cambia tu foto o tu texto.');
    expect(html).not.toContain('Cuando gerencia publica.');
  });

  it('el de ahora en carbón 600; los demás en gris', () => {
    const html = fila('review');
    expect(html.match(/font-semibold text-ink/g)).toHaveLength(1);
    expect(html.match(/bg-ink text-background/g)).toHaveLength(1);
  });

  it('al lector, «(aquí vas)» solo en el marcado', () => {
    for (const s of ['idle', 'editing', 'review', 'adjust', 'approved'] as const) expect(fila(s).match(/\(aquí vas\)/g)).toHaveLength(1);
    expect(fila('adjust')).toMatch(/Tú propones<span class="sr-only"> \(aquí vas\)/);
  });
});

describe('Mi perfil: «no aceptó el cambio» (duda 25)', () => {
  const adjust: NonNullable<ProfileData['last']> = {
    status: 'rechazada',
    changes: 'tu presentación',
    when: 'hoy, 10:42',
    reason: 'Déjala en dos renglones.',
    reviewer: { name: 'Ximena' },
  } as NonNullable<ProfileData['last']>;
  const html = (a: typeof adjust) => renderToStaticMarkup(<AdjustNotice adjust={a} disabled={false} onCorrect={() => {}} />);

  it('dice quién, a qué cambio, su mensaje y «Corregir y mandar otra vez»', () => {
    const out = html(adjust);
    expect(out).toContain('Ximena no aceptó el cambio');
    expect(out).toContain('A tu cambio de tu presentación (hoy, 10:42). «Déjala en dos renglones.» Puedes proponerlo otra vez.');
    expect(out).toContain('Corregir y mandar otra vez');
  });

  it('sin mensaje ni quién: «Gerencia» y sin comillas', () => {
    const out = html({ ...adjust, reason: null, reviewer: null } as typeof adjust);
    expect(out).toContain('Gerencia no aceptó el cambio');
    expect(out).toContain('A tu cambio de tu presentación (hoy, 10:42). Puedes proponerlo otra vez.');
    expect(out).not.toContain('«');
  });
});

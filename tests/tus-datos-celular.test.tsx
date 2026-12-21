import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { StepScreenProps } from '@/app/alumna/entrar/entrar-flow';
import { ProfileStep } from '@/app/alumna/entrar/profile-step';

// El paso solo se pinta: guardar se prueba en alumna-session.test.ts.
vi.mock('@/app/alumna/_acciones/perfil', () => ({ saveProfileAction: vi.fn() }));
// La cabeza vive dentro de la hoja, que no se pinta en el servidor.
vi.mock('@/components/alumna/sheet', async (original) => ({ ...(await original<typeof import('@/components/alumna/sheet')>()), ASheetHeader: () => null }));

/** El número y la lada que salen al abrir «Tus datos» con ese celular en la cuenta. */
function celular(phone: string | null) {
  const props: StepScreenProps = {
    step: { key: 'datos', name: 'Tus datos', n: 1, of: 2, pages: ['Tus datos'] },
    account: { email: 'ana@ejemplo.mx', name: 'Ana', lastName: 'Prueba', phone, terminosAceptados: false },
    next: '/',
    consentText: '',
    termsVersion: '1',
    onDone: async () => {},
    onLeave: async () => {},
  };
  const html = renderToStaticMarkup(<ProfileStep {...props} />);
  const campo = /<input[^>]*id="celular"[^>]*>/.exec(html)![0];
  return { numero: /value="([^"]*)"/.exec(campo)![1], lada: />(\+\d+)</.exec(html)?.[1] };
}

describe('«Tus datos» con el celular de la cuenta', () => {
  it('sale puesto, con la lada de su país y sin repetirla en el número', () => {
    expect(celular('+52 998 111 0001')).toEqual({ numero: '998 111 0001', lada: '+52' });
    expect(celular('+1 305 555 0142')).toEqual({ numero: '305 555 0142', lada: '+1' });
    expect(celular('+34 612 34 56 78')).toEqual({ numero: '612 34 56 78', lada: '+34' });
  });

  it('sin celular en la cuenta, vacío y con México', () => {
    expect(celular(null)).toEqual({ numero: '', lada: '+52' });
  });
});

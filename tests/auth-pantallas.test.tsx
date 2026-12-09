import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: () => {}, refresh: () => {} }) }));
vi.mock('@/app/confirmar-correo/actions', () => ({ confirmEmailAction: async () => ({ ok: true }) }));

const { AUTH_BOTON, AUTH_FORMA, AuthHeading, AuthLayout } = await import('@/components/auth-layout');
const { SignInForm } = await import('@/app/entrar/sign-in-form');
const { ExpiredLink } = await import('@/app/poner-contrasena/expired-link');
const { ConfirmEmailForm } = await import('@/app/confirmar-correo/confirm-email-form');

/** Las clases del elemento que abre con `inicio` (por ejemplo `<h1`). */
const clases = (html: string, inicio: string) => html.match(new RegExp(`${inicio}[^>]*class="([^"]*)"`))?.[1].split(' ') ?? [];

describe('el armazón de Entrar (D-30)', () => {
  const html = renderToStaticMarkup(
    <AuthLayout>
      <p>formulario</p>
    </AuthLayout>,
  );

  it('LÜMA y «Panel del equipo», sin el logo, sin la liga a la web y sin la barra de «Hoy»', () => {
    expect(html).toContain('>LÜMA</span>');
    expect(html).toContain('Panel del equipo');
    expect(html).not.toContain('logo-luma.svg');
    expect(html).not.toMatch(/target="_blank"/);
    expect(html).not.toMatch(/Son las|Hoy/);
  });

  it('el lector oye «LÜMA Panel del equipo», con su espacio', () => {
    const texto = html.replace(/<[^>]+>/g, '');
    expect(texto).toContain('LÜMA Panel del equipo');
  });

  it('en computadora el formulario se centra a lo alto sin cortar lo de arriba si no cabe', () => {
    const main = clases(html, '<main');
    expect(main).toContain('lg:justify-center-safe');
    expect(main).not.toContain('lg:justify-center');
  });

  it('el formulario va antes que la foto en el código, y la foto lleva su descripción', () => {
    expect(html.indexOf('<main')).toBeLessThan(html.indexOf('<img'));
    expect(html).toContain('alt="Dos alumnas en clase de reformer');
  });
});

describe('el título', () => {
  it('al centro en el celular y a la izquierda en computadora; con `centered`, al centro en las dos', () => {
    const izq = clases(renderToStaticMarkup(<AuthHeading title="Entra al panel" />), '<h1');
    expect(izq).toEqual(expect.arrayContaining(['self-center', 'text-center', 'lg:self-start', 'lg:text-left']));
    const centro = clases(renderToStaticMarkup(<AuthHeading centered title="Te lo mandamos" />), '<h1');
    expect(centro).toEqual(expect.arrayContaining(['self-center', 'text-center']));
    expect(centro).not.toContain('lg:text-left');
  });

  it('la palabra destacada se une al título con un espacio', () => {
    expect(renderToStaticMarkup(<AuthHeading title="Este enlace ya" highlight="no sirve" />)).toContain('>Este enlace ya no sirve</h1>');
  });
});

describe('Entrar', () => {
  const html = renderToStaticMarkup(<SignInForm next="/panel" />);

  it('sin el temblor viejo: el error se mece con la pieza del kit', () => {
    expect(html).not.toContain('shake');
  });

  it('el botón solo lleva su lugar; se apaga con el del kit, sin clases propias de apagado', () => {
    const boton = clases(html, '<button type="submit"');
    expect(boton).toEqual(expect.arrayContaining(AUTH_BOTON.split(' ')));
    expect(boton.some((c) => c.includes('bg-sunk') || c === 'w-full')).toBe(false);
  });

  it('el error va después de la contraseña y antes del botón, y la liga dice «¿Olvidaste tu contraseña?»', () => {
    const contrasena = html.indexOf('id="password"');
    const error = html.indexOf('id="form-error"');
    expect(contrasena).toBeGreaterThan(-1);
    expect(error).toBeGreaterThan(contrasena);
    expect(html.indexOf('<button type="submit"')).toBeGreaterThan(error);
    expect(html).toContain('¿Olvidaste tu contraseña?');
  });
});

describe('los avisos llevan el sello y el título alineados', () => {
  it('el enlace vencido: sello y título al centro también en computadora', () => {
    const html = renderToStaticMarkup(<ExpiredLink />);
    expect(clases(html, '<div aria-hidden')).toContain('self-center');
    expect(clases(html, '<h1')).not.toContain('lg:text-left');
    expect(clases(html, '<div')).toEqual(expect.arrayContaining(AUTH_FORMA.split(' ')));
  });
});

describe('Confirmar correo', () => {
  it('el error tiene su región role="alert" antes del botón, aunque todavía no haya error', () => {
    const html = renderToStaticMarkup(<ConfirmEmailForm token="t" firstName="Ana" email="ana@prueba.mx" />);
    const alerta = html.indexOf('role="alert"');
    expect(alerta).toBeGreaterThan(-1);
    expect(html.indexOf('<button')).toBeGreaterThan(alerta);
    expect(clases(html, '<button')).toEqual(expect.arrayContaining(AUTH_BOTON.split(' ')));
  });
});

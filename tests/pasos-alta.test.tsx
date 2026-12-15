import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/alumnas/actions', () => ({ alumnaPorCorreoAction: vi.fn(), darDeAltaAction: vi.fn(), paquetesParaVenderAction: vi.fn(() => new Promise(() => {})) }));
// `PasosAlta` usa `useRouter` (el `router.refresh()` al cerrar tras la red caída): fuera de Next no hay router.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn(), back: vi.fn() }) }));

import { CorreoYaEs, DATOS_VACIOS, FilaQuien, PasoDatos, PasosAlta, Puntitos } from '@/components/panel/alumnas/pasos-alta';

const nada = () => {};
/** Cada botón, hasta su `</button>`, por su texto (como `tests/pasos-venta.test.tsx`). */
const boton = (html: string, texto: string) => html.split('<button').slice(1).map((b) => b.split('</button>')[0]).find((b) => b.includes(texto)) ?? '';

describe('Alumna nueva', () => {
  it('abre en sus datos: cuatro campos, el celular con lada, el renglón de salud y «Seguir» apagado', () => {
    const html = renderToStaticMarkup(<PasosAlta alCrear={nada} cerrar={nada} />);
    for (const t of ['Nombre', 'Apellido', 'Celular', 'Correo']) expect(html).toContain(`>${t}<`);
    expect(html).toContain('aria-label="Lada del país"');
    expect(html).toContain('Lo de salud y los términos los contesta ella.');
    expect(html).toContain('aria-label="Paso 1 de 3"');
    expect(boton(html, 'Seguir: su paquete')).toMatch(/\sdisabled=""/);
    // Sin «Cancelar», que solo salía: sale con la ✕ de la hoja (D-69; crítica 1, 2026-12-15).
    expect(html).not.toContain('Cancelar');
    expect(html).not.toContain('Regresar');
  });
  it('dentro de reservar: «Regresar» (y la ✕ de la hoja), sin «Cancelar»', () => {
    const html = renderToStaticMarkup(<PasosAlta conReservar alCrear={nada} volver={nada} cerrar={nada} />);
    expect(html).toContain('Regresar');
    expect(html).not.toContain('Cancelar');
  });
  it('un error del servidor va bajo su campo y lo marca', () => {
    const html = renderToStaticMarkup(<PasoDatos datos={DATOS_VACIOS} alCambiar={nada} errores={{ phone: 'Revisa el celular: le faltan o le sobran números.' }} />);
    expect(html).toContain('Revisa el celular: le faltan o le sobran números.');
    expect(html).toMatch(/aria-invalid="true"[^>]*inputMode="tel"|inputMode="tel"[^>]*aria-invalid="true"/);
  });
  it('el correo de otra: el campo marcado sin texto (el aviso va aparte)', () => {
    const html = renderToStaticMarkup(<PasoDatos datos={DATOS_VACIOS} alCambiar={nada} errores={{ email: '' }} />);
    expect(html).toMatch(/type="email"[^>]*aria-invalid="true"/);
    expect(html).not.toContain('role="alert"');
  });
  it('el correo de otra: el campo marcado lo nombra el aviso (`aria-describedby` con el id de `CorreoYaEs`)', () => {
    const campo = renderToStaticMarkup(<PasoDatos datos={DATOS_VACIOS} alCambiar={nada} errores={{ email: '' }} correoDescrito="ya-es" />);
    expect(campo).toMatch(/type="email"[^>]*aria-describedby="ya-es"/);
    const aviso = renderToStaticMarkup(<CorreoYaEs id="ya-es" alumna={{ id: 'abc', name: 'Regina', lastName: 'Canul' }} />);
    expect(aviso).toMatch(/<p[^>]*id="ya-es"/);
  });
  it('el correo de otra: el aviso y «Abrir su ficha» a su ficha (con o sin `alAbrir`, la liga lleva su dirección)', () => {
    for (const alAbrir of [nada, undefined]) {
      const html = renderToStaticMarkup(<CorreoYaEs alumna={{ id: 'abc', name: 'Regina', lastName: 'Canul' }} alAbrir={alAbrir} />);
      expect(html).toContain('role="alert"');
      expect(html).toContain('Ya tenemos a Regina Canul con ese correo.');
      expect(html).toContain('href="/panel/alumnas?alumna=abc"');
    }
  });
  it('los puntitos: el de ahora ancho, los de antes llenos; el lector dice el paso (`role="img"`, M6)', () => {
    const html = renderToStaticMarkup(<Puntitos n={2} de={3} />);
    expect(html).toMatch(/role="img"[^>]*aria-label="Paso 2 de 3"|aria-label="Paso 2 de 3"[^>]*role="img"/);
    expect(html.match(/data-punto="ya"/g)).toHaveLength(1);
    expect(html.match(/data-punto="ahora"/g)).toHaveLength(1);
    expect(html.match(/data-punto="falta"/g)).toHaveLength(1);
  });
  it('quién es sin detalle: solo su nombre, sin el renglón vacío (I4)', () => {
    const html = renderToStaticMarkup(<FilaQuien nombre="Fernanda May" detalle="" />);
    expect(html).toContain('Fernanda May');
    expect(html).not.toContain('data-detalle');
    expect(renderToStaticMarkup(<FilaQuien nombre="Ivonne Cámara" detalle="Sin clases" />)).toMatch(/data-detalle[^>]*>Sin clases</);
  });
});

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GrupoPermisos } from '@/components/panel/puestos/grupo-permisos';
import { IconoPuesto, SignoPuesto } from '@/components/panel/puestos/icono-puesto';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';

const grupo = (id: string) => PERMISSION_GROUPS.find((g) => g.id === id)!;
const prendidos = (...ks: PermissionKey[]) => new Set<PermissionKey>(ks);
/** El pedazo de HTML de un renglón (cada uno lleva `data-permiso`). */
const renglon = (html: string, key: string) => html.split('data-permiso="').find((s) => s.startsWith(`${key}"`)) ?? '';
const cuantos = (html: string, texto: string) => html.split(texto).length - 1;

describe('IconoPuesto', () => {
  it('los tres llevan el ícono de las tarjetas en todo Permisos (§24): escudo, teléfono y chispa', () => {
    expect(renderToStaticMarkup(<IconoPuesto clave="duena" nombre="Gerencia" />)).toContain('lucide-shield');
    expect(renderToStaticMarkup(<IconoPuesto clave="recepcion" nombre="Recepción" />)).toContain('lucide-phone');
    expect(renderToStaticMarkup(<IconoPuesto clave="coach" nombre="Coach" />)).toMatch(/lucide-sparkle(?!s)/);
  });
  it('uno agregado lleva su inicial en el círculo (decisión 23), sin ícono, y es decorativo', () => {
    const html = renderToStaticMarkup(<IconoPuesto clave="p_ab12cd34ef" nombre="redes" />);
    expect(html).not.toContain('<svg');
    expect(html).toContain('>R</span>');
    expect(html).toContain('aria-hidden="true"');
  });
  it('tres tamaños: 32, 40 (el de siempre) y 52 (un puesto sin nadie)', () => {
    expect(renderToStaticMarkup(<IconoPuesto clave="coach" nombre="Coach" tamano="sm" />)).toContain('size-8');
    expect(renderToStaticMarkup(<IconoPuesto clave="coach" nombre="Coach" />)).toContain('size-10');
    expect(renderToStaticMarkup(<IconoPuesto clave="coach" nombre="Coach" tamano="lg" />)).toContain('size-[3.25rem]');
  });
  it('quien lo usa puede pintar el elegido en carbón (Agregar persona, B6)', () => {
    const html = renderToStaticMarkup(<IconoPuesto clave="coach" nombre="Coach" className="bg-ink text-background shadow-none" />);
    expect(html).toContain('bg-ink text-background shadow-none');
    expect(html).not.toContain('bg-background');
    expect(html).not.toContain('shadow-[inset');
  });
});

describe('SignoPuesto', () => {
  it('solo el ícono de los tres o la inicial en serif, sin círculo (donde el lugar ya pinta uno)', () => {
    const icono = renderToStaticMarkup(<SignoPuesto clave="recepcion" nombre="Recepción" className="size-5" />);
    expect(icono).toMatch(/^<svg[^>]*lucide-phone/);
    expect(icono).toContain('size-5');
    const inicial = renderToStaticMarkup(<SignoPuesto clave="p_ab12cd34ef" nombre="redes" className="text-2xl" />);
    expect(inicial).toMatch(/^<span aria-hidden="true"[^>]*font-heading[^>]*>R<\/span>$/);
    expect(inicial).toContain('text-2xl');
    expect(icono + inicial).not.toContain('rounded-full');
  });
});

describe('GrupoPermisos', () => {
  it('en tarjeta: su título, «N de M» y un interruptor por permiso', () => {
    const html = renderToStaticMarkup(<GrupoPermisos grupo={grupo('salud')} prendidos={prendidos('salud.ver_todas')} alCambiar={() => {}} />);
    expect(html).toContain(grupo('salud').title);
    expect(html).toContain('1 de 2');
    // Dentro del h2 heredaría la letra de título; la cuenta va en la de texto.
    expect(html).toMatch(/<em class="[^"]*font-sans[^"]*"[^>]*>1 de 2</);
    expect(cuantos(html, 'role="switch"')).toBe(2);
    expect(renglon(html, 'salud.ver_todas')).toContain('aria-checked="true"');
    expect(renglon(html, 'salud.ver_propias')).toContain('aria-checked="false"');
    expect(html).not.toContain('aria-readonly="true"');
  });
  it('sin alCambiar solo se lee', () => {
    const html = renderToStaticMarkup(<GrupoPermisos grupo={grupo('salud')} prendidos={prendidos()} />);
    for (const key of ['salud.ver_propias', 'salud.ver_todas']) {
      const r = renglon(html, key);
      expect(r).toContain('aria-readonly="true"');
      expect(r).toContain('aria-disabled="true"');
      expect(r).toMatch(/class="[^"]*\bcursor-default opacity-45\b/);
      // Sin `disabled`: se puede llegar con el teclado a ver qué tiene.
      expect(r).not.toMatch(/\sdisabled=""|data-disabled=""/);
      expect(r).toContain('tabindex="0"');
    }
    const seCambia = renderToStaticMarkup(<GrupoPermisos grupo={grupo('salud')} prendidos={prendidos()} alCambiar={() => {}} />);
    expect(seCambia).not.toContain('aria-disabled="true"');
    expect(seCambia).not.toContain('cursor-default');
  });
  it('lo distinto de su puesto va marcado', () => {
    const html = renderToStaticMarkup(
      <GrupoPermisos grupo={grupo('salud')} prendidos={prendidos('salud.ver_todas')} alCambiar={() => {}} marcaDe={(k) => (k === 'salud.ver_todas' ? { distintoDe: 'Recepción' } : null)} />,
    );
    expect(renglon(html, 'salud.ver_todas')).toContain('Distinto de Recepción');
    expect(renglon(html, 'salud.ver_propias')).not.toContain('Distinto de');
  });
  it('con candado: el interruptor en gris y la frase debajo (decidido por el usuario el 2026-12-09)', () => {
    const html = renderToStaticMarkup(
      <GrupoPermisos
        grupo={grupo('accesos')}
        prendidos={prendidos('cuentas.gestionar', 'perfil.aprobar')}
        alCambiar={() => {}}
        marcaDe={(k) => (k === 'cuentas.gestionar' ? { candado: 'No te lo puedes quitar a ti' } : null)}
      />,
    );
    const conCandado = renglon(html, 'cuentas.gestionar');
    expect(conCandado).toMatch(/aria-disabled="true"|\sdisabled=""|data-disabled=""/);
    expect(conCandado).toContain('aria-checked="true"');
    expect(conCandado).toContain('No te lo puedes quitar a ti');
    // El candadito del Switch no sale: la frase va en su lugar.
    expect(conCandado).toMatch(/class="[^"]*\[&amp;_svg\]:hidden/);
    expect(renglon(html, 'perfil.aprobar')).not.toMatch(/aria-disabled="true"|\sdisabled=""|data-disabled=""/);
  });
  it('sin apoyo no hay renglón, y el interruptor no apunta a nada (cinco permisos van solo con su nombre)', () => {
    const html = renderToStaticMarkup(<GrupoPermisos grupo={grupo('salud')} prendidos={prendidos()} alCambiar={() => {}} />);
    expect(grupo('salud').items.every((i) => !i.description)).toBe(true);
    expect(html).not.toContain('aria-describedby');
    expect(html).not.toContain('-apoyo');
    expect(renglon(html, 'salud.ver_propias')).toContain(grupo('salud').items[0].label);
  });
  it('el interruptor se describe con su apoyo, su candado y de qué puesto se apartó, en ese orden', () => {
    const html = renderToStaticMarkup(
      <GrupoPermisos
        grupo={grupo('accesos')}
        prendidos={prendidos('cuentas.gestionar')}
        alCambiar={() => {}}
        marcaDe={(k) => (k === 'cuentas.gestionar' ? { candado: 'No te lo puedes quitar a ti', distintoDe: 'Recepción' } : null)}
      />,
    );
    /** Lo que oye el lector de pantalla: el texto de cada id que nombra aria-describedby. */
    const oye = (key: string) => {
      const ids = /aria-describedby="([^"]+)"/.exec(renglon(html, key))?.[1].split(' ') ?? [];
      return ids.map((id) => (html.split(`id="${id}"`)[1] ?? '').replace(/^[^>]*>/, '').replace(/<\/(em|small)>.*$/, '').replace(/<[^>]+>/g, ''));
    };
    expect(oye('cuentas.gestionar')).toEqual(['Invitar, cambiar permisos y dar de baja.', 'No te lo puedes quitar a ti', 'Distinto de Recepción']);
    expect(oye('perfil.aprobar')).toEqual(['Los cambios de perfil del equipo.']);
  });
  it('el grupo se llama como su título, sin la cuenta', () => {
    for (const como of ['tarjeta', 'desplegable', 'lista'] as const) {
      const html = renderToStaticMarkup(<GrupoPermisos como={como} grupo={grupo('accesos')} prendidos={prendidos()} />);
      const id = /<section aria-labelledby="([^"]+)"/.exec(html)?.[1];
      expect(html).toMatch(new RegExp(`id="${id}"[^>]*>Accesos</span>`));
      expect(cuantos(html, `aria-labelledby="${id}"`)).toBe(1);
    }
  });
  it('si se guardan varios, todos van ocupados', () => {
    const html = renderToStaticMarkup(<GrupoPermisos grupo={grupo('salud')} prendidos={prendidos()} alCambiar={() => {}} ocupado={new Set(grupo('salud').items.map((i) => i.key))} />);
    expect(html.match(/aria-busy="true"/g)).toHaveLength(grupo('salud').items.length);
  });
  it('el que se está guardando va ocupado', () => {
    const html = renderToStaticMarkup(<GrupoPermisos grupo={grupo('salud')} prendidos={prendidos()} alCambiar={() => {}} ocupado="salud.ver_propias" />);
    expect(renglon(html, 'salud.ver_propias')).toContain('aria-busy="true"');
    expect(renglon(html, 'salud.ver_todas')).not.toContain('aria-busy');
  });
  it('en desplegable: cerrado, solo su encabezado con «N de M»; abierto, sus interruptores', () => {
    const cerrado = renderToStaticMarkup(<GrupoPermisos como="desplegable" grupo={grupo('salud')} prendidos={prendidos('salud.ver_propias')} alCambiar={() => {}} />);
    expect(cerrado).toContain('aria-expanded="false"');
    expect(cerrado).toContain('1 de 2');
    expect(cerrado).not.toContain('role="switch"');
    const abierto = renderToStaticMarkup(<GrupoPermisos como="desplegable" abierto grupo={grupo('salud')} prendidos={prendidos('salud.ver_propias')} alCambiar={() => {}} />);
    expect(abierto).toContain('aria-expanded="true"');
    expect(cuantos(abierto, 'role="switch"')).toBe(2);
  });
  it('en lista (la columna derecha de la página del puesto): sin «N de M», que ya lo dice la lista de grupos', () => {
    const html = renderToStaticMarkup(<GrupoPermisos como="lista" grupo={grupo('salud')} prendidos={prendidos('salud.ver_todas')} alCambiar={() => {}} />);
    expect(html).not.toContain('1 de 2');
    expect(cuantos(html, 'role="switch"')).toBe(2);
  });
  it('el título es h2 o, con nivel 3, h3', () => {
    expect(renderToStaticMarkup(<GrupoPermisos grupo={grupo('salud')} prendidos={prendidos()} />)).toContain('<h2');
    expect(renderToStaticMarkup(<GrupoPermisos nivel={3} grupo={grupo('salud')} prendidos={prendidos()} />)).toContain('<h3');
  });
});

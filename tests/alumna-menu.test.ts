import { readFileSync } from 'node:fs';
import { Bell, LockKeyhole, User } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { Whats } from '@/components/alumna/whats';
import { ACCOUNT_NAV, CONTRASENA_ID, MAIN_NAV, MENU, NAV, conBarra, desktopMenu, datosItem, isCurrent, menuGroups, mosaicoFilas, type MenuGroup, type MenuItem } from '@/lib/alumna/menu';
import { PAGOS_ITEM, menuDe } from '@/lib/alumna/menu-pagos';

const row = (id: string, group: MenuGroup, order: number, desktop?: boolean): MenuItem => ({ id, group, href: `/cuenta/${id}`, title: id, detail: '', icon: id === 'avisos' ? Bell : User, order, desktop });

describe('la barra principal', () => {
  it('MAIN_NAV: las cuatro del celular y de computadora, en orden y con sus direcciones', () => {
    expect(MAIN_NAV.map((n) => [n.href, n.label])).toEqual([
      ['/', 'Reservar'],
      ['/mis-clases', 'Mis clases'],
      ['/paquetes', 'Paquetes'],
      ['/cuenta', 'Cuenta'],
    ]);
  });

  it('trae Reservar, Mis clases y Paquetes, y en celular también Cuenta', () => {
    expect(NAV.map((n) => [n.href, n.label])).toEqual([
      ['/', 'Reservar'],
      ['/mis-clases', 'Mis clases'],
      ['/paquetes', 'Paquetes'],
    ]);
    expect(ACCOUNT_NAV).toMatchObject({ href: '/cuenta', label: 'Cuenta' });
  });

  it.each([
    ['/', '/'],
    ['/clase/8f0c', '/'],
    ['/mis-clases', '/mis-clases'],
    ['/mis-clases/camino', '/mis-clases'],
    ['/congelar', '/mis-clases'],
    ['/paquetes', '/paquetes'],
    ['/comprar', '/paquetes'],
    ['/cuenta', '/cuenta'],
    ['/cuenta/datos', '/cuenta'],
    ['/avisos', '/cuenta'],
  ])('en %s se enciende %s', (pathname, href) => {
    const on = [...NAV, ACCOUNT_NAV].filter((item) => isCurrent(pathname, item)).map((item) => item.href);
    expect(on).toEqual([href]);
  });

  it('Congelar y cambiar de clase van sin la barra de abajo; lo demás, con ella (2026-12-05)', () => {
    for (const p of ['/congelar', '/mis-clases/cambiar/8f0c', '/mis-clases/cambiar/8f0c/9a1d']) expect(conBarra(p), p).toBe(false);
    for (const p of ['/', '/clase/8f0c', '/mis-clases', '/mis-clases/camino', '/paquetes', '/cuenta', '/congelarla', '/mis-clases/cambiarla']) expect(conBarra(p), p).toBe(true);
  });

  it('Elige tu paquete (`/comprar`) va sin la barra: su botón va pegado abajo y la barra lo taparía', () => {
    expect(conBarra('/comprar')).toBe(false);
    expect(conBarra('/compras')).toBe(true);
  });

  it('una dirección parecida no enciende nada', () => {
    expect([...NAV, ACCOUNT_NAV].filter((item) => isCurrent('/paquetes-de-regalo', item))).toEqual([]);
  });
});

describe('Pagos y recibos en Tu cuenta (T5)', () => {
  it('menu.ts no importa los textos de la compra (sube a todas las pantallas); el renglón vive en menu-pagos.ts', () => {
    expect(readFileSync('src/lib/alumna/menu.ts', 'utf8')).not.toMatch(/from '@\/lib\/alumna\/compra-textos'/);
    expect(MENU.map((i) => i.id)).not.toContain('pagos');
  });

  it('menuDe: con Pagos y recibos solo si le toca, en el grupo «Tus compras»', () => {
    expect(menuDe({ conPagos: false })).toBe(MENU);
    expect(menuDe({ conPagos: true })).toEqual([...MENU, PAGOS_ITEM]);
    expect(PAGOS_ITEM).toMatchObject({ group: 'compras', href: '/cuenta/pagos', title: 'Pagos y recibos', detail: 'Lo que has comprado, con su recibo' });
    expect(menuGroups(menuDe({ conPagos: true })).map((g) => g.label)).toContain('Tus compras');
  });
});

describe('el menú de la cuenta', () => {
  it('trae Términos y privacidad, también en computadora (tarea 14)', () => {
    expect(MENU.find((i) => i.id === 'politicas')).toMatchObject({ group: 'ayuda', href: '/cuenta/politicas', title: 'Términos y privacidad', detail: 'Los mismos de la web', order: 30 });
    expect(desktopMenu().map((i) => i.id)).toContain('politicas');
  });

  it('trae «Pon LÜMA en tu inicio», solo en celular (tarea 15)', () => {
    expect(MENU.find((i) => i.id === 'instalar')).toMatchObject({ group: 'ayuda', href: '/instalar', title: 'Pon LÜMA en tu inicio', detail: 'Para abrirla de un toque y recibir avisos', order: 10, desktop: false, soloSinInstalar: true });
    expect(desktopMenu().map((i) => i.id)).not.toContain('instalar');
    expect(menuGroups().find((g) => g.id === 'ayuda')?.items.map((i) => i.id)).toEqual(['instalar', 'escribenos', 'politicas']);
  });

  it('trae «Escríbenos», entre «Pon LÜMA en tu inicio» y Términos, también en computadora (tarea 13)', () => {
    expect(MENU.find((i) => i.id === 'escribenos')).toMatchObject({ group: 'ayuda', href: '/cuenta/escribenos', title: 'Escríbenos', detail: 'Te contestamos por WhatsApp', icon: Whats, order: 20 });
    expect(MENU.find((i) => i.id === 'escribenos')?.desktop).toBeUndefined();
  });

  it('trae «Mis datos», con lo que dice abajo (D-60)', () => {
    expect(MENU.find((i) => i.id === 'datos')).toMatchObject({ group: 'tu', href: '/cuenta/datos', title: 'Mis datos', detail: 'Tu nombre, tu correo y tu salud' });
  });

  it('trae «Avisos», que lleva a elegir qué te avisan (I1)', () => {
    expect(MENU.find((i) => i.id === 'avisos')).toMatchObject({ group: 'tu', href: '/cuenta/avisos', title: 'Avisos', detail: 'Qué te avisamos y por dónde', icon: Bell, order: 20 });
  });

  it('trae «Contraseña» entre Mis datos y Avisos, sin dirección: abre la hoja (acceso, `k-cta`)', () => {
    const item = MENU.find((i) => i.id === CONTRASENA_ID);
    expect(item).toMatchObject({ group: 'tu', title: 'Contraseña', icon: LockKeyhole, order: 15 });
    expect(item?.href).toBeUndefined();
    expect(menuGroups().find((g) => g.id === 'tu')?.items.map((i) => i.id)).toEqual(['datos', 'contrasena', 'avisos']);
    // En computadora, la primera tarjeta del mosaico (Mis datos es la tarjeta «tú» de arriba): cuatro en una fila (`cu2-m n4`).
    expect(desktopMenu().map((i) => i.id)).toEqual(['datos', 'contrasena', 'avisos', 'escribenos', 'politicas']);
    expect(mosaicoFilas(desktopMenu().filter((i) => i.id !== 'datos')).map((f) => f.map((i) => i.id))).toEqual([['contrasena', 'avisos', 'escribenos', 'politicas']]);
  });

  const items = [row('pol', 'ayuda', 20), row('avisos', 'tu', 30), row('datos', 'tu', 10), row('pagos', 'compras', 10), row('instalar', 'ayuda', 10, false)];

  it('en celular va en sus grupos, en orden, y sin los que están vacíos', () => {
    expect(menuGroups(items).map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Tú', ['datos', 'avisos']],
      ['Tus compras', ['pagos']],
      ['Ayuda', ['instalar', 'pol']],
    ]);
  });

  it('en computadora va en una sola lista, en el orden de los grupos, sin los que no salen ahí', () => {
    expect(desktopMenu(items).map((i) => i.id)).toEqual(['datos', 'avisos', 'pagos', 'pol']);
  });

  it('sin renglones no hay nada', () => {
    expect(menuGroups([])).toEqual([]);
    expect(desktopMenu([])).toEqual([]);
  });
});

describe('el mosaico de Tu cuenta en computadora', () => {
  it('reparte las tarjetas: una fila hasta 4; si no, dos con la mitad (hacia arriba) en la primera', () => {
    expect(mosaicoFilas([])).toEqual([]);
    expect(mosaicoFilas([1, 2, 3, 4])).toEqual([[1, 2, 3, 4]]);
    expect(mosaicoFilas([1, 2, 3, 4, 5])).toEqual([[1, 2, 3], [4, 5]]);
    expect(mosaicoFilas([1, 2, 3, 4, 5, 6, 7, 8])).toEqual([[1, 2, 3, 4], [5, 6, 7, 8]]);
  });

  it('una fila no pasa de 5 tarjetas', () => {
    const n = (k: number) => Array.from({ length: k }, (_, i) => i);
    expect(mosaicoFilas(n(10)).map((f) => f.length)).toEqual([5, 5]);
    expect(mosaicoFilas(n(11)).map((f) => f.length)).toEqual([5, 5, 1]);
  });

  it('encuentra el renglón de Mis datos, si el menú lo trae', () => {
    const datos = { id: 'datos', group: 'tu', href: '/cuenta/datos', title: 'Mis datos', detail: '', icon: User, order: 10 } satisfies MenuItem;
    expect(datosItem([datos])).toBe(datos);
    expect(datosItem([])).toBeUndefined();
  });
});

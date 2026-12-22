import { Menu } from 'lucide-react';
import { RECIBOS } from '@/lib/alumna/compra-textos';
import { MENU, type MenuItem } from '@/lib/alumna/menu';

/*
 * El renglón de Pagos y recibos de Tu cuenta, aparte de `menu.ts`: lleva textos de la compra (`compra-textos.ts`), y `menu.ts`
 * lo importan la barra y el menú de todas las pantallas. Este archivo solo lo importa Tu cuenta (`cuenta/page.tsx`).
 */

/**
 * Pagos y recibos (T5, `p-cta-*`): el grupo «Tus compras», entre «Tú» y «Ayuda»; en computadora, la ficha después de
 * Avisos. No va en `MENU` porque no sale siempre: solo con «Cobrar en línea» encendido o si ya tiene recibos en línea
 * (D1 y «Menores» del plan; spec 3b §8). Lo agrega `menuDe`.
 */
export const PAGOS_ITEM: MenuItem = {
  id: 'pagos',
  group: 'compras',
  href: '/cuenta/pagos',
  title: RECIBOS.entrada.titulo,
  detail: RECIBOS.entrada.apoyo,
  icon: Menu,
  order: 10,
};

/** El menú de la cuenta de esta alumna: con Pagos y recibos solo si le toca. */
export function menuDe({ conPagos }: { conPagos: boolean }): MenuItem[] {
  return conPagos ? [...MENU, PAGOS_ITEM] : MENU;
}

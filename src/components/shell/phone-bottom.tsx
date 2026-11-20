'use client';

import type { PermissionKey } from '@/lib/permissions/catalog';
import { Dock } from './dock';
import { useSaveBarSlot } from './save-bar-context';
import type { SidePerson } from './side-nav';

/**
 * Lo que va abajo en el celular, en el espacio que reserva `--bottom-h` (globals.css).
 * Normalmente la barra de secciones; con cambios sin guardar, la barra de guardar ocupa su lugar
 * (se cruzan en 280 ms; con movimiento reducido, de golpe). La barra de guardar es una sola para celular y
 * computadora y la pone el armazón (Shell); mientras se ve, pone su alto en --bottom-h.
 */
export function PhoneBottom(props: { permissions: ReadonlySet<PermissionKey>; badges: Partial<Record<string, number>>; person: SidePerson }) {
  const dirty = !!useSaveBarSlot().state?.dirty;
  return <Dock {...props} away={dirty} />;
}

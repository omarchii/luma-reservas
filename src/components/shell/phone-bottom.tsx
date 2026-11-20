'use client';

import type { PermissionKey } from '@/lib/permissions/catalog';
import { Dock } from './dock';
import type { SidePerson } from './side-nav';

/**
 * Lo que va abajo en el celular, en el espacio que reserva `--bottom-h` (globals.css).
 * Hoy es siempre la barra de secciones; la tarea 8 pone aquí la barra de guardar cuando hay cambios sin guardar.
 */
export function PhoneBottom(props: { permissions: ReadonlySet<PermissionKey>; badges: Partial<Record<string, number>>; person: SidePerson }) {
  return <Dock {...props} />;
}

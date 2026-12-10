'use client';

import type { PermissionKey } from '@/lib/permissions/catalog';
import { Dock } from './dock';
import type { SidePerson } from './side-nav';

/** Lo que va abajo en el celular, en el espacio que reserva `--bottom-h` (globals.css): la barra de partes. */
export function PhoneBottom(props: { permissions: ReadonlySet<PermissionKey>; person: SidePerson }) {
  return <Dock {...props} />;
}

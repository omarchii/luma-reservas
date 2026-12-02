'use client';

import { LogOut } from 'lucide-react';
import { AButton } from '@/components/alumna/button';
import { useAlumnaSignOut } from '@/components/alumna/use-sign-out';

/** «Cerrar sesión» de Tu cuenta: botón de contorno a lo ancho. */
export function SignOutButton() {
  const { signOut, leaving } = useAlumnaSignOut();
  return (
    <AButton variant="outline" block loading={leaving} onClick={signOut}>
      <LogOut aria-hidden strokeWidth={1.6} />
      Cerrar sesión
    </AButton>
  );
}

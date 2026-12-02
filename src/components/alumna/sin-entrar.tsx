'use client';

import { createContext, useContext, type ReactNode } from 'react';

/** En Entrar, desde que ella llega a un paso de la primera vez ya tiene cuenta: detrás no se ofrece «Entrar». */
const SinEntrarContext = createContext(false);

export const SinEntrarProvider = SinEntrarContext.Provider;

/** Pinta lo que invita a entrar (la liga «Entrar», «¿Ya eres alumna?…») solo si ella aún no tiene cuenta. */
export function InvitaEntrar({ children }: { children: ReactNode }) {
  return useContext(SinEntrarContext) ? null : children;
}

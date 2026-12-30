'use client';

import { createContext, use } from 'react';
import type { PermissionKey } from '@/lib/permissions/catalog';

/**
 * Los permisos de la persona que se ve y si es con «Ver como», para lo que se pinta antes de que conteste el servidor (un
 * `loading.tsx`). Lo pone el armazón. Solo decide qué se ve: cada página y cada acción revisa lo suyo.
 */
type DeQuienSeVe = { permisos: ReadonlySet<PermissionKey>; verComo: boolean };
const Ctx = createContext<DeQuienSeVe>({ permisos: new Set(), verComo: false });

export const PermisosDelPanel = Ctx.Provider;
export const usePermisosDelPanel = () => use(Ctx);

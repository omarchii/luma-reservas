import type { PermissionKey } from '@/lib/permissions/catalog';

export type NavItem = {
  href: string;
  label: string;
  icon: 'home' | 'users';
  /** null = lo ve todo el equipo. */
  permission: PermissionKey | null;
  /** En el teléfono, Usuarios entra por el avatar, no por la barra inferior. */
  mobileBar: boolean;
};

/** Cada módulo nuevo agrega aquí su destino y su permiso. */
export const NAV_ITEMS: NavItem[] = [
  { href: '/panel', label: 'Inicio', icon: 'home', permission: null, mobileBar: true },
  { href: '/panel/usuarios', label: 'Usuarios', icon: 'users', permission: 'cuentas.gestionar', mobileBar: false },
];

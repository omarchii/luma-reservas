import { Bell, CircleUserRound, Home, Image, KeyRound, Send, Store, User, Users, type LucideIcon } from 'lucide-react';
import type { NavIcon } from './nav-items';

/** Un icono por destino del menú (los de la P3); lo usan el menú y las tarjetas de Inicio. */
export const NAV_ICONS: Record<NavIcon, LucideIcon> = {
  home: Home,
  users: KeyRound,
  store: Store,
  team: Users,
  gallery: Image,
  profile: User,
  publish: Send,
  bell: Bell,
  // La P3 dibuja un candado; aquí no, para que no se lea como "sin acceso".
  account: CircleUserRound,
};

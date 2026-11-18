import { CircleUser, Contact, Home, Images, Send, Store, Users, type LucideIcon } from 'lucide-react';
import type { NavIcon } from './nav-items';

/** Un icono por destino del menú; lo usan el menú y las tarjetas de Inicio. */
export const NAV_ICONS: Record<NavIcon, LucideIcon> = {
  home: Home,
  users: Users,
  store: Store,
  team: Contact,
  gallery: Images,
  profile: CircleUser,
  publish: Send,
};

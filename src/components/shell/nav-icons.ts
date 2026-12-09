import { Bell, CalendarDays, CircleUserRound, Globe, House, Image, Lock, MapPin, Settings, User, Users, type LucideIcon } from 'lucide-react';
import type { NavIcon } from './nav-items';

/** Un ícono por destino (los del dibujo: ICP en libre-c.js:7 y los renglones de p3-linea.js:70-73). Trazo 1.8 donde se pintan. */
export const NAV_ICONS: Record<NavIcon, LucideIcon> = {
  inicio: House,
  clases: CalendarDays,
  alumnas: Users,
  'mi-perfil': User,
  ajustes: Settings,
  cuenta: CircleUserRound,
  estudio: MapPin,
  equipo: Users,
  galeria: Image,
  publicar: Globe,
  permisos: Lock,
  avisos: Bell,
};

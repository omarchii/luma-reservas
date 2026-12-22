import { Bell, Calendar, CalendarDays, CircleUserRound, Clock, FileText, Globe, House, Image, Lock, MapPin, Receipt, Settings, Sparkle, Ticket, User, Users, Wallet, type LucideIcon } from 'lucide-react';
import type { NavIcon } from './nav-items';

/** Un ícono por destino (los del dibujo: ICP en libre-c.js:7 y los renglones de p3-linea.js:70-73). Trazo 1.8 donde se pintan. */
export const NAV_ICONS: Record<NavIcon, LucideIcon> = {
  inicio: House,
  // El calendario liso del dibujo (`cal`, libre-base.js:6), sin puntitos.
  clases: Calendar,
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
  // Los renglones del plan de Ajustes (AJG, p3-linea.js:70-73): cal, boleto, cash, reloj, ficha y chispa.
  horario: CalendarDays,
  reformers: Ticket,
  paquetes: Wallet,
  politicas: Clock,
  textos: FileText,
  icono: Sparkle,
  // Caja en el menú y «Cobros y recibos» en Ajustes (3c): los usan P1 y P8.
  caja: Wallet,
  cobros: Receipt,
};

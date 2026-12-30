import { addDays, dayLabelShort, dayMonth, timeLabel } from '@/lib/booking/time';
import type { DiasDeFiltros, RenglonAlumna } from '@/lib/equipo/alumnas';
import type { Filtro } from '@/lib/equipo/senas';
import { debeBuscar } from '@/lib/panel/ultimas-alumnas';
import type { DireccionAlumnas } from './direccion';
import type { IconoDeSena } from './sena';

/*
 * Lo que dice la lista de Alumnas (spec del panel, parte 1, sección 7, «La lista»; parte 2, sección 4). Puro: lo usan la
 * vista y sus pruebas. Qué filtros tiene cada alumna, su seña y cuántas hay en cada filtro los decide el servidor
 * (`senas.ts`, `listaAlumnas`); aquí solo se nombran y se escriben. Los textos son del dibujo (con su renglón) o de la spec.
 */

/** Los íconos del dibujo (`libre-base.js:7-31`): los de la seña (tarea 5, `sena.ts`) más el de «Todas», el del botón y el de «No han vuelto» (`Z.FIL`, rep-r-3.js), que no tiene seña; la vista los pone con lucide. */
export type IconoDeLista = IconoDeSena | 'alumnas' | 'filtro' | 'noHanVuelto';

/** El nombre de cada filtro (spec parte 2, sección 4; `FIL`, p4-linea.js:30). */
export const NOMBRE_FILTRO: Record<Filtro, string> = {
  todas: 'Todas',
  sin_clases: 'Sin clases',
  vencen_pronto: 'Vencen pronto',
  sin_venir: 'Sin venir',
  no_han_vuelto: 'No han vuelto',
  solo_muestra: 'Solo su muestra',
  en_pausa: 'En pausa',
  nuevas: 'Nuevas',
};

/** Su ícono (`FQ`, p4-linea.js:62-63): «Sin clases» y «Solo su muestra» llevan el mismo boleto, como el dibujo. */
export const ICONO_FILTRO: Record<Filtro, IconoDeLista> = {
  todas: 'alumnas',
  sin_clases: 'boleto',
  vencen_pronto: 'reloj',
  sin_venir: 'sinVenir',
  no_han_vuelto: 'noHanVuelto',
  solo_muestra: 'boleto',
  en_pausa: 'pausa',
  nuevas: 'chispa',
};

/** Los días de las reglas que van en tres frases (spec parte 2, 115): los trae la lista (`ListaDeAlumnas.dias`, tarea 1). */
export type DiasDeLosFiltros = DiasDeFiltros;

/**
 * La frase de cada filtro en la hoja y en lo que se despliega (spec parte 2, sección 4; `FQ`). Las de «Vencen pronto»,
 * «Sin venir» y «No han vuelto» llevan el número de su regla (la lista lo trae siempre); `null` solo en pruebas o si un día no llega: van sin
 * número (la de «Sin venir» es la explicación de su regla en Políticas, spec parte 2, 131).
 */
export function fraseDeFiltro(f: Filtro, dias: DiasDeLosFiltros | null): string {
  switch (f) {
    case 'todas':
      return 'Todo el estudio';
    case 'sin_clases':
      return 'Se les acabó el paquete';
    case 'vencen_pronto':
      return dias ? `${dias.venceAvisoDias === 1 ? 'Les queda 1 día' : `Les quedan ${dias.venceAvisoDias} días`} o menos` : 'Su paquete está por vencer';
    case 'sin_venir':
      return dias ? `${dias.sinVenirDias} días o más sin clase` : 'Tienen paquete y no han venido';
    case 'no_han_vuelto':
      return dias ? `Se les acabó hace ${dias.renuevaDias} días o más` : 'Se les acabó y no han vuelto';
    case 'solo_muestra':
      return 'No han comprado paquete';
    case 'en_pausa':
      return 'Con su paquete en pausa';
    case 'nuevas':
      return 'Llegaron hace poco';
  }
}

/** Lo que dice el botón (`b4-ab-b`, p4-linea.js:76-77): sin filtro, «Todas las alumnas» con el ícono de filtro. */
export const etiquetaDelBoton = (f: Filtro): string => (f === 'todas' ? 'Todas las alumnas' : NOMBRE_FILTRO[f]);
export const iconoDelBoton = (f: Filtro): IconoDeLista => (f === 'todas' ? 'filtro' : ICONO_FILTRO[f]);
export const cuantasAlumnas = (n: number) => (n === 1 ? '1 alumna' : `${n} alumnas`);

/** La dirección con otro filtro: la búsqueda y la ficha abierta se quedan; «Todas» no va en la dirección. */
export function direccionConFiltro(d: DireccionAlumnas, f: Filtro): Partial<DireccionAlumnas> {
  return f === 'todas' ? { q: d.q, alumna: d.alumna } : { filtro: f, q: d.q, alumna: d.alumna };
}

/** La dirección con otra búsqueda: el filtro y la ficha abierta se quedan. */
export function direccionConBusqueda(d: DireccionAlumnas, q: string): Partial<DireccionAlumnas> {
  return d.filtro === 'todas' ? { q, alumna: d.alumna } : { filtro: d.filtro, q, alumna: d.alumna };
}

/** Lo que el buscador manda: desde 2 letras (como el servidor y `debeBuscar` de A4), recortado y hasta 200; si no, nada. */
export function busquedaDe(texto: string): string {
  const t = texto.trim();
  return debeBuscar(t) ? t.slice(0, 200) : '';
}

/** Lo que la caja de buscar sabe de la dirección: la última `q` que vio y las que mandó y aún no regresan. */
export type SeguirBusqueda = { vista: string; mandadas: string[] };

/**
 * Llegó otra `q` en la dirección. Si es una que mandó la caja, es su eco: se olvidan las mandadas hasta ella y el texto no
 * se toca (seguir escribiendo no se borra). Si no, vino de fuera (el menú, el buscador del armazón, Atrás): la caja la toma.
 */
export function seguirLaDireccion(s: SeguirBusqueda, q: string): SeguirBusqueda & { texto: string | null } {
  if (q === s.vista) return { ...s, texto: null };
  const i = s.mandadas.indexOf(q);
  return i >= 0 ? { vista: q, mandadas: s.mandadas.slice(i + 1), texto: null } : { vista: q, mandadas: [], texto: q };
}

/**
 * Ya sin cambios de dirección en camino (`yendo` en false), lo que la caja mandó y no regresó no va a regresar: si mandó
 * «ana» y volvió a «an» antes del eco, la última que vio la dirección es la que vale y las mandadas se olvidan (si no,
 * `ultima` se queda en «ana» y la caja ya no manda «an»). Devuelve el mismo objeto si no hay nada que limpiar.
 */
export function soltarLasMandadas(s: SeguirBusqueda, q: string, yendo: boolean): SeguirBusqueda {
  return !yendo && s.mandadas.length > 0 ? { vista: q, mandadas: [] } : s;
}

/* La seña (ícono y palabra) no va aquí: es `senaDeAlumna` de la tarea 5 (`./sena`), la misma que pinta la ficha de la 7. */

type DeLaAlumna = Pick<RenglonAlumna, 'sena' | 'quedan' | 'de' | 'vence' | 'desde'>;

/**
 * Lo que va después de la seña en el renglón del celular (`det2`, p2-linea.js:39-43). Sin seña, su paquete y cuándo vence;
 * con «Sin clases» o «Solo su muestra», nada (la seña ya lo dice), salvo en «No han vuelto», que dice desde qué día
 * (rep-r-3.js:65, con el mes corto: usuario, 2026-12-28; el año, si es otro, no tiene dibujo); con las demás, cuántas le
 * quedan. Lo que el dibujo dice y el renglón no trae («se le vencieron 3», «vuelve el 16 dic») no se pinta.
 */
export function detalleDeAlumna(r: DeLaAlumna): string | null {
  const quedan = r.quedan === 1 ? 'queda' : 'quedan';
  const vence = r.vence ? ` · vence el ${dayMonth(r.vence)}` : '';
  if (!r.sena) return r.quedan === 'ilimitado' ? `Ilimitado${vence}` : `Le ${quedan} ${r.quedan}${r.de ? ` de ${r.de}` : ''}${vence}`;
  if (r.desde) return `desde el ${dayMonth(r.desde)}`;
  if (r.sena.tipo === 'sin_clases' || r.sena.tipo === 'solo_muestra') return null;
  if (r.quedan === 'ilimitado') return 'Ilimitado';
  return r.quedan > 0 ? `le ${quedan} ${r.quedan}` : null;
}

/** La barrita (`pct`, p2-linea.js:47): cuánto le queda de su paquete, en %. Con varios paquetes (sin `de`), no va. */
export function barraDeAlumna(r: Pick<RenglonAlumna, 'quedan' | 'de'>): number | null {
  if (r.quedan === 'ilimitado') return 100;
  if (r.quedan <= 0) return 0;
  return r.de ? Math.min(100, Math.round((r.quedan / r.de) * 100)) : null;
}

/** «Le quedan» en computadora (`filaPc`, p2-linea.js:58). */
export function quedanEnTabla(r: Pick<RenglonAlumna, 'quedan' | 'de'>): string {
  if (r.quedan === 'ilimitado') return 'Sin tope';
  if (r.quedan <= 0) return 'Ninguna';
  return r.de ? `${r.quedan} de ${r.de}` : String(r.quedan);
}

/** «Vence» en computadora (`filaPc`): en pausa lo dice; hoy, «Hoy»; sin nada que tomar, una raya. */
export function venceEnTabla(r: Pick<RenglonAlumna, 'sena' | 'vence'>, hoy: string): string {
  if (r.sena?.tipo === 'en_pausa') return 'En pausa';
  if (!r.vence) return '—';
  return r.vence === hoy ? 'Hoy' : dayMonth(r.vence);
}

/** «Su próxima clase» (`cu`, p2-linea.js:14): «Hoy, 6:00 PM», «Mañana, …», «Vie 11 dic, …» o «Sin reserva». */
export function proximaDeAlumna(p: RenglonAlumna['proxima'], hoy: string): string {
  if (!p) return 'Sin reserva';
  const hora = timeLabel(p.time);
  if (p.localDate === hoy) return `Hoy, ${hora}`;
  if (p.localDate === addDays(hoy, 1)) return `Mañana, ${hora}`;
  return `${dayLabelShort(p.localDate)}, ${hora}`;
}

/**
 * El antetítulo (`titulo(IDS.length + ' alumnas', …)`, p2-linea.js:79): el total del estudio, también al buscar; «El
 * estudio» si no se sabe o no hay nadie (y al cargar, con error o vacía, como el dibujo).
 */
export function antetituloDeLista(total: number | null): string {
  return total ? cuantasAlumnas(total) : 'El estudio';
}

/** Arriba de lo encontrado (p2-linea.js:85): «2 alumnas con «re»». */
export const encontradasCon = (n: number, q: string) => `${cuantasAlumnas(n)} con «${q}»`;

export type VacioDeLista = { tipo: 'estudio' } | { tipo: 'busqueda'; q: string } | { tipo: 'filtro' };

/**
 * Qué vacío toca: nadie con lo buscado (al buscar se busca entre todas: el servidor suelta el filtro, page.tsx), nadie en
 * el estudio o nadie en el filtro (spec 7 y parte 2, 133).
 */
export function vacioDeLista(l: { cuentas: Record<Filtro, number>; alumnas: readonly unknown[] }, d: Pick<DireccionAlumnas, 'q'>): VacioDeLista | null {
  if (l.alumnas.length > 0) return null;
  if (d.q) return { tipo: 'busqueda', q: d.q };
  return l.cuentas.todas === 0 ? { tipo: 'estudio' } : { tipo: 'filtro' };
}

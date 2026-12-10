import { digitsOf, whatsappDisplay } from '@/lib/phone';
import { panelTime } from '@/lib/settings/hours';
import type { Values } from './studio-form-utils';

export type TarjetaId = 'contacto' | 'direccion' | 'horario' | 'redes';
export type IconoDato = 'telefono' | 'whatsapp' | 'correo' | 'calle' | 'ciudad' | 'mapa' | 'horario' | 'cerrado' | 'instagram';
export type Dato = { icono: IconoDato; etiqueta: string; valor: string };

/** «https://instagram.com/lumapilates.cun» → «@lumapilates.cun» (dibujo, p5-linea.js:98). */
export function instagramDe(url: string): string {
  const t = url.trim();
  if (!t) return '';
  const m = /instagram\.com\/([A-Za-z0-9._]+)/i.exec(t);
  return m ? `@${m[1]}` : t;
}

/** Lo que dice cada tarjeta de Estudio, ya guardado (dibujo ES5, p5-linea.js:94-98). */
export function datosDe(tarjeta: TarjetaId, v: Values): Dato[] {
  if (tarjeta === 'contacto') {
    const mismo = digitsOf(v.contacto.telefono) === v.contacto.whatsapp;
    const datos: Dato[] = [
      { icono: 'telefono', etiqueta: 'Teléfono', valor: v.contacto.telefono },
      { icono: 'whatsapp', etiqueta: 'WhatsApp', valor: mismo ? 'El mismo número' : whatsappDisplay(v.contacto.whatsapp) },
    ];
    if (v.contacto.correo.trim()) datos.push({ icono: 'correo', etiqueta: 'Correo', valor: v.contacto.correo.trim() });
    return datos;
  }
  if (tarjeta === 'direccion') {
    const d = v.direccion;
    const ciudad = [d.cp.trim(), d.ciudad.trim()].filter(Boolean).join(' ') + (d.estado.trim() ? `, ${d.estado.trim()}` : '');
    const datos: Dato[] = [
      { icono: 'calle', etiqueta: 'Calle y local', valor: d.direccion.trim() },
      { icono: 'ciudad', etiqueta: 'Ciudad', valor: ciudad },
    ];
    if (d.enlaceMapa.trim()) datos.push({ icono: 'mapa', etiqueta: 'Cómo llegar', valor: 'Enlace de Google Maps' });
    return datos;
  }
  if (tarjeta === 'horario') {
    return v.horario.renglones
      .filter((r) => r.dias.trim() || r.horas.trim())
      .map((r) => {
        const valor = r.turnos?.length ? r.turnos.map(([a, b]) => `${panelTime(a)} a ${panelTime(b)}`).join(' · ') : r.horas;
        return { icono: /cerrad/i.test(valor) ? 'cerrado' : 'horario', etiqueta: r.dias, valor };
      });
  }
  const ig = instagramDe(v.redes.instagram);
  return ig ? [{ icono: 'instagram', etiqueta: 'Instagram', valor: ig }] : [];
}

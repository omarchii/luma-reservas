import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, channelsFor, noticeButton } from '@/lib/avisos/canales';
import { VERSION_DATOS, type ClaseDelAviso, type DatosAviso } from '@/lib/avisos/datos';
import { notices, type Notice } from '@/lib/booking/notices';
import { studioInstant } from '@/lib/booking/time';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { footerFrom } from '@/lib/email/footer';
import { esc } from '@/lib/email/layout';
import { avisoEmail, type AvisoParaCorreo } from '@/lib/email/templates';
import { LO_QUE_SALE, letrasDe, previaDe } from './helpers/correos';

const footer = footerFrom({ contacto: SEED_SETTINGS.contacto, direccion: SEED_SETTINGS.direccion, redes: SEED_SETTINGS.redes });
const base = { footer, assetsBase: 'https://app.prueba.mx/correo' };
/** Martes 15 de diciembre de 2026, 9:00 AM en Cancún: cuando sale el correo. El miércoles 16 es «mañana». */
const AHORA = studioInstant('2026-12-15', '09:00');
const FOTO = randomUUID();
const APP = 'https://reservas.prueba.mx';

const clase = (fecha: string, hora: string, fotoId: string | null = FOTO): ClaseDelAviso => ({ inicio: studioInstant(fecha, hora).toISOString(), coach: { nombre: 'Lía Sol', fotoId } });
const TITULO: Record<DatosAviso['tipo'], string> = {
  recordatorio: 'Tu clase es mañana',
  clase_movida: 'Tu clase cambió de hora',
  clase_cancelada: 'El estudio canceló tu clase',
  reserva_cancelada: 'El estudio canceló tu reserva',
};
const correo = (datos: DatosAviso, now = AHORA) =>
  avisoEmail({ aviso: { kind: datos.tipo, title: TITULO[datos.tipo], body: 'Texto de la campana.' }, datos, url: `${APP}/mis-clases`, button: 'Ver mis clases', now, ...base });

const recordatorio = (fecha = '2026-12-16', hora = '08:00', fotoId: string | null = FOTO): DatosAviso => ({ v: VERSION_DATOS, tipo: 'recordatorio', clase: clase(fecha, hora, fotoId), reformer: 3 });
const movida: DatosAviso = { v: VERSION_DATOS, tipo: 'clase_movida', clase: clase('2026-12-16', '09:00'), antes: studioInstant('2026-12-16', '08:00').toISOString(), reformer: 3 };
const claseCancelada = (o: { tarde?: boolean; ilimitado?: boolean; mensaje?: string | null } = {}): DatosAviso => ({
  v: VERSION_DATOS,
  tipo: 'clase_cancelada',
  clase: clase('2026-12-16', '08:00'),
  tarde: o.tarde ?? false,
  ilimitado: o.ilimitado ?? false,
  mensaje: o.mensaje ?? null,
});
const reservaCancelada = (o: { version?: 'equipo' | 'sin_lugar'; tarde?: boolean; ilimitado?: boolean; tardeGasta?: boolean } = {}): DatosAviso => ({
  v: VERSION_DATOS,
  tipo: 'reserva_cancelada',
  clase: clase('2026-12-16', '08:00'),
  version: o.version ?? 'equipo',
  tarde: o.tarde ?? false,
  ilimitado: o.ilimitado ?? false,
  tardeGasta: o.tardeGasta ?? false,
});

describe('«clase»: el recordatorio', () => {
  it('mañana: el día completo, la hora grande, la coach con su foto y su reformer', () => {
    const m = correo(recordatorio());
    expect(m.subject).toBe('Tu clase es mañana a las 8:00 AM');
    expect(previaDe(m.html)).toBe('Con Lía Sol, en el reformer 3.');
    expect(m.html).toContain('>Tu clase es mañana</h1>');
    expect(m.html).toContain('>Miércoles 16 de diciembre</p>');
    expect(m.html).toMatch(/class="ink gh"[^>]*font-size:76px;line-height:84px;[^>]*>8:00 AM<\/p>/);
    expect(m.html).toContain(`<img src="https://app.prueba.mx/correo/coach/${FOTO}.jpg" width="64" height="64" alt="LS"`);
    expect(m.html).toContain('>Lía Sol</p>');
    expect(m.html).toContain('>Coach</p>');
    expect(m.html).toMatch(/font-size:32px;line-height:34px;[^>]*>3<\/p>/);
    expect(m.html).toContain('>Reformer</p>');
    expect(m.html).toMatch(/class="bta" href="https:\/\/reservas\.prueba\.mx\/mis-clases"[^>]*>Ver mis clases</);
    expect(m.text).toContain('Miércoles 16 de diciembre, 8:00 AM');
    expect(m.text).toContain('Coach: Lía Sol · Reformer 3');
    expect(m.text).toContain(`Ver mis clases: ${APP}/mis-clases`);
  });

  it('«hoy», y el día con su número si no es hoy ni mañana; a la 1, «a la»', () => {
    expect(correo(recordatorio('2026-12-15', '18:00')).subject).toBe('Tu clase es hoy a las 6:00 PM');
    const m = correo(recordatorio('2026-12-18', '13:00'));
    expect(m.subject).toBe('Tu clase es el viernes 18 a la 1:00 PM');
    expect(m.html).toContain('>Tu clase es el viernes 18</h1>');
  });

  it('«mañana» se cuenta al mandarlo: el mismo aviso, enviado pasada la medianoche, dice «hoy»', () => {
    expect(correo(recordatorio(), studioInstant('2026-12-16', '00:30')).subject).toBe('Tu clase es hoy a las 8:00 AM');
  });

  it('sin foto: el círculo arena con sus iniciales', () => {
    const m = correo(recordatorio('2026-12-16', '08:00', null));
    expect(m.html).not.toContain('/correo/coach/');
    expect(m.html).toMatch(/bgcolor="#e3dbc9"[^>]*>LS<\/td>/);
  });
});

describe('«cambio»: la clase movida y las canceladas', () => {
  it('movida: «Antes» con la hora tachada, la nueva grande, la coach sin reformer', () => {
    const m = correo(movida);
    expect(m.subject).toBe('Tu clase de mañana ahora es a las 9:00 AM');
    expect(previaDe(m.html)).toBe('Antes era a las 8:00 AM. Si no te queda, cancélala sin costo.');
    expect(m.html).toContain('>Tu clase cambió de hora</h1>');
    expect(m.html).toMatch(/>Antes<\/span> <s class="sf"[^>]*>8:00 AM<\/s>/);
    expect(m.html).toMatch(/class="ink gh"[^>]*>9:00 AM<\/p>/);
    expect(m.html).toContain('>Coach</p>');
    expect(m.html).not.toContain('>Reformer</p>');
    expect(m.html).toContain('Si no te queda, cancélala sin costo.');
    expect(m.text).toContain('Miércoles 16 de diciembre, 9:00 AM (antes, 8:00 AM)');
  });

  it('clase cancelada: la hora tachada, el renglón grande, el mensaje del estudio y «Ver otras clases»; sin la coach', () => {
    const m = correo(claseCancelada({ mensaje: 'Mañana no hay luz en el edificio.' }));
    expect(m.subject).toBe('Cancelamos tu clase de mañana, 8:00 AM');
    expect(previaDe(m.html)).toBe('La clase regresó a tu paquete.');
    expect(m.html).toContain('>Cancelamos tu clase</h1>');
    expect(m.html).toMatch(/class="ink gh"[^>]*><s class="sf"[^>]*>8:00 AM<\/s><\/p>/);
    expect(m.html).toMatch(/font-size:20px;line-height:28px;[^>]*>La clase regresó a tu paquete\.<\/p>/);
    expect(m.html).not.toContain('>Coach</p>');
    expect(m.html).not.toContain('/correo/coach/');
    expect(m.html).toContain('>Mensaje del estudio</p>');
    expect(m.html).toContain('Mañana no hay luz en el edificio.');
    expect(m.html).toMatch(/class="bta" href="https:\/\/reservas\.prueba\.mx\/"[^>]*>Ver otras clases</);
    expect(m.text).toContain('Mensaje del estudio: Mañana no hay luz en el edificio.');
  });

  it('reserva cancelada por el equipo: su asunto y su título', () => {
    const m = correo(reservaCancelada());
    expect(m.subject).toBe('Cancelamos tu reserva de mañana, 8:00 AM');
    expect(m.html).toContain('>Cancelamos tu reserva</h1>');
    expect(m.html).not.toContain('Mensaje del estudio');
  });

  it('sin lugar: la vista previa y el párrafo dicen que un reformer dejó de usarse', () => {
    const m = correo(reservaCancelada({ version: 'sin_lugar' }));
    expect(previaDe(m.html)).toBe('Un reformer dejó de usarse. La clase regresó a tu paquete.');
    expect(m.html).toContain('Un reformer dejó de usarse y ya no quedó lugar para ti en esa clase.');
  });

  it.each([
    ['clase que ya había cancelado tarde', claseCancelada({ tarde: true }), 'Te devolvimos la clase a tu paquete.'],
    ['clase cancelada tarde, con Ilimitado', claseCancelada({ tarde: true, ilimitado: true }), 'Puedes reservar otra clase ese día.'],
    ['clase en pie, con Ilimitado', claseCancelada({ ilimitado: true }), 'La clase regresó a tu paquete.'],
    ['reserva a tiempo', reservaCancelada(), 'La clase regresó a tu paquete.'],
    ['reserva a tiempo, con Ilimitado', reservaCancelada({ ilimitado: true }), 'Puedes reservar otra clase ese día.'],
    ['reserva tarde', reservaCancelada({ tarde: true }), 'Ya era tarde para cancelarla: la clase sí se usó.'],
    ['reserva tarde, Ilimitado que gasta el día', reservaCancelada({ tarde: true, ilimitado: true, tardeGasta: true }), 'Cuenta como tu clase de ese día.'],
    ['reserva tarde, Ilimitado que no gasta el día', reservaCancelada({ tarde: true, ilimitado: true }), 'Puedes reservar otra clase ese día.'],
    ['sin lugar, con Ilimitado', reservaCancelada({ version: 'sin_lugar', ilimitado: true }), 'Puedes reservar otra clase ese día.'],
  ] as const)('%s', (_, datos, renglon) => {
    const m = correo(datos);
    expect(previaDe(m.html).endsWith(renglon)).toBe(true);
    expect(m.text).toContain(renglon);
  });
});

describe('lo de todos los avisos con datos', () => {
  it.each([recordatorio(), movida, claseCancelada({ mensaje: 'Una disculpa.' }), reservaCancelada({ version: 'sin_lugar' })])(
    '$tipo: letra de 16 o más, sin despedida, y el pie de los avisos',
    (datos) => {
      const m = correo(datos);
      expect(Math.min(...letrasDe(m.html))).toBeGreaterThanOrEqual(16);
      for (const s of LO_QUE_SALE) {
        expect(m.html).not.toContain(s);
        expect(m.text).not.toContain(s);
      }
      expect(m.html).toContain(`¿Dudas? <a class="ac" href="${esc(footer.whatsapp!.url)}"`);
      expect(m.html).toContain(`Apaga estos correos en <a class="sf" href="${APP}/cuenta/avisos"`);
      expect(m.text).toContain(`Apaga estos correos en Tu cuenta › Avisos: ${APP}/cuenta/avisos`);
    },
  );

  it('escapa el nombre de la coach y el mensaje del estudio', () => {
    const conNombre: DatosAviso = { ...movida, clase: { ...movida.clase, coach: { nombre: '<i>Lu</i> & "Ro"', fotoId: null } } };
    expect(correo(conNombre).html).toContain('&lt;i&gt;Lu&lt;/i&gt; &amp;');
    expect(correo(conNombre).html).not.toContain('<i>Lu');
    const conMensaje = correo(claseCancelada({ mensaje: 'Se fue la <b>luz</b> & el agua.' }));
    expect(conMensaje.html).toContain('Se fue la &lt;b&gt;luz&lt;/b&gt; &amp; el');
    expect(conMensaje.html).not.toContain('<b>luz');
  });
});

describe('sin datos, o con datos de otro tipo: la versión sencilla de «cambio» (spec §11.3)', () => {
  const aviso: AvisoParaCorreo = { kind: 'recordatorio', title: 'Tu clase es hoy', body: '6:00 PM con Gaby · Reformer 3' };
  const sencillo = (datos: DatosAviso | null, a = aviso) => avisoEmail({ aviso: a, datos, url: `${APP}/mis-clases`, button: 'Ver mis clases', now: AHORA, ...base });

  it('su título es el asunto, su texto la vista previa y el párrafo, y el botón lleva a su pantalla', () => {
    const m = sencillo(null);
    expect(m.subject).toBe('Tu clase es hoy');
    expect(previaDe(m.html)).toBe('6:00 PM con Gaby · Reformer 3');
    expect(m.html).toMatch(/class="bta" href="https:\/\/reservas\.prueba\.mx\/mis-clases"[^>]*>Ver mis clases</);
    expect(m.text).toContain('6:00 PM con Gaby · Reformer 3');
    expect(m.html).not.toContain('class="ink gh"');
  });

  it('con datos de otro tipo, igual: no se arma un boleto con datos que no son suyos', () => {
    expect(sencillo(movida).subject).toBe('Tu clase es hoy');
  });

  it('el pie de los avisos y la letra de 16 o más', () => {
    const m = sencillo(null);
    expect(m.html).toContain(`¿Dudas? <a class="ac" href="${esc(footer.whatsapp!.url)}"`);
    expect(m.html).toContain(`Apaga estos correos en <a class="sf" href="${APP}/cuenta/avisos"`);
    expect(Math.min(...letrasDe(m.html))).toBeGreaterThanOrEqual(16);
  });

  it('sin texto, la vista previa es el título; lo que escribió el equipo va escapado', () => {
    expect(previaDe(sencillo(null, { ...aviso, body: '' }).html)).toBe('Tu clase es hoy');
    const c = sencillo(null, { kind: 'clase_cancelada', title: 'El estudio canceló tu clase', body: 'Mensaje del estudio: Se fue la <b>luz</b> & el agua.' });
    expect(c.html).toContain('Se fue la &lt;b&gt;luz&lt;/b&gt; &amp; el');
    expect(c.html).not.toContain('<b>luz');
  });
});

/*
 * Los dos avisos de la compra que van por correo (spec 3b §6.7, T7b): `compra_sin_lugar` y `compra_sin_entregar` no traen
 * datos de clase, así que salen con la versión sencilla de «cambio» (`plantillaCambioSencilla`), con su título y su texto
 * de `AVISOS_COMPRA` y la liga a su compra. `compra_lista` no va por correo (ya va el recibo).
 */
describe('los avisos de la compra por correo (spec 3b §6.7, T7b)', () => {
  const SALE = randomUUID();
  // Como `sendByEmail` (entrega.ts): la liga del aviso en la app y el botón según a dónde lleva.
  const porCorreo = (n: Notice) => avisoEmail({ aviso: n, datos: null, url: `${APP}${n.href}`, button: noticeButton(n.href), now: AHORA, ...base });

  it.each([
    ['compra_sin_lugar', notices.compraSinLugar(SALE), 'Tu lugar ya no estaba. Elige otra\u00a0hora'],
    ['compra_sin_entregar', notices.compraSinEntregar(SALE), 'Falta un detalle con tu paquete. El estudio te va a escribir'],
  ] as const)('%s: «Tu pago sí pasó», su texto y el botón a su compra', (kind, n, texto) => {
    expect(n.kind).toBe(kind);
    expect(channelsFor(n.kind, DEFAULT_PREFS).email).toBe('enviar');
    const m = porCorreo(n);
    expect(m.subject).toBe('Tu pago sí pasó');
    expect(previaDe(m.html)).toBe(texto);
    expect(m.text).toContain(texto);
    expect(m.html).toMatch(new RegExp(`class="bta" href="${APP.replace(/\./g, '\\.')}/compra/${SALE}"[^>]*>Abrir LÜMA<`));
    expect(m.html).not.toContain('class="ink gh"');
    expect(Math.min(...letrasDe(m.html))).toBeGreaterThanOrEqual(16);
    for (const s of LO_QUE_SALE) {
      expect(m.html).not.toContain(s);
      expect(m.text).not.toContain(s);
    }
    // Nunca dice que se le cobró de nuevo ni que no se le cobró: solo que el pago pasó.
    expect(m.text).not.toMatch(/no se te cobr|reembols/i);
  });

  it('«Tu pago quedó» no sale por correo: ya va el recibo', () => {
    expect(channelsFor(notices.compraLista(SALE, 12).kind, DEFAULT_PREFS).email).toBe('no_aplica');
  });
});

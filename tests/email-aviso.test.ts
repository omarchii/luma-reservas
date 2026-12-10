import { describe, expect, it } from 'vitest';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { notices } from '@/lib/booking/notices';
import { footerFrom } from '@/lib/email/footer';
import { noticeEmail } from '@/lib/email/templates';

const footer = footerFrom({ contacto: SEED_SETTINGS.contacto, direccion: SEED_SETTINGS.direccion, redes: SEED_SETTINGS.redes });

describe('el correo de un aviso', () => {
  const m = noticeEmail({
    title: 'Tu clase es hoy',
    body: '6:00 PM con Gaby · Reformer 3',
    url: 'https://reservas.lumapilates.mx/mis-clases',
    button: 'Ver mis clases',
    footer,
    assetsBase: 'https://app.lumapilates.mx/correo',
  });

  it('el asunto es el título y el texto va en el cuerpo', () => {
    expect(m.subject).toBe('Tu clase es hoy');
    expect(m.text).toContain('6:00 PM con Gaby · Reformer 3');
    expect(m.html).toContain('6:00 PM con Gaby · Reformer 3');
  });

  it('el botón lleva a la pantalla del aviso en la app', () => {
    expect(m.html).toContain('href="https://reservas.lumapilates.mx/mis-clases"');
    expect(m.text).toContain('Ver mis clases: https://reservas.lumapilates.mx/mis-clases');
  });

  it('dice por qué lo recibe y dónde se apaga', () => {
    expect(m.text).toContain('Tu cuenta › Avisos');
  });

  it('«El estudio canceló tu clase» con el mensaje del equipo: escapado en el HTML, en un renglón y tal cual en el texto', () => {
    const aviso = notices.claseCancelada('b1', { when: 'Mié 25 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' }, 'Se fue la <b>luz</b> & el agua.\n<a href="https://otro.mx">Una disculpa</a>');
    const c = noticeEmail({ title: aviso.title, body: aviso.body, url: 'https://reservas.lumapilates.mx/mis-clases', button: 'Ver mis clases', footer, assetsBase: 'x' });
    const escrito = 'Mensaje del estudio: Se fue la &lt;b&gt;luz&lt;/b&gt; &amp; el agua. &lt;a href=&quot;https://otro.mx&quot;&gt;Una disculpa&lt;/a&gt;';
    // En la vista previa (el renglón que enseña el buzón) y en el cuerpo.
    expect(c.html.split(escrito)).toHaveLength(3);
    expect(c.html).not.toContain('<b>luz');
    expect(c.html).not.toContain('href="https://otro.mx"');
    expect(c.text).toContain('La clase regresó a tu paquete. Mensaje del estudio: Se fue la <b>luz</b> & el agua. <a');
  });

  it('sin texto, la vista previa es el título', () => {
    const sin = noticeEmail({ title: 'Llegaste a 10 clases', body: '', url: 'https://reservas.lumapilates.mx/', button: 'Abrir LÜMA', footer, assetsBase: 'x' });
    expect(sin.subject).toBe('Llegaste a 10 clases');
    expect(sin.html).toContain('Llegaste a 10 clases');
    expect(sin.text).toContain('Abrir LÜMA: https://reservas.lumapilates.mx/');
  });
});

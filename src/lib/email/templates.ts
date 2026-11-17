import type { EmailMessage } from './drivers';

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function accountEmail(opts: { kind: 'invite' | 'reset'; name: string; url: string }): Omit<EmailMessage, 'to'> {
  const invite = opts.kind === 'invite';
  const subject = invite ? 'Te damos la bienvenida al sistema de LÜMA' : 'Cambia tu contraseña de LÜMA';
  const intro = invite
    ? 'Te agregaron al sistema de LÜMA Pilates. Para entrar, primero elige tu contraseña:'
    : 'Pediste cambiar tu contraseña. Elige una nueva aquí:';
  const button = invite ? 'Elegir mi contraseña' : 'Cambiar mi contraseña';
  const outro = invite
    ? 'El enlace sirve por 24 horas. Si se vence, pídele a la dueña que te lo mande de nuevo.'
    : 'El enlace sirve por 24 horas. Si no lo pediste tú, ignora este correo.';

  const text = `Hola, ${opts.name}.\n\n${intro}\n${opts.url}\n\n${outro}\n\nLÜMA Pilates`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:18px;color:#2b211b;background:#f9f3e8;padding:32px">
<p>Hola, ${escapeHtml(opts.name)}.</p>
<p>${intro}</p>
<p><a href="${escapeHtml(opts.url)}" style="display:inline-block;background:#9c5449;color:#fffdf9;padding:14px 24px;border-radius:999px;text-decoration:none">${button}</a></p>
<p style="font-size:16px">${outro}</p>
<p>LÜMA Pilates</p></div>`;
  return { subject, text, html };
}

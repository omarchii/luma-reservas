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

/** Para el desarrollador: el token con que el botón Publicar arranca el build en GitHub está por vencer (o venció). */
export function tokenEmail(opts: { daysLeft: number; repo: string }): Omit<EmailMessage, 'to'> {
  const gone = opts.daysLeft < 0;
  const days = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
  const subject = gone ? 'El botón Publicar de LÜMA dejó de funcionar' : 'El botón Publicar de LÜMA deja de funcionar pronto';
  const when = gone
    ? `El token de GitHub que usa el botón Publicar venció hace ${days(-opts.daysLeft)}.`
    : opts.daysLeft === 0
      ? 'El token de GitHub que usa el botón Publicar vence hoy.'
      : `El token de GitHub que usa el botón Publicar vence en ${days(opts.daysLeft)}.`;
  const repo = opts.repo || 'el repo de la web';
  const steps = [
    `Crea un token nuevo de grano fino en GitHub, solo para ${repo}, con el permiso Actions en lectura y escritura y vigencia de 1 año.`,
    'Ponlo en Railway, en la variable GITHUB_TOKEN_PUBLICAR.',
    'Anota la fecha de vencimiento nueva en el README del sistema.',
  ];
  const text = `${when}\n\nPasos:\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\nSistema de LÜMA`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:18px;color:#2b211b;background:#f9f3e8;padding:32px">
<p>${escapeHtml(when)}</p>
<p>Pasos:</p>
<ol>${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>
<p>Sistema de LÜMA</p></div>`;
  return { subject, text, html };
}

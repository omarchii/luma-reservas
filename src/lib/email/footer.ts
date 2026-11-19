import type { DbOrTx } from '@/db';
import { lastDone } from '@/lib/publish/service';
import type { SiteSnapshot } from '@/lib/publish/site';
import { readAllSettings } from '@/lib/settings/service';

/** Lo que va en el pie de cada correo. Una línea sin dato no se muestra. */
export type EmailFooter = {
  direccion?: string;
  mapa?: string;
  whatsapp?: { texto: string; url: string };
  instagram?: { texto: string; url: string };
};

type Estudio = Partial<Pick<SiteSnapshot['estudio'], 'contacto' | 'direccion' | 'redes'>>;

export function whatsappDisplay(digits: string) {
  return digits.length === 12 && digits.startsWith('52') ? `+52 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}` : `+${digits}`;
}

export function instagramHandle(url: string) {
  const name = new URL(url).pathname.split('/').filter(Boolean)[0];
  return name ? `@${name}` : url;
}

export function footerFrom(e: Estudio): EmailFooter {
  const out: EmailFooter = {};
  const dir = e.direccion?.direccion?.trim();
  if (dir) out.direccion = dir;
  const mapa = e.direccion?.enlaceMapa?.trim();
  if (mapa) out.mapa = mapa;
  const wa = e.contacto?.whatsapp?.trim();
  if (wa) out.whatsapp = { texto: whatsappDisplay(wa), url: `https://wa.me/${wa}` };
  const ig = e.redes?.instagram?.trim();
  if (ig) out.instagram = { texto: instagramHandle(ig), url: ig };
  return out;
}

/**
 * Los datos de la última publicación (lo mismo que muestra la web) o, si todavía no hay, los ajustes
 * guardados. Nunca lanza: un correo sin pie es mejor que un correo que no sale.
 */
export async function loadEmailFooter(db: DbOrTx): Promise<EmailFooter> {
  try {
    const done = await lastDone(db);
    if (done) return footerFrom((done.snapshot as SiteSnapshot).estudio);
    const s = await readAllSettings(db);
    return footerFrom({ contacto: s.contacto?.value, direccion: s.direccion?.value, redes: s.redes?.value });
  } catch (err) {
    console.error('[correo] no se pudieron leer los datos del pie', err);
    return {};
  }
}

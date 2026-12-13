import type { StudioContact } from '@/lib/alumna/contacto';
import { etiquetaDe } from '@/lib/alumna/etiqueta';
import type { LegalBlock } from '@/lib/legal/texts';

/*
 * Las piezas de un texto legal que comparten Términos y privacidad (`cuerpo.tsx`) y «Leer el texto completo» de /textos.
 * Sin 'use client': sirven en los dos lados. No leen la base.
 */

/** Un texto con las palabras antes de los dos puntos en negritas (`etiquetaDe`). */
export function ConEtiqueta({ texto }: { texto: string }) {
  const e = etiquetaDe(texto);
  if (!e) return texto;
  return (
    <>
      <b className="font-medium">{e.etiqueta}</b> {e.resto}
    </>
  );
}

/** Un bloque de una sección: párrafo, lista (con su título) o el contacto del estudio. */
export function Bloque({ bloque, contacto }: { bloque: LegalBlock; contacto: StudioContact }) {
  if (bloque.tipo === 'parrafo') {
    return (
      <p>
        <ConEtiqueta texto={bloque.texto} />
      </p>
    );
  }
  if (bloque.tipo === 'lista') {
    return (
      <>
        {bloque.titulo ? <p className="font-semibold">{bloque.titulo}</p> : null}
        <ul className="flex flex-col gap-2">
          {bloque.items.map((item, i) => (
            <li key={i} className="relative pl-[18px] before:absolute before:top-[.62em] before:left-0.5 before:size-1.5 before:rounded-full before:bg-luma-tierra">
              <ConEtiqueta texto={item} />
            </li>
          ))}
        </ul>
      </>
    );
  }
  // El contacto sale de «Datos del estudio»: sin un dato, ese renglón no sale.
  return (
    <address className="flex flex-col gap-0.5 not-italic">
      <b className="font-medium">LÜMA Pilates</b>
      {contacto.correo ? <span>{contacto.correo}</span> : null}
      {contacto.whatsapp ? <span>WhatsApp {contacto.whatsapp.texto}</span> : null}
      {contacto.ciudad ? <span>{contacto.ciudad}</span> : null}
    </address>
  );
}

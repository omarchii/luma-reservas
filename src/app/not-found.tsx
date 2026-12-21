import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { GuardaCompra } from '@/components/alumna/compra/guarda-compra';
import { MarcoAlumna } from '@/components/alumna/marco';
import { NoExisteAlumna } from '@/components/alumna/no-existe';
import { PaginaNoExiste } from '@/components/pagina-no-existe';
import { isAlumnaHost, requestHost } from '@/lib/alumna/host';
// La liga «Escríbenos» (`.a-lnk`) y las variables de la alumna: esta página va fuera del layout de la alumna. Todo en
// alumna.css va bajo `.a-…` o `[data-alumna]`, así que en la 404 del panel no cambia nada.
import './alumna/alumna.css';

export const metadata: Metadata = { title: 'No encontramos esa página · LÜMA Pilates' };

/**
 * La página que no existe, una por lado (D-60). Next la dibuja como página normal (HTML completo y 404) cuando ninguna
 * ruta coincide; por eso aquí, y no en la carpeta de la alumna, se decide cuál según la dirección de la petición. Leer
 * la cabecera vuelve dinámicas las pocas páginas que no lo eran. La de una página de la alumna que llama a notFound()
 * está en src/app/alumna/not-found.tsx.
 * `/compra` y `/compra/a/b` caen aquí con la CSP abierta a la pasarela (`esRutaDeCompra`) y fuera del layout de la alumna:
 * lleva su guarda, para que «Ir al horario» cargue la página entera y esa CSP no siga (R2 del plan de las pantallas).
 */
export default async function NotFound() {
  if (isAlumnaHost(requestHost(await headers()))) {
    return (
      <MarcoAlumna>
        <GuardaCompra />
        <NoExisteAlumna />
      </MarcoAlumna>
    );
  }
  return <PaginaNoExiste ir="Ir al inicio" />;
}

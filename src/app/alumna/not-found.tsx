import { NoExisteAlumna } from '@/components/alumna/no-existe';

/**
 * La 404 de una página de la alumna que llama a notFound() (`/clase/<lo que no es una clase>`), dentro de su layout.
 * Una dirección que no es de ninguna página la pinta la de la raíz (src/app/not-found.tsx), que mira la dirección.
 */
export default function NotFoundAlumna() {
  return <NoExisteAlumna />;
}

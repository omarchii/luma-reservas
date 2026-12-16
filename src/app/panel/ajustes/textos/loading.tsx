import { AnchoPagina } from '@/components/kit/ancho-pagina';
import { PageHead } from '@/components/kit/page-head';
import { TarjetasDeHueso } from './tarjetas-de-hueso';

/** Cargando con la forma de lo que viene (`carga3(3)`, p3-linea.js:51 y 284): el título, que el dibujo deja, y tres tarjetas. */
export default function CargandoTextos() {
  return (
    <AnchoPagina className="cargando-tarde flex flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Textos legales" />
      <TarjetasDeHueso />
    </AnchoPagina>
  );
}

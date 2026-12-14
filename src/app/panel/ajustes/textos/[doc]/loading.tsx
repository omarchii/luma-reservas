import { PageHead } from '@/components/kit/page-head';
import { TarjetasDeHueso } from '../tarjetas-de-hueso';

/**
 * Cargando el documento. El dibujo solo trae el «Cargando» de la lista (`carga`); aquí va el mismo (apartado, sin diseño
 * nuevo): el título y tres tarjetas de hueso. Solo los Términos tienen pantalla.
 */
export default function CargandoDocumento() {
  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Textos legales" eyebrowPhoneOnly title="Términos y condiciones" />
      <TarjetasDeHueso />
    </div>
  );
}

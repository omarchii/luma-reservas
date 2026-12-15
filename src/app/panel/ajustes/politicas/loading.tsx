import { PageHead } from '@/components/kit/page-head';
import { Forma } from '@/components/panel/forma';

/** Cargando con la forma de lo que viene (`carga3(4)`, p3-linea.js:51): el título y cuatro tarjetas. */
export default function CargandoPoliticas() {
  return (
    <div className="cargando-tarde mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Políticas" />
      <Forma alto={120} renglones={4} />
    </div>
  );
}

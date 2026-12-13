import { PageHead } from '@/components/kit/page-head';
import { Forma } from '@/components/panel/forma';

/** Cargando con la forma de lo que viene (`carga3(3)`, p3-linea.js:51): el título y tres bloques lisos, como Políticas. */
export default function CargandoPaquetes() {
  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">
      <PageHead eyebrow="Ajustes" eyebrowPhoneOnly title="Paquetes" />
      <Forma alto={120} renglones={3} />
    </div>
  );
}

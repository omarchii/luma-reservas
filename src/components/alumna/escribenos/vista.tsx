import { CuentaCabeza } from '@/components/alumna/cuenta/cabeza';
import { EstudioColumna, LlamarCel, hayEstudio } from '@/components/alumna/escribenos/estudio';
import { TemasEscribenos } from '@/components/alumna/escribenos/temas';
import { AppColumns } from '@/components/alumna/shell';
import type { Escribenos } from '@/lib/alumna/escribenos';

/**
 * Escríbenos ya leído (`esc3` y `esc3pc`). Celular: los temas y, abajo, «¿Prefieres llamar?». Computadora: los temas
 * al centro y la columna del estudio a la derecha. Lo que falta en «Datos del estudio» no sale; sin nada del estudio,
 * la página va sin columna. El horario de atención no se pinta: el dibujo final no lo trae.
 */
export function EscribenosVista({ e }: { e: Escribenos }) {
  return (
    <AppColumns rail={hayEstudio(e) ? <EstudioColumna whatsapp={e.whatsapp} telefono={e.telefono} donde={e.donde} /> : undefined} railLabel="El estudio" railDesktopOnly>
      {/* `.esc-p`: 22 px entre partes en celular; en computadora, los 24 de `.pc-main`. */}
      <div className="flex flex-col gap-[22px] lg:gap-6">
        {/* 24 px del círculo de «Regresar» a la etiqueta (`.cab` de 72 y los 8 de arriba de `.esc-p`). */}
        <div className="flex flex-col gap-3.5">
          <CuentaCabeza et="Escríbenos" titulo="¿En qué te ayudamos?" regresa={{ href: '/cuenta', nombre: 'Cuenta' }} />
        </div>
        <TemasEscribenos temas={e.topics} />
        <LlamarCel telefono={e.telefono} />
      </div>
    </AppColumns>
  );
}

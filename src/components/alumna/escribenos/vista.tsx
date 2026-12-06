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
        {/* 16 px de la cabecera a la etiqueta (la etiqueta a 84 en celular), como Qué te avisamos, Mis datos y Tu salud (comparación de Fable, 2026-12-06). */}
        <div className="flex flex-col gap-4">
          <CuentaCabeza et="Escríbenos" titulo="¿En qué te ayudamos?" regresa={{ href: '/cuenta', nombre: 'Cuenta' }} />
        </div>
        <TemasEscribenos temas={e.topics} />
        <LlamarCel telefono={e.telefono} />
      </div>
    </AppColumns>
  );
}

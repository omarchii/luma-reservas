import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CuentaCabeza } from '@/components/alumna/cuenta/cabeza';
import { EstudioColumna, LlamarCel, hayEstudio } from '@/components/alumna/escribenos/estudio';
import { TemasEscribenos } from '@/components/alumna/escribenos/temas';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { loadEscribenos } from '@/lib/alumna/escribenos';
import { getAlumna } from '@/lib/alumna/session';

export const metadata: Metadata = { title: 'Escríbenos' };

/**
 * Escríbenos (tarea 13 del 2f; `esc3` y `esc3pc` de la tercera vuelta de las pantallas compartidas). Celular: los
 * temas y, abajo, «¿Prefieres llamar?». Computadora: los temas al centro y la columna del estudio a la derecha. Todo
 * lo del estudio sale de «Datos del estudio». Sin cuenta, primero Entrar y de regreso aquí, como `/cuenta/avisos`.
 * El horario de atención no se pinta: el dibujo final no lo trae (la duda de en qué horario contestan sigue abierta).
 */
export default async function EscribenosPage() {
  const alumna = await getAlumna();
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent('/cuenta/escribenos')}`);
  const e = await loadEscribenos(db, alumna, new Date());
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

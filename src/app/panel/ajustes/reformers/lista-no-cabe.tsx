import { CircleX } from 'lucide-react';
import { RenglonEnPago } from '@/components/panel/renglon-en-pago';
import type { ApartadoFuera, FilaNoCabe } from '@/lib/equipo/reformers';
import { cn } from '@/lib/utils';

/** Cuántos renglones se ven; las demás, en «y 3 más» (vuelta 2, `.sr-ls`). */
const RENGLONES = 2;

/**
 * Las reservas que se cancelan porque su clase no tiene otro reformer libre (vuelta 2 de «Sacar de uso», `.sr-ls` y
 * `.sr-v2`, hojas.css:104-112): sin letrero, cada renglón con el ícono de «se cancela», la hora de su clase y, a la derecha,
 * su nombre con inicial (sin «Ver alumnas», sin nombre), cortado con «…» si no cabe. Con los números y con el renglón de
 * apoyo deja 30, como el dibujo: los 16 de la hoja (`gap` de `.b1-h`, linea.css:1041) más 14 (`.sr-ls{margin-top:14px}` y
 * `.sr-ls+.b1-pie{margin-top:14px}`, hojas.css:104 y 112).
 * Al final, después de «y 3 más», un renglón por cada lugar apartado mientras pagan que no cabe en otro reformer y se suelta
 * (`apartados`, T7), con la forma del renglón aprobado en el salón (respuesta 3 del usuario, ELECCIONES-COMPRA.md): la de
 * computadora, como un renglón más de esta lista, con su línea arriba. Su nombre, con la regla de los de arriba («Renata M.»,
 * o ninguno sin «Ver alumnas»), y sin la hora de su clase (decisiones del usuario, 2026-12-20). Ni los números ni «y 3 más» lo cuentan.
 */
export function ListaNoCabe({ filas, apartados = [] }: { filas: FilaNoCabe[]; apartados?: ApartadoFuera[] }) {
  const vistas = filas.slice(0, RENGLONES);
  const mas = filas.length - vistas.length;
  return (
    <div className="my-3.5 border-t border-line text-left">
      {vistas.length > 0 && (
        <ul aria-label="No cabe en su clase" className="divide-y divide-line">
          {vistas.map((f) => (
            <li key={f.bookingId} className="flex items-center gap-2.5 py-2 text-[0.9375rem] leading-[1.35]">
              <CircleX aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
              <b className="shrink-0 font-medium">{f.cuando}</b>
              <span className="ml-auto min-w-0 truncate text-muted-ink">{f.alumna ?? ''}</span>
            </li>
          ))}
        </ul>
      )}
      {mas > 0 && <p className="pt-0.5 text-[0.875rem] text-muted-ink">y {mas} más</p>}
      {apartados.length > 0 && (
        <ul className={cn('divide-y divide-line', vistas.length > 0 && 'border-t border-line')}>
          {apartados.map((a) => (
            <RenglonEnPago key={a.id} nombre={a.alumna} hasta={a.hasta} forma="renglon" />
          ))}
        </ul>
      )}
    </div>
  );
}

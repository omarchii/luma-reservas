import { CircleX } from 'lucide-react';
import type { FilaNoCabe } from '@/lib/equipo/reformers';

/** Cuántos renglones se ven; las demás, en «y 3 más» (vuelta 2, `.sr-ls`). */
const RENGLONES = 2;

/**
 * Las reservas que se cancelan porque su clase no tiene otro reformer libre (vuelta 2 de «Sacar de uso», `.sr-ls` y
 * `.sr-v2`, hojas.css:104-112): sin letrero, cada renglón con el ícono de «se cancela», la hora de su clase y, a la derecha,
 * su nombre con inicial (sin «Ver alumnas», sin nombre), cortado con «…» si no cabe. Con los números y con el renglón de
 * apoyo deja 30, como el dibujo: los 16 de la hoja (`gap` de `.b1-h`, linea.css:1041) más 14 (`.sr-ls{margin-top:14px}` y
 * `.sr-ls+.b1-pie{margin-top:14px}`, hojas.css:104 y 112).
 */
export function ListaNoCabe({ filas }: { filas: FilaNoCabe[] }) {
  const vistas = filas.slice(0, RENGLONES);
  const mas = filas.length - vistas.length;
  return (
    <div className="my-3.5 border-t border-line text-left">
      <ul aria-label="No cabe en su clase" className="divide-y divide-line">
        {vistas.map((f) => (
          <li key={f.bookingId} className="flex items-center gap-2.5 py-2 text-[0.9375rem] leading-[1.35]">
            <CircleX aria-hidden className="size-[1.125rem] shrink-0 text-em" strokeWidth={1.8} />
            <b className="shrink-0 font-medium">{f.cuando}</b>
            <span className="ml-auto min-w-0 truncate text-muted-ink">{f.alumna ?? ''}</span>
          </li>
        ))}
      </ul>
      {mas > 0 && <p className="pt-0.5 text-[0.875rem] text-muted-ink">y {mas} más</p>}
    </div>
  );
}

import { Marco } from './marco';
import type { Vista } from './vistas';

/** «8:00 PM» no se parte en dos renglones. */
const horaJunta = (texto: string) => texto.replace(/(\d) ([AP]M)\b/g, '$1\u00a0$2');

/**
 * Lo último (5.8), solo en computadora (la pieza se esconde en dia.tsx): los cuatro renglones más recientes, con quién y qué
 * a la izquierda y hace cuánto a la derecha (`.d-ul`, libre-d.css:132-135). No se tocan.
 */
export const VistaUltimo: Vista<'ultimo'> = ({ datos }) =>
  datos.length === 0 ? null : (
    <Marco id="ultimo" titulo="Lo último" enTarjeta className="lg:-mt-2">
      <ul className="flex flex-col">
        {datos.map((r) => (
          <li key={r.id} className="flex items-baseline justify-between gap-4 border-line py-[0.6875rem] text-[0.9375rem] leading-[1.35] not-first:border-t">
            <span className="min-w-0 wrap-anywhere">{horaJunta(r.quien ? `${r.quien} ${r.texto}` : r.texto)}</span>{' '}
            <time dateTime={r.at.toISOString()} className="flex-none text-[0.8125rem] text-muted-ink">
              {r.cuando}
            </time>
          </li>
        ))}
      </ul>
    </Marco>
  );

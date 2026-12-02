import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';

const COLORES = ['#9c5449', '#e3dbc9', '#d4dec2', '#2c2c2c', '#b2665a', '#f1c48c'];

/** Papelitos con los colores de LÜMA que caen una vez al entrar (`papelitos()` de pantallas.js). Con «reducir movimiento» no salen. */
/* Se pinta en `document.body` y solo después de hidratar (su padre sale al reservar, no en el HTML del servidor). */
export function Papelitos({ n = 28 }: { n?: number }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {Array.from({ length: n }, (_, i) => (
        <i
          key={i}
          className="a-papel"
          style={{ left: `${(i * 37 + 11) % 100}%`, '--c': COLORES[i % 6], '--r': `${(i * 53) % 360}deg`, '--t': `${(0.15 + (i % 7) * 0.09).toFixed(2)}s`, '--w': `${6 + (i % 3) * 3}px` } as CSSProperties}
        />
      ))}
    </div>,
    document.body,
  );
}

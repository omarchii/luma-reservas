'use client';

import { Smartphone, User, X } from 'lucide-react';
import { useState } from 'react';
import { withdrawHealthAction } from '@/app/alumna/_acciones/salud';
import { AButton } from '@/components/alumna/button';
import { AButtonError, ASinInternet } from '@/components/alumna/button-error';
import { ASheet, ASheetFooter, ASheetHeader } from '@/components/alumna/sheet';
import { SALUD_TEXTOS } from '@/lib/alumna/mis-datos';

type Props = {
  open: boolean;
  /** «No, dejarlos», la ✕ o Esc: regresa a Tu salud. */
  onClose: () => void;
  /** Ya se borró: quien la abrió se vuelve a leer y enseña el aviso. */
  onBorrada: () => void;
  /**
   * A dónde va el foco al cerrarse después de borrar: lo que abrió la pregunta ya no está («Borrar mis datos de salud»
   * se quita) y sin esto el foco caería en la página entera. Con «No, dejarlos», la ✕ o Esc, lo de siempre.
   */
  focoAlBorrar: () => HTMLElement | null;
};

const RENGLONES = [
  { icon: X, texto: 'Se borran tu lesión y lo de embarazo. No se pueden recuperar.' },
  { icon: Smartphone, texto: 'Tu contacto de emergencia se queda.' },
  { icon: User, texto: 'Tu coach ya no lo verá antes de tu clase.' },
];

/** Tu salud › «Borrar mis datos de salud»: la pregunta antes (`.f2-bo`), con el botón seguro primero. */
export function BorrarSalud({ open, onClose, onBorrada, focoAlBorrar }: Props) {
  const [borrando, setBorrando] = useState(false);
  const [falla, setFalla] = useState<'red' | 'servidor' | null>(null);
  // Cada vez que se abre empieza limpia. Al borrar no se limpia: mientras baja sigue diciendo «Borrando…».
  const [abierta, setAbierta] = useState(open);
  const [borrada, setBorrada] = useState(false);
  if (open !== abierta) {
    setAbierta(open);
    if (open) {
      setBorrada(false);
      setBorrando(false);
      setFalla(null);
    }
  }

  async function borrar() {
    if (borrando) return;
    setBorrando(true);
    setFalla(null);
    const result = await withdrawHealthAction().catch(() => null);
    if (result?.ok) {
      setBorrada(true);
      return onBorrada();
    }
    setBorrando(false);
    setFalla(result ? 'servidor' : 'red');
  }

  return (
    <ASheet open={open} onClose={borrando ? undefined : onClose} size="pregunta" finalFocus={() => (borrada ? (focoAlBorrar() ?? true) : true)}>
      {/* `.hoja.d2-ca .hoja-c` (mas-2d.css:314): la cabeza al centro, sin aire arriba, 40 px a los lados (la ✕ no tapa el
          título) y el título parejo en dos renglones (`text-wrap: balance`); 24 px en celular y 28 en computadora. La ✕ va al ras de arriba del
          renglón con su tache de 18 (`cerrarAlRas`, `.d2-ca .hoja-c>.circ`), no 12 px más arriba como en las demás hojas centradas. */}
      <ASheetHeader center cerrarAlRas compact title="¿Borrar tus datos de salud?" className="px-10 [&_h2]:[text-wrap:balance]" />
      {/* `.tj.d2-qpb.f2-bol`: una tarjeta (16 × 18), 12 px entre renglones; cada renglón con su línea arriba y 12 px
          de aire (`.d2-qpb .d2-us`), al centro con el texto a la izquierda, y el ícono en tierra, 3 px abajo. */}
      <div className="flex flex-col gap-3 rounded-[24px] border border-transparent bg-(--a-card) px-[18px] py-4 shadow-(--a-card-shadow)">
        {RENGLONES.map(({ icon: Icon, texto }) => (
          <p key={texto} className="flex items-start justify-center gap-2 border-t border-(--a-hair) pt-3 text-sm leading-[1.45] text-(--a-txt2)">
            <Icon aria-hidden className="mt-[3px] size-4 shrink-0 text-em" />
            <span className="text-left">{texto}</span>
          </p>
        ))}
      </div>
      <ASheetFooter>
        <AButton block onClick={onClose} disabled={borrando}>
          No, dejarlos
        </AButton>
        <AButton variant="outline" block onClick={borrar} loading={borrando} failed={!!falla} aria-describedby={falla ? 'borrar-falla' : undefined}>
          {borrando ? 'Borrando…' : 'Sí, borrar'}
        </AButton>
        {falla === 'red' ? <ASinInternet id="borrar-falla" al="centro" /> : falla ? <AButtonError id="borrar-falla" al="centro">{SALUD_TEXTOS.noBorro}</AButtonError> : null}
      </ASheetFooter>
    </ASheet>
  );
}

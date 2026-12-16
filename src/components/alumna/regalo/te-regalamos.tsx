'use client';

import { Dialog } from '@base-ui/react/dialog';
import { Gift } from 'lucide-react';
import { useRef, useState } from 'react';
import { cortesiaVistaAction } from '@/app/alumna/_acciones/regalo';
import { AButton } from '@/components/alumna/button';
import { ET } from '@/components/alumna/et';
import { Papelitos } from '@/components/alumna/papelitos';
import { ASheet, useASheetHeading } from '@/components/alumna/sheet';
import { textoRegalo, type Regalo, type TextoRegalo } from '@/lib/alumna/regalo-texto';

/** Los colores de los papelitos (`CF_L` de mas-3e-l.js). */
const COLORES = ['#9c5449', '#e3dbc9', '#d4dec2', '#b2665a', '#f1c48c', '#c9b79c'];
/** Los papelitos quietos alrededor del boleto (`QUI_L`): izquierda %, arriba %, giro. Se ven también con «reducir movimiento». */
const QUIETOS: [number, number, number][] = [
  [3, 12, 20],
  [9, 62, -30],
  [12, 34, 60],
  [90, 22, 10],
  [91, 82, -20],
  [88, 44, 45],
  [95, 66, 15],
  [94, 8, -50],
  [4, 90, 80],
  [10, 78, 30],
  [5, 46, -15],
  [85, 92, 25],
];

/**
 * El boleto (`.gl-bz` y `.gl-bol` de mas-3e-l.css), sin el talón del mensaje (el usuario, 2026-12-15: sin mensaje por ahora;
 * el panel no tiene dónde escribirlo): a todo el ancho de la hoja con 60 de aire a los lados (40 a menos de 390, 100 en la
 * ventana), el regalo, «De LÜMA para ti», el número grande y cuándo vence; con dos regalos, un renglón por cada uno.
 */
function Boleto({ t }: { t: TextoRegalo }) {
  return (
    <div className="relative -mx-5 mt-1 shrink-0 px-[60px] pt-2 pb-3 max-[389px]:px-10 min-[600px]:-mx-9 min-[600px]:px-[100px]">
      <span aria-hidden className="pointer-events-none absolute inset-0">
        {QUIETOS.map(([x, y, r], i) => (
          <i key={i} className="absolute h-3 w-[7px] rounded-[2px]" style={{ left: `${x}%`, top: `${y}%`, transform: `rotate(${r}deg)`, background: COLORES[(i * 5) % 6] }} />
        ))}
      </span>
      <div className="a-boleto relative text-center drop-shadow-[0_8px_20px_rgb(44_44_44/0.12)]">
        <div className="flex flex-col items-center gap-1 rounded-[24px] bg-(--a-card) p-5">
          <Gift aria-hidden className="size-[26px] text-em" strokeWidth={1.5} />
          <p className={ET}>De LÜMA para ti</p>
          <p className="flex flex-col items-center leading-none">
            <b className="a-boleto-n font-heading text-[88px] leading-none font-normal tracking-[-0.03em]">{t.n}</b>
            <span className="mb-1.5 text-[17px] font-medium">{t.unidad}</span>
          </p>
          {t.filas ? (
            <ul className="flex flex-col self-stretch">
              {t.filas.map((f) => (
                <li key={f.id} className="flex items-baseline justify-between gap-3 border-t border-ink/10 py-1.5 text-[15px] first:border-t-0">
                  <b className="font-medium">{f.que}</b>
                  <span className="text-sm leading-[1.45] text-(--a-txt2)">{f.vence}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm leading-[1.45] text-(--a-txt2)">{t.vence}</p>
          )}
        </div>
      </div>
    </div>
  );
}

/** El título y su apoyo (`.gl-tx`), al centro. El nombre de la hoja lleva el número: «Te regalamos 8 clases». */
function Texto({ t }: { t: TextoRegalo }) {
  const heading = useASheetHeading();
  return (
    <div className="flex shrink-0 flex-col gap-1.5 text-center">
      <Dialog.Title ref={heading} tabIndex={-1} aria-label={t.nombre} className="font-heading text-[24px] leading-[1.1] tracking-normal text-ink outline-none lg:text-[28px]">
        {t.titulo}
      </Dialog.Title>
      <Dialog.Description className="text-[17px] leading-normal text-(--a-txt2)">{t.lead}</Dialog.Description>
    </div>
  );
}

/**
 * «Te regalamos clases» (G1, `l-cor`, el boleto aprobado): sale al abrir la app, una vez por regalo, con confeti de marca y un
 * solo botón. Las clases ya están en su cuenta: el botón celebra, no activa. Sin ✕, como el dibujo (un solo botón y nada que
 * se pierda); en celular baja deslizando, y también se va con Esc o tocando fuera: cualquiera de esas la anota como vista.
 * Con «reducir movimiento» no cae confeti ni se mueve el boleto; los papelitos quietos se quedan.
 */
export function TeRegalamos({ regalos }: { regalos: Regalo[] }) {
  const [open, setOpen] = useState(true);
  const anotada = useRef(false);
  const t = textoRegalo(regalos);
  const cerrar = () => {
    if (!anotada.current) {
      anotada.current = true;
      // Si falla, la vuelve a ver la próxima vez que abra: mejor eso que perderla.
      void cortesiaVistaAction({ ids: regalos.map((r) => r.saleId) }).catch(() => undefined);
    }
    setOpen(false);
  };
  return (
    <ASheet open={open} onClose={cerrar} className="overflow-x-hidden">
      {open ? <Papelitos regalo n={44} /> : null}
      <Boleto t={t} />
      <Texto t={t} />
      {/* Suelto, a 16 del texto (`botL`): sin el pie de 12 de más. */}
      <AButton block onClick={cerrar} className="shrink-0">
        ¡Gracias!
      </AButton>
    </ASheet>
  );
}

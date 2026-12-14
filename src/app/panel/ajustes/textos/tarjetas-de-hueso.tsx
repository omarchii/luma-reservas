import { Hueso } from '@/components/panel/forma';

/**
 * `carga3(n)` (p3-linea.js:51): `n` tarjetas en columna con 16 (`.b3-gr`), cada una (`.d-tj`, libre-d.css:5 y 63) con 20 de
 * orilla (24 en computadora) y tres huesos con 10 entre ellos (`.b3-hu`, p3-linea.css:38) que además llevan 10 arriba
 * (`.c-hueso`, libre-c.css:49; en flex no se juntan): 38 % por 12, 62 % por 26 y todo el ancho por 18. Medido en el dibujo
 * abierto: 146 de alto en celular y 154 en computadora.
 */
export function TarjetasDeHueso({ n = 3 }: { n?: number }) {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Cargando…</span>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex flex-col gap-2.5 rounded-card bg-surface p-5 shadow-card lg:p-6">
          <Hueso alto={12} ancho="38%" className="mt-2.5" />
          <Hueso alto={26} ancho="62%" className="mt-2.5" />
          <Hueso alto={18} className="mt-2.5" />
        </div>
      ))}
    </div>
  );
}

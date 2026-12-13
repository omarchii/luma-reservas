import { Hueso } from '@/components/panel/forma';

/**
 * `carga3(n)` (p3-linea.js:51): `n` tarjetas en columna con 16 (`.b3-gr`), cada una con tres huesos con 10 entre ellos
 * (`.b3-hu`, p3-linea.css:7): 38 % por 12, 62 % por 26 y todo el ancho por 18.
 */
export function TarjetasDeHueso({ n = 3 }: { n?: number }) {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Cargando…</span>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex flex-col gap-2.5 rounded-card bg-surface p-5 shadow-card lg:p-6">
          <Hueso alto={12} ancho="38%" />
          <Hueso alto={26} ancho="62%" />
          <Hueso alto={18} />
        </div>
      ))}
    </div>
  );
}

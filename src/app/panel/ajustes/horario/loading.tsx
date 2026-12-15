import { Forma } from '@/components/panel/forma';

/** Cargando con la forma de lo que viene: la cabecera y tres tarjetas (carga3, p3-linea.js:51). */
export default function CargandoHorario() {
  return (
    <div className="cargando-tarde mx-auto flex w-full max-w-[1280px] flex-col gap-4 lg:gap-6">
      <Forma alto={44} renglones={1} className="max-w-[16rem]" />
      <Forma alto={120} renglones={3} />
    </div>
  );
}

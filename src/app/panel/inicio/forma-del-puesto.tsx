import { dosEnPcDe } from '@/lib/panel/inicio-puesto';
import { ArmazonDelPuesto } from './dia';
import { HuesoDelSaludo, HuesosDeHacerAlgo, HuesosDeTuPagina } from './inicio-puesto';

/**
 * Mientras se lee el Inicio de un puesto sin clases ni alumnas (bloque 13, parte 14): huesos con la forma de este Inicio y no
 * la del de Gerencia, así nada brinca cuando llega. El saludo, los atajos que va a tener y «Tu página» con un solo renglón
 * (lo más común: sin cambios por publicar). «Cargando tu día…» lo dice al lector, como el de siempre.
 */
export function FormaDelPuesto({ atajos }: { atajos: number }) {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        Cargando tu día…
      </p>
      <ArmazonDelPuesto
        atajos={atajos}
        saludo={<HuesoDelSaludo />}
        hacerAlgo={<HuesosDeHacerAlgo atajos={atajos} />}
        teEsperan={null}
        renglones={<HuesosDeTuPagina dosEnPc={dosEnPcDe(atajos)} enColumna={atajos > 0} />}
      />
    </div>
  );
}

/** Mientras se lee el Inicio en blanco: solo el hueso del saludo (el vacío llega con él). */
export function FormaEnBlanco() {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        Cargando tu día…
      </p>
      <HuesoDelSaludo />
    </div>
  );
}

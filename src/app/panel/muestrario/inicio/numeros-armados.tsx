import type { Numeros } from '@/lib/equipo/inicio/numeros';
import { VistaUltimo } from '../../inicio/lo-ultimo';
import { VistaNumeros } from '../../inicio/numeros';
import { VistaSeguimiento } from '../../inicio/seguimiento';

const CUENTAS = { todas: 40, sin_clases: 3, vencen_pronto: 3, sin_venir: 2, no_han_vuelto: 5, solo_muestra: 2, en_pausa: 1, nuevas: 14 };
const LUGARES = { tomados: 22, cupo: 30 };

/** Cada caso es lo que leería una persona ese día: cuántos grupos hay y qué permisos tiene. */
const CON: Numeros[] = [
  { lugares: LUGARES, cuentas: CUENTAS, sinVenirDias: 30 },
  { lugares: { tomados: 0, cupo: 0 }, cuentas: { ...CUENTAS, vencen_pronto: 1, sin_venir: 0, solo_muestra: 1, nuevas: 1 }, sinVenirDias: 30 },
  { lugares: null, cuentas: { ...CUENTAS, vencen_pronto: 0, sin_venir: 128, solo_muestra: 0, nuevas: 0 }, sinVenirDias: 180 },
  { lugares: { tomados: 118, cupo: 120 }, cuentas: { ...CUENTAS, vencen_pronto: 104, sin_venir: 128, solo_muestra: 116, nuevas: 109 }, sinVenirDias: 180 },
  { lugares: LUGARES, cuentas: null, sinVenirDias: null },
];
const SIN: Numeros[] = [{ lugares: LUGARES, cuentas: { ...CUENTAS, vencen_pronto: 0, sin_venir: 0, solo_muestra: 0 }, sinVenirDias: 30 }];

/** «Para seguimiento», «Cómo va el estudio» y «Lo último» en su columna, con 3, 2, 1 y ningún grupo, y con textos largos. */
export function NumerosArmados({ sin }: { sin: boolean }) {
  const now = new Date();
  const resto = { quien: 'estudio' as const, permisos: [], ahora: now };
  const renglon = (id: string, quien: string, texto: string, cuando: string) => ({ id, quien, texto, at: now, cuando });
  return (
    <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[repeat(auto-fill,23.25rem)] lg:items-start lg:gap-6">
      {(sin ? SIN : CON).map((datos, i) => (
        <div key={i} className="flex min-w-0 flex-col gap-3 lg:gap-6">
          <VistaSeguimiento datos={datos} {...resto} />
          <VistaNumeros datos={datos} {...resto} />
        </div>
      ))}
      <div className="max-lg:hidden">
        <VistaUltimo
          datos={[
            renglon('1', 'Sofía', 'reservó la clase de las 9:00 AM', 'hace 5 min'),
            renglon('2', 'Dani', 'le dio 12 clases a Paula', 'hace 40 min'),
            renglon('3', 'Regina', 'canceló a tiempo la de las 6:00 PM', 'hace 1 h'),
            renglon('4', '', 'La página quedó publicada', '8:02 AM'),
          ]}
          {...resto}
        />
      </div>
    </div>
  );
}

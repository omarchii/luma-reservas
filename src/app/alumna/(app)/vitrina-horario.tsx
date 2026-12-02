import { CoachButton } from '@/components/alumna/horario/coach-filter';
import { HorarioView } from '@/components/alumna/horario/horario-view';
import { Precios } from '@/components/alumna/horario/precios';
import { Vitrina } from '@/components/alumna/vitrina';
import { db } from '@/db';
import { loadEstudio } from '@/lib/alumna/estudio';
import { loadHorario } from '@/lib/alumna/horario';
import { loadPlans, trialPrice } from '@/lib/alumna/precios';
import { getBookingRules } from '@/lib/booking/rules';
import { cityState } from '@/lib/settings/address';
import { getSetting } from '@/lib/settings/service';

/** El horario sin cuenta (renglón 1 de computadora; Horario sin cuenta de WAqhy…). También va detrás de Entrar. */
export async function VitrinaHorario({ sinEntrar = false }: { /** Detrás de los pasos de la primera vez: ella ya tiene cuenta, no se pinta «Entrar». */ sinEntrar?: boolean } = {}) {
  const now = new Date();
  const [rules, address] = await Promise.all([getBookingRules(db), getSetting(db, 'direccion').then((s) => s?.value)]);
  const [horario, plans, trial, estudio] = await Promise.all([loadHorario(db, null, now, { rules }), loadPlans(db, { trial: true }), trialPrice(db), loadEstudio(db)]);
  const ciudad = address?.ciudad?.trim() ?? '';
  const lugar = ['LÜMA Pilates', address ? cityState(address) : ''].filter(Boolean).join(' · ');
  return (
    <Vitrina
      ciudad={ciudad}
      sinEntrar={sinEntrar}
      minutos={estudio.minutos}
      cupo={estudio.cupo}
      cabecera={<CoachButton coaches={horario.coaches} days={horario.days} className="lg:hidden" />}
      abajo={<Precios plans={plans} trial={trial} lugar={lugar} minutos={estudio.minutos} notas={{ llega: rules.llegaMinutosAntes, cancelar: rules.cancelarHoras, pausa: rules.pausaDiasMax }} />}
    >
      <div className="flex flex-col gap-6 px-5 pt-2 pb-12 lg:p-0">
        <HorarioView horario={horario} cuenta={false} vista={null} level={2} />
      </div>
    </Vitrina>
  );
}

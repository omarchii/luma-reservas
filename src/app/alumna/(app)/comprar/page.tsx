import { eq } from 'drizzle-orm';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { EligeCuerpo, EligeProveedor, EligeRail, type ClaseElige, type DatosElige } from '@/components/alumna/compra/elige-paquete';
import { claseSirve } from '@/components/alumna/compra/elige-reglas';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { classSession } from '@/db/schema';
import { loadClase, type Clase } from '@/lib/alumna/clase';
import { ELIGE_PAQUETE } from '@/lib/alumna/compra-textos';
import { loadEscribenos } from '@/lib/alumna/escribenos';
import { escribirDePago } from '@/lib/alumna/escribir-pago';
import { planPedido } from '@/lib/alumna/plan';
import { hasTakenClass, loadPlans, type Plan } from '@/lib/alumna/precios';
import { requireAlumna } from '@/lib/alumna/session';
import { getBookingRules } from '@/lib/booking/rules';
import { timeLabel } from '@/lib/booking/time';
import { cobrarEnLineaActivo } from '@/lib/compra/encender';
import { paquetesParaComprar } from '@/lib/compra/opciones';
import { isUuid } from '@/lib/validation';

export const metadata: Metadata = { title: 'Elige tu paquete' };

const T = ELIGE_PAQUETE;

/**
 * Elige tu paquete (N2, T2): `/comprar?clase=&lugar=&paquete=`. Lo que vende Paquetes, sin la muestra, para marcar uno y
 * «Continuar» a Pago. Solo con «Cobrar en línea» encendido (D1 del plan); apagado, a Paquetes con su `?paquete=`, que ahí lo
 * señala (parte u del dibujo de la compra, U3). Página hija con ✕ (D-32).
 * `clase`: de qué clase viene (Elegir lugar); `lugar`: el reformer que eligió; `paquete`: el que llega marcado (tocó un
 * precio), por su id o por su clave (`package_type.key`, la liga del sitio web). Si volvió de Pago con su lugar apartado en
 * esta clase, ese paquete marcado y su reloj (`volvio`).
 */
export default async function ComprarPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const alumna = await requireAlumna();
  const q = await searchParams;
  const uno = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null);
  if (!(await cobrarEnLineaActivo(db))) {
    const paquete = uno(q.paquete);
    redirect(paquete ? `/paquetes?paquete=${encodeURIComponent(paquete)}` : '/paquetes');
  }
  const now = new Date();
  const claseId = uno(q.clase);
  const leida = claseId && isUuid(claseId) ? await loadClase(db, claseId, alumna.id, now) : null;
  // Una clase que ya no se puede tomar (la quitaron, empezó, cerró, aún no abre o ya es suya) no va en «Tu clase»: como sin
  // clase, salvo con su lugar apartado (volvió de Pago).
  const clase = leida && claseSirve(leida) ? leida : null;
  const [inicio] = clase ? await db.select({ startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, clase.id)) : [];
  const [todas, planes, taken, reglas, escribenos] = await Promise.all([
    paquetesParaComprar(db, alumna.id, clase ? { classId: clase.id } : {}, now),
    loadPlans(db, { trial: false }),
    hasTakenClass(db, alumna.id),
    getBookingRules(db),
    loadEscribenos(db, alumna, now),
  ]);
  // Las tarjetas de Paquetes, en el orden de lo que se vende en línea (las dos leen los tipos visibles y sin la muestra).
  const porId = new Map(planes.map((p) => [p.id, p]));
  const opciones = todas.filter((o) => porId.has(o.typeId));
  const plans = opciones.map((o) => porId.get(o.typeId)).filter((p): p is Plan => !!p);
  // D5: el WhatsApp del estudio, el de Escríbenos. Solo para quien nunca ha venido; sin WhatsApp, sin renglón.
  const whatsappMuestra = taken ? null : (escribenos.whatsapp?.url ?? null);

  const existe = (id: string | null | undefined) => (id && opciones.some((o) => o.typeId === id) ? id : null);
  const volvio = existe(clase?.pagando?.typeId);
  // El sitio web liga con la clave («12»), la app con el id: aquí la clave se vuelve id y de ahí en adelante todo va con el id.
  // Se busca entre lo que esta pantalla vende: escondido, la muestra o una clave que no existe, como sin paquete.
  const pedido = planPedido(plans, q.paquete)?.id ?? null;
  const recomendado = plans.find((p) => p.recommended)?.id ?? plans[0]?.id ?? null;
  // Celular abre sin marcar (nadie paga de más por un toque de prisa); computadora, con el recomendado, como Paquetes.
  const inicial = { cel: volvio ?? pedido, pc: volvio ?? pedido ?? recomendado };

  const datos: DatosElige = {
    plans,
    opciones,
    clase: clase && inicio ? claseElige(clase, inicio.startsAt, uno(q.lugar)) : null,
    whatsappMuestra,
    escribirUrl: escribirDePago(escribenos),
    madre: clase ? { href: `/clase/${clase.id}`, nombre: 'Elige tu lugar' } : { href: '/paquetes', nombre: 'Paquetes' },
    ahora: now.toISOString(),
    // Al navegador, solo lo que usa «Bueno saber».
    reglas: { llegaMinutosAntes: reglas.llegaMinutosAntes, cancelarHoras: reglas.cancelarHoras },
  };
  return (
    <EligeProveedor datos={datos} inicial={inicial}>
      <AppColumns railLabel={datos.clase ? T.tuClase : T.buenoSaber} railDesktopOnly rail={<EligeRail />}>
        <EligeCuerpo />
      </AppColumns>
    </EligeProveedor>
  );
}

/**
 * La clase como la escribe la pantalla. El reformer: el de su lugar apartado si volvió de Pago; si no, el que eligió
 * (`?lugar=`) si es de los del salón; si no, el que Elegir lugar abre elegido. Es el mismo que se pide al servidor: lo que
 * ve es lo que pide.
 */
function claseElige(clase: Clase, startsAt: Date, lugar: string | null): ClaseElige {
  const elegido = clase.seats.find((s) => s.id === lugar) ?? clase.seats.find((s) => s.id === clase.suggestedId) ?? null;
  const seat = clase.pagando ? { id: clase.pagando.reformerId, number: clase.pagando.reformer } : elegido;
  return {
    id: clase.id,
    startsAt: startsAt.toISOString(),
    cuando: T.claseCuando(clase.day.title, timeLabel(clase.time)),
    coachCel: seat ? T.claseCoach(clase.coach.short, seat.number) : null,
    coachPc: T.claseCoachPc(clase.coach.short, clase.duration),
    reformerTxt: seat ? T.reformer(seat.number) : null,
    reformerId: seat?.id ?? null,
    day: clase.day,
    time: clase.time,
    coach: clase.coach,
    pagandoHasta: clase.pagando?.hasta ?? null,
  };
}

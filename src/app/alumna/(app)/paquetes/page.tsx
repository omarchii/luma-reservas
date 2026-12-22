import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CampanaPc } from '@/components/alumna/avisos/campana';
import { CabeceraCelular } from '@/components/alumna/cabecera';
import { CabeceraCel } from '@/components/alumna/cabecera-cel';
import { PaquetesComprarCel, PaquetesComprarPc } from '@/components/alumna/compra/paquetes-comprar';
import { ET } from '@/components/alumna/et';
import { TuPaqueteBoleto } from '@/components/alumna/paquetes/boleto';
import { BuenoSaber } from '@/components/alumna/paquetes/bueno-saber';
import { PaquetesElige } from '@/components/alumna/paquetes/elige';
import { PaquetesEligeSenalado } from '@/components/alumna/paquetes/elige-senalado';
import { VerMovimientos } from '@/components/alumna/paquetes/movimientos';
import { PlanesLista } from '@/components/alumna/paquetes/planes-lista';
import { AppColumns } from '@/components/alumna/shell';
import { db } from '@/db';
import { loadStudioContact } from '@/lib/alumna/contacto';
import { loadEscribenos, pedirPaquetes } from '@/lib/alumna/escribenos';
import { escribirDePago } from '@/lib/alumna/escribir-pago';
import { vieneDeMisClases } from '@/lib/alumna/mis-clases-vista';
import { loadMovimientos } from '@/lib/alumna/movimientos';
import { planPedido } from '@/lib/alumna/plan';
import { hasTakenClass, loadPlans } from '@/lib/alumna/precios';
import { getAlumna } from '@/lib/alumna/session';
import { loadTuPaquete } from '@/lib/alumna/tu-paquete';
import { paquetesParaComprar } from '@/lib/compra/opciones';

export const metadata: Metadata = { title: 'Paquetes' };

/**
 * Paquetes (spec, sección 5; Qfe894A7… v3, grupo B): tu paquete en el boleto, con lo que puede hacer en su pie, y lo
 * que vende el estudio; con «Cobrar en línea» encendido se compra desde aquí (N4 de la compra); apagado, solo se ve.
 * `?paquete=` con el cobro apagado (tocó un precio en el sitio web; lo pasa `/comprar`): ese llega señalado y con «Pedirlo por
 * WhatsApp» (parte u del dibujo de la compra, U3).
 */
export default async function PaquetesPage({ searchParams }: { searchParams: Promise<{ ver?: string; de?: string | string[]; paquete?: string | string[] }> }) {
  const alumna = await getAlumna();
  // Sin cuenta, primero Entrar y de regreso aquí. Con un paso pendiente, lo hace el layout.
  if (!alumna) redirect(`/entrar?volver=${encodeURIComponent('/paquetes')}`);
  const now = new Date();
  const [taken, tu] = await Promise.all([hasTakenClass(db, alumna.id), loadTuPaquete(db, alumna.id, now)]);
  const rules = tu.rules;
  // Vacío con «Cobrar en línea» apagado: la página queda como antes de la compra (D1).
  const [plans, opciones] = await Promise.all([loadPlans(db, { trial: !taken }), paquetesParaComprar(db, alumna.id, {}, now)]);
  // Solo si se compra desde aquí.
  const escribirUrl = opciones.length > 0 ? escribirDePago(await loadEscribenos(db, alumna, now)) : null;
  const nada = tu.t.kind === 'sin';
  const { ver, de, paquete } = await searchParams;
  // El que tocó en el sitio web, entre los que se ven aquí. La muestra no: se pide en el estudio y no tiene dibujo. Si no está
  // (escondido, ya no se vende, no existe) o con el cobro encendido, la página abre como siempre.
  const enVenta = plans.filter((p) => !p.trial);
  const senalado = opciones.length === 0 ? planPedido(enVenta, paquete) : null;
  const pedir = senalado ? pedirPaquetes((await loadStudioContact(db)).whatsapp, alumna, enVenta) : {};
  // B9 (3e): llegó desde Mis clases. En celular la cabecera lleva la flecha que regresa; «Ver movimientos» y su cierre
  // conservan el `de` para que la flecha siga ahí al volver, y el `paquete` señalado.
  const desdeMis = vieneDeMisClases(de);
  const sigue = [desdeMis ? 'de=mis-clases' : null, senalado ? `paquete=${encodeURIComponent(senalado.key)}` : null].filter(Boolean).join('&');
  const vista = sigue ? { ...tu.vista, pie: tu.vista.pie.map((a) => (a.href.startsWith('/paquetes?') ? { ...a, href: `${a.href}&${sigue}` } : a)) } : tu.vista;
  // «Ver movimientos» (tarea 20): solo se lee cuando se abre. Sin paquete no hay pie, así que no se abre.
  const movimientos = ver === 'movimientos' && !nada ? await loadMovimientos(db, alumna.id, now) : null;
  return (
    <AppColumns
      railLabel="Tu paquete"
      railDesktopOnly
      rail={
        <>
          <section aria-labelledby="rail-paquete" className="flex flex-col gap-3">
            <h2 id="rail-paquete" className={`font-sans ${ET}`}>
              Tu paquete
            </h2>
            <TuPaqueteBoleto vista={vista} />
          </section>
          {/* El 3 pone aquí «Regala clases» y «¿Te regalaron una? Actívala aquí» (`regala2c`). */}
          <section aria-labelledby="rail-saber" className="flex flex-col gap-3">
            <h2 id="rail-saber" className={`font-sans ${ET}`}>
              Bueno saber
            </h2>
            <BuenoSaber rules={rules} />
          </section>
        </>
      }
    >
      {desdeMis ? <CabeceraCelular href="/mis-clases" label="Regresar a Mis clases" /> : <CabeceraCel />}
      {/* Computadora: el renglón del título, con la campana al final (`ponCamp` del diseño). */}
      <header className="hidden lg:flex lg:items-end lg:justify-between lg:gap-4">
        <div className="flex flex-col gap-1.5">
          <p className={ET}>Sin contratos, sin permanencia</p>
          <h1 className="font-heading text-[40px] leading-[1.1] tracking-[-0.025em]">Paquetes</h1>
        </div>
        <CampanaPc />
      </header>
      <h1 className="sr-only lg:hidden">Paquetes</h1>
      <section aria-label="Tu paquete" className="lg:hidden">
        <TuPaqueteBoleto vista={vista} />
      </section>
      <section aria-labelledby="mas-clases" className="flex flex-col gap-3 lg:hidden">
        <div className="flex flex-col gap-1">
          <p className={ET}>Sin contratos, sin permanencia</p>
          <h2 id="mas-clases" className="font-heading text-(length:--a-l-h2) leading-[1.1] tracking-normal">
            {nada ? 'Elige tu paquete' : 'Más clases'}
          </h2>
        </div>
        {opciones.length > 0 ? (
          <PaquetesComprarCel plans={plans} opciones={opciones} escribirUrl={escribirUrl} />
        ) : senalado ? (
          <PlanesLista plans={plans} senal={{ typeId: senalado.id, href: pedir[senalado.id] }} />
        ) : (
          <PlanesLista plans={plans} />
        )}
      </section>
      {/* El 3 pone aquí «Para alguien más · Regala clases» (`regalaT`). */}
      <section aria-labelledby="saber" className="flex flex-col gap-3 lg:hidden">
        <h2 id="saber" className={`font-sans ${ET}`}>
          Bueno saber
        </h2>
        <BuenoSaber rules={rules} />
      </section>
      <div className="hidden lg:block">
        {opciones.length > 0 ? (
          <PaquetesComprarPc plans={plans} opciones={opciones} escribirUrl={escribirUrl} />
        ) : senalado ? (
          <PaquetesEligeSenalado plans={plans} abre={senalado.id} pedir={pedir} />
        ) : (
          <PaquetesElige plans={plans} />
        )}
      </div>
      {movimientos ? <VerMovimientos resumen={tu.vista.resumen} grupos={movimientos.grupos} volver={sigue ? `/paquetes?${sigue}` : '/paquetes'} /> : null}
    </AppColumns>
  );
}

'use client';

import { Cake, Heart, Mail, Smartphone, User, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { AvisoListo, type Aviso } from '@/components/alumna/aviso-listo';
import { CuentaCabeza } from '@/components/alumna/cuenta/cabeza';
import { aTextLink, aTextLinkFija } from '@/components/alumna/text-link';
import { DATOS, correoListo, type DatoId, type MisDatos } from '@/lib/alumna/mis-datos';
import { cn } from '@/lib/utils';
import { CerrarTodos } from './cerrar-todos';
import { HojaCorreo } from './hoja-correo';
import { HojaDato } from './hoja-dato';

/** `.tj`: blanca, radio 24, la sombra tierra y su línea de 1 px transparente. */
const CARD = 'rounded-[24px] border border-transparent bg-(--a-card) shadow-(--a-card-shadow)';
/** `.lnk` del dibujo: en celular con su línea siempre (`sub-entra`), en computadora al pasar el cursor (`sub-pasa`). */
const LIGA = cn(aTextLink, aTextLinkFija);

/** El correo se parte antes de la arroba (`<wbr>` de `datosArm`; «se parte antes de la arroba» en mas-2f.css). */
function correoPartible(correo: string): ReactNode {
  const i = correo.lastIndexOf('@');
  return i > 0 ? (
    <>
      {correo.slice(0, i)}
      <wbr />
      {correo.slice(i)}
    </>
  ) : (
    correo
  );
}

/**
 * Un renglón (`.f2-fl`): ícono en círculo marfil, etiqueta chica, el dato y «Cambiar». En celular 10 px entre piezas,
 * círculo de 36 y el dato de 16 px; en computadora 12, 40 y 17.
 */
function Renglon({ icon: Icon, etiqueta, valor, onCambiar }: { icon: LucideIcon; etiqueta: string; valor: ReactNode; onCambiar: () => void }) {
  return (
    <div className="flex min-h-[68px] items-center gap-2.5 py-2.5 lg:gap-3 [&+&]:border-t [&+&]:border-(--a-hair)">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-background text-ink lg:size-10">
        <Icon className="size-[18px]" strokeWidth={1.6} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm leading-[1.45] text-(--a-txt2)">{etiqueta}</span>
        <b className="text-base leading-normal font-medium [overflow-wrap:break-word] lg:text-[17px] lg:[overflow-wrap:anywhere]">{valor}</b>
      </span>
      <button type="button" aria-label={`Cambiar ${etiqueta.toLowerCase()}`} onClick={onCambiar} className={LIGA}>
        <span>Cambiar</span>
      </button>
    </div>
  );
}

/** Mis datos (pantalla A): sus datos con «Cambiar», Tu salud, cerrar en todos y cómo borrar su cuenta. */
export function MisDatosVista({ datos }: { datos: MisDatos }) {
  const router = useRouter();
  const [dato, setDato] = useState<DatoId | null>(null);
  const [correo, setCorreo] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const avisar = (texto: string) => setAviso({ texto, arriba: true, n: Date.now() });

  return (
    <div data-mis-datos className="flex w-full flex-col gap-4 lg:mx-auto lg:max-w-[560px] lg:gap-6">
      <CuentaCabeza et="Mis datos" titulo="Mis datos" regresa={{ href: '/cuenta', nombre: 'Cuenta' }} />
      {/* `.f2-ls`: 4 px arriba y abajo, 16 a los lados; una línea fina entre renglones. */}
      <section aria-label="Tus datos" className={cn(CARD, 'px-4 py-1')}>
        <Renglon icon={User} etiqueta={DATOS.nombre.etiqueta} valor={datos.nombreCompleto} onCambiar={() => setDato('nombre')} />
        <Renglon icon={Smartphone} etiqueta={DATOS.cel.etiqueta} valor={datos.celular ?? 'Sin celular'} onCambiar={() => setDato('cel')} />
        <Renglon icon={Cake} etiqueta={DATOS.cumple.etiqueta} valor={datos.cumple ?? 'Sin cumpleaños'} onCambiar={() => setDato('cumple')} />
        <Renglon icon={Mail} etiqueta="Correo" valor={correoPartible(datos.correo)} onCambiar={() => setCorreo(true)} />
      </section>
      {/* `.f2-sa`: el ícono con aro fino y corazón tierra, el texto y la liga. */}
      <section aria-label="Tu salud" className={cn(CARD, 'flex items-center gap-3 p-4')}>
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full text-em shadow-[inset_0_0_0_1px_rgb(44_44_44/0.14)]">
          <Heart className="size-[18px]" strokeWidth={1.6} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="font-medium">Tu salud</b>
          <span className="text-sm leading-[1.45] text-(--a-txt2)">{datos.permisoEl ? `Nos diste tu permiso el ${datos.permisoEl}.` : 'Aún no nos cuentas cómo llegas. Tu coach lo lee antes de tu clase.'}</span>
        </span>
        <Link href="/cuenta/salud" className={LIGA}>
          <span>{datos.permisoEl ? 'Actualizar' : 'Llenarlo'}</span>
        </Link>
      </section>
      <CerrarTodos />
      {/* `.f2-bc`: al centro en celular, a la izquierda en computadora; «Escríbenos» es una `.lnk` (44 px de alto). */}
      <p className="text-center text-sm leading-[1.45] text-(--a-txt2) lg:text-left">
        ¿Quieres borrar tu cuenta?{' '}
        {datos.waBorrarCuenta ? (
          <a href={datos.waBorrarCuenta} target="_blank" rel="noreferrer" className={LIGA}>
            <span>Escríbenos</span>
          </a>
        ) : (
          'Escríbenos'
        )}
      </p>
      <HojaDato
        dato={dato}
        datos={datos}
        onClose={() => setDato(null)}
        onListo={(d) => {
          setDato(null);
          router.refresh();
          avisar(DATOS[d].listo);
        }}
      />
      <HojaCorreo
        open={correo}
        actual={datos.correo}
        waTomado={datos.waCorreoTomado}
        onClose={() => setCorreo(false)}
        onListo={(nuevo) => {
          setCorreo(false);
          router.refresh();
          avisar(correoListo(nuevo));
        }}
      />
      {/* Fuera de todo lo que se anima con `transform`: lo `fixed` de adentro se mide contra la pantalla. */}
      <AvisoListo aviso={aviso} onClose={() => setAviso(null)} centrado />
    </div>
  );
}

import { ChevronRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CampanaPc } from '@/components/alumna/avisos/campana';
import { CabeceraCel } from '@/components/alumna/cabecera-cel';
import { ET } from '@/components/alumna/et';
import { ContrasenaCuenta, ContrasenaRenglon } from '@/components/alumna/cuenta/contrasena';
import { PaqueteFichas } from '@/components/alumna/cuenta/fichas';
import { MosaicoMenu } from '@/components/alumna/cuenta/mosaico';
import { TarjetaCelular } from '@/components/alumna/cuenta/tarjeta-celular';
import { ProximaClase } from '@/components/alumna/proxima-clase';
import { AppColumns } from '@/components/alumna/shell';
import { SignOutButton } from '@/components/alumna/sign-out-button';
import { db } from '@/db';
import { MENSAJE_NO_LLEGA, loadStudioContact, whatsappLink } from '@/lib/alumna/contacto';
import { CONTRASENA_ID, datosItem, menuGroups } from '@/lib/alumna/menu';
import { menuDe } from '@/lib/alumna/menu-pagos';
import { tieneContrasena } from '@/lib/alumna/contrasena-base';
import { loadProxima } from '@/lib/alumna/rail';
import { loadSaldoHoy } from '@/lib/alumna/saldo-hoy';
import { requireAlumna } from '@/lib/alumna/session';
import { cobrarEnLineaActivo } from '@/lib/compra/encender';
import { tieneRecibosEnLinea } from '@/lib/compra/recibos';
import { phoneWithCode } from '@/lib/phone';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Tu cuenta' };

/**
 * Un renglón que no sale con la app instalada (`soloSinInstalar`). Si era el primero de su tarjeta, el que sigue pierde
 * su línea de arriba (si no, la tarjeta empezaría con una línea).
 */
const SOLO_SIN_INSTALAR = '[@media(display-mode:standalone)]:hidden [@media(display-mode:standalone)]:first:[&+*]:pt-3! [@media(display-mode:standalone)]:first:[&+*]:before:hidden';
/** Un renglón del menú de celular. La línea de arriba ocupa 1 px: 13 arriba en vez de 12, como el borde del dibujo. */
const FILA =
  'relative flex min-h-14 items-center gap-3.5 px-4 py-3 outline-none not-first:pt-[13px] not-first:before:absolute not-first:before:inset-x-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-(--a-hair) hover:bg-background focus-visible:bg-background';

/**
 * Tu cuenta. En celular, una lista: tu nombre, tu paquete con sus fichas, el menú por grupos y «Cerrar sesión».
 * En computadora, un mosaico: tú, tu paquete, una tarjeta por renglón del menú, tu próxima clase, «LÜMA en tu celular»
 * y «Cerrar sesión». Los renglones salen de MENU (src/lib/alumna/menu.ts): cada paquete agrega el suyo.
 */
/**
 * «Pagos y recibos» (T5) sale con «Cobrar en línea» encendido o, apagado, si ya tiene recibos en línea (D1 y «Menores» del
 * plan; spec 3b §8). Con todo apagado y sin compras en línea, Tu cuenta queda como antes.
 */
async function conPagosYRecibos(studentId: string, now: Date): Promise<boolean> {
  if (await cobrarEnLineaActivo(db)) return true;
  return tieneRecibosEnLinea(db, studentId, now);
}

export default async function CuentaPage() {
  const alumna = await requireAlumna();
  // Si ya tiene contraseña (hay fila `credential`): el renglón dice «Cambiarla»; si no, «Crear una» (`k-cta-*`).
  const now = new Date();
  const [saldo, { proxima }, tiene, conPagos, { whatsapp }] = await Promise.all([loadSaldoHoy(alumna.id), loadProxima(db, alumna.id, now), tieneContrasena(db, alumna.id), conPagosYRecibos(alumna.id, now), loadStudioContact(db)]);
  const menu = menuDe({ conPagos });
  const datos = datosItem();
  const nombre = [alumna.name, alumna.lastName].filter(Boolean).join(' ');

  const yo = (
    <>
      <span aria-hidden className="grid size-[52px] shrink-0 place-items-center rounded-full bg-ink font-heading text-[22px] text-background lg:size-16 lg:text-[26px]">
        {alumna.name.slice(0, 1).toUpperCase()}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="font-heading text-(length:--a-l-h2) leading-[1.1] font-normal [overflow-wrap:anywhere] lg:text-[20px] lg:leading-6">{nombre}</b>
        {/* En computadora, el correo y el teléfono en un renglón, cortados con «…» si no caben (`.ln.pc .cu-yt .ch`, `k-cta-1024`). */}
        <span className="text-sm text-(--a-txt2) [overflow-wrap:anywhere] lg:truncate">{alumna.email}</span>
        {alumna.phone ? <span className="hidden text-sm text-(--a-txt2) lg:block lg:truncate">{phoneWithCode(alumna.phone)}</span> : null}
      </span>
    </>
  );

  return (
    <AppColumns>
      {/* El renglón «Contraseña» (aquí y en el mosaico) abre su hoja: la hoja y su aviso de «Listo» viven en `ContrasenaCuenta`. */}
      <ContrasenaCuenta tiene={tiene} correo={alumna.email} waCodigo={whatsapp ? whatsappLink(whatsapp.digits, MENSAJE_NO_LLEGA) : null}>
        <CabeceraCel />
        {/* En celular el título es el nombre de abajo: el h1 queda solo para el lector de pantalla. En computadora, el
            renglón del título con la campana al final (`ponCamp` del diseño). */}
        <header className="contents lg:flex lg:flex-row lg:items-end lg:justify-between lg:gap-4">
          <div className="contents lg:flex lg:flex-col lg:gap-1.5">
            <p data-apaga-con-aviso="pc" className={cn(ET, 'hidden lg:block')}>Hola, {alumna.name}</p>
            <h1 className="sr-only font-heading leading-[1.1] tracking-[-0.025em] lg:not-sr-only lg:text-[40px]">Tu cuenta</h1>
          </div>
          <CampanaPc />
        </header>

        {/* Todo lo de abajo va junto: 22 px entre partes en celular (26 hasta «Cerrar sesión») y 16 en computadora. */}
        <div className="flex flex-col gap-[22px] lg:gap-4">
          {/* Celular: tu nombre con tu inicial. */}
          <div className="flex items-center gap-3.5 lg:hidden">{yo}</div>

          {/* Computadora, arriba: tú (lleva a Mis datos cuando existe) y tu paquete, con su borde de 1 px transparente (`.tj` del
              dibujo, como las del mosaico): 150 de alto y el mosaico en 302 a 1280 (acceso, página 2, `k-cta-1280`). Columnas con
              `minmax(0,…)` (`.cu2-a`): el correo cortado en un renglón no ensancha la de la izquierda. */}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-stretch">
            {datos?.href ? (
              <Link href={datos.href} aria-label={`Mis datos: ${nombre}`} className="hidden items-center gap-4 rounded-[24px] border border-transparent bg-(--a-card) p-5 shadow-(--a-card-shadow) outline-none focus-visible:ring-2 focus-visible:ring-ink lg:flex">
                {yo}
                <span className="flex shrink-0 items-center gap-1 text-sm font-medium">
                  Mis datos
                  <ChevronRight aria-hidden className="size-5 text-(--a-txt2)" strokeWidth={1.6} />
                </span>
              </Link>
            ) : (
              <div className="hidden items-center gap-4 rounded-[24px] border border-transparent bg-(--a-card) p-5 shadow-(--a-card-shadow) lg:flex">{yo}</div>
            )}
            <PaqueteFichas saldo={saldo} />
          </div>

          <MosaicoMenu items={menu} />

          {/* Celular: el menú por grupos. */}
          {menuGroups(menu).map((group) => (
            <section key={group.id} aria-labelledby={`grupo-${group.id}`} className="flex flex-col gap-2.5 lg:hidden">
              <h2 id={`grupo-${group.id}`} className="px-1 font-sans text-xs leading-[18px] font-semibold tracking-[.2em] text-(--a-txt2) uppercase">
                {group.label}
              </h2>
              {/* `.cu-l.tj` y `.cf` de la línea (a-cta-390 de la 3e): 2 px arriba y abajo; cada renglón con 12 arriba y abajo,
                  y su línea arriba, metida 16 por lado (`::before`: el renglón se toca y se pinta de orilla a orilla). Con su
                  borde de 1 px transparente (`--l-borde`, como las de Mis datos) y a 10 de su etiqueta (`.cu-g`; 4c, grupo 9). */}
              <div className="overflow-hidden rounded-[24px] border border-transparent bg-(--a-card) py-0.5 shadow-(--a-card-shadow)">
                {group.items.map((item) =>
                  item.id === CONTRASENA_ID || !item.href ? (
                    <ContrasenaRenglon key={item.id} como="fila" className={FILA} />
                  ) : (
                    <Link key={item.id} href={item.href} className={cn(FILA, item.soloSinInstalar && SOLO_SIN_INSTALAR)}>
                      <span aria-hidden className="grid w-6 shrink-0 place-items-center">
                        <item.icon className="size-5" strokeWidth={1.6} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-px">
                        <span className="font-medium">{item.title}</span>
                        {/* Un renglón, cortado con «…» si no cabe (`h-cta-360`). */}
                        <span className="truncate text-sm leading-[1.45] text-(--a-txt2)">{item.detail}</span>
                      </span>
                      <ChevronRight aria-hidden className="size-[18px] shrink-0 text-(--a-txt2)" strokeWidth={1.6} />
                    </Link>
                  ),
                )}
              </div>
            </section>
          ))}

          {/* Computadora, abajo: tu próxima clase (si tienes) junto a «LÜMA en tu celular». */}
          <div className={cn('hidden gap-4 lg:grid', proxima ? 'lg:grid-cols-[5fr_7fr]' : 'lg:grid-cols-1')}>
            {proxima ? <ProximaClase proxima={proxima} idTitulo="cuenta-proxima" nivel="h2" /> : null}
            <TarjetaCelular />
          </div>

          <div className="flex flex-col gap-3 mt-1 lg:flex-row lg:items-center lg:gap-4">
            {/* En computadora, a la medida de su texto (`.btn.sec` de a-cta-1280: 32 por lado). */}
            <div className="lg:w-fit lg:max-w-64 lg:shrink-0">
              <SignOutButton />
            </div>
            <p className="hidden text-sm text-(--a-txt2) [overflow-wrap:anywhere] lg:block">Entraste con {alumna.email}</p>
          </div>
        </div>
      </ContrasenaCuenta>
    </AppColumns>
  );
}

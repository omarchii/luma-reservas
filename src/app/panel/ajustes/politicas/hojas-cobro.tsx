'use client';

import { Clock, CreditCard, Plus, Timer, User } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useReducer, useState } from 'react';
import { BotonesHoja, HojaD33, NumeroGrande, NumerosGrandes, Pie } from '@/components/panel/hoja-d33';
import { avisarListo } from '@/components/panel/listo';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/action-result';
import type { FormaEnLinea } from '@/lib/dinero/reglas';
import { brinco, intentar, textoDeFallo } from '@/lib/panel/ajustes-comun';
import {
  APAGANDO,
  APOYO_APAGAR,
  APOYO_COBRO,
  APOYO_ENCENDER,
  APOYO_FORMAS,
  APOYO_LUGAR,
  CAMBIA_EL_NUMERO,
  ENCENDIENDO,
  LISTO_APAGADO,
  LISTO_ENCENDIDO,
  NOMBRE_FORMA,
  NO_APAGAR,
  NO_ENCENDER,
  PARA_PAGAR,
  PREGUNTA_APAGAR,
  PREGUNTA_COBRO,
  PREGUNTA_ENCENDER,
  PREGUNTA_FORMAS,
  PREGUNTA_LUGAR,
  SI_APAGAR,
  SI_ENCENDER,
  SU_LUGAR,
  bajoMinutos,
  botonFormas,
  controlesMinutos,
  esMotivo,
  listoCobro,
  listoFormas,
  listoLugar,
  minTexto,
  minutosReductor,
  noOfrecida,
  pastillasFormas,
  topeTexto,
  yaNoOfrece,
  type CualNumero,
} from '@/lib/panel/ajustes/cobro-en-linea';
import { cn } from '@/lib/utils';
import { cambiarCobroEnLineaAction, guardarMinutosApartadoAction } from './actions-cobro';
import { BotonPaso } from './hoja-regla';

/*
 * Las hojas de «Cobro en línea» (H9; dibujo aprobado el 2026-12-20, 1797790293-4a3b; `p16b.js`, `p16cob`). En celular suben
 * de abajo (tope 85 %); desde 600, ventana al centro (`HojaD33`). Las dos preguntas del interruptor le llegan a las alumnas
 * (les ponen o les quitan los botones de comprar): van con su «No…» y sin ✕ (D-67, D-69). Las de los renglones son
 * formularios que solo salen: con ✕ y sin negación. Mientras guarda, ninguna se cierra ni lleva ✕. Los errores van solos,
 * en lugar del renglón de apoyo (D-54, lo hace `HojaD33`).
 */

type Abierta = { open: boolean; onOpenChange: (o: boolean) => void };

/**
 * Con ícono arriba, la ✕ queda a la altura del ícono y el título usa todo el ancho de la hoja (`p16cob`: `hoja8` con
 * `.p9-x` en su esquina, p9-inicio.css:11-13, sin apartar el título): se quitan los 36 a cada lado que la `Sheet` le deja a
 * la ✕. El título empieza a 100 de arriba y la ✕ acaba a 56 (60 en tableta): no se tocan.
 */
const TITULO_A_TODO_ANCHO = '[&_div:has(>[data-icono])]:px-0';

/** «¿Encender el cobro en línea?» o «¿Apagar el cobro en línea?» (`b1hoja`, `.p16b-hq`). */
export function HojaPregunta({ encender, cobro, lugar, open, onOpenChange }: Abierta & { encender: boolean; cobro: number; lugar: number }) {
  const router = useRouter();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Al encender ya no se podía (el motivo apareció entre que se abrió la página y se confirmó): «Sí, encender» se apaga.
  const [yaNo, setYaNo] = useState(false);

  async function confirmar() {
    if (guardando) return;
    setGuardando(true);
    setError(null);
    const r = await intentar(() => cambiarCobroEnLineaAction({ activo: encender }));
    setGuardando(false);
    if (r?.ok) {
      avisarListo(encender ? LISTO_ENCENDIDO : LISTO_APAGADO); // sin «Deshacer»: ya preguntó
      return onOpenChange(false);
    }
    setError(textoDeFallo(r));
    if (r && esMotivo(r.field)) {
      setYaNo(true);
      router.refresh(); // el renglón de atrás, con su motivo
    }
  }

  return (
    <HojaD33
      open={open}
      onOpenChange={(o) => (o || !guardando) && onOpenChange(o)}
      sinSalida={false}
      icono={<CreditCard />}
      titulo={encender ? PREGUNTA_ENCENDER : PREGUNTA_APAGAR}
      apoyo={[
        <Pie key="apoyo" icono={<CreditCard />}>
          {encender ? APOYO_ENCENDER : APOYO_APAGAR}
        </Pie>,
      ]}
      error={error}
      botones={
        <BotonesHoja
          principal={
            guardando ? (
              <Button loading>{encender ? ENCENDIENDO : APAGANDO}</Button>
            ) : (
              <Button disabled={yaNo} onClick={confirmar}>
                {encender ? SI_ENCENDER : SI_APAGAR}
              </Button>
            )
          }
          secundario={
            guardando ? null : (
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                {encender ? NO_ENCENDER : NO_APAGAR}
              </Button>
            )
          }
        />
      }
    >
      {encender ? (
        // Los dos números (`b1nums`, de lado a lado: `.p16b-hq .b1-nums{width:100%}`).
        <NumerosGrandes>
          <NumeroGrande valor={minTexto(cobro)} etiqueta={PARA_PAGAR} icono={<Clock />} />
          <NumeroGrande valor={minTexto(lugar)} etiqueta={SU_LUGAR} icono={<Timer />} />
        </NumerosGrandes>
      ) : null}
    </HojaD33>
  );
}

/**
 * «¿Cuánto tiene para pagar?» (15 a 60) o «¿Cuánto se le guarda su lugar?» (5 a 20), de 5 en 5 (`p16num`, la `b3-num` de
 * Políticas): el pago nunca baja del lugar y el lugar nunca sube del pago (`otro`, lo de ahora: si alguien lo cambia, la
 * lista se vuelve a leer y llega aquí). En el tope que pone el otro, el renglón de apoyo dice por qué. El «Listo» lleva
 * «Deshacer», como los números de Políticas; sin «Desde cuándo»: vale al momento y no toca las compras abiertas.
 */
export function HojaMinutos({ cual, hoy, otro, open, onOpenChange }: Abierta & { cual: CualNumero; hoy: number; otro: number }) {
  const router = useRouter();
  // El número y el choque (alguien cambió el otro número mientras tanto: hasta que cambie el suyo, el botón y el paso hacia
  // el otro, apagados).
  const [{ valor, choque }, cambiar] = useReducer(minutosReductor, { valor: hoy, choque: false });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { menos, mas, boton } = controlesMinutos(cual, valor, hoy, otro, choque);
  const tope = topeTexto(cual, valor, otro);
  // Las dos acciones, con lo mismo de regreso: lo que valía antes (para «Deshacer»).
  async function guardarLo(v: number): Promise<ActionResult<{ antes: number }>> {
    const r = cual === 'cobro' ? await cambiarCobroEnLineaAction({ minutosCobro: v }) : await guardarMinutosApartadoAction({ minutos: v });
    if (!r.ok) return r;
    return { ok: true, data: { antes: 'lectura' in r.data ? r.data.antes.minutosCobro : r.data.antes } };
  }

  const cambiaA = (v: number) => {
    if (guardando) return;
    cambiar({ tipo: 'cambia', valor: v });
    setError(null);
  };

  async function guardar() {
    if (guardando || boton === null) return;
    setGuardando(true);
    setError(null);
    const r = await intentar(() => guardarLo(valor));
    setGuardando(false);
    if (r?.ok) {
      const { antes } = r.data;
      const texto = cual === 'cobro' ? listoCobro(valor) : listoLugar(valor);
      avisarListo(texto, antes === valor ? undefined : () => guardarLo(antes));
      return onOpenChange(false);
    }
    setError(textoDeFallo(r));
    if (r?.field === 'minutosCobro' || r?.field === 'minutosApartado') {
      cambiar({ tipo: 'choque' });
      router.refresh(); // el otro número, como está ahora
    }
  }

  return (
    <HojaD33
      open={open}
      onOpenChange={(o) => (o || !guardando) && onOpenChange(o)}
      sinSalida={!guardando}
      className={TITULO_A_TODO_ANCHO}
      icono={<Clock />}
      titulo={cual === 'cobro' ? PREGUNTA_COBRO : PREGUNTA_LUGAR}
      apoyo={[
        tope ? (
          <Pie key="tope" icono={<Timer />}>
            {tope}
          </Pie>
        ) : (
          <Pie key="apoyo" icono={cual === 'cobro' ? <User /> : <Timer />}>
            {cual === 'cobro' ? APOYO_COBRO : APOYO_LUGAR}
          </Pie>
        ),
      ]}
      error={error}
      botones={
        <BotonesHoja
          principal={
            guardando ? (
              <Button loading>Guardando…</Button>
            ) : boton === null ? (
              <Button disabled>{CAMBIA_EL_NUMERO}</Button>
            ) : (
              <Button onClick={guardar}>{boton}</Button>
            )
          }
        />
      }
    >
      {/* b3-num (p3-linea.css:67-70): 18 de espacio, el centro de 170, el valor 30/1.15 en serif y «Hoy: …» 14 secundaria. */}
      <div className="flex items-center justify-center gap-[1.125rem]">
        <BotonPaso etiqueta="Menos" onClick={menos === null ? null : () => cambiaA(menos)}>
          <span aria-hidden className="text-[1.375rem] leading-none">
            −
          </span>
        </BotonPaso>
        <p aria-live="polite" className="flex min-w-[10.625rem] shrink flex-col items-center gap-0.5 text-center">
          <b className="font-heading text-[1.875rem] leading-[1.15] font-normal">{minTexto(valor)}</b>
          <span className="text-sm whitespace-nowrap text-muted-ink">{bajoMinutos(valor, hoy)}</span>
        </p>
        <BotonPaso etiqueta="Más" onClick={mas === null ? null : () => cambiaA(mas)}>
          <Plus />
        </BotonPaso>
      </div>
    </HojaD33>
  );
}

/**
 * «¿Con qué pueden pagar?» (`.p16b-fs`, p16b.css:9-11): las formas que ofrece Conekta, en pastillas que se marcan, dos por
 * renglón en celular; una elegida que Conekta ya no ofrece sale al final, para quitarla, y el error lo dice. Sin «Deshacer».
 */
export function HojaFormas({ hoy, ofrece, open, onOpenChange }: Abierta & { hoy: FormaEnLinea[]; ofrece: FormaEnLinea[] }) {
  const quieta = useReducedMotion();
  const router = useRouter();
  const [sel, setSel] = useState<FormaEnLinea[]>(hoy);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const boton = botonFormas(hoy, sel, ofrece);
  const fuera = noOfrecida(ofrece, sel);
  const errorVisible = error ?? (fuera ? yaNoOfrece(fuera) : null);

  async function guardar() {
    if (guardando || !boton.puede) return;
    setGuardando(true);
    setError(null);
    const r = await intentar(() => cambiarCobroEnLineaAction({ formas: sel }));
    setGuardando(false);
    if (r?.ok) {
      avisarListo(listoFormas(sel));
      return onOpenChange(false);
    }
    setError(textoDeFallo(r));
    if (r?.field === 'formas') router.refresh(); // lo que ofrece Conekta, como está ahora
  }

  return (
    <HojaD33
      open={open}
      onOpenChange={(o) => (o || !guardando) && onOpenChange(o)}
      sinSalida={!guardando}
      className={TITULO_A_TODO_ANCHO}
      icono={<CreditCard />}
      titulo={PREGUNTA_FORMAS}
      apoyo={[
        <Pie key="apoyo" icono={<CreditCard />}>
          {APOYO_FORMAS}
        </Pie>,
      ]}
      error={errorVisible}
      botones={
        <BotonesHoja
          principal={
            guardando ? (
              <Button loading>Guardando…</Button>
            ) : (
              <Button disabled={!boton.puede} onClick={guardar}>
                {boton.texto}
              </Button>
            )
          }
        />
      }
    >
      <div role="group" aria-label="Formas de pago" className="flex w-full flex-wrap justify-center gap-2">
        {pastillasFormas(ofrece, [...hoy, ...sel]).map((f) => {
          const on = sel.includes(f);
          return (
            <motion.button
              key={f}
              type="button"
              aria-pressed={on}
              onClick={() => {
                if (guardando) return;
                setSel((s) => (s.includes(f) ? s.filter((x) => x !== f) : [...s, f]));
                setError(null);
              }}
              {...brinco(quieta, on)}
              className={cn(
                'inline-flex min-h-12 flex-[1_1_calc(50%-8px)] items-center justify-center rounded-[14px] px-3.5 text-[0.9375rem] font-medium whitespace-nowrap outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-colors motion-safe:duration-300',
                on ? 'bg-primary text-primary-foreground' : 'bg-surface text-ink inset-ring-[1.5px] inset-ring-line-2 lg:hover:bg-arena',
              )}
            >
              {NOMBRE_FORMA[f]}
            </motion.button>
          );
        })}
      </div>
    </HojaD33>
  );
}

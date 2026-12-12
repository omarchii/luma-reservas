'use client';

import { ChevronRight, Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { avisarListo } from '@/components/panel/listo';
import { Switch } from '@/components/ui/switch';
import { CURVA_UI } from '@/lib/curva';
import type { PreviaSacar, ReformerVista, ReformersVista } from '@/lib/equipo/reformers';
import { conDetalle, intentar, loNuevo, textoDeFallo } from '@/lib/panel/ajustes-comun';
import { cn } from '@/lib/utils';
import { previaSacarAction, volverAUsarAction } from '../actions';
import { HojaNombre, HojaNuevo, HojaSacar } from './hojas-reformer';
import { DOS_TARJETAS, NO_SE_CARGO, detalleReformer, resumenSalon, textoListoDentro } from './logica';

const orden = (n: number) => ({ '--i': n }) as CSSProperties;
const TARJETA = 'rise rounded-card bg-surface shadow-card';
const TOCABLE = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:ease-ui motion-safe:active:scale-[.98]';
/** El renglón se pinta al pasar el ratón (p5-v2.css:28-29), igual que `RenglonLiga`. */
const PINTA = 'absolute -inset-x-3 inset-y-[3px] rounded-[1rem] bg-background opacity-0 motion-safe:transition-opacity motion-safe:duration-250 motion-safe:ease-ui';
/**
 * Mientras llegan los números de «¿Sacar de uso…?», un aro chico gira en la perilla del interruptor (grupo F,
 * `.b3-sw.e3-va i::after`, hojas.css:114-115): 16 de 24, línea de 2 en carbón al 20 % y su orilla de arriba en carbón,
 * una vuelta en .8 s; con movimiento reducido, quieto.
 */
const ARO =
  '[&_[data-slot=switch-thumb]]:relative [&_[data-slot=switch-thumb]]:after:absolute [&_[data-slot=switch-thumb]]:after:inset-1 [&_[data-slot=switch-thumb]]:after:rounded-full [&_[data-slot=switch-thumb]]:after:border-2 [&_[data-slot=switch-thumb]]:after:border-ink/20 [&_[data-slot=switch-thumb]]:after:border-t-ink [&_[data-slot=switch-thumb]]:after:motion-safe:animate-[spin_0.8s_linear_infinite]';

type QueHoja = { tipo: 'nombre'; reformerId: string } | { tipo: 'sacar'; reformerId: string; previa: PreviaSacar } | { tipo: 'nuevo' };

export function VistaReformers({ vista: deLaPagina }: { vista: ReformersVista }) {
  // Lo que llegó con «Alguien cambió esto mientras lo veías.»: vale hasta que la página traiga algo más nuevo.
  const [choque, setChoque] = useState<{ sobre: ReformersVista; actual: ReformersVista } | null>(null);
  const vista = choque?.sobre === deLaPagina ? choque.actual : deLaPagina;
  // La página de ahora, para lo que termina después de esperar al servidor (mientras, pudo llegar una más nueva).
  const pagina = useRef(deLaPagina);
  useEffect(() => {
    pagina.current = deLaPagina;
  });
  const alChocar = (actual: ReformersVista) => setChoque({ sobre: pagina.current, actual });

  // `vez`: cada vez que se abre, la hoja empieza de nuevo. Al cerrarse se queda montada mientras baja.
  const [hoja, setHoja] = useState<(QueHoja & { vez: number }) | null>(null);
  const [abierta, setAbierta] = useState(false);
  const abrir = (h: QueHoja) => {
    setHoja({ ...h, vez: (hoja?.vez ?? 0) + 1 });
    setAbierta(true);
    setErrores({});
  };
  const elegido = hoja && hoja.tipo !== 'nuevo' ? vista.reformers.find((r) => r.id === hoja.reformerId) : undefined;

  // Volver a ponerlo en uso no pregunta: el interruptor corre al tocarlo y, si falla, regresa solo con su error abajo.
  // Cada reformer lleva lo suyo: `va` mientras espera y, ya guardado, la página sobre la que se guardó (se ve en uso
  // hasta que llega la siguiente, que ya lo trae así).
  const [volviendo, setVolviendo] = useState<Record<string, 'va' | ReformersVista | null>>({});
  const [errores, setErrores] = useState<Record<string, string | null>>({});
  const vuelve = (r: ReformerVista) => !r.inUse && (volviendo[r.id] === 'va' || volviendo[r.id] === deLaPagina);
  async function volver(r: ReformerVista) {
    setErrores((e) => ({ ...e, [r.id]: null }));
    setVolviendo((v) => ({ ...v, [r.id]: 'va' }));
    const res = await intentar(() => volverAUsarAction({ reformerId: r.id, marca: r.marca }));
    setVolviendo((v) => ({ ...v, [r.id]: res?.ok ? pagina.current : null }));
    if (res?.ok) {
      avisarListo(textoListoDentro(r.number));
      return;
    }
    const nuevo = loNuevo<ReformersVista>(res);
    if (nuevo) alChocar(nuevo);
    setErrores((e) => ({ ...e, [r.id]: textoDeFallo(res) }));
  }
  // Sacarlo de uso pregunta, y la hoja se abre ya con los números (grupo F, `e3-espera`): mientras llegan, el interruptor
  // espera con su aro; si no llegan, el error va bajo su renglón y el interruptor se queda como estaba. Si ya no hay nada
  // que sacar (otra persona lo sacó o es el único en uso), la hoja lo dice y la página se vuelve a leer.
  const router = useRouter();
  const [cargando, setCargando] = useState<string | null>(null);
  async function cargar(r: ReformerVista) {
    setErrores((e) => ({ ...e, [r.id]: null }));
    setCargando(r.id);
    const res = await intentar(() => previaSacarAction({ reformerId: r.id }));
    setCargando(null);
    if (!res?.ok) {
      setErrores((e) => ({ ...e, [r.id]: res && conDetalle(res.message) ? res.message : NO_SE_CARGO }));
      return;
    }
    if (res.data.estado !== 'lista') router.refresh();
    abrir({ tipo: 'sacar', reformerId: r.id, previa: res.data });
  }
  // Mientras llegan los números de «¿Sacar de uso…?», las otras hojas no se abren: al llegar, esa hoja reemplazaría a la
  // que se abrió sin aviso.
  const abrirOtra = (h: Exclude<QueHoja, { tipo: 'sacar' }>) => {
    if (!cargando) abrir(h);
  };
  function alTocar(r: ReformerVista, on: boolean) {
    // Doble toque al volver a ponerlo: el segundo no es «sacarlo de uso». Mientras llegan los números, otro toque no hace nada.
    if (vuelve(r) || cargando) return;
    if (on) void volver(r);
    else void cargar(r);
  }

  return (
    <div className={DOS_TARJETAS}>
      <Salon vista={vista} />

      {/* La lista (.b3-tj y .b3-r, p3-linea.css:41-48). */}
      <section aria-label="Cada reformer" className={cn(TARJETA, 'px-5 py-2 lg:px-6 lg:py-2.5')} style={orden(2)}>
        <ul className="divide-y divide-line">
          {vista.reformers.map((r) => (
            // 64 de paso con la línea adentro (.b3-r{min-height:64px;padding:8px 0}, p3-linea.css): la línea de arriba se come
            // un píxel del aire de arriba; el primero, sin línea, lleva sus 8. Con error, el renglón se ajusta a su texto
            // (.b3-r.e3-con, hojas.css:117): el nombre sube 4 (lo que el botón de 48 le deja arriba) y el error va pegado.
            <li key={r.id} data-reformer={r.number} className={cn('group/fila relative pb-2', errores[r.id] ? 'pt-1 first:pt-[5px]' : 'pt-[7px] first:pt-2')}>
              <span aria-hidden className={cn(PINTA, '[@media(hover:hover)]:group-has-[[data-donde]:hover]/fila:opacity-100')} />
              <div className="relative flex items-center gap-3">
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-arena font-heading text-base">
                  {r.number}
                </span>
                <button
                  type="button"
                  data-donde=""
                  aria-label={`Cambiar dónde está el reformer ${r.number}`}
                  onClick={() => abrirOtra({ tipo: 'nombre', reformerId: r.id })}
                  className={cn('flex min-h-12 min-w-0 flex-1 flex-col justify-center gap-px rounded-lg text-left', TOCABLE)}
                >
                  <b className="text-base leading-[1.3] font-medium">Reformer {r.number}</b>
                  <span className="text-sm leading-[1.35] wrap-anywhere text-muted-ink">{detalleReformer(r)}</span>
                </button>
                {/* Sin `disabled` mientras vuelve o carga: apagado, el interruptor pinta un candado (ui/switch.tsx). */}
                <Switch
                  checked={r.inUse || vuelve(r)}
                  aria-busy={vuelve(r) || cargando === r.id || undefined}
                  aria-label={`Reformer ${r.number} en uso`}
                  onCheckedChange={(on) => alTocar(r, on)}
                  className={cn(cargando === r.id && ARO)}
                />
              </div>
              {errores[r.id] && (
                // Pegado bajo el nombre (los 4 que el botón de 48 deja abajo) y 8 abajo (.e3-rerr{padding:0 0 8px 48px}).
                <p role="alert" className="mece relative -mt-1 pb-2 pl-12 text-sm leading-[1.35] font-medium text-em">
                  {errores[r.id]}
                </p>
              )}
            </li>
          ))}
          <li>
            <button type="button" onClick={() => abrirOtra({ tipo: 'nuevo' })} className={cn('group relative flex min-h-16 w-full items-center gap-3 rounded-lg py-2 text-left', TOCABLE)}>
              <span aria-hidden className={cn(PINTA, 'group-hover:opacity-100')} />
              {/* El círculo del ícono: 40, marfil con línea fina, ícono de 20 (.d-ci, libre-d.css:20-21). */}
              <span aria-hidden className="relative grid size-10 shrink-0 place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)]">
                <Plus className="size-5" strokeWidth={1.8} />
              </span>
              <span className="relative flex-1 text-base leading-[1.3] font-medium">Agregar un reformer</span>
              <ChevronRight
                aria-hidden
                className="relative size-[1.125rem] shrink-0 text-muted-ink group-hover:translate-x-1 group-hover:text-ink motion-safe:transition-[translate,color] motion-safe:duration-250 motion-safe:ease-ui"
              />
            </button>
          </li>
        </ul>
      </section>

      {hoja?.tipo === 'nombre' && elegido && <HojaNombre key={hoja.vez} reformer={elegido} open={abierta} onOpenChange={setAbierta} alChocar={alChocar} />}
      {hoja?.tipo === 'sacar' && elegido && <HojaSacar key={hoja.vez} reformer={elegido} previa={hoja.previa} open={abierta} onOpenChange={setAbierta} alChocar={alChocar} />}
      {hoja?.tipo === 'nuevo' && <HojaNuevo key={hoja.vez} vista={vista} open={abierta} onOpenChange={setAbierta} alChocar={alChocar} />}
    </div>
  );
}

/**
 * El salón (.b3-sal, p3-linea.css:130-136): los reformers en fila, de 46 por 128, que se encogen para caber; el que está
 * fuera de uso, con línea punteada. Con más de ocho ya no se leería el número: bajan de renglón.
 */
function Salon({ vista }: { vista: ReformersVista }) {
  const quieta = useReducedMotion();
  const resumen = resumenSalon(vista);
  return (
    <section className={cn(TARJETA, 'flex flex-col gap-3.5 p-5 lg:p-6')} style={orden(1)}>
      {/* De qué lado está cada cosa (.b3-sal-e con dos .d-et, p3-linea.js:163). El lector ya tiene el salón en su etiqueta. */}
      <div aria-hidden className="flex justify-between">
        <span className={EYEBROW_CLASS}>Entrada</span>
        <span className={EYEBROW_CLASS}>Ventanal</span>
      </div>
      <div role="img" aria-label={`El salón: ${resumen}`} className={cn('flex justify-center gap-3', vista.reformers.length > 8 && 'flex-wrap')}>
        <AnimatePresence initial={false}>
          {vista.reformers.map((r) => (
            <motion.span
              key={r.id}
              aria-hidden
              data-en-uso={r.inUse}
              // Uno nuevo entra creciendo; al salir de uso o volver, un brinquito. Los dos estados piden pasos distintos
              // ([.94, 1] y [.95, 1]) para que Motion vea un cambio: con los mismos valores no se movería.
              initial={quieta ? false : { opacity: 0, scale: 0.9 }}
              // Con movimiento reducido, la misma forma sin pasos: así el servidor y el navegador pintan lo mismo.
              animate={{ opacity: 1, scale: quieta ? 1 : r.inUse ? [0.94, 1] : [0.95, 1] }}
              transition={{ duration: 0.22, ease: CURVA_UI }}
              className={cn(
                'grid h-32 min-w-0 flex-[0_1_2.875rem] place-items-center rounded-[0.875rem] font-heading text-xl',
                r.inUse ? 'bg-arena' : 'border-[1.5px] border-dashed border-line-2 text-muted-ink',
              )}
            >
              {r.number}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>
      <p aria-hidden className="text-center text-sm text-muted-ink">
        {resumen}
      </p>
    </section>
  );
}

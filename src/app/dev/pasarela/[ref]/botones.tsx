'use client';

// Los botones de la página de prueba del simulado (E6). Cada uno manda su acción a la ruta del simulado (C2), que firma
// el aviso con la llave de prueba y lo manda por la misma ruta que la pasarela real (spec del dinero §6). Herramienta de
// pruebas, solo en desarrollo: HTML simple, sin piezas del kit (OK del usuario para hacerla sin dibujo, en el estado del 3a).
// Solo importa tipos del esquema y del simulado: la lista de motivos llega de la página, para no traer Drizzle al navegador.
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { MotivoRechazo } from '@/db/schema';
import { safeUrl } from '@/lib/email/layout';
import type { AccionSimulado } from '@/lib/pagos/simulado';
import { isUuid } from '@/lib/validation';

/** Lo que dice cada botón: las de la spec del dinero (§6) con su nombre; las demás, lo que simulan (spec 3b, S6). */
export const ETIQUETAS: Record<AccionSimulado, string> = {
  pagar: 'Pagar',
  pagar_tarde: 'Pagado a tiempo con aviso tarde',
  en_proceso: 'Dejar en proceso',
  rechazar_intento: 'Rechazar el intento (el cobro sigue)',
  rechazar: 'Rechazar',
  vencer: 'Que venza',
  no_contestar: 'No contestar',
  aviso_doble: 'Mandar el aviso dos veces',
  otro_monto: 'Aviso con otro monto',
  reembolso_hecho: 'Reembolso hecho',
  reembolso_fallido: 'Reembolso fallido',
  reembolso_tarde: 'Reembolso que tarda',
  reembolso_externo: 'Reembolso hecho fuera',
  contracargo: 'Contracargo',
  reembolso_revertido: 'Reembolso revertido',
  spei_recibido: 'SPEI recibido',
  spei_sin_clabe: 'SPEI sin CLABE conocida',
};

/** Las únicas acciones que llevan motivo (con otra, la ruta de C2 da 400). */
export const CON_MOTIVO: readonly AccionSimulado[] = ['rechazar_intento', 'rechazar'];

export type Respuesta = { status: number; texto: string };
export type DatosAccion = { montoCents?: number; motivo?: MotivoRechazo };

/** Lo que acompaña a la acción: el monto si se escribió; el motivo, si se escogió y la acción es un rechazo. */
export function datosDe(accion: AccionSimulado, montoCents: number | null, motivo: MotivoRechazo | null): DatosAccion {
  return {
    ...(montoCents === null ? {} : { montoCents }),
    ...(motivo !== null && CON_MOTIVO.includes(accion) ? { motivo } : {}),
  };
}

/** Manda la acción a la ruta del simulado y contesta su código y su texto (recortado), tal cual. */
export async function mandarAccion(refCargo: string, accion: AccionSimulado, datos: DatosAccion, f: typeof fetch = fetch): Promise<Respuesta> {
  const res = await f(`/api/pagos/simulado/${encodeURIComponent(refCargo)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ accion, ...datos }),
  });
  return { status: res.status, texto: (await res.text()).slice(0, 300) };
}

/**
 * Las acciones tras las que la pasarela de prueba regresa a la compra, como la de verdad al terminar en su página (T0 del
 * plan de las pantallas de la compra): pagó, el intento no pasó o el cobro venció.
 */
export const ACCIONES_QUE_VUELVEN: readonly AccionSimulado[] = ['pagar', 'rechazar_intento', 'vencer'];

/**
 * La dirección a la que regresa: solo la compra de la app de la alumna (`origen` + `/compra/<uuid>`, la de
 * `direccionDeCompra`, que ya trae `?volvio=1`). Regresa a esa misma dirección, con su consulta, sin agregar nada (revisión de T0, I1;
 * qué hace Conekta con la consulta de `success_url` no se sabe: ver src/lib/compra/volver.ts). El ancla no viaja. Cualquier otra cosa (otro origen, otra ruta, varias,
 * nada), null: los botones se quedan aquí.
 */
export function volverDeLaPasarela(volver: string | string[] | undefined, origen: string): string | null {
  if (typeof volver !== 'string' || safeUrl(volver) === '#') return null;
  let url: URL;
  let deLaAlumna: URL;
  try {
    url = new URL(volver);
    deLaAlumna = new URL(origen);
  } catch {
    return null;
  }
  if (url.origin !== deLaAlumna.origin) return null;
  const m = /^\/compra\/([^/]+)$/.exec(url.pathname);
  if (!m || !isUuid(m[1])) return null;
  return `${url.origin}/compra/${m[1]}${url.search}`;
}

/** A dónde va la página tras una acción: a la compra si la acción es de las que regresan y se hizo (2xx); si no, null. */
export function adondeVolver(accion: AccionSimulado, status: number, volverA: string | null): string | null {
  return volverA && ACCIONES_QUE_VUELVEN.includes(accion) && status >= 200 && status < 300 ? volverA : null;
}

/** El monto escrito, en centavos: vacío es «sin monto»; lo que no sea un entero mayor que 0 se dice. */
export function leerMonto(texto: string): { montoCents: number | null; mal: boolean } {
  const t = texto.trim();
  if (t === '') return { montoCents: null, mal: false };
  const n = Number(t);
  return Number.isInteger(n) && n > 0 ? { montoCents: n, mal: false } : { montoCents: null, mal: true };
}

/** `volverA`: la compra a la que regresa tras pagar, rechazar el intento o vencer (`volverDeLaPasarela`); null, se queda. */
export function Botones({
  refCargo,
  acciones,
  motivos,
  volverA = null,
}: {
  refCargo: string;
  acciones: readonly AccionSimulado[];
  motivos: readonly MotivoRechazo[];
  volverA?: string | null;
}) {
  const router = useRouter();
  const [monto, setMonto] = useState('');
  const [motivo, setMotivo] = useState<MotivoRechazo | ''>('');
  const [respuesta, setRespuesta] = useState('');
  const [enviando, startTransition] = useTransition();

  const mandar = (accion: AccionSimulado) => {
    const { montoCents, mal } = leerMonto(monto);
    if (mal) {
      setRespuesta('El monto va en centavos: un número entero mayor que 0.');
      return;
    }
    startTransition(async () => {
      try {
        const r = await mandarAccion(refCargo, accion, datosDe(accion, montoCents, motivo === '' ? null : motivo));
        setRespuesta(`${ETIQUETAS[accion]}: ${r.status} ${r.texto}`.trim());
        const destino = adondeVolver(accion, r.status, volverA);
        if (destino) {
          window.location.assign(destino);
          return;
        }
      } catch (err) {
        setRespuesta(`${ETIQUETAS[accion]}: no se pudo mandar (${err instanceof Error ? err.message : String(err)})`);
      }
      router.refresh();
    });
  };

  return (
    <section className="flex flex-col gap-4" data-volver={volverA ?? undefined}>
      <label className="flex flex-col gap-1">
        Monto en centavos (solo para las acciones que lo usan)
        <input className="border px-2 py-1" inputMode="numeric" value={monto} onChange={(e) => setMonto(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1">
        Motivo del rechazo (solo para los dos rechazos)
        <select className="border px-2 py-1" value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoRechazo | '')}>
          <option value="">Sin motivo (técnico)</option>
          {motivos.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        {acciones.map((a) => (
          <button key={a} type="button" className="border px-3 py-1" disabled={enviando} onClick={() => mandar(a)}>
            {ETIQUETAS[a]}
          </button>
        ))}
      </div>
      <p role="status">{respuesta}</p>
    </section>
  );
}

'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { ActionResult } from '@/lib/action-result';
import { intentar, loNuevo, NO_SE_GUARDO, textoDeFallo } from '@/lib/panel/ajustes-comun';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { permissionPhrase } from '@/lib/permissions/describe';
import type { PermisosDe, Regreso } from '@/lib/permissions/puesto';
import { cambiarPuestoAction, regresarAPuestoAction, restaurarPermisosAction, setPermissionAction } from '../actions';
import { distintosDe, type CuentaVista } from './cuenta';
import { alVerPuesto, avisarConDeshacer, cerrarDeshacer, enFila, YA_CAMBIO_SU_PUESTO } from './fila-de-cuenta';

const NINGUNO: ReadonlySet<PermissionKey> = new Set();
const firmaDe = (permisos: readonly PermissionKey[]) => [...permisos].sort().join(',');

/**
 * Lo que puede hacer una persona, mientras se ve su cuenta. Un interruptor cambia en cuanto se toca y se guarda en fila; si
 * falla, regresa y `error` dice por qué. Lo del servidor manda en cuanto no hay nada en camino. Vive en la cuenta entera (no
 * en la lista de permisos) para que «Permisos · N» cuente lo mismo y no se pierda nada al cambiar de pestaña en celular.
 */
export function usePermisos(cuenta: CuentaVista, esTuya: boolean) {
  const router = useRouter();
  const { id, nombre, puesto } = cuenta;
  const firma = firmaDe(cuenta.permisos);
  /** Con qué permisos del servidor se pintó la lista; null: algo falló y hay que volver a pintarlos. */
  const [vista, setVista] = useState<string | null>(firma);
  const [prendidos, setPrendidos] = useState<ReadonlySet<PermissionKey>>(() => new Set(cuenta.permisos));
  const [enCamino, setEnCamino] = useState(0);
  /** Los que se están guardando o esperan su turno: un segundo toque del mismo no cuenta. La ref es la que manda; el estado los pinta. */
  const enFilaYa = useRef<ReadonlySet<PermissionKey>>(NINGUNO);
  const [ocupados, setOcupados] = useState(NINGUNO);
  const [regresando, setRegresando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** El «Deshacer» de «Regresar a lo de su puesto» sigue vivo: con otro cambio encima ya no tiene a qué regresar. */
  const regresoVivo = useRef(false);

  if (vista !== firma && enCamino === 0) {
    setVista(firma);
    setPrendidos(new Set(cuenta.permisos));
  }

  /** ¿La lista de permisos (y con ella `error`) está a la vista? No, si ya se salió de la cuenta o, en celular, en «Su cuenta» o en un paso. */
  const aLaVista = useRef(false);
  /** La llama la lista al pintarse; lo que devuelve, al irse. */
  const alMostrarse = useCallback(() => {
    aLaVista.current = true;
    return () => {
      aLaVista.current = false;
    };
  }, []);
  function avisarFallo(r: { message: string } | null) {
    const texto = textoDeFallo(r);
    if (aLaVista.current) setError(texto);
    else toast.error(`${nombre}: ${texto}`);
  }

  const clave = puesto?.clave ?? null;
  useEffect(() => alVerPuesto(id, clave), [id, clave]);

  const distintos = distintosDe({ puesto, permisos: [...prendidos] }, esTuya);

  const poner = (k: PermissionKey, on: boolean) =>
    setPrendidos((p) => {
      const s = new Set(p);
      if (on) s.add(k);
      else s.delete(k);
      return s;
    });

  /** Corre algo en la fila de la cuenta y, al terminar, trae lo del servidor. */
  async function correr<T>(accion: () => Promise<ActionResult<T> | null>, vuelta?: number | null): Promise<ActionResult<T> | null> {
    setError(null);
    setEnCamino((n) => n + 1);
    const r = await enFila(id, accion, vuelta);
    setEnCamino((n) => n - 1);
    router.refresh();
    return r;
  }

  const ocupar = (k: PermissionKey, si: boolean) => {
    const s = new Set(enFilaYa.current);
    if (si) s.add(k);
    else s.delete(k);
    enFilaYa.current = s;
    setOcupados(s);
  };

  async function guardar(k: PermissionKey, on: boolean, vuelta?: number): Promise<ActionResult<void>> {
    poner(k, on);
    ocupar(k, true);
    const r = await correr(() => intentar(() => setPermissionAction(id, k, on)), vuelta);
    ocupar(k, false);
    // Si su puesto cambió mientras esperaba, lo que se ve ya es lo del puesto nuevo: no se le quita ni se le pone nada.
    if (!r?.ok && r?.message !== YA_CAMBIO_SU_PUESTO) {
      poner(k, !on);
      setVista(null); // y, cuando ya no haya nada en camino, lo que diga el servidor
    }
    return r ?? { ok: false, message: NO_SE_GUARDO };
  }

  async function alCambiar(k: PermissionKey, on: boolean) {
    if (regresando || enFilaYa.current.has(k) || (esTuya && k === 'cuentas.gestionar')) return;
    if (regresoVivo.current) {
      regresoVivo.current = false;
      cerrarDeshacer(id);
    }
    const r = await guardar(k, on);
    if (!r.ok) avisarFallo(r);
    else avisarConDeshacer(id, `Listo. ${nombre} ${on ? 'ya' : 'ya no'} puede ${permissionPhrase(k)}.`, (vuelta) => guardar(k, !on, vuelta));
  }

  /** «Regresar a lo de su puesto», con su «Deshacer» (la marca la cuida el servidor). */
  async function regresar() {
    if (!puesto || regresando) return;
    setRegresando(true);
    const r = await correr<Regreso>(async () => {
      const hecho = await intentar(() => regresarAPuestoAction(id));
      if (hecho?.ok) cerrarDeshacer(id); // los de antes pondrían otra vez algo distinto de su puesto
      return hecho;
    });
    setRegresando(false);
    if (!r?.ok) {
      avisarFallo(r);
      return;
    }
    const { antes, ahora } = r.data;
    setPrendidos(new Set(ahora.permisos));
    regresoVivo.current = true;
    avisarConDeshacer<PermisosDe>(
      id,
      `Listo. ${nombre} quedó con lo de ${puesto.nombre}.`,
      async (vuelta) => {
        regresoVivo.current = false;
        const d = await correr(() => intentar(() => restaurarPermisosAction(id, { permisos: antes.permisos, marca: ahora.marca })), vuelta);
        const queda = d?.ok ? d.data : loNuevo<PermisosDe>(d);
        if (queda) setPrendidos(new Set(queda.permisos));
        return d ?? { ok: false, message: NO_SE_GUARDO };
      },
      () => `Listo. ${nombre} quedó como estaba.`,
    );
  }

  /**
   * Para «Su puesto» (B5, su `guardar`): se forma detrás de lo que se esté guardando y, en cuanto queda, cierra los «Deshacer»
   * de antes: uno viejo regresaría un permiso del puesto anterior. Manda el puesto que se ve: si otra persona ya se lo cambió,
   * no lo pisa («Alguien cambió esto mientras lo veías.») y `correr` trae el de ahora.
   */
  async function cambiarPuesto(nuevo: string): Promise<ActionResult<Regreso>> {
    const r = await correr<Regreso>(async () => {
      const hecho = await intentar(() => cambiarPuestoAction(id, nuevo, clave));
      if (hecho?.ok) {
        cerrarDeshacer(id);
        alVerPuesto(id, nuevo);
      }
      return hecho;
    }, null);
    if (r?.ok) {
      setPrendidos(new Set(r.data.ahora.permisos));
      setError(null); // el de un permiso que falló antes ya no dice nada: se ve lo del puesto nuevo
    }
    return r ?? { ok: false, message: NO_SE_GUARDO };
  }

  return { prendidos, distintos, ocupados, regresando, error, alMostrarse, alCambiar, regresar, cambiarPuesto };
}
export type Permisos = ReturnType<typeof usePermisos>;

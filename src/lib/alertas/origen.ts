/*
 * El error de una falla que se anota solo con su resumen (`toActionError`): el aviso toma de aquí su pila, para decir dónde
 * nació, sin que el registro imprima nada más. En globalThis, para que todos los paquetes de Next vean el mismo.
 */
const enProceso = globalThis as unknown as { __lumaOrigenes?: WeakMap<object, unknown> };
const origenes = () => (enProceso.__lumaOrigenes ??= new WeakMap());

/** Devuelve el mismo resumen. */
export function conOrigen<T extends object>(resumen: T, err: unknown): T {
  origenes().set(resumen, err);
  return resumen;
}
/** El error del primer resumen que lo tenga. */
export function origenDe(args: readonly unknown[]): unknown {
  const resumen = args.find((a): a is object => a !== null && typeof a === 'object' && origenes().has(a));
  return resumen && origenes().get(resumen);
}

/**
 * Lo que da `hacer(clave, …)`, guardado en memoria por clave, con tope: pasado el tope sale la que lleva más tiempo sin
 * pedirse. Los pedidos a la vez de la misma clave esperan la misma promesa. Un fallo no se guarda (el siguiente pedido lo
 * intenta otra vez), ni lo que `guardar` rechace. Solo para valores que no cambian mientras su clave sea la misma.
 */
export function memoConTope<A extends unknown[], V>(
  tope: number,
  hacer: (clave: string, ...args: A) => Promise<V>,
  guardar: (valor: V) => boolean = () => true,
): ((clave: string, ...args: A) => Promise<V>) & { vaciar(): void } {
  const guardado = new Map<string, Promise<V>>();
  const quitar = (clave: string, p: Promise<V>) => {
    if (guardado.get(clave) === p) guardado.delete(clave);
  };
  const memo = (clave: string, ...args: A): Promise<V> => {
    const ya = guardado.get(clave);
    if (ya) {
      // Al final del mapa: la más reciente.
      guardado.delete(clave);
      guardado.set(clave, ya);
      return ya;
    }
    const p = hacer(clave, ...args);
    guardado.set(clave, p);
    if (guardado.size > tope) guardado.delete(guardado.keys().next().value!);
    p.then(
      (v) => {
        if (!guardar(v)) quitar(clave, p);
      },
      () => quitar(clave, p),
    );
    return p;
  };
  return Object.assign(memo, { vaciar: () => guardado.clear() });
}

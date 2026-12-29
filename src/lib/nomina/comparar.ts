export type Decidido = { clave: string; que: 'paso' | 'asi' | 'no_pagada'; cents: number };
export type Falta = { clave: string; cents: number; sinTarifa: boolean };
/** Una clase o un bono de periodo: lo de hoy menos la foto y lo que ya se pasó. Lo dejado así tapa solo lo del mismo signo, hasta su cantidad. */
export function faltaDe(clave: string, hoyCents: number, fotoCents: number, sinTarifa: boolean, decididos: readonly Decidido[]): Falta | null {
  const suyos = decididos.filter((d) => d.clave === clave);
  const suma = (xs: readonly Decidido[]) => xs.reduce((n, d) => n + d.cents, 0);
  const falta = hoyCents - fotoCents - suma(suyos.filter((d) => d.que === 'paso'));
  const asi = suyos.filter((d) => d.que === 'asi');
  const tapado = suma(asi.filter((d) => Math.sign(d.cents) === Math.sign(falta)));
  const cents = falta > 0 ? Math.max(0, falta - tapado) : Math.min(0, falta - tapado);
  if (cents === 0 && !(sinTarifa && asi.length === 0)) return null;
  return { clave, cents: cents + 0, sinTarifa };
}
/** Los mismos ids, en el orden que sea: los que se veían y los que hay. */
export const losMismos = (vistos: readonly string[], hay: readonly string[]) => {
  const v = new Set(vistos);
  return v.size === hay.length && hay.every((id) => v.has(id));
};
/** Si el dinero no cambia, no sale nada, salvo que falte una tarifa o haya algo que se puede no pagar. */
export const seEnsena = (faltas: readonly (Falta & { puedeNoPagarse?: boolean })[]) => faltas.some((f) => f.sinTarifa || f.puedeNoPagarse) || faltas.reduce((n, f) => n + f.cents, 0) !== 0;

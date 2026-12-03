// La dirección del estudio se escribe una sola vez, por partes, y cada lugar (página, Google, correos) toma lo suyo.

export type Address = { direccion: string; cp: string; ciudad: string; estado: string };

const CIUDAD = 'Cancún';
const ESTADO = 'Quintana Roo';
// Una copia publicada rara puede no traer alguna parte: se deja fuera en vez de tronar.
const join = (...parts: (string | undefined)[]) => parts.map((p) => p?.trim()).filter(Boolean).join(', ');

/** La de la tarjeta de Contacto: "…SM.523, Cancún". */
export const shortAddress = (a: Pick<Address, 'direccion' | 'ciudad'>) => join(a.direccion, a.ciudad);
/** Completa, para los correos: "…SM.523, CP 77535, Cancún, Quintana Roo". */
export const fullAddress = (a: Address) => join(a.direccion, a.cp && `CP ${a.cp}`, a.ciudad, a.estado);

/** La dirección de antes (un solo renglón, con el código postal al final) separada en sus partes. Una ya separada no cambia. */
export function splitAddress(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw;
  const v = raw as Record<string, unknown>;
  if (typeof v.direccion !== 'string' || 'cp' in v || 'ciudad' in v || 'estado' in v) return raw;
  const parts = v.direccion.split(',').map((p) => p.trim()).filter(Boolean);
  let cp = '';
  while (parts.length > 1) {
    const last = parts[parts.length - 1];
    const found = /^C\.?\s*P\.?\s*(\d{5})$/i.exec(last);
    if (found) cp = found[1];
    else if (last !== CIUDAD && last !== ESTADO) break;
    parts.pop();
  }
  return { ...v, direccion: parts.join(', '), cp, ciudad: CIUDAD, estado: ESTADO };
}

/** Solo la ciudad y el estado: "Cancún, Quintana Roo". */
export const cityState = (a: Pick<Address, 'ciudad' | 'estado'>) => join(a.ciudad, a.estado);

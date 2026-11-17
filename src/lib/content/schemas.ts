import { z } from 'zod';
import { TEXT_LIMITS, type LimitKey } from './limits';

/** Texto recortado con su límite. `label` va al inicio del mensaje: "La bio puede tener hasta 180 letras." */
export function limitedText(key: LimitKey, opts: { label: string; required?: string }) {
  const max = TEXT_LIMITS[key];
  const base = z.string({ error: 'Revisa los datos.' }).trim().max(max, `${opts.label} puede tener hasta ${max} letras.`);
  return opts.required ? base.min(1, opts.required) : base;
}

function isHttpsUrl(v: string) {
  try {
    return new URL(v).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Enlace https o vacío. */
export function optionalHttpsUrl(label: string) {
  return z
    .string({ error: 'Revisa los datos.' })
    .trim()
    .max(300, `Revisa ${label}: es demasiado largo.`)
    .refine((v) => v === '' || isHttpsUrl(v), `Revisa ${label}: debe empezar con https://`);
}

/** Enlace https obligatorio. */
export function httpsUrl(label: string) {
  return optionalHttpsUrl(label).refine((v) => v !== '', `Escribe ${label}.`);
}

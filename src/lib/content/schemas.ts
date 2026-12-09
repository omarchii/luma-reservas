import { z } from 'zod';
import { TEXT_LIMITS, letterCount, type LimitKey } from './limits';

/**
 * Texto recortado con su límite. `label` va al inicio del mensaje: "La presentación puede tener hasta 180 letras."
 * Cuenta letras visibles (un emoji o una "ñ" valen una), igual que el contador del panel.
 */
export function limitedText(key: LimitKey, opts: { label: string; required?: string }) {
  const max = TEXT_LIMITS[key];
  const base = z
    .string({ error: 'Revisa los datos.' })
    .trim()
    // Tope crudo de seguridad: un texto con muchísimas marcas encimadas sobre una letra ("zalgo")
    // cuenta como pocas letras pero pesa mucho. Ningún texto normal se acerca a esto.
    .max(max * 8, `${opts.label} puede tener hasta ${max} letras.`)
    .refine((v) => letterCount(v) <= max, `${opts.label} puede tener hasta ${max} letras.`);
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

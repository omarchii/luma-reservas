# Núcleo 1B: contenido (estudio, fotos, equipo, solicitudes y galería) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la dueña cambie desde el panel los datos del estudio, el equipo (con foto recortada y vista previa de la tarjeta de la web) y las 3 fotos de la galería; que una coach proponga cambios a su propio perfil y a las dueñas les llegue un aviso dentro del panel para aprobarlos o rechazarlos; todo con los límites de texto de la web y revisado en el servidor.

**Architecture:** Igual que 1A: la lógica vive en servicios puros (`src/lib/**/service.ts`) que reciben la base, a la persona que actúa y sus dependencias (el almacén de fotos); las server actions y las rutas solo leen la sesión y llaman al servicio. Las fotos se procesan en el servidor con `sharp` (enderezar, recortar, versión chica y grande en WebP, sin datos de ubicación) y se guardan en un almacén intercambiable: disco en local y pruebas, Cloudflare R2 en producción (la cuenta real se conecta en 1C). Los ajustes del estudio son una fila JSON por grupo validada con zod, con número de versión para detectar que otra persona guardó antes.

**Tech Stack:** lo de 1A (Next.js 16, Drizzle, PGlite, Better Auth, zod 4, Vitest, Playwright, shadcn/Base UI) más `sharp` 0.35, `react-easy-crop` 6, `@dnd-kit/core` + `@dnd-kit/sortable` y `@aws-sdk/client-s3`.

Spec: `docs/superpowers/specs/2026-11-15-nucleo-plataforma-design.md`. Plan anterior: `docs/superpowers/plans/2026-11-16-nucleo-1a-cimientos.md`.

---

## Mapa del sub-proyecto 1

| Plan | Qué entrega | Estado |
| --- | --- | --- |
| 1A Cimientos | Proyecto, base, cuentas, permisos, armazón, Usuarios | hecho (main, 2026-11-17) |
| **1B Contenido** (este) | Límites de texto, ajustes y Datos del estudio, fotos con recorte, Equipo con vista previa, solicitudes de las coaches, avisos dentro del panel, Mi perfil, Galería, ligar cuenta y ficha, "Ver como", bitácora en Inicio | hecho (rama nucleo-1b, 2026-11-17) |
| 1C Publicación | Cambios sin publicar y resumen, `/api/public/site`, botón Publicar, la web lee el endpoint, Railway, R2 real, correo real | se escribe al terminar 1B |

## Reglas para quien ejecute

- **Comando de pnpm.** El Node global (22.12) no se toca. En todo el plan, `pnpm …` significa:
  `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`
  Todos los comandos se corren desde `C:\Users\OMARCHI\Documents\Developer\luma\reservas`.
- **Rama.** Trabajar en la rama `nucleo-1b` creada desde `main`.
- **Commits.** Ningún commit lleva `Co-Authored-By: Claude` ni "Generated with Claude Code". Antes de cualquier push: `git log --format=%B | grep -ci claude` debe dar `0`.
- **Textos en pantalla:** español sencillo, sin jerga técnica, para personas de 20 a 60 años. Los errores dicen qué hacer. Letra base 18 px, áreas táctiles de 48 px (`min-h-12`), etiquetas siempre visibles.
- **PGlite y procesos:** una carpeta de PGlite solo la abre un proceso a la vez. Para `db:migrate`, `db:seed` o los scripts, detén antes `pnpm dev`.
- **Versiones de librerías:** si una función de una librería no existe con el nombre que usa el plan, revisar los tipos instalados (`node_modules/<paquete>`) y su documentación de esa versión, ajustar y anotar el cambio en el commit. No inventar.
- **Patrones de 1A que se reusan:** `runAction` (server actions), `UserFacingError(message, field?)`, `assertCan`, `logAudit`, `requireMember`/`can`, `NoAccess`, `FormError`, `toast` de sonner, `NETWORK_ERROR`/`GENERIC_ERROR` de `@/lib/messages`, píldoras de radio (`pill`) de `new-member-form.tsx`.
- **Referencia visual:** prototipo Opus v2, https://claude.ai/artifact/HKHqqHAFcaimLvB4n1Heqz (leerlo con la herramienta Artifact, acción `read`). Piso de calidad: `..\mockups`. La tarjeta de la vista previa copia la de la web (`..\web\src\components\nosotras\ConoceAlEquipo.astro`).

## Cambios pedidos al revisar el plan (2026-11-17)

- **Datos del estudio, solo las dueñas.** Recepción y coaches dejan de traer "Ver los datos del estudio" en su plantilla. El permiso sigue existiendo por si la dueña quiere dárselo a alguien en particular (entonces ve la pantalla en modo de solo lectura). Las cuentas ya creadas no cambian, como en todo el modelo de permisos.
- **Avisos dentro del panel, no por correo.** Cada solicitud nueva o corregida (bio, certificación o foto) le llega como aviso a todas las personas activas que pueden aprobar. Al aprobar o rechazar, le llega un aviso a la coach. Se ven en una campanita con número, en el menú de computadora y en la cabecera del teléfono, y en la pantalla "Avisos". Cuando una solicitud se resuelve, los avisos de esa solicitud se marcan como leídos para todas. El número se actualiza cada minuto y al volver a la pestaña. No hay correo de solicitudes.

## Decisiones de este plan (no estaban cerradas en la spec)

- **Dos personas guardan lo mismo:** cada ajuste, ficha y espacio de galería lleva un número de versión. Si al guardar la versión ya cambió, no se guarda y aparece "Alguien más cambió esto hace un momento" con dos botones: **Ver lo nuevo** (carga lo guardado por la otra persona) y **Guardar lo mío** (gana el último guardado, como dice la spec, pero sabiéndolo).
- **Bitácora:** se muestra en Inicio, en "Lo último que cambió" (últimos 8 cambios), solo para quien maneja cuentas.
- **Equipo en el menú:** lo ve quien puede cambiar el equipo **o** aprobar solicitudes. "Mi perfil" solo aparece a quien puede proponer cambios (no se muestra con candado a las dueñas).
- **Barra del teléfono:** solo muestra lo que la persona puede abrir (en 5 espacios no caben candados; una coach vería tres). En computadora, el menú lateral sigue mostrando lo demás con candado, como en 1A.
- **"Ver como" es solo para mirar:** la dueña ve el panel con los permisos de otra persona; cualquier intento de guardar se rechaza con "Estás usando Ver como. Vuelve a tu cuenta para hacer cambios."
- **Fotos:** se aceptan JPG, PNG y WebP de hasta 15 MB; el recorte debe medir al menos 600 px de lado corto. Equipo y la foto vertical de la galería son 3:4; las otras dos de la galería, cuadradas (spec). La foto original no se guarda, solo la versión chica (960 px) y la grande (2048 px).
- **Horario de atención:** lista de renglones `días` (hasta 20 letras) + `horas` (hasta 32), de 1 a 7 renglones.
- **Fechas:** las tablas nuevas usan `timestamp with time zone`. Las de 1A se dejan como están (pendiente para 1C).

## Estructura de archivos

```
reservas/
  src/
    lib/
      validation.ts                 parseInput (sale de accounts/service.ts)
      text.ts                       joinEs ("a, b y c")
      dates.ts                      formatWhen (hora de Cancún)
      content/limits.ts             TEXT_LIMITS, applyPaste (sin zod, sirve en el navegador)
      content/schemas.ts            limitedText, optionalHttpsUrl (zod)
      content/seed-data.ts          datos actuales de la web
      content/seed.ts               seedContent (idempotente)
      settings/schemas.ts           un esquema por grupo de ajustes
      settings/service.ts           readAllSettings, getSetting, saveSetting
      photos/storage.ts             disco, memoria, R2
      photos/process.ts             processPhoto, normalizeCrop, centerCrop
      photos/service.ts             storePhoto, uploadPhoto, photoViews
      team/schemas.ts               teamInput, TEAM_KINDS
      team/service.ts               listTeam, create/update, ocultar, ordenar
      team/requests.ts              solicitudes de las coaches
      notifications/service.ts      avisos dentro del panel
      gallery/service.ts            listGallery, saveGallerySlot
      view-as.ts                    resolveViewAs
      hooks/use-unsaved-guard.ts    aviso al salir con cambios sin guardar
    components/
      limited-field.tsx             campo con contador "142 de 180"
      conflict-notice.tsx           "Alguien más cambió esto…"
      photo-picker.tsx              elegir, recortar y subir foto
      ui/textarea.tsx
      web-preview/team-card.tsx     tarjeta tal como se ve en la web
      shell/notification-bell.tsx   campanita con número
    app/
      api/fotos/route.ts            subir foto
      api/avisos/route.ts           cuántos avisos sin leer (para la campanita)
      panel/avisos/                 lista de avisos
      fotos/[...key]/route.ts       servir fotos del disco (solo local)
      panel/estudio/                Datos del estudio
      panel/equipo/                 lista, nueva, [id], solicitudes/[id]
      panel/mi-perfil/              perfil propio de la coach
      panel/galeria/                Galería
      panel/ver-como/actions.ts
  scripts/importar-fotos-web.ts     trae las fotos actuales de ..\web
  tests/
    content-limits.test.ts, settings.test.ts, photos.test.ts, team.test.ts,
    requests.test.ts, notifications.test.ts, gallery.test.ts, seed.test.ts, view-as.test.ts, dates.test.ts
    e2e/contenido.spec.ts
```

---

### Task 1: Rama, librerías, límites de texto y campo con contador

**Files:**
- Create: `src/lib/validation.ts`, `src/lib/text.ts`, `src/lib/content/limits.ts`, `src/lib/content/schemas.ts`, `src/components/ui/textarea.tsx`, `src/components/limited-field.tsx`
- Modify: `src/lib/accounts/service.ts` (usa `parseInput`), `package.json`
- Test: `tests/content-limits.test.ts`

- [ ] **Step 1: Crear la rama e instalar librerías**

```bash
git checkout main
git checkout -b nucleo-1b
pnpm add sharp@0.35.5 react-easy-crop@6.2.4 @dnd-kit/core@6.3.1 @dnd-kit/sortable@10.0.0 @dnd-kit/utilities@3.2.2 @aws-sdk/client-s3@3.1161.0
```

`pnpm-workspace.yaml` tiene `sharp: false` en `allowBuilds`: está bien, sharp 0.35 trae binarios ya hechos (`@img/sharp-win32-x64`) y no necesita compilar. Comprobar que carga:

```bash
pnpm exec node -e "require('sharp')({create:{width:10,height:10,channels:3,background:'#fff'}}).png().toBuffer().then(b=>console.log('sharp ok', b.length))"
```

Expected: `sharp ok <número>`.

- [ ] **Step 2: Escribir la prueba que falla**

`tests/content-limits.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { TEXT_LIMITS, applyPaste, counterTone } from '@/lib/content/limits';
import { limitedText, optionalHttpsUrl } from '@/lib/content/schemas';
import { UserFacingError } from '@/lib/errors';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';

describe('límites de texto', () => {
  it('tiene los números de la spec', () => {
    expect(TEXT_LIMITS).toMatchObject({ teamName: 28, teamRole: 20, certification: 40, bio: 180, alt: 120, address: 90, hoursLine: 32 });
  });

  it('limitedText recorta espacios y rechaza de más con un mensaje claro', () => {
    const s = limitedText('bio', { label: 'La bio' });
    expect(s.parse('  hola  ')).toBe('hola');
    const r = s.safeParse('a'.repeat(181));
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe('La bio puede tener hasta 180 letras.');
    expect(s.parse('')).toBe('');
  });

  it('limitedText con required pide escribir algo', () => {
    const s = limitedText('teamName', { label: 'El nombre', required: 'Escribe su nombre.' });
    expect(s.safeParse('   ').error?.issues[0].message).toBe('Escribe su nombre.');
  });

  it('optionalHttpsUrl acepta vacío o https y rechaza lo demás', () => {
    const s = optionalHttpsUrl('el enlace de Instagram');
    expect(s.parse('')).toBe('');
    expect(s.parse(' https://instagram.com/lumapilates.cun ')).toBe('https://instagram.com/lumapilates.cun');
    expect(s.safeParse('instagram.com/x').error?.issues[0].message).toBe('Revisa el enlace de Instagram: debe empezar con https://');
    expect(s.safeParse('http://x.com').success).toBe(false);
  });
});

describe('applyPaste', () => {
  it('deja pasar lo que cabe', () => {
    expect(applyPaste('hola ', 'mundo', 5, 5, 20)).toEqual({ value: 'hola mundo', trimmed: false });
  });
  it('recorta lo que no cabe y avisa', () => {
    expect(applyPaste('abc', 'defgh', 3, 3, 5)).toEqual({ value: 'abcde', trimmed: true });
  });
  it('respeta el texto seleccionado que se reemplaza', () => {
    expect(applyPaste('abcdef', 'XY', 1, 5, 6)).toEqual({ value: 'aXYf', trimmed: false });
  });
});

describe('counterTone', () => {
  it('cambia de color cerca del límite', () => {
    expect(counterTone(100, 180)).toBe('normal');
    expect(counterTone(162, 180)).toBe('near');
    expect(counterTone(180, 180)).toBe('full');
  });
});

describe('parseInput', () => {
  it('devuelve la ruta completa del campo con error', () => {
    const s = z.object({ renglones: z.array(z.object({ horas: z.string().max(2, 'Muy largo') })) });
    try {
      parseInput(s, { renglones: [{ horas: 'abc' }] });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(UserFacingError);
      expect((err as UserFacingError).field).toBe('renglones.0.horas');
      expect((err as UserFacingError).message).toBe('Muy largo');
    }
  });
});

describe('joinEs', () => {
  it('une en español', () => {
    expect(joinEs([])).toBe('');
    expect(joinEs(['la bio'])).toBe('la bio');
    expect(joinEs(['la bio', 'la foto'])).toBe('la bio y la foto');
    expect(joinEs(['a', 'b', 'c'])).toBe('a, b y c');
  });
});
```

- [ ] **Step 3: Correr y ver que falla**

Run: `pnpm test tests/content-limits.test.ts`
Expected: FAIL, no encuentra `@/lib/content/limits`.

- [ ] **Step 4: Implementar**

`src/lib/validation.ts`:

```ts
import type { z } from 'zod';
import { UserFacingError } from '@/lib/errors';

/** Valida con zod y convierte el primer error en un UserFacingError con la ruta del campo ("renglones.0.horas"). */
export function parseInput<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const r = schema.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    const field = issue && issue.path.length ? issue.path.map(String).join('.') : undefined;
    throw new UserFacingError(issue?.message ?? 'Revisa los datos.', field);
  }
  return r.data;
}
```

En `src/lib/accounts/service.ts`, borrar la función local `parse` y reemplazar sus dos usos por `parseInput` (importar `import { parseInput } from '@/lib/validation';`). Los campos de cuentas son de un nivel, así que el `field` no cambia.

`src/lib/text.ts`:

```ts
/** ['a','b','c'] → "a, b y c" */
export function joinEs(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}
```

`src/lib/content/limits.ts`:

```ts
/**
 * Largo máximo, en caracteres, de cada texto que se ve en la web. Salen del diseño actual de
 * lumapilates.mx (ver la spec, "Límites de texto"). Si cambia el diseño, se cambia aquí y nada más.
 * Este archivo no importa zod: lo usan también los formularios en el navegador.
 */
export const TEXT_LIMITS = {
  teamName: 28,
  teamRole: 20,
  certification: 40,
  bio: 180,
  alt: 120,
  address: 90,
  hoursLine: 32,
  hoursDays: 20,
  phone: 20,
  rejectReason: 300,
} as const;
export type LimitKey = keyof typeof TEXT_LIMITS;

/** Lo que queda al pegar `pasted` sobre la selección [start, end), sin pasar de `max`. */
export function applyPaste(value: string, pasted: string, start: number, end: number, max: number) {
  const next = value.slice(0, start) + pasted + value.slice(end);
  if (next.length <= max) return { value: next, trimmed: false };
  return { value: next.slice(0, max), trimmed: true };
}

export function counterTone(length: number, max: number): 'normal' | 'near' | 'full' {
  if (length >= max) return 'full';
  if (length >= Math.floor(max * 0.9)) return 'near';
  return 'normal';
}
```

`src/lib/content/schemas.ts`:

```ts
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
```

`src/components/ui/textarea.tsx` (mismo estilo que `input.tsx`):

```tsx
import * as React from 'react';
import { cn } from '@/lib/utils';

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'min-h-32 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-3 text-base leading-relaxed transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 read-only:bg-muted',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
```

`src/components/limited-field.tsx`:

```tsx
'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { applyPaste, counterTone } from '@/lib/content/limits';
import { cn } from '@/lib/utils';

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  multiline?: boolean;
  hint?: string;
  error?: string;
  readOnly?: boolean;
  type?: 'text' | 'tel';
  onBlur?: () => void;
};

/** Campo con contador ("142 de 180") que no deja escribir de más y avisa si recortó algo pegado. */
export function LimitedField({ id, label, value, onChange, max, multiline, hint, error, readOnly, type = 'text', onBlur }: Props) {
  const [notice, setNotice] = useState<string | null>(null);
  const tone = counterTone(value.length, max);

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const el = e.currentTarget;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const r = applyPaste(value, e.clipboardData.getData('text'), start, end, max);
    if (!r.trimmed) {
      setNotice(null);
      return;
    }
    e.preventDefault();
    onChange(r.value);
    setNotice(`Se recortó a ${max} letras, revisa cómo quedó.`);
  }

  const describedBy = [hint && `${id}-hint`, !readOnly && `${id}-count`, notice && `${id}-notice`, error && `${id}-error`]
    .filter(Boolean)
    .join(' ');
  const common = {
    id,
    value,
    maxLength: max,
    readOnly,
    onBlur,
    onPaste: handlePaste,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
  } as const;

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-base text-muted-foreground">
          {hint}
        </p>
      )}
      {multiline ? (
        <Textarea {...common} rows={4} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input {...common} type={type} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
      )}
      {!readOnly && (
        <p
          id={`${id}-count`}
          className={cn(
            'self-end text-base tabular-nums',
            tone === 'normal' && 'text-muted-foreground',
            tone === 'near' && 'font-medium text-primary',
            tone === 'full' && 'font-medium text-destructive',
          )}
        >
          {value.length} de {max}
        </p>
      )}
      {notice && (
        <p id={`${id}-notice`} role="status" className="font-medium text-primary">
          {notice}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
```

- [ ] **Step 5: Correr las pruebas**

Run: `pnpm test`
Expected: PASS, todas (las de cuentas siguen verdes con `parseInput`).

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Límites de texto, campo con contador y librerías de fotos"
```

---

### Task 2: Tablas de contenido y avisos, y plantillas sin datos del estudio

**Files:**
- Create: `src/db/schema/content.ts`
- Modify: `src/db/schema/index.ts`, `.gitignore`, `src/lib/permissions/catalog.ts`, `tests/permissions.test.ts`, `tests/accounts.test.ts`, `tests/e2e/usuarios.spec.ts`
- Create (generado): `drizzle/0002_*.sql`, `drizzle/0003_plantillas-sin-estudio-ver.sql`
- Test: `tests/content-schema.test.ts`

- [ ] **Step 1: Escribir la prueba que falla**

`tests/content-schema.test.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { profileChangeRequest, teamMember } from '@/db/schema';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

async function addTeam(name: string, userId: string | null = null) {
  const id = randomUUID();
  await db.insert(teamMember).values({ id, name, role: 'Instructora', kind: 'instructora', sortOrder: 1, userId });
  return id;
}

describe('tablas de contenido', () => {
  it('una cuenta se liga a una sola ficha', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    await addTeam('Gaby', coach.id);
    await expect(addTeam('Vero', coach.id)).rejects.toThrow();
  });

  it('solo puede haber una solicitud en revisión por ficha', async () => {
    const id = await addTeam('Gaby');
    await db.insert(profileChangeRequest).values({ teamMemberId: id, status: 'en_revision', bio: 'uno' });
    await expect(db.insert(profileChangeRequest).values({ teamMemberId: id, status: 'en_revision', bio: 'dos' })).rejects.toThrow();
    await db.insert(profileChangeRequest).values({ teamMemberId: id, status: 'rechazada', bio: 'tres' });
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `pnpm test tests/content-schema.test.ts`
Expected: FAIL, `teamMember` no existe en `@/db/schema`.

- [ ] **Step 3: Escribir el esquema**

`src/db/schema/content.ts`:

```ts
import { sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';

// Las tablas nuevas guardan la hora con zona horaria (las de 1A se unifican en 1C).
const ts = (name: string) => timestamp(name, { withTimezone: true });

/** Una foto ya procesada: versión chica y grande en el almacén (disco o R2). */
export const photo = pgTable('photo', {
  id: uuid('id').primaryKey().defaultRandom(),
  smallKey: text('small_key').notNull(),
  largeKey: text('large_key').notNull(),
  /** Medidas de la versión grande. */
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: ts('created_at').notNull().defaultNow(),
});

/** Ajustes del estudio: una fila por grupo (contacto, direccion, horario, redes, reservas). */
export const setting = pgTable('setting', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  version: integer('version').notNull().default(1),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** Coaches y fundadoras que muestra la web. Se ocultan, no se borran. */
export const teamMember = pgTable('team_member', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  certification: text('certification').notNull().default(''),
  bio: text('bio').notNull().default(''),
  /** 'fundadora' | 'instructora' */
  kind: text('kind').notNull(),
  photoId: uuid('photo_id').references(() => photo.id, { onDelete: 'set null' }),
  sortOrder: integer('sort_order').notNull(),
  visible: boolean('visible').notNull().default(true),
  /** Cuenta de la coach que puede proponer cambios a esta ficha. */
  userId: text('user_id')
    .unique()
    .references(() => user.id, { onDelete: 'set null' }),
  version: integer('version').notNull().default(1),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/**
 * Lo que propone una coach para su ficha. Un campo en null = "no lo cambia".
 * status: 'en_revision' | 'aprobada' | 'rechazada' | 'retirada'.
 */
export const profileChangeRequest = pgTable(
  'profile_change_request',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    teamMemberId: uuid('team_member_id')
      .notNull()
      .references(() => teamMember.id, { onDelete: 'cascade' }),
    requestedBy: text('requested_by').references(() => user.id, { onDelete: 'set null' }),
    status: text('status').notNull(),
    bio: text('bio'),
    certification: text('certification'),
    photoId: uuid('photo_id').references(() => photo.id, { onDelete: 'set null' }),
    reviewedBy: text('reviewed_by').references(() => user.id, { onDelete: 'set null' }),
    reviewedAt: ts('reviewed_at'),
    rejectReason: text('reject_reason'),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('pcr_one_open_per_member').on(t.teamMemberId).where(sql`${t.status} = 'en_revision'`),
    index('pcr_status_idx').on(t.status),
  ],
);

/** Los 3 espacios de la galería de la home: 1 = vertical, 2 y 3 = cuadrados. */
export const gallerySlot = pgTable('gallery_slot', {
  slot: integer('slot').primaryKey(),
  photoId: uuid('photo_id').references(() => photo.id, { onDelete: 'set null' }),
  alt: text('alt').notNull().default(''),
  version: integer('version').notNull().default(1),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** Avisos dentro del panel (la campanita). Uno por persona que lo recibe. */
export const notification = pgTable(
  'notification',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** Frase lista para mostrar: "Gaby pidió cambiar la bio". */
    message: text('message').notNull(),
    /** A dónde lleva al tocarlo, siempre dentro de /panel. */
    href: text('href').notNull(),
    /** A qué se refiere (por ejemplo, el id de la solicitud), para cerrarlo cuando ya se resolvió. */
    refId: text('ref_id'),
    readAt: ts('read_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [index('notification_user_read_idx').on(t.userId, t.readAt), index('notification_ref_idx').on(t.refId)],
);
```

En `src/db/schema/index.ts` agregar: `export * from './content';`

En `.gitignore`, bajo `# base local`, agregar:

```
# fotos guardadas en disco (local y pruebas)
/.fotos/
/.fotos-*/
/tests/e2e/fixtures/
```

- [ ] **Step 4: Generar la migración**

Run: `pnpm db:generate`
Expected: crea `drizzle/0002_<nombre>.sql` con `CREATE TABLE "photo"`, `"setting"`, `"team_member"`, `"profile_change_request"`, `"gallery_slot"`, `"notification"` y el índice `pcr_one_open_per_member ... WHERE`. Abrir el archivo y comprobar que el `WHERE` del índice dice `"profile_change_request"."status" = 'en_revision'` (o `"status" = 'en_revision'`).

- [ ] **Step 5: Recepción y coaches ya no ven los datos del estudio**

Decisión del usuario al revisar el plan: no tiene sentido que recepción y las coaches vean los datos del estudio. En `src/lib/permissions/catalog.ts`:

```ts
export const DEFAULT_ROLE_TEMPLATES: Record<RoleKey, readonly PermissionKey[]> = {
  duena: ['estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar'],
  recepcion: [],
  coach: ['perfil.proponer'],
};
```

`syncCatalog` solo agrega permisos nuevos a las plantillas, nunca quita. Para las bases que ya tienen las plantillas viejas (la local de desarrollo), una migración a mano:

```bash
pnpm exec drizzle-kit generate --custom --name=plantillas-sin-estudio-ver
```

y en el archivo que crea (`drizzle/0003_plantillas-sin-estudio-ver.sql`):

```sql
-- Recepción y coaches ya no traen "Ver los datos del estudio" al crear a alguien (2026-11-17).
-- Solo cambia la plantilla: las cuentas ya creadas conservan sus permisos.
DELETE FROM "role_template" WHERE "role" IN ('recepcion', 'coach') AND "permission_key" = 'estudio.ver';
```

En una base nueva no borra nada (las plantillas se cargan después, con `db:seed`). Las cuentas de prueba locales que ya tengan el permiso lo conservan: quitárselo a mano en Usuarios o volver a crear la base local.

Ajustar las pruebas de 1A que esperaban la plantilla vieja:

- `tests/permissions.test.ts`, "carga las plantillas por defecto":

```ts
    expect(await getRoleTemplate(db, 'coach')).toEqual(['perfil.proponer']);
    expect(await getRoleTemplate(db, 'recepcion')).toEqual([]);
```

- `tests/accounts.test.ts`, "cambia nombre y rol sin tocar permisos": esperar `['perfil.proponer']`.
- `tests/e2e/usuarios.spec.ts`: el permiso que se apaga pasa a ser el de proponer cambios (la coach nueva ya no trae el del estudio):

```ts
    const permiso = page.getByRole('switch', { name: /Proponer cambios a su propio perfil/ });
    // … y lo mismo después de page.reload()
    await expect(page.getByRole('switch', { name: /Proponer cambios a su propio perfil/ })).not.toBeChecked();
```

- [ ] **Step 6: Correr las pruebas**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Tablas de contenido y avisos; recepción y coaches sin datos del estudio"
```

---

### Task 3: Ajustes del estudio (servicio)

**Files:**
- Modify: `src/lib/errors.ts`, `src/lib/action-result.ts`
- Create: `src/lib/settings/schemas.ts`, `src/lib/settings/service.ts`
- Test: `tests/settings.test.ts`

- [ ] **Step 1: Escribir la prueba que falla**

`tests/settings.test.ts`:

```ts
import { desc } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog } from '@/db/schema';
import { ConflictError, UserFacingError } from '@/lib/errors';
import { syncCatalog } from '@/lib/permissions/service';
import { getSetting, readAllSettings, saveSetting } from '@/lib/settings/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

const contacto = { telefono: '+52 998 407 8307', whatsapp: '52 998 407 8307', correo: 'LumaPilates.cun@gmail.com ' };

describe('saveSetting', () => {
  it('guarda, normaliza y sube la versión', async () => {
    const duena = await makeMember(db);
    const r = await saveSetting(db, duena, 'contacto', contacto, { expectedVersion: null });
    expect(r.version).toBe(1);
    expect(r.value).toEqual({ telefono: '+52 998 407 8307', whatsapp: '529984078307', correo: 'lumapilates.cun@gmail.com' });
    const s = await getSetting(db, 'contacto');
    expect(s?.version).toBe(1);
    expect(s?.value.whatsapp).toBe('529984078307');
  });

  it('no deja a quien no tiene permiso', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    await expect(saveSetting(db, coach, 'contacto', contacto, { expectedVersion: null })).rejects.toThrow('No tienes permiso');
  });

  it('rechaza un grupo que no existe', async () => {
    const duena = await makeMember(db);
    await expect(saveSetting(db, duena, 'precios', {}, { expectedVersion: null })).rejects.toThrow('Revisa los datos.');
  });

  it('marca el campo con error, incluso dentro del horario', async () => {
    const duena = await makeMember(db);
    const err = await saveSetting(db, duena, 'horario', { renglones: [{ dias: 'Lunes a viernes', horas: 'x'.repeat(33) }] }, { expectedVersion: null }).catch((e) => e);
    expect(err).toBeInstanceOf(UserFacingError);
    expect(err.field).toBe('renglones.0.horas');
    expect(err.message).toBe('El horario puede tener hasta 32 letras.');
  });

  it('rechaza enlaces que no son https', async () => {
    const duena = await makeMember(db);
    await expect(saveSetting(db, duena, 'reservas', { enlaceReservas: 'luma-pilates.as.me' }, { expectedVersion: null })).rejects.toThrow('debe empezar con https://');
  });

  it('avisa si alguien más guardó antes, y deja forzar', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const b = await makeMember(db, { name: 'Valeria' });
    await saveSetting(db, a, 'contacto', contacto, { expectedVersion: null });
    await saveSetting(db, a, 'contacto', { ...contacto, telefono: '998 111 2222' }, { expectedVersion: 1 });
    await expect(saveSetting(db, b, 'contacto', { ...contacto, telefono: '998 333 4444' }, { expectedVersion: 1 })).rejects.toBeInstanceOf(ConflictError);
    const forced = await saveSetting(db, b, 'contacto', { ...contacto, telefono: '998 333 4444' }, { expectedVersion: 1, force: true });
    expect(forced.version).toBe(3);
    expect((await getSetting(db, 'contacto'))?.value.telefono).toBe('998 333 4444');
  });

  it('anota en la bitácora qué cambió, en palabras simples', async () => {
    const duena = await makeMember(db, { name: 'Ximena' });
    await saveSetting(db, duena, 'contacto', contacto, { expectedVersion: null });
    await saveSetting(db, duena, 'contacto', { ...contacto, telefono: '998 111 2222' }, { expectedVersion: 1 });
    const [last] = await db.select().from(auditLog).orderBy(desc(auditLog.createdAt), desc(auditLog.id)).limit(1);
    expect(last).toMatchObject({ action: 'estudio.guardar', entity: 'estudio', entityId: 'contacto', summary: 'Cambió el teléfono del estudio' });
  });

  it('si no cambió nada, no sube la versión ni anota', async () => {
    const duena = await makeMember(db);
    await saveSetting(db, duena, 'contacto', contacto, { expectedVersion: null });
    const before = (await db.select().from(auditLog)).length;
    const r = await saveSetting(db, duena, 'contacto', contacto, { expectedVersion: 1 });
    expect(r.version).toBe(1);
    expect((await db.select().from(auditLog)).length).toBe(before);
  });
});

describe('readAllSettings', () => {
  it('devuelve todos los grupos, con null los que faltan', async () => {
    const duena = await makeMember(db);
    await saveSetting(db, duena, 'contacto', contacto, { expectedVersion: null });
    const all = await readAllSettings(db);
    expect(all.contacto?.value.telefono).toBe('+52 998 407 8307');
    expect(all.horario).toBeNull();
    expect(Object.keys(all).sort()).toEqual(['contacto', 'direccion', 'horario', 'redes', 'reservas']);
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `pnpm test tests/settings.test.ts`
Expected: FAIL, no encuentra `@/lib/settings/service`.

- [ ] **Step 3: Error de "alguien más cambió esto"**

En `src/lib/errors.ts`, agregar al final:

```ts
/** Otra persona guardó lo mismo después de que se abrió el formulario. */
export class ConflictError extends UserFacingError {
  readonly code = 'conflict' as const;
  constructor() {
    super('Alguien más cambió esto hace un momento.');
    this.name = 'ConflictError';
  }
}
```

En `src/lib/action-result.ts`, el tipo y el `catch` quedan así:

```ts
import { ConflictError, UserFacingError } from '@/lib/errors';
// …
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; message: string; field?: string; code?: 'conflict' };
// … dentro del catch:
    if (err instanceof UserFacingError) {
      return { ok: false, message: err.message, field: err.field, code: err instanceof ConflictError ? 'conflict' : undefined };
    }
```

- [ ] **Step 4: Esquemas de los ajustes**

`src/lib/settings/schemas.ts`:

```ts
import { z } from 'zod';
import { httpsUrl, limitedText, optionalHttpsUrl } from '@/lib/content/schemas';

/**
 * Un esquema por grupo. Agregar un ajuste nuevo = agregar un campo aquí (con .default() si ya hay
 * datos guardados), sin migrar la base.
 */
export const SETTING_SCHEMAS = {
  contacto: z.object({
    telefono: limitedText('phone', { label: 'El teléfono', required: 'Escribe el teléfono.' }),
    whatsapp: z
      .string({ error: 'Revisa los datos.' })
      .transform((v) => v.replace(/\D/g, ''))
      .pipe(z.string().regex(/^\d{10,15}$/, 'Revisa el WhatsApp: escribe el número con lada, por ejemplo 52 998 407 8307.')),
    correo: z
      .string({ error: 'Revisa los datos.' })
      .trim()
      .toLowerCase()
      .max(254, 'Revisa el correo, parece que le falta algo.')
      .pipe(z.email('Revisa el correo, parece que le falta algo.')),
  }),
  direccion: z.object({
    direccion: limitedText('address', { label: 'La dirección', required: 'Escribe la dirección.' }),
    enlaceMapa: httpsUrl('el enlace del mapa'),
  }),
  horario: z.object({
    renglones: z
      .array(
        z.object({
          dias: limitedText('hoursDays', { label: 'Los días', required: 'Escribe los días, por ejemplo Lunes a viernes.' }),
          horas: limitedText('hoursLine', { label: 'El horario', required: 'Escribe el horario o "Cerrado".' }),
        }),
        { error: 'Revisa los datos.' },
      )
      .min(1, 'Agrega al menos un renglón.')
      .max(7, 'Puedes tener hasta 7 renglones.'),
  }),
  redes: z.object({
    instagram: optionalHttpsUrl('el enlace de Instagram'),
  }),
  reservas: z.object({
    enlaceReservas: httpsUrl('el enlace para reservar'),
  }),
} as const;

export type SettingKey = keyof typeof SETTING_SCHEMAS;
export type SettingValue<K extends SettingKey> = z.output<(typeof SETTING_SCHEMAS)[K]>;
export const SETTING_KEYS = Object.keys(SETTING_SCHEMAS) as SettingKey[];

export function isSettingKey(v: string): v is SettingKey {
  return Object.hasOwn(SETTING_SCHEMAS, v);
}

export const SETTING_LABELS: Record<SettingKey, string> = {
  contacto: 'Contacto',
  direccion: 'Dirección',
  horario: 'Horario de atención',
  redes: 'Redes sociales',
  reservas: 'Reservas',
};

/** Nombre de cada campo para la bitácora y el resumen de publicar: "Cambió el teléfono del estudio". */
export const SETTING_FIELD_LABELS: { [K in SettingKey]: Record<keyof SettingValue<K>, string> } = {
  contacto: { telefono: 'el teléfono', whatsapp: 'el WhatsApp', correo: 'el correo' },
  direccion: { direccion: 'la dirección', enlaceMapa: 'el enlace del mapa' },
  horario: { renglones: 'el horario de atención' },
  redes: { instagram: 'el Instagram' },
  reservas: { enlaceReservas: 'el enlace para reservar' },
};
```

- [ ] **Step 5: Servicio**

`src/lib/settings/service.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { setting } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { ConflictError, UserFacingError } from '@/lib/errors';
import { assertCan, type Actor } from '@/lib/permissions/service';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';
import { SETTING_FIELD_LABELS, SETTING_KEYS, SETTING_SCHEMAS, isSettingKey, type SettingKey, type SettingValue } from './schemas';

export type SettingRecord<K extends SettingKey> = { value: SettingValue<K>; version: number; updatedAt: Date };
export type AllSettings = { [K in SettingKey]: SettingRecord<K> | null };

function toRecord<K extends SettingKey>(key: K, row: typeof setting.$inferSelect): SettingRecord<K> {
  const parsed = SETTING_SCHEMAS[key].safeParse(row.value);
  if (!parsed.success) console.error(`El ajuste "${key}" guardado no pasa su esquema actual`, parsed.error.issues);
  const value = (parsed.success ? parsed.data : row.value) as SettingValue<K>;
  return { value, version: row.version, updatedAt: row.updatedAt };
}

export async function getSetting<K extends SettingKey>(db: DbOrTx, key: K): Promise<SettingRecord<K> | null> {
  const [row] = await db.select().from(setting).where(eq(setting.key, key));
  return row ? toRecord(key, row) : null;
}

/** Lectura sin permisos: la usan las páginas (que revisan antes) y el endpoint público de 1C. */
export async function readAllSettings(db: DbOrTx): Promise<AllSettings> {
  const rows = await db.select().from(setting);
  const out = Object.fromEntries(SETTING_KEYS.map((k) => [k, null])) as Record<SettingKey, SettingRecord<SettingKey> | null>;
  for (const row of rows) if (isSettingKey(row.key)) out[row.key] = toRecord(row.key, row);
  return out as AllSettings;
}

function changedLabels<K extends SettingKey>(key: K, before: SettingValue<K> | null, after: SettingValue<K>): string[] {
  const labels = SETTING_FIELD_LABELS[key] as Record<string, string>;
  return Object.keys(labels).filter((f) => JSON.stringify(before?.[f as keyof typeof before]) !== JSON.stringify(after[f as keyof typeof after])).map((f) => labels[f]);
}

export async function saveSetting(
  db: Db,
  actor: Actor,
  key: string,
  raw: unknown,
  opts: { expectedVersion: number | null; force?: boolean },
): Promise<{ value: unknown; version: number }> {
  assertCan(actor, 'estudio.editar');
  if (!isSettingKey(key)) throw new UserFacingError('Revisa los datos.');
  const value = parseInput(SETTING_SCHEMAS[key], raw);

  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(setting).where(eq(setting.key, key)).for('update');
    if (!opts.force && (current?.version ?? null) !== opts.expectedVersion) throw new ConflictError();

    const before = current ? toRecord(key, current).value : null;
    const labels = changedLabels(key, before, value);
    if (current && labels.length === 0) return { value, version: current.version };

    const version = (current?.version ?? 0) + 1;
    if (current) {
      await tx.update(setting).set({ value, version, updatedBy: actor.id, updatedAt: new Date() }).where(eq(setting.key, key));
    } else {
      await tx.insert(setting).values({ key, value, version, updatedBy: actor.id });
    }
    await logAudit(tx, { actorId: actor.id, action: 'estudio.guardar', entity: 'estudio', entityId: key, summary: `Cambió ${joinEs(labels)} del estudio` });
    return { value, version };
  });
}
```

Nota: si `.for('update')` no existe con ese nombre en Drizzle 0.45, revisar `node_modules/drizzle-orm/pg-core/query-builders/select.d.ts` (se llama `for(strength)`).

- [ ] **Step 6: Correr las pruebas**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Ajustes del estudio con esquema por grupo y aviso de cambios ajenos"
```

---

### Task 4: Fotos: procesar y guardar (servicio)

**Files:**
- Create: `src/lib/photos/storage.ts`, `src/lib/photos/process.ts`, `src/lib/photos/service.ts`
- Modify: `.env.example`
- Test: `tests/photos.test.ts`

- [ ] **Step 1: Escribir la prueba que falla**

`tests/photos.test.ts`:

```ts
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { photo } from '@/db/schema';
import { centerCrop, normalizeCrop, processPhoto } from '@/lib/photos/process';
import { photoViews, uploadPhoto } from '@/lib/photos/service';
import { memoryStorage, storageFromEnv } from '@/lib/photos/storage';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

function jpeg(width: number, height: number, orientation?: number) {
  const img = sharp({ create: { width, height, channels: 3, background: '#b2665a' } }).jpeg();
  return (orientation ? img.withMetadata({ orientation }) : img).toBuffer();
}

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('normalizeCrop y centerCrop', () => {
  it('redondea y no se sale de la foto', () => {
    expect(normalizeCrop({ x: -3.4, y: 10.6, width: 900.2, height: 1200.7 }, 900, 1300, 3 / 4)).toEqual({ x: 0, y: 11, width: 900, height: 1201 });
  });
  it('rechaza la forma equivocada', () => {
    expect(() => normalizeCrop({ x: 0, y: 0, width: 900, height: 900 }, 1000, 1000, 3 / 4)).toThrow('El recorte no tiene la forma correcta');
  });
  it('centerCrop toma el centro con la forma pedida', () => {
    expect(centerCrop(2048, 3072, 3 / 4)).toEqual({ x: 0, y: 171, width: 2048, height: 2731 });
    expect(centerCrop(2560, 1704, 1)).toEqual({ x: 428, y: 0, width: 1704, height: 1704 });
  });
});

describe('processPhoto', () => {
  it('saca versión grande y chica en WebP sin datos de la cámara', async () => {
    const out = await processPhoto(await jpeg(2400, 3200), 'retrato', { x: 0, y: 0, width: 2400, height: 3200 });
    const lg = await sharp(out.large).metadata();
    const sm = await sharp(out.small).metadata();
    expect(lg).toMatchObject({ format: 'webp', width: 1536, height: 2048 });
    expect(sm).toMatchObject({ format: 'webp', width: 720, height: 960 });
    expect(lg.exif).toBeUndefined();
    expect(out).toMatchObject({ width: 1536, height: 2048 });
  });

  it('endereza fotos giradas por el celular antes de recortar', async () => {
    // Guardada acostada (1600x1200) con orientación 6: se ve parada (1200x1600).
    const out = await processPhoto(await jpeg(1600, 1200, 6), 'retrato', { x: 0, y: 0, width: 1200, height: 1600 });
    expect(out).toMatchObject({ width: 1200, height: 1600 });
  });

  it('acepta "center" para recortar al centro', async () => {
    const out = await processPhoto(await jpeg(2560, 1704), 'cuadrada', 'center');
    expect(out.width).toBe(out.height);
  });

  it('rechaza archivos que no son foto', async () => {
    await expect(processPhoto(Buffer.from('hola, no soy foto'), 'retrato', 'center')).rejects.toThrow('no es una foto que podamos abrir');
  });

  it('rechaza recortes muy chicos', async () => {
    await expect(processPhoto(await jpeg(1200, 1600), 'retrato', { x: 0, y: 0, width: 300, height: 400 })).rejects.toThrow('muy chica');
  });

  it('rechaza archivos de más de 15 MB', async () => {
    await expect(processPhoto(Buffer.alloc(15 * 1024 * 1024 + 1), 'retrato', 'center')).rejects.toThrow('pesa más de 15 MB');
  });
});

describe('uploadPhoto', () => {
  it('guarda las dos versiones y la fila', async () => {
    const duena = await makeMember(db);
    const storage = memoryStorage();
    const r = await uploadPhoto(db, duena, storage, { data: await jpeg(1200, 1600), purpose: 'equipo', crop: { x: 0, y: 0, width: 1200, height: 1600 } });
    expect([...storage.files.keys()].sort()).toEqual([`${r.id}-lg.webp`, `${r.id}-sm.webp`]);
    expect(r.url).toBe(`memoria://${r.id}-sm.webp`);
    expect(await db.select().from(photo)).toHaveLength(1);
    const views = await photoViews(db, storage, [r.id]);
    expect(views.get(r.id)).toMatchObject({ small: `memoria://${r.id}-sm.webp`, large: `memoria://${r.id}-lg.webp`, width: 1200, height: 1600 });
  });

  it('la coach puede subir foto de equipo, pero no de galería', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    const storage = memoryStorage();
    const crop = { x: 0, y: 0, width: 1200, height: 1600 };
    await expect(uploadPhoto(db, coach, storage, { data: await jpeg(1200, 1600), purpose: 'equipo', crop })).resolves.toBeTruthy();
    await expect(uploadPhoto(db, coach, storage, { data: await jpeg(1200, 1600), purpose: 'galeria_vertical', crop })).rejects.toThrow('No tienes permiso');
  });

  it('recepción no puede subir fotos', async () => {
    const r = await makeMember(db, { role: 'recepcion' });
    await expect(uploadPhoto(db, r, memoryStorage(), { data: await jpeg(1200, 1600), purpose: 'equipo', crop: 'center' })).rejects.toThrow('No tienes permiso');
  });

  it('rechaza un recorte con datos raros', async () => {
    const duena = await makeMember(db);
    await expect(uploadPhoto(db, duena, memoryStorage(), { data: await jpeg(1200, 1600), purpose: 'equipo', crop: { x: 'a' } })).rejects.toThrow('Vuelve a acomodar la foto');
  });
});

describe('storageFromEnv', () => {
  it('en producción exige elegir almacén', () => {
    expect(() => storageFromEnv({ NODE_ENV: 'production' })).toThrow('Falta PHOTO_STORAGE');
  });
  it('R2 exige sus variables', () => {
    expect(() => storageFromEnv({ PHOTO_STORAGE: 'r2' })).toThrow('Faltan variables de R2');
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `pnpm test tests/photos.test.ts`
Expected: FAIL, no encuentra `@/lib/photos/process`.

- [ ] **Step 3: Almacén**

`src/lib/photos/storage.ts`:

```ts
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

export interface PhotoStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  url(key: string): string;
}

/** Carpeta de fotos en disco. La misma que lee la ruta /fotos/[...key]. */
export function photoDir(env: Record<string, string | undefined> = process.env) {
  return path.join(process.cwd(), env.PHOTO_DIR || '.fotos');
}

/** Disco local: para desarrollo y pruebas en navegador. Se sirve desde /fotos/<key>. */
export function diskStorage(dir = photoDir()): PhotoStorage {
  return {
    async put(key, body) {
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, key), body);
    },
    url: (key) => `/fotos/${key}`,
  };
}

/** En memoria: para pruebas automáticas. */
export function memoryStorage(): PhotoStorage & { files: Map<string, Buffer> } {
  const files = new Map<string, Buffer>();
  return {
    files,
    async put(key, body) {
      files.set(key, body);
    },
    url: (key) => `memoria://${key}`,
  };
}

/** Cloudflare R2 (compatible con S3). La cuenta y el bucket reales se conectan en 1C. */
export function r2Storage(cfg: { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string; publicUrl: string }): PhotoStorage {
  let client: import('@aws-sdk/client-s3').S3Client | undefined;
  return {
    async put(key, body, contentType) {
      const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
      client ??= new S3Client({
        region: 'auto',
        endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
      });
      // El nombre de cada archivo es único (uuid) y nunca cambia: se puede guardar en caché para siempre.
      await client.send(new PutObjectCommand({ Bucket: cfg.bucket, Key: key, Body: body, ContentType: contentType, CacheControl: 'public, max-age=31536000, immutable' }));
    },
    url: (key) => `${cfg.publicUrl.replace(/\/$/, '')}/${key}`,
  };
}

export function storageFromEnv(env: Record<string, string | undefined> = process.env): PhotoStorage {
  if (env.PHOTO_STORAGE === 'r2') {
    const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = env;
    if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !R2_PUBLIC_URL) {
      throw new Error('Faltan variables de R2 (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL)');
    }
    return r2Storage({ accountId: R2_ACCOUNT_ID, accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, bucket: R2_BUCKET, publicUrl: R2_PUBLIC_URL });
  }
  if (!env.PHOTO_STORAGE && env.NODE_ENV === 'production') throw new Error('Falta PHOTO_STORAGE en producción');
  return diskStorage(photoDir(env));
}

const globalForStorage = globalThis as unknown as { __lumaPhotos?: PhotoStorage };
export function getPhotoStorage(): PhotoStorage {
  return (globalForStorage.__lumaPhotos ??= storageFromEnv());
}
```

En `.env.example` agregar:

```
# Fotos: "local" (carpeta .fotos) o "r2". En producción es obligatorio.
PHOTO_STORAGE=local
# PHOTO_DIR=.fotos
# R2_ACCOUNT_ID=
# R2_ACCESS_KEY_ID=
# R2_SECRET_ACCESS_KEY=
# R2_BUCKET=
# R2_PUBLIC_URL=https://fotos.lumapilates.mx
```

- [ ] **Step 4: Procesar**

`src/lib/photos/process.ts`:

```ts
import sharp from 'sharp';
import { UserFacingError } from '@/lib/errors';

export const PHOTO_SHAPES = {
  retrato: { aspect: 3 / 4 },
  cuadrada: { aspect: 1 },
} as const;
export type PhotoShape = keyof typeof PHOTO_SHAPES;

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
export const MIN_SHORT_SIDE = 600;
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
const FORMATS = new Set(['jpeg', 'png', 'webp']);
const LARGE = 2048;
const SMALL = 960;

export type Crop = { x: number; y: number; width: number; height: number };

const NOT_A_PHOTO = 'Ese archivo no es una foto que podamos abrir. Usa una foto JPG, PNG o WebP.';
export const BAD_CROP = 'No pudimos leer cómo acomodaste la foto. Vuelve a acomodar la foto.';

/** Redondea el recorte, lo mete dentro de la foto y revisa que tenga la forma pedida (±3 %). */
export function normalizeCrop(crop: Crop, width: number, height: number, aspect: number): Crop {
  const x = Math.max(0, Math.round(crop.x));
  const y = Math.max(0, Math.round(crop.y));
  const w = Math.min(Math.round(crop.width), width - x);
  const h = Math.min(Math.round(crop.height), height - y);
  if (w <= 0 || h <= 0) throw new UserFacingError(BAD_CROP);
  if (Math.abs(w / h - aspect) / aspect > 0.03) throw new UserFacingError('El recorte no tiene la forma correcta. Vuelve a acomodar la foto.');
  return { x, y, width: w, height: h };
}

/** El recorte más grande posible al centro, con la forma pedida. */
export function centerCrop(width: number, height: number, aspect: number): Crop {
  if (width / height > aspect) {
    const w = Math.round(height * aspect);
    return { x: Math.floor((width - w) / 2), y: 0, width: w, height };
  }
  const h = Math.round(width / aspect);
  return { x: 0, y: Math.floor((height - h) / 2), width, height: h };
}

export async function processPhoto(input: Buffer, shape: PhotoShape, crop: Crop | 'center') {
  if (input.length > MAX_UPLOAD_BYTES) {
    throw new UserFacingError('La foto pesa más de 15 MB. Elige otra o mándatela por WhatsApp para que se haga más ligera.');
  }
  let meta: sharp.Metadata;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new UserFacingError(NOT_A_PHOTO);
  }
  if (!meta.format || !FORMATS.has(meta.format)) throw new UserFacingError(NOT_A_PHOTO);

  // Primero se endereza según la cámara: el recorte se hizo sobre la foto como se ve en pantalla.
  const upright = await sharp(input).rotate().toBuffer({ resolveWithObject: true });
  const { width, height } = upright.info;
  const aspect = PHOTO_SHAPES[shape].aspect;
  const c = crop === 'center' ? centerCrop(width, height, aspect) : normalizeCrop(crop, width, height, aspect);
  if (Math.min(c.width, c.height) < MIN_SHORT_SIDE) {
    throw new UserFacingError('La foto quedó muy chica y se vería borrosa. Usa una foto más grande o acércala menos con el zoom.');
  }

  const cropped = sharp(upright.data).extract({ left: c.x, top: c.y, width: c.width, height: c.height });
  // sharp no copia los datos de la cámara (ubicación, modelo) si no se le pide: la foto sale limpia.
  const large = await cropped.clone().resize(LARGE, LARGE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  const small = await cropped.clone().resize(SMALL, SMALL, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  return { large: large.data, small, width: large.info.width, height: large.info.height };
}
```

- [ ] **Step 5: Servicio**

`src/lib/photos/service.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { photo } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { Actor } from '@/lib/permissions/service';
import { BAD_CROP, processPhoto, type Crop, type PhotoShape } from './process';
import type { PhotoStorage } from './storage';

/** Para qué se sube una foto: define su forma y quién puede subirla. */
export const PHOTO_PURPOSES = {
  equipo: { shape: 'retrato', anyOf: ['equipo.editar', 'perfil.proponer'] },
  galeria_vertical: { shape: 'retrato', anyOf: ['galeria.editar'] },
  galeria_cuadrada: { shape: 'cuadrada', anyOf: ['galeria.editar'] },
} as const satisfies Record<string, { shape: PhotoShape; anyOf: readonly PermissionKey[] }>;
export type PhotoPurpose = keyof typeof PHOTO_PURPOSES;

const cropSchema = z.object({ x: z.number().finite(), y: z.number().finite(), width: z.number().finite().positive(), height: z.number().finite().positive() });

export type PhotoView = { id: string; small: string; large: string; width: number; height: number };

/** Procesa y guarda una foto, sin revisar permisos (lo usan uploadPhoto y los scripts de carga). */
export async function storePhoto(db: DbOrTx, storage: PhotoStorage, data: Buffer, shape: PhotoShape, crop: Crop | 'center', actorId: string | null): Promise<PhotoView> {
  const out = await processPhoto(data, shape, crop);
  const id = randomUUID();
  const smallKey = `${id}-sm.webp`;
  const largeKey = `${id}-lg.webp`;
  await storage.put(largeKey, out.large, 'image/webp');
  await storage.put(smallKey, out.small, 'image/webp');
  await db.insert(photo).values({ id, smallKey, largeKey, width: out.width, height: out.height, createdBy: actorId });
  return { id, small: storage.url(smallKey), large: storage.url(largeKey), width: out.width, height: out.height };
}

export async function uploadPhoto(db: DbOrTx, actor: Actor, storage: PhotoStorage, input: { data: Buffer; purpose: string; crop: unknown }) {
  if (!Object.hasOwn(PHOTO_PURPOSES, input.purpose)) throw new UserFacingError('Revisa los datos.');
  const purpose = PHOTO_PURPOSES[input.purpose as PhotoPurpose];
  if (!purpose.anyOf.some((k) => actor.permissions.has(k))) {
    throw new UserFacingError('No tienes permiso para hacer esto. Pídele acceso a una dueña.');
  }
  let crop: Crop | 'center';
  if (input.crop === 'center') crop = 'center';
  else {
    const parsed = cropSchema.safeParse(input.crop);
    if (!parsed.success) throw new UserFacingError(BAD_CROP);
    crop = parsed.data;
  }
  const view = await storePhoto(db, storage, input.data, purpose.shape, crop, actor.id);
  return { id: view.id, url: view.small, large: view.large };
}

/** Direcciones de varias fotos a la vez. */
export async function photoViews(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, ids: (string | null | undefined)[]): Promise<Map<string, PhotoView>> {
  const wanted = [...new Set(ids.filter((v): v is string => !!v))];
  if (wanted.length === 0) return new Map();
  const rows = await db.select().from(photo).where(inArray(photo.id, wanted));
  return new Map(rows.map((r) => [r.id, { id: r.id, small: storage.url(r.smallKey), large: storage.url(r.largeKey), width: r.width, height: r.height }]));
}

export async function assertPhotoExists(db: DbOrTx, id: string | null) {
  if (!id) return;
  const rows = await db.select({ id: photo.id }).from(photo).where(inArray(photo.id, [id]));
  if (rows.length === 0) throw new UserFacingError('Esa foto ya no está. Súbela de nuevo.', 'photoId');
}
```

- [ ] **Step 6: Correr las pruebas**

Run: `pnpm test`
Expected: PASS. Si la prueba de orientación falla porque `withMetadata({ orientation })` cambió de nombre en sharp 0.35, revisar `node_modules/sharp/lib/index.d.ts` (`withMetadata`/`keepExif`) y ajustar solo la prueba.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Fotos: recorte, versiones chica y grande, almacén en disco o R2"
```

---

### Task 5: Subir fotos desde el panel (ruta, servir y selector con recorte)

**Files:**
- Create: `src/app/api/fotos/route.ts`, `src/app/fotos/[...key]/route.ts`, `src/components/photo-picker.tsx`

- [ ] **Step 1: Ruta para subir**

`src/app/api/fotos/route.ts`:

```ts
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { UserFacingError } from '@/lib/errors';
import { MAX_UPLOAD_BYTES } from '@/lib/photos/process';
import { uploadPhoto } from '@/lib/photos/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { getCurrentMember } from '@/lib/session';

export const runtime = 'nodejs';

const UPLOAD_FAILED = 'No se pudo subir la foto. Tu foto anterior sigue igual. Intenta de nuevo.';
const TOO_BIG = 'La foto pesa más de 15 MB. Elige otra o mándatela por WhatsApp para que se haga más ligera.';

function reply(body: ActionResult<{ id: string; url: string; large: string }>, status = 200) {
  return Response.json(body, { status });
}

export async function POST(request: Request) {
  const member = await getCurrentMember();
  if (!member) return reply({ ok: false, message: 'Tu sesión terminó. Vuelve a entrar.' }, 401);

  if (Number(request.headers.get('content-length') ?? 0) > MAX_UPLOAD_BYTES + 512 * 1024) return reply({ ok: false, message: TOO_BIG }, 413);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply({ ok: false, message: UPLOAD_FAILED }, 400);
  }
  const file = form.get('foto');
  if (!(file instanceof File)) return reply({ ok: false, message: 'Elige una foto.' }, 400);
  if (file.size > MAX_UPLOAD_BYTES) return reply({ ok: false, message: TOO_BIG }, 413);

  let crop: unknown = null;
  try {
    crop = JSON.parse(String(form.get('recorte') ?? 'null'));
  } catch {
    crop = null;
  }

  try {
    const data = await uploadPhoto(db, member, getPhotoStorage(), {
      data: Buffer.from(await file.arrayBuffer()),
      purpose: String(form.get('uso') ?? ''),
      crop,
    });
    return reply({ ok: true, data });
  } catch (err) {
    if (err instanceof UserFacingError) return reply({ ok: false, message: err.message }, 400);
    console.error('No se pudo subir una foto', err);
    return reply({ ok: false, message: UPLOAD_FAILED }, 500);
  }
}
```

- [ ] **Step 2: Servir las fotos del disco (solo local)**

`src/app/fotos/[...key]/route.ts`:

```ts
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { photoDir } from '@/lib/photos/storage';

export const runtime = 'nodejs';

const NAME = /^[0-9a-f-]{36}-(sm|lg)\.webp$/;

/** En producción las fotos viven en R2 y esta ruta no se usa. */
export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const name = key.join('/');
  if (process.env.PHOTO_STORAGE === 'r2' || !NAME.test(name)) return new Response('No encontrado', { status: 404 });
  try {
    const data = await readFile(path.join(photoDir(), name));
    return new Response(new Uint8Array(data), {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' },
    });
  } catch {
    return new Response('No encontrado', { status: 404 });
  }
}
```

- [ ] **Step 3: Selector de foto con recorte**

Antes de escribirlo, abrir `node_modules/react-easy-crop/index.d.ts` (o `Cropper.d.ts`) y confirmar los nombres `Area`, `onCropComplete(croppedArea, croppedAreaPixels)`, `keyboardStep` y `zoomWithScroll`. Si `keyboardStep` no existe en 6.2.4, quitar esa prop: los botones de mover que se agregan abajo cubren el teclado.

`src/components/photo-picker.tsx`:

```tsx
'use client';

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ImageUp } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import Cropper, { type Area } from 'react-easy-crop';
import { Button } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';
import { ACCEPTED_TYPES, MAX_UPLOAD_BYTES } from '@/lib/photos/process';
import type { PhotoPurpose } from '@/lib/photos/service';
import { cn } from '@/lib/utils';

export type UploadedPhoto = { id: string; url: string };

type Props = {
  purpose: PhotoPurpose;
  /** 3/4 para retrato, 1 para cuadrada. */
  aspect: number;
  label: string;
  currentUrl: string | null;
  onUploaded: (photo: UploadedPhoto) => void;
  disabled?: boolean;
};

/** Elegir foto → acomodarla (arrastrar, zoom o botones) → "Usar esta foto". La anterior se queda si algo falla. */
export function PhotoPicker({ purpose, aspect, label, currentUrl, onUploaded, disabled }: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<{ file: File; url: string } | null>(null);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [status, setStatus] = useState<'idle' | 'uploading'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (source) URL.revokeObjectURL(source.url);
  }, [source]);

  useEffect(() => {
    if (source) panelRef.current?.focus();
  }, [source]);

  function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir la misma foto
    if (!file) return;
    if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) {
      setError('Ese archivo no es una foto que podamos abrir. Usa una foto JPG, PNG o WebP.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('La foto pesa más de 15 MB. Elige otra o mándatela por WhatsApp para que se haga más ligera.');
      return;
    }
    setError(null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setSource({ file, url: URL.createObjectURL(file) });
  }

  function nudge(dx: number, dy: number) {
    // react-easy-crop mide `crop` en píxeles de pantalla; un paso fijo de 12 px es suficiente.
    setCrop((c) => ({ x: c.x + dx * 12, y: c.y + dy * 12 }));
  }

  async function upload() {
    if (!source || !area) return;
    setStatus('uploading');
    setError(null);
    const body = new FormData();
    body.set('foto', source.file);
    body.set('uso', purpose);
    body.set('recorte', JSON.stringify(area));
    try {
      const res = await fetch('/api/fotos', { method: 'POST', body });
      const r = (await res.json()) as { ok: true; data: UploadedPhoto } | { ok: false; message: string };
      if (!r.ok) {
        setError(r.message);
      } else {
        onUploaded(r.data);
        setSource(null);
      }
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setStatus('idle');
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <span className="font-medium">{label}</span>
      {!source && (
        <div className="flex flex-wrap items-center gap-4">
          <div className={cn('w-28 shrink-0 overflow-hidden rounded-2xl bg-secondary', aspect === 1 ? 'aspect-square' : 'aspect-[3/4]')}>
            {currentUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={currentUrl} alt="" className="size-full object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center text-base text-muted-foreground">Sin foto</span>
            )}
          </div>
          <input ref={inputRef} id={inputId} type="file" accept={ACCEPTED_TYPES.join(',')} className="sr-only" onChange={choose} disabled={disabled} />
          <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={disabled}>
            <ImageUp className="size-5" aria-hidden /> {currentUrl ? 'Cambiar foto' : 'Elegir foto'}
          </Button>
        </div>
      )}

      {source && (
        <div ref={panelRef} tabIndex={-1} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 outline-none" aria-label="Acomodar la foto" role="group">
          <p className="text-base text-muted-foreground">Arrastra la foto para acomodarla y usa la barra para acercarla. También puedes usar los botones de flechas.</p>
          <div className="relative h-80 overflow-hidden rounded-xl bg-foreground">
            <Cropper
              image={source.url}
              crop={crop}
              zoom={zoom}
              aspect={aspect}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={(_, px) => setArea(px)}
              zoomWithScroll={false}
              keyboardStep={12}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={`${inputId}-zoom`} className="font-medium">
              Acercar
            </label>
            <input
              id={`${inputId}-zoom`}
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="h-12 w-full accent-primary"
            />
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Mover la foto" role="group">
            <Button type="button" variant="outline" size="icon-lg" aria-label="Mover a la izquierda" onClick={() => nudge(-1, 0)}>
              <ArrowLeft aria-hidden />
            </Button>
            <Button type="button" variant="outline" size="icon-lg" aria-label="Mover arriba" onClick={() => nudge(0, -1)}>
              <ArrowUp aria-hidden />
            </Button>
            <Button type="button" variant="outline" size="icon-lg" aria-label="Mover abajo" onClick={() => nudge(0, 1)}>
              <ArrowDown aria-hidden />
            </Button>
            <Button type="button" variant="outline" size="icon-lg" aria-label="Mover a la derecha" onClick={() => nudge(1, 0)}>
              <ArrowRight aria-hidden />
            </Button>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="button" onClick={upload} disabled={!area || status === 'uploading'}>
              {status === 'uploading' ? 'Subiendo foto…' : error ? 'Reintentar' : 'Usar esta foto'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setSource(null)} disabled={status === 'uploading'}>
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
```

Revisar en `src/components/ui/button.tsx` que exista el tamaño `icon-lg`; si no existe, usar `size="icon"` con `className="size-12"`.

- [ ] **Step 4: Revisar tipos y lint**

Run: `pnpm exec tsc --noEmit` y `pnpm lint`
Expected: sin errores.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Subir fotos: ruta, fotos en disco y selector con recorte"
```

(El selector se prueba de punta a punta en la Task 21.)

---

### Task 6: Equipo (servicio)

**Files:**
- Create: `src/lib/team/schemas.ts`, `src/lib/team/service.ts`
- Test: `tests/team.test.ts`

- [ ] **Step 1: Escribir la prueba que falla**

`tests/team.test.ts`:

```ts
import { desc } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog } from '@/db/schema';
import { ConflictError } from '@/lib/errors';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { syncCatalog } from '@/lib/permissions/service';
import { createTeamMember, getTeamMember, listTeam, reorderTeam, setTeamMemberVisible, updateTeamMember } from '@/lib/team/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

const gaby = { name: 'Gaby', role: 'Instructora', certification: 'Pilates Reformer · Avalada por la SEP', bio: 'Combina fuerza y flexibilidad.', kind: 'instructora', photoId: null };

async function lastAudit() {
  const [a] = await db.select().from(auditLog).orderBy(desc(auditLog.createdAt), desc(auditLog.id)).limit(1);
  return a;
}

describe('equipo', () => {
  it('agrega al final y lista en orden', async () => {
    const duena = await makeMember(db);
    await createTeamMember(db, duena, gaby);
    await createTeamMember(db, duena, { ...gaby, name: 'Vero' });
    const team = await listTeam(db, storage);
    expect(team.map((t) => [t.name, t.sortOrder])).toEqual([['Gaby', 1], ['Vero', 2]]);
    expect(await lastAudit()).toMatchObject({ action: 'equipo.crear', entity: 'equipo', summary: 'Agregó a Vero al equipo' });
  });

  it('respeta los límites de texto en el servidor', async () => {
    const duena = await makeMember(db);
    const err = await createTeamMember(db, duena, { ...gaby, bio: 'x'.repeat(181) }).catch((e) => e);
    expect(err.message).toBe('La bio puede tener hasta 180 letras.');
    expect(err.field).toBe('bio');
    await expect(createTeamMember(db, duena, { ...gaby, name: 'Valeria de Santiago Ruiz Pérez' })).rejects.toThrow('hasta 28 letras');
  });

  it('solo quien puede cambiar el equipo', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    await expect(createTeamMember(db, coach, gaby)).rejects.toThrow('No tienes permiso');
  });

  it('edita, anota qué cambió y avisa si alguien más guardó antes', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    const r = await updateTeamMember(db, duena, id, { ...gaby, bio: 'Nueva bio.' }, { expectedVersion: 1 });
    expect(r.version).toBe(2);
    expect(await lastAudit()).toMatchObject({ action: 'equipo.editar', summary: 'Cambió la bio de Gaby' });
    await expect(updateTeamMember(db, duena, id, { ...gaby, role: 'Coach' }, { expectedVersion: 1 })).rejects.toBeInstanceOf(ConflictError);
    await updateTeamMember(db, duena, id, { ...gaby, role: 'Coach' }, { expectedVersion: 1, force: true });
    expect((await getTeamMember(db, storage, id))?.role).toBe('Coach');
  });

  it('cambia la foto y la muestra con su dirección', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    const img = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'retrato', 'center', duena.id);
    await updateTeamMember(db, duena, id, { ...gaby, photoId: p.id }, { expectedVersion: 1 });
    const m = await getTeamMember(db, storage, id);
    expect(m?.photo?.small).toBe(`memoria://${p.id}-sm.webp`);
    expect(await lastAudit()).toMatchObject({ summary: 'Cambió la foto de Gaby' });
  });

  it('rechaza una foto que no existe', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    await expect(updateTeamMember(db, duena, id, { ...gaby, photoId: '00000000-0000-4000-8000-000000000000' }, { expectedVersion: 1 })).rejects.toThrow('Esa foto ya no está');
  });

  it('oculta y vuelve a mostrar', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    await setTeamMemberVisible(db, duena, id, false);
    expect((await getTeamMember(db, storage, id))?.visible).toBe(false);
    expect(await lastAudit()).toMatchObject({ action: 'equipo.ocultar', summary: 'Ocultó a Gaby de la página' });
    await setTeamMemberVisible(db, duena, id, true);
    expect(await lastAudit()).toMatchObject({ action: 'equipo.mostrar', summary: 'Volvió a mostrar a Gaby en la página' });
  });

  it('reordena con la lista completa', async () => {
    const duena = await makeMember(db);
    const a = await createTeamMember(db, duena, gaby);
    const b = await createTeamMember(db, duena, { ...gaby, name: 'Vero' });
    await reorderTeam(db, duena, [b.id, a.id]);
    expect((await listTeam(db, storage)).map((t) => t.name)).toEqual(['Vero', 'Gaby']);
    await expect(reorderTeam(db, duena, [b.id])).rejects.toThrow('La lista cambió');
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `pnpm test tests/team.test.ts`
Expected: FAIL, no encuentra `@/lib/team/service`.

- [ ] **Step 3: Esquemas**

`src/lib/team/schemas.ts`:

```ts
import { z } from 'zod';
import { limitedText } from '@/lib/content/schemas';

export const TEAM_KINDS = ['fundadora', 'instructora'] as const;
export type TeamKind = (typeof TEAM_KINDS)[number];
export const TEAM_KIND_LABELS: Record<TeamKind, string> = { fundadora: 'Fundadora', instructora: 'Instructora' };

export const bioField = limitedText('bio', { label: 'La bio' });
export const certificationField = limitedText('certification', { label: 'La certificación' });
export const photoIdField = z.uuid({ error: 'Revisa los datos.' }).nullable();

export const teamInput = z.object({
  name: limitedText('teamName', { label: 'El nombre', required: 'Escribe su nombre.' }),
  role: limitedText('teamRole', { label: 'El rol', required: 'Escribe su rol, por ejemplo Instructora.' }),
  certification: certificationField,
  bio: bioField,
  kind: z.enum(TEAM_KINDS, { error: 'Elige si es fundadora o instructora.' }),
  photoId: photoIdField,
});
export type TeamInput = z.input<typeof teamInput>;

/** Nombre de cada campo en la bitácora: "Cambió la bio de Gaby". */
export const TEAM_FIELD_LABELS: Record<keyof z.output<typeof teamInput>, string> = {
  name: 'el nombre',
  role: 'el rol',
  certification: 'la certificación',
  bio: 'la bio',
  kind: 'el grupo',
  photoId: 'la foto',
};
```

- [ ] **Step 4: Servicio**

`src/lib/team/service.ts`:

```ts
import { asc, eq, max } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { ConflictError, UserFacingError } from '@/lib/errors';
import { assertCan, type Actor } from '@/lib/permissions/service';
import { assertPhotoExists, photoViews, type PhotoView } from '@/lib/photos/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';
import { TEAM_FIELD_LABELS, teamInput, type TeamKind } from './schemas';

export type TeamMemberView = {
  id: string;
  name: string;
  role: string;
  certification: string;
  bio: string;
  kind: TeamKind;
  photoId: string | null;
  photo: PhotoView | null;
  sortOrder: number;
  visible: boolean;
  userId: string | null;
  version: number;
};

const NOT_FOUND = 'No encontramos a esa persona del equipo.';

function toView(row: typeof teamMember.$inferSelect, photos: Map<string, PhotoView>): TeamMemberView {
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    certification: row.certification,
    bio: row.bio,
    kind: row.kind as TeamKind,
    photoId: row.photoId,
    photo: row.photoId ? (photos.get(row.photoId) ?? null) : null,
    sortOrder: row.sortOrder,
    visible: row.visible,
    userId: row.userId,
    version: row.version,
  };
}

export async function listTeam(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>): Promise<TeamMemberView[]> {
  const rows = await db.select().from(teamMember).orderBy(asc(teamMember.sortOrder), asc(teamMember.name));
  const photos = await photoViews(db, storage, rows.map((r) => r.photoId));
  return rows.map((r) => toView(r, photos));
}

export async function getTeamMember(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, id: string): Promise<TeamMemberView | null> {
  const [row] = await db.select().from(teamMember).where(eq(teamMember.id, id));
  if (!row) return null;
  return toView(row, await photoViews(db, storage, [row.photoId]));
}

export async function createTeamMember(db: Db, actor: Actor, raw: unknown) {
  assertCan(actor, 'equipo.editar');
  const input = parseInput(teamInput, raw);
  return db.transaction(async (tx) => {
    await assertPhotoExists(tx, input.photoId);
    const [{ last }] = await tx.select({ last: max(teamMember.sortOrder) }).from(teamMember);
    const [row] = await tx
      .insert(teamMember)
      .values({ ...input, sortOrder: (last ?? 0) + 1 })
      .returning({ id: teamMember.id });
    await logAudit(tx, { actorId: actor.id, action: 'equipo.crear', entity: 'equipo', entityId: row.id, summary: `Agregó a ${input.name} al equipo` });
    return { id: row.id };
  });
}

export async function updateTeamMember(db: Db, actor: Actor, id: string, raw: unknown, opts: { expectedVersion: number; force?: boolean }) {
  assertCan(actor, 'equipo.editar');
  const input = parseInput(teamInput, raw);
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(teamMember).where(eq(teamMember.id, id)).for('update');
    if (!current) throw new UserFacingError(NOT_FOUND);
    if (!opts.force && current.version !== opts.expectedVersion) throw new ConflictError();
    if (input.photoId !== current.photoId) await assertPhotoExists(tx, input.photoId);

    const changed = (Object.keys(TEAM_FIELD_LABELS) as (keyof typeof TEAM_FIELD_LABELS)[]).filter((k) => input[k] !== current[k]);
    if (changed.length === 0) return { version: current.version };

    const version = current.version + 1;
    await tx.update(teamMember).set({ ...input, version, updatedAt: new Date() }).where(eq(teamMember.id, id));
    await logAudit(tx, {
      actorId: actor.id,
      action: 'equipo.editar',
      entity: 'equipo',
      entityId: id,
      summary: `Cambió ${joinEs(changed.map((k) => TEAM_FIELD_LABELS[k]))} de ${input.name}`,
    });
    return { version };
  });
}

export async function setTeamMemberVisible(db: Db, actor: Actor, id: string, visible: boolean) {
  assertCan(actor, 'equipo.editar');
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(teamMember).where(eq(teamMember.id, id));
    if (!current) throw new UserFacingError(NOT_FOUND);
    if (current.visible === visible) return;
    await tx.update(teamMember).set({ visible, updatedAt: new Date() }).where(eq(teamMember.id, id));
    await logAudit(tx, {
      actorId: actor.id,
      action: visible ? 'equipo.mostrar' : 'equipo.ocultar',
      entity: 'equipo',
      entityId: id,
      summary: visible ? `Volvió a mostrar a ${current.name} en la página` : `Ocultó a ${current.name} de la página`,
    });
  });
}

/** `orderedIds` debe traer a todo el equipo, en el orden nuevo. */
export async function reorderTeam(db: Db, actor: Actor, orderedIds: string[]) {
  assertCan(actor, 'equipo.editar');
  await db.transaction(async (tx) => {
    const rows = await tx.select({ id: teamMember.id }).from(teamMember).for('update');
    const ids = new Set(rows.map((r) => r.id));
    if (orderedIds.length !== ids.size || new Set(orderedIds).size !== ids.size || !orderedIds.every((i) => ids.has(i))) {
      throw new UserFacingError('La lista cambió mientras la ordenabas. Recarga la página e intenta de nuevo.');
    }
    for (const [i, id] of orderedIds.entries()) {
      await tx.update(teamMember).set({ sortOrder: i + 1 }).where(eq(teamMember.id, id));
    }
    await logAudit(tx, { actorId: actor.id, action: 'equipo.ordenar', entity: 'equipo', summary: 'Cambió el orden del equipo' });
  });
}
```

- [ ] **Step 5: Correr las pruebas**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Equipo: agregar, editar, ocultar y ordenar con bitácora"
```

---

### Task 7: Solicitudes de cambio de las coaches y avisos dentro del panel (servicio)

**Files:**
- Create: `src/lib/notifications/service.ts`, `src/lib/team/requests.ts`
- Test: `tests/notifications.test.ts`, `tests/requests.test.ts`

Reglas (spec, "Mi perfil" y "Solicitudes", con el cambio del 2026-11-17): la coach propone bio, certificación y foto; nada toca la ficha hasta que se aprueba; una sola solicitud abierta por ficha (corregir la reemplaza); puede retirarla; quien aprueba puede ajustar el texto; al aprobar, el cambio pasa a la ficha y queda como un cambio más sin publicar (entidad `equipo` en la bitácora, que 1C usa para el resumen); al rechazar, motivo opcional. **Cada solicitud nueva o corregida le llega como aviso dentro del panel a quien puede aprobar, y la respuesta le llega como aviso a la coach. No se manda correo.** Los avisos se crean en la misma transacción que la solicitud: si uno falla, no se guarda ninguno de los dos.

- [ ] **Step 1: Escribir las pruebas de avisos**

`tests/notifications.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { approverIds, closeNotifications, countUnread, listNotifications, markAllRead, markRead, notifyUsers } from '@/lib/notifications/service';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('avisos', () => {
  it('se crean, se cuentan y se marcan como leídos', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const b = await makeMember(db, { name: 'Valeria' });
    await notifyUsers(db, [a.id, b.id], { message: 'Gaby pidió cambiar la bio', href: '/panel/equipo/solicitudes/1', refId: 'r1' });
    expect(await countUnread(db, a.id)).toBe(1);
    const [n] = await listNotifications(db, a.id);
    expect(n).toMatchObject({ message: 'Gaby pidió cambiar la bio', href: '/panel/equipo/solicitudes/1', readAt: null });

    expect(await markRead(db, a.id, n.id)).toBe('/panel/equipo/solicitudes/1');
    expect(await countUnread(db, a.id)).toBe(0);
    expect(await countUnread(db, b.id)).toBe(1);
  });

  it('nadie abre los avisos de otra persona', async () => {
    const a = await makeMember(db);
    const b = await makeMember(db);
    await notifyUsers(db, [a.id], { message: 'Hola', href: '/panel' });
    const [n] = await listNotifications(db, a.id);
    expect(await markRead(db, b.id, n.id)).toBeNull();
    expect(await countUnread(db, a.id)).toBe(1);
  });

  it('cerrar por referencia los marca leídos para todas', async () => {
    const a = await makeMember(db);
    const b = await makeMember(db);
    await notifyUsers(db, [a.id, b.id], { message: 'Uno', href: '/panel', refId: 'r1' });
    await notifyUsers(db, [a.id], { message: 'Otro', href: '/panel', refId: 'r2' });
    await closeNotifications(db, 'r1');
    expect(await countUnread(db, a.id)).toBe(1);
    expect(await countUnread(db, b.id)).toBe(0);
    await markAllRead(db, a.id);
    expect(await countUnread(db, a.id)).toBe(0);
  });

  it('quien aprueba: activas, con permiso, sin contar a quien pidió', async () => {
    const x = await makeMember(db, { name: 'Ximena' });
    await makeMember(db, { name: 'Valeria', active: false });
    const both = await makeMember(db, { name: 'Andrea', role: 'coach', permissions: ['perfil.proponer', 'perfil.aprobar'] });
    await makeMember(db, { name: 'Gaby', role: 'coach' });
    expect((await approverIds(db, both.id)).sort()).toEqual([x.id]);
    expect((await approverIds(db)).sort()).toEqual([x.id, both.id].sort());
  });

  it('el href siempre es del panel', async () => {
    const a = await makeMember(db);
    await expect(notifyUsers(db, [a.id], { message: 'x', href: 'https://otro.sitio' })).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `pnpm test tests/notifications.test.ts`
Expected: FAIL, no encuentra `@/lib/notifications/service`.

- [ ] **Step 3: Servicio de avisos**

`src/lib/notifications/service.ts`:

```ts
import { and, desc, eq, inArray, isNull, ne } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { notification, user, userPermission } from '@/db/schema';

export type NotificationView = { id: string; message: string; href: string; readAt: Date | null; createdAt: Date };

/** Crea un aviso para cada persona. Usar dentro de la misma transacción que el cambio que lo origina. */
export async function notifyUsers(db: DbOrTx, userIds: string[], n: { message: string; href: string; refId?: string }) {
  if (!n.href.startsWith('/panel')) throw new Error(`Un aviso solo puede llevar a /panel, no a ${n.href}`);
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return;
  await db.insert(notification).values(ids.map((userId) => ({ userId, message: n.message, href: n.href, refId: n.refId ?? null })));
}

/** Personas activas que pueden aprobar cambios de perfil, menos `exceptUserId`. */
export async function approverIds(db: DbOrTx, exceptUserId?: string): Promise<string[]> {
  const rows = await db
    .select({ id: user.id })
    .from(userPermission)
    .innerJoin(user, eq(user.id, userPermission.userId))
    .where(and(eq(userPermission.permissionKey, 'perfil.aprobar'), eq(user.active, true), exceptUserId ? ne(user.id, exceptUserId) : undefined));
  return rows.map((r) => r.id);
}

/** Marca como leídos, para todas, los avisos de algo que ya se resolvió. */
export async function closeNotifications(db: DbOrTx, refId: string) {
  await db.update(notification).set({ readAt: new Date() }).where(and(eq(notification.refId, refId), isNull(notification.readAt)));
}

export async function listNotifications(db: DbOrTx, userId: string, limit = 30): Promise<NotificationView[]> {
  return db
    .select({ id: notification.id, message: notification.message, href: notification.href, readAt: notification.readAt, createdAt: notification.createdAt })
    .from(notification)
    .where(eq(notification.userId, userId))
    .orderBy(desc(notification.createdAt), desc(notification.id))
    .limit(limit);
}

export async function countUnread(db: DbOrTx, userId: string): Promise<number> {
  const rows = await db
    .select({ id: notification.id })
    .from(notification)
    .where(and(eq(notification.userId, userId), isNull(notification.readAt)));
  return rows.length;
}

/** Marca uno como leído y devuelve a dónde lleva. null si no es de esa persona. */
export async function markRead(db: DbOrTx, userId: string, id: string): Promise<string | null> {
  const [row] = await db.select({ href: notification.href, readAt: notification.readAt }).from(notification).where(and(eq(notification.id, id), eq(notification.userId, userId)));
  if (!row) return null;
  if (!row.readAt) await db.update(notification).set({ readAt: new Date() }).where(inArray(notification.id, [id]));
  return row.href;
}

export async function markAllRead(db: DbOrTx, userId: string) {
  await db.update(notification).set({ readAt: new Date() }).where(and(eq(notification.userId, userId), isNull(notification.readAt)));
}
```

Run: `pnpm test tests/notifications.test.ts`
Expected: PASS.

- [ ] **Step 4: Escribir las pruebas de solicitudes**

`tests/requests.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { profileChangeRequest, teamMember } from '@/db/schema';
import { countUnread, listNotifications } from '@/lib/notifications/service';
import { syncCatalog, type Actor } from '@/lib/permissions/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import {
  approveProfileChange,
  countPendingRequests,
  getMyProfile,
  getRequestForReview,
  listPendingRequests,
  rejectProfileChange,
  submitProfileChange,
  withdrawProfileChange,
} from '@/lib/team/requests';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
let coach: Actor;
let duena: Actor;
let duena2: Actor;
let fichaId: string;
const storage = memoryStorage();

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  duena = await makeMember(db, { name: 'Ximena' });
  duena2 = await makeMember(db, { name: 'Valeria' });
  coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
  const [row] = await db
    .insert(teamMember)
    .values({ name: 'Gaby', role: 'Instructora', certification: 'Pilates Reformer', bio: 'Bio vieja.', kind: 'instructora', sortOrder: 1, userId: coach.id })
    .returning({ id: teamMember.id });
  fichaId = row.id;
});

async function ficha() {
  const [row] = await db.select().from(teamMember).where(eq(teamMember.id, fichaId));
  return row;
}

const cambio = (bio: string) => ({ bio, certification: 'Pilates Reformer', photoId: null });

describe('submitProfileChange', () => {
  it('no toca la ficha hasta que se aprueba', async () => {
    await submitProfileChange(db, coach, cambio('Bio nueva.'));
    expect((await ficha()).bio).toBe('Bio vieja.');
    const mine = await getMyProfile(db, storage, coach);
    expect(mine?.open).toMatchObject({ status: 'en_revision', bio: 'Bio nueva.', certification: null, photoId: null });
    expect(mine?.member.bio).toBe('Bio vieja.');
  });

  it('avisa dentro del panel a cada dueña, al pedir y al corregir', async () => {
    const r = await submitProfileChange(db, coach, cambio('Uno.'));
    const [n] = await listNotifications(db, duena.id);
    expect(n).toMatchObject({ message: 'Gaby pidió cambiar la bio', href: `/panel/equipo/solicitudes/${r.id}`, readAt: null });
    expect(await countUnread(db, duena2.id)).toBe(1);
    expect(await countUnread(db, coach.id)).toBe(0);

    const again = await submitProfileChange(db, coach, { bio: 'Dos.', certification: 'Pilates Reformer', photoId: null });
    expect(again.replaced).toBe(true);
    // El aviso viejo se cierra y llega uno nuevo: siempre queda uno sin leer por dueña.
    expect(await countUnread(db, duena.id)).toBe(1);
    expect((await listNotifications(db, duena.id))[0].message).toBe('Gaby corrigió su solicitud: ahora pide cambiar la bio');
    const rows = await db.select().from(profileChangeRequest);
    expect(rows).toHaveLength(1);
    expect(rows[0].bio).toBe('Dos.');
  });

  it('pide cambiar algo', async () => {
    await expect(submitProfileChange(db, coach, cambio('Bio vieja.'))).rejects.toThrow('No cambiaste nada');
  });

  it('respeta los límites', async () => {
    const err = await submitProfileChange(db, coach, { bio: 'x'.repeat(181), certification: '', photoId: null }).catch((e) => e);
    expect(err.field).toBe('bio');
  });

  it('pide tener la ficha ligada', async () => {
    const otra = await makeMember(db, { name: 'Vero', role: 'coach' });
    await expect(submitProfileChange(db, otra, { bio: 'Hola.', certification: '', photoId: null })).rejects.toThrow('no está ligada');
    expect(await getMyProfile(db, storage, otra)).toBeNull();
  });

  it('quien no puede proponer, no propone', async () => {
    await expect(submitProfileChange(db, duena, { bio: 'Hola.', certification: '', photoId: null })).rejects.toThrow('No tienes permiso');
  });
});

describe('retirar', () => {
  it('cierra la solicitud abierta y sus avisos', async () => {
    await submitProfileChange(db, coach, cambio('Uno.'));
    await withdrawProfileChange(db, coach);
    expect(await countPendingRequests(db)).toBe(0);
    expect((await getMyProfile(db, storage, coach))?.open).toBeNull();
    expect(await countUnread(db, duena.id)).toBe(0);
  });
});

describe('aprobar y rechazar', () => {
  async function abrir(bio = 'Bio nueva.') {
    const r = await submitProfileChange(db, coach, { bio, certification: 'Certificada en Reformer', photoId: null });
    return r.id;
  }

  it('lista lo pendiente con frases simples', async () => {
    await abrir();
    expect(await listPendingRequests(db)).toEqual([expect.objectContaining({ name: 'Gaby', changes: ['la bio', 'la certificación'] })]);
  });

  it('aprobar pasa el cambio a la ficha, con ajuste de texto, y avisa a la coach', async () => {
    const id = await abrir();
    await approveProfileChange(db, duena, id, { bio: 'Bio nueva, ajustada.' });
    const f = await ficha();
    expect(f).toMatchObject({ bio: 'Bio nueva, ajustada.', certification: 'Certificada en Reformer', version: 2 });
    const review = await getRequestForReview(db, storage, id);
    expect(review?.request).toMatchObject({ status: 'aprobada', bio: 'Bio nueva, ajustada.', reviewedBy: duena.id });
    expect((await getMyProfile(db, storage, coach))?.last?.status).toBe('aprobada');

    // A las dueñas se les cierra el aviso; a la coach le llega la respuesta.
    expect(await countUnread(db, duena2.id)).toBe(0);
    const [n] = await listNotifications(db, coach.id);
    expect(n).toMatchObject({ message: 'Aprobaron tu cambio de la bio y la certificación. Se verá en la página cuando se publique.', href: '/panel/mi-perfil' });
  });

  it('aprobar con foto cambia la foto', async () => {
    const img = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'retrato', 'center', coach.id);
    const r = await submitProfileChange(db, coach, { bio: 'Bio vieja.', certification: 'Pilates Reformer', photoId: p.id });
    await approveProfileChange(db, duena, r.id, {});
    expect((await ficha()).photoId).toBe(p.id);
  });

  it('no se aprueba dos veces ni la propia', async () => {
    const id = await abrir();
    await approveProfileChange(db, duena, id, {});
    await expect(approveProfileChange(db, duena, id, {})).rejects.toThrow('ya se revisó');

    const both = await makeMember(db, { name: 'Andrea', role: 'coach', permissions: ['perfil.proponer', 'perfil.aprobar'] });
    await db.insert(teamMember).values({ name: 'Andrea', role: 'Instructora', kind: 'instructora', sortOrder: 2, userId: both.id });
    const own = await submitProfileChange(db, both, { bio: 'Mía.', certification: '', photoId: null });
    expect(await countUnread(db, both.id)).toBe(0); // no se avisa a sí misma
    await expect(approveProfileChange(db, both, own.id, {})).rejects.toThrow('No puedes aprobar tu propia solicitud');
  });

  it('el ajuste respeta los límites', async () => {
    const id = await abrir();
    await expect(approveProfileChange(db, duena, id, { bio: 'x'.repeat(181) })).rejects.toThrow('hasta 180 letras');
    expect((await ficha()).bio).toBe('Bio vieja.');
  });

  it('rechazar guarda el motivo, no toca la ficha y avisa a la coach', async () => {
    const id = await abrir();
    await rejectProfileChange(db, duena, id, 'Usa tu foto del estudio, por favor.');
    expect((await ficha()).bio).toBe('Bio vieja.');
    expect((await getMyProfile(db, storage, coach))?.last).toMatchObject({ status: 'rechazada', rejectReason: 'Usa tu foto del estudio, por favor.' });
    expect((await listNotifications(db, coach.id))[0].message).toBe('No se aprobó tu cambio de la bio y la certificación. Toca para ver el motivo.');
  });

  it('solo quien puede aprobar', async () => {
    const id = await abrir();
    const recepcion = await makeMember(db, { role: 'recepcion' });
    await expect(approveProfileChange(db, recepcion, id, {})).rejects.toThrow('No tienes permiso');
    await expect(rejectProfileChange(db, recepcion, id, '')).rejects.toThrow('No tienes permiso');
  });
});
```

- [ ] **Step 5: Correr y ver que falla**

Run: `pnpm test tests/requests.test.ts`
Expected: FAIL, no encuentra `@/lib/team/requests`.

- [ ] **Step 6: Servicio de solicitudes**

`src/lib/team/requests.ts`:

```ts
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { profileChangeRequest, teamMember } from '@/db/schema';
import { isUniqueViolation } from '@/lib/accounts/service';
import { logAudit } from '@/lib/audit';
import { limitedText } from '@/lib/content/schemas';
import { UserFacingError } from '@/lib/errors';
import { approverIds, closeNotifications, notifyUsers } from '@/lib/notifications/service';
import { assertCan, type Actor } from '@/lib/permissions/service';
import { assertPhotoExists, photoViews, type PhotoView } from '@/lib/photos/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';
import { bioField, certificationField, photoIdField } from './schemas';
import { getTeamMember, type TeamMemberView } from './service';

export type RequestStatus = 'en_revision' | 'aprobada' | 'rechazada' | 'retirada';
export type RequestView = {
  id: string;
  status: RequestStatus;
  bio: string | null;
  certification: string | null;
  photoId: string | null;
  photo: PhotoView | null;
  rejectReason: string | null;
  requestedBy: string | null;
  reviewedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  reviewedAt: Date | null;
};

const proposalInput = z.object({ bio: bioField, certification: certificationField, photoId: photoIdField });
const adjustmentsInput = z.object({ bio: bioField.optional(), certification: certificationField.optional() });

const NOT_LINKED = 'Tu cuenta todavía no está ligada a tu ficha del equipo. Pídele a una dueña que la ligue.';
const NOT_FOUND = 'No encontramos esa solicitud.';
const reviewHref = (id: string) => `/panel/equipo/solicitudes/${id}`;

type Row = typeof profileChangeRequest.$inferSelect;

/** Frases de lo que cambia una solicitud: ["la bio", "la foto"]. */
export function requestChanges(r: Pick<Row, 'bio' | 'certification' | 'photoId'>): string[] {
  return [r.bio !== null && 'la bio', r.certification !== null && 'la certificación', r.photoId !== null && 'la foto'].filter((v): v is string => !!v);
}

function toView(r: Row, photos: Map<string, PhotoView>): RequestView {
  return {
    id: r.id,
    status: r.status as RequestStatus,
    bio: r.bio,
    certification: r.certification,
    photoId: r.photoId,
    photo: r.photoId ? (photos.get(r.photoId) ?? null) : null,
    rejectReason: r.rejectReason,
    requestedBy: r.requestedBy,
    reviewedBy: r.reviewedBy,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    reviewedAt: r.reviewedAt,
  };
}

async function linkedMember(db: DbOrTx, actor: Actor) {
  const [m] = await db.select().from(teamMember).where(eq(teamMember.userId, actor.id));
  return m ?? null;
}

/** Lo que ve la coach en "Mi perfil". null = su cuenta no está ligada a ninguna ficha. */
export async function getMyProfile(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, actor: Actor): Promise<{ member: TeamMemberView; open: RequestView | null; last: RequestView | null } | null> {
  assertCan(actor, 'perfil.proponer');
  const m = await linkedMember(db, actor);
  if (!m) return null;
  const member = (await getTeamMember(db, storage, m.id))!;
  const rows = await db.select().from(profileChangeRequest).where(eq(profileChangeRequest.teamMemberId, m.id)).orderBy(desc(profileChangeRequest.updatedAt)).limit(5);
  const photos = await photoViews(db, storage, rows.map((r) => r.photoId));
  const open = rows.find((r) => r.status === 'en_revision');
  const last = rows.find((r) => r.status === 'aprobada' || r.status === 'rechazada');
  return { member, open: open ? toView(open, photos) : null, last: last ? toView(last, photos) : null };
}

export async function submitProfileChange(db: Db, actor: Actor, raw: unknown) {
  assertCan(actor, 'perfil.proponer');
  const input = parseInput(proposalInput, raw);

  return db
    .transaction(async (tx) => {
      const m = await linkedMember(tx, actor);
      if (!m) throw new UserFacingError(NOT_LINKED);
      // null = no lo cambia. La foto en null significa "dejo la que tengo".
      const proposal = {
        bio: input.bio !== m.bio ? input.bio : null,
        certification: input.certification !== m.certification ? input.certification : null,
        photoId: input.photoId && input.photoId !== m.photoId ? input.photoId : null,
      };
      const changes = requestChanges(proposal);
      if (changes.length === 0) throw new UserFacingError('No cambiaste nada todavía. Cambia tu bio, tu certificación o tu foto.');
      await assertPhotoExists(tx, proposal.photoId);
      const approvers = await approverIds(tx, actor.id);

      const [open] = await tx
        .select()
        .from(profileChangeRequest)
        .where(and(eq(profileChangeRequest.teamMemberId, m.id), eq(profileChangeRequest.status, 'en_revision')))
        .for('update');
      if (open) {
        await tx.update(profileChangeRequest).set({ ...proposal, updatedAt: new Date() }).where(eq(profileChangeRequest.id, open.id));
        await closeNotifications(tx, open.id);
        await notifyUsers(tx, approvers, { message: `${m.name} corrigió su solicitud: ahora pide cambiar ${joinEs(changes)}`, href: reviewHref(open.id), refId: open.id });
        await logAudit(tx, { actorId: actor.id, action: 'perfil.corregir', entity: 'solicitud', entityId: open.id, summary: `${m.name} corrigió su solicitud de cambio` });
        return { id: open.id, replaced: true };
      }
      const [row] = await tx
        .insert(profileChangeRequest)
        .values({ teamMemberId: m.id, requestedBy: actor.id, status: 'en_revision', ...proposal })
        .returning({ id: profileChangeRequest.id });
      await notifyUsers(tx, approvers, { message: `${m.name} pidió cambiar ${joinEs(changes)}`, href: reviewHref(row.id), refId: row.id });
      await logAudit(tx, { actorId: actor.id, action: 'perfil.solicitar', entity: 'solicitud', entityId: row.id, summary: `${m.name} pidió cambiar ${joinEs(changes)}` });
      return { id: row.id, replaced: false };
    })
    .catch((err) => {
      // Dos envíos al mismo tiempo chocan con el índice de "una abierta por ficha".
      if (isUniqueViolation(err)) throw new UserFacingError('Ya estábamos guardando tu solicitud. Recarga la página para verla.');
      throw err;
    });
}

export async function withdrawProfileChange(db: Db, actor: Actor) {
  assertCan(actor, 'perfil.proponer');
  await db.transaction(async (tx) => {
    const m = await linkedMember(tx, actor);
    if (!m) throw new UserFacingError(NOT_LINKED);
    const closed = await tx
      .update(profileChangeRequest)
      .set({ status: 'retirada', updatedAt: new Date() })
      .where(and(eq(profileChangeRequest.teamMemberId, m.id), eq(profileChangeRequest.status, 'en_revision')))
      .returning({ id: profileChangeRequest.id });
    if (closed.length === 0) return;
    await closeNotifications(tx, closed[0].id);
    await logAudit(tx, { actorId: actor.id, action: 'perfil.retirar', entity: 'solicitud', entityId: closed[0].id, summary: `${m.name} retiró su solicitud de cambio` });
  });
}

export type PendingRequest = { id: string; teamMemberId: string; name: string; changes: string[]; updatedAt: Date };

export async function listPendingRequests(db: DbOrTx): Promise<PendingRequest[]> {
  const rows = await db
    .select({ r: profileChangeRequest, name: teamMember.name })
    .from(profileChangeRequest)
    .innerJoin(teamMember, eq(teamMember.id, profileChangeRequest.teamMemberId))
    .where(eq(profileChangeRequest.status, 'en_revision'))
    .orderBy(asc(profileChangeRequest.createdAt));
  return rows.map(({ r, name }) => ({ id: r.id, teamMemberId: r.teamMemberId, name, changes: requestChanges(r), updatedAt: r.updatedAt }));
}

export async function countPendingRequests(db: DbOrTx) {
  return (await db.select({ id: profileChangeRequest.id }).from(profileChangeRequest).where(eq(profileChangeRequest.status, 'en_revision'))).length;
}

/** Solicitud + ficha actual ("antes"). */
export async function getRequestForReview(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, id: string) {
  const [r] = await db.select().from(profileChangeRequest).where(eq(profileChangeRequest.id, id));
  if (!r) return null;
  const member = await getTeamMember(db, storage, r.teamMemberId);
  if (!member) return null;
  return { request: toView(r, await photoViews(db, storage, [r.photoId])), member, changes: requestChanges(r) };
}

async function openForReview(tx: DbOrTx, actor: Actor, id: string) {
  const [r] = await tx.select().from(profileChangeRequest).where(eq(profileChangeRequest.id, id)).for('update');
  if (!r) throw new UserFacingError(NOT_FOUND);
  if (r.status !== 'en_revision') throw new UserFacingError('Esta solicitud ya se revisó o la coach la retiró.');
  if (r.requestedBy === actor.id) throw new UserFacingError('No puedes aprobar tu propia solicitud. Pídeselo a otra dueña.');
  const [m] = await tx.select().from(teamMember).where(eq(teamMember.id, r.teamMemberId)).for('update');
  if (!m) throw new UserFacingError(NOT_FOUND);
  return { r, m };
}

/** Cierra los avisos de las dueñas y le avisa a la coach la respuesta. */
async function answerCoach(tx: DbOrTx, r: Row, message: string) {
  await closeNotifications(tx, r.id);
  if (r.requestedBy) await notifyUsers(tx, [r.requestedBy], { message, href: '/panel/mi-perfil' });
}

export async function approveProfileChange(db: Db, actor: Actor, id: string, rawAdjustments: unknown) {
  assertCan(actor, 'perfil.aprobar');
  const adj = parseInput(adjustmentsInput, rawAdjustments ?? {});
  await db.transaction(async (tx) => {
    const { r, m } = await openForReview(tx, actor, id);
    // Solo se ajustan los campos que la coach pidió cambiar.
    const bio = r.bio !== null ? (adj.bio ?? r.bio) : null;
    const certification = r.certification !== null ? (adj.certification ?? r.certification) : null;
    if (r.photoId) await assertPhotoExists(tx, r.photoId);

    await tx
      .update(teamMember)
      .set({
        ...(bio !== null && { bio }),
        ...(certification !== null && { certification }),
        ...(r.photoId !== null && { photoId: r.photoId }),
        version: m.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(teamMember.id, m.id));
    await tx
      .update(profileChangeRequest)
      .set({ status: 'aprobada', bio, certification, reviewedBy: actor.id, reviewedAt: new Date(), updatedAt: new Date() })
      .where(eq(profileChangeRequest.id, r.id));
    const what = joinEs(requestChanges(r));
    await answerCoach(tx, r, `Aprobaron tu cambio de ${what}. Se verá en la página cuando se publique.`);
    // Entidad "equipo": cuenta como un cambio de la página sin publicar (1C).
    await logAudit(tx, { actorId: actor.id, action: 'perfil.aprobar', entity: 'equipo', entityId: m.id, summary: `Aprobó el cambio de ${what} de ${m.name}` });
  });
}

export async function rejectProfileChange(db: Db, actor: Actor, id: string, rawReason: unknown) {
  assertCan(actor, 'perfil.aprobar');
  const reason = parseInput(limitedText('rejectReason', { label: 'El motivo' }), rawReason ?? '');
  await db.transaction(async (tx) => {
    const { r, m } = await openForReview(tx, actor, id);
    await tx
      .update(profileChangeRequest)
      .set({ status: 'rechazada', rejectReason: reason || null, reviewedBy: actor.id, reviewedAt: new Date(), updatedAt: new Date() })
      .where(eq(profileChangeRequest.id, r.id));
    const what = joinEs(requestChanges(r));
    await answerCoach(tx, r, reason ? `No se aprobó tu cambio de ${what}. Toca para ver el motivo.` : `No se aprobó tu cambio de ${what}.`);
    await logAudit(tx, { actorId: actor.id, action: 'perfil.rechazar', entity: 'solicitud', entityId: r.id, summary: `Rechazó el cambio que pidió ${m.name}` });
  });
}
```

- [ ] **Step 7: Correr las pruebas**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "Solicitudes de cambio de las coaches con aprobación y avisos dentro del panel"
```

---

### Task 8: Galería (servicio)

**Files:**
- Create: `src/lib/gallery/service.ts`
- Test: `tests/gallery.test.ts`

- [ ] **Step 1: Escribir la prueba que falla**

`tests/gallery.test.ts`:

```ts
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { ConflictError } from '@/lib/errors';
import { GALLERY_SLOTS, listGallery, saveGallerySlot } from '@/lib/gallery/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

async function foto(shape: 'retrato' | 'cuadrada') {
  const img = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: '#fff' } }).jpeg().toBuffer();
  return storePhoto(db, storage, img, shape, 'center', null);
}

describe('galería', () => {
  it('tiene 3 espacios: uno vertical y dos cuadrados', () => {
    expect(GALLERY_SLOTS.map((s) => [s.slot, s.shape])).toEqual([[1, 'retrato'], [2, 'cuadrada'], [3, 'cuadrada']]);
  });

  it('lista los 3 aunque estén vacíos', async () => {
    const g = await listGallery(db, storage);
    expect(g.map((s) => [s.slot, s.photo, s.alt, s.version])).toEqual([[1, null, '', null], [2, null, '', null], [3, null, '', null]]);
  });

  it('guarda foto y descripción, y avisa si falta la descripción', async () => {
    const duena = await makeMember(db);
    const p = await foto('cuadrada');
    const r = await saveGallerySlot(db, duena, 2, { photoId: p.id, alt: '' }, { expectedVersion: null });
    expect(r).toEqual({ version: 1, missingAlt: true });
    const r2 = await saveGallerySlot(db, duena, 2, { photoId: p.id, alt: 'Grupo de alumnas en el estudio' }, { expectedVersion: 1 });
    expect(r2).toEqual({ version: 2, missingAlt: false });
    const g = await listGallery(db, storage);
    expect(g[1]).toMatchObject({ slot: 2, alt: 'Grupo de alumnas en el estudio', version: 2 });
    expect(g[1].photo?.small).toBe(`memoria://${p.id}-sm.webp`);
  });

  it('revisa límites, espacio, permiso y versión', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach' });
    const p = await foto('retrato');
    await expect(saveGallerySlot(db, duena, 1, { photoId: p.id, alt: 'x'.repeat(121) }, { expectedVersion: null })).rejects.toThrow('hasta 120 letras');
    await expect(saveGallerySlot(db, duena, 4, { photoId: p.id, alt: '' }, { expectedVersion: null })).rejects.toThrow('Revisa los datos.');
    await expect(saveGallerySlot(db, coach, 1, { photoId: p.id, alt: '' }, { expectedVersion: null })).rejects.toThrow('No tienes permiso');
    await saveGallerySlot(db, duena, 1, { photoId: p.id, alt: 'Arcos' }, { expectedVersion: null });
    await expect(saveGallerySlot(db, duena, 1, { photoId: p.id, alt: 'Arcos del estudio' }, { expectedVersion: null })).rejects.toBeInstanceOf(ConflictError);
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `pnpm test tests/gallery.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`src/lib/gallery/service.ts`:

```ts
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { gallerySlot } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { limitedText } from '@/lib/content/schemas';
import { ConflictError, UserFacingError } from '@/lib/errors';
import { assertCan, type Actor } from '@/lib/permissions/service';
import type { PhotoShape } from '@/lib/photos/process';
import { assertPhotoExists, photoViews, type PhotoPurpose, type PhotoView } from '@/lib/photos/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';

export const GALLERY_SLOTS = [
  { slot: 1, shape: 'retrato', purpose: 'galeria_vertical', label: 'Foto grande de la izquierda' },
  { slot: 2, shape: 'cuadrada', purpose: 'galeria_cuadrada', label: 'Foto de arriba a la derecha' },
  { slot: 3, shape: 'cuadrada', purpose: 'galeria_cuadrada', label: 'Foto de abajo a la derecha' },
] as const satisfies readonly { slot: number; shape: PhotoShape; purpose: PhotoPurpose; label: string }[];

export type GallerySlotView = { slot: number; label: string; shape: PhotoShape; purpose: PhotoPurpose; photo: PhotoView | null; photoId: string | null; alt: string; version: number | null };

const slotInput = z.object({
  photoId: z.uuid({ error: 'Elige una foto.' }),
  alt: limitedText('alt', { label: 'La descripción' }),
});

export async function listGallery(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>): Promise<GallerySlotView[]> {
  const rows = await db.select().from(gallerySlot);
  const photos = await photoViews(db, storage, rows.map((r) => r.photoId));
  return GALLERY_SLOTS.map((s) => {
    const row = rows.find((r) => r.slot === s.slot);
    return {
      ...s,
      photoId: row?.photoId ?? null,
      photo: row?.photoId ? (photos.get(row.photoId) ?? null) : null,
      alt: row?.alt ?? '',
      version: row?.version ?? null,
    };
  });
}

export async function saveGallerySlot(db: Db, actor: Actor, slot: number, raw: unknown, opts: { expectedVersion: number | null; force?: boolean }) {
  assertCan(actor, 'galeria.editar');
  const def = GALLERY_SLOTS.find((s) => s.slot === slot);
  if (!def) throw new UserFacingError('Revisa los datos.');
  const input = parseInput(slotInput, raw);

  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(gallerySlot).where(eq(gallerySlot.slot, slot)).for('update');
    if (!opts.force && (current?.version ?? null) !== opts.expectedVersion) throw new ConflictError();
    if (input.photoId !== current?.photoId) await assertPhotoExists(tx, input.photoId);

    const changes = [input.photoId !== current?.photoId && 'la foto', input.alt !== (current?.alt ?? '') && 'la descripción'].filter((v): v is string => !!v);
    if (current && changes.length === 0) return { version: current.version, missingAlt: input.alt === '' };

    const version = (current?.version ?? 0) + 1;
    if (current) {
      await tx.update(gallerySlot).set({ ...input, version, updatedBy: actor.id, updatedAt: new Date() }).where(eq(gallerySlot.slot, slot));
    } else {
      await tx.insert(gallerySlot).values({ slot, ...input, version, updatedBy: actor.id });
    }
    await logAudit(tx, { actorId: actor.id, action: 'galeria.guardar', entity: 'galeria', entityId: String(slot), summary: `Cambió ${joinEs(changes)} de la galería (${def.label.toLowerCase()})` });
    return { version, missingAlt: input.alt === '' };
  });
}
```

- [ ] **Step 4: Correr las pruebas**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Galería de 3 espacios con descripción de cada foto"
```

---

### Task 9: Ligar la cuenta de una coach con su ficha (servicio)

**Files:**
- Modify: `src/lib/accounts/service.ts`
- Test: `tests/accounts.test.ts` (agregar casos)

Spec, "Ligar cuenta y ficha": al agregar a una persona con rol Coach, la dueña elige "¿Cuál es su ficha en el equipo?" (o "Todavía no tiene ficha"); se puede cambiar después desde la persona.

- [ ] **Step 1: Escribir las pruebas que fallan**

Agregar al final de `tests/accounts.test.ts` (y `teamMember` al import de `@/db/schema`; `linkTeamMember` y `listLinkableTeamMembers` al import del servicio):

```ts
describe('ficha del equipo', () => {
  async function ficha(name: string, userId: string | null = null) {
    const [row] = await db.insert(teamMember).values({ name, role: 'Instructora', kind: 'instructora', sortOrder: 1, userId }).returning({ id: teamMember.id });
    return row.id;
  }

  it('al agregar a una coach se liga con su ficha', async () => {
    const duena = await makeMember(db);
    const fichaId = await ficha('Gaby');
    const { id } = await createMember(db, duena, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: ['perfil.proponer'], teamMemberId: fichaId }, { sendInvite });
    expect((await getMember(db, id))?.teamMember).toEqual({ id: fichaId, name: 'Gaby' });
  });

  it('si la ficha ya es de otra persona, no crea la cuenta', async () => {
    const duena = await makeMember(db);
    const otra = await makeMember(db, { role: 'coach' });
    const fichaId = await ficha('Gaby', otra.id);
    await expect(
      createMember(db, duena, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [], teamMemberId: fichaId }, { sendInvite }),
    ).rejects.toThrow('Esa ficha ya está ligada a otra persona.');
    expect((await listMembers(db)).some((m) => m.email === 'gaby@correo.mx')).toBe(false);
    expect(sendInvite).not.toHaveBeenCalled();
  });

  it('cambiar o quitar la ficha después', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Vero', role: 'coach' });
    const a = await ficha('Vero');
    const b = await ficha('Vero Catzin');
    await linkTeamMember(db, duena, coach.id, a);
    await linkTeamMember(db, duena, coach.id, b);
    expect((await getMember(db, coach.id))?.teamMember?.id).toBe(b);
    expect((await listLinkableTeamMembers(db)).map((t) => t.id)).toContain(a);
    await linkTeamMember(db, duena, coach.id, null);
    expect((await getMember(db, coach.id))?.teamMember).toBeNull();
  });

  it('solo quien maneja cuentas puede ligar', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    const a = await ficha('Vero');
    await expect(linkTeamMember(db, coach, coach.id, a)).rejects.toThrow('No tienes permiso');
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `pnpm test tests/accounts.test.ts`
Expected: FAIL (`linkTeamMember` no existe; `teamMemberId` no se acepta).

- [ ] **Step 3: Implementar**

En `src/lib/accounts/service.ts`:

1. Importar `teamMember` de `@/db/schema` y `and, isNull, or` de `drizzle-orm`.
2. En `memberInput`, agregar: `teamMemberId: z.uuid({ error: 'Elige su ficha de la lista.' }).nullable().optional(),`
3. `insertMember` recibe `teamMemberId?: string | null` en `input` y, dentro de la transacción, después de insertar los permisos y antes de la bitácora:

```ts
      if (input.teamMemberId) await claimTeamMember(tx, id, input.teamMemberId);
```

4. Agregar arriba de `insertMember`:

```ts
const TEAM_TAKEN = 'Esa ficha ya está ligada a otra persona.';

/** Liga la ficha a la cuenta si nadie más la tiene. */
async function claimTeamMember(tx: DbOrTx, userId: string, teamMemberId: string) {
  const claimed = await tx
    .update(teamMember)
    .set({ userId, updatedAt: new Date() })
    .where(and(eq(teamMember.id, teamMemberId), or(isNull(teamMember.userId), eq(teamMember.userId, userId))))
    .returning({ name: teamMember.name });
  if (claimed.length === 0) throw new UserFacingError(TEAM_TAKEN, 'teamMemberId');
  return claimed[0].name;
}
```

5. Agregar al final del archivo:

```ts
export async function linkTeamMember(db: Db, actor: Actor, userId: string, teamMemberId: string | null) {
  assertCan(actor, 'cuentas.gestionar');
  const id = parseInput(z.uuid({ error: 'Elige su ficha de la lista.' }).nullable(), teamMemberId);
  await db.transaction(async (tx) => {
    const target = await findUser(tx, userId);
    await tx.update(teamMember).set({ userId: null, updatedAt: new Date() }).where(eq(teamMember.userId, userId));
    if (id) {
      const name = await claimTeamMember(tx, userId, id);
      await logAudit(tx, { actorId: actor.id, action: 'cuenta.ligar_ficha', entity: 'user', entityId: userId, summary: `Ligó la cuenta de ${target.name} con la ficha de ${name}` });
    } else {
      await logAudit(tx, { actorId: actor.id, action: 'cuenta.quitar_ficha', entity: 'user', entityId: userId, summary: `Quitó la ficha del equipo de ${target.name}` });
    }
  });
}

/** Fichas sin cuenta (más la de `userId`, si tiene). */
export async function listLinkableTeamMembers(db: DbOrTx, userId?: string) {
  const rows = await db
    .select({ id: teamMember.id, name: teamMember.name, userId: teamMember.userId })
    .from(teamMember)
    .where(userId ? or(isNull(teamMember.userId), eq(teamMember.userId, userId)) : isNull(teamMember.userId))
    .orderBy(asc(teamMember.name));
  return rows.map(({ id, name }) => ({ id, name }));
}
```

6. `getMember` agrega la ficha:

```ts
export async function getMember(db: DbOrTx, id: string): Promise<(MemberSummary & { permissions: PermissionKey[]; teamMember: { id: string; name: string } | null }) | null> {
  const [u] = await db.select().from(user).where(eq(user.id, id));
  if (!u) return null;
  const [t] = await db.select({ id: teamMember.id, name: teamMember.name }).from(teamMember).where(eq(teamMember.userId, id));
  return { ...toSummary(u), permissions: [...(await getUserPermissions(db, id))], teamMember: t ?? null };
}
```

- [ ] **Step 4: Correr las pruebas**

Run: `pnpm test`
Expected: PASS (las pruebas viejas de cuentas siguen verdes: `teamMemberId` es opcional).

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Ligar la cuenta de una coach con su ficha del equipo"
```

---

### Task 10: Datos iniciales (lo que hoy muestra la web) y fotos actuales

**Files:**
- Create: `src/lib/content/seed-data.ts`, `src/lib/content/seed.ts`, `scripts/importar-fotos-web.ts`
- Modify: `scripts/seed.ts`, `package.json` (script `fotos:importar`)
- Test: `tests/seed.test.ts`

- [ ] **Step 1: Escribir la prueba que falla**

`tests/seed.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { gallerySlot, setting, teamMember } from '@/db/schema';
import { SEED_GALLERY, SEED_SETTINGS, SEED_TEAM } from '@/lib/content/seed-data';
import { seedContent } from '@/lib/content/seed';
import { listGallery } from '@/lib/gallery/service';
import { memoryStorage } from '@/lib/photos/storage';
import { syncCatalog } from '@/lib/permissions/service';
import { SETTING_SCHEMAS, type SettingKey } from '@/lib/settings/schemas';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { teamInput } from '@/lib/team/schemas';
import { listTeam } from '@/lib/team/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('datos de la web', () => {
  it('pasan los esquemas y los límites de texto', () => {
    for (const [k, v] of Object.entries(SEED_SETTINGS)) expect(SETTING_SCHEMAS[k as SettingKey].safeParse(v).success, k).toBe(true);
    for (const t of SEED_TEAM) expect(teamInput.safeParse({ ...t, photoId: null }).success, t.name).toBe(true);
    expect(SEED_TEAM.map((t) => t.name)).toEqual(['Ximena', 'Valeria', 'Angelia', 'Mary Tere', 'Gaby', 'Vero', 'Valeria de Santiago Ruiz', 'Andrea Silva Tappan']);
    expect(SEED_GALLERY.map((g) => g.slot)).toEqual([1, 2, 3]);
  });
});

describe('seedContent', () => {
  it('carga ajustes, equipo y textos de galería', async () => {
    await seedContent(db);
    expect((await getSetting(db, 'contacto'))?.value.telefono).toBe('+52 998 407 8307');
    const team = await listTeam(db, memoryStorage());
    expect(team).toHaveLength(8);
    expect(team[0]).toMatchObject({ name: 'Ximena', kind: 'fundadora', sortOrder: 1, visible: true });
    const g = await listGallery(db, memoryStorage());
    expect(g[0].alt).toBe('Arcos y diseño interior del estudio LÜMA');
  });

  it('no repite ni pisa lo que ya cambió la dueña', async () => {
    await seedContent(db);
    const duena = await makeMember(db);
    await saveSetting(db, duena, 'contacto', { ...SEED_SETTINGS.contacto, telefono: '998 111 2222' }, { expectedVersion: 1 });
    await seedContent(db);
    expect((await getSetting(db, 'contacto'))?.value.telefono).toBe('998 111 2222');
    expect(await db.select().from(teamMember)).toHaveLength(8);
    expect(await db.select().from(setting)).toHaveLength(5);
    expect(await db.select().from(gallerySlot)).toHaveLength(0);
  });
});
```

(La galería no crea filas sin foto: el texto se guarda cuando el script de fotos sube la foto. `listGallery` muestra el texto semilla mientras tanto, ver abajo.)

- [ ] **Step 2: Correr y ver que falla**

Run: `pnpm test tests/seed.test.ts`
Expected: FAIL.

- [ ] **Step 3: Datos de la web**

`src/lib/content/seed-data.ts` (copiado de `..\web\src\config\site.ts` y `content.ts` al 2026-11-17):

```ts
import type { SettingKey, SettingValue } from '@/lib/settings/schemas';
import type { TeamKind } from '@/lib/team/schemas';

export const SEED_SETTINGS: { [K in SettingKey]: SettingValue<K> } = {
  contacto: { telefono: '+52 998 407 8307', whatsapp: '529984078307', correo: 'lumapilates.cun@gmail.com' },
  direccion: {
    direccion: 'Av. Las Torres MZA.30 Lote 01, Local 1 Altos, SM.523, CP 77535',
    enlaceMapa: 'https://maps.app.goo.gl/c5hfiXKgQQLLyUUUA',
  },
  horario: {
    renglones: [
      { dias: 'Lunes a sábado', horas: '6AM - 11AM · 5PM - 10PM' },
      { dias: 'Domingo', horas: 'Cerrado' },
    ],
  },
  redes: { instagram: 'https://instagram.com/lumapilates.cun' },
  reservas: { enlaceReservas: 'https://luma-pilates.as.me/' },
};

/** `photoFile`: ruta dentro de `web/public/images/`, para el script de fotos. */
export const SEED_TEAM: { name: string; role: string; certification: string; bio: string; kind: TeamKind; photoFile: string }[] = [
  { name: 'Ximena', role: 'Co-Fundadora', certification: 'Barista UMAMI', bio: '', kind: 'fundadora', photoFile: 'instructoras/ximena.webp' },
  { name: 'Valeria', role: 'Co-Fundadora', certification: 'Nutrióloga', bio: '', kind: 'fundadora', photoFile: 'instructoras/valeria.webp' },
  {
    name: 'Angelia',
    role: 'Co-Fundadora',
    certification: 'Barista UMAMI',
    bio: 'Co-fundadora de LÜMA y barista de UMAMI, el café dentro del estudio. Cree que el bienestar va más allá del movimiento — también se disfruta en una buena taza.',
    kind: 'fundadora',
    photoFile: 'instructoras/angelina.webp',
  },
  {
    name: 'Mary Tere',
    role: 'Instructora',
    certification: 'Certificada en Pilates & Yoga',
    bio: 'Aporta una combinación única de fuerza y flexibilidad a cada clase. Su enfoque integral conecta cuerpo y mente.',
    kind: 'instructora',
    photoFile: 'instructoras/mary-tere.webp',
  },
  {
    name: 'Gaby',
    role: 'Instructora',
    certification: 'Pilates Reformer · Avalada por la SEP',
    bio: 'Combina fortalecimiento y flexibilidad en cada clase. Su energía y motivación hacen de cada sesión una experiencia transformadora.',
    kind: 'instructora',
    photoFile: 'instructoras/gaby.webp',
  },
  {
    name: 'Vero',
    role: 'Instructora',
    certification: 'Certificada en Pilates Reformer',
    bio: 'Aporta dedicación y calidez a cada clase. Su compromiso con el movimiento consciente inspira a conectar con tu cuerpo.',
    kind: 'instructora',
    photoFile: 'instructoras/vero-catzin.webp',
  },
  {
    name: 'Valeria de Santiago Ruiz',
    role: 'Instructora',
    certification: 'Pilates Reformer',
    bio: 'Cree que el Pilates es para todos y que LÜMA es un espacio seguro, tranquilo y divertido para moverte a tu ritmo.',
    kind: 'instructora',
    photoFile: 'instructoras/valeria-de-santiago-ruiz.webp',
  },
  {
    name: 'Andrea Silva Tappan',
    role: 'Instructora',
    certification: 'Pilates Reformer',
    bio: 'Le encantan Disney, Glee, cantar en el coche, el mar y los amaneceres. La motivan su familia, sus perritos y la versión de sí misma que quiere llegar a ser.',
    kind: 'instructora',
    photoFile: 'instructoras/andrea-silva-tappan.webp',
  },
];

export const SEED_GALLERY = [
  { slot: 1, alt: 'Arcos y diseño interior del estudio LÜMA', photoFile: 'studio/studio-arcos.webp' },
  { slot: 2, alt: 'Grupo de alumnas en el estudio LÜMA Pilates', photoFile: 'estudio/grupo-alumnas-estudio.webp' },
  { slot: 3, alt: 'Reformers en el estudio LÜMA Pilates', photoFile: 'studio/studio-reformers.webp' },
] as const;
```

En `listGallery` (`src/lib/gallery/service.ts`), cuando no hay fila, usar el texto semilla para que la dueña lo vea prellenado: importar `SEED_GALLERY` y cambiar `alt: row?.alt ?? ''` por:

```ts
      alt: row?.alt ?? SEED_GALLERY.find((g) => g.slot === s.slot)?.alt ?? '',
```

y ajustar la prueba de la Task 8 "lista los 3 aunque estén vacíos" para esperar los textos semilla en vez de `''`:

```ts
    expect(g.map((s) => [s.slot, s.photo, s.version])).toEqual([[1, null, null], [2, null, null], [3, null, null]]);
    expect(g[0].alt).toBe('Arcos y diseño interior del estudio LÜMA');
```

- [ ] **Step 4: Cargar los datos**

`src/lib/content/seed.ts`:

```ts
import { count } from 'drizzle-orm';
import type { Db } from '@/db';
import { setting, teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { SETTING_KEYS } from '@/lib/settings/schemas';
import { SEED_SETTINGS, SEED_TEAM } from './seed-data';

/**
 * Pone los datos que hoy muestra la web, solo donde todavía no hay nada.
 * Se puede correr muchas veces: nunca pisa lo que la dueña ya cambió.
 */
export async function seedContent(db: Db) {
  await db.transaction(async (tx) => {
    for (const key of SETTING_KEYS) {
      await tx.insert(setting).values({ key, value: SEED_SETTINGS[key] }).onConflictDoNothing();
    }
    const [{ n }] = await tx.select({ n: count() }).from(teamMember);
    if (n === 0) {
      await tx.insert(teamMember).values(SEED_TEAM.map(({ photoFile: _photoFile, ...t }, i) => ({ ...t, sortOrder: i + 1 })));
      await logAudit(tx, { actorId: null, action: 'contenido.cargar', entity: 'equipo', summary: 'Se cargó el equipo que mostraba la página' });
    }
  });
}
```

Si el linter marca `_photoFile`, usar un `map` que arme el objeto campo por campo.

`scripts/seed.ts` queda:

```ts
import './_env';
import { closeDb, db } from '../src/db';
import { seedContent } from '../src/lib/content/seed';
import { syncCatalog } from '../src/lib/permissions/service';

async function main() {
  await syncCatalog(db);
  await seedContent(db);
  await closeDb();
  console.log('Permisos, plantillas y datos del estudio al día.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
```

- [ ] **Step 5: Script para traer las fotos actuales de la web**

`scripts/importar-fotos-web.ts`:

```ts
import './_env';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { eq, isNull } from 'drizzle-orm';

/**
 * Sube las fotos que hoy usa la web a las fichas del equipo y a la galería que todavía no tienen foto.
 * Uso: pnpm fotos:importar ../web
 */
async function main() {
  const webDir = process.argv[2];
  if (!webDir) throw new Error('Falta la carpeta de la web. Ejemplo: pnpm fotos:importar ../web');
  const images = path.resolve(webDir, 'public', 'images');

  const { closeDb, db } = await import('../src/db');
  const { gallerySlot, teamMember } = await import('../src/db/schema');
  const { SEED_GALLERY, SEED_TEAM } = await import('../src/lib/content/seed-data');
  const { storePhoto } = await import('../src/lib/photos/service');
  const { getPhotoStorage } = await import('../src/lib/photos/storage');
  const { GALLERY_SLOTS } = await import('../src/lib/gallery/service');
  const storage = getPhotoStorage();

  try {
    const sinFoto = await db.select().from(teamMember).where(isNull(teamMember.photoId));
    for (const m of sinFoto) {
      const seed = SEED_TEAM.find((t) => t.name === m.name);
      if (!seed) continue;
      const p = await storePhoto(db, storage, await readFile(path.join(images, seed.photoFile)), 'retrato', 'center', null);
      await db.update(teamMember).set({ photoId: p.id, version: m.version + 1, updatedAt: new Date() }).where(eq(teamMember.id, m.id));
      console.log(`Foto de ${m.name} lista.`);
    }

    const slots = await db.select().from(gallerySlot);
    for (const g of SEED_GALLERY) {
      if (slots.some((s) => s.slot === g.slot && s.photoId)) continue;
      const shape = GALLERY_SLOTS.find((s) => s.slot === g.slot)!.shape;
      const p = await storePhoto(db, storage, await readFile(path.join(images, g.photoFile)), shape, 'center', null);
      await db.insert(gallerySlot).values({ slot: g.slot, photoId: p.id, alt: g.alt }).onConflictDoUpdate({ target: gallerySlot.slot, set: { photoId: p.id, updatedAt: new Date() } });
      console.log(`Foto ${g.slot} de la galería lista.`);
    }
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
```

En `package.json`, `scripts`: `"fotos:importar": "tsx scripts/importar-fotos-web.ts"`.

- [ ] **Step 6: Correr las pruebas y probar los scripts en local**

Run: `pnpm test`
Expected: PASS.

Con `pnpm dev` detenido:

```bash
pnpm db:migrate
pnpm db:seed
pnpm fotos:importar ../web
```

Expected: "Permisos, plantillas y datos del estudio al día." y luego 8 líneas "Foto de … lista." y 3 de la galería. En `.fotos/` quedan 22 archivos `.webp`. Correr `pnpm fotos:importar ../web` otra vez no hace nada.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Datos iniciales del estudio y script para traer las fotos de la web"
```

---

### Task 11: Armazón: menú nuevo, contador de solicitudes e Inicio con bitácora

**Files:**
- Create: `src/lib/dates.ts`
- Modify: `src/components/shell/nav-items.ts`, `src/components/shell/shell.tsx`, `src/app/panel/layout.tsx`, `src/app/panel/page.tsx`, `src/lib/audit.ts`
- Test: `tests/dates.test.ts`, `tests/nav.test.ts`

- [ ] **Step 1: Escribir las pruebas que fallan**

`tests/dates.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { formatWhen } from '@/lib/dates';

// Cancún no cambia de horario: siempre UTC-5.
const now = new Date('2026-11-17T20:00:00Z'); // 15:00 en Cancún

describe('formatWhen', () => {
  it('hoy, ayer y otros días, en hora de Cancún', () => {
    expect(formatWhen(new Date('2026-11-17T15:42:00Z'), now)).toBe('hoy, 10:42');
    expect(formatWhen(new Date('2026-11-16T23:05:00Z'), now)).toBe('ayer, 18:05');
    expect(formatWhen(new Date('2026-11-12T15:42:00Z'), now)).toBe('12 nov, 10:42');
    expect(formatWhen(new Date('2025-11-12T15:42:00Z'), now)).toBe('12 nov 2025, 10:42');
  });
  it('a medianoche de Cancún, no de Londres', () => {
    // 04:30 UTC del 17 = 23:30 del 16 en Cancún
    expect(formatWhen(new Date('2026-11-17T04:30:00Z'), now)).toBe('ayer, 23:30');
  });
});
```

`tests/nav.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, isAllowed, mobileBarItems, visibleItems } from '@/components/shell/nav-items';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';

const perms = (role: keyof typeof DEFAULT_ROLE_TEMPLATES) => new Set(DEFAULT_ROLE_TEMPLATES[role]);

describe('menú', () => {
  it('la barra del teléfono solo trae lo que se puede abrir, máximo 5', () => {
    const all = new Set(NAV_ITEMS.flatMap((i) => i.anyOf ?? []));
    expect(mobileBarItems(all).length).toBeLessThanOrEqual(5);
    expect(mobileBarItems(perms('duena')).map((i) => i.label)).toEqual(['Inicio', 'Estudio', 'Equipo', 'Galería']);
    expect(mobileBarItems(perms('coach')).map((i) => i.label)).toEqual(['Inicio', 'Mi perfil']);
    expect(mobileBarItems(perms('recepcion')).map((i) => i.label)).toEqual(['Inicio']);
  });

  it('en computadora, lo demás se ve con candado', () => {
    expect(visibleItems(perms('coach')).map((i) => i.label)).toEqual(['Inicio', 'Estudio', 'Equipo', 'Galería', 'Mi perfil', 'Usuarios']);
  });

  it('Mi perfil solo aparece a quien puede proponer cambios', () => {
    expect(visibleItems(perms('duena')).map((i) => i.href)).not.toContain('/panel/mi-perfil');
    expect(visibleItems(perms('coach')).map((i) => i.href)).toContain('/panel/mi-perfil');
  });

  it('Equipo lo abre quien edita el equipo o aprueba solicitudes', () => {
    const equipo = NAV_ITEMS.find((i) => i.href === '/panel/equipo')!;
    expect(isAllowed(equipo, new Set(['perfil.aprobar']))).toBe(true);
    expect(isAllowed(equipo, new Set(['equipo.editar']))).toBe(true);
    expect(isAllowed(equipo, perms('coach'))).toBe(false);
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `pnpm test tests/dates.test.ts tests/nav.test.ts`
Expected: FAIL.

- [ ] **Step 3: Fechas**

`src/lib/dates.ts`:

```ts
const TZ = 'America/Cancun';
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function parts(d: Date) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), time: `${p.hour}:${p.minute}` };
}

/** "hoy, 10:42" · "ayer, 18:05" · "12 nov, 10:42" · "12 nov 2025, 10:42" (hora de Cancún). */
export function formatWhen(date: Date, now = new Date()): string {
  const a = parts(date);
  const today = parts(now);
  const yesterday = parts(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  if (a.y === today.y && a.m === today.m && a.d === today.d) return `hoy, ${a.time}`;
  if (a.y === yesterday.y && a.m === yesterday.m && a.d === yesterday.d) return `ayer, ${a.time}`;
  const day = `${a.d} ${MONTHS[a.m - 1]}`;
  return a.y === today.y ? `${day}, ${a.time}` : `${day} ${a.y}, ${a.time}`;
}
```

- [ ] **Step 4: Menú**

`src/components/shell/nav-items.ts` queda:

```ts
import type { PermissionKey } from '@/lib/permissions/catalog';

export type NavIcon = 'home' | 'users' | 'store' | 'team' | 'gallery' | 'profile';

export type NavItem = {
  href: string;
  label: string;
  /** Frase corta para la tarjeta de Inicio. */
  description: string;
  icon: NavIcon;
  /** null = lo ve todo el equipo; si no, basta con tener uno de estos permisos. */
  anyOf: PermissionKey[] | null;
  /** En el teléfono, Usuarios entra por el avatar, no por la barra inferior. */
  mobileBar: boolean;
  /** Sin permiso, no se muestra (en vez de mostrarse con candado). */
  hideWhenLocked?: boolean;
};

/** Cada módulo nuevo agrega aquí su destino y su permiso. La barra del teléfono admite 5. */
export const NAV_ITEMS: NavItem[] = [
  { href: '/panel', label: 'Inicio', description: '', icon: 'home', anyOf: null, mobileBar: true },
  { href: '/panel/estudio', label: 'Estudio', description: 'Teléfono, dirección, horario y redes', icon: 'store', anyOf: ['estudio.ver'], mobileBar: true },
  { href: '/panel/equipo', label: 'Equipo', description: 'Coaches y fundadoras que salen en tu página', icon: 'team', anyOf: ['equipo.editar', 'perfil.aprobar'], mobileBar: true },
  { href: '/panel/galeria', label: 'Galería', description: 'Las 3 fotos del estudio en tu página', icon: 'gallery', anyOf: ['galeria.editar'], mobileBar: true },
  { href: '/panel/mi-perfil', label: 'Mi perfil', description: 'Tu bio, tu certificación y tu foto', icon: 'profile', anyOf: ['perfil.proponer'], mobileBar: true, hideWhenLocked: true },
  { href: '/panel/usuarios', label: 'Usuarios', description: 'Quién entra al sistema y qué puede hacer', icon: 'users', anyOf: ['cuentas.gestionar'], mobileBar: false },
];

export function isAllowed(item: NavItem, perms: ReadonlySet<PermissionKey>) {
  return item.anyOf === null || item.anyOf.some((k) => perms.has(k));
}

/** Menú lateral (computadora): con candado o sin él, menos lo que se oculta sin permiso. */
export function visibleItems(perms: ReadonlySet<PermissionKey>) {
  return NAV_ITEMS.filter((i) => !i.hideWhenLocked || isAllowed(i, perms));
}

/** Barra del teléfono: solo lo que se puede abrir (en 5 espacios no caben candados). */
export function mobileBarItems(perms: ReadonlySet<PermissionKey>) {
  return NAV_ITEMS.filter((i) => i.mobileBar && isAllowed(i, perms));
}
```

En `src/components/shell/shell.tsx`:

1. Iconos: `import { CircleUser, Contact, Home, Images, Lock, Store, Users } from 'lucide-react';` y `const ICONS = { home: Home, users: Users, store: Store, team: Contact, gallery: Images, profile: CircleUser };`
2. `import { isAllowed, mobileBarItems, visibleItems, type NavItem } from './nav-items';`
3. `NavEntry` recibe `badge?: number` y, en la versión con enlace, después del `<span>{item.label}</span>`:

```tsx
      {badge ? (
        <span className={cn('rounded-full bg-primary px-2 text-sm font-medium leading-6 text-primary-foreground', compact ? 'absolute right-1/4 top-1' : 'ml-auto')}>
          {badge}
          <span className="sr-only"> por revisar</span>
        </span>
      ) : null}
```

   y la clase del `Link` agrega `relative`.
4. `Shell` recibe `badges?: Partial<Record<string, number>>` y usa:

```tsx
  const perms = new Set(member.permissions);
  const items = visibleItems(perms);
```

   En el menú lateral, `items.map(...)` con `allowed={isAllowed(item, perms)}` y `badge={badges?.[item.href]}`; en la barra inferior, `mobileBarItems(perms).map(...)` con `allowed` siempre `true` y el mismo `badge`.

`src/app/panel/layout.tsx`:

```tsx
import { Shell } from '@/components/shell/shell';
import { db } from '@/db';
import { can, requireMember } from '@/lib/session';
import { countPendingRequests } from '@/lib/team/requests';

// Los layouts no se vuelven a ejecutar al navegar entre páginas hermanas:
// por eso cada página también llama a requireMember(). No dependas solo de este.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();
  const pending = can(member, 'perfil.aprobar') ? await countPendingRequests(db) : 0;
  return (
    <Shell member={{ name: member.name, permissions: [...member.permissions] }} badges={{ '/panel/equipo': pending }}>
      {children}
    </Shell>
  );
}
```

- [ ] **Step 5: Bitácora e Inicio**

En `src/lib/audit.ts` agregar:

```ts
import { desc, eq } from 'drizzle-orm';
import { user } from '@/db/schema';

export async function listRecentAudit(db: DbOrTx, limit: number) {
  return db
    .select({ id: auditLog.id, summary: auditLog.summary, createdAt: auditLog.createdAt, actorName: user.name })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(limit);
}
```

`src/app/panel/page.tsx` queda:

```tsx
import { ChevronRight, CircleUser, Contact, Images, Store, Users } from 'lucide-react';
import Link from 'next/link';
import { NAV_ITEMS, isAllowed, type NavIcon } from '@/components/shell/nav-items';
import { db } from '@/db';
import { listRecentAudit } from '@/lib/audit';
import { formatWhen } from '@/lib/dates';
import { greetingFor } from '@/lib/greeting';
import { can, requireMember } from '@/lib/session';
import { listPendingRequests } from '@/lib/team/requests';
import { joinEs } from '@/lib/text';

const ICONS: Partial<Record<NavIcon, typeof Users>> = { users: Users, store: Store, team: Contact, gallery: Images, profile: CircleUser };

export default async function InicioPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  const firstName = member.name.trim().split(/\s+/)[0];
  const shortcuts = NAV_ITEMS.filter((i) => i.href !== '/panel' && isAllowed(i, member.permissions));
  const pending = can(member, 'perfil.aprobar') ? await listPendingRequests(db) : [];
  const recent = can(member, 'cuentas.gestionar') ? await listRecentAudit(db, 8) : [];
  const now = new Date();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-10">
      <header>
        <h1 className="mb-2 font-heading text-4xl">
          {greetingFor(now)}, {firstName}
        </h1>
        <p className="text-muted-foreground">Este es tu espacio en LÜMA.</p>
      </header>

      {pending.length > 0 && (
        <section aria-labelledby="pendientes" className="flex flex-col gap-3">
          <h2 id="pendientes" className="font-heading text-2xl">Por revisar</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-primary/40 bg-card">
            {pending.map((p) => (
              <li key={p.id}>
                <Link href={`/panel/equipo/solicitudes/${p.id}`} className="flex min-h-16 items-center gap-4 px-5 py-3 hover:bg-muted">
                  <span className="flex-1">
                    {p.name} pidió cambiar {joinEs(p.changes)}
                  </span>
                  <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {shortcuts.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {shortcuts.map((item) => {
            const Icon = ICONS[item.icon] ?? Users;
            return (
              <Link key={item.href} href={item.href} className="flex min-h-24 items-center gap-4 rounded-2xl border border-border bg-card p-5 hover:border-primary">
                <Icon className="size-6 shrink-0 text-primary" aria-hidden />
                <span>
                  <span className="block text-lg font-medium">{item.label}</span>
                  <span className="text-base text-muted-foreground">{item.description}</span>
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <p className="text-muted-foreground">Todavía no tienes secciones. Si necesitas una, pídele acceso a una dueña.</p>
      )}

      {recent.length > 0 && (
        <section aria-labelledby="ultimos" className="flex flex-col gap-3">
          <h2 id="ultimos" className="font-heading text-2xl">Lo último que cambió</h2>
          <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
            {recent.map((a) => (
              <li key={a.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <span>
                  <span className="font-medium">{a.actorName ?? 'El sistema'}</span>
                  <span className="block text-muted-foreground">{a.summary}</span>
                </span>
                <span className="shrink-0 text-base text-muted-foreground">{formatWhen(a.createdAt, now)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
```

(El estado de la página, "al día" o "tienes cambios sin publicar", llega en 1C.)

- [ ] **Step 6: Correr pruebas, tipos y lint**

Run: `pnpm test`, `pnpm exec tsc --noEmit`, `pnpm lint`
Expected: todo en verde. Con `pnpm dev`, entrar como la dueña: el menú lateral muestra Inicio, Estudio, Equipo, Galería y Usuarios (Estudio, Equipo y Galería todavía dan 404 hasta las siguientes tareas).

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Menú con Estudio, Equipo, Galería y Mi perfil; Inicio con pendientes y bitácora"
```

---

### Task 12: Avisos dentro del panel (campanita y pantalla Avisos)

**Files:**
- Create: `src/app/api/avisos/route.ts`, `src/components/shell/notification-bell.tsx`, `src/app/panel/avisos/page.tsx`, `src/app/panel/avisos/actions.ts`
- Modify: `src/components/shell/shell.tsx`, `src/app/panel/layout.tsx`

Los avisos los crea el servicio de solicitudes (Task 7). Aquí se ven: una campanita con el número de avisos sin leer, en el menú de computadora (junto a "LÜMA") y en la cabecera del teléfono (junto a "Mi cuenta"), y la pantalla `/panel/avisos`. Todas las personas del equipo tienen campanita: no requiere permiso, cada quien ve solo los suyos.

- [ ] **Step 1: Número de avisos sin leer**

`src/app/api/avisos/route.ts`:

```ts
import { db } from '@/db';
import { countUnread } from '@/lib/notifications/service';
import { getCurrentMember } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** Lo consulta la campanita cada minuto y al volver a la pestaña. */
export async function GET() {
  const member = await getCurrentMember();
  if (!member) return Response.json({ unread: 0 }, { status: 401 });
  return Response.json({ unread: await countUnread(db, member.id) }, { headers: { 'Cache-Control': 'no-store' } });
}
```

- [ ] **Step 2: Campanita**

`src/components/shell/notification-bell.tsx`:

```tsx
'use client';

import { Bell } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/** Campanita con el número de avisos sin leer. Se actualiza cada minuto, al volver a la pestaña y al cambiar de página. */
export function NotificationBell({ initial }: { initial: number }) {
  const pathname = usePathname();
  const [count, setCount] = useState(initial);
  useEffect(() => setCount(initial), [initial]);

  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch('/api/avisos', { cache: 'no-store' });
        if (res.ok && alive) setCount(((await res.json()) as { unread: number }).unread);
      } catch {
        // Sin internet: se queda el número anterior y se intenta en el siguiente minuto.
      }
    };
    void refresh();
    const timer = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [pathname]);

  const here = pathname === '/panel/avisos';
  return (
    <Link
      href="/panel/avisos"
      aria-label={count === 0 ? 'Avisos, ninguno nuevo' : `Avisos, ${count} sin leer`}
      aria-current={here ? 'page' : undefined}
      className={cn('relative flex size-12 shrink-0 items-center justify-center rounded-full hover:bg-muted', here && 'bg-secondary')}
    >
      <Bell className="size-6" aria-hidden />
      {count > 0 && (
        <span aria-hidden className="absolute -right-0.5 -top-0.5 min-w-6 rounded-full bg-primary px-1.5 text-center text-sm font-medium leading-6 text-primary-foreground">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  );
}
```

En `src/components/shell/shell.tsx`:

1. `Shell` recibe `unread: number`.
2. En el menú lateral, cambiar `<p className="mb-6 px-4 font-heading text-2xl">LÜMA</p>` por:

```tsx
        <div className="mb-6 flex items-center justify-between pl-4">
          <p className="font-heading text-2xl">LÜMA</p>
          <NotificationBell initial={unread} />
        </div>
```

3. En la cabecera del teléfono, envolver el enlace "Mi cuenta" junto con la campanita:

```tsx
          <div className="flex items-center gap-2">
            <NotificationBell initial={unread} />
            {/* el Link de "Mi cuenta" que ya estaba */}
          </div>
```

`src/app/panel/layout.tsx`: calcular `const unread = await countUnread(db, member.id);` (import de `@/lib/notifications/service`) y pasar `unread={unread}` a `Shell`.

- [ ] **Step 3: Pantalla Avisos**

`src/app/panel/avisos/actions.ts`:

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db } from '@/db';
import { markAllRead, markRead } from '@/lib/notifications/service';
import { requireMember } from '@/lib/session';

/** Marca el aviso como leído y lleva a lo que avisa. Los enlaces de los avisos siempre son de /panel. */
export async function openNotificationAction(id: string) {
  const member = await requireMember();
  const href = typeof id === 'string' ? await markRead(db, member.id, id) : null;
  revalidatePath('/panel', 'layout');
  redirect(href ?? '/panel/avisos');
}

export async function markAllReadAction() {
  const member = await requireMember();
  await markAllRead(db, member.id);
  revalidatePath('/panel', 'layout');
}
```

`src/app/panel/avisos/page.tsx`:

```tsx
import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { db } from '@/db';
import { formatWhen } from '@/lib/dates';
import { listNotifications } from '@/lib/notifications/service';
import { requireMember } from '@/lib/session';
import { cn } from '@/lib/utils';
import { markAllReadAction, openNotificationAction } from './actions';

export default async function AvisosPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  const items = await listNotifications(db, member.id, 50);
  const now = new Date();

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-4xl">Avisos</h1>
          <p className="text-muted-foreground">Lo que necesita tu atención en el sistema.</p>
        </div>
        {items.some((i) => !i.readAt) && (
          <form action={markAllReadAction}>
            <Button type="submit" variant="outline">
              Marcar todo como leído
            </Button>
          </form>
        )}
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl bg-secondary p-5">No tienes avisos. Cuando haya algo para ti, aparecerá aquí y en la campanita.</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {items.map((n) => (
            <li key={n.id}>
              <form action={openNotificationAction.bind(null, n.id)}>
                <button type="submit" className="flex min-h-16 w-full items-center gap-4 px-5 py-3 text-left hover:bg-muted">
                  <span aria-hidden className={cn('size-3 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-primary')} />
                  <span className="min-w-0 flex-1">
                    <span className={cn('block', !n.readAt && 'font-medium')}>
                      {!n.readAt && <span className="sr-only">Nuevo: </span>}
                      {n.message}
                    </span>
                    <span className="block text-base text-muted-foreground">{formatWhen(n.createdAt, now)}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Revisar y probar a mano**

Run: `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`
Con `pnpm dev`: la campanita aparece en el menú de computadora y en la cabecera del teléfono, sin número. `/panel/avisos` dice "No tienes avisos…". El ciclo con avisos reales se prueba en la Task 17, cuando la coach ya puede mandar solicitudes. Con un lector de pantalla, la campanita se lee "Avisos, ninguno nuevo".

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Avisos dentro del panel: campanita con número y pantalla Avisos"
```

---

### Task 13: Pantalla Datos del estudio

**Files:**
- Create: `src/lib/action-input.ts`, `src/lib/hooks/use-unsaved-guard.ts`, `src/components/conflict-notice.tsx`, `src/components/text-field.tsx`, `src/app/panel/estudio/page.tsx`, `src/app/panel/estudio/actions.ts`, `src/app/panel/estudio/studio-settings.tsx`, `src/app/panel/estudio/use-setting-form.ts`
- Modify: `src/app/panel/usuarios/actions.ts` (usa `action-input`), `src/app/panel/usuarios/[id]/member-editor.tsx` (usa el hook), `src/lib/messages.ts`

- [ ] **Step 1: Piezas compartidas**

`src/lib/action-input.ts` (mueve `str`, `bool` y `obj` desde `usuarios/actions.ts`, que pasa a importarlos de aquí):

```ts
import { UserFacingError } from '@/lib/errors';

const BAD_DATA = 'Revisa los datos.';

// Las server actions reciben datos que no son de fiar: se revisa el tipo antes de usarlos.
export function str(v: unknown): string {
  if (typeof v !== 'string' || !v) throw new UserFacingError(BAD_DATA);
  return v;
}
export function bool(v: unknown): boolean {
  if (typeof v !== 'boolean') throw new UserFacingError(BAD_DATA);
  return v;
}
export function obj(v: unknown): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new UserFacingError(BAD_DATA);
  return v as Record<string, unknown>;
}
export function int(v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new UserFacingError(BAD_DATA);
  return v;
}
export function versionOrNull(v: unknown): number | null {
  return v === null ? null : int(v);
}
export function strOrNull(v: unknown): string | null {
  return v === null ? null : str(v);
}
```

En `src/lib/messages.ts` agregar:

```ts
export const SAVE_FAILED = 'No se pudo guardar. Tus cambios siguen aquí. Intenta de nuevo.';
export const UNSAVED_LEAVE = 'Tienes cambios sin guardar. ¿Salir de todos modos?';
```

`src/lib/hooks/use-unsaved-guard.ts` (sale tal cual de `member-editor.tsx`):

```ts
'use client';

import { useEffect } from 'react';
import { UNSAVED_LEAVE } from '@/lib/messages';

/** Con cambios sin guardar: avisa al cerrar la pestaña y pregunta antes de seguir un enlace de la página. */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    const ask = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!link || (link.getAttribute('target') ?? '_self') !== '_self') return;
      if ((link.getAttribute('href') ?? '').startsWith('#')) return;
      if (!window.confirm(UNSAVED_LEAVE)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', ask, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', ask, true);
    };
  }, [dirty]);
}
```

En `member-editor.tsx`, borrar los dos `useEffect` del aviso (líneas "beforeunload" y "Con cambios sin guardar…") y poner `useUnsavedGuard(dirty);` en su lugar. Borrar también las dos líneas en blanco seguidas que quedaron antes de `export function MemberEditor` (pendiente cosmético de 1A).

`src/components/conflict-notice.tsx`:

```tsx
'use client';

import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';

/** Otra persona guardó antes. "Ver lo nuevo" carga lo suyo; "Guardar lo mío" gana el último guardado. */
export function ConflictNotice({ onReload, onForce, busy }: { onReload: () => void; onForce: () => void; busy?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div ref={ref} tabIndex={-1} role="alert" className="flex flex-col gap-3 rounded-2xl border border-primary/40 bg-secondary p-5 outline-none">
      <p className="font-medium">Alguien más cambió esto hace un momento.</p>
      <p className="text-base text-muted-foreground">Puedes ver lo que guardó (se pierde lo que escribiste) o guardar lo tuyo encima.</p>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" onClick={onReload} disabled={busy}>
          Ver lo nuevo
        </Button>
        <Button type="button" onClick={onForce} disabled={busy}>
          Guardar lo mío
        </Button>
      </div>
    </div>
  );
}
```

`src/components/text-field.tsx` (campo sin contador, para lo que no se ve en la web o no tiene límite de diseño):

```tsx
'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Props = {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: 'text' | 'email' | 'url' | 'tel';
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  hint?: string;
  error?: string;
  readOnly?: boolean;
  maxLength?: number;
};

export function TextField({ id, label, value, onChange, type = 'text', inputMode, hint, error, readOnly, maxLength = 300 }: Props) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {hint && (
        <p id={`${id}-hint`} className="-mt-1 text-base text-muted-foreground">
          {hint}
        </p>
      )}
      <Input
        id={id}
        type={type}
        inputMode={inputMode}
        value={value}
        maxLength={maxLength}
        readOnly={readOnly}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="read-only:bg-muted"
      />
      {error && (
        <p id={`${id}-error`} className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Acciones del servidor**

`src/app/panel/estudio/actions.ts`:

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { bool, str, versionOrNull } from '@/lib/action-input';
import { runAction, type ActionResult } from '@/lib/action-result';
import { UserFacingError } from '@/lib/errors';
import { assertCan } from '@/lib/permissions/service';
import { isSettingKey } from '@/lib/settings/schemas';
import { getSetting, saveSetting } from '@/lib/settings/service';

export async function saveSettingAction(key: string, value: unknown, expectedVersion: number | null, force: boolean): Promise<ActionResult<{ value: unknown; version: number }>> {
  const r = await runAction((actor) => saveSetting(db, actor, str(key), value, { expectedVersion: versionOrNull(expectedVersion), force: bool(force) }));
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}

export async function getSettingAction(key: string): Promise<ActionResult<{ value: unknown; version: number } | null>> {
  return runAction(async (actor) => {
    assertCan(actor, 'estudio.ver');
    const k = str(key);
    if (!isSettingKey(k)) throw new UserFacingError('Revisa los datos.');
    const s = await getSetting(db, k);
    return s ? { value: s.value, version: s.version } : null;
  });
}
```

- [ ] **Step 3: Formulario por grupo**

`src/app/panel/estudio/use-setting-form.ts`:

```ts
'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
import type { SettingKey, SettingValue } from '@/lib/settings/schemas';
import { getSettingAction, saveSettingAction } from './actions';

export type Saved<K extends SettingKey> = { value: SettingValue<K>; version: number | null };

export function useSettingForm<K extends SettingKey>(key: K, initial: Saved<K>) {
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial.value);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(value) !== JSON.stringify(saved.value);

  function update(next: SettingValue<K>, clearField?: string) {
    setValue(next);
    if (clearField) setErrors(({ [clearField]: _gone, ...rest }) => rest);
  }

  function accept(next: Saved<K>) {
    setSaved(next);
    setValue(next.value);
    setConflict(false);
    setErrors({});
    setFormError(null);
  }

  async function save(force = false) {
    if (saving) return;
    setSaving(true);
    setFormError(null);
    try {
      const r = await saveSettingAction(key, value, saved.version, force);
      if (r.ok) {
        accept({ value: r.data.value as SettingValue<K>, version: r.data.version });
        toast.success('Guardado');
      } else if (r.code === 'conflict') {
        setConflict(true);
      } else if (r.field) {
        setErrors({ [r.field]: r.message });
        document.getElementById(`${key}-${r.field}`)?.focus();
      } else {
        setFormError(r.message);
      }
    } catch {
      setFormError(`${SAVE_FAILED} ${NETWORK_ERROR}`);
    } finally {
      setSaving(false);
    }
  }

  async function loadLatest() {
    setSaving(true);
    try {
      const r = await getSettingAction(key);
      if (r.ok) accept(r.data ? { value: r.data.value as SettingValue<K>, version: r.data.version } : saved);
      else toast.error(r.message);
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  return { value, update, errors, formError, conflict, saving, dirty, save, loadLatest };
}
```

Si el linter marca `_gone`, usar `setErrors((e) => { const n = { ...e }; delete n[clearField]; return n; })`.

- [ ] **Step 4: Pantalla**

`src/app/panel/estudio/page.tsx`:

```tsx
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { can, requireMember } from '@/lib/session';
import { readAllSettings } from '@/lib/settings/service';
import { StudioSettings } from './studio-settings';

export default async function EstudioPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'estudio.ver')) return <NoAccess />;
  const all = await readAllSettings(db);
  const plain = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v ? { value: v.value, version: v.version } : null]));
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-heading text-4xl">Datos del estudio</h1>
      <p className="mb-8 text-muted-foreground">Lo que tus alumnas ven en tu página para encontrarte y escribirte.</p>
      <StudioSettings initial={plain as Parameters<typeof StudioSettings>[0]['initial']} canEdit={can(member, 'estudio.editar')} />
    </div>
  );
}
```

`src/app/panel/estudio/studio-settings.tsx`:

```tsx
'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ConflictNotice } from '@/components/conflict-notice';
import { FormError } from '@/components/form-error';
import { LimitedField } from '@/components/limited-field';
import { TextField } from '@/components/text-field';
import { Button } from '@/components/ui/button';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { SETTING_LABELS, type SettingKey, type SettingValue } from '@/lib/settings/schemas';
import { useSettingForm, type Saved } from './use-setting-form';

type Initial = { [K in SettingKey]: Saved<K> | null };

const EMPTY: { [K in SettingKey]: SettingValue<K> } = {
  contacto: { telefono: '', whatsapp: '', correo: '' },
  direccion: { direccion: '', enlaceMapa: '' },
  horario: { renglones: [{ dias: '', horas: '' }] },
  redes: { instagram: '' },
  reservas: { enlaceReservas: '' },
};

function initialFor<K extends SettingKey>(initial: Initial, key: K): Saved<K> {
  return (initial[key] as Saved<K> | null) ?? { value: EMPTY[key], version: null };
}

export function StudioSettings({ initial, canEdit }: { initial: Initial; canEdit: boolean }) {
  const [dirtyKeys, setDirtyKeys] = useState<Set<SettingKey>>(new Set());
  const onDirty = useCallback((key: SettingKey, dirty: boolean) => {
    setDirtyKeys((prev) => {
      if (prev.has(key) === dirty) return prev;
      const next = new Set(prev);
      if (dirty) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  useUnsavedGuard(dirtyKeys.size > 0);

  const props = { canEdit, onDirty };
  return (
    <div className="flex flex-col gap-8">
      {!canEdit && (
        <p className="rounded-2xl bg-secondary p-5">Solo puedes ver estos datos. Para cambiarlos, pídele acceso a una dueña.</p>
      )}
      <Contacto initial={initialFor(initial, 'contacto')} {...props} />
      <Direccion initial={initialFor(initial, 'direccion')} {...props} />
      <Horario initial={initialFor(initial, 'horario')} {...props} />
      <Redes initial={initialFor(initial, 'redes')} {...props} />
      <Reservas initial={initialFor(initial, 'reservas')} {...props} />
    </div>
  );
}

type SectionProps<K extends SettingKey> = { initial: Saved<K>; canEdit: boolean; onDirty: (k: SettingKey, d: boolean) => void };

function Section<K extends SettingKey>({ k, form, canEdit, description, children }: { k: K; form: ReturnType<typeof useSettingForm<K>>; canEdit: boolean; description?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${k}-title`}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void form.save();
        }}
        className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6"
      >
        <div>
          <h2 id={`${k}-title`} className="font-heading text-2xl">
            {SETTING_LABELS[k]}
          </h2>
          {description && <p className="text-base text-muted-foreground">{description}</p>}
        </div>
        {children}
        {form.conflict && <ConflictNotice busy={form.saving} onReload={() => void form.loadLatest()} onForce={() => void form.save(true)} />}
        <FormError id={`${k}-form-error`} message={form.formError} />
        {canEdit && (
          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" disabled={!form.dirty || form.saving}>
              {form.saving ? 'Guardando…' : 'Guardar'}
            </Button>
            {form.dirty && !form.saving && <span className="text-base text-muted-foreground">Tienes cambios sin guardar.</span>}
          </div>
        )}
      </form>
    </section>
  );
}

function useDirtyReport<K extends SettingKey>(k: K, dirty: boolean, onDirty: SectionProps<K>['onDirty']) {
  useEffect(() => onDirty(k, dirty), [k, dirty, onDirty]);
}

function Contacto({ initial, canEdit, onDirty }: SectionProps<'contacto'>) {
  const f = useSettingForm('contacto', initial);
  useDirtyReport('contacto', f.dirty, onDirty);
  const v = f.value;
  return (
    <Section k="contacto" form={f} canEdit={canEdit}>
      <LimitedField id="contacto-telefono" label="Teléfono" type="tel" max={TEXT_LIMITS.phone} value={v.telefono} readOnly={!canEdit} error={f.errors.telefono} onChange={(t) => f.update({ ...v, telefono: t }, 'telefono')} hint="Así se ve en tu página, por ejemplo +52 998 407 8307." />
      <TextField id="contacto-whatsapp" label="WhatsApp" type="tel" inputMode="tel" value={v.whatsapp} readOnly={!canEdit} error={f.errors.whatsapp} onChange={(t) => f.update({ ...v, whatsapp: t }, 'whatsapp')} hint="El número con lada del país. Puedes escribirlo con espacios." />
      <TextField id="contacto-correo" label="Correo" type="email" value={v.correo} readOnly={!canEdit} error={f.errors.correo} onChange={(t) => f.update({ ...v, correo: t }, 'correo')} />
    </Section>
  );
}

function Direccion({ initial, canEdit, onDirty }: SectionProps<'direccion'>) {
  const f = useSettingForm('direccion', initial);
  useDirtyReport('direccion', f.dirty, onDirty);
  const v = f.value;
  return (
    <Section k="direccion" form={f} canEdit={canEdit}>
      <LimitedField id="direccion-direccion" label="Dirección" max={TEXT_LIMITS.address} value={v.direccion} readOnly={!canEdit} error={f.errors.direccion} onChange={(t) => f.update({ ...v, direccion: t }, 'direccion')} />
      <TextField id="direccion-enlaceMapa" label="Enlace del mapa" type="url" value={v.enlaceMapa} readOnly={!canEdit} error={f.errors.enlaceMapa} onChange={(t) => f.update({ ...v, enlaceMapa: t }, 'enlaceMapa')} hint="En Google Maps: busca el estudio, toca Compartir y copia el enlace." />
    </Section>
  );
}

function Horario({ initial, canEdit, onDirty }: SectionProps<'horario'>) {
  const f = useSettingForm('horario', initial);
  useDirtyReport('horario', f.dirty, onDirty);
  const rows = f.value.renglones;
  const setRow = (i: number, patch: Partial<(typeof rows)[number]>, field: string) =>
    f.update({ renglones: rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) }, `renglones.${i}.${field}`);
  return (
    <Section k="horario" form={f} canEdit={canEdit} description="Cuándo abre el estudio. El horario de clases se cambia en otra sección más adelante.">
      <ul className="flex flex-col gap-6">
        {rows.map((r, i) => (
          <li key={i} className="flex flex-col gap-3 border-b border-border pb-6 last:border-0 last:pb-0">
            <LimitedField id={`horario-renglones.${i}.dias`} label={`Días (renglón ${i + 1})`} max={TEXT_LIMITS.hoursDays} value={r.dias} readOnly={!canEdit} error={f.errors[`renglones.${i}.dias`]} onChange={(t) => setRow(i, { dias: t }, 'dias')} />
            <LimitedField id={`horario-renglones.${i}.horas`} label={`Horas (renglón ${i + 1})`} max={TEXT_LIMITS.hoursLine} value={r.horas} readOnly={!canEdit} error={f.errors[`renglones.${i}.horas`]} onChange={(t) => setRow(i, { horas: t }, 'horas')} hint={i === 0 ? 'Ejemplo: 6AM - 11AM · 5PM - 10PM, o Cerrado.' : undefined} />
            {canEdit && rows.length > 1 && (
              <Button type="button" variant="ghost" className="self-start" onClick={() => f.update({ renglones: rows.filter((_, j) => j !== i) })}>
                <Trash2 className="size-5" aria-hidden /> Quitar renglón {i + 1}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {f.errors.renglones && <p className="text-destructive">{f.errors.renglones}</p>}
      {canEdit && rows.length < 7 && (
        <Button type="button" variant="outline" className="self-start" onClick={() => f.update({ renglones: [...rows, { dias: '', horas: '' }] })}>
          <Plus className="size-5" aria-hidden /> Agregar renglón
        </Button>
      )}
    </Section>
  );
}

function Redes({ initial, canEdit, onDirty }: SectionProps<'redes'>) {
  const f = useSettingForm('redes', initial);
  useDirtyReport('redes', f.dirty, onDirty);
  return (
    <Section k="redes" form={f} canEdit={canEdit}>
      <TextField id="redes-instagram" label="Instagram" type="url" value={f.value.instagram} readOnly={!canEdit} error={f.errors.instagram} onChange={(t) => f.update({ instagram: t }, 'instagram')} hint="El enlace completo, por ejemplo https://instagram.com/lumapilates.cun. Déjalo vacío para no mostrarlo." />
    </Section>
  );
}

function Reservas({ initial, canEdit, onDirty }: SectionProps<'reservas'>) {
  const f = useSettingForm('reservas', initial);
  useDirtyReport('reservas', f.dirty, onDirty);
  return (
    <Section k="reservas" form={f} canEdit={canEdit} description="A dónde lleva el botón Reservar de tu página.">
      <TextField id="reservas-enlaceReservas" label="Enlace para reservar" type="url" value={f.value.enlaceReservas} readOnly={!canEdit} error={f.errors.enlaceReservas} onChange={(t) => f.update({ enlaceReservas: t }, 'enlaceReservas')} />
    </Section>
  );
}
```

- [ ] **Step 5: Revisar y probar a mano**

Run: `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`
Expected: todo en verde.

Con `pnpm dev` (después de `pnpm db:seed`):
- Como la dueña, `/panel/estudio` muestra los 5 grupos con los datos de la web. Cambiar el teléfono → "Guardar" se activa y aparece "Tienes cambios sin guardar." → Guardar → toast "Guardado". Recargar: se queda.
- Escribir 40 letras en "Horas" → el contador llega a "32 de 32" en rojo y no deja escribir más; pegar un texto largo → "Se recortó a 32 letras, revisa cómo quedó."
- Abrir la página en dos pestañas, guardar en una, guardar en la otra → aparece "Alguien más cambió esto hace un momento." y funcionan los dos botones.
- Con cambios sin guardar, tocar "Inicio" → pregunta antes de salir.
- Como la coach: "No tienes acceso a esta sección". Si en Usuarios se le da a alguien solo "Ver los datos del estudio", ve los datos con "Solo puedes ver estos datos…" y sin botones.
- Teléfono (375 px de ancho): una columna, sin scroll horizontal.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "Pantalla Datos del estudio con guardado por sección y aviso de cambios ajenos"
```

---

### Task 14: Pantalla Equipo: lista, ordenar y agregar

**Files:**
- Create: `src/app/panel/equipo/actions.ts`, `src/app/panel/equipo/page.tsx`, `src/app/panel/equipo/team-list.tsx`

- [ ] **Step 1: Acciones del servidor de todo Equipo**

`src/app/panel/equipo/actions.ts` (también las usan las Tasks 15 y 16):

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { bool, int, obj, str } from '@/lib/action-input';
import { runAction, type ActionResult } from '@/lib/action-result';
import { UserFacingError } from '@/lib/errors';
import { assertCan } from '@/lib/permissions/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { approveProfileChange, rejectProfileChange } from '@/lib/team/requests';
import { createTeamMember, getTeamMember, reorderTeam, setTeamMemberVisible, updateTeamMember, type TeamMemberView } from '@/lib/team/service';

function refresh(id?: string) {
  revalidatePath('/panel', 'layout');
  if (id) revalidatePath(`/panel/equipo/${id}`);
}

export async function createTeamMemberAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const r = await runAction((actor) => createTeamMember(db, actor, obj(input)));
  if (r.ok) refresh();
  return r;
}

export async function updateTeamMemberAction(id: string, input: unknown, expectedVersion: number, force: boolean): Promise<ActionResult<{ version: number }>> {
  const r = await runAction((actor) => updateTeamMember(db, actor, str(id), obj(input), { expectedVersion: int(expectedVersion), force: bool(force) }));
  if (r.ok) refresh(id);
  return r;
}

export async function getTeamMemberAction(id: string): Promise<ActionResult<TeamMemberView>> {
  return runAction(async (actor) => {
    assertCan(actor, 'equipo.editar');
    const m = await getTeamMember(db, getPhotoStorage(), str(id));
    if (!m) throw new UserFacingError('No encontramos a esa persona del equipo.');
    return m;
  });
}

export async function setTeamVisibleAction(id: string, visible: boolean): Promise<ActionResult<void>> {
  const r = await runAction((actor) => setTeamMemberVisible(db, actor, str(id), bool(visible)));
  if (r.ok) refresh(id);
  return r;
}

export async function reorderTeamAction(ids: string[]): Promise<ActionResult<void>> {
  const r = await runAction(async (actor) => {
    if (!Array.isArray(ids)) throw new UserFacingError('Revisa los datos.');
    await reorderTeam(db, actor, ids.map(str));
  });
  if (r.ok) refresh();
  return r;
}

export async function approveRequestAction(id: string, adjustments: unknown): Promise<ActionResult<void>> {
  const r = await runAction((actor) => approveProfileChange(db, actor, str(id), obj(adjustments)));
  if (r.ok) refresh();
  return r;
}

export async function rejectRequestAction(id: string, reason: string): Promise<ActionResult<void>> {
  const r = await runAction((actor) => rejectProfileChange(db, actor, str(id), typeof reason === 'string' ? reason : ''));
  if (r.ok) refresh();
  return r;
}
```

- [ ] **Step 2: Página**

`src/app/panel/equipo/page.tsx`:

```tsx
import { ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { NoAccess } from '@/components/shell/no-access';
import { buttonVariants } from '@/components/ui/button';
import { db } from '@/db';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { listPendingRequests } from '@/lib/team/requests';
import { listTeam } from '@/lib/team/service';
import { joinEs } from '@/lib/text';
import { cn } from '@/lib/utils';
import { TeamList } from './team-list';

export default async function EquipoPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  const canEdit = can(member, 'equipo.editar');
  const canApprove = can(member, 'perfil.aprobar');
  if (!canEdit && !canApprove) return <NoAccess />;
  const [pending, team] = await Promise.all([canApprove ? listPendingRequests(db) : [], canEdit ? listTeam(db, getPhotoStorage()) : []]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-4xl">Equipo</h1>
          <p className="text-muted-foreground">Las coaches y fundadoras que salen en tu página.</p>
        </div>
        {canEdit && (
          <Link href="/panel/equipo/nueva" className={cn(buttonVariants(), 'rounded-full')}>
            <Plus className="size-5" aria-hidden /> Agregar al equipo
          </Link>
        )}
      </div>

      {canApprove && (
        <section aria-labelledby="solicitudes" className="flex flex-col gap-3">
          <h2 id="solicitudes" className="font-heading text-2xl">Solicitudes por revisar</h2>
          {pending.length === 0 ? (
            <p className="text-muted-foreground">No hay solicitudes. Cuando una coach pida cambiar su perfil, aparecerá aquí.</p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-primary/40 bg-card">
              {pending.map((p) => (
                <li key={p.id}>
                  <Link href={`/panel/equipo/solicitudes/${p.id}`} className="flex min-h-16 items-center gap-4 px-5 py-3 hover:bg-muted">
                    <span className="flex-1">
                      {p.name} pidió cambiar {joinEs(p.changes)}
                    </span>
                    <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {canEdit && (
        <TeamList
          initial={team.map((t) => ({ id: t.id, name: t.name, role: t.role, visible: t.visible, photoUrl: t.photo?.small ?? null }))}
        />
      )}
    </div>
  );
}
```

- [ ] **Step 3: Lista que se ordena**

Antes de escribirlo, revisar en `node_modules/@dnd-kit/core/dist/components/Accessibility/types.d.ts` los nombres `Announcements` y `ScreenReaderInstructions`.

`src/app/panel/equipo/team-list.tsx`:

```tsx
'use client';

import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type UniqueIdentifier } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NETWORK_ERROR } from '@/lib/messages';
import { reorderTeamAction } from './actions';

type Item = { id: string; name: string; role: string; visible: boolean; photoUrl: string | null };

export function TeamList({ initial }: { initial: Item[] }) {
  const [items, setItems] = useState(initial);
  const [saving, setSaving] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const nameOf = (id: UniqueIdentifier) => items.find((i) => i.id === id)?.name ?? '';
  const placeOf = (id: UniqueIdentifier) => items.findIndex((i) => i.id === id) + 1;

  async function save(next: Item[]) {
    const before = items;
    setItems(next);
    setSaving(true);
    try {
      const r = await reorderTeamAction(next.map((i) => i.id));
      if (r.ok) toast.success('Orden guardado');
      else {
        setItems(before);
        toast.error(r.message);
      }
    } catch {
      setItems(before);
      toast.error(NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    void save(arrayMove(items, placeOf(active.id) - 1, placeOf(over.id) - 1));
  }

  function step(index: number, delta: -1 | 1) {
    const to = index + delta;
    if (to < 0 || to >= items.length) return;
    void save(arrayMove(items, index, to));
  }

  if (items.length === 0) return <p className="text-muted-foreground">Todavía no hay nadie en el equipo.</p>;

  return (
    <section aria-labelledby="orden" className="flex flex-col gap-3">
      <h2 id="orden" className="font-heading text-2xl">Orden en tu página</h2>
      <p className="text-muted-foreground">Arrastra a cada persona desde el ícono de la izquierda, o usa las flechas. Se guarda al momento.</p>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        accessibility={{
          screenReaderInstructions: { draggable: 'Para mover a una persona, pulsa espacio, usa las flechas y pulsa espacio otra vez para dejarla. Escape cancela.' },
          announcements: {
            onDragStart: ({ active }) => `Tomaste a ${nameOf(active.id)}, en el lugar ${placeOf(active.id)} de ${items.length}.`,
            onDragOver: ({ active, over }) => (over ? `${nameOf(active.id)} va al lugar ${placeOf(over.id)}.` : `${nameOf(active.id)} está fuera de la lista.`),
            onDragEnd: ({ active, over }) => (over ? `Dejaste a ${nameOf(active.id)} en el lugar ${placeOf(over.id)}.` : `Soltaste a ${nameOf(active.id)}.`),
            onDragCancel: ({ active }) => `Cancelaste. ${nameOf(active.id)} volvió a su lugar.`,
          },
        }}
      >
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {items.map((item, index) => (
              <Row key={item.id} item={item} index={index} total={items.length} disabled={saving} onStep={step} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </section>
  );
}

function Row({ item, index, total, disabled, onStep }: { item: Item; index: number; total: number; disabled: boolean; onStep: (i: number, d: -1 | 1) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={isDragging ? 'relative z-10 bg-muted shadow-lg' : 'bg-card'}>
      <div className="flex min-h-20 items-center gap-3 px-3 py-2 sm:px-5">
        <button type="button" className="flex size-12 shrink-0 cursor-grab touch-none items-center justify-center rounded-xl text-muted-foreground hover:bg-muted" aria-label={`Mover a ${item.name}`} {...attributes} {...listeners}>
          <GripVertical className="size-5" aria-hidden />
        </button>
        <span className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-secondary" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {item.photoUrl && <img src={item.photoUrl} alt="" className="size-full object-cover" />}
        </span>
        <Link href={`/panel/equipo/${item.id}`} className="min-w-0 flex-1 rounded-lg py-2 hover:underline">
          <span className="block truncate font-medium">{item.name}</span>
          <span className="block truncate text-base text-muted-foreground">{item.role}</span>
        </Link>
        {!item.visible && <Badge variant="outline">Oculta</Badge>}
        <div className="flex shrink-0">
          <Button type="button" variant="ghost" size="icon-lg" aria-label={`Subir a ${item.name}`} disabled={disabled || index === 0} onClick={() => onStep(index, -1)}>
            <ArrowUp aria-hidden />
          </Button>
          <Button type="button" variant="ghost" size="icon-lg" aria-label={`Bajar a ${item.name}`} disabled={disabled || index === total - 1} onClick={() => onStep(index, 1)}>
            <ArrowDown aria-hidden />
          </Button>
        </div>
      </div>
    </li>
  );
}
```

(Si `size="icon-lg"` no existe en `button.tsx`, usar el mismo reemplazo que en la Task 5.)

- [ ] **Step 4: Revisar y probar a mano**

Run: `pnpm exec tsc --noEmit`, `pnpm lint`
Con `pnpm dev`: `/panel/equipo` lista a las 8 personas con foto. Arrastrar a Gaby arriba con el mouse y con el teclado (Tab al ícono, espacio, flechas, espacio) → "Orden guardado"; recargar y el orden se queda. En el teléfono (375 px) las flechas Subir/Bajar funcionan y la página no se desplaza de lado.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Pantalla Equipo: lista con fotos y orden arrastrando o con flechas"
```

---

### Task 15: Ficha del equipo con vista previa de la web

**Files:**
- Create: `src/components/web-preview/team-card.tsx`, `src/app/panel/equipo/team-member-form.tsx`, `src/app/panel/equipo/[id]/page.tsx`, `src/app/panel/equipo/nueva/page.tsx`

- [ ] **Step 1: Tarjeta como la de la web**

Copia la tarjeta de `..\web\src\components\nosotras\ConoceAlEquipo.astro` con medidas en píxeles (el panel usa letra base de 18 px; la web, de 16 px).

`src/components/web-preview/team-card.tsx`:

```tsx
/* eslint-disable @next/next/no-img-element */

type Props = { name: string; role: string; certification: string; bio: string; photoUrl: string | null };

/** La tarjeta del equipo tal como se ve en lumapilates.mx (página Nosotras). */
export function WebTeamCard({ name, role, certification, bio, photoUrl }: Props) {
  return (
    <figure className="flex w-[300px] max-w-full flex-col">
      <div className="relative mb-3 aspect-[3/4] overflow-hidden rounded-[24px] bg-[#e3dbc9]">
        {photoUrl ? (
          <img src={photoUrl} alt="" className="size-full object-cover" />
        ) : (
          <span className="flex size-full items-center justify-center text-[14px] text-[#2c2c2c]">Sin foto</span>
        )}
        {bio && (
          <div className="absolute inset-0 flex items-end bg-[linear-gradient(to_top,rgba(44,44,44,0.9)_0%,rgba(44,44,44,0.7)_50%,transparent_100%)] p-[16px]">
            <p className="line-clamp-5 text-[14px] leading-relaxed text-white/90">{bio}</p>
          </div>
        )}
      </div>
      <p className="mb-0.5 font-heading text-[24px] leading-tight text-[#2c2c2c]">{name || 'Su nombre'}</p>
      <p className="mb-0.5 text-[14px] font-medium text-[#9c5449]">{role}</p>
      <p className="text-[12px] tracking-wider text-[#2c2c2c]/70 uppercase">{certification}</p>
      <figcaption className="mt-3 text-base text-muted-foreground">Así se verá en tu página. La bio aparece sobre la foto al tocarla.</figcaption>
    </figure>
  );
}
```

- [ ] **Step 2: Formulario de la ficha**

`src/app/panel/equipo/team-member-form.tsx`:

```tsx
'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConflictNotice } from '@/components/conflict-notice';
import { FormError } from '@/components/form-error';
import { LimitedField } from '@/components/limited-field';
import { PhotoPicker } from '@/components/photo-picker';
import { Button } from '@/components/ui/button';
import { WebTeamCard } from '@/components/web-preview/team-card';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
import { TEAM_KINDS, TEAM_KIND_LABELS, type TeamKind } from '@/lib/team/schemas';
import { createTeamMemberAction, getTeamMemberAction, setTeamVisibleAction, updateTeamMemberAction } from './actions';

export type TeamFormValues = { name: string; role: string; certification: string; bio: string; kind: TeamKind; photoId: string | null };
type Existing = { id: string; version: number; visible: boolean; photoUrl: string | null; linkedAccount: { name: string; email: string } | null };

const EMPTY: TeamFormValues = { name: '', role: 'Instructora', certification: '', bio: '', kind: 'instructora', photoId: null };

export function TeamMemberForm({ initial, existing }: { initial?: TeamFormValues; existing?: Existing }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial ?? EMPTY);
  const [values, setValues] = useState(initial ?? EMPTY);
  const [photoUrl, setPhotoUrl] = useState(existing?.photoUrl ?? null);
  const [version, setVersion] = useState(existing?.version ?? 0);
  const [visible, setVisible] = useState(existing?.visible ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(values) !== JSON.stringify(saved);
  useUnsavedGuard(dirty);

  const set = <F extends keyof TeamFormValues>(field: F, v: TeamFormValues[F]) => {
    setValues((prev) => ({ ...prev, [field]: v }));
    setErrors((e) => {
      const n = { ...e };
      delete n[field];
      return n;
    });
  };

  async function save(force = false) {
    if (saving) return;
    setSaving(true);
    setFormError(null);
    try {
      const r = existing ? await updateTeamMemberAction(existing.id, values, version, force) : await createTeamMemberAction(values);
      if (r.ok) {
        setSaved(values);
        setConflict(false);
        if (existing && 'version' in r.data) {
          setVersion(r.data.version);
          toast.success('Guardado. Se verá en tu página cuando publiques.');
          router.refresh();
        } else if ('id' in r.data) {
          toast.success(`Listo, agregaste a ${values.name.trim()}. Se verá en tu página cuando publiques.`);
          router.push(`/panel/equipo/${r.data.id}`);
        }
      } else if (r.code === 'conflict') {
        setConflict(true);
      } else if (r.field) {
        setErrors({ [r.field]: r.message });
        document.getElementById(`team-${r.field}`)?.focus();
      } else {
        setFormError(r.message);
      }
    } catch {
      setFormError(`${SAVE_FAILED} ${NETWORK_ERROR}`);
    } finally {
      setSaving(false);
    }
  }

  async function loadLatest() {
    if (!existing) return;
    const r = await getTeamMemberAction(existing.id);
    if (!r.ok) return toast.error(r.message);
    const v = { name: r.data.name, role: r.data.role, certification: r.data.certification, bio: r.data.bio, kind: r.data.kind, photoId: r.data.photoId };
    setSaved(v);
    setValues(v);
    setPhotoUrl(r.data.photo?.small ?? null);
    setVersion(r.data.version);
    setConflict(false);
  }

  async function changeVisible(next: boolean, offerUndo = true) {
    if (!existing) return;
    try {
      const r = await setTeamVisibleAction(existing.id, next);
      if (!r.ok) return toast.error(r.message);
      setVisible(next);
      router.refresh();
      if (!next && offerUndo) {
        toast(`Ocultaste a ${saved.name}. No saldrá en tu página cuando publiques.`, {
          duration: 10000,
          action: { label: 'Deshacer', onClick: () => void changeVisible(true, false) },
        });
      } else if (next) toast.success(`${saved.name} volverá a salir en tu página cuando publiques.`);
    } catch {
      toast.error(NETWORK_ERROR);
    }
  }

  const pill =
    'group/pill flex min-h-12 cursor-pointer items-center rounded-full border border-border bg-card px-5 text-base has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50';

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_300px]">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex flex-col gap-6"
      >
        <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6">
          <LimitedField id="team-name" label="Nombre" max={TEXT_LIMITS.teamName} value={values.name} error={errors.name} onChange={(v) => set('name', v)} />
          <LimitedField id="team-role" label="Rol" max={TEXT_LIMITS.teamRole} value={values.role} error={errors.role} onChange={(v) => set('role', v)} hint="Por ejemplo Instructora o Co-Fundadora." />
          <LimitedField id="team-certification" label="Certificación" max={TEXT_LIMITS.certification} value={values.certification} error={errors.certification} onChange={(v) => set('certification', v)} hint="En tu página se ve en mayúsculas, en una sola línea." />
          <LimitedField id="team-bio" label="Bio" multiline max={TEXT_LIMITS.bio} value={values.bio} error={errors.bio} onChange={(v) => set('bio', v)} hint="Opcional. Si la dejas vacía, la tarjeta sale sin bio." />
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 font-medium">Grupo</legend>
            <div className="flex flex-wrap gap-3">
              {TEAM_KINDS.map((k) => (
                <label key={k} className={pill}>
                  <input type="radio" name="kind" value={k} checked={values.kind === k} onChange={() => set('kind', k)} className="sr-only" />
                  <Check className="mr-2 hidden size-4 group-has-[:checked]/pill:block" aria-hidden />
                  {TEAM_KIND_LABELS[k]}
                </label>
              ))}
            </div>
          </fieldset>
          <PhotoPicker
            purpose="equipo"
            aspect={3 / 4}
            label="Foto"
            currentUrl={photoUrl}
            onUploaded={(p) => {
              set('photoId', p.id);
              setPhotoUrl(p.url);
            }}
          />
          {errors.photoId && <p className="text-destructive">{errors.photoId}</p>}
        </div>

        {conflict && <ConflictNotice busy={saving} onReload={() => void loadLatest()} onForce={() => void save(true)} />}
        <FormError id="team-form-error" message={formError} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" size="lg" disabled={saving || (!!existing && !dirty)}>
            {saving ? 'Guardando…' : existing ? 'Guardar' : 'Agregar al equipo'}
          </Button>
          {existing && dirty && !saving && <span className="text-base text-muted-foreground">Tienes cambios sin guardar.</span>}
        </div>

        {existing && (
          <section className="flex flex-col gap-3 border-t border-border pt-6">
            {existing.linkedAccount ? (
              <p className="text-base text-muted-foreground">
                Ligada a la cuenta de {existing.linkedAccount.name} ({existing.linkedAccount.email}). Desde esa cuenta se pueden proponer cambios a la bio, la certificación y la foto.
              </p>
            ) : (
              <p className="text-base text-muted-foreground">
                Sin cuenta ligada. Para poder proponer cambios a este perfil, liga una cuenta desde <Link href="/panel/usuarios" className="text-primary underline">Usuarios</Link>.
              </p>
            )}
            {visible ? (
              <Button type="button" variant="outline" className="self-start" onClick={() => void changeVisible(false)}>
                Ocultar de la página
              </Button>
            ) : (
              <>
                <p className="font-medium">Oculta: no sale en tu página.</p>
                <Button type="button" variant="outline" className="self-start" onClick={() => void changeVisible(true)}>
                  Volver a mostrar
                </Button>
              </>
            )}
          </section>
        )}
      </form>

      <aside aria-label="Vista previa" className="lg:sticky lg:top-10 lg:self-start">
        <p className="mb-3 font-medium">Vista previa</p>
        <WebTeamCard name={values.name} role={values.role} certification={values.certification} bio={values.bio} photoUrl={photoUrl} />
      </aside>
    </div>
  );
}
```

- [ ] **Step 3: Páginas**

`src/app/panel/equipo/nueva/page.tsx`:

```tsx
import Link from 'next/link';
import { NoAccess } from '@/components/shell/no-access';
import { can, requireMember } from '@/lib/session';
import { TeamMemberForm } from '../team-member-form';

export default async function NuevaFichaPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'equipo.editar')) return <NoAccess />;
  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/panel/equipo" className="mb-4 inline-flex min-h-12 items-center text-primary hover:underline">
        ← Equipo
      </Link>
      <h1 className="mb-6 font-heading text-4xl">Agregar al equipo</h1>
      <TeamMemberForm />
    </div>
  );
}
```

`src/app/panel/equipo/[id]/page.tsx`:

```tsx
import { eq } from 'drizzle-orm';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { user } from '@/db/schema';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { getTeamMember } from '@/lib/team/service';
import { TeamMemberForm } from '../team-member-form';

export default async function FichaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'equipo.editar')) return <NoAccess />;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const t = await getTeamMember(db, getPhotoStorage(), id);
  if (!t) notFound();
  const [account] = t.userId ? await db.select({ name: user.name, email: user.email }).from(user).where(eq(user.id, t.userId)) : [];

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/panel/equipo" className="mb-4 inline-flex min-h-12 items-center text-primary hover:underline">
        ← Equipo
      </Link>
      <h1 className="mb-6 font-heading text-4xl">{t.name}</h1>
      <TeamMemberForm
        initial={{ name: t.name, role: t.role, certification: t.certification, bio: t.bio, kind: t.kind, photoId: t.photoId }}
        existing={{ id: t.id, version: t.version, visible: t.visible, photoUrl: t.photo?.small ?? null, linkedAccount: account ?? null }}
      />
    </div>
  );
}
```

- [ ] **Step 4: Revisar y probar a mano**

Run: `pnpm exec tsc --noEmit`, `pnpm lint`
Con `pnpm dev`, como la dueña:
- Abrir a Gaby: la vista previa se ve como la tarjeta de la web (comparar lado a lado con `..\web`, `pnpm dev` de la web, página Nosotras). Cambiar la bio: la vista previa cambia al escribir.
- "Cambiar foto" → elegir una foto del celular o de la computadora → acomodarla (arrastrar, zoom y flechas) → "Usar esta foto" → la vista previa la muestra → Guardar → recargar y se queda.
- Elegir un archivo `.txt` renombrado a `.jpg` → "Ese archivo no es una foto que podamos abrir…" y la foto anterior sigue.
- "Ocultar de la página" → toast con "Deshacer" → funciona; en la lista sale "Oculta".
- "Agregar al equipo" con nombre vacío → "Escribe su nombre." y el foco va al campo.
- En el teléfono (375 px): una columna, la vista previa queda abajo del formulario.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Ficha del equipo con foto recortada y vista previa de la tarjeta de la web"
```

---

### Task 16: Revisar una solicitud (antes y ahora)

**Files:**
- Create: `src/app/panel/equipo/solicitudes/[id]/page.tsx`, `src/app/panel/equipo/solicitudes/[id]/request-review.tsx`

- [ ] **Step 1: Página**

`src/app/panel/equipo/solicitudes/[id]/page.tsx`:

```tsx
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { formatWhen } from '@/lib/dates';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { getRequestForReview } from '@/lib/team/requests';
import { joinEs } from '@/lib/text';
import { RequestReview } from './request-review';

const CLOSED: Record<string, string> = {
  aprobada: 'Esta solicitud ya se aprobó.',
  rechazada: 'Esta solicitud ya se rechazó.',
  retirada: 'La coach retiró esta solicitud.',
};

export default async function SolicitudPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'perfil.aprobar')) return <NoAccess />;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const data = await getRequestForReview(db, getPhotoStorage(), id);
  if (!data) notFound();
  const { request: r, member: m, changes } = data;

  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/panel/equipo" className="mb-4 inline-flex min-h-12 items-center text-primary hover:underline">
        ← Equipo
      </Link>
      <h1 className="font-heading text-4xl">{m.name} pidió cambiar {joinEs(changes)}</h1>
      <p className="mb-8 text-muted-foreground">Enviado {formatWhen(r.updatedAt)}.</p>
      {r.status === 'en_revision' ? (
        <RequestReview
          id={r.id}
          name={m.name}
          before={{ bio: m.bio, certification: m.certification, photoUrl: m.photo?.small ?? null }}
          after={{ bio: r.bio, certification: r.certification, photoUrl: r.photo?.small ?? null }}
          isOwn={r.requestedBy === member.id}
        />
      ) : (
        <p className="rounded-2xl bg-secondary p-5">{CLOSED[r.status]}</p>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Antes y ahora, aprobar o rechazar**

`src/app/panel/equipo/solicitudes/[id]/request-review.tsx`:

```tsx
'use client';

/* eslint-disable @next/next/no-img-element */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FormError } from '@/components/form-error';
import { LimitedField } from '@/components/limited-field';
import { Button } from '@/components/ui/button';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { NETWORK_ERROR } from '@/lib/messages';
import { approveRequestAction, rejectRequestAction } from '../../actions';

type Before = { bio: string; certification: string; photoUrl: string | null };
type After = { bio: string | null; certification: string | null; photoUrl: string | null };

function Pair({ title, before, children }: { title: string; before: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6">
      <h2 className="font-heading text-2xl">{title}</h2>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <p className="font-medium text-muted-foreground">Antes</p>
          {before}
        </div>
        <div className="flex flex-col gap-2">
          <p className="font-medium text-primary">Ahora</p>
          {children}
        </div>
      </div>
    </section>
  );
}

export function RequestReview({ id, name, before, after, isOwn }: { id: string; name: string; before: Before; after: After; isOwn: boolean }) {
  const router = useRouter();
  const [bio, setBio] = useState(after.bio ?? '');
  const [certification, setCertification] = useState(after.certification ?? '');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ field?: string; message?: string }>({});
  const reasonRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (rejecting) document.getElementById('reject-reason')?.focus();
  }, [rejecting]);

  async function run(fn: () => Promise<{ ok: true } | { ok: false; message: string; field?: string }>, done: string) {
    setBusy(true);
    setError(null);
    setFieldError({});
    try {
      const r = await fn();
      if (r.ok) {
        toast.success(done);
        router.push('/panel/equipo');
      } else if (r.field) {
        setFieldError({ field: r.field, message: r.message });
        document.getElementById(`review-${r.field}`)?.focus();
      } else setError(r.message);
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  const approve = () =>
    run(
      () => approveRequestAction(id, { ...(after.bio !== null && { bio }), ...(after.certification !== null && { certification }) }),
      `Aprobado. El cambio de ${name} se verá en tu página cuando publiques.`,
    );
  const reject = () => run(() => rejectRequestAction(id, reason), `Listo. ${name} verá que no se aprobó${reason.trim() ? ' y el motivo' : ''}.`);

  return (
    <div className="flex flex-col gap-6">
      {after.photoUrl && (
        <Pair
          title="Foto"
          before={before.photoUrl ? <img src={before.photoUrl} alt="Foto actual" className="aspect-[3/4] w-48 rounded-2xl object-cover" /> : <p className="text-muted-foreground">Sin foto</p>}
        >
          <img src={after.photoUrl} alt="Foto nueva" className="aspect-[3/4] w-48 rounded-2xl object-cover" />
        </Pair>
      )}
      {after.certification !== null && (
        <Pair title="Certificación" before={<p className="whitespace-pre-line">{before.certification || '(vacía)'}</p>}>
          <LimitedField id="review-certification" label="Puedes ajustar el texto antes de aprobar" max={TEXT_LIMITS.certification} value={certification} onChange={setCertification} error={fieldError.field === 'certification' ? fieldError.message : undefined} />
        </Pair>
      )}
      {after.bio !== null && (
        <Pair title="Bio" before={<p className="whitespace-pre-line">{before.bio || '(vacía)'}</p>}>
          <LimitedField id="review-bio" label="Puedes ajustar el texto antes de aprobar" multiline max={TEXT_LIMITS.bio} value={bio} onChange={setBio} error={fieldError.field === 'bio' ? fieldError.message : undefined} />
        </Pair>
      )}

      <FormError id="review-error" message={error} />
      {isOwn ? (
        <p className="rounded-2xl bg-secondary p-5">Es tu propia solicitud: tiene que revisarla otra dueña.</p>
      ) : rejecting ? (
        <div ref={reasonRef} className="flex flex-col gap-4 rounded-2xl border border-destructive/30 bg-destructive/5 p-5">
          <LimitedField id="reject-reason" label="¿Por qué no? (opcional)" multiline max={TEXT_LIMITS.rejectReason} value={reason} onChange={setReason} hint={`${name} lo verá en su perfil. Escríbelo en palabras simples.`} />
          <div className="flex flex-wrap gap-3">
            <Button variant="destructive" onClick={() => void reject()} disabled={busy}>
              {busy ? 'Guardando…' : 'Rechazar solicitud'}
            </Button>
            <Button variant="ghost" onClick={() => setRejecting(false)} disabled={busy}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button size="lg" onClick={() => void approve()} disabled={busy}>
            {busy ? 'Aprobando…' : 'Aprobar'}
          </Button>
          <Button size="lg" variant="outline" onClick={() => setRejecting(true)} disabled={busy}>
            Rechazar
          </Button>
        </div>
      )}
      <p className="text-base text-muted-foreground">Aprobar no lo publica: el cambio sale en tu página cuando pulses Publicar.</p>
    </div>
  );
}
```

El `id` de los campos de ajuste es `review-bio` y `review-certification`, para que el foco llegue con el `field` que regresa el servidor (`bio`, `certification`).

- [ ] **Step 3: Revisar y probar a mano**

Run: `pnpm exec tsc --noEmit`, `pnpm lint`
La prueba a mano completa va junto con Mi perfil (Task 17, Step 4).

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "Revisar solicitudes de las coaches: antes y ahora, aprobar con ajuste o rechazar"
```

---

### Task 17: Mi perfil (la coach propone cambios)

**Files:**
- Create: `src/app/panel/mi-perfil/page.tsx`, `src/app/panel/mi-perfil/actions.ts`, `src/app/panel/mi-perfil/my-profile.tsx`

Los avisos a las dueñas los crea `submitProfileChange` dentro de su transacción (Task 7): aquí no hay que mandar nada aparte.

- [ ] **Step 1: Acciones**

`src/app/panel/mi-perfil/actions.ts`:

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { obj } from '@/lib/action-input';
import { runAction, type ActionResult } from '@/lib/action-result';
import { submitProfileChange, withdrawProfileChange } from '@/lib/team/requests';

export async function submitProfileAction(input: unknown): Promise<ActionResult<{ id: string; replaced: boolean }>> {
  const r = await runAction((actor) => submitProfileChange(db, actor, obj(input)));
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}

export async function withdrawProfileAction(): Promise<ActionResult<void>> {
  const r = await runAction((actor) => withdrawProfileChange(db, actor));
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}
```

- [ ] **Step 2: Pantalla**

`src/app/panel/mi-perfil/page.tsx`:

```tsx
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { formatWhen } from '@/lib/dates';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { getMyProfile } from '@/lib/team/requests';
import { MyProfile } from './my-profile';

export default async function MiPerfilPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'perfil.proponer')) return <NoAccess />;
  const data = await getMyProfile(db, getPhotoStorage(), member);

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-heading text-4xl">Mi perfil</h1>
      <p className="mb-8 text-muted-foreground">Lo que tus alumnas ven de ti en la página del estudio.</p>
      {!data ? (
        <p className="rounded-2xl bg-secondary p-5">Tu cuenta todavía no está ligada a tu ficha del equipo. Pídele a una dueña que la ligue desde Usuarios.</p>
      ) : (
        <MyProfile
          member={{ name: data.member.name, role: data.member.role, bio: data.member.bio, certification: data.member.certification, photoUrl: data.member.photo?.small ?? null }}
          open={data.open && { bio: data.open.bio, certification: data.open.certification, photoId: data.open.photoId, photoUrl: data.open.photo?.small ?? null, when: formatWhen(data.open.updatedAt) }}
          last={data.last && { status: data.last.status as 'aprobada' | 'rechazada', reason: data.last.rejectReason, bio: data.last.bio, certification: data.last.certification, photoId: data.last.photoId, photoUrl: data.last.photo?.small ?? null }}
        />
      )}
    </div>
  );
}
```

`src/app/panel/mi-perfil/my-profile.tsx`:

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { FormError } from '@/components/form-error';
import { LimitedField } from '@/components/limited-field';
import { PhotoPicker } from '@/components/photo-picker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { WebTeamCard } from '@/components/web-preview/team-card';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
import { submitProfileAction, withdrawProfileAction } from './actions';

type Current = { name: string; role: string; bio: string; certification: string; photoUrl: string | null };
type Proposal = { bio: string | null; certification: string | null; photoId: string | null; photoUrl: string | null };
type Open = Proposal & { when: string };
type Last = Proposal & { status: 'aprobada' | 'rechazada'; reason: string | null };

export function MyProfile({ member, open, last }: { member: Current; open: Open | null; last: Last | null }) {
  const router = useRouter();
  // Se parte de lo que propuso (si está en revisión o se rechazó) o de su perfil actual.
  const base = open ?? (last?.status === 'rechazada' ? last : null);
  const start = {
    bio: base?.bio ?? member.bio,
    certification: base?.certification ?? member.certification,
    photoId: base?.photoId ?? null,
    photoUrl: base?.photoUrl ?? member.photoUrl,
  };
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = values.bio !== start.bio || values.certification !== start.certification || values.photoId !== start.photoId;
  useUnsavedGuard(dirty);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFormError(null);
    try {
      const r = await submitProfileAction({ bio: values.bio, certification: values.certification, photoId: values.photoId });
      if (r.ok) {
        toast.success(r.data.replaced ? 'Listo, corregiste tu solicitud.' : 'Listo. Una dueña revisará tus cambios.');
        router.refresh();
      } else if (r.field) {
        setErrors({ [r.field]: r.message });
        document.getElementById(`perfil-${r.field}`)?.focus();
      } else setFormError(r.message);
    } catch {
      setFormError(`${SAVE_FAILED} ${NETWORK_ERROR}`);
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    setBusy(true);
    try {
      const r = await withdrawProfileAction();
      if (r.ok) {
        toast.success('Retiraste tu solicitud. Tu perfil sigue igual.');
        setValues({ bio: member.bio, certification: member.certification, photoId: null, photoUrl: member.photoUrl });
        router.refresh();
      } else toast.error(r.message);
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      {open && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary p-5">
          <p>
            <Badge className="mr-2">En revisión</Badge>
            Enviaste cambios {open.when}. Una dueña los revisará.
          </p>
          <Button variant="outline" onClick={() => void withdraw()} disabled={busy}>
            Retirar solicitud
          </Button>
        </div>
      )}
      {!open && last?.status === 'aprobada' && <p role="status" className="rounded-2xl bg-secondary p-5">Aprobado. Se verá en la página cuando se publique.</p>}
      {!open && last?.status === 'rechazada' && (
        <div role="status" className="flex flex-col gap-2 rounded-2xl border border-destructive/30 bg-destructive/5 p-5">
          <p className="font-medium">No se aprobó tu último cambio.</p>
          {last.reason && <p>Motivo: {last.reason}</p>}
          <p className="text-base text-muted-foreground">Puedes corregirlo abajo y enviarlo otra vez.</p>
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-[1fr_300px_300px]">
        <form onSubmit={submit} noValidate className="flex flex-col gap-6">
          <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6">
            <p className="text-base text-muted-foreground">
              {member.name} · {member.role}. Tu nombre y tu rol los cambia una dueña.
            </p>
            <LimitedField id="perfil-certification" label="Certificación" max={TEXT_LIMITS.certification} value={values.certification} error={errors.certification} onChange={(v) => setValues((s) => ({ ...s, certification: v }))} />
            <LimitedField id="perfil-bio" label="Bio" multiline max={TEXT_LIMITS.bio} value={values.bio} error={errors.bio} onChange={(v) => setValues((s) => ({ ...s, bio: v }))} hint="Cuenta en pocas palabras quién eres y cómo das tus clases." />
            <PhotoPicker purpose="equipo" aspect={3 / 4} label="Foto" currentUrl={values.photoUrl} onUploaded={(p) => setValues((s) => ({ ...s, photoId: p.id, photoUrl: p.url }))} />
          </div>
          <FormError id="perfil-form-error" message={formError} />
          <Button type="submit" size="lg" className="self-start" disabled={busy || (!!open && !dirty)}>
            {busy ? 'Enviando…' : open ? 'Guardar corrección' : 'Enviar para revisión'}
          </Button>
        </form>

        <aside aria-label="Tu perfil ahora">
          <p className="mb-3 font-medium">Tu perfil ahora</p>
          <WebTeamCard name={member.name} role={member.role} certification={member.certification} bio={member.bio} photoUrl={member.photoUrl} />
        </aside>
        <aside aria-label="Cómo quedaría">
          <p className="mb-3 font-medium">Cómo quedaría</p>
          <WebTeamCard name={member.name} role={member.role} certification={values.certification} bio={values.bio} photoUrl={values.photoUrl} />
        </aside>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Probar a mano el ciclo completo**

Run: `pnpm exec tsc --noEmit`, `pnpm lint`

Para probar con dos personas hace falta una coach ligada a la ficha de Gaby (eso llega en la Task 19). Con la Task 19 lista:
- Como la coach (otra ventana privada): Mi perfil → cambiar la bio → "Enviar para revisión" → "En revisión".
- Como la dueña, sin recargar: en menos de un minuto la campanita marca 1. Al tocarla, "Avisos" muestra "Gaby pidió cambiar la bio"; al tocar el aviso lleva a la solicitud y el aviso queda leído. Inicio muestra "Por revisar" y el menú Equipo tiene el número 1.
- Antes y ahora → ajustar una palabra → Aprobar → "Aprobado…". La ficha de Gaby ya tiene la bio ajustada.
- La coach recibe el aviso "Aprobaron tu cambio de la bio…" en su campanita, y Mi perfil dice "Aprobado. Se verá en la página cuando se publique."
- Repetir, corregir la solicitud antes de que la revisen (a la dueña le queda un solo aviso, el de la corrección) y Rechazar con motivo → la coach recibe el aviso, ve el motivo y su texto propuesto para corregir.
- "Retirar solicitud" → vuelve a su perfil actual y el aviso de la dueña queda leído.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "Mi perfil: la coach propone cambios y ve el estado de su solicitud"
```

---

### Task 18: Pantalla Galería

**Files:**
- Create: `src/app/panel/galeria/page.tsx`, `src/app/panel/galeria/actions.ts`, `src/app/panel/galeria/gallery-editor.tsx`

- [ ] **Step 1: Acciones**

`src/app/panel/galeria/actions.ts`:

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { bool, int, obj, versionOrNull } from '@/lib/action-input';
import { runAction, type ActionResult } from '@/lib/action-result';
import { listGallery, saveGallerySlot, type GallerySlotView } from '@/lib/gallery/service';
import { assertCan } from '@/lib/permissions/service';
import { getPhotoStorage } from '@/lib/photos/storage';

export async function saveGallerySlotAction(slot: number, input: unknown, expectedVersion: number | null, force: boolean): Promise<ActionResult<{ version: number; missingAlt: boolean }>> {
  const r = await runAction((actor) => saveGallerySlot(db, actor, int(slot), obj(input), { expectedVersion: versionOrNull(expectedVersion), force: bool(force) }));
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}

export async function getGallerySlotAction(slot: number): Promise<ActionResult<GallerySlotView | null>> {
  return runAction(async (actor) => {
    assertCan(actor, 'galeria.editar');
    return (await listGallery(db, getPhotoStorage())).find((s) => s.slot === int(slot)) ?? null;
  });
}
```

- [ ] **Step 2: Pantalla**

`src/app/panel/galeria/page.tsx`:

```tsx
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { listGallery } from '@/lib/gallery/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { GalleryEditor } from './gallery-editor';

export default async function GaleriaPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'galeria.editar')) return <NoAccess />;
  const slots = await listGallery(db, getPhotoStorage());
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-heading text-4xl">Galería</h1>
      <p className="mb-8 text-muted-foreground">Las 3 fotos del estudio en la página de inicio.</p>
      <GalleryEditor slots={slots.map((s) => ({ slot: s.slot, label: s.label, shape: s.shape, purpose: s.purpose, photoId: s.photoId, photoUrl: s.photo?.small ?? null, alt: s.alt, version: s.version }))} />
    </div>
  );
}
```

`src/app/panel/galeria/gallery-editor.tsx`:

```tsx
'use client';

/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ConflictNotice } from '@/components/conflict-notice';
import { FormError } from '@/components/form-error';
import { LimitedField } from '@/components/limited-field';
import { PhotoPicker } from '@/components/photo-picker';
import { Button } from '@/components/ui/button';
import { TEXT_LIMITS } from '@/lib/content/limits';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
import type { PhotoShape } from '@/lib/photos/process';
import type { PhotoPurpose } from '@/lib/photos/service';
import { cn } from '@/lib/utils';
import { getGallerySlotAction, saveGallerySlotAction } from './actions';

type Slot = { slot: number; label: string; shape: PhotoShape; purpose: PhotoPurpose; photoId: string | null; photoUrl: string | null; alt: string; version: number | null };

export function GalleryEditor({ slots }: { slots: Slot[] }) {
  const [live, setLive] = useState<Record<number, string | null>>(Object.fromEntries(slots.map((s) => [s.slot, s.photoUrl])));
  const [dirty, setDirty] = useState<Set<number>>(new Set());
  const onDirty = useCallback((slot: number, d: boolean) => {
    setDirty((prev) => {
      if (prev.has(slot) === d) return prev;
      const next = new Set(prev);
      if (d) next.add(slot);
      else next.delete(slot);
      return next;
    });
  }, []);
  useUnsavedGuard(dirty.size > 0);

  const cell = (n: number, className: string) => (
    <div className={cn('overflow-hidden rounded-2xl bg-secondary', className)}>
      {live[n] ? <img src={live[n]!} alt="" className="size-full object-cover" /> : <span className="flex size-full items-center justify-center text-base text-muted-foreground">Foto {n}</span>}
    </div>
  );

  return (
    <div className="flex flex-col gap-10">
      <section aria-label="Vista previa">
        <p className="mb-3 font-medium">Así se acomodan en tu página</p>
        <div className="grid auto-rows-[120px] grid-cols-2 gap-3 sm:auto-rows-[180px]">
          {cell(1, 'row-span-2')}
          {cell(2, '')}
          {cell(3, '')}
        </div>
      </section>
      {slots.map((s) => (
        <SlotEditor key={s.slot} initial={s} onDirty={onDirty} onPhoto={(url) => setLive((l) => ({ ...l, [s.slot]: url }))} />
      ))}
    </div>
  );
}

function SlotEditor({ initial, onDirty, onPhoto }: { initial: Slot; onDirty: (slot: number, d: boolean) => void; onPhoto: (url: string | null) => void }) {
  const [saved, setSaved] = useState({ photoId: initial.photoId, alt: initial.alt, version: initial.version });
  const [photoId, setPhotoId] = useState(initial.photoId);
  const [photoUrl, setPhotoUrl] = useState(initial.photoUrl);
  const [alt, setAlt] = useState(initial.alt);
  const [error, setError] = useState<string | null>(null);
  const [altError, setAltError] = useState<string | undefined>();
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const dirty = photoId !== saved.photoId || alt !== saved.alt || (saved.version === null && !!photoId);
  useEffect(() => onDirty(initial.slot, dirty), [initial.slot, dirty, onDirty]);

  async function save(force = false) {
    if (!photoId) return setError('Elige una foto.');
    setSaving(true);
    setError(null);
    try {
      const r = await saveGallerySlotAction(initial.slot, { photoId, alt }, saved.version, force);
      if (r.ok) {
        setSaved({ photoId, alt: alt.trim(), version: r.data.version });
        setAlt(alt.trim());
        setConflict(false);
        toast.success('Guardado. Se verá en tu página cuando publiques.');
      } else if (r.code === 'conflict') setConflict(true);
      else if (r.field === 'alt') {
        setAltError(r.message);
        document.getElementById(`galeria-${initial.slot}-alt`)?.focus();
      } else setError(r.message);
    } catch {
      setError(`${SAVE_FAILED} ${NETWORK_ERROR}`);
    } finally {
      setSaving(false);
    }
  }

  async function loadLatest() {
    const r = await getGallerySlotAction(initial.slot);
    if (!r.ok || !r.data) return toast.error(r.ok ? 'No encontramos esa foto.' : r.message);
    setSaved({ photoId: r.data.photoId, alt: r.data.alt, version: r.data.version });
    setPhotoId(r.data.photoId);
    setPhotoUrl(r.data.photo?.small ?? null);
    onPhoto(r.data.photo?.small ?? null);
    setAlt(r.data.alt);
    setConflict(false);
  }

  return (
    <section aria-labelledby={`galeria-${initial.slot}-title`}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-6"
      >
        <h2 id={`galeria-${initial.slot}-title`} className="font-heading text-2xl">
          Foto {initial.slot}: {initial.label.toLowerCase()}
        </h2>
        <PhotoPicker
          purpose={initial.purpose}
          aspect={initial.shape === 'cuadrada' ? 1 : 3 / 4}
          label={initial.shape === 'cuadrada' ? 'Foto cuadrada' : 'Foto vertical'}
          currentUrl={photoUrl}
          onUploaded={(p) => {
            setPhotoId(p.id);
            setPhotoUrl(p.url);
            onPhoto(p.url);
          }}
        />
        <LimitedField
          id={`galeria-${initial.slot}-alt`}
          label="Describe la foto"
          max={TEXT_LIMITS.alt}
          value={alt}
          error={altError}
          onChange={(v) => {
            setAlt(v);
            setAltError(undefined);
          }}
          hint="No se ve en la página: la escucha quien usa un lector de pantalla. Ejemplo: Reformers frente a la ventana del estudio."
        />
        {photoId && !alt.trim() && <p className="font-medium text-primary">Falta describir esta foto. Puedes guardar así y agregarla después.</p>}
        {conflict && <ConflictNotice busy={saving} onReload={() => void loadLatest()} onForce={() => void save(true)} />}
        <FormError id={`galeria-${initial.slot}-error`} message={error} />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={!dirty || saving}>
            {saving ? 'Guardando…' : 'Guardar'}
          </Button>
          {dirty && !saving && <span className="text-base text-muted-foreground">Tienes cambios sin guardar.</span>}
        </div>
      </form>
    </section>
  );
}
```

- [ ] **Step 3: Revisar y probar a mano**

Run: `pnpm exec tsc --noEmit`, `pnpm lint`
Con `pnpm dev`: la vista previa muestra las 3 fotos de la web (después de `pnpm fotos:importar ../web`). Cambiar la foto 2: el recorte es cuadrado, la vista previa cambia, Guardar → "Guardado…". Borrar la descripción → aparece el aviso aparte y se puede guardar. Escribir más de 120 letras → el contador no deja.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "Pantalla Galería: cambiar las 3 fotos con recorte y descripción"
```

---

### Task 19: Usuarios: elegir la ficha de una coach

**Files:**
- Modify: `src/app/panel/usuarios/actions.ts`, `src/app/panel/usuarios/nueva/page.tsx`, `src/app/panel/usuarios/nueva/new-member-form.tsx`, `src/app/panel/usuarios/[id]/page.tsx`, `src/app/panel/usuarios/[id]/member-editor.tsx`

- [ ] **Step 1: Acción**

En `src/app/panel/usuarios/actions.ts` (ya importa `str`, `bool` y `obj` de `@/lib/action-input` desde la Task 13):

```ts
import { createMember, linkTeamMember, resendInvite, setMemberActive, updateMember, type MemberInput } from '@/lib/accounts/service';
import { strOrNull } from '@/lib/action-input';

export async function linkTeamMemberAction(id: string, teamMemberId: string | null): Promise<ActionResult<void>> {
  const r = await runAction((actor) => linkTeamMember(db, actor, str(id), strOrNull(teamMemberId)));
  if (r.ok) {
    refresh(id);
    revalidatePath('/panel/equipo', 'layout');
  }
  return r;
}
```

- [ ] **Step 2: Agregar persona**

`src/app/panel/usuarios/nueva/page.tsx`: cargar las fichas libres y pasarlas al formulario.

```tsx
import { listLinkableTeamMembers } from '@/lib/accounts/service';
// …
  const [templates, teamOptions] = await Promise.all([getAllRoleTemplates(db), listLinkableTeamMembers(db)]);
// …
      <NewMemberForm templates={templates} catalog={PERMISSION_OPTIONS} teamOptions={teamOptions} />
```

En `new-member-form.tsx`:

1. Props: agregar `teamOptions: { id: string; name: string }[]`.
2. Estado: `const [teamMemberId, setTeamMemberId] = useState('');` y `errors` admite `team?: string`.
3. En `createMemberAction(...)` mandar `teamMemberId: role === 'coach' && teamMemberId ? teamMemberId : null`.
4. Si `r.field === 'teamMemberId'`: `setErrors({ team: r.message })` y enfocar `document.getElementById('team-member')`.
5. Después del `fieldset` de Rol, cuando `role === 'coach'`:

```tsx
      {role === 'coach' && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="team-member">¿Cuál es su ficha en el equipo?</Label>
          <p id="team-member-hint" className="-mt-1 text-base text-muted-foreground">Así podrá proponer cambios a su bio y su foto.</p>
          <select
            id="team-member"
            value={teamMemberId}
            onChange={(e) => setTeamMemberId(e.target.value)}
            aria-describedby={errors.team ? 'team-member-hint team-member-error' : 'team-member-hint'}
            aria-invalid={errors.team ? true : undefined}
            className="h-12 w-full rounded-lg border border-input bg-card px-3 text-base focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <option value="">Todavía no tiene ficha</option>
            {teamOptions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          {errors.team && <p id="team-member-error" className="text-destructive">{errors.team}</p>}
        </div>
      )}
```

- [ ] **Step 3: Ficha de la persona**

`src/app/panel/usuarios/[id]/page.tsx`: cargar `listLinkableTeamMembers(db, id)` y pasar `team={{ linked: member.teamMember, options }}` a `MemberEditor`.

En `member-editor.tsx`:

1. Props: `team: { linked: { id: string; name: string } | null; options: { id: string; name: string }[] }`.
2. Estado: `const [teamChoice, setTeamChoice] = useState(team.linked?.id ?? '');` `const [savedTeam, setSavedTeam] = useState(team.linked?.id ?? '');` `const [savingTeam, setSavingTeam] = useState(false);`
3. Función:

```tsx
  async function saveTeam() {
    setSavingTeam(true);
    try {
      const r = await linkTeamMemberAction(member.id, teamChoice || null);
      if (r.ok) {
        setSavedTeam(teamChoice);
        toast.success('Guardado');
        router.refresh();
      } else toast.error(r.message);
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setSavingTeam(false);
    }
  }
```

4. Sección nueva, después del formulario de nombre y rol, visible si `role === 'coach' || team.linked`:

```tsx
      {(role === 'coach' || team.linked) && (
        <section aria-labelledby="team-title" className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6">
          <h2 id="team-title" className="font-heading text-2xl">Ficha en el equipo</h2>
          <Label htmlFor="team-member">¿Cuál es su ficha en el equipo?</Label>
          <select
            id="team-member"
            value={teamChoice}
            onChange={(e) => setTeamChoice(e.target.value)}
            className="h-12 w-full rounded-lg border border-input bg-card px-3 text-base focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <option value="">Todavía no tiene ficha</option>
            {team.options.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <Button variant="outline" className="self-start" onClick={() => void saveTeam()} disabled={savingTeam || teamChoice === savedTeam}>
            {savingTeam ? 'Guardando…' : 'Guardar ficha'}
          </Button>
        </section>
      )}
```

- [ ] **Step 4: Revisar y probar a mano**

Run: `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test`
Con `pnpm dev`: Agregar persona con rol Coach → aparece "¿Cuál es su ficha en el equipo?" con las 8 fichas → elegir Gaby → en su ficha de Usuarios dice Gaby, y en Equipo > Gaby dice "Ligada a la cuenta de…". Elegir una ficha ya ligada desde otra pestaña → "Esa ficha ya está ligada a otra persona." en el campo.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Usuarios: ligar a una coach con su ficha al agregarla o después"
```

---

### Task 20: "Ver como" (la dueña prueba los permisos de otra persona)

**Files:**
- Create: `src/lib/view-as.ts`, `src/app/panel/ver-como/actions.ts`
- Modify: `src/lib/session.ts`, `src/lib/action-result.ts`, `src/app/api/fotos/route.ts`, `src/app/panel/layout.tsx`, `src/components/shell/shell.tsx`, `src/app/panel/usuarios/[id]/member-editor.tsx`
- Test: `tests/view-as.test.ts`

Solo para mirar: la dueña ve el panel con los permisos y la ficha de otra persona. Nada se guarda en ese modo.

- [ ] **Step 1: Escribir la prueba que falla**

`tests/view-as.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { loadMember } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { resolveViewAs } from '@/lib/view-as';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('resolveViewAs', () => {
  it('quien maneja cuentas ve como otra persona activa', async () => {
    const duena = (await loadMember(db, (await makeMember(db)).id))!;
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
    const viewed = await resolveViewAs(db, duena, coach.id);
    expect(viewed).toMatchObject({ id: coach.id, name: 'Gaby' });
    expect([...viewed!.permissions].sort()).toEqual(['perfil.proponer']);
  });

  it('nadie más puede, ni como sí misma, ni con cuentas desactivadas', async () => {
    const duena = (await loadMember(db, (await makeMember(db)).id))!;
    const coach = (await loadMember(db, (await makeMember(db, { role: 'coach' })).id))!;
    const off = await makeMember(db, { active: false });
    expect(await resolveViewAs(db, coach, duena.id)).toBeNull();
    expect(await resolveViewAs(db, duena, duena.id)).toBeNull();
    expect(await resolveViewAs(db, duena, off.id)).toBeNull();
    expect(await resolveViewAs(db, duena, undefined)).toBeNull();
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `pnpm test tests/view-as.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`src/lib/view-as.ts`:

```ts
import type { Db } from '@/db';
import { loadMember, type Member } from '@/lib/member';

export const VIEW_AS_COOKIE = 'luma_ver_como';
export const VIEW_AS_BLOCKED = 'Estás usando "Ver como". Vuelve a tu cuenta para hacer cambios.';

/** La persona que se está viendo, o null si no aplica (sin permiso, ella misma, cuenta desactivada). */
export async function resolveViewAs(db: Db, real: Member, targetId: string | undefined): Promise<Member | null> {
  if (!targetId || targetId === real.id) return null;
  if (!real.permissions.has('cuentas.gestionar')) return null;
  return loadMember(db, targetId);
}
```

`src/lib/session.ts` queda:

```ts
import 'server-only';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { db } from '@/db';
import { auth } from '@/lib/auth';
import { loadMember, type Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { VIEW_AS_COOKIE, resolveViewAs } from '@/lib/view-as';

export type { Member };
export type PanelSession = { real: Member; viewed: Member | null };

/** La cuenta que entró (real) y, si usa "Ver como", la persona que está viendo. */
export const getPanelSession = cache(async (): Promise<PanelSession | null> => {
  // headers() primero: marca la página como dinámica antes de tocar Better Auth (así `next build` no la crea).
  const h = await headers();
  const s = await auth.api.getSession({ headers: h });
  if (!s) return null;
  const real = await loadMember(db, s.user.id);
  if (!real) return null;
  const viewed = await resolveViewAs(db, real, (await cookies()).get(VIEW_AS_COOKIE)?.value);
  return { real, viewed };
});

/** Lo que ve la pantalla: la persona vista con "Ver como", o la que entró. Nombre, rol y permisos salen de la base. */
export const getCurrentMember = cache(async (): Promise<Member | null> => {
  const s = await getPanelSession();
  return s ? (s.viewed ?? s.real) : null;
});

export async function requireMember(): Promise<Member> {
  const m = await getCurrentMember();
  if (!m) redirect('/entrar');
  return m;
}

export async function requirePanelSession(): Promise<PanelSession> {
  const s = await getPanelSession();
  if (!s) redirect('/entrar');
  return s;
}

export function can(member: Member, key: PermissionKey) {
  return member.permissions.has(key);
}
```

`src/lib/action-result.ts`: `runAction` usa a la persona real y no deja guardar en "Ver como":

```ts
import { requirePanelSession, type Member } from '@/lib/session';
import { VIEW_AS_BLOCKED } from '@/lib/view-as';
// …
export async function runAction<T>(fn: (actor: Member) => Promise<T>): Promise<ActionResult<T>> {
  // Fuera del try a propósito: redirect() lanza un error especial de Next que no se debe atrapar.
  const { real, viewed } = await requirePanelSession();
  if (viewed) return { ok: false, message: VIEW_AS_BLOCKED };
  try {
    return { ok: true, data: await fn(real) };
  } catch (err) {
    // … igual que antes
  }
}
```

`src/app/api/fotos/route.ts`: cambiar el inicio de `POST` por:

```ts
  const session = await getPanelSession();
  if (!session) return reply({ ok: false, message: 'Tu sesión terminó. Vuelve a entrar.' }, 401);
  if (session.viewed) return reply({ ok: false, message: VIEW_AS_BLOCKED }, 403);
  const member = session.real;
```

(importando `getPanelSession` de `@/lib/session` y `VIEW_AS_BLOCKED` de `@/lib/view-as`).

`src/app/panel/avisos/actions.ts`: en "Ver como" se pueden ver los avisos de la otra persona, pero no se marcan como leídos:

```ts
import { requirePanelSession } from '@/lib/session';

export async function openNotificationAction(id: string) {
  const { real, viewed } = await requirePanelSession();
  const href = typeof id === 'string' ? (viewed ? null : await markRead(db, real.id, id)) : null;
  revalidatePath('/panel', 'layout');
  redirect(href ?? '/panel/avisos');
}

export async function markAllReadAction() {
  const { real, viewed } = await requirePanelSession();
  if (viewed) return;
  await markAllRead(db, real.id);
  revalidatePath('/panel', 'layout');
}
```

`src/app/panel/ver-como/actions.ts`:

```ts
'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { logAudit } from '@/lib/audit';
import { requirePanelSession } from '@/lib/session';
import { VIEW_AS_COOKIE, resolveViewAs } from '@/lib/view-as';

export async function startViewAsAction(userId: string): Promise<ActionResult<void>> {
  const { real } = await requirePanelSession();
  const target = typeof userId === 'string' ? await resolveViewAs(db, real, userId) : null;
  if (!target) return { ok: false, message: 'No se puede ver el sistema como esta persona.' };
  (await cookies()).set(VIEW_AS_COOKIE, target.id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 2,
  });
  await logAudit(db, { actorId: real.id, action: 'cuenta.ver_como', entity: 'user', entityId: target.id, summary: `Vio el sistema como ${target.name}` });
  redirect('/panel');
}

export async function stopViewAsAction() {
  (await cookies()).delete(VIEW_AS_COOKIE);
  redirect('/panel/usuarios');
}
```

`src/app/panel/layout.tsx`: usar la sesión completa y pasar el aviso.

```tsx
import { Shell } from '@/components/shell/shell';
import { db } from '@/db';
import { countUnread } from '@/lib/notifications/service';
import { can, requirePanelSession } from '@/lib/session';
import { countPendingRequests } from '@/lib/team/requests';

// Los layouts no se vuelven a ejecutar al navegar entre páginas hermanas:
// por eso cada página también llama a requireMember(). No dependas solo de este.
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { real, viewed } = await requirePanelSession();
  const member = viewed ?? real;
  const [pending, unread] = await Promise.all([can(member, 'perfil.aprobar') ? countPendingRequests(db) : 0, countUnread(db, member.id)]);
  return (
    <Shell member={{ name: member.name, permissions: [...member.permissions] }} badges={{ '/panel/equipo': pending }} unread={unread} viewingAs={viewed ? viewed.name : null}>
      {children}
    </Shell>
  );
}
```

`src/components/shell/shell.tsx`: prop `viewingAs: string | null` y, como primer hijo del contenedor de la derecha (antes del `header` del teléfono):

```tsx
        {viewingAs && (
          <div role="status" className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 bg-foreground px-4 py-3 text-background md:px-10">
            <p>Estás viendo el sistema como {viewingAs}. En este modo no se guarda nada.</p>
            <form action={stopViewAsAction}>
              <button type="submit" className="min-h-12 rounded-full bg-background px-5 font-medium text-foreground">
                Volver a mi cuenta
              </button>
            </form>
          </div>
        )}
```

(importando `stopViewAsAction` de `@/app/panel/ver-como/actions`).

En `member-editor.tsx`, al final de la sección de desactivar (solo `!isSelf && active`):

```tsx
          <Button variant="ghost" className="self-start" onClick={() => void viewAs()}>
            Ver el sistema como {saved.name}
          </Button>
```

con:

```tsx
  async function viewAs() {
    try {
      const r = await startViewAsAction(member.id);
      if (r && !r.ok) toast.error(r.message); // si sale bien, la acción redirige a Inicio
    } catch (err) {
      if (isRedirectError(err)) throw err;
      toast.error(NETWORK_ERROR);
    }
  }
```

Revisar en Next 16 de dónde se importa `isRedirectError` (`next/dist/client/components/redirect-error`); si no se exporta, quitar el `try/catch` y dejar solo la llamada: la redirección de una server action la maneja Next en el cliente.

- [ ] **Step 4: Correr pruebas y probar a mano**

Run: `pnpm test`, `pnpm exec tsc --noEmit`, `pnpm lint`
Expected: PASS (las pruebas de 1A siguen verdes: `getCurrentMember` devuelve lo mismo sin la cookie).
Con `pnpm dev`, como la dueña: Usuarios → la coach → "Ver el sistema como …" → Inicio con la barra oscura, el menú de la coach (Mi perfil visible, Equipo con candado). En Mi perfil, "Enviar para revisión" → 'Estás usando "Ver como"…'. "Volver a mi cuenta" → regresa a Usuarios con el menú de la dueña.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Ver como: la dueña mira el sistema con los permisos de otra persona"
```

---

### Task 21: Pruebas en navegador del contenido

**Files:**
- Modify: `scripts/e2e-prepare.ts`, `playwright.config.ts`
- Create: `tests/e2e/contenido.spec.ts`

- [ ] **Step 1: Preparar la base de prueba**

En `scripts/e2e-prepare.ts`:

1. Al inicio de `main`, también borrar las fotos viejas: `rmSync('.fotos-e2e', { recursive: true, force: true });`
2. Importar `seedContent` (`../src/lib/content/seed`) y `teamMember` (de `../src/db/schema`).
3. Después de crear a las dos personas (guardar el `id` de la coach en una variable `coachId` dentro del `for`):

```ts
    await seedContent(db);
    // La coach de prueba es la ficha de Gaby: así puede proponer cambios.
    await db.update(teamMember).set({ userId: coachId }).where(eq(teamMember.name, 'Gaby'));

    // Foto de prueba para subir desde el navegador (no se guarda en git).
    const sharp = (await import('sharp')).default;
    mkdirSync('tests/e2e/fixtures', { recursive: true });
    await sharp({ create: { width: 1200, height: 1600, channels: 3, background: '#b2665a' } }).jpeg().toFile('tests/e2e/fixtures/foto-vertical.jpg');
```

(`mkdirSync` se importa de `node:fs` junto con `rmSync`.)

En `playwright.config.ts`, `webServer.env` agrega `PHOTO_DIR: '.fotos-e2e'`.

- [ ] **Step 2: Escribir las pruebas**

`tests/e2e/contenido.spec.ts`:

```ts
import { expect, test } from '@playwright/test';

const DUENA = 'tests/e2e/.auth/duena.json';
const COACH = 'tests/e2e/.auth/coach.json';

// Estas pruebas cambian datos que comparten los dos proyectos (computadora y teléfono): se corren en uno.
function soloComputadora() {
  test.skip(test.info().project.name !== 'computadora', 'Cambia datos compartidos: solo en computadora.');
}

test.describe('con la dueña', () => {
  test.use({ storageState: DUENA });

  test('cambia el teléfono del estudio', async ({ page }) => {
    soloComputadora();
    await page.goto('/panel/estudio');
    const contacto = page.getByRole('region', { name: 'Contacto' });
    await contacto.getByLabel('Teléfono').fill('+52 998 000 1111');
    await contacto.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('region', { name: 'Contacto' }).getByLabel('Teléfono')).toHaveValue('+52 998 000 1111');
  });

  test('sube y recorta una foto de la galería', async ({ page }) => {
    soloComputadora();
    await page.goto('/panel/galeria');
    const slot = page.getByRole('region', { name: /^Foto 3/ });
    await slot.locator('input[type=file]').setInputFiles('tests/e2e/fixtures/foto-vertical.jpg');
    await slot.getByRole('button', { name: 'Usar esta foto' }).click();
    await expect(slot.getByRole('button', { name: 'Cambiar foto' })).toBeVisible();
    await slot.getByLabel('Describe la foto').fill('Foto de prueba del estudio');
    await slot.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Guardado. Se verá en tu página cuando publiques.')).toBeVisible();
    await page.reload();
    const again = page.getByRole('region', { name: /^Foto 3/ });
    await expect(again.getByLabel('Describe la foto')).toHaveValue('Foto de prueba del estudio');
    await expect(again.locator('img').first()).toHaveAttribute('src', /^\/fotos\/[0-9a-f-]{36}-sm\.webp$/);
  });

  test('ve el sistema como la coach, sin poder guardar', async ({ page }) => {
    soloComputadora();
    await page.goto('/panel/usuarios');
    await page.getByRole('link', { name: /Coach Prueba/ }).click();
    await page.getByRole('button', { name: 'Ver el sistema como Coach Prueba' }).click();
    await expect(page.getByText('Estás viendo el sistema como Coach Prueba')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Menú principal' }).getByRole('link', { name: 'Mi perfil' })).toBeVisible();
    await page.goto('/panel/mi-perfil');
    await page.getByLabel('Bio', { exact: true }).fill('Esto no se debe guardar.');
    await page.getByRole('button', { name: 'Enviar para revisión' }).click();
    await expect(page.getByText('Estás usando "Ver como"')).toBeVisible();
    await page.getByRole('button', { name: 'Volver a mi cuenta' }).click();
    await expect(page).toHaveURL(/\/panel\/usuarios/);
  });
});

test('la coach propone un cambio y la dueña lo aprueba', async ({ browser }) => {
  soloComputadora();
  const baseURL = test.info().project.use.baseURL ?? 'http://localhost:3100';
  const coach = await (await browser.newContext({ storageState: COACH, baseURL })).newPage();
  await coach.goto('/panel/mi-perfil');
  await coach.getByLabel('Bio', { exact: true }).fill('Bio de prueba desde el navegador.');
  await coach.getByRole('button', { name: 'Enviar para revisión' }).click();
  await expect(coach.getByText('En revisión')).toBeVisible();

  const duena = await (await browser.newContext({ storageState: DUENA, baseURL })).newPage();
  await duena.goto('/panel');
  // El aviso llega a la campanita de la dueña, dentro del panel.
  // getByRole ignora lo oculto: en computadora solo cuenta la campanita del menú lateral.
  await duena.getByRole('link', { name: 'Avisos, 1 sin leer' }).click();
  await duena.getByRole('button', { name: /Gaby pidió cambiar la bio/ }).click();
  await expect(duena).toHaveURL(/\/panel\/equipo\/solicitudes\//);
  await expect(duena.getByLabel('Puedes ajustar el texto antes de aprobar')).toHaveValue('Bio de prueba desde el navegador.');
  await duena.getByRole('button', { name: 'Aprobar' }).click();
  await expect(duena).toHaveURL(/\/panel\/equipo$/);
  await expect(duena.getByRole('link', { name: 'Avisos, ninguno nuevo' })).toBeVisible();

  // La respuesta le llega como aviso a la coach.
  await coach.goto('/panel/avisos');
  await expect(coach.getByText('Aprobaron tu cambio de la bio. Se verá en la página cuando se publique.')).toBeVisible();
  await coach.goto('/panel/mi-perfil');
  await expect(coach.getByText('Aprobado. Se verá en la página cuando se publique.')).toBeVisible();
});

test.describe('con la coach', () => {
  test.use({ storageState: COACH });

  test('la bio no pasa de 180 letras', async ({ page }) => {
    await page.goto('/panel/mi-perfil');
    const bio = page.getByLabel('Bio', { exact: true });
    await bio.fill('');
    await bio.pressSequentially('x'.repeat(185));
    await expect(bio).toHaveValue('x'.repeat(180));
    await expect(page.getByText('180 de 180')).toBeVisible();
  });

  test('en el teléfono llega a Mi perfil desde la barra', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Solo en teléfono.');
    await page.goto('/panel');
    await page.getByRole('navigation', { name: 'Menú inferior' }).getByRole('link', { name: 'Mi perfil' }).click();
    await expect(page.getByRole('heading', { name: 'Mi perfil', level: 1 })).toBeVisible();
  });

  test('no entra a los datos del estudio', async ({ page }) => {
    await page.goto('/panel/estudio');
    await expect(page.getByRole('heading', { name: 'No tienes acceso a esta sección' })).toBeVisible();
  });
});
```

- [ ] **Step 3: Correr todas las pruebas en navegador**

Run: `pnpm test:e2e`
Expected: todas pasan; las que dicen "solo en computadora" o "solo en teléfono" aparecen como saltadas en el otro proyecto. Si una falla, abrir el reporte (`pnpm exec playwright show-report`) y corregir la causa, no la prueba (salvo nombres de botones que hayan cambiado a propósito).

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "Pruebas en navegador: datos del estudio, galería, solicitudes con avisos y Ver como"
```

---

### Task 22: README, pendientes para 1C y verificación final

**Files:**
- Modify: `README.md`, `docs/superpowers/plans/2026-11-17-nucleo-1b-contenido.md` (este plan: marcar 1B como hecho y anotar pendientes)

- [ ] **Step 1: README**

En `README.md`, en "Correr en local", después de `pnpm db:seed`, agregar:

```
pnpm fotos:importar ../web   # una vez: trae las fotos que hoy usa la web
```

y una sección nueva:

```markdown
## Fotos

- Se guardan ya recortadas, en versión chica (960 px) y grande (2048 px), en WebP y sin datos de la cámara.
- En local van a la carpeta `.fotos/` y se ven en `/fotos/<archivo>`. En producción van a Cloudflare R2 (`PHOTO_STORAGE=r2` y las variables `R2_*` de `.env.example`).
- Se aceptan JPG, PNG y WebP de hasta 15 MB.

## Límites de texto

Viven en `src/lib/content/limits.ts`. Salen del diseño de la web: si cambia el diseño, se cambia el número ahí y nada más.
```

En la tabla o lista de "Permisos" del README, agregar que:
- Datos del estudio es solo de las dueñas (recepción y coaches ya no lo traen en su plantilla).
- Equipo lo abre quien edita el equipo o aprueba solicitudes.
- "Ver como" solo lo usa quien maneja cuentas y no guarda nada.
- Los avisos (campanita) los tiene todo el equipo; las solicitudes de las coaches llegan ahí, no por correo.

- [ ] **Step 2: Pendientes para 1C**

Al final de este plan, en "Qué queda para 1C", dejar anotado lo que salga al ejecutar 1B, más:

- Fotos que se subieron y no se usaron (se eligió y no se guardó): limpiarlas de vez en cuando.
- Crear el bucket de R2 con dominio público (`R2_PUBLIC_URL`) y probar `r2Storage` de verdad.
- Punto de partida de "cambios sin publicar": las filas de bitácora de la carga inicial (`contenido.cargar` y `contenido.importar_foto`) no deben contar como cambios sin publicar en la primera publicación.
- "Mi perfil" muestra la ficha guardada; cuando exista Publicar, mostrar aparte lo publicado.
- Los dos espacios "cuadrados" de la galería en la web hoy se ven más anchos que altos en computadora (`object-cover`): revisar al conectar la web.
- El color de fondo de cada tarjeta del equipo en la web (`color`) no se guarda en el sistema: la web lo puede alternar por posición.
- Correr las pruebas y las migraciones 0000 a 0005 contra un Postgres de verdad en CI, con pruebas de transacciones al mismo tiempo (bloqueos y choques de versión).
- `DATABASE_URL` de Railway: `sslmode` y tamaño del pool de conexiones.
- Unificar las fechas de las tablas de 1A a `timestamp with time zone`.

- [ ] **Step 3: Verificación completa**

Run, en orden:

```bash
pnpm lint
pnpm exec tsc --noEmit
pnpm test
pnpm test:e2e
pnpm build
git log --format=%B main..HEAD | grep -ci claude
```

Expected: lint, tipos y pruebas en verde; `build` termina sin errores; el último comando da `0`.

Prueba a mano final, en el teléfono (o la vista de teléfono del navegador, 375 px) y en computadora, como la dueña: cambiar el teléfono, la foto de una coach y una foto de la galería, revisar que la vista previa coincida con la web, y aprobar una solicitud de la coach. Todo sin texto técnico en pantalla.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "README y pendientes del plan 1B"
```

---

## Qué queda para 1C

- Cambios sin publicar y su resumen en palabras simples: sale de la bitácora (entidades `estudio`, `equipo` y `galeria` desde la última publicación). Las frases ya se guardan listas ("Cambió el teléfono del estudio", "Cambió la foto de Gaby").
- `/api/public/site` con `readAllSettings`, `listTeam` (solo `visible`) y `listGallery`, más los límites de `TEXT_LIMITS` para que la web no se rompa.
- Botón Publicar y su flujo; la web de Astro lee el endpoint con copia guardada.
- Railway, R2 real, correo real, dominio, y los pendientes de 1A (sección "Pendientes que salieron al ejecutar 1A" del plan 1A).

### Pendientes que salieron al ejecutar 1B

Fotos y R2:

- Fotos huérfanas (se subieron y nunca se guardaron, o se reemplazaron): limpiar de vez en cuando las filas de `photo` que nada usa, y borrar sus archivos del almacén junto con la fila. Cuentan como usadas las fotos de `profile_change_request`, tanto de solicitudes abiertas como del historial.
- Límite de subidas o cuota en `/api/fotos` (por persona y por tiempo).
- Crear el bucket de R2 con dominio público (`R2_PUBLIC_URL`) y probar `r2Storage` de verdad, incluido `requestChecksumCalculation` y `responseChecksumValidation` en `'WHEN_REQUIRED'` en el `S3Client` si el bucket real se queja de las sumas de verificación.
- Railway: confirmar que el encabezado `Content-Length` llega hasta `/api/fotos`; si el proxy lo quita, la revisión del 411 rechaza todas las subidas.

Web:

- "Mi perfil" muestra la ficha guardada; cuando exista Publicar, mostrar aparte lo publicado.
- Los dos espacios "cuadrados" de la galería en la web hoy se ven más anchos que altos en computadora (`object-cover`): revisar al conectar la web.
- El color de fondo de cada tarjeta del equipo en la web (`color`) no se guarda en el sistema: la web lo puede alternar por posición.

Permisos:

- Cerrar u ocultar los avisos de aprobación de quien pierde `perfil.aprobar`. Al aprobar, revisar también que la coach todavía tenga `perfil.proponer`.
- La guardia de escritura (`tests/write-guard.test.ts`) solo atrapa archivos que leen la sesión. Pensar en exigir que toda acción exportada de un archivo `'use server'` pase por `runAction` o `runReadAction`.
- `syncCatalog` (de 1A) vuelve a llenar en cada despliegue la plantilla de un rol que la dueña dejó vacía (solo recepción, que ya viene en `[]`, se salva). Corregir para que una plantilla vaciada a propósito se quede vacía.

Base de datos:

- Unificar las fechas de las tablas de 1A (todavía `timestamp` sin zona horaria) a `timestamp with time zone`.
- Índices: `notification (user_id, created_at)` y `profile_change_request (team_member_id)`.
- Restricciones `CHECK` para `team_member.kind`, el estado de la solicitud, `gallery_slot.slot` y `photo.purpose` (hoy solo las revisa el código).
- Los avisos nunca se borran: definir cuánto tiempo se guardan y limpiarlos.
- Si dos personas agregan a alguien al equipo en el mismo instante, pueden quedar con el mismo `sortOrder` (menor: el orden se arregla al mover a alguien).

Código:

- Sacar un hook compartido `useVersionedForm` (estudio, equipo, galería y mi perfil) para que las cuatro pantallas no se separen con el tiempo.

Textos:

- Una aprobación que no cambia nada igual le dice a la coach "Aprobaron tu cambio… se verá cuando se publique": suavizar el texto para ese caso.

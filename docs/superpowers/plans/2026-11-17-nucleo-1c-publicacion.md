# Núcleo 1C: publicación Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la dueña vea qué cambió desde la última publicación, lo revise con el antes y el ahora, regrese lo que no quiera (con Deshacer) y pulse Publicar para que la web de Astro se reconstruya con esos datos; si algo falla, sus cambios siguen guardados y puede reintentar. Todo probado en local, con un simulador en lugar de GitHub.

**Architecture:** Cada publicación congela una copia (`snapshot`) del contenido público en la tabla `publication`. "Sin publicar" es la diferencia entre lo que arma `buildPublicSite` hoy y la copia de la última publicación `lista` (`diffSite`, función pura). Publicar crea la fila `publicando`, dispara el workflow de `luma-web` con un disparador intercambiable (`simulado` o `github`) y el panel pregunta cada pocos segundos cómo va (`refreshPublication`). La puerta `/api/public/site` entrega siempre una copia congelada; la web la pide en cada build y, si no contesta, falla (build de publicación) o usa `src/data/sistema.json` (build de código).

**Tech Stack:** lo de 1A y 1B (Next.js 16, Drizzle, PGlite, Better Auth, zod 4, Vitest, Playwright, shadcn/Base UI, sonner, lucide). En la web: Astro 7, Vitest. Sin librerías nuevas.

Spec: `docs/superpowers/specs/2026-11-17-nucleo-1c-publicacion-design.md`. Spec madre: `docs/superpowers/specs/2026-11-15-nucleo-plataforma-design.md`. Planes anteriores: `2026-11-16-nucleo-1a-cimientos.md` y `2026-11-17-nucleo-1b-contenido.md`. Diseño aprobado: https://claude.ai/artifact/LWF6DG8SqP9c7jXWveKZKx (leerlo con la herramienta Artifact, acción `read`).

---

## Mapa del sub-proyecto 1

| Plan | Qué entrega | Estado |
| --- | --- | --- |
| 1A Cimientos | Proyecto, base, cuentas, permisos, armazón, Usuarios | hecho (main) |
| 1B Contenido | Ajustes, fotos, Equipo, solicitudes, avisos, Mi perfil, Galería, "Ver como" | hecho (main) |
| **1C Publicación** (este) | Copia publicada, cambios sin publicar con antes/ahora, Regresar y Deshacer, botón Publicar con simulador, `/api/public/site`, Mi perfil con lo publicado, la web lee el sistema, workflow de la web | por hacer |
| 1D Producción | Railway, R2 real, correo real, token de GitHub, endurecimiento pendiente de 1A y 1B | se escribe al terminar 1C |

## Reglas para quien ejecute

- **Comando de pnpm.** El Node global (22.12) no se toca. En todo el plan, `pnpm …` significa:
  `npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm …`
- **Dos repos.** Las tareas 1 a 15 y 19 son del sistema: `C:\Users\OMARCHI\Documents\Developer\luma\reservas`, rama `nucleo-1c` creada desde `main`. Las tareas 16 a 18 son de la web: `C:\Users\OMARCHI\Documents\Developer\luma\web`, rama `publicacion-1c` creada desde `main`. Ninguna se sube a GitHub en este plan.
- **Commits.** Ningún commit lleva `Co-Authored-By: Claude` ni "Generated with Claude Code". Antes de cualquier push: `git log --format=%B | grep -ci claude` debe dar `0`.
- **Textos en pantalla:** español sencillo, sin jerga, para personas de 20 a 60 años. Letra base 18 px, áreas táctiles de 48 px (`min-h-12`), etiquetas visibles, errores que dicen qué hacer.
- **PGlite:** una carpeta la abre un proceso a la vez. Para `db:migrate`, `db:seed` o los scripts, detén antes `pnpm dev`.
- **Versiones de librerías:** si una función no existe con el nombre que usa el plan, revisa los tipos instalados (`node_modules/<paquete>`), ajusta y anótalo en el commit. No inventes.
- **Patrones que se reusan:** `runAction`/`runReadAction` (`src/lib/action-result.ts`), `UserFacingError`, `ConflictError`, `isUniqueViolation` (`src/lib/errors.ts`), `assertCan` y `Actor` (`src/lib/permissions/service.ts`), `logAudit`, `parseInput` (`src/lib/validation.ts`), `formatWhen` (`src/lib/dates.ts`), `createTestDb`/`makeMember` (`tests/helpers/db.ts`), `memoryStorage` (`src/lib/photos/storage.ts`), `toast` de sonner, `NETWORK_ERROR` (`src/lib/messages.ts`), `visit`/`ready` (`tests/e2e/helpers.ts`).
- **Referencia visual:** el artifact aprobado (8 pantallas). Diferencia aceptada: en el teléfono la revisión es la página `/panel/publicar` (se abre desde la barra inferior), no una hoja encima de otra pantalla; en computadora sí es un panel lateral.

## Decisiones de este plan (no estaban cerradas en la spec)

- **Frases de los cambios.** Persona que aparece: "Ahora saldrá <nombre> en tu página" (cubre a la recién agregada y a la que se vuelve a mostrar); se regresa con "Quitar de la página". Persona que desaparece: "Ya no saldrá <nombre>". Al regresar, el aviso dice qué quedó: "El teléfono quedó como está en tu página." con **Deshacer** 8 segundos.
- **Regresar con choque.** La pantalla manda el renglón que vio (su `id` y una huella del "ahora"). Si ya no coincide, no se toca nada y sale "Alguien más cambió esto hace un momento. Ya ves lo nuevo." con la lista al día. No hay "Guardar lo mío" en la hoja: el renglón nuevo ya muestra lo último.
- **Quién y cuándo** de cada renglón sale de la última entrada de la bitácora de esa cosa desde la última publicación buena.
- **Resultado en computadora con el panel cerrado:** aviso de sonner ("¡Listo! Tu página ya está actualizada." o el error con **Reintentar**). En el teléfono, el error sale en una tarjeta flotante sobre la barra inferior.
- **Simulador:** `PUBLISH_PROVIDER=simulado` termina bien a los `PUBLISH_SIMULATED_SECONDS` (3 por defecto). Si el archivo `PUBLISH_SIMULATED_FILE` (`.publicar-simulado` por defecto) dice `falla`, la corrida termina mal; si dice `no-dispara`, el aviso a GitHub falla al momento. Así las pruebas en navegador prueban el error.
- **Horario en la web:** se muestra cada renglón como "<días>: <horas>" (pasa de "Lun - Sáb" a "Lunes a sábado"). El horario del JSON-LD de la web sigue en código (necesita horas de 24 h, no el texto libre).
- **Color de las tarjetas del equipo en la web:** se alterna por posición (arena, brisa, arcilla).

## Estructura de archivos

```
reservas/
  drizzle/0006_publicaciones.sql          tabla publication
  src/db/schema/publish.ts                tabla publication
  src/lib/publish/
    site.ts                               buildPublicSite y tipos de la copia
    diff.ts                               diffSite, missingAltSlots, tipos de los cambios
    startup.ts                            publicación de arranque
    providers.ts                          disparadores simulado y GitHub
    messages.ts                           textos y frases (sirve en el navegador)
    view-types.ts                         PublishView y ChangeView (sirve en el navegador)
    service.ts                            estado, publicar, poner al día, vista
    revert.ts                             regresar un cambio y deshacerlo
    public.ts                             lo que entrega la puerta pública
  src/lib/rate-limit.ts                   límite de consultas en memoria
  src/app/api/public/site/route.ts        la puerta pública
  src/app/api/publicacion/route.ts        estado para el panel (lo consulta el navegador)
  src/app/panel/publicar/actions.ts       publicar, regresar, deshacer
  src/app/panel/publicar/page.tsx         revisar y publicar (teléfono y enlace directo)
  src/components/publish/
    publish-provider.tsx                  estado compartido y consultas periódicas
    spinner.tsx                           rueda de "cargando"
    change-list.tsx                       renglones con antes y ahora
    publish-review.tsx                    lista, botón Publicar y resultados
    publish-drawer.tsx                    panel lateral de computadora
    publish-header.tsx                    cabecera de computadora
    publish-float.tsx                     tarjeta flotante del teléfono
    pending-card.tsx                      tarjeta oscura de Inicio
    unpublished-note.tsx                  aviso para quien no publica
  tests/publish-*.test.ts, tests/rate-limit.test.ts, tests/e2e/publicar.spec.ts
web/
  src/data/sistema.json                   copia guardada de los datos
  src/data/sistema.ts                     pedir y revisar los datos del sistema
  src/data/estudio.ts                     atajos para las páginas
  tests/sistema.test.ts
  .github/workflows/pages-deploy.yml      acepta la publicación y guarda la copia
```

---

### Task 1: Rama y tabla de publicaciones

**Files:**
- Create: `src/db/schema/publish.ts`, `drizzle/0006_publicaciones.sql` (lo genera drizzle-kit), `tests/publish-table.test.ts`
- Modify: `src/db/schema/index.ts`, `.gitignore`

- [ ] **Step 1: Rama**

```bash
git checkout main
git checkout -b nucleo-1c
```

- [ ] **Step 2: Prueba que falla**

`tests/publish-table.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { publication } from '@/db/schema';
import { isUniqueViolation } from '@/lib/errors';
import { createTestDb } from './helpers/db';

describe('tabla de publicaciones', () => {
  it('solo deja una publicación en curso a la vez', async () => {
    const db = await createTestDb();
    await db.insert(publication).values({ status: 'publicando', snapshot: {} });
    await expect(db.insert(publication).values({ status: 'publicando', snapshot: {} })).rejects.toSatisfy(isUniqueViolation);
    // Terminadas puede haber muchas.
    await db.insert(publication).values([{ status: 'lista', snapshot: {} }, { status: 'fallo', snapshot: {} }]);
  });

  it('rechaza un estado que no existe', async () => {
    const db = await createTestDb();
    await expect(db.insert(publication).values({ status: 'otra', snapshot: {} })).rejects.toThrow();
  });

  it('numera las publicaciones en orden', async () => {
    const db = await createTestDb();
    const [a] = await db.insert(publication).values({ status: 'lista', snapshot: {} }).returning();
    const [b] = await db.insert(publication).values({ status: 'lista', snapshot: {} }).returning();
    expect(b.numero).toBe(a.numero + 1);
  });
});
```

- [ ] **Step 3: Correrla y ver que falla**

Run: `pnpm test tests/publish-table.test.ts`
Expected: FAIL (`publication` no existe en `@/db/schema`).

- [ ] **Step 4: La tabla**

`src/db/schema/publish.ts`:

```ts
import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from './auth';

const ts = (name: string) => timestamp(name, { withTimezone: true });

/** Cada vez que se publica la página. `snapshot` es la copia de lo que sale en la web (ver src/lib/publish/site.ts). */
export const publication = pgTable(
  'publication',
  {
    numero: serial('numero').primaryKey(),
    /** 'publicando' | 'lista' | 'fallo' */
    status: text('status').notNull(),
    snapshot: jsonb('snapshot').notNull(),
    /** null = la publicación de arranque (la hace el sistema al sembrar). */
    requestedBy: text('requested_by').references(() => user.id, { onDelete: 'set null' }),
    startedAt: ts('started_at').notNull().defaultNow(),
    finishedAt: ts('finished_at'),
    /** Última vez que se le preguntó a GitHub cómo va; evita preguntar desde cada pantalla abierta. */
    checkedAt: ts('checked_at'),
    runId: text('run_id'),
    /** Para el desarrollador; nunca se muestra en pantalla. */
    errorDetail: text('error_detail'),
  },
  (t) => [
    uniqueIndex('publication_one_running').on(t.status).where(sql`${t.status} = 'publicando'`),
    index('publication_status_numero_idx').on(t.status, t.numero),
    check('publication_status_check', sql`${t.status} in ('publicando', 'lista', 'fallo')`),
  ],
);
```

En `src/db/schema/index.ts` agrega al final:

```ts
export * from './publish';
```

- [ ] **Step 5: Generar la migración**

Run: `pnpm db:generate --name publicaciones`
Expected: se crea `drizzle/0006_publicaciones.sql` con `CREATE TABLE "publication"`, el índice único parcial `publication_one_running`, el índice `publication_status_numero_idx` y el `CHECK`. Ábrelo y revisa que no toque otras tablas.

- [ ] **Step 6: Ignorar el archivo del simulador**

En `.gitignore` agrega:

```
# Simulador de publicar (lo escriben las pruebas en navegador)
.publicar-simulado*
```

- [ ] **Step 7: Correr la prueba**

Run: `pnpm test tests/publish-table.test.ts`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/db/schema/publish.ts src/db/schema/index.ts drizzle tests/publish-table.test.ts .gitignore
git commit -m "Tabla de publicaciones: una en curso a la vez y número en orden"
```

---

### Task 2: El contenido público (`buildPublicSite`)

**Files:**
- Create: `src/lib/publish/site.ts`, `tests/publish-site.test.ts`

- [ ] **Step 1: Prueba que falla**

`tests/publish-site.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { SEED_TEAM } from '@/lib/content/seed-data';
import { syncCatalog } from '@/lib/permissions/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { buildPublicSite } from '@/lib/publish/site';
import { setTeamMemberVisible } from '@/lib/team/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});

describe('buildPublicSite', () => {
  it('trae los datos del estudio, el equipo visible en su orden y los 3 espacios de la galería', async () => {
    const site = await buildPublicSite(db);
    expect(site.formato).toBe(1);
    expect(site.estudio.contacto.telefono).toBe('+52 998 407 8307');
    expect(site.estudio.horario.renglones[0]).toEqual({ dias: 'Lunes a sábado', horas: '6AM - 11AM · 5PM - 10PM' });
    expect(site.equipo.map((m) => m.name)).toEqual(SEED_TEAM.map((t) => t.name));
    expect(site.galeria.map((g) => [g.slot, g.alt, g.photo])).toEqual([
      [1, 'Arcos y diseño interior del estudio LÜMA', null],
      [2, 'Grupo de alumnas en el estudio LÜMA Pilates', null],
      [3, 'Reformers en el estudio LÜMA Pilates', null],
    ]);
  });

  it('no trae a quien está oculta ni datos privados', async () => {
    const duena = await makeMember(db);
    const [vero] = await db.select().from(teamMember).where(eq(teamMember.name, 'Vero'));
    await setTeamMemberVisible(db, duena, vero.id, false);
    const site = await buildPublicSite(db);
    expect(site.equipo.some((m) => m.name === 'Vero')).toBe(false);
    expect(Object.keys(site.equipo[0]).sort()).toEqual(['bio', 'certification', 'id', 'kind', 'name', 'photo', 'role']);
  });

  it('guarda la foto por su clave del almacén y sus medidas', async () => {
    const img = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'equipo', 'center', null);
    await db.update(teamMember).set({ photoId: p.id }).where(eq(teamMember.name, 'Gaby'));
    const gaby = (await buildPublicSite(db)).equipo.find((m) => m.name === 'Gaby')!;
    expect(gaby.photo).toEqual({ id: p.id, smallKey: `${p.id}-sm.webp`, largeKey: `${p.id}-lg.webp`, width: p.width, height: p.height });
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `pnpm test tests/publish-site.test.ts`
Expected: FAIL (no existe `@/lib/publish/site`).

- [ ] **Step 3: La función**

`src/lib/publish/site.ts`:

```ts
import { asc, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { gallerySlot, photo, teamMember } from '@/db/schema';
import { SEED_GALLERY, SEED_SETTINGS } from '@/lib/content/seed-data';
import { GALLERY_SLOTS } from '@/lib/gallery/service';
import { SETTING_KEYS, SETTING_SCHEMAS, type SettingKey, type SettingValue } from '@/lib/settings/schemas';
import { readAllSettings } from '@/lib/settings/service';
import type { TeamKind } from '@/lib/team/schemas';

/** Versión del formato de la copia y de la puerta pública. Si cambia, la web tiene que entender el nuevo. */
export const SITE_FORMAT = 1;

/** La foto se guarda por su clave en el almacén, no por su dirección: la dirección depende de dónde corre el sistema. */
export type SitePhoto = { id: string; smallKey: string; largeKey: string; width: number; height: number };
export type SiteMember = { id: string; name: string; role: string; certification: string; bio: string; kind: TeamKind; photo: SitePhoto | null };
export type SiteGallerySlot = { slot: number; alt: string; photo: SitePhoto | null };
export type SiteSnapshot = {
  formato: typeof SITE_FORMAT;
  estudio: { [K in SettingKey]: SettingValue<K> };
  equipo: SiteMember[];
  galeria: SiteGallerySlot[];
};

/**
 * Todo lo que sale en la página, tal como está guardado ahora. Solo lo público: nada de cuentas,
 * permisos, solicitudes ni fichas ocultas. Lo usan la copia de cada publicación, la comparación y Mi perfil.
 */
export async function buildPublicSite(db: DbOrTx): Promise<SiteSnapshot> {
  const settings = await readAllSettings(db);
  // Un grupo sin fila (no debería pasar después de sembrar) sale con lo que hoy muestra la web.
  const estudio = Object.fromEntries(
    SETTING_KEYS.map((k) => [k, settings[k]?.value ?? SETTING_SCHEMAS[k].parse(SEED_SETTINGS[k])]),
  ) as SiteSnapshot['estudio'];

  const members = await db.select().from(teamMember).where(eq(teamMember.visible, true)).orderBy(asc(teamMember.sortOrder), asc(teamMember.name));
  const slots = await db.select().from(gallerySlot);
  const ids = [...members.map((m) => m.photoId), ...slots.map((s) => s.photoId)].filter((v): v is string => !!v);
  const rows = ids.length ? await db.select().from(photo).where(inArray(photo.id, [...new Set(ids)])) : [];
  const photos = new Map(rows.map((p) => [p.id, { id: p.id, smallKey: p.smallKey, largeKey: p.largeKey, width: p.width, height: p.height }]));
  const photoOf = (id: string | null) => (id ? (photos.get(id) ?? null) : null);

  return {
    formato: SITE_FORMAT,
    estudio,
    equipo: members.map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      certification: m.certification,
      bio: m.bio,
      kind: m.kind as TeamKind,
      photo: photoOf(m.photoId),
    })),
    galeria: GALLERY_SLOTS.map((s) => {
      const row = slots.find((r) => r.slot === s.slot);
      return {
        slot: s.slot,
        // Igual que listGallery: sin fila todavía, el texto que hoy tiene la web.
        alt: row?.alt ?? SEED_GALLERY.find((g) => g.slot === s.slot)?.alt ?? '',
        photo: photoOf(row?.photoId ?? null),
      };
    }),
  };
}
```

- [ ] **Step 4: Correr la prueba**

Run: `pnpm test tests/publish-site.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/publish/site.ts tests/publish-site.test.ts
git commit -m "Contenido público: datos del estudio, equipo visible y galería en una copia"
```

---

### Task 3: La comparación (`diffSite`)

**Files:**
- Create: `src/lib/publish/diff.ts`, `tests/publish-diff.test.ts`

- [ ] **Step 1: Prueba que falla**

`tests/publish-diff.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { REMOVE_LABEL, REVERT_LABEL, diffSite, missingAltSlots } from '@/lib/publish/diff';
import type { SiteMember, SitePhoto, SiteSnapshot } from '@/lib/publish/site';

const foto = (id: string): SitePhoto => ({ id, smallKey: `${id}-sm.webp`, largeKey: `${id}-lg.webp`, width: 1536, height: 2048 });
const persona = (id: string, name: string, extra: Partial<SiteMember> = {}): SiteMember => ({
  id,
  name,
  role: 'Instructora',
  certification: 'Pilates Reformer',
  bio: 'Da clases con calma.',
  kind: 'instructora',
  photo: foto(`f-${id}`),
  ...extra,
});
function base(): SiteSnapshot {
  return {
    formato: 1,
    estudio: structuredClone(SEED_SETTINGS) as SiteSnapshot['estudio'],
    equipo: [persona('a', 'Gaby'), persona('b', 'Vero'), persona('c', 'Mary Tere')],
    galeria: [1, 2, 3].map((slot) => ({ slot, alt: `Foto ${slot}`, photo: foto(`g${slot}`) })),
  };
}

describe('diffSite', () => {
  it('sin cambios no hay nada que publicar', () => {
    expect(diffSite(base(), base())).toEqual([]);
  });

  it('un dato del estudio: un renglón con antes y ahora', () => {
    const now = base();
    now.estudio.contacto.telefono = '+52 998 407 8310';
    const [c, ...rest] = diffSite(base(), now);
    expect(rest).toEqual([]);
    expect(c).toMatchObject({
      id: 'estudio:contacto.telefono',
      target: { kind: 'setting', key: 'contacto', field: 'telefono' },
      summary: 'Cambió el teléfono del estudio',
      doneMessage: 'El teléfono quedó como está en tu página.',
      revertLabel: REVERT_LABEL,
      before: { type: 'text', text: '+52 998 407 8307' },
      after: { type: 'text', text: '+52 998 407 8310' },
      permission: 'estudio.editar',
      revertible: true,
    });
    expect(c.fingerprint).toBe(JSON.stringify(c.after));
  });

  it('el horario se muestra renglón por renglón', () => {
    const now = base();
    now.estudio.horario.renglones = [{ dias: 'Lunes a viernes', horas: '6AM - 10PM' }];
    const [c] = diffSite(base(), now);
    expect(c.after).toEqual({ type: 'list', items: ['Lunes a viernes: 6AM - 10PM'] });
    expect(c.summary).toBe('Cambió el horario de atención del estudio');
  });

  it('la foto y la bio de una persona son renglones distintos', () => {
    const now = base();
    now.equipo[0] = { ...now.equipo[0], photo: foto('nueva'), bio: 'Bio nueva.' };
    const changes = diffSite(base(), now);
    expect(changes.map((c) => [c.id, c.summary])).toEqual([
      ['equipo:a:bio', 'Cambió la bio de Gaby'],
      ['equipo:a:photo', 'Cambió la foto de Gaby'],
    ]);
    expect(changes[1].before).toEqual({ type: 'photo', photo: foto('f-a'), shape: 'retrato' });
    expect(changes[1].doneMessage).toBe('La foto de Gaby quedó como está en tu página.');
  });

  it('quien ya no sale y quien sale nueva', () => {
    const now = base();
    now.equipo = [now.equipo[0], now.equipo[2], persona('d', 'Sofía')];
    const changes = diffSite(base(), now);
    expect(changes.map((c) => [c.summary, c.revertLabel])).toEqual([
      ['Ahora saldrá Sofía en tu página', REMOVE_LABEL],
      ['Ya no saldrá Vero', REVERT_LABEL],
    ]);
    expect(changes[0].target).toEqual({ kind: 'visible', id: 'd' });
    expect(changes[0].doneMessage).toBe('Sofía ya no saldrá en tu página.');
    expect(changes[1].doneMessage).toBe('Vero vuelve a salir en tu página.');
  });

  it('el orden cuenta solo entre quienes estaban y siguen', () => {
    const now = base();
    now.equipo = [now.equipo[2], now.equipo[1], now.equipo[0]];
    const [c] = diffSite(base(), now);
    expect(c).toMatchObject({ id: 'equipo:orden', summary: 'Cambió el orden del equipo', before: { type: 'list', items: ['Gaby', 'Vero', 'Mary Tere'] }, after: { type: 'list', items: ['Mary Tere', 'Vero', 'Gaby'] } });
    // Ocultar a alguien no es cambiar el orden.
    const hidden = base();
    hidden.equipo = [hidden.equipo[0], hidden.equipo[2]];
    expect(diffSite(base(), hidden).map((x) => x.id)).toEqual(['equipo:b:visible']);
  });

  it('la galería: foto y descripción por separado', () => {
    const now = base();
    now.galeria[1] = { slot: 2, alt: 'Alumnas', photo: foto('nueva') };
    expect(diffSite(base(), now).map((c) => [c.id, c.summary, c.permission])).toEqual([
      ['galeria:2:photo', 'Cambió la foto 2 de la galería', 'galeria.editar'],
      ['galeria:2:alt', 'Cambió la descripción de la foto 2 de la galería', 'galeria.editar'],
    ]);
  });

  it('una foto de galería que no estaba publicada no se puede regresar', () => {
    const before = base();
    before.galeria[0] = { slot: 1, alt: 'Foto 1', photo: null };
    const [c] = diffSite(before, base());
    expect(c).toMatchObject({ id: 'galeria:1:photo', revertible: false });
  });

  it('cambiar algo y dejarlo como estaba no cuenta', () => {
    const now = base();
    now.estudio.contacto.telefono = '+52 998 000 0000';
    now.estudio.contacto.telefono = base().estudio.contacto.telefono;
    expect(diffSite(base(), now)).toEqual([]);
  });

  it('missingAltSlots: espacios con foto y sin descripción', () => {
    const now = base();
    now.galeria[2] = { ...now.galeria[2], alt: '  ' };
    expect(missingAltSlots(now)).toEqual([3]);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `pnpm test tests/publish-diff.test.ts`
Expected: FAIL (no existe `@/lib/publish/diff`).

- [ ] **Step 3: La comparación**

`src/lib/publish/diff.ts`:

```ts
import type { PermissionKey } from '@/lib/permissions/catalog';
import { SETTING_FIELD_LABELS, SETTING_KEYS, type SettingKey } from '@/lib/settings/schemas';
import { TEAM_FIELD_LABELS, TEAM_KIND_LABELS } from '@/lib/team/schemas';
import type { SiteMember, SitePhoto, SiteSnapshot } from './site';

export type MemberField = 'name' | 'role' | 'certification' | 'bio' | 'kind' | 'photo';
export const MEMBER_FIELDS: readonly MemberField[] = ['name', 'role', 'certification', 'bio', 'kind', 'photo'];

/** Qué cosa cambió, para poder regresarla. */
export type ChangeTarget =
  | { kind: 'setting'; key: SettingKey; field: string }
  | { kind: 'member'; id: string; field: MemberField }
  | { kind: 'visible'; id: string }
  | { kind: 'order' }
  | { kind: 'gallery'; slot: number; field: 'photo' | 'alt' };

/** Un lado del "antes y ahora". `P` es la foto: claves en el servidor, direcciones en la pantalla. */
export type ChangeSide<P = SitePhoto> =
  | { type: 'text'; text: string }
  | { type: 'photo'; photo: P | null; shape: 'retrato' | 'cuadrada' }
  | { type: 'list'; items: string[] }
  | { type: 'none' };

export type SiteChange = {
  id: string;
  target: ChangeTarget;
  /** "Cambió el teléfono del estudio". */
  summary: string;
  /** Lo que dice el aviso al regresarlo: "El teléfono quedó como está en tu página." */
  doneMessage: string;
  revertLabel: string;
  before: ChangeSide;
  after: ChangeSide;
  /** Permiso para regresarlo. */
  permission: PermissionKey;
  revertible: boolean;
  /** Huella del "ahora": al regresar, si ya no coincide, alguien más lo cambió. */
  fingerprint: string;
};

export const REVERT_LABEL = 'Regresar a como está en la página';
export const REMOVE_LABEL = 'Quitar de la página';

const SLOT_SHAPES: Record<number, 'retrato' | 'cuadrada'> = { 1: 'retrato', 2: 'cuadrada', 3: 'cuadrada' };
const EMPTY = 'Sin dato';
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const photoId = (p: SitePhoto | null | undefined) => p?.id ?? null;
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function changeId(t: ChangeTarget): string {
  switch (t.kind) {
    case 'setting':
      return `estudio:${t.key}.${t.field}`;
    case 'member':
      return `equipo:${t.id}:${t.field}`;
    case 'visible':
      return `equipo:${t.id}:visible`;
    case 'order':
      return 'equipo:orden';
    case 'gallery':
      return `galeria:${t.slot}:${t.field}`;
  }
}

function settingSide(key: SettingKey, value: unknown): ChangeSide {
  if (key === 'horario' && Array.isArray(value)) {
    return { type: 'list', items: (value as { dias: string; horas: string }[]).map((r) => `${r.dias}: ${r.horas}`) };
  }
  const text = typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value);
  return { type: 'text', text: text === '' ? EMPTY : text };
}

function memberSide(m: SiteMember, f: MemberField): ChangeSide {
  if (f === 'photo') return { type: 'photo', photo: m.photo, shape: 'retrato' };
  if (f === 'kind') return { type: 'text', text: TEAM_KIND_LABELS[m.kind] };
  return { type: 'text', text: m[f] === '' ? EMPTY : m[f] };
}

type Extra = { revertLabel?: string; revertible?: boolean };

function make(target: ChangeTarget, summary: string, doneMessage: string, before: ChangeSide, after: ChangeSide, permission: PermissionKey, extra: Extra = {}): SiteChange {
  return {
    id: changeId(target),
    target,
    summary,
    doneMessage,
    revertLabel: extra.revertLabel ?? REVERT_LABEL,
    before,
    after,
    permission,
    revertible: extra.revertible ?? true,
    fingerprint: JSON.stringify(after),
  };
}

/**
 * Lo que cambió entre la copia publicada y lo guardado hoy, en el orden de las pantallas:
 * estudio, equipo (campos, quién aparece, quién desaparece, orden) y galería.
 */
export function diffSite(published: SiteSnapshot, current: SiteSnapshot): SiteChange[] {
  const out: SiteChange[] = [];

  for (const key of SETTING_KEYS) {
    const labels = SETTING_FIELD_LABELS[key] as Record<string, string>;
    const a = (published.estudio?.[key] ?? {}) as Record<string, unknown>;
    const b = (current.estudio?.[key] ?? {}) as Record<string, unknown>;
    for (const field of Object.keys(labels)) {
      if (sameJson(a[field], b[field])) continue;
      out.push(
        make(
          { kind: 'setting', key, field },
          `Cambió ${labels[field]} del estudio`,
          `${capitalize(labels[field])} quedó como está en tu página.`,
          settingSide(key, a[field]),
          settingSide(key, b[field]),
          'estudio.editar',
        ),
      );
    }
  }

  const before = new Map(published.equipo.map((m) => [m.id, m]));
  const now = new Map(current.equipo.map((m) => [m.id, m]));
  for (const m of current.equipo) {
    const old = before.get(m.id);
    if (!old) {
      out.push(
        make({ kind: 'visible', id: m.id }, `Ahora saldrá ${m.name} en tu página`, `${m.name} ya no saldrá en tu página.`, { type: 'none' }, memberSide(m, 'photo'), 'equipo.editar', {
          revertLabel: REMOVE_LABEL,
        }),
      );
      continue;
    }
    for (const f of MEMBER_FIELDS) {
      const changed = f === 'photo' ? photoId(old.photo) !== photoId(m.photo) : old[f] !== m[f];
      if (!changed) continue;
      const label = f === 'photo' ? 'la foto' : TEAM_FIELD_LABELS[f];
      out.push(
        make({ kind: 'member', id: m.id, field: f }, `Cambió ${label} de ${old.name}`, `${capitalize(label)} de ${old.name} quedó como está en tu página.`, memberSide(old, f), memberSide(m, f), 'equipo.editar'),
      );
    }
  }
  for (const old of published.equipo) {
    if (now.has(old.id)) continue;
    out.push(make({ kind: 'visible', id: old.id }, `Ya no saldrá ${old.name}`, `${old.name} vuelve a salir en tu página.`, memberSide(old, 'photo'), { type: 'none' }, 'equipo.editar'));
  }
  const keptBefore = published.equipo.filter((m) => now.has(m.id));
  const keptNow = current.equipo.filter((m) => before.has(m.id));
  if (!sameJson(keptBefore.map((m) => m.id), keptNow.map((m) => m.id))) {
    out.push(
      make(
        { kind: 'order' },
        'Cambió el orden del equipo',
        'El orden del equipo quedó como está en tu página.',
        { type: 'list', items: keptBefore.map((m) => m.name) },
        { type: 'list', items: keptNow.map((m) => before.get(m.id)!.name) },
        'equipo.editar',
      ),
    );
  }

  for (const g of current.galeria) {
    const old = published.galeria.find((x) => x.slot === g.slot);
    const shape = SLOT_SHAPES[g.slot] ?? 'cuadrada';
    if (photoId(old?.photo) !== photoId(g.photo)) {
      out.push(
        make(
          { kind: 'gallery', slot: g.slot, field: 'photo' },
          `Cambió la foto ${g.slot} de la galería`,
          `La foto ${g.slot} de la galería quedó como está en tu página.`,
          { type: 'photo', photo: old?.photo ?? null, shape },
          { type: 'photo', photo: g.photo, shape },
          'galeria.editar',
          // Un espacio no se puede dejar sin foto: si no había foto publicada, no hay a dónde regresar.
          { revertible: !!old?.photo },
        ),
      );
    }
    if ((old?.alt ?? '') !== g.alt) {
      out.push(
        make(
          { kind: 'gallery', slot: g.slot, field: 'alt' },
          `Cambió la descripción de la foto ${g.slot} de la galería`,
          `La descripción de la foto ${g.slot} quedó como está en tu página.`,
          { type: 'text', text: old?.alt || 'Sin descripción' },
          { type: 'text', text: g.alt || 'Sin descripción' },
          'galeria.editar',
        ),
      );
    }
  }
  return out;
}

/** Espacios de la galería con foto y sin descripción: mientras haya, no se puede publicar. */
export function missingAltSlots(site: SiteSnapshot): number[] {
  return site.galeria.filter((g) => g.photo && g.alt.trim() === '').map((g) => g.slot);
}
```

- [ ] **Step 4: Correr la prueba**

Run: `pnpm test tests/publish-diff.test.ts`
Expected: PASS. Si la prueba del orden de la foto y la bio sale invertida, revisa que `MEMBER_FIELDS` siga el orden `name, role, certification, bio, kind, photo`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/publish/diff.ts tests/publish-diff.test.ts
git commit -m "Comparación: qué cambió desde la última publicación, con antes y ahora"
```

---

### Task 4: La publicación de arranque

**Files:**
- Create: `src/lib/publish/startup.ts`, `tests/publish-startup.test.ts`
- Modify: `src/lib/content/seed.ts`, `src/lib/content/import-photos.ts`, `scripts/e2e-prepare.ts`

- [ ] **Step 1: Prueba que falla**

`tests/publish-startup.test.ts`:

```ts
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { publication } from '@/db/schema';
import { importWebPhotos } from '@/lib/content/import-photos';
import { seedContent } from '@/lib/content/seed';
import { syncCatalog } from '@/lib/permissions/service';
import { memoryStorage } from '@/lib/photos/storage';
import { diffSite } from '@/lib/publish/diff';
import { buildPublicSite, type SiteSnapshot } from '@/lib/publish/site';
import { refreshStartupPublication } from '@/lib/publish/startup';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

async function only() {
  const rows = await db.select().from(publication);
  expect(rows).toHaveLength(1);
  return rows[0];
}

describe('publicación de arranque', () => {
  it('al sembrar se crea la número 1, lista, con lo que hoy muestra la web', async () => {
    await seedContent(db);
    const p = await only();
    expect(p).toMatchObject({ status: 'lista', requestedBy: null });
    expect(p.finishedAt).not.toBeNull();
    expect(diffSite(p.snapshot as SiteSnapshot, await buildPublicSite(db))).toEqual([]);
  });

  it('sembrar otra vez no crea otra', async () => {
    await seedContent(db);
    await seedContent(db);
    await only();
  });

  it('las fotos que se traen de la web no cuentan como cambios', async () => {
    await seedContent(db);
    const img = await sharp({ create: { width: 1600, height: 1600, channels: 3, background: '#ddd' } }).jpeg().toBuffer();
    await importWebPhotos(db, memoryStorage(), async () => img);
    const p = await only();
    const snap = p.snapshot as SiteSnapshot;
    expect(snap.equipo.every((m) => m.photo)).toBe(true);
    expect(diffSite(snap, await buildPublicSite(db))).toEqual([]);
  });

  it('cuando ya publicó una dueña, la copia de arranque no se toca', async () => {
    await seedContent(db);
    const duena = await makeMember(db);
    await db.insert(publication).values({ status: 'lista', snapshot: {}, requestedBy: duena.id });
    expect(await refreshStartupPublication(db)).toBe(false);
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `pnpm test tests/publish-startup.test.ts`
Expected: FAIL (no existe `@/lib/publish/startup`).

- [ ] **Step 3: El módulo**

`src/lib/publish/startup.ts`:

```ts
import { count, eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { publication } from '@/db/schema';
import { buildPublicSite } from './site';

/**
 * Si todavía no hay ninguna publicación, crea la de arranque (número 1, lista) con lo que hay guardado.
 * Se corre al sembrar: lo sembrado es lo que hoy muestra la web, así que no cuenta como cambio.
 */
export async function ensureStartupPublication(db: DbOrTx): Promise<boolean> {
  const [{ n }] = await db.select({ n: count() }).from(publication);
  if (n > 0) return false;
  await db.insert(publication).values({ status: 'lista', snapshot: await buildPublicSite(db), finishedAt: new Date() });
  return true;
}

/**
 * Mientras la única publicación sea la de arranque, la pone al día con lo guardado.
 * Lo usan el script que trae las fotos de la web y la preparación de las pruebas en navegador.
 */
export async function refreshStartupPublication(db: DbOrTx): Promise<boolean> {
  const rows = await db.select({ numero: publication.numero, requestedBy: publication.requestedBy, status: publication.status }).from(publication).limit(2);
  if (rows.length !== 1 || rows[0].requestedBy !== null || rows[0].status !== 'lista') return false;
  await db.update(publication).set({ snapshot: await buildPublicSite(db) }).where(eq(publication.numero, rows[0].numero));
  return true;
}
```

- [ ] **Step 4: Llamarlo al sembrar y al traer las fotos**

En `src/lib/content/seed.ts`:
- agrega `import { ensureStartupPublication } from '@/lib/publish/startup';`
- al final del callback de `db.transaction(async (tx) => { … })`, después del bloque del equipo, agrega:

```ts
    // Lo sembrado es lo que hoy muestra la web: queda como la publicación de arranque.
    await ensureStartupPublication(tx);
```

En `src/lib/content/import-photos.ts`:
- agrega `import { refreshStartupPublication } from '@/lib/publish/startup';`
- cambia el `return done;` final por:

```ts
  // Las fotos vienen de la web: si nadie ha publicado todavía, no cuentan como cambios.
  if (done.length > 0) await refreshStartupPublication(db);
  return done;
```

En `scripts/e2e-prepare.ts`:
- junto a los otros `await import(...)` agrega `const { refreshStartupPublication } = await import('../src/lib/publish/startup');`
- justo después de la línea `await db.update(teamMember).set({ userId: coachId, photoId: gabyPhoto.id }).where(eq(teamMember.name, 'Gaby'));` agrega:

```ts
    // La foto de Gaby es "la que ya está en la página": la publicación de arranque la incluye.
    await refreshStartupPublication(db);
```

- [ ] **Step 5: Correr las pruebas**

Run: `pnpm test tests/publish-startup.test.ts tests/seed.test.ts tests/import-photos.test.ts`
Expected: PASS. Si alguna prueba de `seed.test.ts` contaba filas de la base de forma general, ajusta solo esa expectativa.

- [ ] **Step 6: Commit**

```bash
git add src/lib/publish/startup.ts src/lib/content/seed.ts src/lib/content/import-photos.ts scripts/e2e-prepare.ts tests/publish-startup.test.ts
git commit -m "Publicación de arranque: lo sembrado y las fotos de la web no cuentan como cambios"
```

---

### Task 5: Los disparadores (simulado y GitHub)

**Files:**
- Create: `src/lib/publish/providers.ts`, `tests/publish-providers.test.ts`
- Modify: `src/lib/env-check.ts`, `tests/env-check.test.ts`, `.env.example`

- [ ] **Step 1: Prueba que falla**

`tests/publish-providers.test.ts`:

```ts
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { githubPublisher, publisherFromEnv, runName, simulatedPublisher } from '@/lib/publish/providers';

const cfg = { token: 'tok', repo: 'estudio/luma-web', workflow: 'pages-deploy.yml', branch: 'main' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const run = (over: Record<string, unknown> = {}) => ({ id: 99, display_title: runName(12), status: 'completed', conclusion: 'success', html_url: 'https://github.com/x/runs/99', ...over });
const ref = { numero: 12, startedAt: new Date('2026-11-18T10:00:00Z'), runId: null };

describe('githubPublisher', () => {
  it('pide el workflow con el número de publicación', async () => {
    const f = vi.fn(async () => new Response(null, { status: 204 }));
    await githubPublisher(cfg, f).dispatch(12);
    expect(f).toHaveBeenCalledWith('https://api.github.com/repos/estudio/luma-web/actions/workflows/pages-deploy.yml/dispatches', {
      method: 'POST',
      headers: expect.objectContaining({ Authorization: 'Bearer tok', Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }),
      body: JSON.stringify({ ref: 'main', inputs: { publicacion: '12' } }),
    });
  });

  it('si GitHub no acepta, falla con el detalle', async () => {
    const f = vi.fn(async () => new Response('Bad credentials', { status: 401 }));
    await expect(githubPublisher(cfg, f).dispatch(12)).rejects.toThrow('GitHub respondió 401');
  });

  it('encuentra la corrida por su nombre y dice cómo terminó', async () => {
    const f = vi.fn(async () => json({ workflow_runs: [run({ id: 1, display_title: 'Despliegue de main' }), run()] }));
    expect(await githubPublisher(cfg, f).check(ref)).toEqual({ state: 'done', ok: true, runId: '99', detail: expect.stringContaining('success') });
    const url = String((f.mock.calls[0] as unknown[])[0]);
    expect(url).toContain('/actions/workflows/pages-deploy.yml/runs?');
    expect(url).toContain('event=workflow_dispatch');
  });

  it('en curso, fallida y no encontrada', async () => {
    expect(await githubPublisher(cfg, async () => json({ workflow_runs: [run({ status: 'in_progress', conclusion: null })] })).check(ref)).toEqual({ state: 'running', runId: '99' });
    expect(await githubPublisher(cfg, async () => json({ workflow_runs: [run({ conclusion: 'failure' })] })).check(ref)).toMatchObject({ state: 'done', ok: false });
    expect(await githubPublisher(cfg, async () => json({ workflow_runs: [] })).check(ref)).toEqual({ state: 'not_found' });
  });

  it('con el número de corrida ya conocido, la consulta directo', async () => {
    const f = vi.fn(async () => json(run()));
    await githubPublisher(cfg, f).check({ ...ref, runId: '99' });
    expect((f.mock.calls[0] as unknown[])[0]).toBe('https://api.github.com/repos/estudio/luma-web/actions/runs/99');
  });
});

describe('simulatedPublisher', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'luma-sim-'));
  const file = path.join(dir, 'modo');

  it('termina bien después de los segundos indicados', async () => {
    const p = simulatedPublisher({ seconds: 3, file });
    await p.dispatch(5);
    const start = new Date('2026-11-18T10:00:00Z');
    expect(await p.check({ numero: 5, startedAt: start, runId: null }, new Date(start.getTime() + 1000))).toMatchObject({ state: 'running' });
    expect(await p.check({ numero: 5, startedAt: start, runId: null }, new Date(start.getTime() + 4000))).toMatchObject({ state: 'done', ok: true });
  });

  it('el archivo decide si falla la corrida o el aviso', async () => {
    const p = simulatedPublisher({ seconds: 0, file });
    writeFileSync(file, 'falla');
    expect(await p.check({ numero: 5, startedAt: new Date(0), runId: null }, new Date())).toMatchObject({ state: 'done', ok: false });
    writeFileSync(file, 'no-dispara');
    await expect(p.dispatch(5)).rejects.toThrow('Simulador');
  });
});

describe('publisherFromEnv', () => {
  it('en desarrollo, sin nada, usa el simulador', () => {
    expect(() => publisherFromEnv({ NODE_ENV: 'development' })).not.toThrow();
  });
  it('en producción hay que decirlo', () => {
    expect(() => publisherFromEnv({ NODE_ENV: 'production' })).toThrow('Falta PUBLISH_PROVIDER en producción');
    expect(() => publisherFromEnv({ NODE_ENV: 'production', PUBLISH_PROVIDER: 'simulado' })).not.toThrow();
  });
  it('GitHub necesita su token y el repo', () => {
    expect(() => publisherFromEnv({ PUBLISH_PROVIDER: 'github' })).toThrow('Faltan GITHUB_TOKEN_PUBLICAR o GITHUB_REPO');
    expect(() => publisherFromEnv({ PUBLISH_PROVIDER: 'github', GITHUB_TOKEN_PUBLICAR: 't', GITHUB_REPO: 'a/b' })).not.toThrow();
    expect(() => publisherFromEnv({ PUBLISH_PROVIDER: 'otro' })).toThrow('PUBLISH_PROVIDER no válido');
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `pnpm test tests/publish-providers.test.ts`
Expected: FAIL (no existe `@/lib/publish/providers`).

- [ ] **Step 3: Los disparadores**

`src/lib/publish/providers.ts`:

```ts
import { readFileSync } from 'node:fs';
import path from 'node:path';

/** Cómo va la corrida que reconstruye la web. */
export type RunCheck = { state: 'running'; runId?: string } | { state: 'done'; ok: boolean; runId?: string; detail: string } | { state: 'not_found' };
export type RunRef = { numero: number; startedAt: Date; runId: string | null };

/** Quien reconstruye la web. Intercambiable como el correo: GitHub de verdad o un simulador. */
export interface Publisher {
  dispatch(numero: number): Promise<void>;
  check(run: RunRef, now?: Date): Promise<RunCheck>;
}

/** El workflow de la web lleva este nombre (`run-name`); así se encuentra la corrida. */
export const runName = (numero: number) => `Publicación ${numero}`;

type GithubRun = { id: number; display_title: string; status: string; conclusion: string | null; html_url: string };

function fromRun(run: GithubRun): RunCheck {
  const runId = String(run.id);
  if (run.status !== 'completed') return { state: 'running', runId };
  return { state: 'done', ok: run.conclusion === 'success', runId, detail: `La corrida ${run.html_url} terminó con "${run.conclusion}"` };
}

export function githubPublisher(cfg: { token: string; repo: string; workflow: string; branch: string }, fetchImpl: typeof fetch = fetch): Publisher {
  const api = `https://api.github.com/repos/${cfg.repo}/actions`;
  const workflow = `${api}/workflows/${encodeURIComponent(cfg.workflow)}`;
  const headers = { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  async function get<T>(url: string): Promise<T> {
    const res = await fetchImpl(url, { headers });
    if (!res.ok) throw new Error(`GitHub respondió ${res.status} en ${url}: ${await res.text()}`);
    return (await res.json()) as T;
  }
  return {
    async dispatch(numero) {
      const res = await fetchImpl(`${workflow}/dispatches`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref: cfg.branch, inputs: { publicacion: String(numero) } }),
      });
      if (!res.ok) throw new Error(`GitHub respondió ${res.status} al pedir la publicación ${numero}: ${await res.text()}`);
    },
    async check(run) {
      if (run.runId) return fromRun(await get<GithubRun>(`${api}/runs/${run.runId}`));
      // Un margen hacia atrás por si los relojes no coinciden.
      const since = new Date(run.startedAt.getTime() - 2 * 60_000).toISOString();
      const q = new URLSearchParams({ event: 'workflow_dispatch', created: `>=${since}`, per_page: '30' });
      const data = await get<{ workflow_runs: GithubRun[] }>(`${workflow}/runs?${q}`);
      const found = data.workflow_runs.find((r) => r.display_title === runName(run.numero));
      return found ? fromRun(found) : { state: 'not_found' };
    },
  };
}

/**
 * Para local y pruebas: termina bien después de `seconds`. Si el archivo `file` dice "falla", la corrida
 * termina mal; si dice "no-dispara", el aviso falla al momento. Sin archivo, todo sale bien.
 */
export function simulatedPublisher(opts: { seconds: number; file: string }): Publisher {
  const mode = () => {
    try {
      return readFileSync(opts.file, 'utf8').trim();
    } catch {
      return 'ok';
    }
  };
  return {
    async dispatch(numero) {
      if (mode() === 'no-dispara') throw new Error(`Simulador: no se pudo pedir la publicación ${numero}`);
    },
    async check(run, now = new Date()) {
      const runId = `simulada-${run.numero}`;
      if (now.getTime() - run.startedAt.getTime() < opts.seconds * 1000) return { state: 'running', runId };
      const ok = mode() !== 'falla';
      return { state: 'done', ok, runId, detail: ok ? 'Simulador: la web quedó lista' : 'Simulador: la web no se pudo construir' };
    },
  };
}

export function publisherFromEnv(env: Record<string, string | undefined> = process.env): Publisher {
  const provider = env.PUBLISH_PROVIDER;
  if (provider === 'github') {
    const { GITHUB_TOKEN_PUBLICAR, GITHUB_REPO } = env;
    if (!GITHUB_TOKEN_PUBLICAR || !GITHUB_REPO) throw new Error('Faltan GITHUB_TOKEN_PUBLICAR o GITHUB_REPO para publicar con GitHub');
    return githubPublisher({ token: GITHUB_TOKEN_PUBLICAR, repo: GITHUB_REPO, workflow: env.GITHUB_WORKFLOW || 'pages-deploy.yml', branch: env.GITHUB_BRANCH || 'main' });
  }
  if (provider && provider !== 'simulado') throw new Error(`PUBLISH_PROVIDER no válido: "${provider}". Usa "github" o "simulado".`);
  if (!provider && env.NODE_ENV === 'production') throw new Error('Falta PUBLISH_PROVIDER en producción');
  const seconds = Number(env.PUBLISH_SIMULATED_SECONDS ?? 3);
  return simulatedPublisher({
    seconds: Number.isFinite(seconds) ? seconds : 3,
    file: path.resolve(/*turbopackIgnore: true*/ process.cwd(), env.PUBLISH_SIMULATED_FILE || '.publicar-simulado'),
  });
}

const globalForPublisher = globalThis as unknown as { __lumaPublisher?: Publisher };
export function getPublisher(): Publisher {
  return (globalForPublisher.__lumaPublisher ??= publisherFromEnv());
}
```

- [ ] **Step 4: Revisarlo al arrancar**

En `src/lib/env-check.ts`:
- agrega `import { publisherFromEnv } from '@/lib/publish/providers';`
- dentro de `checkEnv`, después de `driverFromEnv(env);`, agrega `publisherFromEnv(env);`

En `tests/env-check.test.ts`:
- agrega `PUBLISH_PROVIDER: 'simulado',` al objeto `prod`;
- agrega `['PUBLISH_PROVIDER', 'Falta PUBLISH_PROVIDER'],` a la lista de `it.each` de "en producción, sin %s no arranca".

En `.env.example` agrega al final:

```
# Publicar la página. "simulado" (local: termina solo a los pocos segundos) o "github" (lo conecta 1D).
PUBLISH_PROVIDER=simulado
# PUBLISH_SIMULATED_SECONDS=3
# PUBLISH_SIMULATED_FILE=.publicar-simulado   # si dice "falla" o "no-dispara", el simulador falla a propósito
# GITHUB_TOKEN_PUBLICAR=
# GITHUB_REPO=dueno/luma-web
# GITHUB_WORKFLOW=pages-deploy.yml
# GITHUB_BRANCH=main
```

- [ ] **Step 5: Correr las pruebas**

Run: `pnpm test tests/publish-providers.test.ts tests/env-check.test.ts` y `pnpm exec tsc --noEmit`
Expected: PASS y sin errores de tipos. Si `tsc` se queja de los `fetch` falsos, castéalos como en `tests/email.test.ts` (`as unknown as …`).

- [ ] **Step 6: Commit**

```bash
git add src/lib/publish/providers.ts src/lib/env-check.ts tests/publish-providers.test.ts tests/env-check.test.ts .env.example
git commit -m "Disparadores de publicar: GitHub y un simulador, revisados al arrancar"
```

---

### Task 6: El servicio de publicar

**Files:**
- Create: `src/lib/publish/messages.ts`, `src/lib/publish/view-types.ts`, `src/lib/publish/service.ts`, `tests/publish-service.test.ts`

- [ ] **Step 1: Textos y tipos que comparte la pantalla**

`src/lib/publish/messages.ts`:

```ts
// Sin dependencias del servidor: lo usan también los componentes del navegador.

export const PUBLISH_FAILED = 'No se pudo publicar. Tus cambios siguen guardados. Intenta de nuevo.';
export const ALREADY_PUBLISHING = 'Ya se está publicando. Cuando termine podrás publicar lo que falte.';
export const NOTHING_TO_PUBLISH = 'Tu página está al día. No hay nada nuevo por publicar.';
export const MISSING_ALT = 'Primero describe la foto que falta en la galería. Después podrás publicar.';
export const CHANGE_GONE = 'Alguien más cambió esto hace un momento. Ya ves lo nuevo.';
export const NOT_REVERTIBLE = 'Este cambio no se puede regresar desde aquí. Cámbialo desde su pantalla.';
export const PUBLISH_DONE = '¡Listo! Tu página ya está actualizada';

export const countText = (n: number) => (n === 1 ? '1 cambio sin publicar' : `${n} cambios sin publicar`);
export const publishButtonText = (n: number) => (n === 1 ? 'Publicar 1 cambio' : `Publicar ${n} cambios`);
export const reviewTitle = (n: number) => (n === 1 ? 'Vas a publicar 1 cambio' : `Vas a publicar ${n} cambios`);
```

`src/lib/publish/view-types.ts`:

```ts
import type { ChangeSide, ChangeTarget } from './diff';

export type PhotoUrls = { small: string; large: string };

/** Un renglón de "Vas a publicar", listo para la pantalla (fotos con dirección, no con clave). */
export type ChangeView = {
  id: string;
  target: ChangeTarget;
  summary: string;
  doneMessage: string;
  revertLabel: string;
  before: ChangeSide<PhotoUrls>;
  after: ChangeSide<PhotoUrls>;
  canRevert: boolean;
  fingerprint: string;
  who: string | null;
  when: string | null;
};

/** Lo que sabe el panel sobre la página publicada. */
export type PublishView = {
  canPublish: boolean;
  count: number;
  /** Vacía para quien no puede publicar: solo ve el número. */
  changes: ChangeView[];
  /** Espacios de la galería con foto y sin descripción. */
  missingAlt: number[];
  running: { numero: number } | null;
  lastDone: { numero: number; when: string; by: string | null } | null;
  /** La última publicación terminó mal (y es más nueva que la última buena). */
  lastFailed: { numero: number } | null;
};
```

- [ ] **Step 2: Prueba que falla**

`tests/publish-service.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { profileChangeRequest, publication, teamMember } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { saveGallerySlot } from '@/lib/gallery/service';
import { syncCatalog } from '@/lib/permissions/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { ALREADY_PUBLISHING, MISSING_ALT, NOTHING_TO_PUBLISH, PUBLISH_FAILED } from '@/lib/publish/messages';
import type { Publisher, RunCheck } from '@/lib/publish/providers';
import { CHECK_EVERY_MS, RUN_TIMEOUT_MS, getPublishView, refreshPublication, startPublication } from '@/lib/publish/service';
import type { SiteSnapshot } from '@/lib/publish/site';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { approveProfileChange, submitProfileChange } from '@/lib/team/requests';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});

function fake() {
  let next: RunCheck = { state: 'running', runId: 'r1' };
  let failDispatch = false;
  const publisher: Publisher = {
    dispatch: vi.fn(async () => {
      if (failDispatch) throw new Error('sin red');
    }),
    check: vi.fn(async () => next),
  };
  return { publisher, finish: (r: RunCheck) => (next = r), failDispatch: () => (failDispatch = true) };
}

async function cambiarTelefono(actor: Awaited<ReturnType<typeof makeMember>>, telefono: string) {
  const rec = (await getSetting(db, 'contacto'))!;
  await saveSetting(db, actor, 'contacto', { ...rec.value, telefono }, { expectedVersion: rec.version });
}
const row = async (numero: number) => (await db.select().from(publication).where(eq(publication.numero, numero)))[0];

describe('publicar', () => {
  it('recién sembrado: al día, con la publicación de arranque', async () => {
    const duena = await makeMember(db);
    const v = await getPublishView(db, duena, storage);
    expect(v).toMatchObject({ canPublish: true, count: 0, changes: [], running: null, lastFailed: null, lastDone: { numero: 1, by: null } });
  });

  it('cuenta los cambios y dice quién y cuándo', async () => {
    const duena = await makeMember(db, { name: 'Valeria' });
    await cambiarTelefono(duena, '+52 998 407 8310');
    const v = await getPublishView(db, duena, storage);
    expect(v.count).toBe(1);
    expect(v.changes[0]).toMatchObject({ summary: 'Cambió el teléfono del estudio', who: 'Valeria', canRevert: true });
    expect(v.changes[0].when).toMatch(/^hoy, \d\d:\d\d$/);
  });

  it('quien no publica solo ve el número', async () => {
    const duena = await makeMember(db);
    const otra = await makeMember(db, { permissions: ['estudio.ver', 'estudio.editar'] });
    await cambiarTelefono(duena, '+52 998 407 8310');
    expect(await getPublishView(db, otra, storage)).toMatchObject({ canPublish: false, count: 1, changes: [] });
  });

  it('publica una copia congelada y la da por buena cuando GitHub termina', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    const { numero } = await startPublication(db, duena, f.publisher);
    expect(numero).toBe(2);
    expect(f.publisher.dispatch).toHaveBeenCalledWith(2);
    // Lo que se guarde mientras tanto no entra en esta publicación.
    await cambiarTelefono(duena, '+52 998 407 8399');
    expect(((await row(2)).snapshot as SiteSnapshot).estudio.contacto.telefono).toBe('+52 998 407 8310');
    expect((await getPublishView(db, duena, storage)).running).toEqual({ numero: 2 });

    f.finish({ state: 'done', ok: true, runId: 'r1', detail: 'ok' });
    await refreshPublication(db, f.publisher);
    expect(await row(2)).toMatchObject({ status: 'lista', runId: 'r1' });
    const v = await getPublishView(db, duena, storage);
    expect(v).toMatchObject({ running: null, lastDone: { numero: 2 }, count: 1 });
    expect(v.changes[0].after).toEqual({ type: 'text', text: '+52 998 407 8399' });
  });

  it('si la corrida falla, los cambios siguen sin publicar', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await startPublication(db, duena, f.publisher);
    f.finish({ state: 'done', ok: false, detail: 'falló el build' });
    await refreshPublication(db, f.publisher);
    expect(await row(2)).toMatchObject({ status: 'fallo', errorDetail: 'falló el build' });
    expect(await getPublishView(db, duena, storage)).toMatchObject({ count: 1, running: null, lastFailed: { numero: 2 }, lastDone: { numero: 1 } });
  });

  it('si GitHub no acepta el aviso, falla al momento y no queda nada en curso', async () => {
    const duena = await makeMember(db);
    const f = fake();
    f.failDispatch();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await expect(startPublication(db, duena, f.publisher)).rejects.toThrow(PUBLISH_FAILED);
    expect(await row(2)).toMatchObject({ status: 'fallo', errorDetail: 'sin red' });
    expect((await getPublishView(db, duena, storage)).running).toBeNull();
  });

  it('15 minutos sin terminar cuenta como falla', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await startPublication(db, duena, f.publisher);
    f.finish({ state: 'not_found' });
    const started = (await row(2)).startedAt;
    await refreshPublication(db, f.publisher, new Date(started.getTime() + RUN_TIMEOUT_MS + 1000));
    expect((await row(2)).status).toBe('fallo');
  });

  it('no le pregunta a GitHub más de una vez cada pocos segundos', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await startPublication(db, duena, f.publisher);
    const t = new Date();
    await refreshPublication(db, f.publisher, t);
    await refreshPublication(db, f.publisher, new Date(t.getTime() + 1000));
    expect(f.publisher.check).toHaveBeenCalledTimes(1);
    await refreshPublication(db, f.publisher, new Date(t.getTime() + CHECK_EVERY_MS + 1000));
    expect(f.publisher.check).toHaveBeenCalledTimes(2);
  });

  it('una sola a la vez, también si se piden dos al mismo tiempo', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    const results = await Promise.allSettled([startPublication(db, duena, f.publisher), startPublication(db, duena, f.publisher)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    await expect(startPublication(db, duena, f.publisher)).rejects.toThrow(ALREADY_PUBLISHING);
  });

  it('revisa permiso, que haya cambios y que no falten descripciones', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach' });
    const f = fake();
    await expect(startPublication(db, duena, f.publisher)).rejects.toThrow(NOTHING_TO_PUBLISH);
    await cambiarTelefono(duena, '+52 998 407 8310');
    await expect(startPublication(db, coach, f.publisher)).rejects.toThrow('No tienes permiso');
    const img = await sharp({ create: { width: 1600, height: 1600, channels: 3, background: '#eee' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'galeria_cuadrada', 'center', null);
    await saveGallerySlot(db, duena, 2, { photoId: p.id, alt: '' }, { expectedVersion: null });
    await expect(startPublication(db, duena, f.publisher)).rejects.toThrow(MISSING_ALT);
    expect((await getPublishView(db, duena, storage)).missingAlt).toEqual([2]);
  });

  it('una solicitud aprobada no sale en la copia hasta que se publica', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach' });
    const [gaby] = await db.select().from(teamMember).where(eq(teamMember.name, 'Gaby'));
    await db.update(teamMember).set({ userId: coach.id }).where(eq(teamMember.id, gaby.id));
    await submitProfileChange(db, coach, { bio: 'Bio aprobada.', certification: null, photoId: null });
    const [req] = await db.select().from(profileChangeRequest);
    const [fresh] = await db.select().from(teamMember).where(eq(teamMember.id, gaby.id));
    await approveProfileChange(db, duena, req.id, {}, { seenUpdatedAt: req.updatedAt.toISOString(), seenMemberVersion: fresh.version });
    expect(((await row(1)).snapshot as SiteSnapshot).equipo.find((m) => m.id === gaby.id)!.bio).not.toBe('Bio aprobada.');
    const v = await getPublishView(db, duena, storage);
    expect(v.changes.map((c) => c.summary)).toEqual(['Cambió la bio de Gaby']);
  });
});
```

Si `approveProfileChange` o `submitProfileChange` piden la entrada con otros nombres de campo, cópialos de `tests/requests.test.ts`, que ya los usa.

- [ ] **Step 3: Correrla y ver que falla**

Run: `pnpm test tests/publish-service.test.ts`
Expected: FAIL (no existe `@/lib/publish/service`).

- [ ] **Step 4: El servicio**

`src/lib/publish/service.ts`:

```ts
import { and, desc, eq, gt, inArray, isNull, ne } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { auditLog, publication, user } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { formatWhen } from '@/lib/dates';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { assertCan, type Actor } from '@/lib/permissions/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { diffSite, missingAltSlots, type ChangeSide, type SiteChange } from './diff';
import { ALREADY_PUBLISHING, MISSING_ALT, NOTHING_TO_PUBLISH, PUBLISH_FAILED } from './messages';
import type { Publisher, RunCheck } from './providers';
import { buildPublicSite, type SiteSnapshot } from './site';
import type { ChangeView, PhotoUrls, PublishView } from './view-types';

export const RUN_TIMEOUT_MS = 15 * 60_000;
export const CHECK_EVERY_MS = 5_000;

type PublicationRow = typeof publication.$inferSelect;

export async function lastDone(db: DbOrTx): Promise<PublicationRow | undefined> {
  const [row] = await db.select().from(publication).where(eq(publication.status, 'lista')).orderBy(desc(publication.numero)).limit(1);
  return row;
}

async function running(db: DbOrTx): Promise<PublicationRow | undefined> {
  const [row] = await db.select().from(publication).where(eq(publication.status, 'publicando')).limit(1);
  return row;
}

async function latestFinished(db: DbOrTx): Promise<PublicationRow | undefined> {
  const [row] = await db.select().from(publication).where(ne(publication.status, 'publicando')).orderBy(desc(publication.numero)).limit(1);
  return row;
}

/** Sin ninguna publicación (no debería pasar después de sembrar), todo cuenta como cambio. */
const NOTHING_PUBLISHED = { formato: 1, estudio: {}, equipo: [], galeria: [] } as unknown as SiteSnapshot;

/** Lo publicado, lo guardado hoy y la diferencia entre los dos. */
export async function pendingChanges(db: DbOrTx) {
  const [done, current] = await Promise.all([lastDone(db), buildPublicSite(db)]);
  const published = (done?.snapshot as SiteSnapshot | undefined) ?? NOTHING_PUBLISHED;
  return { done, published, current, changes: diffSite(published, current) };
}

async function finish(db: DbOrTx, numero: number, ok: boolean, detail: string | null) {
  const updated = await db
    .update(publication)
    .set({ status: ok ? 'lista' : 'fallo', finishedAt: new Date(), errorDetail: ok ? null : detail })
    .where(and(eq(publication.numero, numero), eq(publication.status, 'publicando')))
    .returning({ numero: publication.numero });
  if (updated.length === 0) return;
  await logAudit(db, {
    actorId: null,
    action: ok ? 'web.publicada' : 'web.publicar_fallo',
    entity: 'publicacion',
    entityId: String(numero),
    summary: ok ? 'La página quedó publicada' : 'No se pudo publicar la página',
  });
}

/** Congela lo guardado, lo anota como "publicando" y le pide a GitHub que reconstruya la web. */
export async function startPublication(db: Db, actor: Actor, publisher: Publisher): Promise<{ numero: number }> {
  assertCan(actor, 'web.publicar');
  const { current, changes } = await pendingChanges(db);
  if (changes.length === 0) throw new UserFacingError(NOTHING_TO_PUBLISH);
  if (missingAltSlots(current).length > 0) throw new UserFacingError(MISSING_ALT);

  let numero: number;
  try {
    [{ numero }] = await db.insert(publication).values({ status: 'publicando', snapshot: current, requestedBy: actor.id }).returning({ numero: publication.numero });
  } catch (err) {
    if (isUniqueViolation(err)) throw new UserFacingError(ALREADY_PUBLISHING);
    throw err;
  }
  await logAudit(db, {
    actorId: actor.id,
    action: 'web.publicar',
    entity: 'publicacion',
    entityId: String(numero),
    summary: `Publicó la página (${changes.length === 1 ? '1 cambio' : `${changes.length} cambios`})`,
  });

  try {
    await publisher.dispatch(numero);
  } catch (err) {
    console.error(`[publicar] no se pudo pedir la publicación ${numero}`, err);
    await finish(db, numero, false, err instanceof Error ? err.message : String(err));
    throw new UserFacingError(PUBLISH_FAILED);
  }
  return { numero };
}

/**
 * Pone al día la publicación en curso: le pregunta a GitHub cómo va, como mucho una vez cada
 * CHECK_EVERY_MS aunque haya varias pantallas abiertas. Pasados 15 minutos sin terminar, cuenta como falla.
 */
export async function refreshPublication(db: Db, publisher: Publisher, now = new Date()) {
  const run = await running(db);
  if (!run) return;
  if (run.checkedAt && now.getTime() - run.checkedAt.getTime() < CHECK_EVERY_MS) return;
  // Se aparta antes de preguntar: si otra pantalla ya la apartó, esta no pregunta.
  const claimed = await db
    .update(publication)
    .set({ checkedAt: now })
    .where(and(eq(publication.numero, run.numero), eq(publication.status, 'publicando'), run.checkedAt ? eq(publication.checkedAt, run.checkedAt) : isNull(publication.checkedAt)))
    .returning({ numero: publication.numero });
  if (claimed.length === 0) return;

  let result: RunCheck;
  try {
    result = await publisher.check({ numero: run.numero, startedAt: run.startedAt, runId: run.runId }, now);
  } catch (err) {
    // No se pudo preguntar: se vuelve a intentar en la siguiente consulta, hasta el límite de tiempo.
    console.error(`[publicar] no se pudo saber cómo va la publicación ${run.numero}`, err);
    result = { state: 'not_found' };
  }
  if (result.state !== 'not_found' && result.runId && result.runId !== run.runId) {
    await db.update(publication).set({ runId: result.runId }).where(eq(publication.numero, run.numero));
  }
  if (result.state === 'done') return finish(db, run.numero, result.ok, result.detail);
  if (now.getTime() - run.startedAt.getTime() > RUN_TIMEOUT_MS) {
    return finish(db, run.numero, false, `Sin terminar después de 15 minutos (${result.state})`);
  }
}

/** Quién hizo y cuándo el último cambio de cada renglón desde `since`, según la bitácora. */
async function authorsFor(db: DbOrTx, changes: SiteChange[], since: Date | null) {
  const out = new Map<string, { name: string | null; at: Date }>();
  if (changes.length === 0) return out;
  const rows = await db
    .select({ entity: auditLog.entity, entityId: auditLog.entityId, action: auditLog.action, createdAt: auditLog.createdAt, name: user.name })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .where(and(inArray(auditLog.entity, ['estudio', 'equipo', 'galeria']), since ? gt(auditLog.createdAt, since) : undefined))
    .orderBy(desc(auditLog.createdAt));
  for (const c of changes) {
    const t = c.target;
    const hit = rows.find((r) => {
      if (t.kind === 'setting') return r.entity === 'estudio' && r.entityId === t.key;
      if (t.kind === 'order') return r.action === 'equipo.ordenar';
      if (t.kind === 'gallery') return r.entity === 'galeria' && r.entityId === String(t.slot);
      return r.entity === 'equipo' && r.entityId === t.id;
    });
    if (hit) out.set(c.id, { name: hit.name, at: hit.createdAt });
  }
  return out;
}

function sideView(s: ChangeSide, storage: Pick<PhotoStorage, 'url'>): ChangeSide<PhotoUrls> {
  if (s.type !== 'photo') return s;
  return { ...s, photo: s.photo ? { small: storage.url(s.photo.smallKey), large: storage.url(s.photo.largeKey) } : null };
}

async function userName(db: DbOrTx, id: string | null) {
  if (!id) return null;
  const [row] = await db.select({ name: user.name }).from(user).where(eq(user.id, id));
  return row?.name ?? null;
}

/** Todo lo que el panel muestra sobre la página publicada, para la persona que ve la pantalla. */
export async function getPublishView(db: DbOrTx, viewer: Actor, storage: Pick<PhotoStorage, 'url'>, now = new Date()): Promise<PublishView> {
  const [{ done, current, changes }, run, latest] = await Promise.all([pendingChanges(db), running(db), latestFinished(db)]);
  const canPublish = viewer.permissions.has('web.publicar');
  const authors = canPublish ? await authorsFor(db, changes, done?.startedAt ?? null) : new Map();
  const changeViews: ChangeView[] = canPublish
    ? changes.map((c) => {
        const a = authors.get(c.id);
        return {
          id: c.id,
          target: c.target,
          summary: c.summary,
          doneMessage: c.doneMessage,
          revertLabel: c.revertLabel,
          before: sideView(c.before, storage),
          after: sideView(c.after, storage),
          canRevert: c.revertible && viewer.permissions.has(c.permission),
          fingerprint: c.fingerprint,
          who: a ? (a.name ?? 'El sistema') : null,
          when: a ? formatWhen(a.at, now) : null,
        };
      })
    : [];
  return {
    canPublish,
    count: changes.length,
    changes: changeViews,
    missingAlt: missingAltSlots(current),
    running: run ? { numero: run.numero } : null,
    lastDone: done ? { numero: done.numero, when: formatWhen(done.finishedAt ?? done.startedAt, now), by: await userName(db, done.requestedBy) } : null,
    lastFailed: latest && latest.status === 'fallo' && (!done || latest.numero > done.numero) ? { numero: latest.numero } : null,
  };
}
```

- [ ] **Step 5: Correr la prueba**

Run: `pnpm test tests/publish-service.test.ts`
Expected: PASS. Si la prueba de "dos al mismo tiempo" falla porque PGlite no corre las dos en paralelo, debe seguir pasando (el índice único rechaza la segunda); si aparece otro error de Postgres en lugar de la violación de unicidad, anótalo y revisa `isUniqueViolation`.

- [ ] **Step 6: Commit**

```bash
git add src/lib/publish/messages.ts src/lib/publish/view-types.ts src/lib/publish/service.ts tests/publish-service.test.ts
git commit -m "Publicar: copia congelada, una a la vez, poner al día con GitHub y vista para el panel"
```

---

### Task 7: Regresar un cambio y deshacerlo

**Files:**
- Create: `src/lib/publish/revert.ts`, `tests/publish-revert.test.ts`

- [ ] **Step 1: Prueba que falla**

`tests/publish-revert.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { ConflictError } from '@/lib/errors';
import { saveGallerySlot } from '@/lib/gallery/service';
import { syncCatalog } from '@/lib/permissions/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { applyUndo, orderLike, revertChange } from '@/lib/publish/revert';
import { pendingChanges } from '@/lib/publish/service';
import { refreshStartupPublication } from '@/lib/publish/startup';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { createTeamMember, getTeamMember, listTeam, reorderTeam, setTeamMemberVisible, updateTeamMember } from '@/lib/team/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});

const changes = async () => (await pendingChanges(db)).changes;
async function one(id: string) {
  const c = (await changes()).find((x) => x.id === id);
  expect(c, id).toBeDefined();
  return c!;
}
async function telefono(actor: Awaited<ReturnType<typeof makeMember>>, v: string) {
  const rec = (await getSetting(db, 'contacto'))!;
  await saveSetting(db, actor, 'contacto', { ...rec.value, telefono: v }, { expectedVersion: rec.version });
}
const idOf = async (name: string) => (await db.select().from(teamMember).where(eq(teamMember.name, name)))[0].id;

describe('regresar y deshacer', () => {
  it('un dato del estudio vuelve a lo publicado y Deshacer lo devuelve', async () => {
    const duena = await makeMember(db);
    await telefono(duena, '+52 998 407 8310');
    const c = await one('estudio:contacto.telefono');
    const r = await revertChange(db, duena, storage, c.id, c.fingerprint);
    expect(r.message).toBe('El teléfono quedó como está en tu página.');
    expect((await getSetting(db, 'contacto'))!.value.telefono).toBe('+52 998 407 8307');
    expect(await changes()).toEqual([]);
    await applyUndo(db, duena, storage, r.undo);
    expect((await getSetting(db, 'contacto'))!.value.telefono).toBe('+52 998 407 8310');
  });

  it('si lo que vio ya cambió, no toca nada', async () => {
    const duena = await makeMember(db);
    await telefono(duena, '+52 998 407 8310');
    const c = await one('estudio:contacto.telefono');
    await telefono(duena, '+52 998 407 8311');
    await expect(revertChange(db, duena, storage, c.id, c.fingerprint)).rejects.toBeInstanceOf(ConflictError);
    expect((await getSetting(db, 'contacto'))!.value.telefono).toBe('+52 998 407 8311');
  });

  it('la foto y la bio de una persona son independientes', async () => {
    const duena = await makeMember(db);
    const img = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'equipo', 'center', null);
    const id = await idOf('Gaby');
    const m = (await getTeamMember(db, storage, id))!;
    await updateTeamMember(db, duena, id, { name: m.name, role: m.role, certification: m.certification, bio: 'Bio nueva.', kind: m.kind, photoId: p.id }, { expectedVersion: m.version });
    const foto = await one(`equipo:${id}:photo`);
    const r = await revertChange(db, duena, storage, foto.id, foto.fingerprint);
    expect((await getTeamMember(db, storage, id))!.photoId).toBeNull();
    expect((await changes()).map((c) => c.id)).toEqual([`equipo:${id}:bio`]);
    await applyUndo(db, duena, storage, r.undo);
    expect((await getTeamMember(db, storage, id))!.photoId).toBe(p.id);
  });

  it('persona nueva: se quita de la página; persona oculta: vuelve a salir', async () => {
    const duena = await makeMember(db);
    const { id: nueva } = await createTeamMember(db, duena, { name: 'Sofía', role: 'Instructora', certification: '', bio: '', kind: 'instructora', photoId: null });
    const vero = await idOf('Vero');
    await setTeamMemberVisible(db, duena, vero, false);
    const sofia = await one(`equipo:${nueva}:visible`);
    expect(sofia.revertLabel).toBe('Quitar de la página');
    await revertChange(db, duena, storage, sofia.id, sofia.fingerprint);
    expect((await getTeamMember(db, storage, nueva))!.visible).toBe(false);
    const oculta = await one(`equipo:${vero}:visible`);
    const r = await revertChange(db, duena, storage, oculta.id, oculta.fingerprint);
    expect((await getTeamMember(db, storage, vero))!.visible).toBe(true);
    await applyUndo(db, duena, storage, r.undo);
    expect((await getTeamMember(db, storage, vero))!.visible).toBe(false);
  });

  it('el orden vuelve al publicado', async () => {
    const duena = await makeMember(db);
    const ids = (await listTeam(db, storage)).map((m) => m.id);
    await reorderTeam(db, duena, [...ids].reverse());
    const c = await one('equipo:orden');
    const r = await revertChange(db, duena, storage, c.id, c.fingerprint);
    expect((await listTeam(db, storage)).map((m) => m.id)).toEqual(ids);
    await applyUndo(db, duena, storage, r.undo);
    expect((await listTeam(db, storage)).map((m) => m.id)).toEqual([...ids].reverse());
  });

  it('orderLike: las de la copia vuelven a su orden y las demás no se mueven', () => {
    expect(orderLike(['c', 'n', 'b', 'a'], ['a', 'b', 'c'])).toEqual(['a', 'n', 'b', 'c']);
  });

  it('la foto de la galería vuelve a la publicada', async () => {
    const duena = await makeMember(db);
    const img = await sharp({ create: { width: 1600, height: 1600, channels: 3, background: '#ccc' } }).jpeg().toBuffer();
    const vieja = await storePhoto(db, storage, img, 'galeria_cuadrada', 'center', null);
    await saveGallerySlot(db, duena, 2, { photoId: vieja.id, alt: 'Alumnas' }, { expectedVersion: null });
    await refreshStartupPublication(db);
    const nueva = await storePhoto(db, storage, img, 'galeria_cuadrada', 'center', null);
    await saveGallerySlot(db, duena, 2, { photoId: nueva.id, alt: 'Alumnas' }, { expectedVersion: 1 });
    const c = await one('galeria:2:photo');
    await revertChange(db, duena, storage, c.id, c.fingerprint);
    expect(await changes()).toEqual([]);
  });

  it('pide el permiso de esa parte además del de publicar', async () => {
    const duena = await makeMember(db);
    const soloPublica = await makeMember(db, { permissions: ['web.publicar'] });
    await telefono(duena, '+52 998 407 8310');
    const c = await one('estudio:contacto.telefono');
    await expect(revertChange(db, soloPublica, storage, c.id, c.fingerprint)).rejects.toThrow('No tienes permiso');
    await expect(applyUndo(db, soloPublica, storage, { kind: 'setting', key: 'contacto', field: 'telefono', value: 'x' })).rejects.toThrow('No tienes permiso');
  });

  it('Deshacer revisa lo que manda el navegador', async () => {
    const duena = await makeMember(db);
    await expect(applyUndo(db, duena, storage, { kind: 'otra' })).rejects.toThrow('Revisa los datos.');
    await expect(applyUndo(db, duena, storage, { kind: 'setting', key: 'contacto', field: 'inventado', value: 'x' })).rejects.toThrow('Revisa los datos.');
  });
});
```

- [ ] **Step 2: Correrla y ver que falla**

Run: `pnpm test tests/publish-revert.test.ts`
Expected: FAIL (no existe `@/lib/publish/revert`).

- [ ] **Step 3: Regresar y deshacer**

`src/lib/publish/revert.ts`:

```ts
import { z } from 'zod';
import type { Db } from '@/db';
import { logAudit } from '@/lib/audit';
import { ConflictError, UserFacingError } from '@/lib/errors';
import { listGallery, saveGallerySlot } from '@/lib/gallery/service';
import { assertCan, type Actor } from '@/lib/permissions/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { SETTING_FIELD_LABELS, isSettingKey } from '@/lib/settings/schemas';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { getTeamMember, listTeam, reorderTeam, setTeamMemberVisible, updateTeamMember } from '@/lib/team/service';
import type { ChangeTarget } from './diff';
import { CHANGE_GONE, NOT_REVERTIBLE } from './messages';
import { pendingChanges } from './service';

/** Poner una cosa en un valor. Regresar y Deshacer son lo mismo con valores distintos. */
const setSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('setting'), key: z.string(), field: z.string(), value: z.unknown() }),
  z.object({ kind: z.literal('member'), id: z.string(), field: z.enum(['name', 'role', 'certification', 'bio', 'kind', 'photo']), value: z.string().nullable() }),
  z.object({ kind: z.literal('visible'), id: z.string(), value: z.boolean() }),
  z.object({ kind: z.literal('order'), ids: z.array(z.string()) }),
  z.object({ kind: z.literal('gallery'), slot: z.number().int(), field: z.enum(['photo', 'alt']), value: z.string() }),
]);
export type UndoPayload = z.infer<typeof setSchema>;

type Storage = Pick<PhotoStorage, 'url'>;

/** Las que están en la copia publicada vuelven a su orden, en los lugares que ocupan; las demás no se mueven. */
export function orderLike(currentIds: string[], publishedIds: string[]): string[] {
  const kept = publishedIds.filter((id) => currentIds.includes(id));
  const set = new Set(kept);
  let i = 0;
  return currentIds.map((id) => (set.has(id) ? kept[i++] : id));
}

/** Pone el valor con los servicios de siempre (permisos, versiones, bitácora) y devuelve lo que había antes. */
async function setValue(db: Db, actor: Actor, storage: Storage, p: UndoPayload): Promise<UndoPayload> {
  switch (p.kind) {
    case 'setting': {
      if (!isSettingKey(p.key) || !Object.hasOwn(SETTING_FIELD_LABELS[p.key], p.field)) throw new UserFacingError('Revisa los datos.');
      const rec = await getSetting(db, p.key);
      if (!rec) throw new ConflictError(CHANGE_GONE);
      const before = rec.value as Record<string, unknown>;
      await saveSetting(db, actor, p.key, { ...before, [p.field]: p.value }, { expectedVersion: rec.version });
      return { ...p, value: before[p.field] };
    }
    case 'member': {
      const m = await getTeamMember(db, storage, p.id);
      if (!m) throw new ConflictError(CHANGE_GONE);
      const input: Record<string, string | null> = { name: m.name, role: m.role, certification: m.certification, bio: m.bio, kind: m.kind, photoId: m.photoId };
      const key = p.field === 'photo' ? 'photoId' : p.field;
      const prev = input[key];
      await updateTeamMember(db, actor, p.id, { ...input, [key]: p.value }, { expectedVersion: m.version });
      return { ...p, value: prev };
    }
    case 'visible': {
      const m = await getTeamMember(db, storage, p.id);
      if (!m) throw new ConflictError(CHANGE_GONE);
      await setTeamMemberVisible(db, actor, p.id, p.value);
      return { ...p, value: m.visible };
    }
    case 'order': {
      const ids = (await listTeam(db, storage)).map((m) => m.id);
      await reorderTeam(db, actor, p.ids);
      return { kind: 'order', ids };
    }
    case 'gallery': {
      const view = (await listGallery(db, storage)).find((s) => s.slot === p.slot);
      if (!view) throw new UserFacingError('Revisa los datos.');
      const photoId = p.field === 'photo' ? p.value : view.photoId;
      if (!photoId) throw new UserFacingError(NOT_REVERTIBLE);
      await saveGallerySlot(db, actor, p.slot, { photoId, alt: p.field === 'alt' ? p.value : view.alt }, { expectedVersion: view.version });
      return { ...p, value: p.field === 'photo' ? (view.photoId ?? '') : view.alt };
    }
  }
}

function entityOf(t: ChangeTarget): { entity: string; entityId?: string } {
  if (t.kind === 'setting') return { entity: 'estudio', entityId: t.key };
  if (t.kind === 'gallery') return { entity: 'galeria', entityId: String(t.slot) };
  if (t.kind === 'order') return { entity: 'equipo' };
  return { entity: 'equipo', entityId: t.id };
}

/**
 * Regresa un renglón de "Vas a publicar" a como está en la copia publicada. `fingerprint` es la huella
 * del "ahora" que vio la pantalla: si ya no coincide, otra persona lo cambió y no se toca nada.
 */
export async function revertChange(db: Db, actor: Actor, storage: Storage, changeId: string, fingerprint: string): Promise<{ undo: UndoPayload; message: string }> {
  assertCan(actor, 'web.publicar');
  const { done, published, changes } = await pendingChanges(db);
  const change = changes.find((c) => c.id === changeId);
  if (!done || !change || change.fingerprint !== fingerprint) throw new ConflictError(CHANGE_GONE);
  assertCan(actor, change.permission);
  if (!change.revertible) throw new UserFacingError(NOT_REVERTIBLE);

  const t = change.target;
  let set: UndoPayload;
  switch (t.kind) {
    case 'setting':
      set = { kind: 'setting', key: t.key, field: t.field, value: (published.estudio[t.key] as Record<string, unknown>)[t.field] };
      break;
    case 'member': {
      const pm = published.equipo.find((m) => m.id === t.id);
      if (!pm) throw new ConflictError(CHANGE_GONE);
      set = { kind: 'member', id: t.id, field: t.field, value: t.field === 'photo' ? (pm.photo?.id ?? null) : pm[t.field] };
      break;
    }
    case 'visible':
      set = { kind: 'visible', id: t.id, value: published.equipo.some((m) => m.id === t.id) };
      break;
    case 'order': {
      const ids = (await listTeam(db, storage)).map((m) => m.id);
      set = { kind: 'order', ids: orderLike(ids, published.equipo.map((m) => m.id)) };
      break;
    }
    case 'gallery': {
      const ps = published.galeria.find((g) => g.slot === t.slot);
      set = { kind: 'gallery', slot: t.slot, field: t.field, value: t.field === 'photo' ? (ps?.photo?.id ?? '') : (ps?.alt ?? '') };
      break;
    }
  }
  const undo = await setValue(db, actor, storage, set);
  await logAudit(db, {
    actorId: actor.id,
    action: 'publicar.regresar',
    ...entityOf(t),
    summary: `Regresó a como está en la página: ${change.summary.charAt(0).toLowerCase()}${change.summary.slice(1)}`,
  });
  return { undo, message: change.doneMessage };
}

/** Deshacer: vuelve a poner lo que había antes de regresar. `raw` viene del navegador y se revisa. */
export async function applyUndo(db: Db, actor: Actor, storage: Storage, raw: unknown) {
  assertCan(actor, 'web.publicar');
  // Los mensajes de zod de esta forma no son para la pantalla: cualquier cosa rara es "Revisa los datos."
  const parsed = setSchema.safeParse(raw);
  if (!parsed.success) throw new UserFacingError('Revisa los datos.');
  await setValue(db, actor, storage, parsed.data);
}
```

- [ ] **Step 4: Correr la prueba**

Run: `pnpm test tests/publish-revert.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/publish/revert.ts tests/publish-revert.test.ts
git commit -m "Regresar un cambio a como está en la página, con Deshacer"
```

---

### Task 8: La puerta pública `/api/public/site`

**Files:**
- Create: `src/lib/publish/public.ts`, `src/lib/rate-limit.ts`, `src/app/api/public/site/route.ts`, `tests/publish-public.test.ts`, `tests/rate-limit.test.ts`

- [ ] **Step 1: Pruebas que fallan**

`tests/rate-limit.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '@/lib/rate-limit';

describe('createRateLimiter', () => {
  it('deja pasar hasta el límite por ventana y luego vuelve a empezar', () => {
    const allow = createRateLimiter(2, 1000);
    expect([allow('a', 0), allow('a', 10), allow('a', 20), allow('b', 20)]).toEqual([true, true, false, true]);
    expect(allow('a', 1001)).toBe(true);
  });
});
```

`tests/publish-public.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { publication } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { syncCatalog } from '@/lib/permissions/service';
import type { Publisher } from '@/lib/publish/providers';
import { publicSiteFor } from '@/lib/publish/public';
import { startPublication } from '@/lib/publish/service';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const storage = { url: (k: string) => `/fotos/${k}` };
const publisher: Publisher = { dispatch: async () => {}, check: async () => ({ state: 'running' }) };
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});
async function telefono(actor: Awaited<ReturnType<typeof makeMember>>, v: string) {
  const rec = (await getSetting(db, 'contacto'))!;
  await saveSetting(db, actor, 'contacto', { ...rec.value, telefono: v }, { expectedVersion: rec.version });
}

describe('publicSiteFor', () => {
  it('sin número entrega la última publicación lista, sin datos privados', async () => {
    const site = (await publicSiteFor(db, storage, 'http://localhost:3000', null))!;
    expect(site.formato).toBe(1);
    expect(site.publicacion.numero).toBe(1);
    expect(site.estudio.contacto.telefono).toBe('+52 998 407 8307');
    expect(site.equipo[0]).toEqual({ name: 'Ximena', role: 'Co-Fundadora', certification: 'Barista UMAMI', bio: '', kind: 'fundadora', photo: null });
    expect(site.galeria).toHaveLength(3);
  });

  it('con número entrega esa copia congelada, aunque haya ediciones después', async () => {
    const duena = await makeMember(db);
    await telefono(duena, '+52 998 407 8310');
    const { numero } = await startPublication(db, duena, publisher);
    await telefono(duena, '+52 998 407 8399');
    expect((await publicSiteFor(db, storage, 'http://x', numero))!.estudio.contacto.telefono).toBe('+52 998 407 8310');
    // Mientras no termine, la de "sin número" sigue siendo la anterior.
    expect((await publicSiteFor(db, storage, 'http://x', null))!.publicacion.numero).toBe(1);
  });

  it('una publicación que falló o no existe no se entrega', async () => {
    const [{ numero }] = await db.insert(publication).values({ status: 'fallo', snapshot: {} }).returning();
    expect(await publicSiteFor(db, storage, 'http://x', numero)).toBeNull();
    expect(await publicSiteFor(db, storage, 'http://x', 999)).toBeNull();
  });

  it('las fotos van con dirección completa', async () => {
    const [p] = await db.select().from(publication);
    const snap = p.snapshot as { equipo: { photo: unknown }[] };
    snap.equipo[0].photo = { id: 'x', smallKey: 'x-sm.webp', largeKey: 'x-lg.webp', width: 720, height: 960 };
    await db.update(publication).set({ snapshot: snap });
    const site = (await publicSiteFor(db, storage, 'http://localhost:3000', null))!;
    expect(site.equipo[0].photo).toEqual({ small: 'http://localhost:3000/fotos/x-sm.webp', large: 'http://localhost:3000/fotos/x-lg.webp', width: 720, height: 960 });
  });
});
```

- [ ] **Step 2: Correrlas y ver que fallan**

Run: `pnpm test tests/rate-limit.test.ts tests/publish-public.test.ts`
Expected: FAIL (no existen los módulos).

- [ ] **Step 3: Límite de consultas**

`src/lib/rate-limit.ts`:

```ts
/**
 * Límite de consultas en memoria, por llave (por ejemplo la IP). Se reinicia en cada despliegue;
 * alcanza con una sola instancia (ver pendientes de 1D).
 */
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (key: string, now = Date.now()) => {
    const h = hits.get(key);
    if (!h || h.reset <= now) {
      // Que la tabla no crezca sin fin.
      if (hits.size > 5000) hits.clear();
      hits.set(key, { n: 1, reset: now + windowMs });
      return true;
    }
    h.n += 1;
    return h.n <= limit;
  };
}
```

- [ ] **Step 4: Lo que entrega la puerta**

`src/lib/publish/public.ts`:

```ts
import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { publication } from '@/db/schema';
import type { PhotoStorage } from '@/lib/photos/storage';
import { lastDone } from './service';
import { SITE_FORMAT, type SitePhoto, type SiteSnapshot } from './site';

export type PublicPhoto = { small: string; large: string; width: number; height: number };
/** Lo que lee la web en cada build. Cambiar su forma exige subir SITE_FORMAT y avisar a la web. */
export type PublicSite = {
  formato: typeof SITE_FORMAT;
  publicacion: { numero: number; fecha: string };
  estudio: SiteSnapshot['estudio'];
  equipo: { name: string; role: string; certification: string; bio: string; kind: string; photo: PublicPhoto | null }[];
  galeria: { slot: number; alt: string; photo: PublicPhoto | null }[];
};

/**
 * La copia de la publicación `numero` (si está publicando o lista) o, sin número, la última lista.
 * Las fotos salen con dirección completa: en local el almacén da "/fotos/…" y se le antepone `origin`.
 */
export async function publicSiteFor(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, origin: string, numero: number | null): Promise<PublicSite | null> {
  const row =
    numero === null
      ? await lastDone(db)
      : (await db.select().from(publication).where(and(eq(publication.numero, numero), inArray(publication.status, ['publicando', 'lista']))))[0];
  if (!row) return null;
  const s = row.snapshot as SiteSnapshot;
  const abs = (key: string) => new URL(storage.url(key), origin).toString();
  const photo = (p: SitePhoto | null): PublicPhoto | null => (p ? { small: abs(p.smallKey), large: abs(p.largeKey), width: p.width, height: p.height } : null);
  return {
    formato: SITE_FORMAT,
    publicacion: { numero: row.numero, fecha: (row.finishedAt ?? row.startedAt).toISOString() },
    estudio: s.estudio,
    equipo: s.equipo.map((m) => ({ name: m.name, role: m.role, certification: m.certification, bio: m.bio, kind: m.kind, photo: photo(m.photo) })),
    galeria: s.galeria.map((g) => ({ slot: g.slot, alt: g.alt, photo: photo(g.photo) })),
  };
}
```

- [ ] **Step 5: La ruta**

`src/app/api/public/site/route.ts`:

```ts
import { db } from '@/db';
import { getPhotoStorage } from '@/lib/photos/storage';
import { publicSiteFor } from '@/lib/publish/public';
import { createRateLimiter } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const allow = createRateLimiter(60, 60_000);
const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * La lee la web en cada build. Sin sesión: solo trae lo que ya es público.
 * `?publicacion=N` la usa el build que disparó el botón Publicar; sin número, la última publicación lista.
 */
export async function GET(request: Request) {
  // Detrás del proxy de Railway la IP viene en x-forwarded-for (se revisa en 1D).
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (!allow(ip)) return Response.json({ error: 'Demasiadas consultas' }, { status: 429, headers: { ...NO_STORE, 'Retry-After': '60' } });

  const url = new URL(request.url);
  const raw = url.searchParams.get('publicacion');
  if (raw !== null && !/^\d{1,9}$/.test(raw)) return Response.json({ error: 'Publicación no válida' }, { status: 400, headers: NO_STORE });
  const origin = process.env.BETTER_AUTH_URL || url.origin;
  const site = await publicSiteFor(db, getPhotoStorage(), origin, raw === null ? null : Number(raw));
  if (!site) return Response.json({ error: 'No hay publicación' }, { status: 404, headers: NO_STORE });
  return Response.json(site, { headers: raw === null ? { 'Cache-Control': 'public, max-age=60' } : NO_STORE });
}
```

`src/proxy.ts` solo cubre `/panel/:path*`, así que esta ruta queda abierta sin sesión, como debe.

- [ ] **Step 6: Correr las pruebas**

Run: `pnpm test tests/rate-limit.test.ts tests/publish-public.test.ts tests/write-guard.test.ts`
Expected: PASS (la ruta no lee la sesión, así que la guardia no la pide en su lista).

- [ ] **Step 7: Commit**

```bash
git add src/lib/rate-limit.ts src/lib/publish/public.ts src/app/api/public/site/route.ts tests/rate-limit.test.ts tests/publish-public.test.ts
git commit -m "Puerta pública: la copia publicada para la web, sin datos privados y con límite de consultas"
```

---

### Task 9: Acciones y estado para el panel

**Files:**
- Create: `src/app/panel/publicar/actions.ts`, `src/app/api/publicacion/route.ts`
- Modify: `tests/write-guard.test.ts`

- [ ] **Step 1: Las acciones**

`src/app/panel/publicar/actions.ts`:

```ts
'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { str } from '@/lib/action-input';
import { runAction, type ActionResult } from '@/lib/action-result';
import { getPhotoStorage } from '@/lib/photos/storage';
import { getPublisher } from '@/lib/publish/providers';
import { applyUndo, revertChange, type UndoPayload } from '@/lib/publish/revert';
import { getPublishView, startPublication } from '@/lib/publish/service';
import type { PublishView } from '@/lib/publish/view-types';

export async function publishAction(): Promise<ActionResult<PublishView>> {
  const r = await runAction(async (actor) => {
    await startPublication(db, actor, getPublisher());
    return getPublishView(db, actor, getPhotoStorage());
  });
  revalidatePath('/panel', 'layout');
  return r;
}

export async function revertChangeAction(id: string, fingerprint: string): Promise<ActionResult<{ view: PublishView; undo: UndoPayload; message: string }>> {
  const r = await runAction(async (actor) => {
    const { undo, message } = await revertChange(db, actor, getPhotoStorage(), str(id), str(fingerprint));
    return { undo, message, view: await getPublishView(db, actor, getPhotoStorage()) };
  });
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}

export async function undoRevertAction(payload: unknown): Promise<ActionResult<PublishView>> {
  const r = await runAction(async (actor) => {
    await applyUndo(db, actor, getPhotoStorage(), payload);
    return getPublishView(db, actor, getPhotoStorage());
  });
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}
```

`str` ya se usa igual en `src/app/panel/estudio/actions.ts`; si su firma es otra, síguela.

- [ ] **Step 2: La ruta de estado**

`src/app/api/publicacion/route.ts`:

```ts
import { db } from '@/db';
import { getPhotoStorage } from '@/lib/photos/storage';
import { getPublisher } from '@/lib/publish/providers';
import { getPublishView, refreshPublication } from '@/lib/publish/service';
import { getCurrentMember } from '@/lib/session';

export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * La consulta el panel al cambiar de página, al volver a la pestaña y, mientras se publica, cada pocos
 * segundos. Primero pone al día la publicación en curso (eso es del sistema, no de la persona) y luego
 * da la vista de quien ve la pantalla: en "Ver como", la de la persona vista.
 */
export async function GET() {
  const member = await getCurrentMember();
  if (!member) return Response.json({ error: 'Sin sesión' }, { status: 401, headers: NO_STORE });
  await refreshPublication(db, getPublisher());
  return Response.json(await getPublishView(db, member, getPhotoStorage()), { headers: NO_STORE });
}
```

En `tests/write-guard.test.ts`, dentro de `ALLOWED`, agrega:

```ts
  'app/api/publicacion/route.ts':
    'Solo GET: da el estado de la publicación a quien ve la pantalla; poner al día la publicación en curso es del sistema y no guarda nada de la persona.',
```

- [ ] **Step 3: Correr la guardia y los tipos**

Run: `pnpm test tests/write-guard.test.ts` y `pnpm exec tsc --noEmit`
Expected: PASS y sin errores.

- [ ] **Step 4: Commit**

```bash
git add src/app/panel/publicar/actions.ts src/app/api/publicacion/route.ts tests/write-guard.test.ts
git commit -m "Acciones de publicar, regresar y deshacer, y estado para el panel"
```

---

### Task 10: El estado en el navegador (`PublishProvider`)

**Files:**
- Create: `src/components/publish/publish-provider.tsx`, `src/components/publish/spinner.tsx`
- Modify: `src/app/globals.css`, `src/app/panel/layout.tsx`

- [ ] **Step 1: Colores y animaciones**

En `src/app/globals.css`:
- dentro de `@theme inline { … }` agrega `--color-success: var(--success);`
- dentro de `:root { … }` agrega `--success: #3f6b4f;` (verde de la palomita; contraste 6:1 con el marfil y con texto blanco encima)
- al final del archivo agrega:

```css
/* Palomita de "¡Listo!": el círculo aparece y el trazo se dibuja. "Reducir movimiento" la deja quieta (regla de arriba). */
@keyframes luma-pop {
  from { transform: scale(0.6); opacity: 0; }
  to { transform: none; opacity: 1; }
}
@keyframes luma-draw {
  to { stroke-dashoffset: 0; }
}
.luma-check {
  animation: luma-pop 320ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
.luma-check path {
  stroke-dasharray: 24;
  stroke-dashoffset: 24;
  animation: luma-draw 450ms 200ms cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
}
/* Barra de "publicando": no sabemos cuánto falta, así que avanza y vuelve a empezar. */
@keyframes luma-progress {
  from { transform: translateX(-100%); }
  to { transform: translateX(250%); }
}
.luma-progress {
  animation: luma-progress 1.6s ease-in-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  .luma-check path { stroke-dashoffset: 0; }
}
```

- [ ] **Step 2: La rueda**

`src/components/publish/spinner.tsx`:

```tsx
import { cn } from '@/lib/utils';

/** Rueda de "cargando". Decorativa: el texto de al lado dice qué pasa. */
export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cn('inline-block size-6 shrink-0 animate-spin rounded-full border-[3px] border-border border-t-foreground', className)} />;
}
```

- [ ] **Step 3: El estado compartido**

`src/components/publish/publish-provider.tsx`:

```tsx
'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { publishAction, revertChangeAction, undoRevertAction } from '@/app/panel/publicar/actions';
import { NETWORK_ERROR } from '@/lib/messages';
import { PUBLISH_DONE, PUBLISH_FAILED } from '@/lib/publish/messages';
import type { UndoPayload } from '@/lib/publish/revert';
import type { ChangeView, PublishView } from '@/lib/publish/view-types';

const EVERY_FEW_SECONDS = 5_000;

/** Cómo terminó la publicación que se siguió desde esta pestaña. */
export type Outcome = { type: 'ok'; when: string; items: string[] } | { type: 'fail' } | null;

type Ctx = {
  view: PublishView;
  busy: boolean;
  outcome: Outcome;
  clearOutcome: () => void;
  publish: () => Promise<void>;
  revert: (c: ChangeView) => Promise<void>;
  /** La pantalla de revisión avisa que está a la vista: entonces el resultado se muestra ahí y no en un aviso. */
  registerReview: () => () => void;
};

const PublishContext = createContext<Ctx | null>(null);

export function usePublish() {
  const ctx = useContext(PublishContext);
  if (!ctx) throw new Error('usePublish se usa dentro de PublishProvider');
  return ctx;
}

const isDesktop = () => window.matchMedia('(min-width: 768px)').matches;

/**
 * Único dueño del estado de la publicación en el navegador (como useUnreadCount con los avisos).
 * Consulta /api/publicacion al cambiar de página, al volver a la pestaña y, mientras se publica, cada 5 s.
 */
export function PublishProvider({ initial, children }: { initial: PublishView; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  if (initial !== prevInitial) {
    setPrevInitial(initial);
    setView(initial);
  }
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const reviews = useRef(0);
  // La publicación que se sigue y lo que se publicó, para la pantalla de "¡Listo!".
  const watching = useRef<{ numero: number; items: string[] } | null>(null);
  const latest = useRef(view);
  const publishRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    latest.current = view;
    // Una publicación que empezó en otra pestaña u otra persona también se sigue.
    if (view.running && !watching.current) watching.current = { numero: view.running.numero, items: view.changes.map((c) => c.summary) };
  }, [view]);

  const apply = useCallback(
    (next: PublishView) => {
      const w = watching.current;
      if (w && next.running?.numero !== w.numero) {
        watching.current = null;
        const ok = next.lastDone?.numero === w.numero;
        const result: Outcome = ok ? { type: 'ok', when: next.lastDone!.when, items: w.items } : { type: 'fail' };
        if (reviews.current > 0) setOutcome(result);
        else if (ok) toast.success(`${PUBLISH_DONE}.`);
        else if (isDesktop()) toast.error(PUBLISH_FAILED, { action: { label: 'Reintentar', onClick: () => void publishRef.current() } });
        else setOutcome(result);
        router.refresh();
      }
      setView(next);
    },
    [router],
  );

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/publicacion', { cache: 'no-store' });
      if (res.ok) apply((await res.json()) as PublishView);
    } catch {
      // Sin internet: se vuelve a intentar en la siguiente vuelta.
    }
  }, [apply]);

  useEffect(() => {
    void refresh();
  }, [pathname, refresh]);

  const runningNumero = view.running?.numero;
  useEffect(() => {
    if (runningNumero === undefined) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, EVERY_FEW_SECONDS);
    return () => clearInterval(t);
  }, [runningNumero, refresh]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  const publish = useCallback(async () => {
    setBusy(true);
    setOutcome(null);
    const items = latest.current.changes.map((c) => c.summary);
    try {
      const r = await publishAction();
      if (r.ok) {
        watching.current = r.data.running ? { numero: r.data.running.numero, items } : null;
        setView(r.data);
      } else if (r.message === PUBLISH_FAILED) {
        setOutcome({ type: 'fail' });
        await refresh();
      } else {
        toast.error(r.message);
        await refresh();
      }
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }, [refresh]);
  useEffect(() => {
    publishRef.current = publish;
  }, [publish]);

  const undo = useCallback(
    async (payload: UndoPayload) => {
      try {
        const r = await undoRevertAction(payload);
        if (r.ok) {
          setView(r.data);
          router.refresh();
          toast.success('Listo, quedó como lo tenías.');
        } else {
          toast.error(r.message);
          await refresh();
        }
      } catch {
        toast.error(NETWORK_ERROR);
      }
    },
    [refresh, router],
  );

  const revert = useCallback(
    async (c: ChangeView) => {
      setBusy(true);
      try {
        const r = await revertChangeAction(c.id, c.fingerprint);
        if (!r.ok) {
          toast.error(r.message);
          await refresh();
          return;
        }
        setView(r.data.view);
        router.refresh();
        toast(r.data.message, { duration: 8000, action: { label: 'Deshacer', onClick: () => void undo(r.data.undo) } });
      } catch {
        toast.error(NETWORK_ERROR);
      } finally {
        setBusy(false);
      }
    },
    [refresh, router, undo],
  );

  const registerReview = useCallback(() => {
    reviews.current += 1;
    return () => {
      reviews.current -= 1;
    };
  }, []);

  const clearOutcome = useCallback(() => setOutcome(null), []);
  const value = useMemo<Ctx>(() => ({ view, busy, outcome, clearOutcome, publish, revert, registerReview }), [view, busy, outcome, clearOutcome, publish, revert, registerReview]);
  return <PublishContext.Provider value={value}>{children}</PublishContext.Provider>;
}
```

- [ ] **Step 4: El layout calcula el estado inicial**

En `src/app/panel/layout.tsx`:
- agrega los imports:

```ts
import { PublishProvider } from '@/components/publish/publish-provider';
import { getPhotoStorage } from '@/lib/photos/storage';
import { getPublisher } from '@/lib/publish/providers';
import { getPublishView, refreshPublication } from '@/lib/publish/service';
```

- antes del `Promise.all` agrega `await refreshPublication(db, getPublisher());`
- cambia el `Promise.all` por:

```ts
  const [pending, unread, publish] = await Promise.all([
    can(member, 'perfil.aprobar') ? countPendingRequests(db, member) : 0,
    countUnread(db, member.id),
    getPublishView(db, member, getPhotoStorage()),
  ]);
```

- envuelve el `<Shell …>…</Shell>` completo en `<PublishProvider initial={publish}>…</PublishProvider>`.

En "Ver como", `member` es la persona vista: la vista de publicar es la suya (si no publica, solo ve el número).

- [ ] **Step 5: Revisar tipos, lint y pruebas**

Run: `pnpm exec tsc --noEmit`, `pnpm lint` y `pnpm test`
Expected: sin errores. Si la regla de React se queja de un `ref` o de `setState` en el cuerpo, sigue el patrón de `src/components/shell/use-unread-count.ts`, que ya pasa el lint.

- [ ] **Step 6: Commit**

```bash
git add src/components/publish/publish-provider.tsx src/components/publish/spinner.tsx src/app/globals.css src/app/panel/layout.tsx
git commit -m "Estado de la publicación en el navegador: consultas mientras se publica, resultado y Deshacer"
```

---

### Task 11: Revisar y publicar (lista, resultados y página)

**Files:**
- Create: `src/components/publish/change-list.tsx`, `src/components/publish/publish-review.tsx`, `src/app/panel/publicar/page.tsx`
- Modify: `.env.example`

Referencia visual: artboards "Vas a publicar", "¡Listo!" y "No se pudo publicar" del artifact.

- [ ] **Step 1: Los renglones con antes y ahora**

`src/components/publish/change-list.tsx`:

```tsx
'use client';
/* eslint-disable @next/next/no-img-element */

import { RotateCcw } from 'lucide-react';
import type { ChangeSide } from '@/lib/publish/diff';
import type { ChangeView, PhotoUrls } from '@/lib/publish/view-types';
import { cn } from '@/lib/utils';

/** Textos más largos que esto se pliegan en el teléfono ("Ver el antes y el ahora"). */
const LONG_TEXT = 80;

function SideBox({ side, label, now }: { side: ChangeSide<PhotoUrls>; label: string; now?: boolean }) {
  const tag = <span className={cn('mb-1 block text-sm tracking-wider uppercase', now ? 'font-medium text-primary' : 'text-muted-foreground')}>{label}</span>;
  if (side.type === 'photo') {
    const size = side.shape === 'retrato' ? 'h-28 w-21' : 'size-24';
    return (
      <div>
        {tag}
        {side.photo ? (
          <img src={side.photo.small} alt={now ? 'Foto nueva' : 'Foto que está hoy en tu página'} className={cn(size, 'rounded-xl object-cover', now ? 'outline-2 outline-offset-2 outline-foreground' : 'opacity-85')} />
        ) : (
          <span className={cn(size, 'flex items-center justify-center rounded-xl bg-muted text-sm text-muted-foreground')}>Sin foto</span>
        )}
      </div>
    );
  }
  if (side.type === 'none') {
    return (
      <div className="min-w-0 rounded-xl bg-muted px-4 py-3 text-base text-muted-foreground">
        {tag}
        <p>No sale en tu página</p>
      </div>
    );
  }
  return (
    <div className={cn('min-w-0 rounded-xl px-4 py-3 text-base', now ? 'border-[1.5px] border-foreground bg-card' : 'bg-muted text-muted-foreground')}>
      {tag}
      {side.type === 'list' ? (
        <ul className="list-disc pl-5">
          {side.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="break-words">{side.text}</p>
      )}
    </div>
  );
}

function BeforeAfter({ change }: { change: ChangeView }) {
  const photos = change.before.type === 'photo' || change.after.type === 'photo';
  const pair = (
    <div className={cn('mt-3 grid gap-3', photos ? 'grid-cols-[auto_auto] items-end justify-start' : 'sm:grid-cols-2')}>
      <SideBox side={change.before} label="En tu página" />
      <SideBox side={change.after} label="Se verá así" now />
    </div>
  );
  const long = [change.before, change.after].some((s) => s.type === 'text' && s.text.length > LONG_TEXT);
  if (!long) return pair;
  return (
    <>
      <details className="md:hidden">
        <summary className="flex min-h-12 cursor-pointer items-center text-base text-primary underline underline-offset-4">Ver el antes y el ahora</summary>
        {pair}
      </details>
      <div className="hidden md:block">{pair}</div>
    </>
  );
}

export function ChangeList({ changes, busy, onRevert }: { changes: ChangeView[]; busy: boolean; onRevert: (c: ChangeView) => void }) {
  return (
    <ul className="flex flex-col gap-3">
      {changes.map((c) => (
        <li key={c.id} className="rounded-2xl border border-border bg-card px-5 pt-4 pb-2">
          <p className="font-medium">{c.summary}</p>
          {c.who && (
            <p className="text-base text-muted-foreground">
              {c.who} · {c.when}
            </p>
          )}
          <BeforeAfter change={c} />
          {c.canRevert ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onRevert(c)}
              className="mt-1 inline-flex min-h-12 items-center gap-2 px-1 font-medium text-primary underline underline-offset-4 hover:text-primary/80 disabled:opacity-60"
            >
              <RotateCcw className="size-4" aria-hidden />
              {c.revertLabel}
            </button>
          ) : (
            <div className="h-2" />
          )}
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 2: La revisión con sus resultados**

`src/components/publish/publish-review.tsx`:

```tsx
'use client';

import { Check, CircleAlert, ExternalLink, RotateCcw, Send } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { PUBLISH_DONE, publishButtonText, reviewTitle } from '@/lib/publish/messages';
import type { PublishView } from '@/lib/publish/view-types';
import { cn } from '@/lib/utils';
import { ChangeList } from './change-list';
import { usePublish } from './publish-provider';
import { Spinner } from './spinner';

const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'https://lumapilates.mx';

/** El título de la revisión según el momento: "Vas a publicar 3 cambios" o "Publicar". */
export function useReviewTitle() {
  const { view, outcome } = usePublish();
  if (outcome?.type === 'ok' || view.running || view.count === 0) return 'Publicar';
  return reviewTitle(view.count);
}

export function ReviewTitle({ className }: { className?: string }) {
  return <h1 className={className}>{useReviewTitle()}</h1>;
}

function Done({ items, when, onBack }: { items: string[]; when: string; onBack: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <span className="luma-check flex size-24 items-center justify-center rounded-full bg-success">
        <svg viewBox="0 0 24 24" className="size-12 fill-none stroke-white" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
      <h2 ref={heading} tabIndex={-1} className="font-heading text-3xl outline-none">
        {PUBLISH_DONE}
      </h2>
      <p className="max-w-md text-muted-foreground">Se publicó {when}. Puede tardar un minuto en verse; si no ves el cambio, vuelve a cargar tu página.</p>
      {items.length > 0 && (
        <ul className="w-full rounded-2xl border border-border bg-card px-5 py-2 text-left">
          {items.map((item, i) => (
            <li key={i} className="flex min-h-11 items-center gap-3 border-b border-muted last:border-0">
              <Check className="size-5 shrink-0 text-success" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      )}
      <div className="flex w-full flex-col gap-3">
        <a href={WEB_URL} target="_blank" rel="noopener" className={cn(buttonVariants({ size: 'lg' }), 'min-h-13 rounded-full bg-foreground text-background hover:bg-foreground/90')}>
          Ver mi página
          <ExternalLink className="size-5" aria-hidden />
        </a>
        <Link href="/panel" onClick={onBack} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'min-h-13 rounded-full')}>
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}

function Failed({ busy, onRetry }: { busy: boolean; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-6">
      <div className="flex items-center gap-3">
        <CircleAlert className="size-6 shrink-0 text-destructive" aria-hidden />
        <h2 className="font-heading text-2xl">No se pudo publicar</h2>
      </div>
      <p>Tus cambios siguen guardados; no se perdió nada. Tu página sigue como estaba.</p>
      <p className="text-base text-muted-foreground">Revisa que tengas internet y vuelve a intentar. Si vuelve a pasar, avísale a quien te ayuda con el sistema.</p>
      <Button size="lg" variant="destructive" className="w-fit rounded-full" disabled={busy} onClick={onRetry}>
        <RotateCcw className="size-5" aria-hidden />
        Reintentar
      </Button>
    </div>
  );
}

function UpToDate({ view }: { view: PublishView }) {
  const last = view.lastDone ? `Última publicación: ${view.lastDone.when}${view.lastDone.by ? `, por ${view.lastDone.by}` : ''}. ` : '';
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-8 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-secondary">
        <Check className="size-8" aria-hidden />
      </span>
      <p className="font-heading text-2xl">Tu página está al día</p>
      <p className="text-muted-foreground">{last}Cuando guardes un cambio, aparecerá aquí.</p>
    </div>
  );
}

/** "Vas a publicar": la usan la página /panel/publicar (teléfono) y el panel lateral (computadora). */
export function PublishReview() {
  const { view, busy, outcome, clearOutcome, publish, revert, registerReview } = usePublish();
  useEffect(() => registerReview(), [registerReview]);

  if (outcome?.type === 'ok') return <Done items={outcome.items} when={outcome.when} onBack={clearOutcome} />;
  if (view.running) {
    return (
      <div role="status" className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center gap-4">
          <Spinner />
          <p className="font-heading text-2xl">Publicando tu página…</p>
        </div>
        <p className="text-muted-foreground">Toma un par de minutos. Puedes seguir trabajando; aquí te avisamos cuando esté lista.</p>
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-secondary">
          <div className="luma-progress h-full w-2/5 rounded-full bg-foreground" />
        </div>
      </div>
    );
  }
  const missing = view.missingAlt.length;
  return (
    <div className="flex flex-col gap-6">
      {outcome?.type === 'fail' && <Failed busy={busy} onRetry={() => void publish()} />}
      {view.count === 0 ? (
        <UpToDate view={view} />
      ) : (
        <>
          <p className="text-muted-foreground">Así está hoy en tu página y así se verá cuando publiques.</p>
          {missing > 0 && (
            <div role="alert" className="flex flex-col gap-2 rounded-2xl bg-secondary p-5">
              <p>
                <strong className="font-medium">Antes de publicar:</strong> falta describir {missing === 1 ? '1 foto' : `${missing} fotos`} de la galería, para que todas las personas sepan qué muestra.
              </p>
              <Link href="/panel/galeria" className="min-h-12 w-fit content-center font-medium text-primary underline underline-offset-4">
                Describir la foto
              </Link>
            </div>
          )}
          <ChangeList changes={view.changes} busy={busy} onRevert={(c) => void revert(c)} />
          <div className="flex flex-col gap-2">
            <Button size="lg" className="min-h-14 rounded-full text-lg" disabled={busy || missing > 0} onClick={() => void publish()}>
              <Send className="size-5" aria-hidden />
              {busy ? 'Publicando…' : publishButtonText(view.count)}
            </Button>
            <p className="text-center text-base text-muted-foreground">Toma un par de minutos. Puedes seguir trabajando mientras tanto.</p>
          </div>
        </>
      )}
    </div>
  );
}
```

Revisa en `src/components/ui/button.tsx` que existan `size: 'lg'` y las variantes `outline` y `destructive`; si `destructive` no existe, usa la clase `bg-destructive text-white hover:bg-destructive/90`.

- [ ] **Step 3: La página**

`src/app/panel/publicar/page.tsx`:

```tsx
import { PublishReview, ReviewTitle } from '@/components/publish/publish-review';
import { NoAccess } from '@/components/shell/no-access';
import { can, requireMember } from '@/lib/session';

export default async function PublicarPage() {
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'web.publicar')) return <NoAccess />;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <ReviewTitle className="font-heading text-4xl" />
        <p className="text-muted-foreground">Revisa qué cambia en tu página antes de publicarlo.</p>
      </div>
      <PublishReview />
    </div>
  );
}
```

En `.env.example` agrega:

```
# Dirección de la web para el botón "Ver mi página" (local: la web corre en el 4321).
NEXT_PUBLIC_WEB_URL=http://localhost:4321
```

- [ ] **Step 4: Revisar tipos y lint**

Run: `pnpm exec tsc --noEmit` y `pnpm lint`
Expected: sin errores.

- [ ] **Step 5: Verla a mano**

Run: `pnpm dev`. Entra como la dueña, cambia el teléfono en Estudio y abre `http://localhost:3000/panel/publicar`. Debe verse el renglón "Cambió el teléfono del estudio" con "En tu página" y "Se verá así", el enlace "Regresar a como está en la página" (al tocarlo aparece el aviso con Deshacer) y el botón "Publicar 1 cambio". Al publicar: rueda y barra unos 3 segundos y luego la palomita "¡Listo!". Compara con el artifact.

- [ ] **Step 6: Commit**

```bash
git add src/components/publish/change-list.tsx src/components/publish/publish-review.tsx src/app/panel/publicar/page.tsx .env.example
git commit -m "Vas a publicar: antes y ahora, regresar, publicar y sus resultados"
```

---

### Task 12: El armazón (cabecera, barra del teléfono y tarjeta flotante)

**Files:**
- Create: `src/components/publish/publish-drawer.tsx`, `src/components/publish/publish-header.tsx`, `src/components/publish/publish-float.tsx`
- Modify: `src/components/shell/nav-items.ts`, `src/components/shell/nav-icons.ts`, `src/components/shell/shell.tsx`, `src/app/panel/page.tsx`, `tests/nav.test.ts`

- [ ] **Step 1: Prueba del menú que falla**

En `tests/nav.test.ts`:
- en la prueba "la barra del teléfono solo trae lo que se puede abrir, máximo 5", cambia la expectativa de la dueña por:

```ts
    expect(mobileBarItems(perms('duena')).map((i) => i.label)).toEqual(['Inicio', 'Estudio', 'Equipo', 'Galería', 'Publicar']);
```

- agrega dentro del `describe`:

```ts
  it('Publicar va en la barra del teléfono, no en el menú lateral', () => {
    expect(visibleItems(perms('duena')).map((i) => i.href)).not.toContain('/panel/publicar');
    expect(visibleItems(perms('coach')).map((i) => i.href)).not.toContain('/panel/publicar');
    expect(mobileBarItems(perms('coach')).map((i) => i.href)).not.toContain('/panel/publicar');
  });

  it('si no caben, Publicar se queda en la barra', () => {
    const all = new Set(NAV_ITEMS.flatMap((i) => i.anyOf ?? []));
    const bar = mobileBarItems(all);
    expect(bar).toHaveLength(5);
    expect(bar.at(-1)!.href).toBe('/panel/publicar');
  });
```

Run: `pnpm test tests/nav.test.ts`
Expected: FAIL (todavía no existe el destino Publicar).

- [ ] **Step 2: El destino Publicar**

En `src/components/shell/nav-items.ts`:
- cambia el tipo del icono: `export type NavIcon = 'home' | 'users' | 'store' | 'team' | 'gallery' | 'profile' | 'publish';`
- agrega al tipo `NavItem`:

```ts
  /** false = no va en el menú lateral de computadora (allá está la cabecera con Publicar). */
  sidebar?: boolean;
  /** Lo que lee el lector de pantalla después del número; por defecto "por revisar". */
  badgeLabel?: string;
```

- en `NAV_ITEMS`, antes de Usuarios, agrega:

```ts
  { href: '/panel/publicar', label: 'Publicar', description: 'Revisa tus cambios y publícalos en tu página', icon: 'publish', anyOf: ['web.publicar'], mobileBar: true, hideWhenLocked: true, sidebar: false, badgeLabel: 'sin publicar' },
```

- reemplaza `visibleItems` y `mobileBarItems` por:

```ts
/** Menú lateral (computadora): con candado o sin él, menos lo que se oculta sin permiso y lo que no va ahí. */
export function visibleItems(perms: ReadonlySet<PermissionKey>) {
  return NAV_ITEMS.filter((i) => i.sidebar !== false && (!i.hideWhenLocked || isAllowed(i, perms)));
}

const MOBILE_SLOTS = 5;
const PUBLISH_HREF = '/panel/publicar';

/** Barra del teléfono: solo lo que se puede abrir (en 5 espacios no caben candados). Si no cabe todo, Publicar se queda. */
export function mobileBarItems(perms: ReadonlySet<PermissionKey>) {
  const items = NAV_ITEMS.filter((i) => i.mobileBar && isAllowed(i, perms));
  if (items.length <= MOBILE_SLOTS) return items;
  const publish = items.filter((i) => i.href === PUBLISH_HREF);
  return [...items.filter((i) => i.href !== PUBLISH_HREF).slice(0, MOBILE_SLOTS - publish.length), ...publish];
}
```

En `src/components/shell/nav-icons.ts` agrega `Send` al import de `lucide-react` y `publish: Send,` al objeto.

En `src/app/panel/page.tsx`, cambia el filtro de los atajos por:

```ts
  const shortcuts = NAV_ITEMS.filter((i) => i.href !== '/panel' && i.sidebar !== false && isAllowed(i, member.permissions));
```

Run: `pnpm test tests/nav.test.ts`
Expected: PASS.

- [ ] **Step 3: El panel lateral**

`src/components/publish/publish-drawer.tsx`:

```tsx
'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { PublishReview, useReviewTitle } from './publish-review';

/** "Vas a publicar" en computadora: panel a la derecha, encima de la pantalla en la que estás. */
export function PublishDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const title = useReviewTitle();
  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-foreground/40" />
        <Dialog.Popup className="fixed inset-y-0 right-0 z-50 flex w-[min(36rem,100%)] flex-col border-l border-border bg-background shadow-2xl outline-none">
          <div className="flex items-start gap-3 border-b border-border px-6 py-5">
            <Dialog.Title className="flex-1 font-heading text-3xl">{title}</Dialog.Title>
            <Dialog.Close aria-label="Cerrar" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-secondary">
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5">
            <PublishReview />
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
```

Revisa los nombres de las partes en `node_modules/@base-ui/react/dialog` (Root, Portal, Backdrop, Popup, Title, Close) y la firma de `onOpenChange`; si difieren, ajusta y anótalo en el commit.

- [ ] **Step 4: La cabecera de computadora**

`src/components/publish/publish-header.tsx`:

```tsx
'use client';

import { Lock, Send } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { countText } from '@/lib/publish/messages';
import { PublishDrawer } from './publish-drawer';
import { usePublish } from './publish-provider';
import { Spinner } from './spinner';

/** Arriba del contenido en computadora: cómo está tu página y el botón Publicar. */
export function PublishHeader() {
  const { view } = usePublish();
  const [open, setOpen] = useState(false);
  const status = view.running
    ? 'publicando tus cambios…'
    : view.lastFailed
      ? 'no se pudo publicar la última vez; tus cambios siguen guardados'
      : view.lastDone
        ? `publicada ${view.lastDone.when}${view.lastDone.by ? `, por ${view.lastDone.by}` : ''}`
        : 'todavía no se ha publicado';
  return (
    <header className="flex min-h-16 flex-wrap items-center gap-4 border-b border-border bg-card px-10 py-3">
      <p className="flex min-w-0 flex-1 items-center gap-3 text-base text-muted-foreground">
        {view.running ? <Spinner className="size-5 border-2" /> : <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-primary" />}
        <span>
          <strong className="font-medium text-foreground">Tu página</strong> · {status}
        </span>
      </p>
      {view.canPublish ? (
        <>
          <span className="rounded-full bg-muted px-4 py-1.5 text-base font-medium">{view.count === 0 ? 'Todo publicado' : countText(view.count)}</span>
          <Button
            size="lg"
            aria-haspopup="dialog"
            onClick={() => setOpen(true)}
            className={view.count > 0 && !view.running ? 'rounded-full bg-foreground text-background hover:bg-foreground/90' : 'rounded-full'}
            variant={view.count > 0 && !view.running ? 'default' : 'outline'}
          >
            <Send className="size-5" aria-hidden />
            {view.running ? 'Publicando…' : 'Publicar'}
          </Button>
          <PublishDrawer open={open} onOpenChange={setOpen} />
        </>
      ) : view.count > 0 ? (
        <p className="flex items-center gap-2 text-base text-muted-foreground">
          <Lock className="size-4" aria-hidden />
          {countText(view.count)} · Una dueña los publica
        </p>
      ) : null}
    </header>
  );
}
```

- [ ] **Step 5: La tarjeta flotante del teléfono**

`src/components/publish/publish-float.tsx`:

```tsx
'use client';

import { CircleAlert, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { usePublish } from './publish-provider';
import { Spinner } from './spinner';

const PLACE = 'fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 rounded-2xl p-4 shadow-lg md:hidden';

/** En el teléfono, sobre la barra de abajo: "Publicando…" mientras dura, o el error con Reintentar. */
export function PublishFloat() {
  const pathname = usePathname();
  const { view, outcome, clearOutcome, publish, busy } = usePublish();
  // En la página de publicar el estado ya se ve completo.
  if (pathname === '/panel/publicar') return null;
  if (view.running) {
    return (
      <div role="status" className={`${PLACE} flex flex-wrap items-center gap-3 border border-border bg-card`}>
        <Spinner />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="font-medium">Publicando tu página…</p>
          <p className="text-base text-muted-foreground">Toma un par de minutos. Sigue trabajando.</p>
        </div>
        <div aria-hidden className="h-2 basis-full overflow-hidden rounded-full bg-secondary">
          <div className="luma-progress h-full w-2/5 rounded-full bg-foreground" />
        </div>
      </div>
    );
  }
  if (outcome?.type === 'fail') {
    return (
      <div role="alert" className={`${PLACE} flex flex-wrap items-center gap-3 border border-destructive/30 bg-[color-mix(in_oklab,var(--destructive)_10%,var(--background))]`}>
        <CircleAlert className="size-6 shrink-0 text-destructive" aria-hidden />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="font-medium">No se pudo publicar</p>
          <p className="text-base">Tus cambios siguen guardados.</p>
        </div>
        <button type="button" onClick={clearOutcome} aria-label="Ocultar este aviso" className="flex size-12 items-center justify-center rounded-full">
          <X className="size-5" aria-hidden />
        </button>
        <Button size="lg" variant="destructive" className="basis-full rounded-full" disabled={busy} onClick={() => void publish()}>
          Reintentar
        </Button>
      </div>
    );
  }
  return null;
}
```

- [ ] **Step 6: Ponerlas en el armazón**

En `src/components/shell/shell.tsx`:
- agrega los imports:

```ts
import { PublishFloat } from '@/components/publish/publish-float';
import { PublishHeader } from '@/components/publish/publish-header';
import { usePublish } from '@/components/publish/publish-provider';
import { Spinner } from '@/components/publish/spinner';
```

- en `NavEntry`, agrega `busy` a los props: `function NavEntry({ item, allowed, pathname, compact, badge, busy }: { item: NavItem; allowed: boolean; pathname: string; compact?: boolean; badge?: number; busy?: boolean })`
- dentro de la rama `compact` del enlace, cambia `<Icon className="size-5" aria-hidden />` por:

```tsx
          {busy ? <Spinner className="size-5 border-2" /> : <Icon className="size-5" aria-hidden />}
```

- cambia `<span>{item.label}</span>` (el del enlace) por `<span>{busy ? 'Publicando' : item.label}</span>`
- cambia los dos textos ` por revisar` del número por `{item.badgeLabel ?? 'por revisar'}` (deja el espacio o la coma que ya tenían delante: `, {badge} {item.badgeLabel ?? 'por revisar'}` y ` {item.badgeLabel ?? 'por revisar'}`)
- dentro de `Shell`, después de `const { count: unreadCount, … } = useUnreadCount(unread);`, agrega `const publish = usePublish();`
- en la barra inferior, cambia el `NavEntry` por:

```tsx
                <NavEntry
                  item={item}
                  allowed
                  pathname={pathname}
                  compact
                  badge={item.href === '/panel/publicar' ? publish.view.count || undefined : badges?.[item.href]}
                  busy={item.href === '/panel/publicar' && !!publish.view.running}
                />
```

- justo después del bloque `{viewAs && ( … )}` y antes del `<header className="… md:hidden">`, agrega:

```tsx
        <div className="hidden md:block">
          <PublishHeader />
        </div>
```

- justo después de `<main …>{children}</main>`, agrega `<PublishFloat />`

- [ ] **Step 7: Revisar tipos, lint y pruebas**

Run: `pnpm exec tsc --noEmit`, `pnpm lint` y `pnpm test`
Expected: sin errores.

- [ ] **Step 8: Verlo a mano**

Con `pnpm dev`, en computadora: arriba del contenido debe verse "Tu página · publicada …" y, con cambios, "1 cambio sin publicar" y Publicar, que abre el panel lateral. En la vista de teléfono (375 px): la barra de abajo trae Publicar con el número; al publicar dice "Publicando" con la rueda y aparece la tarjeta flotante. Con `PUBLISH_SIMULATED_FILE` en "falla" (escribe `falla` en `.publicar-simulado`), la tarjeta flotante muestra el error con Reintentar en el teléfono y un aviso con Reintentar en computadora. Borra el archivo al terminar.

- [ ] **Step 9: Commit**

```bash
git add src/components/publish/publish-drawer.tsx src/components/publish/publish-header.tsx src/components/publish/publish-float.tsx src/components/shell/nav-items.ts src/components/shell/nav-icons.ts src/components/shell/shell.tsx src/app/panel/page.tsx tests/nav.test.ts
git commit -m "Armazón: cabecera con Publicar en computadora, Publicar en la barra del teléfono y aviso flotante"
```

---

### Task 13: Inicio y el aviso para quien no publica

**Files:**
- Create: `src/components/publish/pending-card.tsx`, `src/components/publish/unpublished-note.tsx`
- Modify: `src/app/panel/page.tsx`, `src/app/panel/estudio/page.tsx`, `src/app/panel/equipo/page.tsx`, `src/app/panel/galeria/page.tsx`

Referencia visual: artboards "Inicio con cambios sin publicar" y "Puede cambiar la galería, no publicar".

- [ ] **Step 1: La tarjeta oscura de Inicio**

`src/components/publish/pending-card.tsx`:

```tsx
'use client';

import { Send } from 'lucide-react';
import Link from 'next/link';
import { usePublish } from './publish-provider';

const SHOWN = 4;

/** En Inicio, para quien publica: "Tienes N cambios sin publicar" con las frases y "Revisar y publicar". */
export function PendingCard() {
  const { view } = usePublish();
  if (!view.canPublish || view.count === 0 || view.running) return null;
  const shown = view.changes.slice(0, SHOWN);
  const rest = view.count - shown.length;
  return (
    <section aria-labelledby="sin-publicar" className="flex flex-col gap-5 rounded-3xl bg-foreground p-7 text-background shadow-xl">
      <div>
        <h2 id="sin-publicar" className="font-heading text-3xl">
          Tienes {view.count === 1 ? '1 cambio' : `${view.count} cambios`} sin publicar
        </h2>
        <p className="text-background/80">Ya están guardados. Todavía no se ven en tu página.</p>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {shown.map((c) => (
          <li key={c.id} className="rounded-xl bg-background/10 px-4 py-3">
            {c.summary}
          </li>
        ))}
      </ul>
      {rest > 0 && <p className="text-background/80">y {rest === 1 ? '1 más' : `${rest} más`}</p>}
      <Link href="/panel/publicar" className="inline-flex min-h-12 w-fit items-center gap-2 rounded-full bg-background px-6 font-medium text-foreground hover:bg-background/90">
        <Send className="size-5" aria-hidden />
        Revisar y publicar
      </Link>
    </section>
  );
}

/** En el teléfono no hay cabecera: Inicio dice cómo está la página. */
export function PublishStatusLine() {
  const { view } = usePublish();
  const text = view.running
    ? 'Tu página se está publicando…'
    : view.lastDone
      ? `Tu página se publicó ${view.lastDone.when}${view.lastDone.by ? `, por ${view.lastDone.by}` : ''}.`
      : null;
  return text ? <p className="text-base text-muted-foreground md:hidden">{text}</p> : null;
}
```

- [ ] **Step 2: El aviso para quien no publica**

`src/components/publish/unpublished-note.tsx`:

```tsx
'use client';

import { Lock } from 'lucide-react';
import { countText } from '@/lib/publish/messages';
import { usePublish } from './publish-provider';

/**
 * Para quien puede cambiar algo de la página pero no publicarla: lo guardado espera a una dueña.
 * `canEdit`: si la persona puede cambiar lo de esta pantalla (lo decide la página en el servidor).
 */
export function UnpublishedNote({ canEdit }: { canEdit: boolean }) {
  const { view } = usePublish();
  if (view.canPublish || view.count === 0 || !canEdit) return null;
  return (
    <div role="status" className="flex items-start gap-3 rounded-2xl bg-muted p-5">
      <Lock className="mt-1 size-5 shrink-0" aria-hidden />
      <div>
        <p className="font-medium">{countText(view.count)}</p>
        <p className="text-base text-muted-foreground">Ya están guardados. Una dueña los revisa y los publica en tu página.</p>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Ponerlos en las pantallas**

En `src/app/panel/page.tsx`:
- agrega `import { PendingCard, PublishStatusLine } from '@/components/publish/pending-card';` y `import { UnpublishedNote } from '@/components/publish/unpublished-note';`
- dentro del `<header>`, después del párrafo "Este es tu espacio en LÜMA.", agrega `<PublishStatusLine />`
- justo después del `</header>` agrega:

```tsx
      <PendingCard />
      <UnpublishedNote canEdit={can(member, 'estudio.editar') || can(member, 'equipo.editar') || can(member, 'galeria.editar')} />
```

En `src/app/panel/estudio/page.tsx`, `src/app/panel/equipo/page.tsx` y `src/app/panel/galeria/page.tsx`: importa `UnpublishedNote` y ponlo justo debajo del bloque del título (el `h1` y su párrafo), con `canEdit={can(member, 'estudio.editar')}`, `canEdit={can(member, 'equipo.editar')}` y `canEdit={can(member, 'galeria.editar')}` respectivamente. Si la página no tiene `can` importado, agrégalo desde `@/lib/session`; las tres ya leen `member` con `requireMember()`.

- [ ] **Step 4: Revisar tipos y lint, y verlo a mano**

Run: `pnpm exec tsc --noEmit` y `pnpm lint`
Expected: sin errores.

Con `pnpm dev`: como dueña, con un cambio guardado, Inicio muestra la tarjeta oscura con la frase y "Revisar y publicar". Desde "Usuarios" crea una persona con solo "Cambiar las fotos de la galería", entra con ella (o usa "Ver como"): en Galería e Inicio ve el aviso con candado y no ve Publicar.

- [ ] **Step 5: Commit**

```bash
git add src/components/publish/pending-card.tsx src/components/publish/unpublished-note.tsx src/app/panel/page.tsx src/app/panel/estudio/page.tsx src/app/panel/equipo/page.tsx src/app/panel/galeria/page.tsx
git commit -m "Inicio con los cambios sin publicar y aviso para quien no publica"
```

---

### Task 14: Mi perfil con lo publicado aparte

**Files:**
- Modify: `src/app/panel/mi-perfil/profile-data.ts`, `src/app/panel/mi-perfil/my-profile.tsx`
- Create: `tests/profile-data.test.ts`

- [ ] **Step 1: Prueba que falla**

`tests/profile-data.test.ts`:

```ts
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadProfileData } from '@/app/panel/mi-perfil/profile-data';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { syncCatalog } from '@/lib/permissions/service';
import { memoryStorage } from '@/lib/photos/storage';
import { getTeamMember, setTeamMemberVisible, updateTeamMember } from '@/lib/team/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});

async function coachDeGaby() {
  const coach = await makeMember(db, { role: 'coach' });
  const [gaby] = await db.select().from(teamMember).where(eq(teamMember.name, 'Gaby'));
  await db.update(teamMember).set({ userId: coach.id }).where(eq(teamMember.id, gaby.id));
  return { coach, gaby };
}

describe('Mi perfil: lo publicado', () => {
  it('trae lo que está hoy en la página aunque lo guardado sea distinto', async () => {
    const duena = await makeMember(db);
    const { coach, gaby } = await coachDeGaby();
    expect((await loadProfileData(db, coach))!.published).toEqual({ bio: gaby.bio, certification: gaby.certification, photoUrl: null });
    const m = (await getTeamMember(db, memoryStorage(), gaby.id))!;
    await updateTeamMember(db, duena, gaby.id, { name: m.name, role: m.role, certification: m.certification, bio: 'Bio nueva.', kind: m.kind, photoId: null }, { expectedVersion: m.version });
    const data = (await loadProfileData(db, coach))!;
    expect(data.member.bio).toBe('Bio nueva.');
    expect(data.published!.bio).toBe(gaby.bio);
  });

  it('si no está en la página publicada, no hay nada publicado que mostrar', async () => {
    const duena = await makeMember(db);
    const { coach, gaby } = await coachDeGaby();
    await setTeamMemberVisible(db, duena, gaby.id, false);
    const { refreshStartupPublication } = await import('@/lib/publish/startup');
    await refreshStartupPublication(db);
    expect((await loadProfileData(db, coach))!.published).toBeNull();
  });
});
```

Run: `pnpm test tests/profile-data.test.ts`
Expected: FAIL (`published` no existe en los datos de Mi perfil).

- [ ] **Step 2: Los datos**

En `src/app/panel/mi-perfil/profile-data.ts`:
- agrega los imports `import { lastDone } from '@/lib/publish/service';` y `import type { SiteSnapshot } from '@/lib/publish/site';`
- agrega al tipo `ProfileData`: `published: { bio: string; certification: string; photoUrl: string | null } | null;`
- en `loadProfileData`, después de `const { member, open, last } = data;`, agrega:

```ts
  const storage = getPhotoStorage();
  // Lo que hoy sale en la página para su ficha (de la última publicación buena), para mostrarlo aparte.
  const snap = (await lastDone(db))?.snapshot as SiteSnapshot | undefined;
  const pub = snap?.equipo.find((m) => m.id === member.id);
```

- agrega al objeto que devuelve (junto a `member`, `open` y `last`):

```ts
    published: pub ? { bio: pub.bio, certification: pub.certification, photoUrl: pub.photo ? storage.url(pub.photo.smallKey) : null } : null,
```

Run: `pnpm test tests/profile-data.test.ts`
Expected: PASS.

- [ ] **Step 3: La pantalla**

En `src/app/panel/mi-perfil/my-profile.tsx`:
- después de `const differs = …;` agrega:

```ts
  // Lo guardado (aprobado) es distinto de lo que hoy sale en la página: se muestran los dos.
  const published = profile.published;
  const savedDiffers = !!published && (published.bio !== member.bio || published.certification !== member.certification || published.photoUrl !== member.photoUrl);
```

- reemplaza la sección `<section aria-labelledby="perfil-now-title">…</section>` por:

```tsx
          {savedDiffers ? (
            <>
              <section aria-labelledby="perfil-web-title">
                <h2 id="perfil-web-title" className="mb-3 text-lg font-medium">
                  Hoy en tu página
                </h2>
                <WebTeamCard name={member.name} role={member.role} certification={published!.certification} bio={published!.bio} photoUrl={published!.photoUrl} />
              </section>
              <section aria-labelledby="perfil-now-title">
                <h2 id="perfil-now-title" className="mb-3 text-lg font-medium">
                  Al publicarse
                </h2>
                <p role="status" className="mb-3 rounded-2xl bg-secondary p-4 text-base">
                  Ya aprobaron estos cambios. Se verán en tu página cuando una dueña publique. No tienes que hacer nada más.
                </p>
                <WebTeamCard name={member.name} role={member.role} certification={member.certification} bio={member.bio} photoUrl={member.photoUrl} />
              </section>
            </>
          ) : (
            <section aria-labelledby="perfil-now-title">
              <h2 id="perfil-now-title" className="mb-3 text-lg font-medium">
                {published ? 'Así te ven hoy en tu página' : 'Tu perfil ahora'}
              </h2>
              <WebTeamCard name={member.name} role={member.role} certification={member.certification} bio={member.bio} photoUrl={member.photoUrl} />
            </section>
          )}
```

- [ ] **Step 4: Revisar tipos, lint y pruebas**

Run: `pnpm exec tsc --noEmit`, `pnpm lint` y `pnpm test`
Expected: sin errores. Si una prueba de Mi perfil existente buscaba el título "Tu perfil ahora", cámbiala a "Así te ven hoy en tu página" (con la publicación de arranque, ese es el título normal).

- [ ] **Step 5: Commit**

```bash
git add src/app/panel/mi-perfil/profile-data.ts src/app/panel/mi-perfil/my-profile.tsx tests/profile-data.test.ts
git commit -m "Mi perfil: lo que hoy sale en la página y, aparte, lo aprobado que falta publicar"
```

---

### Task 15: Pruebas en navegador de publicar

**Files:**
- Create: `tests/e2e/publicar.spec.ts`
- Modify: `playwright.config.ts`

- [ ] **Step 1: El simulador en las pruebas**

En `playwright.config.ts`, agrega al `env` del `webServer`:

```ts
      PUBLISH_PROVIDER: 'simulado',
      PUBLISH_SIMULATED_SECONDS: '2',
      PUBLISH_SIMULATED_FILE: '.publicar-simulado-e2e',
```

- [ ] **Step 2: Las pruebas**

`tests/e2e/publicar.spec.ts`:

```ts
import { rmSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { COACH, DUENA, visit } from './helpers';

// El servidor de pruebas lee este archivo (playwright.config): "falla" hace que la publicación termine mal.
const SIM = '.publicar-simulado-e2e';
const DONE = '¡Listo! Tu página ya está actualizada';
const PUBLISH_BUTTON = /^Publicar \d+ cambios?$/;

async function cambiarTelefono(page: Page, telefono: string) {
  await visit(page, '/panel/estudio');
  const contacto = page.getByRole('region', { name: 'Contacto' });
  await contacto.getByLabel('Teléfono').fill(telefono);
  await contacto.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Guardado', { exact: true })).toBeVisible();
}
const telefonoNuevo = () => `+52 998 ${String(Date.now()).slice(-7)}`;
const renglon = (page: Page) => page.getByRole('listitem').filter({ hasText: 'Cambió el teléfono del estudio' });

test.describe('publicar (dueña)', () => {
  test.use({ storageState: DUENA });
  test.afterEach(() => rmSync(SIM, { force: true }));

  test('revisa, regresa, deshace y publica', async ({ page }) => {
    const telefono = telefonoNuevo();
    await cambiarTelefono(page, telefono);
    await visit(page, '/panel/publicar');
    await expect(page.getByRole('heading', { level: 1, name: /^Vas a publicar/ })).toBeVisible();
    await expect(renglon(page)).toContainText(telefono);

    await renglon(page).getByRole('button', { name: 'Regresar a como está en la página' }).click();
    await expect(renglon(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(renglon(page)).toContainText(telefono);

    // Otras pruebas pudieron dejar una foto de la galería sin describir: entonces no se podría publicar.
    await expect(page.getByText('Antes de publicar:')).toHaveCount(0);
    await page.getByRole('button', { name: PUBLISH_BUTTON }).click();
    await expect(page.getByText('Publicando tu página…')).toBeVisible();
    await expect(page.getByRole('heading', { name: DONE })).toBeVisible({ timeout: 30_000 });

    const site = await (await page.request.get('/api/public/site')).json();
    expect(site.estudio.contacto.telefono).toBe(telefono);
  });

  test('si falla, los cambios siguen y se puede reintentar', async ({ page }) => {
    await cambiarTelefono(page, telefonoNuevo());
    writeFileSync(SIM, 'falla');
    await visit(page, '/panel/publicar');
    await page.getByRole('button', { name: PUBLISH_BUTTON }).click();
    await expect(page.getByRole('heading', { name: 'No se pudo publicar' })).toBeVisible({ timeout: 30_000 });
    await expect(renglon(page)).toBeVisible();

    rmSync(SIM, { force: true });
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('heading', { name: DONE })).toBeVisible({ timeout: 30_000 });
  });

  test('en computadora, la cabecera abre el panel lateral', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Solo computadora');
    await cambiarTelefono(page, telefonoNuevo());
    await page.getByRole('button', { name: 'Publicar', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: /^Vas a publicar/ })).toBeVisible();
    await expect(dialog.getByRole('listitem').filter({ hasText: 'Cambió el teléfono del estudio' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cerrar' }).click();
    await expect(dialog).toHaveCount(0);
  });

  test('en el teléfono, Publicar está en la barra de abajo', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Solo teléfono');
    await cambiarTelefono(page, telefonoNuevo());
    await page.getByRole('navigation', { name: 'Menú inferior' }).getByRole('link', { name: /^Publicar/ }).click();
    await expect(page).toHaveURL(/\/panel\/publicar$/);
    await expect(renglon(page)).toBeVisible();
  });
});

test.describe('Mi perfil (coach)', () => {
  test.use({ storageState: COACH });

  test('ve cómo sale hoy en la página', async ({ page }) => {
    await visit(page, '/panel/mi-perfil');
    await expect(page.getByRole('heading', { name: /^(Así te ven hoy en tu página|Hoy en tu página)$/ })).toBeVisible();
    // La coach no publica: no ve el botón ni la barra de Publicar.
    await expect(page.getByRole('link', { name: /^Publicar/ })).toHaveCount(0);
  });
});
```

Si el texto del aviso al guardar en Estudio no es exactamente "Guardado" (revisa `src/app/panel/estudio/use-setting-form.ts`), usa el que tenga.

- [ ] **Step 3: Correrlas**

Run: `pnpm test:e2e`
Expected: todas en verde, también las de 1A y 1B. Si alguna prueba anterior contaba los destinos de la barra del teléfono de la dueña, agrégale "Publicar". Si una prueba anterior deja una foto de la galería sin describir al terminar, haz que la describa al final para no bloquear Publicar.

- [ ] **Step 4: Commit**

```bash
git add tests/e2e/publicar.spec.ts playwright.config.ts
git commit -m "Pruebas en navegador: revisar, regresar, deshacer, publicar, error con Reintentar y Mi perfil"
```

---

### Task 16: Web — los datos del sistema y la copia guardada

Repo: `C:\Users\OMARCHI\Documents\Developer\luma\web`. Mismo comando de pnpm.

**Files:**
- Create: `src/data/sistema.json`, `src/data/sistema.ts`, `src/data/estudio.ts`, `tests/sistema.test.ts`

- [ ] **Step 1: Rama**

```bash
cd C:/Users/OMARCHI/Documents/Developer/luma/web
git checkout main
git checkout -b publicacion-1c
```

- [ ] **Step 2: La copia guardada (lo que hoy muestra la web)**

`src/data/sistema.json` (mismo formato que entrega `/api/public/site`; las fotos son las de `public/images`, así la web se ve igual el día que se conecte):

```json
{
  "formato": 1,
  "publicacion": { "numero": 0, "fecha": "2026-11-17T00:00:00.000Z" },
  "estudio": {
    "contacto": { "telefono": "+52 998 407 8307", "whatsapp": "529984078307", "correo": "lumapilates.cun@gmail.com" },
    "direccion": { "direccion": "Av. Las Torres MZA.30 Lote 01, Local 1 Altos, SM.523, CP 77535", "enlaceMapa": "https://maps.app.goo.gl/c5hfiXKgQQLLyUUUA" },
    "horario": { "renglones": [{ "dias": "Lunes a sábado", "horas": "6AM - 11AM · 5PM - 10PM" }, { "dias": "Domingo", "horas": "Cerrado" }] },
    "redes": { "instagram": "https://instagram.com/lumapilates.cun" },
    "reservas": { "enlaceReservas": "https://luma-pilates.as.me/" }
  },
  "equipo": [
    { "name": "Ximena", "role": "Co-Fundadora", "certification": "Barista UMAMI", "bio": "", "kind": "fundadora", "photo": { "small": "/images/instructoras/ximena-sm.webp", "large": "/images/instructoras/ximena.webp", "width": 2048, "height": 3072 } },
    { "name": "Valeria", "role": "Co-Fundadora", "certification": "Nutrióloga", "bio": "", "kind": "fundadora", "photo": { "small": "/images/instructoras/valeria-sm.webp", "large": "/images/instructoras/valeria.webp", "width": 2048, "height": 3072 } },
    { "name": "Angelia", "role": "Co-Fundadora", "certification": "Barista UMAMI", "bio": "Co-fundadora de LÜMA y barista de UMAMI, el café dentro del estudio. Cree que el bienestar va más allá del movimiento — también se disfruta en una buena taza.", "kind": "fundadora", "photo": { "small": "/images/instructoras/angelina-sm.webp", "large": "/images/instructoras/angelina.webp", "width": 2048, "height": 3072 } },
    { "name": "Mary Tere", "role": "Instructora", "certification": "Certificada en Pilates & Yoga", "bio": "Aporta una combinación única de fuerza y flexibilidad a cada clase. Su enfoque integral conecta cuerpo y mente.", "kind": "instructora", "photo": { "small": "/images/instructoras/mary-tere-sm.webp", "large": "/images/instructoras/mary-tere.webp", "width": 2048, "height": 3072 } },
    { "name": "Gaby", "role": "Instructora", "certification": "Pilates Reformer · Avalada por la SEP", "bio": "Combina fortalecimiento y flexibilidad en cada clase. Su energía y motivación hacen de cada sesión una experiencia transformadora.", "kind": "instructora", "photo": { "small": "/images/instructoras/gaby-sm.webp", "large": "/images/instructoras/gaby.webp", "width": 2048, "height": 3072 } },
    { "name": "Vero", "role": "Instructora", "certification": "Certificada en Pilates Reformer", "bio": "Aporta dedicación y calidez a cada clase. Su compromiso con el movimiento consciente inspira a conectar con tu cuerpo.", "kind": "instructora", "photo": { "small": "/images/instructoras/vero-catzin-sm.webp", "large": "/images/instructoras/vero-catzin.webp", "width": 2048, "height": 3072 } },
    { "name": "Valeria de Santiago Ruiz", "role": "Instructora", "certification": "Pilates Reformer", "bio": "Cree que el Pilates es para todos y que LÜMA es un espacio seguro, tranquilo y divertido para moverte a tu ritmo.", "kind": "instructora", "photo": { "small": "/images/instructoras/valeria-de-santiago-ruiz-sm.webp", "large": "/images/instructoras/valeria-de-santiago-ruiz.webp", "width": 2048, "height": 3072 } },
    { "name": "Andrea Silva Tappan", "role": "Instructora", "certification": "Pilates Reformer", "bio": "Le encantan Disney, Glee, cantar en el coche, el mar y los amaneceres. La motivan su familia, sus perritos y la versión de sí misma que quiere llegar a ser.", "kind": "instructora", "photo": { "small": "/images/instructoras/andrea-silva-tappan-sm.webp", "large": "/images/instructoras/andrea-silva-tappan.webp", "width": 2048, "height": 3072 } }
  ],
  "galeria": [
    { "slot": 1, "alt": "Arcos y diseño interior del estudio LÜMA", "photo": { "small": "/images/studio/studio-arcos-sm.webp", "large": "/images/studio/studio-arcos.webp", "width": 1920, "height": 2560 } },
    { "slot": 2, "alt": "Grupo de alumnas en el estudio LÜMA Pilates", "photo": { "small": "/images/estudio/grupo-alumnas-estudio-sm.webp", "large": "/images/estudio/grupo-alumnas-estudio.webp", "width": 2560, "height": 1704 } },
    { "slot": 3, "alt": "Reformers en el estudio LÜMA Pilates", "photo": { "small": "/images/studio/studio-reformers-sm.webp", "large": "/images/studio/studio-reformers.webp", "width": 1920, "height": 2560 } }
  ]
}
```

Revisa contra `src/config/site.ts` y `src/config/content.ts` (`team`) que los textos sean idénticos.

- [ ] **Step 3: Prueba que falla**

`tests/sistema.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import copia from '../src/data/sistema.json';
import { SistemaError, loadSistema, parseSistema } from '../src/data/sistema';

const datos = { ...copia, publicacion: { numero: 7, fecha: '2026-11-18T10:00:00.000Z' } };
const responde = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));
const caido = vi.fn(async () => {
  throw new Error('ECONNREFUSED');
});
const callado = () => {};

describe('datos del sistema', () => {
  it('la copia guardada tiene el formato que espera la web', () => {
    expect(parseSistema(copia)).not.toBeNull();
  });

  it('rechaza datos con otra forma', () => {
    expect(parseSistema({ ...copia, formato: 2 })).toBeNull();
    expect(parseSistema({ ...copia, equipo: [{ name: 'Sin foto' }] })).toBeNull();
    expect(parseSistema({ ...copia, galeria: copia.galeria.slice(0, 2) })).toBeNull();
  });

  it('build de publicación: pide esa publicación y usa sus datos', async () => {
    const f = responde(datos);
    const s = await loadSistema({ SISTEMA_URL: 'http://sistema/', PUBLICACION: '7' }, f, callado);
    expect(s.publicacion.numero).toBe(7);
    expect(f).toHaveBeenCalledWith('http://sistema/api/public/site?publicacion=7', expect.anything());
  });

  it('build de publicación sin sistema: falla y no se sube nada', async () => {
    const env = { SISTEMA_URL: 'http://sistema', PUBLICACION: '7' };
    await expect(loadSistema(env, caido, callado)).rejects.toBeInstanceOf(SistemaError);
    await expect(loadSistema(env, responde({ error: 'x' }, 500), callado)).rejects.toBeInstanceOf(SistemaError);
    await expect(loadSistema(env, responde({ formato: 1 }), callado)).rejects.toBeInstanceOf(SistemaError);
    await expect(loadSistema(env, responde({ ...datos, publicacion: { numero: 6, fecha: '' } }), callado)).rejects.toBeInstanceOf(SistemaError);
    await expect(loadSistema({ PUBLICACION: '7' }, responde(datos), callado)).rejects.toBeInstanceOf(SistemaError);
  });

  it('build de código: pide lo último publicado y, si no contesta, usa la copia', async () => {
    const f = responde(datos);
    expect((await loadSistema({ SISTEMA_URL: 'http://sistema' }, f, callado)).publicacion.numero).toBe(7);
    expect(f).toHaveBeenCalledWith('http://sistema/api/public/site', expect.anything());
    const avisos: string[] = [];
    const s = await loadSistema({ SISTEMA_URL: 'http://sistema' }, caido, (m) => avisos.push(m));
    expect(s.publicacion.numero).toBe(0);
    expect(avisos[0]).toContain('copia guardada');
    expect((await loadSistema({}, caido, callado)).publicacion.numero).toBe(0);
  });
});
```

Run: `pnpm exec vitest run tests/sistema.test.ts`
Expected: FAIL (no existe `src/data/sistema.ts`).

- [ ] **Step 4: Pedir y revisar los datos**

`src/data/sistema.ts`:

```ts
// Los datos que la dueña edita en el sistema (contacto, horario, equipo y galería).
// En cada build se piden a la puerta pública del sistema; si no contesta, ver loadSistema.
import copia from './sistema.json';

export type Foto = { small: string; large: string; width: number; height: number };
export type Persona = { name: string; role: string; certification: string; bio: string; kind: 'fundadora' | 'instructora'; photo: Foto | null };
export type Espacio = { slot: number; alt: string; photo: Foto | null };
export type Sistema = {
  formato: 1;
  publicacion: { numero: number; fecha: string };
  estudio: {
    contacto: { telefono: string; whatsapp: string; correo: string };
    direccion: { direccion: string; enlaceMapa: string };
    horario: { renglones: { dias: string; horas: string }[] };
    redes: { instagram: string };
    reservas: { enlaceReservas: string };
  };
  equipo: Persona[];
  galeria: Espacio[];
};

/** El build falla a propósito: la página publicada se queda como estaba. */
export class SistemaError extends Error {}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isFoto = (v: unknown) => v === null || (isObj(v) && isStr(v.small) && isStr(v.large) && typeof v.width === 'number' && typeof v.height === 'number');

/** Revisa la forma completa; cualquier diferencia cuenta como "el sistema no contestó". */
export function parseSistema(v: unknown): Sistema | null {
  if (!isObj(v) || v.formato !== 1 || !isObj(v.publicacion) || typeof v.publicacion.numero !== 'number') return null;
  const e = v.estudio;
  if (!isObj(e)) return null;
  const { contacto, direccion, horario, redes, reservas } = e;
  if (!isObj(contacto) || !isStr(contacto.telefono) || !isStr(contacto.whatsapp) || !isStr(contacto.correo)) return null;
  if (!isObj(direccion) || !isStr(direccion.direccion) || !isStr(direccion.enlaceMapa)) return null;
  if (!isObj(horario) || !Array.isArray(horario.renglones) || !horario.renglones.every((r) => isObj(r) && isStr(r.dias) && isStr(r.horas))) return null;
  if (!isObj(redes) || !isStr(redes.instagram) || !isObj(reservas) || !isStr(reservas.enlaceReservas)) return null;
  const personaOk = (p: unknown) =>
    isObj(p) && isStr(p.name) && isStr(p.role) && isStr(p.certification) && isStr(p.bio) && (p.kind === 'fundadora' || p.kind === 'instructora') && isFoto(p.photo);
  if (!Array.isArray(v.equipo) || !v.equipo.every(personaOk)) return null;
  if (!Array.isArray(v.galeria) || v.galeria.length !== 3 || !v.galeria.every((g) => isObj(g) && typeof g.slot === 'number' && isStr(g.alt) && isFoto(g.photo))) return null;
  return v as unknown as Sistema;
}

/**
 * - `SISTEMA_URL`: dirección del sistema. `PUBLICACION`: número que manda el botón Publicar.
 * - Build de una publicación: si el sistema no contesta o los datos no sirven, falla (no se sube nada).
 * - Build de código: pide lo último publicado; si no contesta, usa la copia guardada y lo avisa.
 */
export async function loadSistema(
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
  log: (message: string) => void = console.warn,
): Promise<Sistema> {
  const url = env.SISTEMA_URL?.trim().replace(/\/$/, '');
  const pub = env.PUBLICACION?.trim() || null;

  const fallback = (why: string): Sistema => {
    if (pub) throw new SistemaError(`Publicación ${pub}: ${why}. No se sube la página.`);
    log(`[sistema] ${why}. Se usa la copia guardada (src/data/sistema.json).`);
    const c = parseSistema(copia);
    if (!c) throw new SistemaError('La copia guardada (src/data/sistema.json) no tiene el formato esperado.');
    return c;
  };

  if (!url) return fallback('falta SISTEMA_URL');
  let data: unknown;
  let problem: string | null = null;
  try {
    const res = await fetchImpl(`${url}/api/public/site${pub ? `?publicacion=${encodeURIComponent(pub)}` : ''}`, { signal: AbortSignal.timeout(15_000) });
    if (res.ok) data = await res.json();
    else problem = `el sistema respondió ${res.status}`;
  } catch (err) {
    problem = `el sistema no contestó (${err instanceof Error ? err.message : String(err)})`;
  }
  if (problem) return fallback(problem);
  const s = parseSistema(data);
  if (!s) return fallback('los datos del sistema no tienen el formato esperado');
  if (pub && String(s.publicacion.numero) !== pub) return fallback(`el sistema entregó la publicación ${s.publicacion.numero}`);
  return s;
}

let cached: Promise<Sistema> | undefined;
/** Una sola consulta por build, la compartan las páginas que la compartan. */
export function getSistema() {
  return (cached ??= loadSistema());
}
```

`src/data/estudio.ts`:

```ts
import { getSistema, type Foto } from './sistema';

/** Contacto, dirección, horario, redes y reservas con los nombres que usan las páginas. */
export async function getEstudio() {
  const { estudio } = await getSistema();
  const reservas = estudio.reservas.enlaceReservas;
  return {
    phone: estudio.contacto.telefono,
    whatsapp: estudio.contacto.whatsapp,
    whatsappUrl: `https://wa.me/${estudio.contacto.whatsapp}`,
    email: estudio.contacto.correo,
    address: estudio.direccion.direccion,
    mapUrl: estudio.direccion.enlaceMapa,
    horario: estudio.horario.renglones,
    /** Vacío si el estudio no tiene Instagram: las páginas no muestran el enlace. */
    instagram: estudio.redes.instagram,
    /** Siempre con "/" al final: Precios le pega "schedule.php…". */
    reservasUrl: reservas.endsWith('/') ? reservas : `${reservas}/`,
  };
}

export async function getEquipo() {
  return (await getSistema()).equipo;
}

export async function getGaleria() {
  return (await getSistema()).galeria;
}

const CARD_COLORS = ['bg-luma-sand', 'bg-luma-brisa', 'bg-luma-arcilla'] as const;
/** El color de fondo de cada tarjeta se alterna por posición (el sistema no lo guarda). */
export const cardColor = (i: number) => CARD_COLORS[i % CARD_COLORS.length];

/** `srcset` con la versión chica (lado largo 960 px, como la guarda el sistema) y la grande. */
export function srcsetOf(photo: Foto) {
  const smallWidth = Math.round((photo.width * 960) / Math.max(photo.width, photo.height));
  return `${photo.small} ${smallWidth}w, ${photo.large} ${photo.width}w`;
}
```

- [ ] **Step 5: Correr la prueba**

Run: `pnpm exec vitest run tests/sistema.test.ts`
Expected: PASS. Si TypeScript se queja del `import copia from './sistema.json'`, revisa que `tsconfig.json` (que extiende el de Astro) tenga `resolveJsonModule`; los de Astro lo traen.

- [ ] **Step 6: Commit**

```bash
git add src/data tests/sistema.test.ts
git commit -m "Datos del sistema: se piden en cada build, con copia guardada para builds de código"
```

---

### Task 17: Web — las páginas leen el sistema

**Files:**
- Modify: `src/config/site.ts`, `src/config/content.ts`, `src/components/Footer.astro`, `src/components/Header.astro`, `src/components/clases/ClasesHero.astro`, `src/components/clases/NuestraClase.astro`, `src/components/clases/Precios.astro`, `src/pages/contacto.astro`, `src/pages/privacidad.astro`, `src/pages/terminos.astro`, `src/layouts/Layout.astro`, `src/components/Instructors.astro`, `src/components/ui/TeamGrid.astro`, `src/components/nosotras/ConoceAlEquipo.astro`, `src/components/Gallery.astro`, `tests/build-output.test.ts`

- [ ] **Step 1: Pruebas del resultado que cambian**

En `tests/build-output.test.ts`:
- cambia `expect(html).toContain('Lun - Sáb: 6AM - 11AM');` por `expect(html).toContain('Lunes a sábado: 6AM - 11AM');` y el nombre de esa prueba por `'%s footer shows the hours from the system'`.
- agrega al final:

```ts
describe('Datos del sistema', () => {
  test('el equipo sale de los datos del sistema, con sus fotos', () => {
    const html = readPage('nosotras/index.html');
    for (const name of ['Ximena', 'Gaby', 'Andrea Silva Tappan']) expect(html).toContain(name);
    expect(html).toContain('/images/instructoras/gaby-sm.webp');
  });

  test('la galería de la home trae sus 3 fotos con su descripción', () => {
    const html = readPage('index.html');
    expect(html).toContain('alt="Arcos y diseño interior del estudio LÜMA"');
    expect(html).toContain('alt="Reformers en el estudio LÜMA Pilates"');
  });
});
```

Run: `pnpm test`
Expected: FAIL en la prueba del horario (la web todavía dice "Lun - Sáb").

- [ ] **Step 2: Lo que sale de `site.ts`**

En `src/config/site.ts` borra `phone`, `whatsapp`, `email`, `whatsappUrl`, `location.address`, `location.mapUrl`, `hours`, `social` y `links`, y agrega arriba del objeto este comentario:

```ts
// Contacto, dirección, horario, redes y enlace de reservas ya no viven aquí: los edita la dueña en el
// sistema y se leen en cada build (src/data/estudio.ts). Aquí queda lo que no cambia desde el panel.
```

En `src/config/content.ts`, en las tres entradas de `pricingPlans` que tienen `directUrl: siteConfig.links.acuityUrl,`, cámbialo por `useBookingLink: true,`. Si `siteConfig` ya no se usa en ese archivo, quita su import.

- [ ] **Step 3: Contacto, horario, redes y reservas**

En cada uno de estos archivos agrega en el frontmatter `import { getEstudio } from '<ruta>/data/estudio';` (con la ruta relativa correcta) y `const estudio = await getEstudio();`, y reemplaza según la tabla. Quita el import de `siteConfig` si ya no se usa.

| Antes | Después |
| --- | --- |
| `siteConfig.phone` | `estudio.phone` |
| `siteConfig.whatsapp` | `estudio.whatsapp` |
| `siteConfig.whatsappUrl` | `estudio.whatsappUrl` |
| `siteConfig.email` | `estudio.email` |
| `siteConfig.location.address` | `estudio.address` |
| `siteConfig.location.mapUrl` | `estudio.mapUrl` |
| `siteConfig.social.instagram` | `estudio.instagram` |
| `siteConfig.links.acuityUrl` | `estudio.reservasUrl` |

Archivos: `Footer.astro`, `Header.astro`, `ClasesHero.astro`, `NuestraClase.astro`, `Precios.astro`, `contacto.astro`, `privacidad.astro`, `terminos.astro`, `Layout.astro`. Confirma con `grep -rn "siteConfig\.\(phone\|whatsapp\|email\|location\.address\|location\.mapUrl\|hours\|social\|links\)" src` que no quede ninguno.

Casos especiales:
- **`Footer.astro`**, horario: reemplaza los dos `<p>` de "Lun - Sáb" y "Domingo" por:

```astro
{estudio.horario.map((r) => <p class="text-lg text-white/80">{r.dias}: {r.horas}</p>)}
```

- **Instagram vacío** (`Footer.astro`, `Header.astro`, `Layout.astro`): envuelve el enlace en `{estudio.instagram && (…)}`; en `Layout.astro`, en el arreglo `sameAs`, usa `[estudio.instagram, estudio.whatsappUrl].filter(Boolean)`.
- **`contacto.astro`**: en la tarjeta "Ubicación" cambia `value="Av. Las Torres MZA.30 Lote 01, Local 1 Altos, SM.523, Cancún"` por `value={estudio.address}`; en la tarjeta "Horarios" usa `value={`${estudio.horario[0].dias}: ${estudio.horario[0].horas}`}` y `subValue={estudio.horario.slice(1).map((r) => `${r.dias}: ${r.horas}`).join(' · ')}`.
- **`Precios.astro`**: `const acuityBase = estudio.reservasUrl;` y en `getPlanUrl` cambia el bloque de `directUrl` por:

```ts
  if ('useBookingLink' in plan && plan.useBookingLink) {
    return estudio.reservasUrl;
  }
```

- **`Layout.astro`**: el JSON-LD de horario (`openDays`, `openingHoursSpecification`) y la dirección desglosada se quedan en código (necesitan horas de 24 h y campos sueltos); cambia el comentario `// Studio hours: … (see siteConfig.hours)` por `// Horario en 24 h para buscadores; el texto que se ve sale del sistema (src/data/estudio.ts).`

- [ ] **Step 4: Equipo y galería**

`src/layouts/Layout.astro`: cambia el import de `team` por `import { getEquipo } from '../data/estudio';` y la línea de `founderNames` por:

```ts
const founderNames = (await getEquipo()).filter((member) => member.kind === 'fundadora').map((member) => member.name);
```

`src/components/ui/TeamGrid.astro`: cambia la interfaz y la foto:

```astro
---
// TeamGrid - Horizontal-scroll team member cards with text over the photo
import type { Foto } from '../../data/sistema';
import { srcsetOf } from '../../data/estudio';

interface TeamMember {
  name: string;
  role: string;
  certification: string;
  color?: string;
  photo: Foto | null;
}
```

y dentro de la tarjeta reemplaza el bloque `{member.image ? ( <img … /> ) : ( … )}` por:

```astro
          {member.photo ? (
            <img
              src={member.photo.small}
              srcset={srcsetOf(member.photo)}
              sizes="(max-width: 768px) 80vw, (max-width: 1024px) 30vw, 22vw"
              alt={`${member.name} — ${member.role} en LÜMA Pilates`}
              class="w-full h-full object-cover"
              loading="lazy"
              decoding="async"
              width={member.photo.width}
              height={member.photo.height}
            />
          ) : (
            <div class="w-full h-full flex items-center justify-center">
              <span class="text-luma-charcoal text-sm" aria-hidden="true">Foto</span>
            </div>
          )}
```

`src/components/Instructors.astro`: cambia `import { instructors } from '../config/content';` por `import { cardColor, getEquipo } from '../data/estudio';` y agrega en el frontmatter:

```ts
const instructors = (await getEquipo()).filter((m) => m.kind === 'instructora').map((m, i) => ({ ...m, color: cardColor(i) }));
```

`src/components/nosotras/ConoceAlEquipo.astro`: cambia `import { team } from '../../config/content';` por `import { cardColor, getEquipo, srcsetOf } from '../../data/estudio';`, agrega `const team = (await getEquipo()).map((m, i) => ({ ...m, color: cardColor(i) }));` antes de `teamSchema`, y en la tarjeta reemplaza el `<img … />` por:

```astro
              {member.photo ? (
                <img
                  src={member.photo.small}
                  srcset={srcsetOf(member.photo)}
                  sizes="(max-width: 768px) 80vw, (max-width: 1024px) 30vw, 22vw"
                  alt={`${member.name} — ${member.role} en LÜMA Pilates`}
                  class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 group-focus-within:scale-105"
                  loading="lazy"
                  decoding="async"
                  width={member.photo.width}
                  height={member.photo.height}
                />
              ) : (
                <div class:list={['w-full h-full', member.color]} />
              )}
```

Si `team` en `content.ts` ya no lo usa nadie (`grep -rn "team\b\|instructors" src`), borra `instructors` y `team` de `content.ts`.

`src/components/Gallery.astro`: agrega el frontmatter (con el comentario que ya tiene):

```astro
---
// Gallery Section - Studio showcase
import { getGaleria, srcsetOf } from '../data/estudio';

const slots = await getGaleria();
const slot = (n: number) => slots.find((s) => s.slot === n)!;
---
```

y reemplaza cada `<img … />` de los tres espacios por su versión con datos (cambia `1` por `2` y `3` en los otros dos, conservando su `sizes` y su `<div>` contenedor):

```astro
        {slot(1).photo && (
          <img
            src={slot(1).photo!.small}
            srcset={srcsetOf(slot(1).photo!)}
            sizes="(max-width: 768px) 50vw, 50vw"
            alt={slot(1).alt}
            class="w-full h-full object-cover"
            loading="lazy"
            decoding="async"
            width={slot(1).photo!.width}
            height={slot(1).photo!.height}
          />
        )}
```

- [ ] **Step 5: Construir y correr las pruebas**

Run: `pnpm lint` y `pnpm test`
Expected: lint limpio; el build usa la copia guardada (sale el aviso "[sistema] falta SISTEMA_URL. Se usa la copia guardada") y todas las pruebas pasan.

- [ ] **Step 6: Verla igual que antes**

Run: `pnpm dev` (en `web\`). Revisa en `http://localhost:4321` la home (galería e instructoras), Nosotras (equipo con bios), Clases (botones de reservar) y Contacto: deben verse igual que en `main`, salvo el horario, que ahora dice "Lunes a sábado: …". Revisa también los dos espacios "cuadrados" de la galería en computadora: si las fotos del sistema (cuadradas) se recortan feo en esos huecos más anchos que altos, anótalo como pendiente para 1D en vez de cambiar el diseño aquí.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "La web lee del sistema el contacto, el horario, las redes, el equipo y la galería"
```

---

### Task 18: Web — el workflow acepta la publicación y guarda la copia

**Files:**
- Modify: `.github/workflows/pages-deploy.yml`, `README.md` (de la web)

- [ ] **Step 1: El workflow**

Reemplaza `.github/workflows/pages-deploy.yml` por:

```yaml
name: Deploy Pages
# El botón Publicar del sistema busca su corrida por este nombre ("Publicación 12").
run-name: ${{ inputs.publicacion && format('Publicación {0}', inputs.publicacion) || format('Despliegue de {0}', github.ref_name) }}

on:
  push:
    branches: [main]
  workflow_dispatch:
    inputs:
      publicacion:
        description: Número de publicación del sistema (lo manda el botón Publicar)
        required: false
        type: string

permissions:
  # Para guardar la copia de los datos publicados (src/data/sistema.json).
  contents: write

concurrency:
  group: pages-deploy-${{ github.ref }}
  # Una publicación en curso no se cancela si llega un push: el push espera su turno.
  cancel-in-progress: false

jobs:
  deploy:
    runs-on: ubuntu-latest
    env:
      SISTEMA_URL: ${{ vars.SISTEMA_URL }}
      PUBLICACION: ${{ inputs.publicacion }}
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4

      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: pnpm

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Build and test
        run: pnpm test

      - name: Select Pages branch
        id: deploy-target
        run: |
          if [ "${GITHUB_REF_NAME}" = "main" ]; then
            echo "pages_branch=main" >> "$GITHUB_OUTPUT"
          else
            echo "pages_branch=dev" >> "$GITHUB_OUTPUT"
          fi

      - name: Deploy to Cloudflare Pages
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN_LUMA }}
          CLOUDFLARE_ACCOUNT_ID: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
        run: >-
          npx wrangler@4.81.0 pages deploy dist
          --project-name luma-web
          --branch ${{ steps.deploy-target.outputs.pages_branch }}
          --commit-dirty=true

      # Después de publicar bien, la copia guardada se pone al día para los builds de código.
      # El push lo hace el token propio de GitHub, que no vuelve a disparar este workflow.
      - name: Guardar la copia de los datos publicados
        if: ${{ inputs.publicacion != '' && github.ref_name == 'main' }}
        run: |
          curl -fsS "$SISTEMA_URL/api/public/site?publicacion=$PUBLICACION" \
            | node -e "const fs=require('fs');const d=JSON.parse(fs.readFileSync(0,'utf8'));fs.writeFileSync('src/data/sistema.json', JSON.stringify(d,null,2)+'\n')"
          if git diff --quiet -- src/data/sistema.json; then
            echo "La copia ya estaba al día."
            exit 0
          fi
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add src/data/sistema.json
          git commit -m "Copia de los datos de la publicación $PUBLICACION"
          git push
```

`vars.SISTEMA_URL` es una variable del repo que se pone en 1D, cuando el sistema esté en internet. Mientras tanto, los builds de código usan la copia y los de publicación fallan (que es lo correcto: todavía no hay sistema que publique).

- [ ] **Step 2: Revisar el YAML**

Run: `npx -y yaml-lint@1.7.0 .github/workflows/pages-deploy.yml`
Expected: sin errores. Ábrelo y confirma que el paso de Cloudflare quedó igual que antes.

- [ ] **Step 3: README de la web**

En `README.md` de la web agrega una sección:

```markdown
## Datos del sistema

Contacto, dirección, horario, redes, enlace de reservas, equipo y galería los edita la dueña en el sistema (`luma-reservas`).
En cada build, `src/data/sistema.ts` los pide a `SISTEMA_URL/api/public/site`:

- Build de una publicación (`PUBLICACION=N`, lo manda el botón Publicar): si el sistema no contesta, el build falla y la página publicada se queda como estaba.
- Build de código (un push): pide lo último publicado; si no contesta, usa la copia `src/data/sistema.json` (el workflow la pone al día después de cada publicación).

Para construir en local contra el sistema local: `SISTEMA_URL=http://localhost:3000 pnpm build`.
```

- [ ] **Step 4: Commit**

```bash
git add .github/workflows/pages-deploy.yml README.md
git commit -m "El despliegue acepta la publicación del sistema y guarda la copia de los datos"
git log --format=%B main..HEAD | grep -ci claude
```

Expected del último comando: `0`.

---

### Task 19: README, pendientes para 1D y verificación final

Repo: `C:\Users\OMARCHI\Documents\Developer\luma\reservas`.

**Files:**
- Modify: `README.md`, `docs/superpowers/plans/2026-11-17-nucleo-1c-publicacion.md` (este plan)

- [ ] **Step 1: README del sistema**

En `README.md`:
- en el primer párrafo agrega "publicar la página con su resumen de cambios" a la lista de lo que hace el panel;
- en la tabla de variables agrega:

| Variable | Para qué | Local | Producción |
| --- | --- | --- | --- |
| `PUBLISH_PROVIDER` | `simulado` (termina solo a los pocos segundos) o `github` | opcional (sin ella, simulado) | obligatoria |
| `PUBLISH_SIMULATED_SECONDS`, `PUBLISH_SIMULATED_FILE` | Cuánto tarda el simulador y el archivo que lo hace fallar (`falla` o `no-dispara`) | opcional | no |
| `GITHUB_TOKEN_PUBLICAR`, `GITHUB_REPO`, `GITHUB_WORKFLOW`, `GITHUB_BRANCH` | Token (solo Actions de `luma-web`), repo, workflow (`pages-deploy.yml`) y rama (`main`) | no | con `github` |
| `NEXT_PUBLIC_WEB_URL` | Dirección de la web para "Ver mi página" | opcional | recomendada |

- agrega una sección:

```markdown
## Publicar

- Cada publicación congela una copia de lo que sale en la página (tabla `publication`). "Sin publicar" es la diferencia entre lo guardado y la última copia buena (`src/lib/publish/diff.ts`).
- Al sembrar se crea la publicación de arranque con lo que hoy muestra la web; `fotos:importar` la pone al día mientras sea la única.
- Publicar dispara el workflow de `luma-web` y el panel pregunta cómo va cada pocos segundos; a los 15 minutos sin terminar cuenta como falla.
- `/api/public/site` es la puerta que lee la web: sin número, la última publicación lista; con `?publicacion=N`, esa copia.
- Para ver la web local con lo publicado: con `pnpm dev` corriendo aquí, en `..\web` corre `SISTEMA_URL=http://localhost:3000 pnpm build` y `pnpm preview`.
```

- [ ] **Step 2: Pendientes para 1D**

Al final de este plan, en "Qué queda para 1D", agrega lo que haya salido al ejecutar 1C.

- [ ] **Step 3: Verificación completa**

En `reservas\`:

```bash
pnpm lint
pnpm exec tsc --noEmit
pnpm test
pnpm test:e2e
pnpm build
git log --format=%B main..HEAD | grep -ci claude
```

En `web\`:

```bash
pnpm lint
pnpm test
git log --format=%B main..HEAD | grep -ci claude
```

Expected: todo en verde y los dos últimos comandos dan `0`.

- [ ] **Step 4: Prueba a mano (cierre de 1C)**

1. En `reservas\`: `pnpm dev`. Entra como la dueña.
2. Cambia el teléfono en Estudio y la foto de una coach en Equipo.
3. En Inicio debe aparecer "Tienes 2 cambios sin publicar". Toca "Revisar y publicar", revisa el antes y el ahora, regresa un cambio, toca Deshacer y publica. Espera la palomita "¡Listo!".
4. En `web\`: `SISTEMA_URL=http://localhost:3000 pnpm build` y `pnpm preview`. La página local debe mostrar el teléfono nuevo y la foto nueva.
5. Repite el paso 3 en la vista de teléfono (375 px) con otro cambio.
6. Escribe `falla` en `reservas\.publicar-simulado`, publica y revisa el mensaje de error y Reintentar. Borra el archivo.

Todo sin texto técnico en pantalla.

- [ ] **Step 5: Commit**

```bash
git add README.md docs/superpowers/plans/2026-11-17-nucleo-1c-publicacion.md
git commit -m "README de publicar y pendientes para 1D"
```

---

## Qué queda para 1D

- **Producción del sistema:** Railway (Postgres con recuperación a un punto en el tiempo, un solo ambiente; verificar costo), variables obligatorias (incluida `PUBLISH_PROVIDER=github`), migraciones y `db:seed` en cada despliegue, scripts disponibles sin devDependencies.
- **R2 real:** bucket con dominio público (`R2_PUBLIC_URL`) y prueba de `r2Storage`; `fotos:importar` contra R2.
- **Correo real:** proveedor (Resend u otro) verificado con límites y precio oficiales.
- **Publicar en producción:** rechazar o avisar `PUBLISH_PROVIDER=simulado` en producción (`.env.example` lo trae y `checkEnv` lo acepta: la dueña vería ¡Listo! sin que nada se despliegue).
- **GitHub:** token de grano fino solo con Actions (lectura y escritura) de `luma-web`; variable del repo `SISTEMA_URL`; primera publicación real y revisión de que el commit de la copia no dispare otro despliegue.
- **Fotos:** la limpieza de fotos huérfanas debe contar como usadas las fotos de cualquier copia publicada (si no, "Regresar" se quedaría sin foto).
- **Puerta pública:** revisar `x-forwarded-for` detrás del proxy de Railway para el límite de consultas, y que `BETTER_AUTH_URL` sea la dirección pública con la que se arman las fotos.
- **Pendientes de endurecimiento de 1A y 1B:** ver "Pendientes que salieron al ejecutar 1A" (plan 1A) y "Pendientes que salieron al ejecutar 1B" (plan 1B).
- **Web:** los dos espacios "cuadrados" de la galería (revisar el recorte con fotos del sistema).

### Pendientes que salieron al ejecutar 1C

**Sistema: publicar y servicio**

- Código repetido: el `z.enum` de `revert.ts:27` repite `MEMBER_FIELDS`; la frase "publicada <cuándo>, por <quién>" se arma en tres lugares; `NO_STORE` está duplicado.
- Un ajuste guardado inválido entra crudo a la copia (`toRecord` solo lo registra); falta además una prueba de galería con foto.
- La huella del orden del equipo usa nombres: dos fichas con el mismo nombre no detectan el choque. La huella de "Ahora saldrá X" solo cubre la foto. `SLOT_SHAPES` está duplicado de `GALLERY_SLOTS`.
- El refresh y el ensure de arranque no son atómicos (dos `db:seed` a la vez en Postgres real). El refresh exige "única publicación": si la primera de la dueña falla, las fotos importadas después cuentan como cambios.
- Bases locales sembradas en 1B: recrear la base para que la copia de arranque tome lo editado.
- Validar la forma de `GITHUB_REPO`.
- El nombre de corrida "Publicación N" puede chocar si otra base (staging o local con `github`) dispara al mismo repo, o tras restaurar la base a un punto en el tiempo. Verificar si `dispatches` devuelve `workflow_run_id` (`return_run_details`) y usarlo.
- Confirmar en Postgres real que repeatable read da 23505 (no 40001) con dos Publicar a la vez.
- Un dispatch que GitHub aceptó pero se cortó por tiempo marca fallo aunque despliegue: decidir qué entrega `/api/public/site` de una fila `fallo`.
- El plazo mezcla el reloj de la app y el de Postgres. Los 15 minutos cuentan desde `startedAt` e incluyen la espera por concurrencia: una publicación detrás de un push largo puede marcarse fallo aunque despliegue.
- "Quién y cuándo" se calcula por cosa, no por campo, y queda vacío si la transacción confirmó después de la copia (`authorsFor` por entidad). `getPublishView` lee fuera de transacción.
- Regresar deja bitácora doble (servicio y `publicar.regresar`) y no es atómica; Deshacer no deja entrada propia. Regresar un campo de una solicitud aprobada no avisa a la coach (decisión de diseño pendiente).
- `revert.ts` reconoce `LIST_CHANGED` comparando texto: usar un error con tipo.
- Si la dueña regresa un cambio y publica dentro de los 8 s del aviso, Deshacer responde "Espera a que termine de publicarse tu página." y ese regreso ya no se puede deshacer (se puede cambiar a mano).
- Visible y orden no llevan versión esperada en los servicios (ventana mínima de choque). Si 1D limpia fotos, hay choque falso con el `photoId` de una foto borrada.
- Prueba unitaria de `approvedUnpublished`.
- Carrera teórica: si alguien del panel preguntó hace menos de 5 s y GitHub aún decía "corriendo", la puerta sin número entrega la copia N-1.

**Puerta pública (`/api/public/site`)**

- Sin número, la puerta escribe `checkedAt` y puede preguntar a GitHub sin sesión (tope de 1 cada 5 s).
- El límite de consultas toma el primer valor de `x-forwarded-for` (falsificable): usar el que añade el proxy de Railway (último salto o cabecera documentada). El límite está en memoria, o sea una sola instancia. El prune ordena unas 5000 entradas por llave nueva bajo ataque: quitar en bloque.
- `estudio` entrega todos los `SETTING_KEYS` sin lista de permitidos: en los sub-proyectos 2 a 4 puede filtrar ajustes privados. Usar una lista explícita o una prueba que falle si crecen.
- `max-age=60` con CDN puede dar una copia vieja a un build por push.
- `/api/publicacion` no tiene try/catch (500 genérico sin `no-store`). Cada GET arma `buildPublicSite` y el diff (costo con varias pestañas); faltan pruebas de las acciones y de la ruta de estado.

**Interfaz y accesibilidad**

- El Toaster no tiene `containerAriaLabel`: anuncia "Notifications alt+T" en inglés. Los avisos de sonner salen arriba al centro y tapan el estado de la cabecera en computadora: moverlos abajo a la derecha.
- Deshacer dura 8 s, que puede ser poco (WCAG 2.2.1).
- El lector lee "Publicar , 1 sin publicar" (espacio antes de la coma; también en Equipo).
- El layout no usa `viewportFit: cover`, así que safe-area vale 0.
- En "Ver como" de una dueña, Publicar se ve activo (el servidor lo bloquea).
- Al cerrar el panel por un enlace a la misma pantalla, el foco queda en el body. El panel queda abierto al angostar la ventana.
- Tras una falla y "regresar todo", la línea y la cabecera dicen "tus cambios siguen guardados" sin que haya cambios. "Revisa que tengas internet" no aplica si falló el build.
- Diseño: textos alt de fotos genéricos ("Foto nueva de Gaby" en el diseño; "Tu foto nueva" aunque solo cambió la bio). La lista de ¡Listo! va en futuro ("Ya no saldrá") y el diseño dice "Ya no sale". `diff.ts:78` usa `JSON.stringify` para ajustes que no son texto ni horario y llegaría a pantalla.
- Diseño: el aviso cuenta todos los cambios del sitio, no los de esa pantalla. Faltan el ícono, las miniaturas y la línea "Antes de publicar verás..." de la tarjeta.
- Consulta doble al primer montaje del panel de publicar.

**Mi perfil**

- Si la ficha no está en lo publicado pero ya está visible, falta el texto "Al publicarse saldrás así".
- Mostrar en "Hoy en tu página" el nombre y el puesto publicados, y las tarjetas lado a lado como el diseño (mismo punto que el de arriba, de la pantalla de la coach).

**Web: datos y workflow**

- La copia que sube `guardar-copia` solo valida formato y número, no `sistemaError`.
- Si `enlaceReservas` deja de ser Acuity, `Precios.astro` sigue armando enlaces de Acuity.
- Un espacio de galería sin foto deja una caja vacía.
- `openingHoursSpecification` y la dirección del JSON-LD en `Layout.astro` siguen fijos en el código.
- Con el correo vacío, Footer, Contacto, Privacidad y Términos muestran "mailto:" y "Email:" vacíos: ocultarlos.
- Revisar cómo sale el alt de una foto de galería con descripción vacía.
- Sin reintento del fetch en el build de publicación: una falla pasajera tumba la publicación.
- Un `main` protegido rompe el push de la copia. La copia viene de una segunda consulta (no de lo que usó el build) y su fecha es `startedAt`.
- Timeout a nivel de job en `guardar-copia`.
- Para la dueña: Contacto › Ubicación ahora dice "…SM.523, CP 77535" (antes "…, Cancún") porque viene del sistema. La dirección del JSON-LD sigue en código (no cambia si se edita en el sistema). El fondo de las tarjetas del equipo alterna (solo se nota sin foto). Los cuadros de la galería usan fotos cuadradas del sistema.

**Pruebas**

- Web: el build ahora deja lo que usó en `node_modules/.cache/luma-web/sistema-usado.json` y `pnpm test` incluye `scripts/probar-otro-sistema.mjs` (commit 7bc7914 de la web).
- `preparar.setup.ts`: `toHaveURL` de 5 s intermitente en la primera compilación de `next dev`.
- `publicar.spec` depende de que `contenido.spec` deje la foto de galería descrita (acoplamiento entre archivos).
- Falta probar que la coach NO ve la tarjeta flotante mientras hay una publicación en curso (haría falta un modo "espera" del simulador).
- Web: la prueba de la galería no comprueba que un espacio con `photo: null` quede sin imagen; "booking URL on clases page" (`tests/smoke.test.ts`) busca el texto en toda la página en vez de un `href`; un `vitest run` sin build previo lee un `sistema-usado.json` viejo.
- Los unitarios fallan con el timeout de 10 s de los hooks cuando la máquina está cargada. Pasan con `pnpm exec vitest run --maxWorkers=3 --hookTimeout=60000 --testTimeout=60000`; `pnpm test -- --flags` no aplica esas banderas.

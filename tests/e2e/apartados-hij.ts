import { expect, type Locator, type Page, type Route } from '@playwright/test';
import { datosAlumnas, enAlumnas, visit } from './helpers';

// Lo común de las pruebas y las capturas de lo apartado de Alumnas, grupos H y J (`alumnas-apartados-hij.spec.ts` y
// `capturas-alumnas-apartados-hij.spec.ts`).

export const MARISOL = { name: 'Marisol', lastName: 'Aké', phone: '998 111 2244', email: 'marisol.apartados@prueba.mx' };

/** La lectura de los paquetes del alta: `paquetesParaVenderAction(null)`, cuyo cuerpo es `[null]`. */
export const esPaquetes = (r: Route) => r.request().method() === 'POST' && !!r.request().headers()['next-action'] && r.request().postData() === '[null]';
/** La acción del alta lleva `altaId` (como `alumnas-alta.spec.ts`). */
export const esAlta = (r: Route) => r.request().method() === 'POST' && !!r.request().headers()['next-action'] && (r.request().postData() ?? '').includes('"altaId"');
/** Lo que contesta el servidor, sin ningún paquete a la venta (los paquetes no traen listas adentro). */
export async function sinPaquetes(route: Route) {
  const r = await route.fetch();
  const cuerpo = (await r.text()).replace(/"paquetes":\[[^\]]*\]/, '"paquetes":[]');
  await route.fulfill({ response: r, body: cuerpo });
}

/** Abre «Alumna nueva», escribe a Marisol y sigue al paso de los paquetes. Las rutas se ponen antes: los paquetes se leen al abrir. */
export async function alPasoDePaquetes(page: Page): Promise<Locator> {
  await visit(page, enAlumnas({}));
  await page.getByRole('button', { name: 'Alumna nueva' }).click();
  const h = page.getByRole('dialog');
  await h.getByLabel('Nombre').fill(MARISOL.name);
  await h.getByLabel('Apellido').fill(MARISOL.lastName);
  await h.getByLabel('Celular').fill(MARISOL.phone);
  // Un correo nuevo cada vez: si un alta se colara, la siguiente no diría «Ya tenemos a…».
  await h.getByLabel('Correo').fill(MARISOL.email.replace('@', `.${Date.now()}@`));
  await h.getByRole('button', { name: 'Seguir: su paquete' }).click();
  await expect(h.getByRole('heading', { name: '¿Con qué empieza Marisol?' })).toBeVisible({ timeout: 15_000 });
  return h;
}

/** «Reservarle» desde la ficha de alguien con una clase por venir (la de `cambiarPronto`, que ninguna prueba cambia). */
export async function abrirReservarle(page: Page): Promise<Locator> {
  const d = datosAlumnas().cambiarPronto;
  await visit(page, enAlumnas({ alumna: d.studentId }));
  await page.locator('[data-vista="ficha"]').getByRole('button', { name: 'Reservarle', exact: true }).click();
  const h = page.getByRole('dialog');
  // La lista llega con `diaAction`: la primera vez compila las acciones de Clases (más de los 5 s de `expect`).
  await expect(h.locator('li > button').first().or(h.getByText('No hay clases que reservar'))).toBeVisible({ timeout: 15_000 });
  return h;
}
/** Toca la primera clase con lugar que se puede elegir, de hoy en adelante (una llena lleva a «Esta clase ya está llena»). */
export async function aUnaClase(h: Locator) {
  for (let i = 0; i < 5; i++) {
    const libre = h.locator('li > button:not([disabled])', { hasText: /Queda/ });
    if ((await libre.count()) > 0) return libre.first().click();
    await h.getByRole('button', { name: 'El día siguiente' }).click();
    await expect(h.locator('li > button').first().or(h.getByText('No hay clases que reservar'))).toBeVisible({ timeout: 15_000 });
  }
  throw new Error('Ninguna clase que reservar en cinco días');
}


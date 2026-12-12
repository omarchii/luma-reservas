import { expect, type Page, type TestInfo } from '@playwright/test';
import { visit } from './helpers';

/** Ayudantes de las pruebas de los puestos (plan de Ajustes, B3 y B6). */
export const NUEVO = '/panel/usuarios/puestos/nuevo';
export const PUESTOS_RE = /\/panel\/usuarios\?lado=puestos$/;
export const paginaDe = (clave: string) => `/panel/usuarios/puestos/${clave}`;

/** Un nombre que no choca entre proyectos, repeticiones ni corridas: 24 letras o menos. */
export function unico(base: string, info: TestInfo): string {
  return `${base} ${info.project.name.charAt(0)}${info.repeatEachIndex}${info.retry}${Date.now().toString(36).slice(-5)}`.slice(0, 24);
}

/** El interruptor de un permiso, a la vista: en computadora abre su pestaña; en celular, su desplegable si está cerrado. */
export async function verPermiso(page: Page, grupo: string, permiso: string) {
  const sw = page.getByRole('switch', { name: permiso });
  if (!(await sw.isVisible())) {
    const pestana = page.getByRole('tab', { name: new RegExp(`^${grupo}`) });
    if (await pestana.count()) await pestana.click();
    else {
      const boton = page.getByRole('button', { name: new RegExp(`^${grupo}`) });
      await ((await boton.count()) ? boton.first() : page.getByText(grupo, { exact: true }).first()).click();
    }
  }
  await expect(sw).toBeVisible();
  return sw;
}

/** Prende o apaga un permiso. */
export async function tocar(page: Page, grupo: string, permiso: string) {
  await (await verPermiso(page, grupo, permiso)).click();
}

/** Crea un puesto con la pantalla y da su clave (la toma de la dirección a la que llega el «Listo»). */
export async function crearPuestoConPantalla(page: Page, nombre: string, permisos: { grupo: string; permiso: string }[]): Promise<string> {
  await visit(page, NUEVO);
  await page.getByLabel('¿Cómo se llama el puesto?').fill(nombre);
  for (const p of permisos) await tocar(page, p.grupo, p.permiso);
  const llego = page.waitForEvent('framenavigated', { predicate: (f) => f === page.mainFrame() && /[?&]puesto=p_[a-z0-9]{10}/.test(f.url()) });
  await page.getByRole('button', { name: 'Crear el puesto' }).click();
  const clave = new URL((await llego).url()).searchParams.get('puesto');
  expect(clave).toMatch(/^p_[a-z0-9]{10}$/);
  return clave!;
}

/** Quita un puesto que nadie tiene, con la pantalla. */
export async function quitarPuestoConPantalla(page: Page, clave: string) {
  await visit(page, paginaDe(clave));
  await page.getByRole('button', { name: 'Quitar este puesto' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Sí, quitarlo' }).click();
  await expect(page.getByText(/^Listo\. Quitamos el puesto de /)).toBeVisible();
}

/** Agregar persona (B6), con ese puesto ya elegido. */
export const nuevaCon = (clave: string) => `/panel/usuarios/nueva?puesto=${clave}`;

/** Invita a alguien a ese puesto desde Agregar persona (B6) y espera su cuenta; da su dirección. */
export async function invitar(page: Page, clave: string, nombre: string, correo: string): Promise<string> {
  await visit(page, nuevaCon(clave));
  await page.getByLabel('Nombre', { exact: true }).fill(nombre);
  await page.getByLabel('Correo', { exact: true }).fill(correo);
  await page.getByRole('button', { name: 'Mandar invitación' }).click();
  await expect(page).toHaveURL(/\/panel\/usuarios\/[0-9a-f-]{36}$/);
  return new URL(page.url()).pathname;
}

/** Pasa a una persona a Coach desde su cuenta («Su puesto») y le cancela la invitación: su puesto queda sin nadie y se puede quitar. */
export async function sacarDeSuPuesto(page: Page, cuenta: string, nombre: string) {
  await visit(page, cuenta);
  await page.getByRole('button', { name: 'Su puesto', exact: true }).click();
  const hoja = page.getByRole('dialog', { name: `El puesto de ${nombre}` });
  await hoja.getByRole('radio', { name: 'Coach', exact: true }).click();
  await hoja.getByRole('button', { name: 'Pasarla a Coach' }).click();
  await expect(page.getByText(`Listo. ${nombre} pasó a Coach.`)).toBeVisible();
  await expect(hoja).toHaveCount(0);
  await cancelarInvitacion(page, nombre);
}

/** En la cuenta de alguien con su invitación pendiente: la cancela. */
export async function cancelarInvitacion(page: Page, nombre: string) {
  await page.getByRole('button', { name: 'Cancelar la invitación' }).click();
  await page.getByRole('dialog', { name: `¿Cancelar la invitación de ${nombre}?` }).getByRole('button', { name: 'Sí, cancelarla' }).click();
  await expect(page.getByText(`Listo. Se canceló la invitación de ${nombre}.`)).toBeVisible();
}

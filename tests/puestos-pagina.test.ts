import { describe, expect, it } from 'vitest';
import { ICONO_DE_GRUPO } from '@/components/panel/puestos/grupo-permisos';
import {
  botonDelPuesto,
  grupoInicial,
  juntar,
  listoAlCrear,
  listoAlGuardar,
  listoAlQuitar,
  mismosPermisos,
  resumenDePartes,
  hojaAlQuitar,
  textosQuitar,
} from '@/app/panel/usuarios/puestos/logica';
import { CAMBIA_ALGO_PRIMERO } from '@/components/kit/guardar';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';

const s = (...k: PermissionKey[]) => new Set<PermissionKey>(k);

describe('la página del puesto: el botón (spec, «El botón» y «Cambiar con qué empieza»)', () => {
  it('un puesto nuevo pide nombre y luego algo prendido', () => {
    expect(botonDelPuesto({ nuevo: true, nombreEditable: true, nombre: '  ', prendidos: 0, cambios: false })).toEqual({ listo: false, texto: 'Crear el puesto', apagado: 'Ponle nombre primero' });
    expect(botonDelPuesto({ nuevo: true, nombreEditable: true, nombre: 'Redes', prendidos: 0, cambios: true })).toEqual({ listo: false, texto: 'Crear el puesto', apagado: 'Prende algo primero' });
    expect(botonDelPuesto({ nuevo: true, nombreEditable: true, nombre: 'Redes', prendidos: 2, cambios: true })).toEqual({ listo: true, texto: 'Crear el puesto', apagado: '' });
  });
  it('uno que existe: «Cambia algo primero» hasta que cambia algo; sin nombre o sin nada prendido no guarda', () => {
    expect(botonDelPuesto({ nuevo: false, nombreEditable: false, nombre: 'Recepción', prendidos: 11, cambios: false }).apagado).toBe(CAMBIA_ALGO_PRIMERO);
    expect(botonDelPuesto({ nuevo: false, nombreEditable: true, nombre: ' ', prendidos: 3, cambios: true }).apagado).toBe('Ponle nombre primero');
    expect(botonDelPuesto({ nuevo: false, nombreEditable: false, nombre: 'Coach', prendidos: 0, cambios: true }).apagado).toBe('Prende algo primero');
    expect(botonDelPuesto({ nuevo: false, nombreEditable: true, nombre: 'Contenido', prendidos: 3, cambios: true })).toEqual({ listo: true, texto: 'Guardar', apagado: '' });
  });
  it('mismosPermisos compara como conjunto', () => {
    expect(mismosPermisos(s('estudio.ver', 'equipo.editar'), ['equipo.editar', 'estudio.ver'])).toBe(true);
    expect(mismosPermisos(s('estudio.ver'), ['estudio.ver', 'equipo.editar'])).toBe(false);
    expect(mismosPermisos(s(), [])).toBe(true);
  });
});

describe('lo que va a ver («Va a ver N partes del panel»)', () => {
  it('sin nada prendido, «Todavía no puede hacer nada» y sin segundo renglón (tabla de la sección 3)', () => {
    expect(resumenDePartes(s())).toEqual({ titulo: 'Todavía no puede hacer nada', detalle: null });
  });
  it('aquí sí cuentan Inicio y Cuenta, como en partesDe', () => {
    expect(resumenDePartes(s('equipo.editar'))).toEqual({ titulo: 'Va a ver 3 partes del panel', detalle: 'Inicio, Ajustes y Cuenta.' });
  });
  it('juntar', () => {
    expect(juntar([])).toBe('');
    expect(juntar(['Inicio'])).toBe('Inicio');
    expect(juntar(['Inicio', 'Cuenta'])).toBe('Inicio y Cuenta');
    expect(juntar(['Inicio', 'Clases', 'Cuenta'])).toBe('Inicio, Clases y Cuenta');
  });
});

describe('el grupo que abre', () => {
  it('el primero con algo prendido; sin nada, Clases (p5-cuentas.js:147)', () => {
    expect(grupoInicial(PERMISSION_GROUPS, s())).toBe('clases');
    expect(grupoInicial(PERMISSION_GROUPS, s('estudio.ver', 'galeria.editar'))).toBe('pagina');
    expect(grupoInicial(PERMISSION_GROUPS, s('estudio.ver', 'clases.ver_todas'))).toBe('clases');
  });
  it('cada grupo tiene su ícono', () => {
    for (const g of PERMISSION_GROUPS) expect(ICONO_DE_GRUPO[g.id], g.id).toBeDefined();
  });
});

describe('los textos', () => {
  it('el «Listo» de cada camino (spec, «Listo», «Cambiar con qué empieza», «Un puesto agregado» y «Quitar»)', () => {
    expect(listoAlCrear('Redes')).toBe('Listo. «Redes» ya está entre tus puestos.');
    expect(listoAlGuardar('Recepción', { nombre: 'Recepción', cambioNombre: false })).toBe('Listo. Guardamos con qué empieza Recepción.');
    expect(listoAlGuardar('Redes', { nombre: 'Contenido', cambioNombre: true })).toBe('Listo. Guardamos «Contenido».');
    expect(listoAlQuitar('Redes')).toBe('Listo. Quitamos el puesto de Redes.');
  });
  it('quitar: si alguien lo tiene al abrir la página, la hoja dice quién; si no, pregunta', () => {
    expect(hojaAlQuitar('Redes', { total: 1, personas: [{ id: 'u1', nombre: 'Sofi' }] })).toEqual({ tipo: 'tieneGente', nombre: 'Redes', total: 1, personas: [{ id: 'u1', nombre: 'Sofi' }] });
    expect(hojaAlQuitar('Redes', { total: 0, personas: [] })).toEqual({ tipo: 'preguntar', nombre: 'Redes' });
    expect(hojaAlQuitar('Redes')).toEqual({ tipo: 'preguntar', nombre: 'Redes' });
  });
  it('las dos hojas de quitar: en celular un solo renglón; con gente, sin «Cerrar» (la ✕, D-67)', () => {
    expect(textosQuitar({ tipo: 'preguntar', nombre: 'Redes' })).toEqual({
      titulo: '¿Quitar el puesto de Redes?',
      apoyo: ['Nadie lo tiene.'],
      apoyoVentana: ['Lo puedes volver a crear cuando quieras.'],
      principal: 'Sí, quitarlo',
      secundario: 'No, dejarlo',
    });
    expect(textosQuitar({ tipo: 'tieneGente', nombre: 'Redes', total: 1, personas: [{ id: 'u1', nombre: 'Sofi' }] })).toEqual({
      titulo: 'Redes todavía tiene a 1 persona',
      apoyo: ['Pasa a Sofi a otro puesto y luego lo quitas.'],
      principal: 'Ver a Sofi',
    });
    expect(textosQuitar({ tipo: 'tieneGente', nombre: 'Redes', total: 4, personas: [{ id: 'u1', nombre: 'Sofi' }, { id: 'u2', nombre: 'Ana' }, { id: 'u3', nombre: 'Lu' }] })).toEqual({
      titulo: 'Redes todavía tiene a 4 personas',
      apoyo: ['Pásalas a otro puesto y luego lo quitas.'],
      principal: 'Ver a quiénes',
    });
  });
});

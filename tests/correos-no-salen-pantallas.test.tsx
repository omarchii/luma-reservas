import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * «Hoy los correos no están saliendo» en sus seis lugares (acceso, página 3; `1798119952-cc4f`) y los textos de los topes
 * (página 4; `1798122886-9e0f`). Cada pantalla se llama como
 * función con los ganchos de `helpers/ganchos` y se mira su árbol.
 */
vi.mock('react', async (o) => {
  const real = await o<typeof import('react')>();
  const { ganchos, enMontaje } = await import('./helpers/ganchos');
  type Gancho = (...a: unknown[]) => unknown;
  const elige = Object.fromEntries(Object.entries(ganchos).map(([k, g]) => [k, (...a: unknown[]) => (enMontaje() ? (g as Gancho)(...a) : (real as unknown as Record<string, Gancho>)[k](...a))]));
  return { ...real, ...elige };
});
const srv = vi.hoisted(() => ({ codigo: vi.fn(), revisar: vi.fn(), clave: vi.fn(), enlace: vi.fn(), correo: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ usePathname: () => '/cuenta', useRouter: () => ({ refresh: () => {} }) }));
vi.mock('@/lib/alumna-auth-client', () => ({ alumnaAuthClient: { emailOtp: { sendVerificationOtp: srv.codigo }, signIn: { social: vi.fn(), email: vi.fn(), emailOtp: vi.fn() } } }));
vi.mock('@/lib/auth-client', () => ({ authClient: { requestPasswordReset: srv.enlace } }));
vi.mock('@/app/alumna/_acciones/contrasena', () => ({ revisarCorreoNuevoAction: srv.revisar, revisarContrasenaNuevaAction: srv.clave }));
vi.mock('@/app/alumna/_acciones/correo', () => ({ requestEmailChangeAction: srv.correo }));

import { EmailStep, Liga } from '@/app/alumna/entrar/email-step';
import { CodeStep } from '@/app/alumna/entrar/code-step';
import { CrearCuentaStep } from '@/app/alumna/entrar/crear-cuenta-step';
import { pedirCorreoNuevo } from '@/app/alumna/(app)/cuenta/datos/hoja-correo';
import OlvidePage from '@/app/olvide-mi-contrasena/page';
import { AButton } from '@/components/alumna/button';
import { ACodeError } from '@/components/alumna/code-input';
import { AvisoConWhatsApp, NoTeLlega } from '@/components/alumna/aviso-correos';
import { PasoCodigo } from '@/components/alumna/paso-codigo';
import { ANotice } from '@/components/alumna/notice';
import { ASheetHeader } from '@/components/alumna/sheet';
import { ATextLink } from '@/components/alumna/text-link';
import { AuthHeading } from '@/components/auth-layout';
import { Notice } from '@/components/kit/notice';
import { MENSAJE_NO_LLEGA, whatsappLink } from '@/lib/alumna/contacto';
import { CORREOS_NO_SALEN } from '@/lib/messages';
import { buscar, montar, type Elemento } from './helpers/ganchos';

const WA = whatsappLink('529980000000', MENSAJE_NO_LLEGA);
const CAIDO = { error: { status: 503, code: CORREOS_NO_SALEN } };
const TARDE = 'Hoy los correos no están saliendo. Inténtalo más tarde.';
const DIA = 'Ya te mandamos varios códigos hoy. Pide otro después de las 7:00 PM.';
const TOPE_DIA = { error: { status: 429, code: 'CODIGOS_DEL_DIA', message: DIA } };
const OTRO = 'Enviarme otro código';
const NADA = () => {};
const enviar = { preventDefault: NADA };
const esperar = () => new Promise((r) => setTimeout(r, 0));
const de = (arbol: unknown, tipo: unknown, cumple: (e: Elemento) => boolean = () => true) => buscar(arbol, (e) => e.type === tipo && cumple(e));
const html = (e: Elemento | null) => (e ? renderToStaticMarkup(createElement(e.type as () => ReactElement, e.props)) : '');
/** Lo que se lee, sin lo que solo oye el lector. */
const texto = (h: string) => h.replace(/<span class="sr-only">[^<]*<\/span>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const toca = async (e: Elemento | null, que = 'onClick', con?: unknown) => {
  (e!.props[que] as (x?: unknown) => void)(con);
  await esperar();
  await esperar();
};

beforeEach(() => {
  vi.stubGlobal('document', { activeElement: null, getElementById: () => null });
  Object.values(srv).forEach((f) => f.mockReset());
  srv.codigo.mockResolvedValue(CAIDO);
  srv.enlace.mockResolvedValue(CAIDO);
});

it('el WhatsApp del estudio abre con el mensaje aprobado', () => {
  expect(new URL(WA).searchParams.get('text')).toBe('Hola, no me llega el código para entrar a mi cuenta de LÜMA.');
});

describe('Entrar', () => {
  const props = { inApp: null, email: 'sofia@prueba.mx', onEmail: NADA, onSent: vi.fn(), onEntered: NADA, onCrear: NADA, next: '/', googleError: null, whatsapp: '529980000000', waCodigo: WA };
  const laLiga = (e: Elemento) => e.props.pregunta === '¿Sin contraseña?';

  it.each([
    [true, 'Hoy los correos no están saliendo. Entra con tu contraseña o con Google. Escribir por WhatsApp'],
    [false, 'Hoy los correos no están saliendo. Entra con tu contraseña. Escribir por WhatsApp'],
  ])('la liga del código se va y el aviso toma su lugar (Google: %s)', async (google, dice) => {
    const p = montar(() => EmailStep({ ...props, google }));
    await toca(de(p.arbol, Liga, laLiga));
    const aviso = html(de(p.arbol, AvisoConWhatsApp));
    expect(texto(aviso)).toBe(dice);
    expect(aviso).toContain('role="alert"');
    expect(aviso).toContain(WA.replace(/&/g, '&amp;'));
    expect(de(p.arbol, Liga, laLiga)).toBeNull();
    expect(de(p.arbol, Liga, (e) => e.props.pregunta === '¿Primera vez?')).not.toBeNull();
    expect(de(p.arbol, AButton)!.props.disabled).toBe(false);
    expect(props.onSent).not.toHaveBeenCalled();
    p.quitar();
  });

  it('sin WhatsApp del estudio, sin la liga', async () => {
    const p = montar(() => EmailStep({ ...props, google: true, whatsapp: null, waCodigo: null }));
    await toca(de(p.arbol, Liga, laLiga));
    expect(texto(html(de(p.arbol, AvisoConWhatsApp)))).toBe('Hoy los correos no están saliendo. Entra con tu contraseña o con Google.');
    p.quitar();
  });

  it('otro error se queda como hoy, con la liga', async () => {
    srv.codigo.mockResolvedValue({ error: { status: 429, code: 'DEMASIADOS_CODIGOS' } });
    const p = montar(() => EmailStep({ ...props, google: true }));
    await toca(de(p.arbol, Liga, laLiga));
    expect(de(p.arbol, AvisoConWhatsApp)).toBeNull();
    expect(de(p.arbol, Liga, laLiga)).not.toBeNull();
    p.quitar();
  });

  it('el tope del día: pegado a la liga, que se queda, con WhatsApp', async () => {
    srv.codigo.mockResolvedValue(TOPE_DIA);
    const p = montar(() => EmailStep({ ...props, google: true }));
    await toca(de(p.arbol, Liga, laLiga));
    expect(texto(html(de(p.arbol, AvisoConWhatsApp)))).toBe(`${DIA} Escribir por WhatsApp`);
    expect(de(p.arbol, Liga, laLiga)!.props['aria-describedby']).toBe('liga-falla');
    expect(de(p.arbol, AButton)!.props.disabled).toBe(false);
    p.quitar();
  });

  it('con el aviso puesto y sin contraseña: el campo en tierra y el aviso solo', async () => {
    const p = montar(() => EmailStep({ ...props, google: true }));
    const clave = () => buscar(p.arbol, (e) => e.props.id === 'contrasena')!.props;
    const manda = () => toca(buscar(p.arbol, (e) => e.type === 'form'), 'onSubmit', enviar);
    await manda();
    expect(clave()).toMatchObject({ error: 'Escribe tu contraseña o entra con un código.', malPor: undefined });
    await toca(de(p.arbol, Liga, laLiga));
    const antes = de(p.arbol, AvisoConWhatsApp)!.key;
    await manda();
    expect(clave()).toMatchObject({ error: undefined, malPor: 'correos-no-salen' });
    // Es otro aviso: el lector de pantalla lo dice otra vez.
    expect(de(p.arbol, AvisoConWhatsApp)!.key).not.toBe(antes);
    expect(de(p.arbol, AvisoConWhatsApp)).not.toBeNull();
    p.quitar();
  });

  it('con el aviso puesto y muchos intentos: la nota del reloj sola, sin ofrecer el código', async () => {
    const { alumnaAuthClient } = await import('@/lib/alumna-auth-client');
    vi.mocked(alumnaAuthClient.signIn.email).mockResolvedValue({ error: { status: 429 } } as never);
    const p = montar(() => EmailStep({ ...props, google: true }));
    await toca(de(p.arbol, Liga, laLiga));
    await toca(buscar(p.arbol, (e) => e.props.id === 'contrasena'), 'onChange', 'Reformer2026');
    await toca(buscar(p.arbol, (e) => e.type === 'form'), 'onSubmit', enviar);
    expect(texto(html(de(p.arbol, ANotice)))).toBe('Van varios intentos. Espera 15 minutos.');
    expect(de(p.arbol, AvisoConWhatsApp)).toBeNull();
    expect(de(p.arbol, Liga, laLiga)).toBeNull();
    p.quitar();
  });

  it('el paso del código: «¿No te llega?» sale al pedir otro y se queda; con el tope del día, casillas vacías y el aviso solo', async () => {
    const { alumnaAuthClient } = await import('@/lib/alumna-auth-client');
    vi.mocked(alumnaAuthClient.signIn.emailOtp).mockResolvedValue({ error: { status: 400, code: 'INVALID_OTP' } } as never);
    const p = montar(() => CodeStep({ email: 'sofia@prueba.mx', onChangeEmail: NADA, onEntered: async () => {}, waCodigo: WA }));
    const casillas = () => buscar(p.arbol, (e) => typeof e.props.onComplete === 'function')!;
    await toca(casillas(), 'onChange', '000000');
    await toca(casillas(), 'onComplete', '000000');
    expect(de(p.arbol, NoTeLlega)).toBeNull();
    srv.codigo.mockResolvedValue({ error: {} });
    await toca(de(p.arbol, ATextLink, (e) => e.props.children === OTRO));
    expect(de(p.arbol, NoTeLlega)).toBeNull(); // sin internet no se pidió
    srv.codigo.mockResolvedValue(TOPE_DIA);
    await toca(de(p.arbol, ATextLink, (e) => e.props.children === OTRO));
    expect(texto(html(de(p.arbol, ACodeError)))).toBe(DIA);
    // Al centro también en computadora (`q-cod-1280`).
    expect(html(de(p.arbol, ACodeError))).not.toContain('lg:text-left');
    expect(casillas().props).toMatchObject({ value: '', error: true, disabled: false });
    expect(texto(html(de(p.arbol, NoTeLlega)))).toBe('¿No te llega? Escríbenos por WhatsApp');
    await toca(casillas(), 'onChange', '1');
    expect(de(p.arbol, ACodeError)).toBeNull();
    expect(de(p.arbol, NoTeLlega)).not.toBeNull();
    p.quitar();
  });

  it('«Enviarme otro código»: el renglón, donde van los errores', async () => {
    const { alumnaAuthClient } = await import('@/lib/alumna-auth-client');
    vi.mocked(alumnaAuthClient.signIn.emailOtp).mockResolvedValue({ error: { status: 400, code: 'INVALID_OTP' } } as never);
    const p = montar(() => CodeStep({ email: 'sofia@prueba.mx', onChangeEmail: NADA, onEntered: async () => {}, waCodigo: WA }));
    // Con un código equivocado, la liga ya está (sin esperar la cuenta).
    await toca(buscar(p.arbol, (e) => typeof e.props.onComplete === 'function'), 'onComplete', '000000');
    await toca(de(p.arbol, ATextLink, (e) => e.props.children === 'Enviarme otro código'));
    expect(texto(html(de(p.arbol, ACodeError)))).toBe(TARDE);
    expect(de(p.arbol, ATextLink, (e) => e.props.children === 'Enviarme otro código')).not.toBeNull();
    p.quitar();
  });
});

describe('Crea tu cuenta', () => {
  const props = { inApp: null, next: '/', whatsapp: '529980000000', waCodigo: WA, email: 'nueva@prueba.mx', onEntrar: NADA, onSent: vi.fn(), onCambiar: vi.fn() };
  const form = (arbol: unknown) => buscar(arbol, (e) => e.type === 'form');
  const boton = (arbol: unknown, dice: string) => de(arbol, AButton, (e) => e.props.children === dice);
  const google = (arbol: unknown) => de(arbol, AButton, (e) => e.props.variant === 'outline');

  it.each([
    [true, 'Hoy los correos no están saliendo. Crea tu cuenta con Google. Escribir por WhatsApp'],
    [false, 'Hoy los correos no están saliendo. Vuelve más tarde. Escribir por WhatsApp'],
  ])('paso 1: el aviso con «Continuar» apagado y el correo escrito (Google: %s)', async (conGoogle, dice) => {
    srv.revisar.mockResolvedValue({ ok: true, data: 'no-salen' });
    const p = montar(() => CrearCuentaStep({ ...props, google: conGoogle }));
    await toca(form(p.arbol), 'onSubmit', enviar);
    expect(texto(html(de(p.arbol, AvisoConWhatsApp)))).toBe(dice);
    expect(boton(p.arbol, 'Continuar')!.props).toMatchObject({ apagado: true, disabled: false, failed: false, 'aria-describedby': 'correos-no-salen' });
    if (conGoogle) expect(google(p.arbol)!.props.disabled).toBe(false);
    else expect(google(p.arbol)).toBeNull();
    expect(buscar(p.arbol, (e) => e.props.id === 'correo')!.props.value).toBe('nueva@prueba.mx');
    // Apagado también con Enter.
    await toca(form(p.arbol), 'onSubmit', enviar);
    expect(srv.revisar).toHaveBeenCalledTimes(1);
    p.quitar();
  });

  it('paso 1 con el aviso puesto: si Google falla, un solo aviso dice las dos cosas y «Continuar» sigue apagado', async () => {
    const { alumnaAuthClient } = await import('@/lib/alumna-auth-client');
    vi.mocked(alumnaAuthClient.signIn.social).mockResolvedValue({ error: { status: 500 } } as never);
    srv.revisar.mockResolvedValue({ ok: true, data: 'no-salen' });
    const p = montar(() => CrearCuentaStep({ ...props, google: true }));
    await toca(form(p.arbol), 'onSubmit', enviar);
    await toca(google(p.arbol));
    expect(texto(html(de(p.arbol, AvisoConWhatsApp)))).toBe('No pudimos entrar con Google: intenta de nuevo. Hoy los correos no están saliendo. Escribir por WhatsApp');
    expect(boton(p.arbol, 'Continuar')!.props.apagado).toBe(true);
    expect(google(p.arbol)!.props).toMatchObject({ failed: true, 'aria-describedby': 'correos-no-salen' });
    p.quitar();
  });

  it('paso 2: el tope del día, bajo el botón', async () => {
    srv.clave.mockResolvedValue({ ok: true, data: 'ok' });
    srv.codigo.mockResolvedValue(TOPE_DIA);
    const p = montar(() => CrearCuentaStep({ ...props, google: true, inicial: { paso: 2, password: 'Reformer2026' } }));
    await toca(form(p.arbol), 'onSubmit', enviar);
    expect(buscar(p.arbol, (e) => e.props.id === 'crear-falla')!.props.children).toBe(DIA);
    p.quitar();
  });

  it('desde el paso 2 regresa al 1 con el aviso y olvida la contraseña', async () => {
    srv.clave.mockResolvedValue({ ok: true, data: 'ok' });
    const p = montar(() => CrearCuentaStep({ ...props, google: true, inicial: { paso: 2, password: 'Reformer2026' } }));
    await toca(form(p.arbol), 'onSubmit', enviar);
    expect(de(p.arbol, ASheetHeader)!.props.title).toBe('Crea tu cuenta.');
    expect(de(p.arbol, AvisoConWhatsApp)).not.toBeNull();
    expect(boton(p.arbol, 'Continuar')!.props.apagado).toBe(true);
    expect(props.onCambiar).toHaveBeenCalled();
    expect(props.onSent).not.toHaveBeenCalled();
    p.quitar();
  });
});

describe('la hoja del código, ya dentro', () => {
  const paso = (extra: object) => () => PasoCodigo({ rotulo: 'Tu cuenta', titulo: 'Escribe tu código.', correo: 'sofia@prueba.mx', confirmar: async () => null, reenviar: async () => ({ ok: false, message: TARDE }), onListo: NADA, ...extra });

  it('Tu cuenta: abre con el aviso y «Escribir por WhatsApp», y «Enviarme otro código» se queda', async () => {
    const p = montar(paso({ inicio: { falla: TARDE }, waCodigo: WA, avisoConWhatsApp: true }));
    expect(texto(html(de(p.arbol, ACodeError)))).toBe(`${TARDE} Escribir por WhatsApp`);
    // Al centro también en computadora (`n-con-1280`).
    expect(html(de(p.arbol, ACodeError))).not.toContain('lg:text-left');
    const antes = de(p.arbol, ACodeError)!.key;
    await toca(de(p.arbol, ATextLink, (e) => e.props.children === 'Enviarme otro código'));
    expect(texto(html(de(p.arbol, ACodeError)))).toBe(`${TARDE} Escribir por WhatsApp`);
    // Es otro aviso: el lector de pantalla lo dice otra vez.
    expect(de(p.arbol, ACodeError)!.key).not.toBe(antes);
    p.quitar();
  });

  it('Tu cuenta: con otro error no ofrece WhatsApp', () => {
    const p = montar(paso({ inicio: { falla: 'Algo falló de nuestro lado.' }, waCodigo: WA, avisoConWhatsApp: true }));
    expect(texto(html(de(p.arbol, ACodeError)))).toBe('Algo falló de nuestro lado.');
    p.quitar();
  });

  it('Tu cuenta: abre con el tope del día y «Escribir por WhatsApp»; todavía sin «¿No te llega?»', async () => {
    const p = montar(paso({ inicio: { falla: DIA }, waCodigo: WA, avisoConWhatsApp: true, reenviar: async () => ({ ok: false, message: DIA }) }));
    expect(texto(html(de(p.arbol, ACodeError)))).toBe(`${DIA} Escribir por WhatsApp`);
    await toca(de(p.arbol, ATextLink, (e) => e.props.children === OTRO));
    expect(texto(html(de(p.arbol, ACodeError)))).toBe(`${DIA} Escribir por WhatsApp`);
    expect(de(p.arbol, NoTeLlega)).toBeNull();
    p.quitar();
  });

  it.each([
    ['Mis datos', DIA, DIA],
    ['Mis datos', TARDE, TARDE],
    ['Tu cuenta', 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.', 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.'],
  ])('%s: si abrió sin código («%s») y al pedir otro tampoco sale, «¿No te llega?» sí sale', async (rotulo, falla, message) => {
    const p = montar(paso({ rotulo, inicio: { falla }, waCodigo: WA, avisoConWhatsApp: rotulo === 'Tu cuenta', reenviar: async () => ({ ok: false, message }) }));
    expect(de(p.arbol, NoTeLlega)).toBeNull();
    await toca(de(p.arbol, ATextLink, (e) => e.props.children === OTRO));
    expect(texto(html(de(p.arbol, ACodeError)))).toBe(message);
    expect(de(p.arbol, NoTeLlega)).not.toBeNull();
    p.quitar();
  });

  it.each(['Tu cuenta', 'Mis datos'])('%s: al pedir otro sale «¿No te llega?» y el aviso va solo, en todos los anchos', async (rotulo) => {
    vi.useFakeTimers();
    try {
      const pc = rotulo === 'Mis datos' ? { lead: 'x', pie: null } : undefined;
      const p = montar(paso({ rotulo, pc, waCodigo: WA, avisoConWhatsApp: rotulo === 'Tu cuenta', reenviar: async () => ({ ok: false, message: DIA }) }));
      expect(de(p.arbol, NoTeLlega)).toBeNull();
      for (let i = 0; i < 30; i++) await vi.advanceTimersByTimeAsync(1000);
      vi.useRealTimers();
      await toca(de(p.arbol, ATextLink, (e) => e.props.children === OTRO));
      expect(texto(html(de(p.arbol, ACodeError)))).toBe(DIA);
      expect(texto(html(de(p.arbol, NoTeLlega)))).toBe('¿No te llega? Escríbenos por WhatsApp');
      expect(de(p.arbol, ASheetHeader)!.props.leadClassName).toBe('hidden');
      p.quitar();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Mis datos: solo el renglón', async () => {
    const p = montar(paso({ rotulo: 'Mis datos', inicio: { falla: TARDE }, waCodigo: WA }));
    expect(texto(html(de(p.arbol, ACodeError)))).toBe(TARDE);
    p.quitar();
    srv.correo.mockResolvedValue({ ok: false, message: TARDE, field: 'newEmail' });
    expect(await pedirCorreoNuevo('nuevo@prueba.mx')).toEqual({ result: { ok: false, message: TARDE, field: 'newEmail' } });
  });
});

describe('«¿Olvidaste tu contraseña?» del equipo', () => {
  const APOYO = 'Escribe tu correo y te mandamos un enlace para poner una nueva.';
  const manda = async (p: { arbol: unknown }) => toca(buscar(p.arbol, (e) => e.type === 'form'), 'onSubmit', { ...enviar, currentTarget: {} });
  beforeEach(() => {
    vi.stubGlobal('FormData', class { get = () => 'ross@prueba.mx'; });
  });

  it('se queda en el formulario; el aviso va y el renglón de apoyo se va', async () => {
    const p = montar(() => OlvidePage());
    expect(de(p.arbol, AuthHeading)!.props.lead).toBe(APOYO);
    await manda(p);
    expect(de(p.arbol, AuthHeading)!.props).toMatchObject({ title: '¿Olvidaste tu contraseña?', lead: undefined });
    expect(de(p.arbol, Notice)!.props).toMatchObject({ tone: 'err', children: 'Hoy los correos no están saliendo. Intenta más tarde o avísale a Gerencia.' });
    p.quitar();
  });

  it('con el tope de ese correo, contacta a Soporte en el lugar del renglón de apoyo', async () => {
    srv.enlace.mockResolvedValue({ error: { status: 429, code: 'ENLACES_DEL_DIA' } });
    const p = montar(() => OlvidePage());
    await manda(p);
    expect(de(p.arbol, AuthHeading)!.props).toMatchObject({ title: '¿Olvidaste tu contraseña?', lead: undefined });
    expect(de(p.arbol, Notice)!.props).toMatchObject({ tone: 'err', children: 'Ya van varios enlaces para ese correo. Si no te llegan, contacta a Soporte.' });
    p.quitar();
  });

  it('con el otro límite (3 por minuto), el texto de hoy y su renglón de apoyo', async () => {
    srv.enlace.mockResolvedValue({ error: { status: 429 } });
    const p = montar(() => OlvidePage());
    await manda(p);
    expect(de(p.arbol, AuthHeading)!.props.lead).toBe(APOYO);
    expect(de(p.arbol, Notice)!.props.tone).toBe('warn');
    p.quitar();
  });

  it('cuando vuelven a salir, «Te lo mandamos»', async () => {
    const p = montar(() => OlvidePage());
    await manda(p);
    srv.enlace.mockResolvedValue({ error: null });
    await manda(p);
    expect(de(p.arbol, AuthHeading)!.props.title).toBe('Te lo mandamos');
    expect(texto(renderToStaticMarkup(de(p.arbol, AuthHeading)!.props.lead as ReactElement))).toBe('Si ese correo tiene cuenta en el panel, te llega un enlace en unos minutos. Sirve 24 horas. Si no te llega, contacta a Soporte.');
    p.quitar();
  });
});

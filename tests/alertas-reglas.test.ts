import { describe, expect, it } from 'vitest';
import { clasificar, esAjeno } from '@/lib/alertas/reglas';

const modulo = (...args: unknown[]) => clasificar(args)?.modulo ?? null;

describe('qué avisa', () => {
  it.each([
    ['[pagos] falló "vencer"', 'pagos'],
    ['[compra] la pasarela no abrió el cobro del pago 7', 'compra'],
    ['[recibos] no se pudo mandar el correo del recibo 7', 'recibos'],
    ['[reloj] falló', 'reloj'],
    ['[correo] no salió el código para entrar de una alumna', 'correo'],
    ['[avisos] falló una vuelta de envíos:', 'avisos'],
    ['[limpieza] falló', 'limpieza'],
    ['[db] conexión inactiva cerrada por el servidor:', 'db'],
    ['[salud] la base no contesta', 'salud'],
    ['[alumna] no se pudo leer la sesión:', 'alumna'],
    ['[alumna-auth] falló una petición:', 'alumna-auth'],
    ['[alumna-auth] una ruta respondió con error:', 'alumna-auth'],
    ['[dinero] ajustes guardados que no pasan su esquema', 'dinero'],
    ['[reservas] reglas guardadas que no pasan su esquema', 'reservas'],
    ['Error en una acción', 'acciones del panel'],
    ['Error en una acción de venta', 'ventas del panel'],
    ['No se pudo mandar la invitación', 'correo'],
    ['No se pudo subir una foto', 'fotos'],
  ])('%s', (texto, esperado) => {
    expect(modulo(texto, new Error('x'))).toBe(esperado);
  });

  it('una venta que falla en el panel es importante; lo demás del panel, no', () => {
    expect(clasificar(['Error en una acción de venta', { error: 'Error' }])).toMatchObject({ modulo: 'ventas del panel', importante: true });
    expect(clasificar(['Error en una acción', { error: 'Error' }])).toMatchObject({ modulo: 'acciones del panel', importante: false });
  });

  it('un prefijo que nadie apuntó también avisa, sin repetir su texto', () => {
    expect(modulo('[reportes] no se pudo bajar a Excel', { archivo: 'todo', error: 'Error' })).toBe('reportes');
    expect(modulo('[corte] no se pudo cerrar la caja', new Error('x'))).toBe('otro');
  });
  it('un error solo (lo que anota Next, o una acción de la alumna)', () => {
    expect(modulo(new Error('x'))).toBe('servidor');
    expect(modulo('\x1b[31m\x1b[1m⨯\x1b[22m\x1b[39m', 'unhandledRejection:', new Error('x'))).toBe('servidor');
  });
  it('la entrada al panel, solo con una falla del servidor', () => {
    expect(modulo('2026-12-22T10:00:00.000Z ERROR [Better Auth]: Error', new Error('x'))).toBe('entrada al panel');
    expect(modulo('# SERVER_ERROR: ', new Error('x'))).toBe('entrada al panel');
  });
  it('el push, solo si el servicio rechaza nuestras llaves', () => {
    expect(modulo('[avisos] el servicio de push no aceptó un aviso:', 403)).toBe('avisos');
    expect(modulo('[avisos] el servicio de push no aceptó un aviso:', 413)).toBeNull();
  });
});

describe('lo del servidor que se callaba', () => {
  it.each([
    ['[alumna-auth] Failed to validate authorization code', 'Error invalid_client'],
    ['[alumna-auth] Unable to create OAuth user', 'PostgresError 23505'],
    ['[alumna-auth] Better auth was unable to query your database.', 'PostgresError 57P01'],
    ['[alumna-auth] Unable to link account', 'Error'],
    ['[alumna-auth] Failed to parse state', 'DrizzleQueryError 08006'],
    ['[alumna-auth] Failed to create session'],
  ])('entrar con Google: %s %s', (...args) => {
    expect(clasificar(args)).toMatchObject({ modulo: 'alumna-auth', importante: true });
  });
  it('la foto original que no se guardó', () => {
    expect(modulo('[fotos] no se pudo guardar la original', new Error('x'))).toBe('fotos');
  });
  it('la firma mala, solo si llegan varias, y nunca como importante', () => {
    expect(clasificar(['[pagos] llegó un aviso con firma que no vale'])).toMatchObject({ importante: false, ajena: true, tras: { veces: 5 } });
  });
});

describe('qué no avisa', () => {
  it.each([
    '[arranque] Falta DATABASE_URL',
    '[fotos] no se pudo procesar la foto',
    '[ícono] no se pudo leer el elegido; va el de inicio',
    '[textos legales] lo guardado no pasa su esquema',
    '[publicar] no se pudo pedir la publicación 3',
    '[web] no se pudo pedir que se reconstruya la página',
    '[equipo] no se pudo saber si sale en la página',
    '[mi cuenta] no se pudo borrar la foto',
    '[entrar] no se leyeron las clases de hoy',
    '[avisos] no se pudo mandar a un aparato:',
    '[alertas] no se pudo mandar el aviso',
    'un texto cualquiera',
  ])('%s', (texto) => {
    expect(modulo(texto, new Error('x'))).toBeNull();
  });

  it('lo que hace la persona al entrar con Google', () => {
    for (const args of [
      ['[alumna-auth] Failed to validate authorization code', 'Error invalid_grant'],
      ['[alumna-auth] Failed to validate authorization code', 'BetterFetchError 400 invalid_request'],
      ['[alumna-auth] Failed to parse state', 'Error'],
      ['[alumna-auth] State not found'],
      ['[alumna-auth] Unable to link account - untrusted provider'],
      ['[alumna-auth] Social provider not found'],
      ['[alumna-auth] Invalid value', 'PostgresError 22P02'],
    ])
      expect(modulo(...args), args.join(' ')).toBeNull();
  });
  it('la contraseña mal o un correo sin cuenta (registro de Better Auth)', () => {
    expect(modulo('[alumna-auth] Invalid password')).toBeNull();
    expect(modulo('[alumna-auth] User not found', 'object')).toBeNull();
    expect(modulo('2026-12-22T10:00:00.000Z ERROR [Better Auth]: User not found', { email: 'ana@correo.com' })).toBeNull();
  });
  it('nada raro truena', () => {
    for (const args of [[], [undefined], [null], [{}], [42], [Symbol('x')], [Object.create(null)]]) expect(clasificar(args)).toBeNull();
  });
});

describe('lo que es de Next o de la persona, no del servidor', () => {
  const con = (campos: object, mensaje = 'x') => Object.assign(new Error(mensaje), campos);
  it.each([
    ['redirect', con({ digest: 'NEXT_REDIRECT;replace;/entrar;307;' })],
    ['notFound', con({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })],
    ['página dinámica', con({ digest: 'DYNAMIC_SERVER_USAGE' })],
    ['cerró la pestaña', con({ name: 'ResponseAborted' })],
    ['se cortó la subida', con({ code: 'ECONNRESET' }, 'aborted')],
    ['pestaña vieja tras un despliegue', con({}, 'Failed to find Server Action "abc". This request might be from an older or newer deployment.')],
    ['formulario de más de 1 MB', con({ statusCode: 413 })],
    ['un aviso para la persona', con({ name: 'UserFacingError' })],
    ['la sesión de la alumna (ya se anotó con [alumna])', con({ name: 'AlumnaSessionError' })],
  ])('%s', (_n, err) => {
    expect(esAjeno(err)).toBe(true);
    expect(modulo(err)).toBeNull();
  });
  it('una falla de verdad, sí es nuestra', () => {
    expect(esAjeno(new TypeError('x'))).toBe(false);
    expect(esAjeno(con({ digest: '2338472' }))).toBe(false);
    expect(esAjeno(con({ code: 'ECONNRESET' }, 'read ECONNRESET'))).toBe(false);
  });
});

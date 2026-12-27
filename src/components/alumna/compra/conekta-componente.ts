import type { EnvioPieza } from './pieza-cobro';

/*
 * El Checkout Component de Conekta dentro de Pago, sin React: carga su script, monta la pieza, guarda su función de cobrar y
 * traduce sus avisos a `EnvioPieza`. La tarjeta la escribe ella en el iframe de Conekta: nunca pasa por aquí.
 *
 * Fuentes (developers.conekta.com, con la fecha de cada página; releídas el 2026-12-24):
 * - [R] /docs/referencia-del-checkout-component (2026-08-11): el script y que su dirección es estable, `Integration({ config,
 *   callbacks, options })`, `useExternalSubmit`, `onUpdateSubmitTrigger` («cuando el checkout está listo para pagarse») y cada aviso.
 * - [G] /docs/componente-de-pago (2026-12-04): los colores, `autoResize` con el contenedor sin alto, y «El callback no es una
 *   confirmación de pago».
 *
 * Dinero: ningún aviso suyo cuenta como pago. Aquí solo se decide si se le pregunta al servidor como «ya mandó su pago»
 * (`enviado`, `sin_red`) o si es seguro que no salió nada (`fallo`). Con duda, nunca `fallo`.
 */

/**
 * LO QUE NO SE SABE hasta tener las llaves de prueba, todo aquí (`.worktrees\q4a-pieza\LEEME.md`, «La pieza en Pago»). Cada valor
 * es el del lado seguro; se cambia solo con lo visto, y con su prueba en `tests/conekta-componente.test.ts`.
 */
export const POR_CONFIRMAR = {
  /** [G] usa '#example'; [R] dice «el id del contenedor» y usa 'example'. Va la más nueva. Si no monta, `(id) => id`. */
  destino: (id: string): string => `#${id}`,
  /**
   * `onFormError`, «un error de validación del formulario» [R]: no está escrito que entonces no se mande nada. Mientras, `enviado`:
   * con un campo mal, ella ve «Confirmando» hasta 2 minutos y pierde lo escrito. Solo si se ve que la orden queda sin ningún
   * cargo pasa a `fallo` (la tarjeta se queda y «Pagar» vuelve). Sin esto resuelto no se enciende el cobro.
   */
  trasErrorDeFormulario: 'enviado' as EnvioPieza,
  /**
   * Cuánto se espera a que avise algo tras mandarle el pago. No está escrito que siempre avise. Largo, porque el banco puede pedir
   * su código dentro de la pieza y al acabarse se quita; a los 30 s ya vuelven las salidas (`ATORADO_MS`).
   */
  topeRespuestaMs: 5 * 60_000,
  /**
   * `onFinalizePayment` puede traer `nextAction`, «acción siguiente, p. ej. una redirección 3DS» [R] [G]. No está escrito si entonces
   * vuelve a avisar: se sigue esperando (otro aviso o el tope), porque terminar le quitaría la pieza con el banco a medias.
   */
  faltaOtroPaso: (orden: unknown): boolean => ((orden as { nextAction?: unknown } | null | undefined)?.nextAction ?? null) !== null,
  /**
   * Cuánto se espera su formulario, desde que se pide el script y otra vez desde que se monta, antes de decir «No pudimos abrir el
   * pago.». Ni [R] ni [G] dan un tiempo, ni un aviso de que no cargó (releídas el 2026-12-26). Si llega después, el aviso se quita.
   */
  esperaFormularioMs: 30_000,
  /**
   * Lo mismo con el formulario ya a la vista, desde que se ve hasta que da su función. No está escrito si la da al cargar o hasta que
   * los campos están completos («listo para pagarse» [R]). Largo, porque si es lo segundo, el aviso le quitaría el formulario
   * mientras escribe: si se ve que es así, con el formulario a la vista no se avisa por tiempo.
   */
  esperaFuncionMs: 3 * 60_000,
} as const;

const GUION = 'https://pay.conekta.com/v1.0/js/conekta-checkout.min.js';
/** Si su script no carga: otra vez a los 5 s, tres veces, y después cada que vuelva la red. */
const REINTENTO_GUION_MS = 5_000;
const REINTENTOS_GUION = 3;
/** El contenedor. Fijo y no de `useId`: puede ir en un selector. Solo hay una pieza por página. */
export const ID_PIEZA = 'luma-pieza-conekta';
/** Los tres colores que deja cambiar [G], los del dibujo (DIBUJO-o): carbón, y el gris de apoyo de la app (carbón al 75 %) sobre su blanco. */
const OPCIONES = { autoResize: true, backgroundMode: 'lightMode', inputType: 'minimalMode', colorPrimary: '#2c2c2c', colorText: '#2c2c2c', colorLabel: '#606161' } as const;

export type DatosConekta = { checkoutRequestId: string; llavePublica: string; locale: string };
export type EstadoPieza = {
  /** Ya se ve su formulario. */
  visible: boolean;
  /** Ya dio su función de cobrar: se puede pagar. */
  lista: boolean;
  /**
   * No se pudo abrir: el script no cargó, avisó un error antes de poder pagar, o nunca dio su función. Con esto Pago dice «No se te
   * cobró nada.», así que nunca va si alguna vez la dio o avisó de un pago. Si carga tarde, se quita.
   */
  fallo: boolean;
};

type Avisos = {
  onGetInfoSuccess: () => void;
  onUpdateSubmitTrigger: (submit: unknown) => void;
  onFinalizePayment: (orden: unknown) => void;
  onChargeFailed: () => void;
  onErrorPayment: () => void;
  onFormError: () => void;
};
type Componentes = { Integration: (x: { config: Record<string, unknown>; callbacks: Avisos; options: typeof OPCIONES }) => void };

/** Los datos que da el conductor de Conekta en `embebido` (`pantallaDe` de `conekta.ts`), o null si son de otra pasarela. */
export function datosConekta(d: unknown): DatosConekta | null {
  if (d === null || typeof d !== 'object') return null;
  const { checkoutRequestId, llavePublica, locale } = d as Record<string, unknown>;
  const texto = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
  return texto(checkoutRequestId) && texto(llavePublica) && texto(locale) ? { checkoutRequestId, llavePublica, locale } : null;
}

let guion: Promise<Componentes> | null = null;
/** Su script, una vez por página. Si falla, se quita y la siguiente llamada lo pide otra vez. */
function cargarGuion(): Promise<Componentes> {
  guion ??= new Promise<Componentes>((bien, mal) => {
    const s = document.createElement('script');
    const falla = () => {
      guion = null;
      s.remove();
      mal(new Error('No cargó el script de Conekta'));
    };
    s.src = GUION;
    s.crossOrigin = 'anonymous';
    s.onload = () => {
      const c = (window as { ConektaCheckoutComponents?: Componentes }).ConektaCheckoutComponents;
      if (typeof c?.Integration === 'function') bien(c);
      else falla();
    };
    s.onerror = falla;
    document.head.append(s);
  });
  return guion;
}

type Opciones = {
  datos: DatosConekta;
  alCambiar: (e: EstadoPieza) => void;
  /** Avisó de un pago que no salió de nuestro botón (R29): la página tiene que preguntar. */
  alPagarSola: () => void;
};

export function crearPiezaConekta({ datos, alCambiar, alPagarSola }: Opciones) {
  // Sube al quitarla: los avisos y las cargas de un montaje anterior ya no cuentan.
  let montaje = 0;
  let estado: EstadoPieza = { visible: false, lista: false, fallo: false };
  let submit: (() => unknown) | null = null;
  /** Alguna vez dio su función (antes de eso el checkout no estaba «listo para pagarse» [R]) o avisó de un pago. */
  let pudoPagar = false;
  let espera: ReturnType<typeof setTimeout> | undefined;
  let enCurso: { promesa: Promise<EnvioPieza>; responde: (e: EnvioPieza) => void } | null = null;

  const pon = (x: Partial<EstadoPieza>) => {
    estado = { ...estado, ...x };
    alCambiar(estado);
  };
  /** No se sabe si salió. Sin señal lo dice como tal, para que la página avise «Sin internet.». */
  const duda = (): EnvioPieza => (navigator.onLine === false ? 'sin_red' : 'enviado');
  const yaSePuede = () => {
    pudoPagar = true;
    clearTimeout(espera);
  };
  const avisoDePago = (e: EnvioPieza) => {
    yaSePuede();
    if (enCurso) enCurso.responde(e);
    else alPagarSola();
    if (estado.fallo) pon({ fallo: false });
  };
  /**
   * No se pudo abrir. Con el formulario a la vista no es seguro que no saliera nada (Enter dentro de sus campos): antes de decirlo se
   * le pregunta al servidor, como con cualquier pago que no salió de nuestro botón.
   */
  const noAbrio = () => {
    clearTimeout(espera);
    if (pudoPagar) return;
    if (estado.visible) alPagarSola();
    pon({ fallo: true });
  };
  const esperar = (ms: number) => {
    clearTimeout(espera);
    if (!pudoPagar) espera = setTimeout(noAbrio, ms);
  };

  const montarPieza = (c: Componentes, este: number) => {
    const vivo = (f: () => void) => () => {
      if (este === montaje) f();
    };
    document.getElementById(ID_PIEZA)?.replaceChildren();
    esperar(POR_CONFIRMAR.esperaFormularioMs);
    try {
      c.Integration({
        config: { checkoutRequestId: datos.checkoutRequestId, publicKey: datos.llavePublica, locale: datos.locale, targetIFrame: POR_CONFIRMAR.destino(ID_PIEZA), useExternalSubmit: true },
        callbacks: {
          onGetInfoSuccess: vivo(() => {
            esperar(POR_CONFIRMAR.esperaFuncionMs);
            pon({ visible: true, fallo: false });
          }),
          onUpdateSubmitTrigger: (f) =>
            vivo(() => {
              submit = typeof f === 'function' ? () => (f as () => unknown)() : null;
              if (submit) yaSePuede();
              pon(submit ? { visible: true, lista: true, fallo: false } : { lista: false });
            })(),
          // «Se procesó correctamente», pero «no es una confirmación de pago» [R].
          onFinalizePayment: (orden) =>
            vivo(() => {
              if (!enCurso || !POR_CONFIRMAR.faltaOtroPaso(orden)) avisoDePago('enviado');
            })(),
          // El cargo falló: sí se intentó, así que cómo quedó y por qué lo dice el servidor.
          onChargeFailed: vivo(() => avisoDePago('enviado')),
          // «Ocurrió un error durante el pago» [R]: no dice si cobró. Antes de poder pagar no hay pago del que hablar.
          onErrorPayment: vivo(() => {
            if (pudoPagar) avisoDePago(duda());
            else {
              // Lo que dijo no se registra: podría traer datos del cobro.
              console.error('[compra] la pieza de Conekta avisó un error antes de poder pagar');
              noAbrio();
            }
          }),
          // Mientras escribe no es un pago; al mandarlo, `trasErrorDeFormulario`.
          onFormError: vivo(() => enCurso?.responde(POR_CONFIRMAR.trasErrorDeFormulario)),
        },
        options: OPCIONES,
      });
    } catch (e) {
      // Pudo quedar a medio montar: no se monta otra encima. Solo el nombre del error: el mensaje podría traer datos del cobro.
      console.error('[compra] la pieza de Conekta no se pudo montar', e instanceof Error ? e.name : typeof e);
      noAbrio();
    }
  };

  /** Arranca al ponerla en la página; da la limpieza. */
  const montar = () => {
    const este = ++montaje;
    let intentos = 0;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    let pidiendo = false;
    let llego = false;
    const pedir = () => {
      if (pidiendo || llego || este !== montaje) return;
      clearTimeout(reloj);
      pidiendo = true;
      cargarGuion().then(
        (c) => {
          pidiendo = false;
          llego = true;
          if (este === montaje) montarPieza(c, este);
        },
        () => {
          pidiendo = false;
          if (este !== montaje) return;
          if (intentos++ < REINTENTOS_GUION) reloj = setTimeout(pedir, REINTENTO_GUION_MS);
          else noAbrio();
        },
      );
    };
    /** Al abrir y cada que vuelve la red: el script otra vez, con todos sus reintentos y su espera. */
    const empezar = () => {
      if (pidiendo || llego) return;
      intentos = 0;
      esperar(POR_CONFIRMAR.esperaFormularioMs);
      if (estado.fallo) pon({ fallo: false });
      pedir();
    };
    window.addEventListener('online', empezar);
    empezar();
    return () => {
      montaje += 1;
      clearTimeout(reloj);
      clearTimeout(espera);
      window.removeEventListener('online', empezar);
      submit = null;
      // La página la quitó a medio envío (la compra cambió): no se sabe, y quien espera no se queda colgado.
      enCurso?.responde(duda());
    };
  };

  /** Le manda el pago con su función y espera su aviso. Que la función regrese no dice nada: no devuelve cómo le fue [R]. */
  const enviar = (): Promise<EnvioPieza> => {
    if (enCurso) return enCurso.promesa;
    // Lo único seguro: no hay función que llamar, así que de aquí no salió nada.
    if (!submit) return Promise.resolve('fallo');
    let responde!: (e: EnvioPieza) => void;
    const promesa = new Promise<EnvioPieza>((r) => {
      const reloj = setTimeout(() => responde(duda()), POR_CONFIRMAR.topeRespuestaMs);
      responde = (e) => {
        clearTimeout(reloj);
        enCurso = null;
        r(e);
      };
    });
    // Antes de llamarla: puede avisar ahí mismo.
    const este = { promesa, responde };
    enCurso = este;
    try {
      // La referencia dice que no devuelve nada; si diera una promesa que falla, tampoco se sabe si salió.
      Promise.resolve(submit()).catch(() => {
        if (enCurso === este) responde(duda());
      });
    } catch {
      responde(duda());
    }
    return promesa;
  };

  return { montar, enviar };
}

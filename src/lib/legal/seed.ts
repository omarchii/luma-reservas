import { HEALTH_CONSENT_VERSION, TERMS_VERSION } from '@/lib/alumna/legal';

/*
 * Los textos legales de arranque. Tomados de la web (`main` de luma-web: src\pages\terminos.astro, del 31 de octubre
 * de 2026, y privacidad.astro, del 5 de diciembre de 2026) el 2026-12-14, porque el usuario dice que los de la web ya
 * están revisados. Ningún dato de contacto va aquí: va el bloque `contacto`. Solo cambia la forma (sin la entrada de
 * Términos, D-62; «Algo: …» en un renglón). «Tus Derechos» va como en la web, palabra por palabra (el usuario,
 * 2026-12-14; deja sin efecto la forma «Acceso: …» del 2026-12-08, así que esos renglones ya no salen en negritas).
 */

const lista = (items: string[], titulo = '') => ({ tipo: 'lista' as const, titulo, items });
const parrafo = (texto: string) => ({ tipo: 'parrafo' as const, texto });
const contacto = { tipo: 'contacto' as const };

export const LEGAL_TEXTS_START = {
  version: TERMS_VERSION,
  terminos: {
    actualizado: '2026-10-31',
    // Sin párrafo de entrada (D-62, 2026-12-11): se aceptan con la casilla al crear la cuenta. No cambia lo que se acepta: ni
    // la versión ni la fecha se mueven.
    intro: '',
    secciones: [
      {
        titulo: 'Reservaciones',
        bloques: [
          lista([
            'Las reservaciones se realizan a través de nuestra plataforma en línea o por WhatsApp',
            'Te recomendamos reservar con al menos 24 horas de anticipación',
            'Los espacios son limitados y se asignan por orden de reservación',
            'Por favor llega 10 minutos antes de tu clase para prepararte',
          ]),
        ],
      },
      {
        titulo: 'Política de Cancelación',
        bloques: [
          parrafo('Cancelaciones sin cargo: hasta 6 horas antes del inicio de la clase.'),
          lista([
            'Cancelaciones con menos de 6 horas: se pierde la clase del paquete',
            'No presentarse (no-show): se pierde la clase del paquete',
            'Llegadas tarde de más de 10 minutos: por seguridad, no podrás tomar la clase',
          ]),
        ],
      },
      {
        titulo: 'Paquetes',
        bloques: [
          lista([
            'Los paquetes de 8 clases, 12 clases e Ilimitado tienen una vigencia de 30 días; el de 16 clases, de 45 días, a partir de la compra',
            'Las clases no utilizadas no son reembolsables ni transferibles',
            'Sin contratos ni renovaciones automáticas: compras un paquete nuevo solo cuando tú quieras',
          ]),
        ],
      },
      {
        titulo: 'Salud y Seguridad',
        bloques: [
          lista([
            'Antes de tu primera clase, completa nuestro cuestionario de salud',
            'Informa a tu instructora sobre lesiones, embarazo o condiciones médicas',
            'Consulta a tu médico antes de comenzar cualquier programa de ejercicio',
            'LÜMA Pilates no se hace responsable por lesiones derivadas de no seguir las instrucciones',
          ]),
        ],
      },
      {
        titulo: 'Código de Conducta',
        bloques: [
          parrafo('LÜMA es un espacio seguro para todas. Esperamos que:'),
          lista(['Trates con respeto a instructoras y compañeras', 'Silencies tu celular durante las clases', 'Cuides el equipo del estudio', 'Mantengas una higiene personal adecuada']),
        ],
      },
      {
        titulo: 'Qué Traer a Clase',
        bloques: [
          lista(['Ropa cómoda y ajustada', 'Calcetines antideslizantes', 'Botella de agua', 'Toalla pequeña'], 'Trae contigo'),
          lista(['Equipo Reformer', 'Props (pelotas, bandas)', 'Calcetines (en venta)', 'Agua purificada'], 'Nosotros proporcionamos'),
        ],
      },
      {
        titulo: 'Fotografías y Videos',
        bloques: [
          parrafo(
            'Ocasionalmente tomamos fotografías o videos para nuestras redes sociales y materiales promocionales. Si prefieres no aparecer, por favor avísanos antes de la clase. Nunca publicaremos tu imagen sin tu consentimiento.',
          ),
        ],
      },
      {
        titulo: 'Modificaciones',
        bloques: [
          parrafo(
            'Nos reservamos el derecho de modificar estos términos en cualquier momento. Los cambios serán publicados en esta página y, si son significativos, te notificaremos por correo electrónico.',
          ),
        ],
      },
      { titulo: 'Contacto', bloques: [parrafo('¿Tienes preguntas sobre estos términos? Estamos aquí para ayudarte:'), contacto] },
    ],
  },
  privacidad: {
    // 2026-12-05: se sumó lo de las copias de seguridad (Protección de Datos). Por eso cambió `version`.
    actualizado: '2026-12-05',
    intro: 'En LÜMA Pilates, respetamos tu privacidad y nos comprometemos a proteger tus datos personales. Esta política describe cómo recopilamos, usamos y protegemos tu información cuando visitas nuestro sitio web o utilizas nuestros servicios.',
    secciones: [
      {
        titulo: 'Información que Recopilamos',
        bloques: [
          parrafo('Podemos recopilar los siguientes tipos de información:'),
          lista([
            'Datos de contacto: nombre, correo electrónico, número de teléfono',
            'Información de reservas: clases reservadas, historial de asistencia',
            'Datos de salud: información relevante para tu práctica de Pilates (solo con tu consentimiento)',
            'Datos técnicos: dirección IP, tipo de navegador, páginas visitadas',
          ]),
        ],
      },
      {
        titulo: 'Uso de la Información',
        bloques: [
          parrafo('Utilizamos tu información para:'),
          lista([
            'Gestionar tus reservas y membresías',
            'Enviarte confirmaciones y recordatorios de clases',
            'Personalizar tu experiencia en el estudio',
            'Enviarte información sobre promociones y eventos (solo si lo autorizas)',
            'Mejorar nuestros servicios y sitio web',
          ]),
        ],
      },
      {
        titulo: 'Protección de Datos',
        bloques: [
          parrafo(
            'Implementamos medidas de seguridad técnicas y organizativas para proteger tus datos personales contra acceso no autorizado, pérdida o alteración. Nuestro sitio web utiliza encriptación SSL para proteger la transmisión de datos.',
          ),
          parrafo(
            'Si borras tus datos de salud, los quitamos de la app al momento y en el estudio ya nadie los ve. Pueden quedarse un tiempo en las copias de seguridad de nuestra base de datos, hasta que esas copias se renuevan solas.',
          ),
        ],
      },
      {
        titulo: 'Compartir Información',
        bloques: [
          parrafo(
            'No vendemos ni compartimos tu información personal con terceros, excepto cuando sea necesario para proporcionar nuestros servicios (por ejemplo, procesadores de pago) o cuando la ley lo requiera. Todos nuestros proveedores de servicios están obligados a mantener la confidencialidad de tus datos.',
          ),
        ],
      },
      {
        titulo: 'Tus Derechos',
        bloques: [
          parrafo('De acuerdo con la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP), tienes derecho a:'),
          lista([
            'Acceder a tus datos personales',
            'Rectificar datos inexactos o incompletos',
            'Cancelar tus datos cuando ya no sean necesarios',
            'Oponerte al tratamiento de tus datos para fines específicos',
          ]),
        ],
      },
      {
        titulo: 'Cookies',
        bloques: [
          parrafo(
            'Nuestro sitio web utiliza cookies para mejorar tu experiencia de navegación. Puedes configurar tu navegador para rechazar cookies, aunque esto puede afectar algunas funcionalidades del sitio.',
          ),
        ],
      },
      { titulo: 'Contacto', bloques: [parrafo('Para ejercer tus derechos ARCO o si tienes preguntas sobre esta política, contáctanos:'), contacto] },
    ],
  },
  permisoSalud: {
    version: HEALTH_CONSENT_VERSION,
    // La web no trae una frase de consentimiento aparte (lo de salud está en Privacidad): se queda la del dibujo aprobado,
    // que el usuario dio por buena con los textos de la web el 2026-12-14. Al cambiarla, cambiar también su versión.
    texto: 'Acepto que LÜMA guarde estos datos para cuidarme en clase.',
  },
};

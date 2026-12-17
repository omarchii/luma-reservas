import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { PonerseAlDia } from '@/components/alumna/al-dia';
import { AvisoAlLlegar, AvisoTrasTextos } from '@/components/alumna/aviso-tras-textos';
import { AvisosAlAbrir } from '@/components/alumna/avisos/avisos-al-abrir';
import { AvisosProvider } from '@/components/alumna/avisos/avisos-contexto';
import { PushSync } from '@/components/alumna/avisos/push-sync';
import { MetaLograda } from '@/components/alumna/camino/meta-lograda';
import { OfertaAviso } from '@/components/alumna/espera/oferta-aviso';
import { PuntoOfertas } from '@/components/alumna/espera/punto';
import { RastroAlumna } from '@/components/alumna/rastro';
import { TeRegalamos } from '@/components/alumna/regalo/te-regalamos';
import { GestoRegresar } from '@/components/alumna/regresar-gesto';
import { HojaYaEntraste } from '@/components/alumna/hoja-ya-entraste';
import { RefreshAlumnaSession } from '@/components/alumna/refresh-session';
import { SaldoCard } from '@/components/alumna/saldo-card';
import { AlumnaShell } from '@/components/alumna/shell';
import { db } from '@/db';
import { metaEspera } from '@/lib/alumna/espera-textos';
import { cortesiasSinVer } from '@/lib/alumna/cortesia';
import { coachViews } from '@/lib/alumna/horario';
import { ALUMNA_PATH_HEADER } from '@/lib/alumna/host';
import { hojaYaEntraste } from '@/lib/alumna/contrasena-base';
import { AVISO_CONTRASENA } from '@/lib/alumna/contrasena-textos';
import { TERMS_URL } from '@/lib/alumna/legal';
import { pendingGoal } from '@/lib/alumna/metas';
import type { Regalo } from '@/lib/alumna/regalo-texto';
import { errorSummary } from '@/lib/alumna/safe-log';
import { safeReturn } from '@/lib/alumna/safe-return';
import { loadSaldoCardHoy } from '@/lib/alumna/saldo-hoy';
import { getAlumna, getAlumnaYSesion } from '@/lib/alumna/session';
import { rutaATextos } from '@/lib/alumna/textos-ruta';
import { unreadCount } from '@/lib/avisos/bandeja';
import { pushPublicKey } from '@/lib/avisos/vapid';
import { studioDate } from '@/lib/booking/time';
import { ofertasDeLaCarga } from './ofertas-de-la-carga';

/**
 * Las pantallas de la app, dentro del armazón. Sin cuenta no hay armazón: cada página decide (el horario sin cuenta
 * o mandar a Entrar). Con cuenta y un paso pendiente de la primera vez, primero ese paso.
 * Aquí se pasa el hueco del armazón `pass` (el saldo, 2c). La campana no va por un hueco: cada página la pone en su
 * cabecera, y el número de nuevos lo comparte `AvisosProvider` (2e). Y va el aviso «Se liberó tu lugar» al abrir la app
 * (2e-espera).
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const alumna = await getAlumna();
  if (!alumna)
    return (
      <>
        {children}
        {/* El horario sin cuenta también dice «Hoy»: se pone al día al volver y a la medianoche (5a, F12). */}
        <PonerseAlDia />
        {/* La misma pieza que con sesión (misma `key`): si la sesión se cerró en otro aparato con la hoja abierta, la hoja
            se queda y dice «No pudimos guardarla…» en vez de irse con el armazón. */}
        <HojaYaEntraste key="ya-entraste" modo={null} email="" />
      </>
    );
  if (alumna.firstTime) {
    // Le falta un paso: a terminarlo, y de ahí de regreso a donde iba (safeReturn deja pasar solo rutas de la app).
    const volver = safeReturn((await headers()).get(ALUMNA_PATH_HEADER));
    // Menos Términos y privacidad: las ligas de la casilla de Tus datos los abren antes de aceptarlos (D-62). Van sueltos,
    // como sin cuenta.
    if (volver.split('?')[0] === TERMS_URL) return children;
    redirect(volver === '/' ? '/entrar' : `/entrar?volver=${encodeURIComponent(volver)}`);
  }
  if (alumna.textosPendientes) {
    // Cambiaron los Términos o la Privacidad: primero los acepta, y de ahí de regreso a donde iba.
    redirect(rutaATextos((await headers()).get(ALUMNA_PATH_HEADER)));
  }
  const now = new Date();
  // «Ya entraste» (plan del fondo, opción A, 2026-12-16): entró con código y le toca la hoja de la contraseña; sube aquí,
  // en la página a la que iba, mientras dure su pase. Va antes que todo: con ella, «Se liberó tu lugar», la meta (y el
  // regalo) esperan a que la cierre. La sesión ya se leyó (getAlumna, la misma lectura). Si la lectura falla, sin hoja.
  const sessionId = (await getAlumnaYSesion())?.sessionId;
  const leyendoYaEntraste = sessionId
    ? hojaYaEntraste(db, { sessionId, alumnaId: alumna.id }).catch((err: unknown) => {
        console.error('[alumna] no se pudo leer la hoja de «Ya entraste»:', errorSummary(err));
        return null;
      })
    : null;
  const [saldo, unread, ofertas] = await Promise.all([
    loadSaldoCardHoy(alumna.id),
    unreadCount(db, alumna.id),
    // El aviso «Se liberó tu lugar» al abrir la app (lectura 13). Si la lectura falla, la página sale sin el aviso.
    ofertasDeLaCarga(alumna.id),
  ]);
  // La meta por celebrar (H12). Corre en todas las pantallas: si falla, la página sale sin la ventana. Con un lugar
  // liberado en pie, espera (primero el lugar, después la meta): ni se lee ni se anota como vista.
  const yaEntraste = await leyendoYaEntraste;
  const oferta = metaEspera(ofertas, now.getTime());
  const meta = yaEntraste || oferta
    ? null
    : await pendingGoal(db, alumna.id).catch((err: unknown) => {
        console.error('[alumna] no se pudo leer la meta por celebrar:', errorSummary(err));
        return null;
      });
  // El regalo del estudio (G1): después de «Ya entraste», del lugar liberado y de la meta. Si sale una de esas, espera a otra
  // apertura: ni se lee ni se anota como visto. Si la lectura falla, la página sale sin la hoja.
  const regalos: Regalo[] =
    yaEntraste || oferta || meta
      ? []
      : await cortesiasSinVer(db, alumna.id, studioDate(now)).catch((err: unknown) => {
          console.error('[alumna] no se pudo leer el regalo:', errorSummary(err));
          return [];
        });
  const metaCoach = meta?.clase ? ((await coachViews(db, [meta.clase.coachId]).catch(() => []))[0] ?? null) : null;
  return (
    <>
      {/* Renueva la cookie de 90 días una vez por carga (getAlumna no puede: corre en el servidor sin escribir cookies). */}
      <RefreshAlumnaSession />
      {/* Reservar y Mis clases se ponen al día al volver a la app y a la medianoche de Cancún (5a, F12). No pinta nada. */}
      <PonerseAlDia />
      {/* De dónde venía: la ✕ de las páginas hijas regresa ahí (J1). */}
      <RastroAlumna />
      {/* Pone al día este aparato para los avisos de la app y el número del ícono (2e). */}
      <PushSync publicKey={pushPublicKey()} unread={unread} />
      <AvisosProvider unread={unread}>
        {/* En celular, deslizar de la orilla izquierda hace lo que la ✕ o la flecha de la pantalla (DESIGN_RULES §6). */}
        <GestoRegresar>
          <AlumnaShell alumna={{ name: alumna.name, lastName: alumna.lastName }} pass={<SaldoCard texto={saldo} />}>
            {children}
            {/* «Gracias, Sofía. Ya puedes seguir.» al volver de aceptar los textos (textos6, estado `listo`). */}
            <AvisoTrasTextos />
            {/* «Listo: ya tienes contraseña.» o «Listo: contraseña cambiada.» al guardar en la hoja de «Ya entraste». */}
            <AvisoAlLlegar clave={AVISO_CONTRASENA} marca="contrasena" />
            <OfertaAviso ofertas={yaEntraste ? [] : ofertas} ahora={now.toISOString()} />
            {/* Sus lugares en pie, para el punto de «Mis clases» (4c). */}
            <PuntoOfertas ofertas={ofertas} ahora={now.toISOString()} />
            {meta ? <MetaLograda key={meta.n} meta={meta} coach={metaCoach} /> : null}
            {/* «Te regalamos clases» (G1), una vez por regalo. */}
            {regalos.length > 0 ? <TeRegalamos key={regalos.map((r) => r.saleId).join()} regalos={regalos} /> : null}
            {/* «¿Te recordamos tus clases?» la primera vez que la abre desde su inicio (C10). Si sale otra hoja (el lugar
                liberado, la meta o el regalo: primero el regalo, `DIBUJO-l` §4), otro día. */}
            <AvisosAlAbrir otraHoja={oferta || !!meta || regalos.length > 0 || !!yaEntraste} />
          </AlumnaShell>
        </GestoRegresar>
      </AvisosProvider>
      {/* Siempre puesta y fuera del armazón: se queda abierta aunque el armazón deje de mandarla o se vaya (sesión cerrada). */}
      <HojaYaEntraste key="ya-entraste" modo={yaEntraste} email={alumna.email} />
    </>
  );
}

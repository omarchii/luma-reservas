// ¿Bajan las letras de Google a la hora corrida? Se corre dentro de a-la-hora.sh, antes del navegador de la CI:
//   bash scripts/e2e-hora/a-la-hora.sh "2026-12-09 11:00" node scripts/e2e-hora/letras-a-la-hora.cjs
// `next dev` baja Outfit, Young Serif y Fraunces de Google al compilar (next/font/google, src/app/layout.tsx) y valida el
// certificado con la fecha del reloj corrido. Si el certificado de Google no vale a esa hora (Google lo cambia cada dos o
// tres meses y la hora fija de la Red se queda atrás), sale con la letra de reemplazo sin avisar y fallan, solo ahí, las
// pruebas que miden texto. Aquí se dice claro y se para: hay que mover RED_HORA (scripts/red.cjs) y rehacer la base de la Red.
// Si Google no contesta por otra causa (la red), solo avisa: eso no depende de la hora y no es de esta revisión.
const SITIOS = ['https://fonts.googleapis.com/css2?family=Outfit&display=swap', 'https://fonts.gstatic.com/'];
// Los errores de OpenSSL por la fecha del certificado (o de alguno de su cadena).
const DE_FECHA = new Set(['CERT_NOT_YET_VALID', 'CERT_HAS_EXPIRED', 'ERR_TLS_CERT_NOT_YET_VALID', 'ERR_TLS_CERT_HAS_EXPIRED']);

async function probar(url) {
  try {
    // Solo importa que el certificado valga: cualquier respuesta (también un 404) quiere decir que sí.
    await fetch(url, { signal: AbortSignal.timeout(20_000) });
    return null;
  } catch (error) {
    const causa = error?.cause ?? error;
    return { url, codigo: causa?.code ?? causa?.name ?? 'desconocido', mensaje: causa?.message ?? String(error) };
  }
}

(async () => {
  const ahora = new Date().toLocaleString('es-MX', { timeZone: 'America/Cancun', dateStyle: 'medium', timeStyle: 'short' });
  const fallas = (await Promise.all(SITIOS.map(probar))).filter(Boolean);
  const deFecha = fallas.filter((f) => DE_FECHA.has(f.codigo));
  for (const f of fallas.filter((x) => !DE_FECHA.has(x.codigo))) {
    console.log(`::warning::No se pudo revisar ${new URL(f.url).host} (${f.codigo}: ${f.mensaje}); no depende de la hora y se sigue.`);
  }
  if (deFecha.length) {
    for (const f of deFecha) {
      console.log(`::error::El certificado de ${new URL(f.url).host} no vale el ${ahora} (${f.codigo}): con el reloj a esa hora, next dev usa la letra de reemplazo y fallan las pruebas que miden texto. Mueve RED_HORA (scripts/red.cjs) a una fecha cercana y rehaz la base de la Red (pnpm red <lado> --base --forzar).`);
    }
    process.exit(1);
  }
  console.log(`Las letras de Google bajan el ${ahora} de Cancún${fallas.length ? ' (sin revisar alguna, arriba)' : ''}.`);
})();

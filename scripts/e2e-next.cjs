/* eslint-disable @typescript-eslint/no-require-imports -- script de Node suelto, sin TypeScript */
// Levanta `next dev` en el puerto de las pruebas de navegador: 3100, o el de E2E_PORT.
// Cada sesión con navegador usa su puerto (README, «Varias sesiones a la vez»).
const { spawn } = require('node:child_process');

const puerto = process.env.E2E_PORT ?? '3100';
if (!/^\d+$/.test(puerto)) {
  console.error(`E2E_PORT debe ser un número (llegó «${puerto}»).`);
  process.exit(1);
}
const next = spawn(process.execPath, [require.resolve('next/dist/bin/next'), 'dev', '-p', puerto], { stdio: 'inherit' });
for (const senal of ['SIGINT', 'SIGTERM']) process.on(senal, () => next.kill(senal));
next.on('exit', (codigo) => process.exit(codigo ?? 0));

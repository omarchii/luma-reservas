import { createInterface } from 'node:readline/promises';

/**
 * Pide escribir SI por la consola (como `acuity:aplicar`), u otra frase si se dice cuál. Cualquier otra cosa es no, y también
 * que la entrada se cierre sin contestar (sin terminal, ventana cerrada, Ctrl+C): `question` se quedaría esperando y Node
 * saldría con 0, como si todo hubiera terminado bien.
 */
export async function confirmar(pregunta: string, frase = 'SI'): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const cerrada = new Promise<null>((ok) => rl.once('close', () => ok(null)));
    const r = await Promise.race([rl.question(pregunta), cerrada]);
    if (r === null) console.log('');
    return r?.trim() === frase;
  } finally {
    rl.close();
  }
}

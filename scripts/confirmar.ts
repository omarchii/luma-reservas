import { createInterface } from 'node:readline/promises';

/** Pide escribir SI por la consola (como `acuity:aplicar`). Cualquier otra cosa es no. */
export async function confirmar(pregunta: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(pregunta)).trim() === 'SI';
  } finally {
    rl.close();
  }
}

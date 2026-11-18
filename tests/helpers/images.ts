import sharp from 'sharp';

let cached: Buffer | undefined;

/** Un JPEG pequeño de retrato (600 x 800), suficiente para cualquier forma de foto. */
export async function tinyJpeg(): Promise<Buffer> {
  cached ??= await sharp({ create: { width: 600, height: 800, channels: 3, background: '#b2665a' } }).jpeg().toBuffer();
  return cached;
}

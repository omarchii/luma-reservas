import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { publication, setting } from '@/db/schema';
import { footerFrom, instagramHandle, loadEmailFooter } from '@/lib/email/footer';
import { whatsappDisplay } from '@/lib/phone';
import { createTestDb } from './helpers/db';

describe('pie de los correos', () => {
  const estudio = {
    contacto: { telefono: '+52 998 407 8307', whatsapp: '529984078307', correo: 'x@y.mx' },
    direccion: { direccion: 'Av. Las Torres MZA.30 Lote 01', cp: '77535', ciudad: 'Cancún', estado: 'Quintana Roo', enlaceMapa: 'https://maps.app.goo.gl/abc' },
    redes: { instagram: 'https://instagram.com/lumapilates.cun' },
  };

  it('arma el pie con los datos del estudio', () => {
    expect(footerFrom(estudio)).toEqual({
      direccion: 'Av. Las Torres MZA.30 Lote 01, CP 77535, Cancún, Quintana Roo',
      mapa: 'https://maps.app.goo.gl/abc',
      whatsapp: { texto: '+52 998 407 8307', url: 'https://wa.me/529984078307' },
      instagram: { texto: '@lumapilates.cun', url: 'https://instagram.com/lumapilates.cun' },
    });
  });

  it('sin datos no inventa nada', () => {
    expect(footerFrom({})).toEqual({});
    expect(footerFrom({ contacto: { telefono: '', whatsapp: '', correo: '' }, direccion: { direccion: '', cp: '', ciudad: '', estado: '', enlaceMapa: '' }, redes: { instagram: '' } })).toEqual({});
  });

  it('da formato al WhatsApp y al Instagram', () => {
    expect(whatsappDisplay('529984078307')).toBe('+52 998 407 8307');
    expect(whatsappDisplay('15551234567')).toBe('+1 555 123 4567');
    expect(instagramHandle('https://www.instagram.com/lumapilates.cun/')).toBe('@lumapilates.cun');
  });
});

describe('loadEmailFooter', () => {
  let db: Db;
  beforeEach(async () => {
    db = await createTestDb();
  });

  const guardados = {
    contacto: { telefono: '', whatsapp: '529981112222', correo: '' },
    direccion: { direccion: 'Dirección guardada', enlaceMapa: '' },
    redes: { instagram: '' },
  };
  async function guardar() {
    for (const [key, value] of Object.entries(guardados)) await db.insert(setting).values({ key, value, version: 1 });
  }

  it('con una publicación lista usa su snapshot, aunque los ajustes sean distintos', async () => {
    await guardar();
    await db.insert(publication).values({
      status: 'lista',
      snapshot: {
        estudio: {
          contacto: { telefono: '', whatsapp: '529984078307', correo: '' },
          direccion: { direccion: 'Dirección publicada', enlaceMapa: 'https://maps.app.goo.gl/abc' },
          redes: { instagram: 'https://instagram.com/lumapilates.cun' },
        },
      },
    });
    expect(await loadEmailFooter(db)).toEqual({
      direccion: 'Dirección publicada',
      mapa: 'https://maps.app.goo.gl/abc',
      whatsapp: { texto: '+52 998 407 8307', url: 'https://wa.me/529984078307' },
      instagram: { texto: '@lumapilates.cun', url: 'https://instagram.com/lumapilates.cun' },
    });
  });

  it('sin publicación usa los ajustes guardados', async () => {
    await guardar();
    expect(await loadEmailFooter(db)).toEqual({
      direccion: 'Dirección guardada',
      whatsapp: { texto: '+52 998 111 2222', url: 'https://wa.me/529981112222' },
    });
  });

  it('si la consulta falla devuelve {} sin lanzar', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const roto = {
      select: () => {
        throw new Error('se cayó');
      },
    } as unknown as Db;
    expect(await loadEmailFooter(roto)).toEqual({});
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});

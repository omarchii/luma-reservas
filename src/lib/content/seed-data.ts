import type { SettingKey, SettingValue } from '@/lib/settings/schemas';
import type { TeamKind } from '@/lib/team/schemas';

// Copiado de ..\web\src\config\site.ts, content.ts y components\Gallery.astro al 2026-11-17.

export const SEED_SETTINGS: { [K in SettingKey]: SettingValue<K> } = {
  contacto: { telefono: '+52 998 407 8307', whatsapp: '529984078307', correo: 'lumapilates.cun@gmail.com' },
  direccion: {
    direccion: 'Av. Las Torres MZA.30 Lote 01, Local 1 Altos, SM.523',
    cp: '77535',
    ciudad: 'Cancún',
    estado: 'Quintana Roo',
    enlaceMapa: 'https://maps.app.goo.gl/c5hfiXKgQQLLyUUUA',
  },
  horario: {
    renglones: [
      { dias: 'Lunes a Sábado', horas: '6AM - 11AM · 5PM - 10PM', semana: [0, 1, 2, 3, 4, 5], turnos: [['06:00', '11:00'], ['17:00', '22:00']] },
      { dias: 'Domingo', horas: 'Cerrado', semana: [6], turnos: [] },
    ],
  },
  redes: { instagram: 'https://instagram.com/lumapilates.cun' },
  reservas: { enlaceReservas: 'https://luma-pilates.as.me/' },
};

/** `photoFile`: ruta dentro de `web/public/images/`, para el script de fotos. */
export const SEED_TEAM: { name: string; role: string; certification: string; bio: string; kind: TeamKind; photoFile: string }[] = [
  { name: 'Ximena', role: 'Co-Fundadora', certification: 'Barista UMAMI', bio: '', kind: 'fundadora', photoFile: 'instructoras/ximena.webp' },
  { name: 'Valeria', role: 'Co-Fundadora', certification: 'Nutrióloga', bio: '', kind: 'fundadora', photoFile: 'instructoras/valeria.webp' },
  {
    name: 'Angelia',
    role: 'Co-Fundadora',
    certification: 'Barista UMAMI',
    bio: 'Co-fundadora de LÜMA y barista de UMAMI, el café dentro del estudio. Cree que el bienestar va más allá del movimiento — también se disfruta en una buena taza.',
    kind: 'fundadora',
    photoFile: 'instructoras/angelina.webp',
  },
  {
    name: 'Mary Tere',
    role: 'Instructora',
    certification: 'Certificada en Pilates & Yoga',
    bio: 'Aporta una combinación única de fuerza y flexibilidad a cada clase. Su enfoque integral conecta cuerpo y mente.',
    kind: 'instructora',
    photoFile: 'instructoras/mary-tere.webp',
  },
  {
    name: 'Gaby',
    role: 'Instructora',
    certification: 'Pilates Reformer · Avalada por la SEP',
    bio: 'Combina fortalecimiento y flexibilidad en cada clase. Su energía y motivación hacen de cada sesión una experiencia transformadora.',
    kind: 'instructora',
    photoFile: 'instructoras/gaby.webp',
  },
  {
    name: 'Vero',
    role: 'Instructora',
    certification: 'Certificada en Pilates Reformer',
    bio: 'Aporta dedicación y calidez a cada clase. Su compromiso con el movimiento consciente inspira a conectar con tu cuerpo.',
    kind: 'instructora',
    photoFile: 'instructoras/vero-catzin.webp',
  },
  {
    name: 'Valeria de Santiago Ruiz',
    role: 'Instructora',
    certification: 'Pilates Reformer',
    bio: 'Cree que el Pilates es para todos y que LÜMA es un espacio seguro, tranquilo y divertido para moverte a tu ritmo.',
    kind: 'instructora',
    photoFile: 'instructoras/valeria-de-santiago-ruiz.webp',
  },
  {
    name: 'Andrea Silva Tappan',
    role: 'Instructora',
    certification: 'Pilates Reformer',
    bio: 'Le encantan Disney, Glee, cantar en el coche, el mar y los amaneceres. La motivan su familia, sus perritos y la versión de sí misma que quiere llegar a ser.',
    kind: 'instructora',
    photoFile: 'instructoras/andrea-silva-tappan.webp',
  },
];

export const SEED_GALLERY = [
  { slot: 1, alt: 'Arcos y diseño interior del estudio LÜMA', photoFile: 'studio/studio-arcos.webp' },
  { slot: 2, alt: 'Grupo de alumnas en el estudio LÜMA Pilates', photoFile: 'estudio/grupo-alumnas-estudio.webp' },
  { slot: 3, alt: 'Reformers en el estudio LÜMA Pilates', photoFile: 'studio/studio-reformers.webp' },
  { slot: 4, alt: 'Clase grupal de Pilates Reformer en LÜMA', photoFile: 'clase/clase-grupal-reformer.webp' },
  { slot: 5, alt: 'Clase de Pilates Reformer en LÜMA Cancún', photoFile: 'clase/clase-reformer-1.webp' },
  { slot: 6, alt: 'Fundadoras de LÜMA Pilates en el estudio', photoFile: 'estudio/fundadoras-estudio-pilates.webp' },
  { slot: 7, alt: 'Instructora de Pilates con pelota de ejercicio en LÜMA Cancún', photoFile: 'clase/instructora-ejercicio-pelota.webp' },
  { slot: 8, alt: 'Alumnas practicando con cuerdas en clase de Pilates Reformer en LÜMA', photoFile: 'clase/alumnas-reformer-cuerdas.webp' },
  { slot: 9, alt: 'Grupo de alumnas en el estudio LÜMA Pilates', photoFile: 'estudio/grupo-alumnas-estudio.webp' },
  { slot: 10, alt: 'Fundadoras de LÜMA Pilates en el estudio', photoFile: 'estudio/fundadoras-estudio-pilates.webp' },
  { slot: 11, alt: 'Arcos del estudio LÜMA Pilates', photoFile: 'studio/studio-arcos.webp' },
  { slot: 12, alt: 'Alumnas practicando Pilates Reformer con cuerdas en LÜMA', photoFile: 'clase/alumnas-reformer-cuerdas.webp' },
  { slot: 13, alt: 'Detalle de los reformers en LÜMA Pilates', photoFile: 'studio/studio-reformers.webp' },
] as const;

// SPDX-FileCopyrightText: 2026 clemgrass
// SPDX-License-Identifier: Apache-2.0

// Textos del sitio en los dos idiomas (ADR 0008). Español en `/`, inglés en `/en/`.

export type Lang = 'es' | 'en';

export const LANGS: readonly Lang[] = ['es', 'en'];

/** Prefijo de las rutas de cada idioma. */
export const prefix = (lang: Lang) => (lang === 'es' ? '' : '/en');

// En los títulos, "35 mm" lleva un espacio duro (U+00A0): no se parte entre líneas.
export const text = {
  es: {
    title: 'Mis fotos análogas 35 mm favoritas',
    description: 'Fotos análogas en 35 mm, sobre una mesa de luz.',
    camera: 'Cámara réflex dibujada en alambre',
    photos: 'Fotos',
    light: 'Luz de la mesa',
    turnOff: 'Apagar la luz de la mesa',
    back: 'Volver a la mesa de luz',
    notFound: 'Página no encontrada',
    otherLang: 'English',
    photosLicense: 'Fotos bajo',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.es',
    codeLicense: 'código bajo',
    creditLabel: 'Ejemplo de crédito:',
    creditTitle: '«Andén del metro»',
    creditBy: 'de',
  },
  en: {
    title: 'My favorite 35 mm film photos',
    description: '35 mm film photos, laid out on a light table.',
    camera: 'Wireframe drawing of an SLR camera',
    photos: 'Photos',
    light: 'Light table',
    turnOff: 'Turn off the light table',
    back: 'Back to the light table',
    notFound: 'Page not found',
    otherLang: 'Español',
    photosLicense: 'Photos under',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/deed.en',
    codeLicense: 'code under',
    creditLabel: 'Example credit:',
    creditTitle: '“Metro platform”',
    creditBy: 'by',
  },
} as const satisfies Record<Lang, Record<string, string>>;

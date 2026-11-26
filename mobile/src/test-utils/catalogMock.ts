// A catalog where ar, fr, ha, es, pt-PT and zh-Hant are visible and de is not.
const lang = (code: string, rtl = false, coverage = 1) => ({ code, name: code, nativeName: code, rtl, reviewed: code === 'en', coverage });

export const catalogMock = {
  languages: [
    lang('en'),
    lang('ar', true),
    lang('fr'),
    lang('ha'),
    lang('es'),
    lang('pt-BR'),
    lang('pt-PT'),
    lang('zh-Hans'),
    lang('zh-Hant'),
    lang('ps', true),
    lang('de', false, 0.4),
  ],
  loaders: {
    en: () => ({ search: 'Search' }),
    ar: () => ({ search: 'بحث' }),
    fr: () => ({ search: 'Rechercher' }),
    ha: () => ({ search: 'Bincika' }),
  },
};

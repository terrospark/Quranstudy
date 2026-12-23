// Runs before the app bundle. If the app has not replaced the loading note after 20 s (very slow
// network, an old browser, a blocked script), say so and point to the app stores.
(function () {
  setTimeout(function () {
    var boot = document.getElementById('jariya-boot');
    if (boot) boot.className = 'failed';
  }, 20000);
})();

// A link straight into the reader starts its downloads now, beside the app bundle, instead of one
// after another once the bundle has run. scripts/early-fetch-web.mjs fills in the built file names;
// until then EARLY is null and nothing here runs. Everything is only a head start: the app fetches
// whatever is missing itself.
(function () {
  var EARLY = null;
  if (!EARLY || !/^\/reader\/\d+\/?$/.test(location.pathname)) return;

  function preload(href, as) {
    var link = document.createElement('link');
    link.rel = 'preload';
    link.as = as;
    if (as === 'font') link.crossOrigin = 'anonymous';
    link.href = href;
    document.head.appendChild(link);
  }
  EARLY.code.forEach(function (href) { preload(href, 'script'); });

  var saved;
  try {
    saved = JSON.parse(localStorage.getItem('jariya.reader')).state;
  } catch (e) {
    return;
  }
  if (!saved || saved.layout !== 'mushaf' || saved.mushafMotion === 'scroll') return;

  // Same faces as mushafFonts() in src/theme/mushafFonts.ts; boot.test.ts keeps the two in step.
  var FACES = {
    uthmani: ['AmiriQuran'],
    naskh: ['ScheherazadeNew'],
    imlaei: ['ScheherazadeNew'],
    indopak: ['NotoNastaliqUrdu']
  };
  var query = new URLSearchParams(location.search);
  var indopak = query.get('print') === 'indopak16';
  var script = FACES[saved.script] ? saved.script : 'uthmani';
  var names = [
    'InstrumentSans-Regular', 'InstrumentSans-Medium', 'InstrumentSans-SemiBold', 'InstrumentSans-Bold',
    'BricolageGrotesque-Bold', 'UthmanicHafs', 'SurahNames', 'NotoKufiArabic-SemiBold'
  ].concat(FACES[script]);
  if (indopak && script !== 'indopak') names = names.concat(FACES.indopak);
  names.forEach(function (name) { preload(EARLY.fonts[name], 'font'); });

  // The open page's own font, from Quran Foundation as always. The bytes are only handed to the app:
  // checking, saving and the 7-day limit stay in src/features/reader/qcfWebCache.ts.
  var page = Number(query.get('page'));
  if (script !== 'uthmani' || saved.tajweed === true || indopak) return;
  if (!(page >= 1 && page <= 604 && page % 1 === 0)) return;
  var url = 'https://verses.quran.foundation/fonts/quran/hafs/v2/ttf/p' + page + '.ttf';
  var kept = window.caches ? caches.match(url).catch(function () {}) : Promise.resolve();
  window.jariyaPageFont = {
    url: url,
    bytes: kept.then(function (hit) {
      if (hit) return null;
      return fetch(url, { cache: 'no-store', mode: 'cors', credentials: 'omit' }).then(function (res) {
        return res.ok ? res.arrayBuffer() : null;
      });
    }).catch(function () { return null; })
  };
})();

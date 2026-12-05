import { useCallback, useEffect, useState } from 'react';

export type UILang = 'ar' | 'en';

const LANG_KEY = 'cineglass:lang:v1';

const DICT = {
  ar: {
    discover: 'استكشاف',
    series: 'المسلسلات',
    anime: 'الأنمي',
    movies: 'الأفلام',
    watchlist: 'قائمتي',
    searchTrigger: 'بحث',
    searchPlaceholder: 'ابحث عن فيلم، مسلسل أو أنمي...',
    recentSearches: 'عمليات البحث الأخيرة',
    clear: 'مسح',
    all: 'الكل',
    noResults: 'لا توجد نتائج مطابقة',
    searching: 'جارٍ البحث في AniList و TVmaze...',
    watchNow: 'مشاهدة الآن',
    featuredToday: 'مختارات اليوم',
    continueWatching: 'متابعة المشاهدة',
    top10: 'أفضل 10 أعمال',
    viewAll: 'عرض الكل',
    resume: 'استئناف',
    movie: 'فيلم',
    seriesLabel: 'مسلسل',
    animeLabel: 'أنمي',
    close: 'إغلاق',
    play: 'تشغيل',
    resumeAt: 'متابعة المشاهدة',
    fromStart: 'من البداية',
    episodes: 'الحلقات',
    seasonsAndEpisodes: 'المواسم والحلقات',
    cast: 'طاقم العمل',
    characters: 'الشخصيات الرئيسية',
    similar: 'أعمال مشابهة',
    spoilerGuard: 'حماية من الحرق',
    revealSpoiler: 'عرض الحلقة',
    addToWatchlist: 'إضافة لقائمتي',
    inWatchlist: 'في قائمتي',
    emptyWatchlist: 'قائمتك فارغة حالياً. اضغط على أيقونة الحفظ على أي عمل لإضافته هنا.',
    nextEpisode: 'الحلقة التالية',
    skipIntro: 'تخطي المقدمة +85ث',
    subtitleSettings: 'الترجمة',
    lockScreen: 'قفل اللمس',
    unlockScreen: 'فتح القفل',
    season: 'الموسم',
    episode: 'الحلقة',
    minuteShort: 'د',
    resumedFrom: 'تم الاستئناف تلقائياً من',
    nextUpIn: 'الحلقة التالية خلال',
    seconds: 'ث',
    cancel: 'إلغاء',
    playNextNow: 'تشغيل الآن',
    installApp: 'تثبيت',
    installBannerTitle: 'تثبيت تطبيق CineGlass',
    installBannerSub: 'شغّل المنصة كتطبيق مستقل بدون أشرطة المتصفح',
    offlineNotice: 'وضع عدم الاتصال — يتم عرض البيانات المخزنة مؤقتاً',
    editorsSpotlight: 'اختيارات المحررين',
    trendingNow: 'الأكثر مشاهدة الآن',
    episodesCountLabel: 'حلقة',
    publicAccess: 'بث خارجي',
    tunnelTitle: 'رابط الإنترنت العام',
    tunnelSubtitle:
      'أنشئ رابط HTTPS آمن عبر Cloudflare Tunnel للدخول إلى مكتبتك من أي مكان ومشاركته مع أجهزتك.',
    startTunnel: 'تفعيل النفق العام',
    stopTunnel: 'إيقاف النفق',
    startingTunnel: 'جارٍ تجهيز رابط Cloudflare...',
    copyLink: 'نسخ الرابط',
    copied: 'تم النسخ',
    openLink: 'فتح الرابط',
    tunnelActive: 'متصل ومتاح عبر الإنترنت',
    tunnelIdle: 'النفق متوقف حالياً',
    popularMovies: 'أفلام مختارة عبر Moviebox',
    back: 'رجوع',
  },
  en: {
    discover: 'Discover',
    series: 'Series',
    anime: 'Anime',
    movies: 'Movies',
    watchlist: 'My List',
    searchTrigger: 'Search',
    searchPlaceholder: 'Search movies, series, or anime...',
    recentSearches: 'Recent Searches',
    clear: 'Clear',
    all: 'All',
    noResults: 'No matching results found',
    searching: 'Searching AniList & TVmaze...',
    watchNow: 'Watch Now',
    featuredToday: "Today's Spotlight",
    continueWatching: 'Continue Watching',
    top10: 'Top 10 Picks',
    viewAll: 'View All',
    resume: 'Resume',
    movie: 'Movie',
    seriesLabel: 'Series',
    animeLabel: 'Anime',
    close: 'Close',
    play: 'Play',
    resumeAt: 'Resume',
    fromStart: 'From Start',
    episodes: 'Episodes',
    seasonsAndEpisodes: 'Seasons & Episodes',
    cast: 'Cast',
    characters: 'Main Characters',
    similar: 'More Like This',
    spoilerGuard: 'Spoiler Guard',
    revealSpoiler: 'Reveal',
    addToWatchlist: 'Add to My List',
    inWatchlist: 'In My List',
    emptyWatchlist: 'Your list is empty. Bookmark any show, anime, or movie to save it here.',
    nextEpisode: 'Next Episode',
    skipIntro: 'Skip Intro +85s',
    subtitleSettings: 'Subtitles',
    lockScreen: 'Lock Touch',
    unlockScreen: 'Unlock',
    season: 'Season',
    episode: 'Episode',
    minuteShort: 'm',
    resumedFrom: 'Resumed from',
    nextUpIn: 'Next episode in',
    seconds: 's',
    cancel: 'Cancel',
    playNextNow: 'Play Next',
    installApp: 'Install',
    installBannerTitle: 'Install CineGlass App',
    installBannerSub: 'Launch standalone without browser bars',
    offlineNotice: 'Offline mode — showing cached catalog',
    editorsSpotlight: "Editors' Spotlight",
    trendingNow: 'Trending Now',
    episodesCountLabel: 'Episodes',
    publicAccess: 'Public Link',
    tunnelTitle: 'Public Internet Access',
    tunnelSubtitle:
      'Spin up an encrypted Cloudflare Tunnel HTTPS link to reach CineGlass from anywhere on any device.',
    startTunnel: 'Start Public Tunnel',
    stopTunnel: 'Stop Tunnel',
    startingTunnel: 'Starting Cloudflare Tunnel...',
    copyLink: 'Copy Link',
    copied: 'Copied',
    openLink: 'Open Link',
    tunnelActive: 'Live on the internet',
    tunnelIdle: 'Tunnel is offline',
    popularMovies: 'Popular Movies on Moviebox',
    back: 'Back',
  },
} as const;

export type TranslationKeys = keyof typeof DICT.ar;

function readInitialLang(): UILang {
  if (typeof window === 'undefined') return 'ar';
  const stored = window.localStorage.getItem(LANG_KEY);
  return stored === 'en' ? 'en' : 'ar';
}

export function useLanguage() {
  const [lang, setLangState] = useState<UILang>(readInitialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    const sync = () => setLangState(readInitialLang());
    window.addEventListener('cineglass:lang-changed', sync);
    return () => window.removeEventListener('cineglass:lang-changed', sync);
  }, []);

  const setLang = useCallback((next: UILang) => {
    try {
      window.localStorage.setItem(LANG_KEY, next);
    } catch {
      // Ignore storage error
    }
    setLangState(next);
    window.dispatchEvent(new CustomEvent('cineglass:lang-changed'));
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'ar' ? 'en' : 'ar');
  }, [lang, setLang]);

  const t = useCallback(
    (key: TranslationKeys): string => DICT[lang][key],
    [lang]
  );

  return { lang, setLang, toggleLang, t };
}

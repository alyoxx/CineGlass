import type { MediaType } from '../types/media';

export type SourceTag = 'Ad-Free' | 'Top Pick' | 'Might Work';
export type EmbedType = 'iframe' | 'external_page';

export interface StreamingSource {
  id: string;
  name: string;
  shortName: string;
  tag: SourceTag;
  description: string;
  descriptionAr: string;
  embedType: EmbedType;
  sandboxed: boolean;
  movieUrl: string;
  tvUrl: string;
}

export const STREAMING_SOURCES: StreamingSource[] = [
  {
    id: 'cinezo',
    name: 'Cinezo Live',
    shortName: 'Cinezo',
    tag: 'Ad-Free',
    description: 'Instant-boot streaming embed for movies and TV shows with minimal buffering.',
    descriptionAr: 'مشغل سريع وخالٍ من الإعلانات للأفلام والمسلسلات والأنمي.',
    embedType: 'iframe',
    sandboxed: true,
    movieUrl: 'https://player.cinezo.live/embed/movie/{tmdbId}',
    tvUrl: 'https://player.cinezo.live/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'helium',
    name: 'Helium',
    shortName: 'Helium',
    tag: 'Ad-Free',
    description: 'Special multi-audio engine supporting multi-language dubbing & subtitles.',
    descriptionAr: 'محرك متعدد الصوتيات والترجمات مع تعطيل إعلانات التطبيق.',
    embedType: 'iframe',
    sandboxed: true,
    movieUrl:
      'https://nxsha.space/embed/movie/{tmdbId}?lang=hi&sub=en&disable_app_ad=true&server=MhPly-[Multi-Lang]',
    tvUrl:
      'https://nxsha.space/embed/tv/{tmdbId}/{season}/{episode}?lang=hi&sub=en&disable_app_ad=true&server=MhPly-[Multi-Lang]',
  },
  {
    id: 'vidbolt',
    name: 'VidBolt',
    shortName: 'VidBolt',
    tag: 'Top Pick',
    description: 'Redundant cloud failover nodes ensuring stable uninterrupted playback.',
    descriptionAr: 'عقد سحابية احتياطية لضمان بث مستقر دون انقطاع.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidbolt.pro/movie/{tmdbId}',
    tvUrl: 'https://vidbolt.pro/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'vidsrc_me',
    name: 'VidSrc.me',
    shortName: 'VidSrc',
    tag: 'Top Pick',
    description: 'Reliable global CDN streaming network with broad multi-season catalogue support.',
    descriptionAr: 'شبكة بث عالمية موثوقة تدعم كافة المواسم والحلقات.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidsrc.me/embed/movie/{tmdbId}',
    tvUrl: 'https://vidsrc.me/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'vidfast',
    name: 'VidFast',
    shortName: 'VidFast',
    tag: 'Top Pick',
    description: 'High-speed bufferless server optimized for fast load times on all network types.',
    descriptionAr: 'سيرفر فائق السرعة بتحميل فوري وتقطيع منخفض.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidfast.vc/movie/{tmdbId}',
    tvUrl: 'https://vidfast.vc/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'vidlink',
    name: 'VidLink',
    shortName: 'VidLink',
    tag: 'Top Pick',
    description: 'Modern lightweight bufferless streaming player with clean player controls.',
    descriptionAr: 'مشغل خفيف وحديث بواجهة تحكم نظيفة وسريعة.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidlink.pro/movie/{tmdbId}',
    tvUrl: 'https://vidlink.pro/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'smashystream',
    name: 'SmashyStream',
    shortName: 'Smashy',
    tag: 'Top Pick',
    description: 'Fast high-definition streaming node with minimal latency.',
    descriptionAr: 'بث عالي الدقة بزمن استجابة منخفض.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://embed.smashystream.com/playere.php?tmdb={tmdbId}',
    tvUrl: 'https://embed.smashystream.com/playere.php?tmdb={tmdbId}&season={season}&episode={episode}',
  },
  {
    id: 'vidcore',
    name: 'VidCore',
    shortName: 'VidCore',
    tag: 'Top Pick',
    description: 'Native HLS multi-bitrate player with subtitle and audio track options.',
    descriptionAr: 'مشغل HLS متعدد الجودات مع خيارات ترجمة ومسارات صوتية.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidcore.org/embed/movie/{tmdbId}',
    tvUrl: 'https://vidcore.org/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'nontongo',
    name: 'NontonGo',
    shortName: 'NontonGo',
    tag: 'Top Pick',
    description: 'Distributed Asian and European edge server with wide regional library.',
    descriptionAr: 'سيرفر إقليمي موزع بمكتبة واسعة للأفلام والمسلسلات.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://www.nontongo.win/embed/movie/{tmdbId}',
    tvUrl: 'https://www.nontongo.win/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'videasy',
    name: 'Videasy',
    shortName: 'Videasy',
    tag: 'Might Work',
    description: 'High bitrate stream with adaptive resolution.',
    descriptionAr: 'بث بمعدل بت مرتفع وجودة تكيفية.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://player.videasy.net/movie/{tmdbId}',
    tvUrl: 'https://player.videasy.net/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'vidlove',
    name: 'VidLove Cinema',
    shortName: 'VidLove',
    tag: 'Might Work',
    description: 'Feature-rich player with auto-next episodes and responsive controls.',
    descriptionAr: 'مشغل غني بالمزايا مع انتقال تلقائي للحلقات.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl:
      'https://player.vidlove.cc/embed/movie/{tmdbId}?autoplay=true&nextbutton=true&download=true',
    tvUrl:
      'https://player.vidlove.cc/embed/tv/{tmdbId}/{season}/{episode}?autoplay=true&nextbutton=true&download=true',
  },
  {
    id: 'autoembed',
    name: 'AutoEmbed',
    shortName: 'AutoEmbed',
    tag: 'Might Work',
    description: 'Multi-source dynamic fallback player with adaptive bitrate streaming.',
    descriptionAr: 'مشغل متعدد المصادر بتحويل تلقائي وتدفق تكيفي.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://player.autoembed.cc/embed/movie/{tmdbId}',
    tvUrl: 'https://player.autoembed.cc/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'multiembed',
    name: 'MultiEmbed',
    shortName: 'MultiEmbed',
    tag: 'Might Work',
    description: 'Global aggregated streaming network with multi-server automatic fallback.',
    descriptionAr: 'شبكة مجمعة متعددة السيرفرات مع تبديل تلقائي.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://multiembed.mov/?video_id={tmdbId}&tmdb=1',
    tvUrl: 'https://multiembed.mov/?video_id={tmdbId}&tmdb=1&s={season}&e={episode}',
  },
  {
    id: 'vidsrc_to',
    name: 'VidSrc.to',
    shortName: 'VidSrc TO',
    tag: 'Might Work',
    description: 'Direct VidSrc node with extensive catalogue and subtitle support.',
    descriptionAr: 'عقدة VidSrc مباشرة بقاعدة بيانات ضخمة ودعم للترجمات.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidsrc.to/embed/movie/{tmdbId}',
    tvUrl: 'https://vidsrc.to/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'embed_su',
    name: 'Embed.su',
    shortName: 'EmbedSU',
    tag: 'Might Work',
    description: 'Ultra-fast multi-source CDN network with auto fallback routing.',
    descriptionAr: 'شبكة CDN سريعة بتوجيه تلقائي بين المصادر.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://embed.su/embed/movie/{tmdbId}',
    tvUrl: 'https://embed.su/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'two_embed',
    name: '2Embed',
    shortName: '2Embed',
    tag: 'Might Work',
    description: 'Extensive legacy catalog server with seasonal support.',
    descriptionAr: 'سيرفر أرشيفي واسع يدعم المواسم الكاملة.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://www.2embed.cc/embed/{tmdbId}',
    tvUrl: 'https://www.2embed.cc/embedtv/{tmdbId}&s={season}&e={episode}',
  },
  {
    id: 'moviesapi',
    name: 'MoviesAPI',
    shortName: 'MoviesAPI',
    tag: 'Might Work',
    description: 'Direct TMDB endpoint stream engine engineered for fast startup time.',
    descriptionAr: 'محرك بث مباشر مرتبط بـ TMDB لبدء التشغيل بسرعة.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://moviesapi.club/movie/{tmdbId}',
    tvUrl: 'https://moviesapi.club/tv/{tmdbId}-{season}-{episode}',
  },
  {
    id: 'vidsrc_pro',
    name: 'VidSrc Pro',
    shortName: 'VidSrc PRO',
    tag: 'Might Work',
    description: 'Dedicated high-bandwidth VidSrc edge cluster.',
    descriptionAr: 'عنقود VidSrc مخصص بعرض نطاق عالٍ.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidsrc.pro/embed/movie/{tmdbId}',
    tvUrl: 'https://vidsrc.pro/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'vidsrc_cc',
    name: 'VidSrc CC',
    shortName: 'VidSrc CC',
    tag: 'Might Work',
    description: 'Next-generation VidSrc v2 engine with multi-resolution streaming.',
    descriptionAr: 'الجيل الجديد من VidSrc بدقات متعددة.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidsrc.cc/v2/embed/movie/{tmdbId}',
    tvUrl: 'https://vidsrc.cc/v2/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'vidsrc_icu',
    name: 'VidSrc ICU',
    shortName: 'VidSrc ICU',
    tag: 'Might Work',
    description: 'Resilient cloud mirror with international language track streams.',
    descriptionAr: 'مرآة سحابية مرنة بمسارات لغات دولية.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidsrc.icu/embed/movie/{tmdbId}',
    tvUrl: 'https://vidsrc.icu/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'vidify',
    name: 'Vidify',
    shortName: 'Vidify',
    tag: 'Might Work',
    description: 'Clean modern web player with instant autoplay.',
    descriptionAr: 'مشغل ويب أنيق مع تشغيل تلقائي فوري.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://player.vidify.top/embed/movie/{tmdbId}?autoplay=true',
    tvUrl: 'https://player.vidify.top/embed/tv/{tmdbId}/{season}/{episode}?autoplay=true',
  },
  {
    id: 'moviee',
    name: 'Moviee Cinema',
    shortName: 'Moviee',
    tag: 'Might Work',
    description: 'Lightweight video embed with quick buffering and low network overhead.',
    descriptionAr: 'تضمين خفيف وسريع التحميل على الشبكات المتوسطة.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://moviee.tv/embed/movie/{tmdbId}',
    tvUrl: 'https://moviee.tv/embed/tv/{tmdbId}?s={season}&e={episode}',
  },
  {
    id: 'vidbinge',
    name: 'VidBinge',
    shortName: 'VidBinge',
    tag: 'Might Work',
    description: 'Smooth continuous episode transition player tailored for binge watching.',
    descriptionAr: 'مشغل مصمم لمتابعة الحلقات المتتالية بسلاسة.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidbinge.dev/embed/movie/{tmdbId}',
    tvUrl: 'https://vidbinge.dev/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'vixsrc',
    name: 'VixSrc',
    shortName: 'VixSrc',
    tag: 'Might Work',
    description: 'Direct high-speed stream player with custom layout and subtitle support.',
    descriptionAr: 'بث مباشر عالي السرعة مع دعم متكامل للترجمة.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vixsrc.to/movie/{tmdbId}',
    tvUrl: 'https://vixsrc.to/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'superembed',
    name: 'SuperEmbed',
    shortName: 'SuperEmbed',
    tag: 'Might Work',
    description: 'Aggregated failover network with broad global database indexing.',
    descriptionAr: 'شبكة تجميع واسعة بفهرسة عالمية شاملة.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://superembed.stream/movie?tmdb=1&id={tmdbId}',
    tvUrl: 'https://superembed.stream/tv?tmdb=1&id={tmdbId}&season={season}&episode={episode}',
  },
  {
    id: 'vidsrc_rip',
    name: 'VidSrc RIP',
    shortName: 'VidSrc RIP',
    tag: 'Might Work',
    description: 'Next-gen VidSrc high-speed mirror cluster with adaptive resolution.',
    descriptionAr: 'عنقود مرايا VidSrc فائق السرعة بدقة متكيفة.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidsrc.rip/embed/movie/{tmdbId}',
    tvUrl: 'https://vidsrc.rip/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'vidsrc_net',
    name: 'VidSrc Net',
    shortName: 'VidSrc NET',
    tag: 'Might Work',
    description: 'Robust global edge mirror supporting multi-region content routing.',
    descriptionAr: 'مرآة عالمية قوية تدعم التوجيه متعدد المناطق.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidsrc.net/embed/movie/{tmdbId}',
    tvUrl: 'https://vidsrc.net/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'autoembed_co',
    name: 'AutoEmbed CO',
    shortName: 'AutoEmbed CO',
    tag: 'Might Work',
    description: 'High-capacity multi-stream embed node with instant load times.',
    descriptionAr: 'عقدة بث عالية السعة بزمن استجابة سريع.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://autoembed.co/movie/tmdb/{tmdbId}',
    tvUrl: 'https://autoembed.co/tv/tmdb/{tmdbId}-{season}-{episode}',
  },
  {
    id: 'warezcdn',
    name: 'WarezCDN',
    shortName: 'WarezCDN',
    tag: 'Might Work',
    description: 'Dedicated cloud CDN delivery network with low latency streaming.',
    descriptionAr: 'شبكة توصيل محتوى مخصصة لبث منخفض التأخير.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://embed.warezcdn.link/movie/{tmdbId}',
    tvUrl: 'https://embed.warezcdn.link/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'vidsrc_in',
    name: 'VidSrc IN',
    shortName: 'VidSrc IN',
    tag: 'Might Work',
    description: 'Asian and regional optimized mirror node with stable multi-audio.',
    descriptionAr: 'عقدة محسنة للمناطق الآسيوية والعالمية بصوتيات متعددة.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidsrc.in/embed/movie/{tmdbId}',
    tvUrl: 'https://vidsrc.in/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'vidsrc_pm',
    name: 'VidSrc PM',
    shortName: 'VidSrc PM',
    tag: 'Might Work',
    description: 'Primary VidSrc alternate failover node for continuous playback.',
    descriptionAr: 'سيرفر VidSrc بديل لضمان استمرارية التشغيل.',
    embedType: 'iframe',
    sandboxed: false,
    movieUrl: 'https://vidsrc.pm/embed/movie/{tmdbId}',
    tvUrl: 'https://vidsrc.pm/embed/tv/{tmdbId}/{season}/{episode}',
  },
  {
    id: 'cinejoy',
    name: 'CineJoy',
    shortName: 'CineJoy',
    tag: 'Might Work',
    description: 'High-speed standalone direct web player.',
    descriptionAr: 'صفحة تشغيل ويب مستقلة وسريعة.',
    embedType: 'external_page',
    sandboxed: false,
    movieUrl: 'https://cinejoy.pk/watch/movie/{tmdbId}',
    tvUrl: 'https://cinejoy.pk/watch/tv/{tmdbId}/{season}/{episode}',
  },
];

export const EMBED_IFRAME_SOURCES = STREAMING_SOURCES.filter((s) => s.embedType === 'iframe');

export function buildSourceEmbedUrl(
  source: StreamingSource,
  tmdbId: string | number,
  mediaType: MediaType,
  season = 1,
  episode = 1
): string {
  const idStr = encodeURIComponent(String(tmdbId).trim());
  const template = mediaType === 'movie' ? source.movieUrl : source.tvUrl;
  return template
    .replace('{tmdbId}', idStr)
    .replace('{season}', String(Math.max(1, Number(season) || 1)))
    .replace('{episode}', String(Math.max(1, Number(episode) || 1)));
}

export function buildYouTubeTrailerUrl(youtubeKey: string): string {
  const cleanKey = encodeURIComponent(youtubeKey.trim());
  return `https://www.youtube-nocookie.com/embed/${cleanKey}?autoplay=1&controls=1&modestbranding=1&rel=0&iv_load_policy=3&enablejsapi=1`;
}

const PREFERRED_SOURCE_KEY = 'cineglass:preferred-source:v1';

export function getPreferredSourceId(): string {
  if (typeof window === 'undefined') return STREAMING_SOURCES[0].id;
  try {
    const saved = window.localStorage.getItem(PREFERRED_SOURCE_KEY);
    if (saved && STREAMING_SOURCES.some((s) => s.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage error
  }
  return STREAMING_SOURCES[0].id;
}

export function setPreferredSourceId(sourceId: string): void {
  if (!STREAMING_SOURCES.some((s) => s.id === sourceId)) return;
  try {
    window.localStorage.setItem(PREFERRED_SOURCE_KEY, sourceId);
    window.dispatchEvent(new CustomEvent('cineglass:source-changed', { detail: sourceId }));
  } catch {
    // Ignore storage error
  }
}

export function getPreferredSource(): StreamingSource {
  const id = getPreferredSourceId();
  return STREAMING_SOURCES.find((s) => s.id === id) ?? STREAMING_SOURCES[0];
}

// lib/client-info.js
// ดึงข้อมูล Real IP Address, อุปกรณ์/เบราว์เซอร์, การตรวจจับ Bot และข้อมูลเบื้องต้นของสถานที่จาก HTTP Request Headers

const BOT_PATTERNS = [
  { regex: /googlebot|google-inspectiontool|adsbot-google|mediapartners-google/i, name: 'Googlebot', category: 'Search Engine Bot' },
  { regex: /bingbot|msnbot|bingpreview/i, name: 'Bingbot', category: 'Search Engine Bot' },
  { regex: /duckduckbot/i, name: 'DuckDuckBot', category: 'Search Engine Bot' },
  { regex: /baiduspider/i, name: 'Baiduspider', category: 'Search Engine Bot' },
  { regex: /yandexbot/i, name: 'YandexBot', category: 'Search Engine Bot' },
  { regex: /slurp/i, name: 'Yahoo Slurp', category: 'Search Engine Bot' },
  { regex: /applebot/i, name: 'Applebot', category: 'Search Engine Bot' },
  { regex: /gptbot|oai-searchbot|chatgpt-user/i, name: 'OpenAI GPTBot', category: 'AI Crawler' },
  { regex: /claudebot|anthropic-ai|claude-web/i, name: 'ClaudeBot', category: 'AI Crawler' },
  { regex: /perplexitybot/i, name: 'PerplexityBot', category: 'AI Crawler' },
  { regex: /bytespider/i, name: 'ByteSpider', category: 'AI Crawler' },
  { regex: /ccbot/i, name: 'CommonCrawl Bot', category: 'AI Crawler' },
  { regex: /facebookexternalhit|facebot|meta-externalagent/i, name: 'Meta / Facebook Bot', category: 'Social Preview Bot' },
  { regex: /line-poker|line\//i, name: 'LINE Preview Bot', category: 'Social Preview Bot' },
  { regex: /telegrambot/i, name: 'TelegramBot', category: 'Social Preview Bot' },
  { regex: /twitterbot/i, name: 'Twitter / X Bot', category: 'Social Preview Bot' },
  { regex: /linkedinbot/i, name: 'LinkedInBot', category: 'Social Preview Bot' },
  { regex: /whatsapp/i, name: 'WhatsApp Preview', category: 'Social Preview Bot' },
  { regex: /discordbot/i, name: 'DiscordBot', category: 'Social Preview Bot' },
  { regex: /slackbot/i, name: 'Slackbot', category: 'Social Preview Bot' },
  { regex: /ahrefsbot/i, name: 'AhrefsBot', category: 'SEO / Scraper Bot' },
  { regex: /semrushbot/i, name: 'SemrushBot', category: 'SEO / Scraper Bot' },
  { regex: /mj12bot/i, name: 'Majestic Bot', category: 'SEO / Scraper Bot' },
  { regex: /dotbot|petalbot|barkrowler|dataforseobot/i, name: 'SEO Crawler', category: 'SEO / Scraper Bot' },
  { regex: /headlesschrome|puppeteer|playwright|selenium|phantomjs|webdriver/i, name: 'Headless Browser', category: 'Automation / Script' },
  { regex: /python-requests|python-urllib|aiohttp|httpx|scrapy/i, name: 'Python Script / Scraper', category: 'Automation / Script' },
  { regex: /curl\//i, name: 'cURL CLI', category: 'Automation / Script' },
  { regex: /wget\//i, name: 'Wget CLI', category: 'Automation / Script' },
  { regex: /postmanruntime|insomnia/i, name: 'API Client (Postman/Insomnia)', category: 'Automation / Script' },
  { regex: /go-http-client|java\/|apache-httpclient|okhttp|axios|node-fetch|undici/i, name: 'HTTP Client Script', category: 'Automation / Script' },
  { regex: /uptimerobot|pingdom|statuscake|datadog|zgrab|masscan|nmap|nikto|sqlmap|nuclei/i, name: 'Scanner / Monitor Bot', category: 'Security / Monitor Bot' },
  { regex: /bot|crawler|spider|slurp|scraper|archiver|indexer/i, name: 'Unknown Bot / Crawler', category: 'Suspected Bot' }
];

export function detectBotFromHeaders(userAgent = '', headers = null) {
  const ua = String(userAgent || '').trim();
  if (!ua) {
    return { isBot: true, botName: 'Empty User-Agent', botCategory: 'Suspected Bot' };
  }

  for (const p of BOT_PATTERNS) {
    if (p.regex.test(ua)) {
      // ละเว้น LINE In-App Browser บนมือถือจริง (มี Mobile + Safari/Chrome ร่วมด้วย)
      if (p.name === 'LINE Preview Bot' && /mobile/i.test(ua) && !/line-poker/i.test(ua)) {
        continue;
      }
      return { isBot: true, botName: p.name, botCategory: p.category };
    }
  }

  // ตรวจสัญญาณ Automation เพิ่มเติมจาก HTTP Headers (เช่น ไม่มี Accept-Language บน non-browser request)
  if (headers) {
    const secChUa = headers.get?.('sec-ch-ua') || '';
    if (/headless/i.test(secChUa)) {
      return { isBot: true, botName: 'Headless Chromium', botCategory: 'Automation / Script' };
    }
  }

  return { isBot: false, botName: null, botCategory: null };
}

export function classifyIpLocationHint(ip = '', headers = null) {
  const cleanIp = String(ip || '').trim();

  // ตรวจสอบ Proxy / CDN Geo Headers ก่อน (Cloudflare / Nginx GeoIP / Vercel)
  if (headers) {
    const city = headers.get?.('cf-ipcity') || headers.get?.('x-vercel-ip-city') || headers.get?.('x-geo-city') || '';
    const region = headers.get?.('cf-region') || headers.get?.('x-vercel-ip-country-region') || headers.get?.('x-geo-region') || '';
    const country = headers.get?.('cf-ipcountry') || headers.get?.('x-vercel-ip-country') || headers.get?.('x-geo-country') || '';
    const rawLat = headers.get?.('cf-iplatitude') || headers.get?.('x-vercel-ip-latitude') || headers.get?.('x-geo-lat') || '';
    const rawLon = headers.get?.('cf-iplongitude') || headers.get?.('x-vercel-ip-longitude') || headers.get?.('x-geo-lon') || '';
    const parsedLat = rawLat !== '' && !Number.isNaN(Number(rawLat)) ? Number(Number(rawLat).toFixed(4)) : null;
    const parsedLon = rawLon !== '' && !Number.isNaN(Number(rawLon)) ? Number(Number(rawLon).toFixed(4)) : null;
    if (city || country) {
      const cleanCountry = String(country || '').trim().toUpperCase();
      const parts = [city, region, cleanCountry].map((v) => {
        try { return decodeURIComponent(String(v || '').trim()); } catch { return String(v || '').trim(); }
      }).filter(Boolean);
      if (parts.length > 0) {
        return {
          location: parts.join(', '),
          countryCode: /^[A-Z]{2}$/.test(cleanCountry) ? cleanCountry : null,
          lat: parsedLat,
          lon: parsedLon
        };
      }
    }
  }

  if (!cleanIp || cleanIp === '127.0.0.1' || cleanIp === '::1') {
    return { location: 'Localhost (เครื่องแม่ข่ายภายใน ทบ.)', countryCode: 'TH', lat: 13.7606, lon: 100.5112 };
  }
  if (/^10\./.test(cleanIp)) {
    return { location: 'เครือข่ายภายใน ทบ. (RTA Intranet 10.x)', countryCode: 'TH', lat: 13.7606, lon: 100.5112 };
  }
  if (/^192\.168\./.test(cleanIp) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(cleanIp)) {
    return { location: 'เครือข่ายภายในองค์กร (Private LAN)', countryCode: 'TH', lat: 13.7606, lon: 100.5112 };
  }
  return { location: null, countryCode: null, lat: null, lon: null };
}

export function extractClientInfo(request) {
  if (!request) {
    return {
      ip: '127.0.0.1',
      device: 'คอมพิวเตอร์ (Web Browser)',
      deviceType: 'desktop',
      os: 'Unknown',
      browser: 'Web Browser',
      userAgent: '',
      isBot: false,
      botName: null,
      botCategory: null,
      hintLocation: 'Localhost (เครื่องแม่ข่ายภายใน ทบ.)',
      hintCountryCode: 'TH',
      hintLat: 13.7606,
      hintLon: 100.5112
    };
  }

  // 1. ดึง Client IP จริงจาก Headers
  const forwardedFor = request.headers.get('x-forwarded-for');
  const realIp = request.headers.get('x-real-ip');
  const cfConnectingIp = request.headers.get('cf-connecting-ip');

  let ip = cfConnectingIp || realIp;
  if (!ip && forwardedFor) {
    ip = forwardedFor.split(',')[0].trim();
  }
  if (!ip) {
    ip = '127.0.0.1';
  }

  // จัดการรูปแบบ IPv6 localhost และ prefix
  if (ip === '::1' || ip === '::ffff:127.0.0.1') {
    ip = '127.0.0.1';
  } else if (ip.startsWith('::ffff:')) {
    ip = ip.replace('::ffff:', '');
  }

  // 2. วิเคราะห์ Bot / Crawler
  const ua = request.headers.get('user-agent') || '';
  const botInfo = detectBotFromHeaders(ua, request.headers);

  // 3. วิเคราะห์ข้อมูลอุปกรณ์ ระบบปฏิบัติการ และเบราว์เซอร์จาก User-Agent
  let device = 'คอมพิวเตอร์ (Web Browser)';
  let deviceType = 'desktop';
  let os = 'Desktop';
  let browser = 'Web Browser';

  if (botInfo.isBot) {
    device = `Bot / Crawler (${botInfo.botName})`;
    deviceType = 'bot';
    os = botInfo.botCategory || 'Automated';
    browser = botInfo.botName || 'Bot';
  } else if (!ua) {
    device = 'ระบบภายใน (Internal System)';
    deviceType = 'desktop';
    os = 'Internal';
    browser = 'System';
  } else if (/ipad/i.test(ua)) {
    deviceType = 'tablet';
    os = 'iPadOS';
    browser = /crios/i.test(ua) ? 'Chrome' : 'Safari';
    device = `iPad (${os} / ${browser})`;
  } else if (/iphone/i.test(ua)) {
    deviceType = 'mobile';
    os = 'iOS';
    browser = /line\//i.test(ua) ? 'LINE Browser' : /crios/i.test(ua) ? 'Chrome' : 'Safari';
    device = `iPhone (${os} / ${browser})`;
  } else if (/android/i.test(ua)) {
    const isTablet = !/mobile/i.test(ua);
    deviceType = isTablet ? 'tablet' : 'mobile';
    os = 'Android';
    browser = /line\//i.test(ua) ? 'LINE Browser' : /edga/i.test(ua) ? 'Edge' : /samsungbrowser/i.test(ua) ? 'Samsung Browser' : /firefox/i.test(ua) ? 'Firefox' : 'Chrome';
    device = `${isTablet ? 'แท็บเล็ต' : 'สมาร์ตโฟน'} (Android / ${browser})`;
  } else if (/windows/i.test(ua)) {
    deviceType = 'desktop';
    os = 'Windows';
    if (/edg/i.test(ua)) browser = 'Edge';
    else if (/chrome/i.test(ua)) browser = 'Chrome';
    else if (/firefox/i.test(ua)) browser = 'Firefox';
    else browser = 'Browser';
    device = `Windows PC (${browser})`;
  } else if (/macintosh|mac os x/i.test(ua)) {
    deviceType = 'desktop';
    os = 'macOS';
    if (/edg/i.test(ua)) browser = 'Edge';
    else if (/chrome/i.test(ua)) browser = 'Chrome';
    else if (/firefox/i.test(ua)) browser = 'Firefox';
    else if (/safari/i.test(ua)) browser = 'Safari';
    else browser = 'Browser';
    device = `macOS (${browser})`;
  } else if (/linux/i.test(ua)) {
    deviceType = 'desktop';
    os = 'Linux';
    browser = /chrome/i.test(ua) ? 'Chrome' : /firefox/i.test(ua) ? 'Firefox' : 'Browser';
    device = `Linux (${browser})`;
  }

  const hint = classifyIpLocationHint(ip, request.headers);

  return {
    ip,
    device,
    deviceType,
    os,
    browser,
    userAgent: ua,
    isBot: botInfo.isBot,
    botName: botInfo.botName,
    botCategory: botInfo.botCategory,
    hintLocation: hint.location,
    hintCountryCode: hint.countryCode,
    hintLat: hint.lat,
    hintLon: hint.lon
  };
}

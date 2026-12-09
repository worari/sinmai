// lib/presence.js
// ระบบนับจำนวนผู้กำลังใช้งานแบบ Real-time, รายชื่อและหน่วยสังกัดที่เข้าใช้งาน ณ ปัจจุบัน,
// และการตรวจจับ Bot / อุปกรณ์ / IP / ธงชาติ / ประเทศ / ทวีป เพื่อวิเคราะห์ความปลอดภัยแบบ In-Memory

import fs from 'fs';
import crypto from 'crypto';
import { maskIpAddress } from './security.js';

function deriveFallbackDeviceId(ip, userAgent) {
  const raw = `${ip || 'unknown'}|${String(userAgent || '').slice(0, 160)}`;
  const hex = crypto.createHash('sha256').update(raw).digest('hex').toUpperCase();
  return `DEV-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

// แคชตาราง ARP ฝั่ง Linux (/proc/net/arp) เพื่ออ่าน MAC Address จริงสำหรับเครื่องในเครือข่าย LAN เดียวกัน
let arpCacheMap = new Map();
let arpCacheUpdatedAt = 0;

function lookupLanMacAddress(ip) {
  if (!ip || ip === '127.0.0.1' || ip === '::1') return null;
  if (!(/^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip))) {
    return null;
  }
  const now = Date.now();
  if (now - arpCacheUpdatedAt > 15000) {
    arpCacheUpdatedAt = now;
    try {
      if (process.platform === 'linux' && fs.existsSync('/proc/net/arp')) {
        const content = fs.readFileSync('/proc/net/arp', 'utf8');
        const nextMap = new Map();
        const lines = content.split('\n').slice(1);
        for (const line of lines) {
          const cols = line.trim().split(/\s+/);
          if (cols.length >= 4) {
            const entryIp = cols[0];
            const mac = cols[3]?.toUpperCase();
            if (entryIp && mac && mac !== '00:00:00:00:00:00' && /^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac)) {
              nextMap.set(entryIp, mac);
            }
          }
        }
        arpCacheMap = nextMap;
      }
    } catch {
      // ignore if /proc/net/arp is unavailable
    }
  }
  return arpCacheMap.get(ip) || null;
}

const PRESENCE_TTL_MS = 90 * 1000; // 90 วินาที (Client ส่ง Heartbeat ทุก 30 วินาที)
const BOT_HISTORY_TTL_MS = 24 * 60 * 60 * 1000; // เก็บประวัติ Bot ที่ตรวจพบ 24 ชั่วโมง
const MAX_BOT_RECORDS = 150;
const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // แคชผล GeoIP 24 ชั่วโมง

const PAGE_LABELS = {
  '/': 'หน้าแรกพอร์ทัล (Portal)',
  '/login': 'หน้าเข้าสู่ระบบ',
  '/register': 'ลงทะเบียนผู้ใช้งาน',
  '/reset-password': 'รีเซ็ตรหัสผ่าน',
  '/dashboard': 'แดชบอร์ดภาพรวม',
  '/submit': 'ยื่นเสนอเรื่องใหม่',
  '/claims': 'รายการคำร้องสินไหม',
  '/track': 'ติดตามสถานะสิทธิ',
  '/reports': 'รายงานและสถิติ',
  '/units': 'จัดการโครงสร้างหน่วย',
  '/users': 'จัดการผู้ใช้งานและสิทธิ์',
  '/knowledge': 'ทดสอบความรู้ระเบียบ',
  '/manuals': 'คู่มือและระเบียบ ทบ.',
  '/settings': 'ตั้งค่าระบบ'
};

function getPageLabel(pathStr = '/') {
  const clean = String(pathStr || '/').split('?')[0];
  if (PAGE_LABELS[clean]) return PAGE_LABELS[clean];
  if (clean.startsWith('/claims/')) return 'รายละเอียดคำร้องสินไหม';
  if (clean.startsWith('/knowledge/')) return 'ระบบทดสอบความรู้';
  return clean || '/';
}

const ROLE_LABELS = {
  ADMIN: 'ผู้ดูแลระบบ (ADMIN)',
  UNIT_OFFICER: 'เจ้าหน้าที่หน่วย',
  KSP_OFFICER: 'เจ้าหน้าที่ กสพ.กพ.ทบ.',
  COMMANDER: 'ผู้บังคับบัญชา (จก.กพ.ทบ.)',
  INSURANCE_REP: 'บ.ประกันภัย',
  SK_OFFICER: 'เจ้าหน้าที่ สก.ทบ.'
};

const COUNTRY_NAME_TH = {
  TH: 'ประเทศไทย',
  US: 'สหรัฐอเมริกา',
  CN: 'จีน',
  RU: 'รัสเซีย',
  SG: 'สิงคโปร์',
  JP: 'ญี่ปุ่น',
  KR: 'เกาหลีใต้',
  DE: 'เยอรมนี',
  GB: 'สหราชอาณาจักร',
  FR: 'ฝรั่งเศส',
  NL: 'เนเธอร์แลนด์',
  IN: 'อินเดีย',
  VN: 'เวียดนาม',
  LA: 'ลาว',
  KH: 'กัมพูชา',
  MM: 'เมียนมา',
  MY: 'มาเลเซีย',
  ID: 'อินโดนีเซีย',
  PH: 'ฟิลิปปินส์',
  AU: 'ออสเตรเลีย',
  HK: 'ฮ่องกง',
  TW: 'ไต้หวัน',
  CA: 'แคนาดา',
  BR: 'บราซิล',
  UA: 'ยูเครน',
  KP: 'เกาหลีเหนือ',
  IR: 'อิหร่าน'
};

export function countryCodeToFlag(code) {
  const cc = String(code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return '🌐';
  return String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

function classifyThreatLevel(isBot, botCategory, countryCode) {
  const isForeign = Boolean(countryCode && countryCode !== 'TH');
  if (!isBot) {
    return isForeign ? 'WATCH' : 'NONE';
  }
  if (botCategory === 'Security / Monitor Bot') return 'HIGH';
  if (isForeign && (botCategory === 'SEO / Scraper Bot' || botCategory === 'Automation / Script' || botCategory === 'Suspected Bot')) {
    return 'HIGH';
  }
  if (botCategory === 'Automation / Script' || botCategory === 'Suspected Bot' || botCategory === 'SEO / Scraper Bot') {
    return 'MEDIUM';
  }
  return 'LOW';
}

class PresenceStore {
  constructor() {
    this.sessions = new Map();
    this.botHistory = new Map();
    this.geoCache = new Map();
    this.geoPending = new Set();
    this.lastEmitAt = 0;
  }

  prune(now = Date.now()) {
    for (const [key, sess] of this.sessions.entries()) {
      if (now - sess.lastSeenAt > PRESENCE_TTL_MS) {
        this.sessions.delete(key);
      }
    }
    for (const [key, bot] of this.botHistory.entries()) {
      if (now - bot.lastSeenAt > BOT_HISTORY_TTL_MS) {
        this.botHistory.delete(key);
      }
    }
    // จำกัดขนาด geoCache ไม่ให้รั่วไหลหน่วยความจำ (TTL 6 ชม. และไม่เกิน 2,000 IP)
    if (this.geoCache.size > 0) {
      for (const [ip, entry] of this.geoCache.entries()) {
        if (!entry?.fetchedAt || now - entry.fetchedAt > 6 * 60 * 60 * 1000) {
          this.geoCache.delete(ip);
        }
      }
      if (this.geoCache.size > 2000) {
        const overflow = this.geoCache.size - 2000;
        let removed = 0;
        for (const key of this.geoCache.keys()) {
          this.geoCache.delete(key);
          if (++removed >= overflow) break;
        }
      }
    }
  }

  resolveLocationNonBlocking(ip, hintLocation = null, hintCountryCode = null, hintLat = null, hintLon = null) {
    if (hintLocation) {
      const cc = hintCountryCode || 'TH';
      return {
        location: hintLocation,
        countryCode: cc,
        countryName: COUNTRY_NAME_TH[cc] || cc,
        continent: cc === 'TH' ? 'เอเชียตะวันออกเฉียงใต้' : null,
        flag: countryCodeToFlag(cc),
        lat: typeof hintLat === 'number' ? hintLat : null,
        lon: typeof hintLon === 'number' ? hintLon : null,
        isp: null
      };
    }

    const cleanIp = String(ip || '').trim();
    if (!cleanIp) {
      return {
        location: 'ไม่ระบุพื้นที่',
        countryCode: null,
        countryName: 'ไม่ทราบประเทศ',
        continent: null,
        flag: '🌐',
        lat: null,
        lon: null,
        isp: null
      };
    }

    const cached = this.geoCache.get(cleanIp);
    const now = Date.now();
    if (cached && now - cached.ts < GEO_CACHE_TTL_MS) {
      return cached;
    }

    // ยิง GeoIP Lookup แบบ Background (ไม่บล็อกการตอบกลับ และรองรับเครือข่ายปิด/Offline)
    if (!this.geoPending.has(cleanIp)) {
      this.geoPending.add(cleanIp);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2200);
      fetch(
        `http://ip-api.com/json/${encodeURIComponent(cleanIp)}?fields=status,country,countryCode,continent,regionName,city,lat,lon,isp&lang=th`,
        { signal: controller.signal }
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          let resolved;
          if (data && data.status === 'success') {
            const cc = data.countryCode ? String(data.countryCode).toUpperCase() : null;
            const cName = COUNTRY_NAME_TH[cc] || data.country || cc || 'ไม่ทราบประเทศ';
            const parts = [data.city, data.regionName, cName].filter(Boolean);
            const lat = typeof data.lat === 'number' ? Number(data.lat.toFixed(4)) : null;
            const lon = typeof data.lon === 'number' ? Number(data.lon.toFixed(4)) : null;
            resolved = {
              location: parts.length > 0 ? Array.from(new Set(parts)).join(', ') : cName,
              countryCode: cc,
              countryName: cName,
              continent: data.continent || null,
              flag: countryCodeToFlag(cc),
              lat,
              lon,
              isp: data.isp || null,
              ts: Date.now()
            };
          } else {
            resolved = {
              location: 'อินเทอร์เน็ตสาธารณะ',
              countryCode: null,
              countryName: 'ไม่ทราบประเทศ',
              continent: null,
              flag: '🌐',
              lat: null,
              lon: null,
              isp: null,
              ts: Date.now()
            };
          }
          this.geoCache.set(cleanIp, resolved);

          for (const s of this.sessions.values()) {
            if (s.ip === cleanIp) {
              s.location = resolved.location;
              s.countryCode = resolved.countryCode;
              s.countryName = resolved.countryName;
              s.continent = resolved.continent;
              s.flag = resolved.flag;
              s.lat = resolved.lat;
              s.lon = resolved.lon;
              s.isForeign = Boolean(resolved.countryCode && resolved.countryCode !== 'TH');
              s.threatLevel = classifyThreatLevel(s.isBot, s.botCategory, resolved.countryCode);
              if (resolved.isp) s.isp = resolved.isp;
            }
          }
          for (const b of this.botHistory.values()) {
            if (b.ip === cleanIp) {
              b.location = resolved.location;
              b.countryCode = resolved.countryCode;
              b.countryName = resolved.countryName;
              b.continent = resolved.continent;
              b.flag = resolved.flag;
              b.lat = resolved.lat;
              b.lon = resolved.lon;
              b.isForeign = Boolean(resolved.countryCode && resolved.countryCode !== 'TH');
              b.threatLevel = classifyThreatLevel(true, b.botCategory, resolved.countryCode);
              if (resolved.isp) b.isp = resolved.isp;
            }
          }
        })
        .catch(() => {
          this.geoCache.set(cleanIp, {
            location: 'เครือข่ายภายนอก (ไม่สามารถระบุพิกัดได้)',
            countryCode: null,
            countryName: 'ไม่ทราบประเทศ',
            continent: null,
            flag: '🌐',
            lat: null,
            lon: null,
            isp: null,
            ts: Date.now()
          });
        })
        .finally(() => {
          clearTimeout(timer);
          this.geoPending.delete(cleanIp);
        });
    }

    return {
      location: 'กำลังตรวจสอบพื้นที่...',
      countryCode: null,
      countryName: 'กำลังตรวจสอบ...',
      continent: null,
      flag: '🌐',
      lat: null,
      lon: null,
      isp: null
    };
  }

  emitRealtimeSummary(force = false) {
    const io = global.io || globalThis.io;
    if (!io) return;
    const now = Date.now();
    if (!force && now - this.lastEmitAt < 3000) return;
    this.lastEmitAt = now;
    const snap = this.getSnapshot({ isAdmin: false });
    io.emit('presence_updated', snap.summary);
  }

  recordHeartbeat({ sessionId, path = '/', user = null, clientInfo = {}, deviceId = null }) {
    const now = Date.now();
    this.prune(now);

    const ip = clientInfo.ip || '127.0.0.1';
    const maskedIp = maskIpAddress(ip);
    const macAddress = lookupLanMacAddress(ip);
    const cleanDeviceId = deviceId
      ? String(deviceId).trim().slice(0, 48)
      : deriveFallbackDeviceId(ip, clientInfo.userAgent);
    const geo = this.resolveLocationNonBlocking(
      ip,
      clientInfo.hintLocation,
      clientInfo.hintCountryCode,
      clientInfo.hintLat,
      clientInfo.hintLon
    );
    const isBot = Boolean(clientInfo.isBot);
    const isForeign = Boolean(geo.countryCode && geo.countryCode !== 'TH');
    const threatLevel = classifyThreatLevel(isBot, clientInfo.botCategory, geo.countryCode);
    const key = sessionId || (user?.id ? `usr-${user.id}` : `anon-${ip}-${(clientInfo.userAgent || '').slice(0, 24)}`);

    const existing = this.sessions.get(key);
    const isNewSession = !existing;
    const displayName = user
      ? ((user.name && !String(user.name).includes('undefined'))
          ? String(user.name).trim()
          : `${user.rank || ''} ${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email || 'เจ้าหน้าที่ ทบ.')
      : (isBot ? (clientInfo.botName || 'Bot') : 'ผู้เยี่ยมชมพอร์ทัล');

    const record = {
      sessionId: key,
      isAuthenticated: Boolean(user?.id),
      userId: user?.id || null,
      name: displayName,
      role: user?.role || (isBot ? 'BOT' : 'GUEST'),
      roleLabel: user?.role ? (ROLE_LABELS[user.role] || user.role) : (isBot ? (clientInfo.botCategory || 'Bot') : 'ผู้เยี่ยมชมทั่วไป'),
      unitId: user?.unitId || null,
      unitName: user?.unitName || (user?.id ? 'ไม่ระบุหน่วยสังกัด' : 'ผู้เยี่ยมชมหน้าพอร์ทัล'),
      path: String(path || '/').slice(0, 120),
      pageLabel: getPageLabel(path),
      ip,
      maskedIp,
      macAddress: macAddress || existing?.macAddress || null,
      deviceId: (deviceId ? cleanDeviceId : (existing?.deviceId || cleanDeviceId)),
      device: clientInfo.device || 'คอมพิวเตอร์ (Web Browser)',
      deviceType: clientInfo.deviceType || 'desktop',
      os: clientInfo.os || 'Desktop',
      browser: clientInfo.browser || 'Web Browser',
      location: geo.location,
      countryCode: geo.countryCode,
      countryName: geo.countryName,
      continent: geo.continent,
      flag: geo.flag,
      lat: geo.lat ?? null,
      lon: geo.lon ?? null,
      isForeign,
      threatLevel,
      isp: geo.isp,
      isBot,
      botName: clientInfo.botName || null,
      botCategory: clientInfo.botCategory || null,
      userAgent: String(clientInfo.userAgent || '').slice(0, 240),
      connectedAt: existing?.connectedAt || now,
      lastSeenAt: now
    };

    this.sessions.set(key, record);

    if (isBot) {
      const botKey = `${record.botName || 'Bot'}|${ip}`;
      const prevBot = this.botHistory.get(botKey);
      this.botHistory.set(botKey, {
        id: botKey,
        botName: record.botName || 'Unknown Bot',
        botCategory: record.botCategory || 'Automated',
        ip,
        maskedIp,
        location: geo.location,
        countryCode: geo.countryCode,
        countryName: geo.countryName,
        continent: geo.continent,
        flag: geo.flag,
        lat: geo.lat ?? null,
        lon: geo.lon ?? null,
        isForeign,
        threatLevel,
        isp: geo.isp,
        device: record.device,
        userAgent: record.userAgent,
        lastPath: record.path,
        lastPageLabel: record.pageLabel,
        hits: (prevBot?.hits || 0) + 1,
        firstSeenAt: prevBot?.firstSeenAt || now,
        lastSeenAt: now
      });

      if (this.botHistory.size > MAX_BOT_RECORDS) {
        const oldestKey = this.botHistory.keys().next().value;
        if (oldestKey) this.botHistory.delete(oldestKey);
      }
    }

    this.emitRealtimeSummary(false);
    return { ...record, isNewSession };
  }

  removeSession(sessionId) {
    if (!sessionId) return;
    if (this.sessions.delete(sessionId)) {
      this.emitRealtimeSummary(true);
    }
  }

  getSnapshot({ isAdmin = false, currentSessionId = null } = {}) {
    const now = Date.now();
    this.prune(now);

    const onlineUsers = [];
    const onlineGuests = [];
    const onlineBots = [];
    const unitCountsMap = new Map();
    const countryMap = new Map();

    const bumpCountry = (rec, kind) => {
      const cc = rec.countryCode || 'UNKNOWN';
      const prev = countryMap.get(cc) || {
        countryCode: rec.countryCode || null,
        flag: rec.flag || '🌐',
        countryName: rec.countryName || 'ไม่ทราบประเทศ',
        continent: rec.continent || null,
        isForeign: Boolean(rec.countryCode && rec.countryCode !== 'TH'),
        visitors: 0,
        bots: 0
      };
      if (kind === 'bot') prev.bots += 1;
      else prev.visitors += 1;
      countryMap.set(cc, prev);
    };

    for (const s of this.sessions.values()) {
      const item = {
        sessionId: s.sessionId,
        isSelf: Boolean(currentSessionId && s.sessionId === currentSessionId),
        isAuthenticated: s.isAuthenticated,
        name: s.name,
        role: s.role,
        roleLabel: s.roleLabel,
        unitId: s.unitId,
        unitName: s.unitName,
        path: s.path,
        pageLabel: s.pageLabel,
        ip: isAdmin ? s.ip : s.maskedIp,
        maskedIp: s.maskedIp,
        macAddress: isAdmin ? (s.macAddress || null) : null,
        deviceId: s.deviceId || null,
        device: s.device,
        deviceType: s.deviceType,
        os: s.os,
        browser: s.browser,
        location: s.location,
        countryCode: s.countryCode,
        countryName: s.countryName,
        continent: s.continent,
        flag: s.flag || '🌐',
        lat: s.lat ?? null,
        lon: s.lon ?? null,
        isForeign: Boolean(s.isForeign),
        threatLevel: s.threatLevel || 'NONE',
        isp: s.isp,
        isBot: s.isBot,
        botName: s.botName,
        botCategory: s.botCategory,
        connectedAt: new Date(s.connectedAt).toISOString(),
        lastSeenAt: new Date(s.lastSeenAt).toISOString(),
        idleSeconds: Math.max(0, Math.floor((now - s.lastSeenAt) / 1000))
      };

      if (s.isBot) {
        onlineBots.push(item);
      } else if (s.isAuthenticated) {
        onlineUsers.push(item);
        bumpCountry(s, 'human');
        const uKey = s.unitName || 'ไม่ระบุหน่วยสังกัด';
        const prev = unitCountsMap.get(uKey) || { unitId: s.unitId, unitName: uKey, count: 0 };
        prev.count += 1;
        unitCountsMap.set(uKey, prev);
      } else {
        onlineGuests.push(item);
        bumpCountry(s, 'human');
      }
    }

    onlineUsers.sort((a, b) => new Date(b.lastSeenAt) - new Date(a.lastSeenAt));
    onlineGuests.sort((a, b) => new Date(b.lastSeenAt) - new Date(a.lastSeenAt));

    const activeUnits = Array.from(unitCountsMap.values()).sort((a, b) => b.count - a.count);

    const recentBots = Array.from(this.botHistory.values())
      .map((b) => {
        bumpCountry(b, 'bot');
        return {
          id: b.id,
          botName: b.botName,
          botCategory: b.botCategory,
          ip: isAdmin ? b.ip : b.maskedIp,
          maskedIp: b.maskedIp,
          location: b.location,
          countryCode: b.countryCode,
          countryName: b.countryName,
          continent: b.continent,
          flag: b.flag || '🌐',
          lat: b.lat ?? null,
          lon: b.lon ?? null,
          isForeign: Boolean(b.isForeign),
          threatLevel: b.threatLevel || 'LOW',
          isp: b.isp,
          device: b.device,
          userAgent: isAdmin ? b.userAgent : b.userAgent.slice(0, 80),
          lastPath: b.lastPath,
          lastPageLabel: b.lastPageLabel,
          hits: b.hits,
          isOnline: now - b.lastSeenAt <= PRESENCE_TTL_MS,
          firstSeenAt: new Date(b.firstSeenAt).toISOString(),
          lastSeenAt: new Date(b.lastSeenAt).toISOString()
        };
      })
      .sort((a, b) => new Date(b.lastSeenAt) - new Date(a.lastSeenAt))
      .slice(0, 100);

    const countryStats = Array.from(countryMap.values()).sort(
      (a, b) => (b.visitors + b.bots) - (a.visitors + a.bots)
    );

    const foreignVisitorsCount = [...onlineUsers, ...onlineGuests].filter((x) => x.isForeign).length;
    const foreignBotsCount = recentBots.filter((b) => b.isForeign).length;
    const highThreatBotsCount = recentBots.filter((b) => b.threatLevel === 'HIGH').length;

    return {
      summary: {
        totalOnline: onlineUsers.length + onlineGuests.length,
        authenticatedOnline: onlineUsers.length,
        guestsOnline: onlineGuests.length,
        activeUnitsCount: activeUnits.length,
        botsOnline: onlineBots.length,
        botsDetected24h: recentBots.length,
        foreignVisitorsCount,
        foreignBotsCount,
        highThreatBotsCount,
        countriesCount: countryStats.length,
        updatedAt: new Date(now).toISOString()
      },
      onlineUsers,
      onlineGuests,
      activeUnits,
      countryStats,
      recentBots
    };
  }
}

const globalForPresence = globalThis;
export const presenceStore =
  globalForPresence.__rtaSinmaiPresence || (globalForPresence.__rtaSinmaiPresence = new PresenceStore());

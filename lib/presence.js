// lib/presence.js
// ระบบนับจำนวนผู้กำลังใช้งานแบบ Real-time, รายชื่อและหน่วยสังกัดที่เข้าใช้งาน ณ ปัจจุบัน,
// และการตรวจจับ Bot / อุปกรณ์ / IP / สถานที่ (Location) แบบ In-Memory ไม่หน่วงฐานข้อมูล

import { maskIpAddress } from './security.js';

const PRESENCE_TTL_MS = 90 * 1000; // 90 วินาที (Client ส่ง Heartbeat ทุก 30 วินาที)
const BOT_HISTORY_TTL_MS = 24 * 60 * 60 * 1000; // เก็บประวัติ Bot ที่ตรวจพบ 24 ชั่วโมง
const MAX_BOT_RECORDS = 100;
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
  }

  resolveLocationNonBlocking(ip, hintLocation = null) {
    if (hintLocation) {
      return { location: hintLocation, isp: null };
    }
    const cleanIp = String(ip || '').trim();
    if (!cleanIp) {
      return { location: 'ไม่ระบุพื้นที่', isp: null };
    }

    const cached = this.geoCache.get(cleanIp);
    const now = Date.now();
    if (cached && now - cached.ts < GEO_CACHE_TTL_MS) {
      return { location: cached.location, isp: cached.isp };
    }

    // ยิง GeoIP Lookup แบบ Background (ไม่บล็อกการตอบกลับ และรองรับเครือข่ายปิด/Offline)
    if (!this.geoPending.has(cleanIp)) {
      this.geoPending.add(cleanIp);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      fetch(`http://ip-api.com/json/${encodeURIComponent(cleanIp)}?fields=status,country,regionName,city,isp&lang=th`, {
        signal: controller.signal
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && data.status === 'success') {
            const parts = [data.city, data.regionName, data.country].filter(Boolean);
            const locText = parts.length > 0 ? Array.from(new Set(parts)).join(', ') : 'ประเทศไทย / อินเทอร์เน็ตสาธารณะ';
            const ispText = data.isp || null;
            this.geoCache.set(cleanIp, { location: locText, isp: ispText, ts: Date.now() });
            // อัปเดต location ของ session และ botHistory ที่ใช้ IP นี้ทันที
            for (const s of this.sessions.values()) {
              if (s.ip === cleanIp) {
                s.location = locText;
                if (ispText) s.isp = ispText;
              }
            }
            for (const b of this.botHistory.values()) {
              if (b.ip === cleanIp) {
                b.location = locText;
                if (ispText) b.isp = ispText;
              }
            }
          } else {
            this.geoCache.set(cleanIp, { location: 'อินเทอร์เน็ตสาธารณะ', isp: null, ts: Date.now() });
          }
        })
        .catch(() => {
          this.geoCache.set(cleanIp, { location: 'เครือข่ายภายนอก (ไม่สามารถระบุพิกัดได้)', isp: null, ts: Date.now() });
        })
        .finally(() => {
          clearTimeout(timer);
          this.geoPending.delete(cleanIp);
        });
    }

    return { location: 'กำลังตรวจสอบพื้นที่...', isp: null };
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

  recordHeartbeat({ sessionId, path = '/', user = null, clientInfo = {} }) {
    const now = Date.now();
    this.prune(now);

    const ip = clientInfo.ip || '127.0.0.1';
    const maskedIp = maskIpAddress(ip);
    const { location, isp } = this.resolveLocationNonBlocking(ip, clientInfo.hintLocation);
    const isBot = Boolean(clientInfo.isBot);
    const key = sessionId || (user?.id ? `usr-${user.id}` : `anon-${ip}-${(clientInfo.userAgent || '').slice(0, 24)}`);

    const existing = this.sessions.get(key);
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
      device: clientInfo.device || 'คอมพิวเตอร์ (Web Browser)',
      deviceType: clientInfo.deviceType || 'desktop',
      os: clientInfo.os || 'Desktop',
      browser: clientInfo.browser || 'Web Browser',
      location,
      isp,
      isBot,
      botName: clientInfo.botName || null,
      botCategory: clientInfo.botCategory || null,
      userAgent: String(clientInfo.userAgent || '').slice(0, 240),
      connectedAt: existing?.connectedAt || now,
      lastSeenAt: now
    };

    this.sessions.set(key, record);

    // บันทึกประวัติ Bot ที่ตรวจพบแยกต่างหากเพื่อให้ตรวจสอบย้อนหลังได้ 24 ชั่วโมง
    if (isBot) {
      const botKey = `${record.botName || 'Bot'}|${ip}`;
      const prevBot = this.botHistory.get(botKey);
      this.botHistory.set(botKey, {
        id: botKey,
        botName: record.botName || 'Unknown Bot',
        botCategory: record.botCategory || 'Automated',
        ip,
        maskedIp,
        location,
        isp,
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
    return record;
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
        device: s.device,
        deviceType: s.deviceType,
        os: s.os,
        browser: s.browser,
        location: s.location,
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
        const uKey = s.unitName || 'ไม่ระบุหน่วยสังกัด';
        const prev = unitCountsMap.get(uKey) || { unitId: s.unitId, unitName: uKey, count: 0 };
        prev.count += 1;
        unitCountsMap.set(uKey, prev);
      } else {
        onlineGuests.push(item);
      }
    }

    onlineUsers.sort((a, b) => new Date(b.lastSeenAt) - new Date(a.lastSeenAt));
    onlineGuests.sort((a, b) => new Date(b.lastSeenAt) - new Date(a.lastSeenAt));

    const activeUnits = Array.from(unitCountsMap.values()).sort((a, b) => b.count - a.count);

    const recentBots = Array.from(this.botHistory.values())
      .map((b) => ({
        id: b.id,
        botName: b.botName,
        botCategory: b.botCategory,
        ip: isAdmin ? b.ip : b.maskedIp,
        maskedIp: b.maskedIp,
        location: b.location,
        isp: b.isp,
        device: b.device,
        userAgent: isAdmin ? b.userAgent : b.userAgent.slice(0, 80),
        lastPath: b.lastPath,
        lastPageLabel: b.lastPageLabel,
        hits: b.hits,
        isOnline: now - b.lastSeenAt <= PRESENCE_TTL_MS,
        firstSeenAt: new Date(b.firstSeenAt).toISOString(),
        lastSeenAt: new Date(b.lastSeenAt).toISOString()
      }))
      .sort((a, b) => new Date(b.lastSeenAt) - new Date(a.lastSeenAt))
      .slice(0, 50);

    return {
      summary: {
        totalOnline: onlineUsers.length + onlineGuests.length,
        authenticatedOnline: onlineUsers.length,
        guestsOnline: onlineGuests.length,
        activeUnitsCount: activeUnits.length,
        botsOnline: onlineBots.length,
        botsDetected24h: recentBots.length,
        updatedAt: new Date(now).toISOString()
      },
      onlineUsers,
      onlineGuests,
      activeUnits,
      recentBots
    };
  }
}

const globalForPresence = globalThis;
export const presenceStore =
  globalForPresence.__rtaSinmaiPresence || (globalForPresence.__rtaSinmaiPresence = new PresenceStore());

// app/api/presence/route.js
// API ตรวจนับผู้กำลังใช้งานระบบแบบ Real-time พร้อมหน่วยสังกัด และตรวจสอบ Bot / อุปกรณ์ / IP / Location
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { extractClientInfo } from '@/lib/client-info';
import { authenticateRequest, maskIpAddress } from '@/lib/security';
import { presenceStore } from '@/lib/presence';

export const dynamic = 'force-dynamic';

function buildSelfInfo(clientInfo, selfRecord, isAdmin) {
  const rawIp = clientInfo.ip || '127.0.0.1';
  return {
    ip: isAdmin ? rawIp : maskIpAddress(rawIp),
    maskedIp: maskIpAddress(rawIp),
    macAddress: isAdmin ? (selfRecord?.macAddress || null) : null,
    deviceId: selfRecord?.deviceId || null,
    device: clientInfo.device,
    deviceType: clientInfo.deviceType,
    os: clientInfo.os,
    browser: clientInfo.browser,
    location: selfRecord?.location || clientInfo.hintLocation || 'กำลังตรวจสอบพื้นที่...',
    countryCode: selfRecord?.countryCode || clientInfo.hintCountryCode || null,
    countryName: selfRecord?.countryName || (clientInfo.hintCountryCode === 'TH' ? 'ประเทศไทย' : 'กำลังตรวจสอบ...'),
    continent: selfRecord?.continent || null,
    flag: selfRecord?.flag || (clientInfo.hintCountryCode === 'TH' ? '🇹🇭' : '🌐'),
    lat: selfRecord?.lat ?? clientInfo.hintLat ?? null,
    lon: selfRecord?.lon ?? clientInfo.hintLon ?? null,
    isp: selfRecord?.isp || null,
    isBot: Boolean(clientInfo.isBot),
    botName: clientInfo.botName || null,
    botCategory: clientInfo.botCategory || null
  };
}

export async function GET(request) {
  try {
    await db.ensureReady();
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get('sessionId') || '';
    const path = searchParams.get('path') || '/';

    const clientInfo = extractClientInfo(request);
    const auth = authenticateRequest(request, db);
    const user = auth?.user || null;
    const isAdmin = user?.role === 'ADMIN';

    let selfRecord = null;
    if (sessionId || clientInfo.isBot) {
      selfRecord = presenceStore.recordHeartbeat({
        sessionId: sessionId || undefined,
        path,
        user,
        clientInfo
      });
    }

    const snapshot = presenceStore.getSnapshot({
      isAdmin,
      currentSessionId: selfRecord?.sessionId || sessionId || null
    });

    return NextResponse.json(
      {
        success: true,
        isAdmin,
        self: buildSelfInfo(clientInfo, selfRecord, isAdmin),
        visitStats: db.getVisitStatistics(),
        ...snapshot
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    await db.ensureReady();
    let body = {};
    try {
      const text = await request.text();
      if (text) body = JSON.parse(text);
    } catch {
      body = {};
    }

    const action = body.action || 'ping';
    const sessionId = String(body.sessionId || '').trim().slice(0, 80);
    const deviceId = body.deviceId ? String(body.deviceId).trim().slice(0, 48) : null;
    const path = String(body.path || '/').slice(0, 120);

    if (action === 'leave') {
      if (sessionId) presenceStore.removeSession(sessionId);
      return NextResponse.json({ success: true, left: true }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const clientInfo = extractClientInfo(request);
    const auth = authenticateRequest(request, db);
    const user = auth?.user || null;
    const isAdmin = user?.role === 'ADMIN';

    const selfRecord = presenceStore.recordHeartbeat({
      sessionId: sessionId || undefined,
      path,
      user,
      clientInfo,
      deviceId
    });

    // บันทึกสถิติผู้เข้าใช้งานสะสม (นับ 1 ครั้งต่อ 1 เซสชันผู้ใช้งานจริง ไม่นับ Bot และไม่นับซ้ำทุก Heartbeat)
    if (selfRecord.isNewSession && !clientInfo.isBot) {
      db.recordVisitLog({
        visitorId: selfRecord.sessionId,
        userRole: user?.role || 'GUEST',
        path,
        maskedIp: maskIpAddress(clientInfo.ip),
        device: clientInfo.device
      });
    }

    const snapshot = presenceStore.getSnapshot({
      isAdmin,
      currentSessionId: selfRecord.sessionId
    });

    return NextResponse.json(
      {
        success: true,
        isAdmin,
        sessionId: selfRecord.sessionId,
        self: buildSelfInfo(clientInfo, selfRecord, isAdmin),
        visitStats: db.getVisitStatistics(),
        ...snapshot
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

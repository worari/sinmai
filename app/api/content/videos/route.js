// app/api/content/videos/route.js
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';
import { sanitizeSafeUrl } from '@/lib/security';

export const dynamic = 'force-dynamic';

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0'
};

/**
 * หากเป็นลิงก์ย่อ TikTok (vt.tiktok.com / vm.tiktok.com / tiktok.com/t/...)
 * พยายามติดตาม redirect เพื่อให้ได้ลิงก์เต็มที่มี /video/<id> สำหรับฝังเล่นในหน้าเว็บ
 */
async function normalizeVideoUrl(rawUrl) {
  const safe = sanitizeSafeUrl(rawUrl);
  if (!safe) return '';

  try {
    const u = new URL(safe);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const isTikTokShort =
      host === 'vt.tiktok.com' ||
      host === 'vm.tiktok.com' ||
      ((host === 'tiktok.com' || host.endsWith('.tiktok.com')) && u.pathname.startsWith('/t/'));

    if (isTikTokShort) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      try {
        // ใช้ HEAD + redirect: 'manual' เพื่อป้องกัน SSRF และไม่ต้องโหลด HTML body ทั้งหน้า
        const res = await fetch(safe, {
          method: 'HEAD',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
          }
        });
        clearTimeout(timer);
        const location = res?.headers?.get('location') || '';
        if (location) {
          const resolved = new URL(location, safe);
          const resolvedHost = resolved.hostname.toLowerCase().replace(/^www\./, '');
          if (
            (resolvedHost === 'tiktok.com' || resolvedHost.endsWith('.tiktok.com')) &&
            /\/(?:video|photo)\/\d+/i.test(resolved.pathname)
          ) {
            return `${resolved.origin}${resolved.pathname}`;
          }
        }
      } catch {
        clearTimeout(timer);
      }
    }
  } catch {
    // ignore
  }

  return safe;
}

export async function GET() {
  try {
    await db.ensureReady();
    const videos = db.getVideos();
    return NextResponse.json({ success: true, videos }, { headers: NO_CACHE_HEADERS });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error.message },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function POST(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    const body = await request.json();
    if (!body.title) {
      return NextResponse.json({ success: false, message: 'กรุณาระบุชื่อคลิปวิดีโอ' }, { status: 400 });
    }
    const { userId: _ignoreUserId, ...cleanBody } = body || {};
    const videoUrl = cleanBody.videoUrl ? await normalizeVideoUrl(cleanBody.videoUrl) : '';
    const sanitized = { ...cleanBody, ...(cleanBody.videoUrl !== undefined ? { videoUrl } : {}) };
    const newVideo = db.createVideo(sanitized);
    await db.flush();
    return NextResponse.json(
      { success: true, message: 'เพิ่มคลิปวิดีโอสำเร็จ', video: newVideo },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    const body = await request.json();
    const { id, userId: _ignoreUserId, ...updateData } = body || {};
    if (!id) {
      return NextResponse.json({ success: false, message: 'กรุณาระบุรหัสวิดีโอที่ต้องการแก้ไข' }, { status: 400 });
    }
    const videoUrl = updateData.videoUrl !== undefined ? await normalizeVideoUrl(updateData.videoUrl) : undefined;
    const sanitized = { ...updateData, ...(videoUrl !== undefined ? { videoUrl } : {}) };
    const updated = db.updateVideo(id, sanitized);
    await db.flush();
    return NextResponse.json(
      { success: true, message: 'แก้ไขข้อมูลวิดีโอสำเร็จ', video: updated },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, message: 'กรุณาระบุรหัสวิดีโอที่ต้องการลบ' }, { status: 400 });
    }
    db.deleteVideo(id);
    await db.flush();
    return NextResponse.json(
      { success: true, message: 'ลบวิดีโอสำเร็จ' },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

// app/api/content/manuals/route.js
import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';
import { sanitizeSafeUrl, getSafeStreamMime } from '@/lib/security';

export const dynamic = 'force-dynamic';

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0'
};

function toManualSummary(m) {
  const { fileData, ...rest } = m;
  return {
    ...rest,
    hasAttachment: !!(m.fileName || fileData),
    hasFileData: !!fileData
  };
}

function getMimeByFormat(format = '', fileName = '') {
  const ext = String(format || path.extname(fileName).replace('.', '')).toLowerCase();
  const map = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    zip: 'application/zip'
  };
  return map[ext] || 'application/octet-stream';
}

export async function GET(request) {
  try {
    await db.ensureReady();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const raw = searchParams.get('raw') === '1';
    const download = searchParams.get('download') === '1';

    const allManuals = db.getManuals();

    // โหมดดึงเอกสารเดี่ยว (พร้อม fileData หรือสตรีมไฟล์จริงสำหรับมือถือ/ดาวน์โหลด)
    if (id) {
      const manual = allManuals.find((m) => String(m.id) === String(id));
      if (!manual) {
        return NextResponse.json(
          { success: false, message: 'ไม่พบเอกสารคู่มือที่ต้องการ' },
          { status: 404, headers: NO_CACHE_HEADERS }
        );
      }

      if (raw || download) {
        let buffer = null;
        let mimeType = getMimeByFormat(manual.format, manual.fileName);

        if (manual.fileData && typeof manual.fileData === 'string' && manual.fileData.startsWith('data:')) {
          const commaIdx = manual.fileData.indexOf(',');
          if (commaIdx > -1) {
            const header = manual.fileData.slice(0, commaIdx);
            const mimeMatch = header.match(/data:([^;]+);/i);
            if (mimeMatch && mimeMatch[1]) mimeType = mimeMatch[1];
            buffer = Buffer.from(manual.fileData.slice(commaIdx + 1), 'base64');
          }
        }

        // Fallback อ่านจากดิสก์ public/uploads กรณีไม่มี fileData
        if (!buffer && manual.fileUrl && manual.fileUrl.startsWith('/uploads/')) {
          const safeName = path.basename(manual.fileUrl);
          const filePath = path.join(process.cwd(), 'public', 'uploads', safeName);
          if (fs.existsSync(filePath)) {
            buffer = fs.readFileSync(filePath);
          }
        }

        if (!buffer) {
          return NextResponse.json(
            { success: false, message: 'ไม่พบไฟล์แนบของเอกสารนี้' },
            { status: 404, headers: NO_CACHE_HEADERS }
          );
        }

        const ext = (manual.format || 'pdf').toLowerCase();
        const fallbackName = `${manual.title || 'document'}.${ext}`;
        const fileName = manual.fileName || fallbackName;
        const encodedName = encodeURIComponent(fileName);
        const safeStream = getSafeStreamMime(mimeType, fileName);
        const disposition = download || !safeStream.allowInline ? 'attachment' : 'inline';

        return new NextResponse(buffer, {
          status: 200,
          headers: {
            ...NO_CACHE_HEADERS,
            'Content-Type': safeStream.mimeType,
            'Content-Length': String(buffer.length),
            'Content-Disposition': `${disposition}; filename="document.${ext}"; filename*=UTF-8''${encodedName}`,
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': "default-src 'none'; sandbox"
          }
        });
      }

      return NextResponse.json(
        { success: true, manual },
        { headers: NO_CACHE_HEADERS }
      );
    }

    // โหมดรายการทั้งหมด: ตัด Base64 fileData ออกเพื่อให้โหลดเร็วมากบนมือถือและไม่ timeout
    const manuals = allManuals.map(toManualSummary);
    return NextResponse.json(
      { success: true, manuals },
      { headers: NO_CACHE_HEADERS }
    );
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
      return NextResponse.json({ success: false, message: 'กรุณาระบุชื่อคู่มือ/เอกสาร' }, { status: 400 });
    }
    const { userId: _ignoreUserId, ...cleanBody } = body || {};
    const sanitized = { ...cleanBody, ...(cleanBody.fileUrl ? { fileUrl: sanitizeSafeUrl(cleanBody.fileUrl) } : {}) };
    const newManual = db.createManual(sanitized);
    await db.flush();
    return NextResponse.json(
      { success: true, message: 'เพิ่มคู่มือสำเร็จ', manual: toManualSummary(newManual) },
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
      return NextResponse.json({ success: false, message: 'กรุณาระบุรหัสคู่มือที่ต้องการแก้ไข' }, { status: 400 });
    }
    const sanitized = { ...updateData, ...(updateData.fileUrl ? { fileUrl: sanitizeSafeUrl(updateData.fileUrl) } : {}) };
    const updated = db.updateManual(id, sanitized);
    await db.flush();
    return NextResponse.json(
      { success: true, message: 'แก้ไขข้อมูลคู่มือสำเร็จ', manual: toManualSummary(updated) },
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
      return NextResponse.json({ success: false, message: 'กรุณาระบุรหัสคู่มือที่ต้องการลบ' }, { status: 400 });
    }
    db.deleteManual(id);
    await db.flush();
    return NextResponse.json(
      { success: true, message: 'ลบคู่มือสำเร็จ' },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

// app/api/knowledge/certificate-template/route.js
// API จัดการเทมเพลตใบประกาศเกียรติบัตร (หนังสือรับรองความรู้): ดึงภาพ/ข้อมูล, อัปโหลดแบบใหม่, ปรับตำแหน่งข้อความ, คืนค่าเริ่มต้น
import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

const MAX_TEMPLATE_BYTES = 10 * 1024 * 1024; // 10MB
const ALLOWED_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

export const DEFAULT_CERT_LAYOUT = {
  nameTop: 23.8,
  nameTopNoUnit: 26.2,
  unitTop: 32.8,
  scoreLeft: 67.6,
  scoreTop: 52.3,
  dateLeft: 48.4,
  dateTop: 60.2
};

function sanitizeLayout(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CERT_LAYOUT };
  const clamp = (val, fallback, min = 0, max = 95) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n * 10) / 10));
  };
  return {
    nameTop: clamp(raw.nameTop, DEFAULT_CERT_LAYOUT.nameTop),
    nameTopNoUnit: clamp(raw.nameTopNoUnit, DEFAULT_CERT_LAYOUT.nameTopNoUnit),
    unitTop: clamp(raw.unitTop, DEFAULT_CERT_LAYOUT.unitTop),
    scoreLeft: clamp(raw.scoreLeft, DEFAULT_CERT_LAYOUT.scoreLeft),
    scoreTop: clamp(raw.scoreTop, DEFAULT_CERT_LAYOUT.scoreTop),
    dateLeft: clamp(raw.dateLeft, DEFAULT_CERT_LAYOUT.dateLeft),
    dateTop: clamp(raw.dateTop, DEFAULT_CERT_LAYOUT.dateTop)
  };
}

export async function GET(request) {
  try {
    await db.ensureReady();
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get('mode');

    const settings = db.getExamSettings() || {};
    const custom = settings.certificateTemplate || null;
    const layout = sanitizeLayout(settings.certificateLayout);

    if (mode === 'meta') {
      return NextResponse.json(
        {
          success: true,
          isCustom: Boolean(custom?.fileData),
          fileName: custom?.fileName || 'certificate-template.jpg (เทมเพลตมาตรฐาน กพ.ทบ.)',
          size: custom?.size || '',
          updatedAt: custom?.updatedAt || settings.updatedAt || '',
          updatedBy: custom?.updatedBy || '',
          layout,
          imageUrl: `/api/knowledge/certificate-template?v=${encodeURIComponent(custom?.updatedAt || 'default')}`
        },
        { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
      );
    }

    // ส่งไฟล์ภาพเทมเพลต (ใช้ของที่ Admin อัปโหลด หรือ fallback เป็นไฟล์เริ่มต้นใน public/)
    if (custom?.fileData && typeof custom.fileData === 'string') {
      const match = custom.fileData.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) {
        const mimeType = match[1];
        const buffer = Buffer.from(match[2], 'base64');
        return new NextResponse(buffer, {
          status: 200,
          headers: {
            'Content-Type': mimeType,
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            'X-Content-Type-Options': 'nosniff'
          }
        });
      }
    }

    const defaultPath = path.join(process.cwd(), 'public', 'certificate-template.jpg');
    if (fs.existsSync(defaultPath)) {
      const buffer = fs.readFileSync(defaultPath);
      return new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'X-Content-Type-Options': 'nosniff'
        }
      });
    }

    return NextResponse.json({ success: false, message: 'ไม่พบไฟล์เทมเพลตใบประกาศ' }, { status: 404 });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    await db.ensureReady();
    const contentType = request.headers.get('content-type') || '';
    const adminName = `${auth.user.rank || ''} ${auth.user.firstName || ''} ${auth.user.lastName || ''}`.trim() || 'ผู้ดูแลระบบ';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      const layoutRaw = formData.get('layout');

      let parsedLayout = null;
      if (layoutRaw && typeof layoutRaw === 'string') {
        try {
          parsedLayout = sanitizeLayout(JSON.parse(layoutRaw));
        } catch (e) {}
      }

      const patch = {};
      if (parsedLayout) {
        patch.certificateLayout = parsedLayout;
      }

      if (file && typeof file !== 'string') {
        const mimeType = String(file.type || '').toLowerCase();
        const originalName = String(file.name || 'certificate.jpg');
        const ext = path.extname(originalName).toLowerCase();

        const isAllowedMime = ALLOWED_MIME.has(mimeType);
        const isAllowedExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
        if (!isAllowedMime && !isAllowedExt) {
          return NextResponse.json(
            { success: false, message: 'รองรับเฉพาะไฟล์ภาพ JPG, PNG หรือ WebP เท่านั้น' },
            { status: 400 }
          );
        }

        if (file.size > MAX_TEMPLATE_BYTES) {
          return NextResponse.json(
            { success: false, message: 'ขนาดไฟล์ภาพต้องไม่เกิน 10 MB' },
            { status: 400 }
          );
        }

        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const resolvedMime = isAllowedMime
          ? (mimeType === 'image/jpg' ? 'image/jpeg' : mimeType)
          : (ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg');

        const humanSize = file.size >= 1024 * 1024
          ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
          : `${Math.max(1, Math.round(file.size / 1024))} KB`;

        patch.certificateTemplate = {
          fileName: originalName.slice(0, 120),
          mimeType: resolvedMime,
          size: humanSize,
          fileData: `data:${resolvedMime};base64,${buffer.toString('base64')}`,
          updatedAt: new Date().toISOString(),
          updatedBy: adminName
        };
      }

      if (Object.keys(patch).length === 0) {
        return NextResponse.json({ success: false, message: 'กรุณาเลือกไฟล์ภาพเทมเพลตหรือปรับตำแหน่งข้อความ' }, { status: 400 });
      }

      const updated = db.updateExamSettings(patch, auth.user);
      db.addActivityLog({
        userId: auth.user.id,
        userName: adminName,
        userRole: auth.user.role,
        action: 'UPDATE_CERTIFICATE_TEMPLATE',
        actionBadge: 'amber',
        actionLabel: 'อัปเดตเทมเพลตเกียรติบัตร',
        details: patch.certificateTemplate
          ? `แนบเทมเพลตใบประกาศเกียรติบัตรใหม่: ${patch.certificateTemplate.fileName} (${patch.certificateTemplate.size})`
          : 'ปรับตำแหน่งวางข้อความบนเทมเพลตใบประกาศเกียรติบัตร'
      });
      await db.flush();

      return NextResponse.json({
        success: true,
        message: patch.certificateTemplate
          ? `อัปโหลดและใช้งานเทมเพลตใบประกาศ "${patch.certificateTemplate.fileName}" เรียบร้อยแล้ว`
          : 'บันทึกตำแหน่งวางข้อความบนใบประกาศเรียบร้อยแล้ว',
        isCustom: Boolean(updated.certificateTemplate?.fileData),
        fileName: updated.certificateTemplate?.fileName || 'certificate-template.jpg (เทมเพลตมาตรฐาน กพ.ทบ.)',
        size: updated.certificateTemplate?.size || '',
        updatedAt: updated.certificateTemplate?.updatedAt || updated.updatedAt,
        updatedBy: updated.certificateTemplate?.updatedBy || adminName,
        layout: sanitizeLayout(updated.certificateLayout),
        imageUrl: `/api/knowledge/certificate-template?v=${encodeURIComponent(updated.certificateTemplate?.updatedAt || updated.updatedAt || Date.now())}`
      });
    }

    // กรณีส่ง JSON เพื่ออัปเดตเฉพาะตำแหน่งวางข้อความ (layout)
    const body = await request.json();
    const layout = sanitizeLayout(body?.layout);
    const updated = db.updateExamSettings({ certificateLayout: layout }, auth.user);
    await db.flush();

    return NextResponse.json({
      success: true,
      message: 'บันทึกตำแหน่งวางข้อความบนใบประกาศเรียบร้อยแล้ว',
      layout: sanitizeLayout(updated.certificateLayout)
    });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    await db.ensureReady();
    const adminName = `${auth.user.rank || ''} ${auth.user.firstName || ''} ${auth.user.lastName || ''}`.trim() || 'ผู้ดูแลระบบ';

    db.updateExamSettings(
      {
        certificateTemplate: null,
        certificateLayout: { ...DEFAULT_CERT_LAYOUT }
      },
      auth.user
    );
    db.addActivityLog({
      userId: auth.user.id,
      userName: adminName,
      userRole: auth.user.role,
      action: 'RESET_CERTIFICATE_TEMPLATE',
      actionBadge: 'blue',
      actionLabel: 'คืนค่าเทมเพลตเกียรติบัตรเริ่มต้น',
      details: 'กู้คืนเทมเพลตใบประกาศเกียรติบัตรกลับเป็นแบบมาตรฐานเริ่มต้นของ กพ.ทบ.'
    });
    await db.flush();

    return NextResponse.json({
      success: true,
      message: 'กู้คืนเทมเพลตใบประกาศกลับเป็นแบบมาตรฐานเริ่มต้นเรียบร้อยแล้ว',
      isCustom: false,
      fileName: 'certificate-template.jpg (เทมเพลตมาตรฐาน กพ.ทบ.)',
      layout: { ...DEFAULT_CERT_LAYOUT },
      imageUrl: `/api/knowledge/certificate-template?v=default-${Date.now()}`
    });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}


// app/api/mail/route.js
// จัดการการตั้งค่า Gmail SMTP (App Password), ทดสอบส่งอีเมล และส่งลิงก์รีเซ็ตรหัสผ่านให้ผู้ใช้โดย Admin
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';
import { extractClientInfo } from '@/lib/client-info';
import {
  getMailConfig,
  updateMailConfig,
  maskSmtpPassword,
  verifyMailConnection,
  sendTestEmail,
  createPasswordResetToken,
  sendPasswordResetEmail
} from '@/lib/mailer';
import { validateEmail } from '@/lib/thai-utils';

export const dynamic = 'force-dynamic';

function buildSafeMailConfigResponse(cfg, isAdmin = false) {
  return {
    host: cfg.host || 'smtp.gmail.com',
    port: Number(cfg.port || 587),
    secure: Boolean(cfg.secure),
    user: cfg.user || '',
    pass: isAdmin ? maskSmtpPassword(cfg.pass) : '',
    hasPass: Boolean(cfg.pass),
    from: cfg.from || '',
    appUrl: cfg.appUrl || 'https://sinmai.rta.mi.th',
    enabled: Boolean(cfg.enabled)
  };
}

export async function GET(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const verify = searchParams.get('verify') === 'true';

    const cfg = getMailConfig();
    let verifyResult = null;
    if (verify) {
      verifyResult = await verifyMailConnection();
    }

    return NextResponse.json(
      {
        success: true,
        config: buildSafeMailConfigResponse(cfg, true),
        ...(verifyResult ? { verifyResult } : {})
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;
    const actor = auth.user;
    const clientInfo = extractClientInfo(request);

    const body = await request.json();
    const { action } = body || {};

    if (action === 'UPDATE_CONFIG') {
      const updateData = {};
      if (body.host !== undefined) updateData.host = String(body.host).trim() || 'smtp.gmail.com';
      if (body.port !== undefined) updateData.port = Number(body.port) || 587;
      if (body.secure !== undefined) updateData.secure = Boolean(body.secure);
      if (body.user !== undefined) updateData.user = String(body.user).trim();
      if (body.pass !== undefined && !String(body.pass).includes('••')) {
        const cleanPass = String(body.pass).replace(/\s+/g, '').trim();
        if (cleanPass) updateData.pass = cleanPass;
      }
      if (body.from !== undefined) updateData.from = String(body.from).trim();
      if (body.appUrl !== undefined) updateData.appUrl = String(body.appUrl).trim();
      if (body.enabled !== undefined) updateData.enabled = Boolean(body.enabled);

      const updated = updateMailConfig(updateData);
      await db.persistMailConfigFast();

      const verifyResult = updated.enabled && updated.user && updated.pass
        ? await verifyMailConnection()
        : null;

      return NextResponse.json({
        success: true,
        message: verifyResult?.ok
          ? 'บันทึกการตั้งค่า Gmail SMTP และทดสอบการเชื่อมต่อสำเร็จเรียบร้อยแล้ว'
          : 'บันทึกการตั้งค่า Gmail SMTP เรียบร้อยแล้ว',
        config: buildSafeMailConfigResponse(updated, true),
        verifyResult
      });
    }

    if (action === 'TEST_MAIL') {
      const targetEmail = String(body.testEmail || getMailConfig().user || '').trim().toLowerCase();
      if (!targetEmail || !validateEmail(targetEmail)) {
        return NextResponse.json({
          success: false,
          message: 'กรุณาระบุอีเมลปลายทางที่ต้องการทดสอบส่งให้ถูกต้อง'
        }, { status: 400 });
      }

      const result = await sendTestEmail({ to: targetEmail });
      return NextResponse.json({
        success: true,
        message: `ส่งอีเมลทดสอบไปยัง ${targetEmail} สำเร็จเรียบร้อยแล้ว (Message ID: ${result.messageId || '-'})`,
        result
      });
    }

    if (action === 'SEND_USER_RESET_LINK') {
      const targetUserId = body.userId;
      if (!targetUserId) {
        return NextResponse.json({ success: false, message: 'กรุณาระบุ userId ของผู้ใช้งาน' }, { status: 400 });
      }

      const targetUser = db.findUserById(targetUserId);
      if (!targetUser) {
        return NextResponse.json({ success: false, message: 'ไม่พบข้อมูลบัญชีผู้ใช้งาน' }, { status: 404 });
      }
      if (!targetUser.email || !validateEmail(targetUser.email)) {
        return NextResponse.json({
          success: false,
          message: 'บัญชีผู้ใช้งานนี้ยังไม่มีอีเมลที่ถูกต้องสำหรับส่งลิงก์รีเซ็ตรหัสผ่าน'
        }, { status: 400 });
      }

      const cfg = getMailConfig();
      const originHeader = request.headers.get('origin') || '';
      const baseUrl = (cfg.appUrl || originHeader || 'https://sinmai.rta.mi.th').replace(/\/+$/, '');
      const { rawToken, expiresMinutes } = createPasswordResetToken(targetUser, 30);
      await db.persistResetTokensFast();

      const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
      const fullName = `${targetUser.rank || ''} ${targetUser.firstName || ''} ${targetUser.lastName || ''}`.trim();
      const adminName = `${actor.rank || ''} ${actor.firstName || ''} ${actor.lastName || ''}`.trim() || 'Admin';

      await sendPasswordResetEmail({
        to: targetUser.email,
        userName: fullName,
        resetUrl,
        expiresMinutes,
        requestedBy: adminName
      });

      const logEntry = db.addActivityLog({
        userId: actor.id,
        userName: adminName,
        userRole: actor.role,
        action: 'SEND_RESET_EMAIL',
        actionBadge: 'cyan',
        actionLabel: 'ส่งลิงก์รีเซ็ตรหัสทางอีเมล',
        details: `ผู้ดูแลระบบส่งลิงก์ตั้งรหัสผ่านใหม่ไปยังอีเมล ${targetUser.email} ของ ${fullName}`,
        ip: clientInfo.ip,
        device: clientInfo.device,
        targetId: targetUser.id,
        targetName: fullName
      });
      await db.persistUserFast(targetUser, logEntry);

      return NextResponse.json({
        success: true,
        message: `ส่งลิงก์ตั้งรหัสผ่านใหม่ไปยังอีเมล ${targetUser.email} เรียบร้อยแล้ว (ลิงก์มีอายุ 30 นาที)`
      });
    }

    return NextResponse.json({ success: false, message: 'Invalid action' }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error.message || 'เกิดข้อผิดพลาดในการส่งอีเมล' },
      { status: 400 }
    );
  }
}


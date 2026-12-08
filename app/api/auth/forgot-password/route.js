// app/api/auth/forgot-password/route.js
// ส่งลิงก์รีเซ็ตรหัสผ่านผ่านทางอีเมล (Gmail SMTP App Password) สำหรับผู้ใช้งานที่ลืมรหัสผ่าน
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { enforceRateLimit } from '@/lib/api-auth';
import {
  getMailConfig,
  createPasswordResetToken,
  sendPasswordResetEmail
} from '@/lib/mailer';
import { validateEmail } from '@/lib/thai-utils';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const rate = enforceRateLimit(request, 'auth-forgot-password', {
      maxRequests: 5,
      windowMs: 15 * 60 * 1000,
      message: 'มีการขอลิงก์รีเซ็ตรหัสผ่านเกินจำนวนที่กำหนด เพื่อความปลอดภัยกรุณารอ 15 นาที'
    });
    if (rate.response) return rate.response;

    const { identifier } = await request.json();
    const rawId = String(identifier || '').trim();
    if (!rawId) {
      return NextResponse.json({
        success: false,
        message: 'กรุณากรอกอีเมล หรือเลขประจำตัวประชาชน 13 หลักที่ลงทะเบียนไว้'
      }, { status: 400 });
    }

    await db.ensureReady();

    const cleanDigits = rawId.replace(/\D/g, '');
    const lowerInput = rawId.toLowerCase();
    const user = db.users.find((u) => {
      if ((u.email || '').toLowerCase() === lowerInput) return true;
      if (cleanDigits.length === 13 && (u.citizenId || '').replace(/\D/g, '') === cleanDigits) return true;
      return false;
    });

    if (!user) {
      return NextResponse.json({
        success: false,
        message: 'ไม่พบบัญชีผู้ใช้งานที่ตรงกับอีเมลหรือเลขประจำตัวประชาชนนี้ในระบบ'
      }, { status: 404 });
    }

    if (!user.email || !validateEmail(user.email)) {
      return NextResponse.json({
        success: false,
        message: 'บัญชีนี้ยังไม่ได้ลงทะเบียนอีเมลที่ถูกต้อง กรุณาติดต่อผู้ดูแลระบบ (Admin)'
      }, { status: 400 });
    }

    const cfg = getMailConfig();
    if (!cfg.enabled || !cfg.user || !cfg.pass) {
      return NextResponse.json({
        success: false,
        message: 'ระบบส่งอีเมล (Gmail SMTP) ยังไม่ได้ตั้งค่า กรุณาติดต่อผู้ดูแลระบบ หรือใช้โหมดยืนยันตัวตน 3 ขั้นตอนแทน'
      }, { status: 503 });
    }

    const originHeader = request.headers.get('origin') || '';
    const baseUrl = (cfg.appUrl || originHeader || 'https://sinmai.rta.mi.th').replace(/\/+$/, '');
    const { rawToken, expiresMinutes } = createPasswordResetToken(user, 30);
    await db.persistResetTokensFast();

    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
    const fullName = `${user.rank || ''} ${user.firstName || ''} ${user.lastName || ''}`.trim();

    await sendPasswordResetEmail({
      to: user.email,
      userName: fullName,
      resetUrl,
      expiresMinutes
    });

    const logEntry = db.addActivityLog({
      userId: user.id,
      userName: fullName,
      userRole: user.role || 'UNIT_OFFICER',
      action: 'FORGOT_PASSWORD_EMAIL',
      actionBadge: 'cyan',
      actionLabel: 'ขอลิงก์รีเซ็ตรหัสทางอีเมล',
      details: `ส่งลิงก์กำหนดรหัสผ่านใหม่ไปยังอีเมล ${user.email} (อายุลิงก์ ${expiresMinutes} นาที)`,
      ip: rate.clientInfo?.ip || '127.0.0.1',
      device: rate.clientInfo?.device || 'Web Browser'
    });
    await db.persistUserFast(user, logEntry);

    // ปิดบังบางส่วนของอีเมลเพื่อความเป็นส่วนตัว
    const [localPart, domainPart] = user.email.split('@');
    const maskedEmail = `${localPart.slice(0, Math.min(3, localPart.length))}***@${domainPart}`;

    return NextResponse.json({
      success: true,
      maskedEmail,
      message: `ระบบได้ส่งลิงก์กำหนดรหัสผ่านใหม่ไปยังอีเมล ${maskedEmail} เรียบร้อยแล้ว กรุณาตรวจสอบกล่องขาเข้า (หรือโฟลเดอร์ Spam) ภายใน 30 นาที`
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error.message || 'ไม่สามารถส่งอีเมลรีเซ็ตรหัสผ่านได้' },
      { status: 500 }
    );
  }
}


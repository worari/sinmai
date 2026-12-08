// app/api/auth/reset-password/route.js
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { enforceRateLimit } from '@/lib/api-auth';
import { hashPassword } from '@/lib/security';
import { verifyPasswordResetToken, consumePasswordResetToken } from '@/lib/mailer';
import { validateCitizenId, validatePhoneNumber, validateEmail } from '@/lib/thai-utils';

export const dynamic = 'force-dynamic';

// ตรวจสอบความถูกต้องของ Token จากลิงก์ในอีเมล
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get('token');
    if (!token) {
      return NextResponse.json({ success: false, valid: false, message: 'ไม่พบ Token' }, { status: 400 });
    }

    await db.ensureReady();
    const check = verifyPasswordResetToken(token);
    if (!check.valid) {
      return NextResponse.json({ success: false, valid: false, message: check.reason }, { status: 400 });
    }

    const user = db.findUserById(check.userId);
    if (!user) {
      return NextResponse.json({ success: false, valid: false, message: 'ไม่พบข้อมูลบัญชีผู้ใช้งาน' }, { status: 404 });
    }

    const fullName = `${user.rank || ''} ${user.firstName || ''} ${user.lastName || ''}`.trim();
    return NextResponse.json({
      success: true,
      valid: true,
      userName: fullName,
      email: user.email,
      expiresAt: check.expiresAt
    });
  } catch (error) {
    return NextResponse.json({ success: false, valid: false, message: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const rate = enforceRateLimit(request, 'auth-reset-password', {
      maxRequests: 5,
      windowMs: 15 * 60 * 1000,
      message: 'มีการพยายามรีเซ็ตรหัสผ่านเกินจำนวนที่กำหนด เพื่อความปลอดภัยกรุณารอ 15 นาที'
    });
    if (rate.response) return rate.response;

    const body = await request.json();
    const { token, citizenId, identifier, email, phone, newPassword } = body || {};

    if (!newPassword || String(newPassword).length < 8 || !/[a-zA-Z]/.test(String(newPassword)) || !/\d/.test(String(newPassword))) {
      return NextResponse.json({
        success: false,
        message: 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 8 ตัวอักษร และประกอบด้วยตัวอักษรภาษาอังกฤษและตัวเลข'
      }, { status: 400 });
    }

    await db.ensureReady();

    // =========================================================================
    // โหมดที่ 1: รีเซ็ตรหัสผ่านผ่าน Token จากลิงก์อีเมล (Gmail SMTP)
    // =========================================================================
    if (token) {
      const check = verifyPasswordResetToken(token);
      if (!check.valid) {
        return NextResponse.json({ success: false, message: check.reason }, { status: 400 });
      }

      const user = db.findUserById(check.userId);
      if (!user) {
        return NextResponse.json({ success: false, message: 'ไม่พบข้อมูลบัญชีผู้ใช้งานในระบบ' }, { status: 404 });
      }

      user.password = hashPassword(String(newPassword).trim());
      user.updatedAt = new Date().toISOString();
      consumePasswordResetToken(token);

      const fullName = `${user.rank || ''} ${user.firstName || ''} ${user.lastName || ''}`.trim();
      const logEntry = db.addActivityLog({
        userId: user.id,
        userName: fullName,
        userRole: user.role || 'UNIT_OFFICER',
        action: 'RESET_PASSWORD_EMAIL',
        actionBadge: 'emerald',
        actionLabel: 'ตั้งรหัสผ่านใหม่ผ่านอีเมล',
        details: `${fullName} ตั้งรหัสผ่านใหม่ผ่านลิงก์อีเมลสำเร็จ`,
        ip: rate.clientInfo?.ip || '127.0.0.1',
        device: rate.clientInfo?.device || 'Web Browser'
      });
      await db.persistUserFast(user, logEntry);
      await db.persistResetTokensFast();

      return NextResponse.json({
        success: true,
        message: 'ตั้งรหัสผ่านใหม่สำเร็จเรียบร้อยแล้ว ท่านสามารถเข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที'
      });
    }

    // =========================================================================
    // โหมดที่ 2: ยืนยันตัวตน 3 ขั้นตอน (เลข ปชช. + อีเมล + เบอร์โทร)
    // =========================================================================
    const targetCitizenId = citizenId || identifier;

    if (!targetCitizenId || !email || !phone) {
      return NextResponse.json({
        success: false,
        message: 'เพื่อความปลอดภัยไซเบอร์ กรุณากรอกเลขประจำตัวประชาชน 13 หลัก อีเมล และเบอร์โทรศัพท์ที่ลงทะเบียนไว้ให้ครบทุกช่อง'
      }, { status: 400 });
    }

    if (!validateCitizenId(targetCitizenId)) {
      return NextResponse.json({
        success: false,
        message: 'เลขประจำตัวประชาชน 13 หลักไม่ถูกต้องตามรูปแบบทางการ (Checksum Error)'
      }, { status: 400 });
    }

    if (!validatePhoneNumber(phone)) {
      return NextResponse.json({
        success: false,
        message: 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0 เช่น 0812345678'
      }, { status: 400 });
    }

    if (!validateEmail(email)) {
      return NextResponse.json({
        success: false,
        message: 'รูปแบบอีเมลไม่ถูกต้อง ต้องมีเครื่องหมาย @ และชื่อโดเมน'
      }, { status: 400 });
    }

    db.resetPassword(targetCitizenId, newPassword, {
      email,
      phone,
      isAdminOverride: false,
      clientInfo: rate.clientInfo
    });
    await db.flush();

    return NextResponse.json({
      success: true,
      message: 'ยืนยันตัวตนและรีเซ็ตรหัสผ่านสำเร็จ ท่านสามารถเข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที'
    });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }
}

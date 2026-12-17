// app/api/users/route.js
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { extractClientInfo } from '@/lib/client-info';
import { requireAuth } from '@/lib/api-auth';
import { validateCitizenId, validatePhoneNumber, validateEmail, validateName } from '@/lib/thai-utils';
import { getMailConfig, sendAdminNewPasswordEmail } from '@/lib/mailer';

function getAdminActor(sessionUser, request) {
  const clientInfo = extractClientInfo(request);
  return {
    id: sessionUser.id,
    name: `${sessionUser.rank || ''} ${sessionUser.firstName} ${sessionUser.lastName}`.trim() || 'ผู้ดูแลระบบ',
    role: sessionUser.role,
    ip: clientInfo.ip,
    device: clientInfo.device
  };
}

// ดึงรายชื่อผู้ใช้งานทั้งหมด พร้อมสถิติสรุป (เฉพาะ ADMIN เท่านั้น)
export async function GET(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    if (searchParams.get('refresh') === '1') {
      await db.ensureReady({ forceRefresh: true });
    }

    const users = db.getAllUsers();
    const summary = db.getUserSummary();
    return NextResponse.json({ success: true, users, summary }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

// แอดมินเพิ่มผู้ใช้งานใหม่โดยตรง
export async function POST(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    const currentAdmin = getAdminActor(auth.user, request);
    const data = await request.json();
    const { citizenId, rank, firstName, lastName, position, unitId, unitName, phone, email, password, role, status } = data;

    if (!citizenId || !firstName || !lastName || !email || !password) {
      return NextResponse.json({ success: false, message: 'กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน' }, { status: 400 });
    }

    if (!validateCitizenId(citizenId)) {
      return NextResponse.json({ success: false, message: 'เลขประจำตัวประชาชน 13 หลักไม่ถูกต้องตามหลักตรวจสอบ (Mod 11)' }, { status: 400 });
    }

    if (!validateName(firstName) || !validateName(lastName)) {
      return NextResponse.json({ success: false, message: 'ชื่อและนามสกุลต้องมีอย่างน้อย 2 ตัวอักษร และไม่มีตัวเลข' }, { status: 400 });
    }

    if (phone && !validatePhoneNumber(phone)) {
      return NextResponse.json({ success: false, message: 'เบอร์โทรศัพท์ติดต่อต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0' }, { status: 400 });
    }

    if (!validateEmail(email)) {
      return NextResponse.json({ success: false, message: 'รูปแบบอีเมลไม่ถูกต้อง ต้องมีเครื่องหมาย @ และชื่อโดเมน' }, { status: 400 });
    }

    const pwd = String(password || '');
    if (pwd.length < 8 || !/[a-zA-Z]/.test(pwd) || !/[0-9]/.test(pwd)) {
      return NextResponse.json(
        { success: false, message: 'รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร และประกอบด้วยตัวอักษรภาษาอังกฤษและตัวเลข' },
        { status: 400 }
      );
    }

    const newUser = db.createUser({
      citizenId,
      rank: rank || 'ร.อ.',
      firstName,
      lastName,
      position: position || 'เจ้าหน้าที่ธุรการ/กำลังพล',
      unitId: unitId || '9th_INF_DIV',
      unitName: unitName || 'กองพลทหารราบที่ 9 (พล.ร.9)',
      phone: phone || '',
      email,
      password,
      role: role || 'UNIT_OFFICER',
      status: status || 'APPROVED',
      isActive: status !== 'SUSPENDED' && status !== 'PENDING',
      ip: currentAdmin.ip,
      device: currentAdmin.device,
      _deferPersist: true
    }, currentAdmin);
    delete newUser._deferPersist;
    await db.persistUserFast(newUser, db._lastActivityLog);

    const { password: _, ...safeUser } = newUser;
    return NextResponse.json({
      success: true,
      message: `เพิ่มผู้ใช้งาน ${safeUser.rank || ''} ${safeUser.firstName} ${safeUser.lastName} เรียบร้อยแล้ว`,
      user: safeUser
    });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }
}

// แอดมินแก้ไขข้อมูลผู้ใช้งาน
export async function PUT(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    const currentAdmin = getAdminActor(auth.user, request);
    const { userId, adminUser: _ignored, sendPasswordEmail, ...updateData } = await request.json();
    if (!userId) {
      return NextResponse.json({ success: false, message: 'ต้องระบุ userId' }, { status: 400 });
    }

    if (updateData.citizenId && !validateCitizenId(updateData.citizenId)) {
      return NextResponse.json({ success: false, message: 'เลขประจำตัวประชาชน 13 หลักไม่ถูกต้องตามหลักตรวจสอบ (Mod 11)' }, { status: 400 });
    }

    if (updateData.firstName && !validateName(updateData.firstName)) {
      return NextResponse.json({ success: false, message: 'ชื่อต้องมีอย่างน้อย 2 ตัวอักษร และไม่มีตัวเลข' }, { status: 400 });
    }

    if (updateData.lastName && !validateName(updateData.lastName)) {
      return NextResponse.json({ success: false, message: 'นามสกุลต้องมีอย่างน้อย 2 ตัวอักษร และไม่มีตัวเลข' }, { status: 400 });
    }

    const cleanPhone = updateData.phone ? String(updateData.phone).replace(/\D/g, '') : '';
    if (cleanPhone && !/^0\d{8,9}$/.test(cleanPhone)) {
      return NextResponse.json({ success: false, message: 'เบอร์โทรศัพท์ติดต่อต้องเป็นตัวเลข 9-10 หลัก ขึ้นต้นด้วย 0' }, { status: 400 });
    }
    if (updateData.phone !== undefined) {
      updateData.phone = cleanPhone;
    }

    if (updateData.email && !validateEmail(updateData.email)) {
      return NextResponse.json({ success: false, message: 'รูปแบบอีเมลไม่ถูกต้อง ต้องมีเครื่องหมาย @ และชื่อโดเมน' }, { status: 400 });
    }

    // ตรวจสอบเงื่อนไขความปลอดภัยของรหัสผ่านใหม่ (หากมีการเปลี่ยนรหัสผ่าน)
    if (updateData.password !== undefined && updateData.password !== null) {
      const pwd = String(updateData.password).trim();
      if (!pwd) {
        delete updateData.password; // เว้นว่าง = ไม่เปลี่ยนรหัสผ่าน คงรหัสผ่านเดิมของบัญชีไว้
      } else {
        if (pwd.length < 8 || !/[a-zA-Z]/.test(pwd) || !/\d/.test(pwd)) {
          return NextResponse.json({
            success: false,
            message: 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 8 ตัวอักษร และประกอบด้วยตัวอักษรภาษาอังกฤษและตัวเลข'
          }, { status: 400 });
        }
        updateData.password = pwd;
      }
    }

    const plainNewPassword = updateData.password ? String(updateData.password) : null;
    const updated = db.updateUser(userId, { ...updateData, _deferPersist: true }, currentAdmin);
    await db.persistUserFast(updated, db._lastActivityLog);
    const { password: _, ...safeUser } = updated;

    let emailNote = '';
    if (sendPasswordEmail && plainNewPassword && safeUser.email && validateEmail(safeUser.email)) {
      try {
        const cfg = getMailConfig();
        const originHeader = request.headers.get('origin') || '';
        const baseUrl = (cfg.appUrl || originHeader || 'https://sinmai.rta.mi.th').replace(/\/+$/, '');
        const fullName = `${safeUser.rank || ''} ${safeUser.firstName || ''} ${safeUser.lastName || ''}`.trim();
        await sendAdminNewPasswordEmail({
          to: safeUser.email,
          userName: fullName,
          newPassword: plainNewPassword,
          loginUrl: `${baseUrl}/login`,
          adminName: currentAdmin.name
        });
        emailNote = ` และส่งรหัสผ่านใหม่ไปยังอีเมล ${safeUser.email} แล้ว`;
      } catch (mailErr) {
        emailNote = ` (หมายเหตุ: ส่งอีเมลไม่สำเร็จ - ${mailErr.message})`;
      }
    }

    return NextResponse.json({
      success: true,
      message: `บันทึกการแก้ไขข้อมูล ${safeUser.rank || ''} ${safeUser.firstName} ${safeUser.lastName} เรียบร้อยแล้ว${emailNote}`,
      user: safeUser
    });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }
}

// ปรับสถานะ / บทบาท / อนุมัติ / ปฏิเสธ ผู้ใช้งาน
export async function PATCH(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    const currentAdmin = getAdminActor(auth.user, request);
    const { userId, action, newRole, reason } = await request.json();

    if (!userId) {
      return NextResponse.json({ success: false, message: 'ต้องระบุ userId' }, { status: 400 });
    }

    if (action === 'APPROVE') {
      const user = db.approveUser(userId, { role: newRole, adminUser: currentAdmin, deferPersist: true });
      await db.persistUserFast(user, db._lastActivityLog);
      const { password: _, ...safeUser } = user;
      return NextResponse.json({
        success: true,
        message: `อนุมัติบัญชี ${safeUser.rank || ''} ${safeUser.firstName} ${safeUser.lastName} เรียบร้อยแล้ว (บทบาท: ${safeUser.role})`,
        user: safeUser
      });
    }

    if (action === 'REJECT') {
      const user = db.rejectUser(userId, { reason, adminUser: currentAdmin, deferPersist: true });
      await db.persistUserFast(user, db._lastActivityLog);
      const { password: _, ...safeUser } = user;
      return NextResponse.json({
        success: true,
        message: `ปฏิเสธคำขอลงทะเบียนของ ${safeUser.rank || ''} ${safeUser.firstName} ${safeUser.lastName} เรียบร้อยแล้ว`,
        user: safeUser
      });
    }

    if (action === 'CHANGE_ROLE') {
      const user = db.updateUserRole(userId, newRole, currentAdmin, { deferPersist: true });
      await db.persistUserFast(user, db._lastActivityLog);
      const { password: _, ...safeUser } = user;
      return NextResponse.json({
        success: true,
        message: `ปรับบทบาท ${safeUser.rank || ''} ${safeUser.firstName} เป็น "${newRole}" เรียบร้อย`,
        user: safeUser
      });
    }

    if (action === 'TOGGLE_ACTIVE') {
      const user = db.toggleUserActive(userId, currentAdmin, { deferPersist: true });
      await db.persistUserFast(user, db._lastActivityLog);
      const { password: _, ...safeUser } = user;
      const statusText = safeUser.isActive ? 'เปิดใช้งาน' : 'ระงับการใช้งาน';
      return NextResponse.json({
        success: true,
        message: `${statusText}บัญชี ${safeUser.rank || ''} ${safeUser.firstName} ${safeUser.lastName} เรียบร้อยแล้ว`,
        user: safeUser
      });
    }

    return NextResponse.json({ success: false, message: 'Invalid action' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

// แอดมินลบผู้ใช้งาน
export async function DELETE(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    const currentAdmin = getAdminActor(auth.user, request);
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    if (!userId) {
      return NextResponse.json({ success: false, message: 'ต้องระบุ userId ที่ต้องการลบ' }, { status: 400 });
    }

    db.deleteUser(userId, currentAdmin, { deferPersist: true });
    await db.deleteUserFast(userId, db._lastActivityLog);
    return NextResponse.json({ success: true, message: 'ลบข้อมูลผู้ใช้งานออกจากระบบเรียบร้อยแล้ว' });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

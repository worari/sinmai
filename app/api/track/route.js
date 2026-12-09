// app/api/track/route.js
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { calculateSlaStatus, validateCitizenId, normalizeBirthDateToIso } from '@/lib/thai-utils';
import { CLAIM_STATUS } from '@/lib/constants';
import { enforceRateLimit } from '@/lib/api-auth';
import { checkRateLimit } from '@/lib/security';

export const dynamic = 'force-dynamic';

const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0'
};

// Allowlist เหตุการณ์ที่อนุญาตให้แสดงใน Timeline สาธารณะ (ป้องกันรั่วไหลคอมเมนต์ภายใน/ชื่อไฟล์/ข้อมูลส่วนบุคคล)
const PUBLIC_TIMELINE_LABELS = {
  SUBMIT_CLAIM: { title: 'ยื่นเสนอเรื่องเข้าระบบ', desc: 'หน่วยต้นสังกัดส่งคำร้องขอรับสิทธิเงินค่าสินไหมทดแทนเข้าสู่ระบบ' },
  SUBMITTED: { title: 'ยื่นเสนอเรื่องเข้าระบบ', desc: 'หน่วยต้นสังกัดส่งคำร้องขอรับสิทธิเงินค่าสินไหมทดแทนเข้าสู่ระบบ' },
  UNDER_REVIEW: { title: 'กสพ.กพ.ทบ. รับเรื่องตรวจเอกสาร', desc: 'เจ้าหน้าที่กองสิทธิกำลังพล กรมกำลังพลทหารบก อยู่ระหว่างตรวจสอบความครบถ้วนของเอกสาร' },
  REJECTED_BY_KSP: { title: 'ส่งกลับหน่วยต้นสังกัดแก้ไขเอกสาร', desc: 'อยู่ระหว่างให้หน่วยต้นสังกัดปรับปรุงหรือส่งเอกสารเพิ่มเติม' },
  PENDING_APPROVAL: { title: 'เสนอเรื่องนำเรียน จก.กพ.ทบ. อนุมัติ', desc: 'ตรวจเอกสารครบถ้วนแล้ว อยู่ระหว่างเสนอผู้บังคับบัญชาพิจารณาอนุมัติ' },
  APPROVED: { title: 'จก.กพ.ทบ. อนุมัติสิทธิแล้ว', desc: 'ผู้บังคับบัญชาลงนามอนุมัติและส่งต่อเรื่องไปยังบริษัทประกันภัย' },
  INSURANCE_PROCESSING: { title: 'บริษัทประกันภัยรับเรื่องดำเนินการ', desc: 'ตัวแทนบริษัทประกันภัยอยู่ระหว่างตรวจสอบและเตรียมโอนเงินสินไหมให้ทายาท' },
  DOC_REQUESTED: { title: 'บริษัทประกันภัยขอเอกสารเพิ่มเติม', desc: 'อยู่ระหว่างประสานหน่วยต้นสังกัดจัดส่งเอกสารเพิ่มเติมตามที่บริษัทประกันภัยร้องขอ' },
  PAID: { title: 'โอนเงินสินไหมทดแทนเรียบร้อยแล้ว', desc: 'บริษัทประกันภัยดำเนินการโอนเงินค่าสินไหมทดแทนเข้าบัญชีทายาทผู้มีสิทธิเรียบร้อยแล้ว' },
  SK_NOTIFIED: { title: 'สก.ทบ. รับทราบยอดและปิดเคสสมบูรณ์', desc: 'กรมสวัสดิการทหารบกรับทราบการจ่ายเงินสินไหมและปิดการดำเนินงานเรียบร้อยแล้ว' }
};

function sanitizePublicTimeline(timeline = []) {
  if (!Array.isArray(timeline)) return [];
  const items = [];
  for (const t of timeline) {
    if (!t || !t.action) continue;
    const act = String(t.action);
    if (PUBLIC_TIMELINE_LABELS[act]) {
      items.push({
        action: act,
        actionLabel: PUBLIC_TIMELINE_LABELS[act].title,
        timestamp: t.timestamp || null,
        remark: PUBLIC_TIMELINE_LABELS[act].desc
      });
    } else if (act.startsWith('UPLOAD_DOC')) {
      items.push({
        action: 'UPLOAD_DOC',
        actionLabel: 'อัปเดตเอกสารประกอบคำร้อง',
        timestamp: t.timestamp || null,
        remark: 'หน่วยต้นสังกัดได้แนบหรืออัปเดตเอกสารประกอบคำร้องในระบบ'
      });
    }
  }
  return items;
}

function buildPublicPaymentSummary(claim) {
  const pd = claim.paymentDetails || claim.transferDetails || null;
  const isPaid = Boolean(claim.paidAt || claim.status === 'PAID' || claim.status === 'SK_NOTIFIED');
  if (!isPaid && !pd) return null;

  const transfers = Array.isArray(pd?.transfers) ? pd.transfers : [];
  const totalHeirs = transfers.length > 0 ? transfers.length : (Array.isArray(claim.heirs) && claim.heirs.length > 0 ? claim.heirs.length : 1);
  const totalAmount = Number(pd?.totalAmount || claim.compensationAmount || 0);
  const bankNames = Array.from(
    new Set(
      (transfers.length > 0 ? transfers.map((t) => t?.bank) : [pd?.bank])
        .filter((b) => typeof b === 'string' && b.trim().length > 0)
    )
  );

  return {
    isPaid,
    paidAt: claim.paidAt || pd?.transferredAt || null,
    transferDate: pd?.transferDate || null,
    totalHeirs,
    paidHeirsCount: isPaid ? totalHeirs : 0,
    totalAmount,
    bankNames
  };
}

export async function POST(request) {
  try {
    const rate = enforceRateLimit(request, 'public-track', {
      maxRequests: 15,
      windowMs: 5 * 60 * 1000,
      message: 'มีการค้นหาข้อมูลบ่อยเกินไป เพื่อคุ้มครองข้อมูลส่วนบุคคล กรุณารอสักครู่แล้วลองใหม่'
    });
    if (rate.response) return rate.response;

    const body = await request.json().catch(() => null);
    const citizenId = body?.citizenId;
    const birthDate = body?.birthDate;

    if (typeof citizenId !== 'string' || typeof birthDate !== 'string' || !citizenId.trim() || !birthDate.trim()) {
      return NextResponse.json(
        {
          success: false,
          message: 'กรุณากรอกเลขประจำตัวประชาชน (13 หลัก) และวัน/เดือน/ปีเกิดให้ครบถ้วน'
        },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    if (!validateCitizenId(citizenId)) {
      return NextResponse.json(
        {
          success: false,
          message: 'เลขประจำตัวประชาชน 13 หลักไม่ถูกต้องตามรูปแบบทางการ (Checksum Error)'
        },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    if (!normalizeBirthDateToIso(birthDate)) {
      return NextResponse.json(
        {
          success: false,
          message: 'รูปแบบวัน/เดือน/ปีเกิดไม่ถูกต้อง กรุณาเลือกจากปฏิทินหรือกรอกเป็น วัน/เดือน/ปี'
        },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // Rate Limit ระดับเลขบัตรประชาชน (กันสุ่มวันเกิดแม้เปลี่ยน IP)
    const cleanId = citizenId.replace(/\D/g, '');
    const cidLimit = checkRateLimit(`public-track-cid:${cleanId}`, {
      maxRequests: 10,
      windowMs: 15 * 60 * 1000
    });
    if (!cidLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: 'มีการตรวจสอบเลขประจำตัวประชาชนนี้บ่อยเกินกำหนด กรุณารอสักครู่แล้วลองใหม่อีกครั้ง'
        },
        { status: 429, headers: NO_CACHE_HEADERS }
      );
    }

    await db.ensureReady();
    const matched = db.trackClaimByCitizenIdAndBirthDate(citizenId, birthDate);
    if (!matched || !matched.claim) {
      return NextResponse.json(
        {
          success: false,
          message: 'ไม่พบข้อมูลคำร้องขอรับสิทธิเงินสินไหมทดแทนที่ตรงกับเลขประจำตัวประชาชนและวันเกิดที่ระบุ'
        },
        { status: 404, headers: NO_CACHE_HEADERS }
      );
    }

    const { claim, otherClaimsCount } = matched;
    const isCompleted = claim.status === 'PAID' || claim.status === 'SK_NOTIFIED';
    const slaEndDate = claim.paidAt || (isCompleted ? claim.updatedAt : null);
    const sla = calculateSlaStatus(claim.submittedAt || claim.createdAt, claim.slaTargetDays || 30, slaEndDate);
    const statusInfo = CLAIM_STATUS[claim.status] || { step: 1, label: claim.status, badge: 'blue' };
    const casualtyName = [claim.casualtyRank, claim.casualtyFirstName, claim.casualtyLastName]
      .map((s) => String(s || '').trim())
      .filter(Boolean)
      .join(' ');

    return NextResponse.json(
      {
        success: true,
        claim: {
          id: claim.id,
          trackingCode: claim.trackingCode,
          casualtyName: casualtyName || '-',
          unitName: claim.unitName || '-',
          claimType: claim.claimType,
          compensationAmount: Number(claim.compensationAmount || 0),
          lossType: claim.lossType,
          status: claim.status,
          statusBadge: statusInfo.badge || 'blue',
          currentStep: statusInfo.step ?? 1,
          statusLabel: statusInfo.label || claim.status,
          createdAt: claim.createdAt,
          submittedAt: claim.submittedAt || claim.createdAt,
          totalSlaDays: sla.totalSlaDays,
          daysElapsed: sla.daysElapsed,
          daysRemaining: sla.daysRemaining,
          slaStatus: sla.status,
          slaLabel: sla.label,
          timeline: sanitizePublicTimeline(claim.timeline),
          paidAt: claim.paidAt || null,
          paymentSummary: buildPublicPaymentSummary(claim),
          otherClaimsCount
        }
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (error) {
    console.error('Public track API error:', error);
    return NextResponse.json(
      { success: false, message: 'เกิดข้อผิดพลาดในการตรวจสอบข้อมูล กรุณาลองใหม่อีกครั้ง' },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

// app/api/claims/[id]/route.js
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { validateCitizenId, validateAttachmentFile, validateName, validateDateNotFuture } from '@/lib/thai-utils';
import { requireAuth } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

const ALLOWED_PATCH_STATUSES = new Set([
  'SUBMITTED',
  'UNDER_REVIEW',
  'REJECTED_BY_KSP',
  'PENDING_APPROVAL',
  'APPROVED',
  'INSURANCE_PROCESSING',
  'DOC_REQUESTED',
  'PAID',
  'SK_NOTIFIED'
]);

const ALLOWED_EXTRA_FIELDS = new Set([
  'approvalDocument',
  'paymentDetails',
  'transferDetails',
  'rejectedReason',
  'docRequestReason',
  'approvedAt',
  'paidAt',
  'skNotifiedAt',
  'insuranceNote',
  'commanderNote'
]);

export async function GET(request, { params }) {
  try {
    const auth = await requireAuth(request, db);
    if (auth.response) return auth.response;
    const user = auth.user;

    const { id } = params;
    const { searchParams } = new URL(request.url);
    const includeFiles = searchParams.get('includeFiles') === '1';

    const claim = db.getClaimById(id, user);
    if (!claim) {
      return NextResponse.json({ success: false, message: 'ไม่พบข้อมูลคำร้อง' }, { status: 404 });
    }

    // โหมดปกติ: ตัด Base64 fileData ออกจาก documents เพื่อให้หน้า /claims/[id] เปิดได้ทันที (<50ms)
    // แล้วให้ปุ่มพรีวิว (ดวงตา) ดึงไฟล์จริงรายข้อแบบ On-Demand ผ่าน /api/claims/[id]/document?docIndex=N
    if (!includeFiles) {
      const summary = db.toClaimSummary(claim);
      return NextResponse.json(
        {
          success: true,
          claim: {
            ...summary,
            paymentDetails: claim.paymentDetails,
            timeline: claim.timeline || []
          }
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json({ success: true, claim }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 403 });
  }
}

export async function PUT(request, { params }) {
  try {
    const auth = await requireAuth(request, db, { roles: ['UNIT_OFFICER', 'ADMIN', 'KSP_OFFICER'] });
    if (auth.response) return auth.response;
    const user = auth.user;

    const { id } = params;
    const body = await request.json();
    const { claimData, submitNow } = body;

    // ตรวจสอบความปลอดภัยของไฟล์แนบทั้งหมด
    const docs = Array.isArray(claimData.documents) ? claimData.documents : [];
    for (const doc of docs) {
      if (doc.uploaded && doc.fileName) {
        const val = validateAttachmentFile({ name: doc.fileName, size: doc.fileSize });
        if (!val.valid) {
          return NextResponse.json({
            success: false,
            message: `ข้อผิดพลาดในเอกสารข้อที่ ${doc.index}: ${val.error}`
          }, { status: 400 });
        }
      }
    }

    const compensationAmount = claimData.claimType === 'HIGH_RISK' ? 300000 : 60000;
    const isAccident = claimData.incidentType === 'ACCIDENT';
    const specificCause = (
      claimData.lossSpecificCause || 
      (claimData.lossType === 'DECEASED' ? claimData.deathCertificateCause : claimData.disabledOrganDetail) || 
      claimData.deathCertificateCause || 
      claimData.disabledOrganDetail || 
      ''
    ).trim();

    if (submitNow) {
      // ตรวจสอบความถูกต้องครบถ้วนเมื่อส่งเรื่องเสนอจริง (Official Submission)
      if (!claimData.casualtyFirstName || !claimData.casualtyLastName) {
        return NextResponse.json({ success: false, message: 'กรุณากรอกชื่อและนามสกุลของผู้สูญเสีย' }, { status: 400 });
      }

      if (!validateName(claimData.casualtyFirstName) || !validateName(claimData.casualtyLastName)) {
        return NextResponse.json({ 
          success: false, 
          message: 'ชื่อและนามสกุลของผู้สูญเสียต้องมีอย่างน้อย 2 ตัวอักษร และต้องไม่มีตัวเลขหรือสัญลักษณ์พิเศษ' 
        }, { status: 400 });
      }

      if (!validateCitizenId(claimData.casualtyCitizenId)) {
        return NextResponse.json({ 
          success: false, 
          message: 'เลขประจำตัวประชาชนของผู้สูญเสียไม่ถูกต้องตามรูปแบบทางการ (Checksum Error)' 
        }, { status: 400 });
      }

      // ตรวจสอบความถูกต้องของวันที่ (ไม่เกินวันปัจจุบัน และลำดับวันต้องถูกต้อง)
      if (claimData.casualtyBirthDate && !validateDateNotFuture(claimData.casualtyBirthDate)) {
        return NextResponse.json({ success: false, message: 'วัน/เดือน/ปีเกิดของผู้สูญเสียต้องไม่อยู่ในอนาคต' }, { status: 400 });
      }

      if (claimData.lossDate && !validateDateNotFuture(claimData.lossDate)) {
        return NextResponse.json({ success: false, message: 'วันที่เกิดเหตุ/สูญเสีย ต้องไม่อยู่ในอนาคต' }, { status: 400 });
      }

      if (claimData.casualtyBirthDate && claimData.lossDate && claimData.lossDate < claimData.casualtyBirthDate) {
        return NextResponse.json({ success: false, message: 'วันที่เกิดเหตุ/สูญเสีย ต้องอยู่หลังจากวัน/เดือน/ปีเกิดของผู้สูญเสีย' }, { status: 400 });
      }

      if (claimData.reportDate && !validateDateNotFuture(claimData.reportDate)) {
        return NextResponse.json({ success: false, message: 'วันที่รายงานต้องไม่อยู่ในอนาคต' }, { status: 400 });
      }

      if (claimData.lossDate && claimData.reportDate && claimData.reportDate < claimData.lossDate) {
        return NextResponse.json({ success: false, message: 'วันที่รายงานต้องเป็นวันเดียวกันหรือหลังจากวันที่เกิดเหตุ/สูญเสีย' }, { status: 400 });
      }

      if (!claimData.causeOfLoss || String(claimData.causeOfLoss).trim().length < 10) {
        return NextResponse.json({ success: false, message: 'กรุณาระบุรายละเอียดและพฤติการณ์เหตุการณ์ตาม กพ.4 อย่างน้อย 10 ตัวอักษร' }, { status: 400 });
      }

      // ตรวจสอบเอกสารข้อที่ 1 (รายงาน กพ.4)
      const doc1 = docs.find((d) => d.index === 1);
      if (!doc1 || !doc1.uploaded) {
        return NextResponse.json({ success: false, message: 'บังคับต้องแนบเอกสารข้อที่ 1 (รายงาน กพ.4)' }, { status: 400 });
      }

      if (claimData.lossType === 'DECEASED') {
        const doc2 = docs.find((d) => d.index === 2);
        if (!doc2 || !doc2.uploaded) {
          return NextResponse.json({ success: false, message: 'กรณีผู้เสียชีวิต บังคับต้องแนบเอกสารข้อที่ 2 (ใบมรณบัตร)' }, { status: 400 });
        }
        if (!specificCause) {
          return NextResponse.json({ success: false, message: 'กรณีผู้เสียชีวิต กรุณาระบุสาเหตุการเสียชีวิต (ตามใบมรณบัตร)' }, { status: 400 });
        }
      } else if (claimData.lossType === 'DISABLED') {
        const doc7 = docs.find((d) => d.index === 7);
        if (!doc7 || !doc7.uploaded) {
          return NextResponse.json({ success: false, message: 'กรณีพิการทุพพลภาพ บังคับต้องแนบเอกสารข้อที่ 7 (คำสั่งปลดฯ)' }, { status: 400 });
        }
        if (!specificCause) {
          return NextResponse.json({ success: false, message: 'กรณีพิการทุพพลภาพ กรุณาระบุสาเหตุการสูญเสีย / อวัยวะที่สูญเสีย' }, { status: 400 });
        }
      }

      if (claimData.claimType === 'HIGH_RISK') {
        const doc10 = docs.find((d) => d.index === 10);
        if (!doc10 || !doc10.uploaded) {
          return NextResponse.json({
            success: false,
            message: 'กรณีปฏิบัติหน้าที่สำคัญ (รับเงิน 300,000 บาท) บังคับต้องแนบเอกสารข้อที่ 10 (รูปถ่ายขนาด 4x6 นิ้ว)'
          }, { status: 400 });
        }
      }

      const updatedClaim = db.updateDraftClaim(id, {
        ...claimData,
        incidentType: claimData.incidentType || 'ILLNESS',
        isDriver: isAccident ? (claimData.isDriver || 'YES') : null,
        alcoholTestResult: isAccident ? (claimData.alcoholTestResult || 'NOT_EXCEEDED') : null,
        lossSpecificCause: specificCause,
        deathCertificateCause: claimData.lossType === 'DECEASED' ? specificCause : (claimData.deathCertificateCause || ''),
        disabledOrganDetail: claimData.lossType === 'DISABLED' ? specificCause : '',
        compensationAmount
      }, user, true, { deferPersist: true });
      await db.persistClaimFast(updatedClaim);

      return NextResponse.json({
        success: true,
        message: 'ส่งเรื่องเสนอขอรับสิทธิเงินค่าสินไหมทดแทนให้ กสพ.กพ.ทบ. ตรวจสอบเรียบร้อยแล้ว',
        claim: db.toClaimSummary(updatedClaim)
      });
    } else {
      // บันทึกแก้ไขแบบร่างต่อ (Save Draft updates)
      const updatedClaim = db.updateDraftClaim(id, {
        ...claimData,
        incidentType: claimData.incidentType || 'ILLNESS',
        isDriver: isAccident ? (claimData.isDriver || 'YES') : null,
        alcoholTestResult: isAccident ? (claimData.alcoholTestResult || 'NOT_EXCEEDED') : null,
        lossSpecificCause: specificCause,
        deathCertificateCause: claimData.lossType === 'DECEASED' ? specificCause : (claimData.deathCertificateCause || ''),
        disabledOrganDetail: claimData.lossType === 'DISABLED' ? specificCause : '',
        compensationAmount
      }, user, false, { deferPersist: true });
      await db.persistClaimFast(updatedClaim);

      const stillDraft = updatedClaim.status === 'DRAFT';
      return NextResponse.json({
        success: true,
        message: stillDraft
          ? 'บันทึกการแก้ไขแบบร่างคำร้องเรียบร้อยแล้ว (สามารถกลับมาแก้ไขและแนบเอกสารเพิ่มได้อีก)'
          : 'บันทึกการแก้ไขข้อมูลคำร้องเรียบร้อยแล้ว',
        claim: db.toClaimSummary(updatedClaim),
        isDraft: stillDraft
      });
    }
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  try {
    const auth = await requireAuth(request, db);
    if (auth.response) return auth.response;
    const user = auth.user;

    const { id } = params;
    const body = await request.json().catch(() => null);
    if (!body || !body.newStatus) {
      return NextResponse.json({ success: false, message: 'กรุณาระบุสถานะใหม่ (newStatus)' }, { status: 400 });
    }
    const { newStatus, remark, extraData } = body;

    if (!ALLOWED_PATCH_STATUSES.has(newStatus)) {
      return NextResponse.json({ success: false, message: 'สถานะคำร้องไม่ถูกต้อง' }, { status: 400 });
    }

    // Role-based workflow validation (strict allowlist)
    if (newStatus === 'SUBMITTED') {
      if (!['UNIT_OFFICER', 'KSP_OFFICER', 'ADMIN'].includes(user.role)) {
        return NextResponse.json({ success: false, message: 'ไม่มีสิทธิ์ยื่นส่งคำร้องในขั้นตอนนี้' }, { status: 403 });
      }
    } else if (newStatus === 'UNDER_REVIEW' || newStatus === 'PENDING_APPROVAL') {
      if (!['KSP_OFFICER', 'ADMIN'].includes(user.role)) {
        return NextResponse.json({ success: false, message: 'เฉพาะเจ้าหน้าที่ กพ.ทบ.(กสพ.ฯ) เท่านั้นที่ดำเนินการขั้นตอนนี้ได้' }, { status: 403 });
      }
    } else if (newStatus === 'REJECTED_BY_KSP') {
      if (!['KSP_OFFICER', 'COMMANDER', 'ADMIN'].includes(user.role)) {
        return NextResponse.json({ success: false, message: 'เฉพาะเจ้าหน้าที่ กสพ.ฯ หรือผู้บังคับบัญชา (จก.กพ.ทบ.) เท่านั้นที่ส่งกลับแก้ไข/ทบทวนได้' }, { status: 403 });
      }
    } else if (newStatus === 'APPROVED') {
      if (!['COMMANDER', 'ADMIN'].includes(user.role)) {
        return NextResponse.json({ success: false, message: 'เฉพาะผู้บังคับบัญชา (จก.กพ.ทบ.) เท่านั้นที่สามารถอนุมัติได้' }, { status: 403 });
      }
    } else if (newStatus === 'INSURANCE_PROCESSING' || newStatus === 'PAID' || newStatus === 'DOC_REQUESTED') {
      if (!['INSURANCE_REP', 'ADMIN'].includes(user.role)) {
        return NextResponse.json({ success: false, message: 'เฉพาะตัวแทนบริษัทประกันภัยเท่านั้นที่สามารถดำเนินการขั้นตอนนี้ได้' }, { status: 403 });
      }
    } else if (newStatus === 'SK_NOTIFIED') {
      if (!['SK_OFFICER', 'ADMIN'].includes(user.role)) {
        return NextResponse.json({ success: false, message: 'เฉพาะเจ้าหน้าที่ สก.ทบ. เท่านั้นที่บันทึกรับทราบได้' }, { status: 403 });
      }
    }

    // ป้องกัน Mass Assignment: คัดเฉพาะฟิลด์ที่อนุญาตใน extraData
    let safeExtraData = undefined;
    if (extraData && typeof extraData === 'object' && !Array.isArray(extraData)) {
      safeExtraData = {};
      for (const [k, v] of Object.entries(extraData)) {
        if (ALLOWED_EXTRA_FIELDS.has(k)) {
          safeExtraData[k] = v;
        }
      }
    }

    const updatedClaim = db.updateClaimStatus(id, newStatus, user, remark, safeExtraData, { deferPersist: true });
    await db.persistClaimFast(updatedClaim);
    const summary = db.toClaimSummary(updatedClaim);
    return NextResponse.json(
      {
        success: true,
        claim: {
          ...summary,
          paymentDetails: updatedClaim.paymentDetails,
          timeline: updatedClaim.timeline || []
        }
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  try {
    const auth = await requireAuth(request, db, { roles: ['UNIT_OFFICER', 'ADMIN'] });
    if (auth.response) return auth.response;
    const user = auth.user;

    const { id } = params;
    const result = db.deleteClaim(id, user);
    await db.deleteClaimFast(id);
    return NextResponse.json(
      {
        success: true,
        message: `ลบคำร้อง ${result.deletedClaim.trackingCode} เรียบร้อยแล้ว`,
        deletedId: result.deletedClaim.id,
        trackingCode: result.deletedClaim.trackingCode
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }
}

// app/death-claim-form/page.js - ระบบจัดทำหนังสือเรียกร้องค่าสินไหมมรณกรรม (ปช.11 หน้า 1/2 และ 2/2) พร้อมสั่งพิมพ์ A4
'use client';

import { useState, useEffect } from 'react';
import {
  FileCheck2,
  Printer,
  RotateCcw,
  User,
  HeartPulse,
  AlertTriangle,
  Users,
  CreditCard,
  ShieldCheck,
  Building2
} from 'lucide-react';
import { THAI_BANKS } from '@/lib/thai-utils';

const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

function formatThaiShortDate(isoDate) {
  if (!isoDate) return '';
  const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(isoDate);
  const yr = Number(m[1]) + 543;
  const mo = THAI_MONTHS[Number(m[2]) - 1] || m[2];
  const day = Number(m[3]);
  return `${day} ${mo} ${yr}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getInitialForm() {
  const todayIso = new Date().toISOString().split('T')[0];
  return {
    // ส่วนเจ้าหน้าที่รับเรื่อง (ขวาบนหน้า 1)
    branch: '',
    receiverName: '',
    receivedDate: '',

    // ข้อมูลผู้เอาประกันภัย
    insuredName: '',
    insuredAge: '',
    insuredCitizenId: '',
    deathDate: '',
    deathTime: '',
    deathPlaceType: 'HOSPITAL', // HOME | HOSPITAL | INCIDENT_SCENE
    thaiLifePolicies: '',
    otherCompanyPolicies: '',

    // ประเภทการเสียชีวิต
    deathCategory: 'NATURAL', // NATURAL | UNNATURAL

    // กรณีมรณกรรมตามธรรมชาติ
    naturalDisease: '',
    illnessDetail: '',
    illnessDuration: '',
    hospitalsTreated: '',

    // กรณีมรณกรรมผิดธรรมชาติ
    unnaturalType: 'ACCIDENT', // ACCIDENT | HOMICIDE | SUICIDE | OTHER
    incidentDate: '',
    incidentTime: '',
    incidentCause: '',
    incidentPlace: '',
    incidentDetail: '',
    policeReported: 'NO', // NO | YES
    policeStation: '',

    // สถานที่ทำหนังสือ & ผู้เรียกร้อง (ท้ายหน้า 1)
    madeAtType: 'ADDRESS', // THAILIFE | ADDRESS
    madeAtBranch: '',
    madeHouseNo: '',
    madeMoo: '',
    madeRoad: '',
    madeSubdistrict: '',
    madeDistrict: '',
    madeProvince: '',
    claimantSignDate: todayIso,

    // ส่วนที่ 2 คำรับรองของผู้ให้บริการ
    agentCheckedDate: '',
    agentName: '',
    agentCode: '',
    agentMobile: '',
    supervisorName: '',
    supervisorMobile: '',

    // หน้า 2/2: ข้อมูลผู้รับประโยชน์
    beneficiaryName: '',
    beneficiaryAge: '',
    beneficiaryCitizenId: '',
    beneficiaryOccupation: '',
    beneficiaryPhone: '',
    benHouseNo: '',
    benMoo: '',
    benRoad: '',
    benSubdistrict: '',
    benDistrict: '',
    benProvince: '',
    benPostcode: '',

    // การรับเงิน
    paymentMethod: 'TRANSFER', // TRANSFER | CHEQUE_MAIL | CHEQUE_AGENT | BRANCH_PICKUP
    bankName: '',
    bankAccountName: '',
    bankAccountNo: '',
    pickupBranch: '',
    smsNotify: true,
    smsMobile: '',

    // พยาน & ผู้ให้ความยินยอมหน้า 2
    consentSignerName: '',
    consentRole: '', // '' | PARENT | GUARDIAN
    witness1Name: '',
    witness2Name: ''
  };
}

export default function DeathClaimFormPage() {
  const [form, setForm] = useState(getInitialForm);
  const [previewPage, setPreviewPage] = useState(1); // 1 | 2

  useEffect(() => {
    try {
      const saved = localStorage.getItem('rta_user');
      if (saved) {
        const u = JSON.parse(saved);
        if (u?.unitName) {
          setForm((prev) => ({
            ...prev,
            madeAtBranch: prev.madeAtBranch || u.unitName
          }));
        }
      }
    } catch {}
  }, []);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const setDigitsField = (key, rawValue, maxLen) => {
    const clean = String(rawValue ?? '').replace(/\D/g, '').slice(0, maxLen);
    setForm((prev) => ({ ...prev, [key]: clean }));
  };

  const UNNATURAL_TYPE_LABELS = {
    ACCIDENT: 'อุบัติเหตุ',
    HOMICIDE: 'ถูกฆาตกรรม',
    SUICIDE: 'ฆ่าตัวตาย',
    OTHER: 'อื่นๆ'
  };

  const handleReset = () => {
    if (!confirm('ยืนยันการล้างข้อมูลในแบบฟอร์ม ปช.11 ทั้งหมดหรือไม่?')) return;
    setForm(getInitialForm());
  };

  // สั่งพิมพ์เอกสาร ปช.11 ขนาด A4 จำนวน 2 แผ่น (หน้า 1/2 และ หน้า 2/2) ด้วยฟอนต์ TH Sarabun New
  const handlePrintA4 = () => {
    const e = (v) => escapeHtml(String(v ?? '').trim());
    const fDot = (val, flex = 1, align = 'left') =>
      `<span class="dot" style="flex:${flex} 1 0;text-align:${align};">${e(val) || '&nbsp;'}</span>`;
    const radio = (checked) =>
      `<span class="radio-mark">${checked ? '&#9673;' : '&#9711;'}</span>`;
    const box = (checked) =>
      `<span class="box-mark">${checked ? '&#9745;' : '&#9744;'}</span>`;

    const isNatural = form.deathCategory === 'NATURAL';
    const isUnnatural = form.deathCategory === 'UNNATURAL';
    const claimantDisplayName = form.beneficiaryName || '';
    const claimantDisplayPhone = form.beneficiaryPhone || '';

    const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>หนังสือเรียกร้องค่าสินไหมมรณกรรม (ปช.11)</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm 12mm 10mm 12mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      color: #0b4a78;
      font-family: 'TH Sarabun New', 'THSarabunNew', 'TH SarabunPSK', 'Sarabun', sans-serif;
      font-size: 13pt;
      line-height: 1.24;
    }
    .sheet {
      width: 100%;
      max-width: 186mm;
      margin: 0 auto;
      page-break-after: always;
      position: relative;
    }
    .sheet:last-child {
      page-break-after: auto;
    }
    .header-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 6px;
    }
    .brand-box {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .brand-logo {
      background: #0072bc;
      color: #fff;
      font-weight: 700;
      font-size: 13pt;
      line-height: 1.05;
      padding: 6px 8px;
      text-align: center;
      border-radius: 2px;
      min-width: 58px;
    }
    .brand-info {
      font-size: 9.5pt;
      line-height: 1.2;
      color: #0066a4;
    }
    .brand-info strong {
      font-size: 10.5pt;
    }
    .title-right {
      text-align: right;
    }
    .form-code-top {
      font-size: 11.5pt;
      color: #0066a4;
      font-weight: 600;
    }
    .form-main-title {
      font-size: 17pt;
      font-weight: 700;
      color: #0066a4;
      line-height: 1.1;
    }
    .one-per-person-box {
      display: inline-block;
      border: 1px solid #0072bc;
      padding: 2px 10px;
      font-size: 11.5pt;
      font-weight: 600;
      color: #0066a4;
      margin-bottom: 3px;
    }
    .frame {
      border: 1.2px solid #0072bc;
      width: 100%;
    }
    .sec1-top {
      display: flex;
      border-bottom: 1px solid #0072bc;
    }
    .sec1-left {
      flex: 2.3;
      padding: 5px 8px;
      color: #c82333;
      font-size: 12pt;
      line-height: 1.2;
      border-right: 1px solid #0072bc;
    }
    .sec1-right {
      flex: 1;
      display: flex;
      flex-direction: column;
      font-size: 11pt;
    }
    .sec1-right-row {
      display: flex;
      align-items: baseline;
      padding: 3px 6px;
      border-bottom: 1px solid #0072bc;
      gap: 4px;
    }
    .sec1-right-row:last-child {
      border-bottom: none;
      flex: 1;
    }
    .sec1-right-split {
      display: flex;
      flex: 1;
    }
    .sec1-right-split > div {
      flex: 1;
      padding: 3px 6px;
    }
    .sec1-right-split > div:first-child {
      border-right: 1px solid #0072bc;
    }
    .block {
      padding: 6px 9px;
      border-bottom: 1px solid #0072bc;
    }
    .block:last-child {
      border-bottom: none;
    }
    .line {
      display: flex;
      align-items: baseline;
      width: 100%;
      gap: 3px;
      margin-bottom: 3px;
    }
    .line > span:not(.dot) {
      white-space: nowrap;
      flex-shrink: 0;
    }
    .dot {
      display: inline-block;
      min-width: 16px;
      border-bottom: 1px dotted #0066a4;
      padding: 0 4px;
      color: #000;
      font-weight: 600;
      line-height: 1.15;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .tag-blue {
      display: inline-block;
      background: #d9edf7;
      color: #005b96;
      font-weight: 700;
      padding: 1px 10px;
      border-radius: 2px;
      margin-right: 6px;
    }
    .radio-mark {
      font-size: 11.5pt;
      color: #000;
      margin: 0 2px 0 6px;
    }
    .box-mark {
      font-size: 12pt;
      color: #000;
      margin-right: 3px;
    }
    .section-bar {
      background: #d9edf7;
      color: #005b96;
      font-weight: 700;
      text-align: center;
      padding: 2px 8px;
      border-bottom: 1px solid #0072bc;
      font-size: 13pt;
    }
    .consent-text {
      font-size: 11.5pt;
      line-height: 1.24;
      text-align: justify;
      color: #0b4a78;
    }
    .consent-text p {
      margin: 0 0 3px 0;
      text-indent: 24px;
    }
    .sig-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px 18px;
      margin-top: 8px;
    }
    .sig-col {
      font-size: 12pt;
    }
    .sig-caption {
      text-align: center;
      font-size: 11pt;
      margin-top: 1px;
    }
    .footer-code {
      text-align: right;
      font-size: 10pt;
      color: #0066a4;
      margin-top: 3px;
    }
    .pdpa-box {
      padding: 5px 9px;
      font-size: 10.5pt;
      line-height: 1.24;
      color: #0b4a78;
    }
    .red-text {
      color: #c82333;
      font-weight: 700;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>

  <!-- ======================= หน้า 1/2 ======================= -->
  <div class="sheet" id="pch11-p1">
    <div class="header-row">
      <div class="brand-box">
        <div class="brand-logo">ไทย<br/>ประกัน<br/>ชีวิต</div>
        <div class="brand-info">
          <strong>บริษัท ไทยประกันชีวิต จำกัด (มหาชน)</strong><br/>
          123 ถนนรัชดาภิเษก เขตดินแดง กรุงเทพฯ 10400<br/>
          โทร. 0 2247 0247 โทรสาร 0 2246 9946<br/>
          www.thailife.com ทะเบียนเลขที่ 0107555000104
        </div>
      </div>
      <div class="title-right">
        <div class="form-code-top">ปช.11 หน้า 1/2</div>
        <div class="form-main-title">หนังสือเรียกร้องค่าสินไหมมรณกรรม</div>
      </div>
    </div>

    <div class="frame">
      <!-- ส่วนที่ 1 Header -->
      <div class="sec1-top">
        <div class="sec1-left">
          <strong>ส่วนที่ 1</strong> เพื่อประโยชน์ของท่านกรุณากรอกข้อมูลให้ครบถ้วนสมบูรณ์ พร้อมลงชื่อรับรองและลงชื่อยินยอมเปิดเผยข้อมูลส่วนบุคคล โดยผู้รับประโยชน์/ผู้ที่มีส่วนได้เสียเท่านั้น มิฉะนั้นบริษัทถือว่าการเรียกร้องนี้ยังไม่สมบูรณ์
        </div>
        <div class="sec1-right">
          <div class="sec1-right-row">
            <span>สาขา</span>${fDot(form.branch, 1, 'left')}
          </div>
          <div class="sec1-right-split">
            <div>ชื่อผู้รับ: <strong style="color:#000;">${e(form.receiverName)}</strong></div>
            <div>วันที่: <strong style="color:#000;">${e(formatThaiShortDate(form.receivedDate))}</strong></div>
          </div>
        </div>
      </div>

      <!-- ข้อมูลผู้เอาประกันภัย -->
      <div class="block">
        <div class="line">
          <span>ชื่อ-นามสกุลผู้เอาประกันภัย</span>${fDot(form.insuredName, 2.5, 'left')}
          <span>อายุ</span>${fDot(form.insuredAge, 0.5, 'center')}
          <span>เลขประจำตัวประชาชน</span>${fDot(form.insuredCitizenId, 1.5, 'center')}
        </div>
        <div class="line">
          <span>วันที่มรณกรรม</span>${fDot(formatThaiShortDate(form.deathDate), 1.2, 'center')}
          <span>เวลา</span>${fDot(form.deathTime, 0.7, 'center')}
          <span>สถานที่มรณกรรม</span>
          <span>${radio(form.deathPlaceType === 'HOME')} ที่บ้าน</span>
          <span>${radio(form.deathPlaceType === 'HOSPITAL')} ที่โรงพยาบาล</span>
          <span>${radio(form.deathPlaceType === 'INCIDENT_SCENE')} สถานที่เกิดเหตุ (กรณีมรณกรรมผิดธรรมชาติ)</span>
        </div>
        <div class="line">
          <span>กรมธรรม์ทั้งหมดกับ บริษัท ไทยประกันชีวิต จำกัด (มหาชน)</span>${fDot(form.thaiLifePolicies, 1, 'left')}
        </div>
        <div class="line">
          <span>กรมธรรม์กับบริษัทประกันภัยอื่น (ชื่อบริษัท, เลขกรมธรรม์)</span>${fDot(form.otherCompanyPolicies, 1, 'left')}
        </div>
      </div>

      <!-- กรณีมรณกรรมตามธรรมชาติ -->
      <div class="block">
        <div class="line">
          <span class="tag-blue">กรณีมรณกรรมตามธรรมชาติ</span>
          <span>มรณกรรมจากโรค</span>${fDot(isNatural ? form.naturalDisease : '', 1, 'left')}
        </div>
        <div class="line">
          <span>รายละเอียดการเจ็บป่วย</span>${fDot(isNatural ? form.illnessDetail : '', 1, 'left')}
        </div>
        <div class="line">
          <span>เจ็บป่วยมานาน(เดือน/ปี)</span>${fDot(isNatural ? form.illnessDuration : '', 0.8, 'left')}
          <span>สถานพยาบาลที่รับการรักษา (ทั้งหมด)</span>${fDot(isNatural ? form.hospitalsTreated : '', 1.8, 'left')}
        </div>
      </div>

      <!-- กรณีมรณกรรมผิดธรรมชาติ -->
      <div class="block">
        <div class="line">
          <span class="tag-blue">กรณีมรณกรรมผิดธรรมชาติ</span>
          <span>${radio(isUnnatural && form.unnaturalType === 'ACCIDENT')} อุบัติเหตุ</span>
          <span>${radio(isUnnatural && form.unnaturalType === 'HOMICIDE')} ถูกฆาตกรรม</span>
          <span>${radio(isUnnatural && form.unnaturalType === 'SUICIDE')} ฆ่าตัวตาย</span>
          <span>${radio(isUnnatural && form.unnaturalType === 'OTHER')} อื่นๆ</span>
        </div>
        <div class="line">
          <span>วันที่เกิดเหตุ</span>${fDot(isUnnatural ? formatThaiShortDate(form.incidentDate) : '', 1.1, 'center')}
          <span>เวลา</span>${fDot(isUnnatural ? form.incidentTime : '', 0.7, 'center')}
          <span>สาเหตุจาก</span>${fDot(isUnnatural ? form.incidentCause : '', 2.2, 'left')}
        </div>
        <div class="line">
          <span>สถานที่เกิดเหตุ</span>${fDot(isUnnatural ? form.incidentPlace : '', 1, 'left')}
        </div>
        <div class="line">
          <span>รายละเอียดการเกิดเหตุ</span>${fDot(isUnnatural ? form.incidentDetail : '', 1, 'left')}
        </div>
        <div class="line">
          <span>มีการแจ้งความหรือไม่</span>
          <span>${radio(isUnnatural && form.policeReported === 'NO')} ไม่มี</span>
          <span>${radio(isUnnatural && form.policeReported === 'YES')} มี ระบุชื่อสถานีตำรวจ</span>
          ${fDot(isUnnatural && form.policeReported === 'YES' ? form.policeStation : '', 1, 'left')}
        </div>
      </div>

      <!-- คำรับรองและลายมือชื่อผู้เรียกร้อง -->
      <div class="block">
        <div style="text-indent:24px; margin-bottom:4px; text-align:justify;">
          ข้าพเจ้าขอรับรองว่าข้อเท็จจริงตามหนังสือเรียกร้องฉบับนี้ตลอดจนเอกสารและหลักฐานต่างๆ ที่ได้แถลงและส่งมอบให้ไว้แก่ บริษัท ไทยประกันชีวิต จำกัด (มหาชน) ดังกล่าว ข้าพเจ้าได้ทราบและเข้าใจข้อเท็จจริงทั้งหมดเป็นอย่างดี และยอมรับว่าถูกต้องตรงตามความเป็นจริงทุกประการ
        </div>
        <div class="line" style="padding-left:20px;">
          <span>หนังสือฉบับนี้ทำขึ้น</span>
          <span>${radio(form.madeAtType === 'THAILIFE')} ณ บริษัท ไทยประกันชีวิต จำกัด (มหาชน) สำนักงานใหญ่/สาขา</span>
          ${fDot(form.madeAtType === 'THAILIFE' ? form.madeAtBranch : '', 1, 'left')}
        </div>
        <div class="line" style="padding-left:96px;">
          <span>${radio(form.madeAtType === 'ADDRESS')} ณ บ้านเลขที่</span>${fDot(form.madeAtType === 'ADDRESS' ? form.madeHouseNo : '', 0.6, 'center')}
          <span>หมู่ที่</span>${fDot(form.madeAtType === 'ADDRESS' ? form.madeMoo : '', 0.4, 'center')}
          <span>ถนน</span>${fDot(form.madeAtType === 'ADDRESS' ? form.madeRoad : '', 1, 'left')}
          <span>ตำบล/แขวง</span>${fDot(form.madeAtType === 'ADDRESS' ? form.madeSubdistrict : '', 1, 'left')}
        </div>
        <div class="line" style="padding-left:110px; margin-bottom:10px;">
          <span>อำเภอ/เขต</span>${fDot(form.madeAtType === 'ADDRESS' ? form.madeDistrict : '', 1, 'left')}
          <span>จังหวัด</span>${fDot(form.madeAtType === 'ADDRESS' ? form.madeProvince : '', 1.2, 'left')}
        </div>

        <div class="line" style="padding-left:55px;">
          <span>ลงชื่อ <strong style="font-style:italic; font-size:14pt;">X</strong></span>${fDot('', 1.6, 'center')}
          <span>ผู้รับประโยชน์/ผู้แทนโดยชอบธรรม/ผู้เรียกร้อง</span>
          <span>วันที่</span>${fDot(formatThaiShortDate(form.claimantSignDate), 0.9, 'center')}
        </div>
        <div class="line" style="padding-left:82px;">
          <span>(</span>${fDot(claimantDisplayName, 1.5, 'center')}<span>)</span>
          <span style="margin-left:24px;">เบอร์โทรศัพท์</span>${fDot(claimantDisplayPhone, 1.1, 'center')}
        </div>
      </div>

      <!-- ส่วนที่ 2 คำรับรองของผู้ให้บริการ -->
      <div class="block">
        <div class="red-text" style="margin-bottom:2px;">ส่วนที่ 2 คำรับรองของผู้ให้บริการ</div>
        <div class="line">
          <span>ข้าพเจ้าได้ตรวจสอบแล้ว เมื่อวันที่</span>${fDot(formatThaiShortDate(form.agentCheckedDate), 1, 'center')}
          <span>รับรองว่า ผู้เอาประกันภัยมรณกรรมในวัน เวลา และด้วยสาเหตุดังกล่าวข้างต้นจริง</span>
        </div>
        <div class="line">
          <span>ชื่อ-นามสกุลตัวแทนผู้ให้บริการ</span>${fDot(form.agentName, 1.8, 'left')}
          <span>รหัสตัวแทน</span>${fDot(form.agentCode, 0.9, 'center')}
          <span>เบอร์มือถือ</span>${fDot(form.agentMobile, 0.9, 'center')}
        </div>
        <div class="line" style="margin-bottom:0;">
          <span>ลงชื่อผู้บริหารตัวแทน ผู้ตรวจสอบ</span>${fDot(form.supervisorName, 1.8, 'left')}
          <span>เบอร์มือถือ</span>${fDot(form.supervisorMobile, 1, 'center')}
        </div>
      </div>
    </div>
    <div class="footer-code">ปช-09-01/เม.ย.64</div>
  </div>

  <!-- ======================= หน้า 2/2 ======================= -->
  <div class="sheet" id="pch11-p2">
    <div class="header-row">
      <div class="brand-box">
        <div class="brand-logo">ไทย<br/>ประกัน<br/>ชีวิต</div>
        <div class="brand-info">
          <strong>บริษัท ไทยประกันชีวิต จำกัด (มหาชน)</strong><br/>
          123 ถนนรัชดาภิเษก เขตดินแดง กรุงเทพฯ 10400<br/>
          โทร. 0 2247 0247 โทรสาร 0 2246 9946<br/>
          www.thailife.com ทะเบียนเลขที่ 0107555000104
        </div>
      </div>
      <div class="title-right">
        <div class="one-per-person-box">หนังสือเรียกร้องหนึ่งฉบับต่อผู้รับประโยชน์หนึ่งคน</div>
        <div class="form-code-top">ปช.11 หน้า 2/2</div>
        <div class="form-main-title">หนังสือเรียกร้องค่าสินไหมมรณกรรม</div>
      </div>
    </div>

    <div class="frame">
      <!-- ข้อมูลผู้เอาประกันภัย (หน้า 2) -->
      <div class="block">
        <div class="line">
          <span>ชื่อ-นามสกุลผู้เอาประกันภัย</span>${fDot(form.insuredName, 2.5, 'left')}
          <span>อายุ</span>${fDot(form.insuredAge, 0.5, 'center')}
          <span>เลขประจำตัวประชาชน</span>${fDot(form.insuredCitizenId, 1.5, 'center')}
        </div>
        <div class="line" style="margin-bottom:0;">
          <span>กรมธรรม์ที่</span>${fDot(form.thaiLifePolicies, 1, 'left')}
        </div>
      </div>

      <!-- ข้อมูลผู้รับประโยชน์ -->
      <div class="block">
        <div class="line">
          <span>ชื่อ-นามสกุลผู้รับประโยชน์</span>${fDot(form.beneficiaryName, 2.5, 'left')}
          <span>อายุ</span>${fDot(form.beneficiaryAge, 0.5, 'center')}
          <span>เลขประจำตัวประชาชน</span>${fDot(form.beneficiaryCitizenId, 1.5, 'center')}
        </div>
        <div class="line">
          <span>อาชีพ</span>${fDot(form.beneficiaryOccupation, 1.4, 'left')}
          <span>เบอร์โทรศัพท์</span>${fDot(form.beneficiaryPhone, 1.4, 'left')}
        </div>
        <div class="line">
          <span>ที่อยู่ปัจจุบัน เลขที่</span>${fDot(form.benHouseNo, 0.8, 'center')}
          <span>หมู่</span>${fDot(form.benMoo, 0.5, 'center')}
          <span>ถนน</span>${fDot(form.benRoad, 1.3, 'left')}
          <span>ตำบล/แขวง</span>${fDot(form.benSubdistrict, 1.3, 'left')}
        </div>
        <div class="line" style="margin-bottom:0;">
          <span>อำเภอ/เขต</span>${fDot(form.benDistrict, 1.3, 'left')}
          <span>จังหวัด</span>${fDot(form.benProvince, 1.3, 'left')}
          <span>รหัสไปรษณีย์</span>${fDot(form.benPostcode, 0.8, 'center')}
        </div>
      </div>

      <!-- การรับเงิน -->
      <div class="block">
        <div class="line">
          <span class="tag-blue">การรับเงิน</span>
          <span style="font-weight:600;">ข้าพเจ้ามีความประสงค์</span>
        </div>
        <div class="line">
          <span>${radio(form.paymentMethod === 'TRANSFER')} <span class="red-text">โอนเงินเข้าบัญชีเงินฝากในนามผู้รับประโยชน์ (ต้องแนบสำเนาหน้าสมุดบัญชี)</span></span>
          <span>ธนาคาร</span>${fDot(form.paymentMethod === 'TRANSFER' ? form.bankName : '', 1.2, 'left')}
        </div>
        <div class="line">
          <span>ชื่อบัญชี</span>${fDot(form.paymentMethod === 'TRANSFER' ? form.bankAccountName : '', 1.5, 'left')}
          <span>เลขที่บัญชี</span>${fDot(form.paymentMethod === 'TRANSFER' ? form.bankAccountNo : '', 1.3, 'center')}
        </div>
        <div class="line">
          <span>${radio(form.paymentMethod === 'CHEQUE_MAIL')} ส่งเช็คให้ข้าพเจ้าตามที่อยู่ปัจจุบัน</span>
          <span>${radio(form.paymentMethod === 'CHEQUE_AGENT')} ให้ตัวแทนเป็นผู้รับเช็ค</span>
          <span>${radio(form.paymentMethod === 'BRANCH_PICKUP')} รับเงิน ที่สำนักงานใหญ่/สาขา</span>
          ${fDot(form.paymentMethod === 'BRANCH_PICKUP' ? form.pickupBranch : '', 1, 'left')}
        </div>
        <div class="line" style="margin-bottom:0;">
          <span>${radio(Boolean(form.smsNotify))} ให้บริษัทแจ้งผลอนุมัติผ่าน SMS เข้ามือถือหมายเลข</span>
          ${fDot(form.smsNotify ? (form.smsMobile || form.beneficiaryPhone) : '', 1, 'left')}
        </div>
      </div>

      <!-- หนังสือให้ความยินยอม -->
      <div class="section-bar">หนังสือให้ความยินยอม</div>
      <div class="block">
        <div class="consent-text">
          <p>ข้าพเจ้าในฐานะที่เป็นผู้รับประโยชน์ หรือผู้แทนโดยชอบธรรมของผู้รับประโยชน์ของผู้เอาประกันภัย ผู้อ้างสิทธิ์ ผู้รับมอบอำนาจผู้ให้ความยินยอม ตามกรมธรรม์ประกันภัยของบริษัท ไทยประกันชีวิต จำกัด (มหาชน) (“บริษัท”) ขอให้และยินยอมให้ แพทย์ สถานพยาบาล บริษัทประกันภัยอื่น หรือผู้ถือกรมธรรม์ / ผู้ทรงกรมธรรม์ และ / หรือบริษัทนายหน้าประกันภัย หรือบุคคลที่เกี่ยวข้อง ซึ่งมีข้อมูลส่วนบุคคล ข้อมูลสุขภาพและประวัติการรักษาพยาบาลของผู้เอาประกันภัยที่ผ่านมาหรือจะมีขึ้นในอนาคต เปิดเผยข้อมูลสุขภาพและประวัติการรักษาพยาบาลของผู้เอาประกันภัยให้แก่บริษัท ตัวแทนประกันชีวิตของบริษัท บริษัทประกันภัยต่อ การแลกเปลี่ยนข้อมูลระหว่างบริษัท หรือผู้แทนของบริษัท เพื่อการพิจารณาสินไหมตามกรมธรรม์ประกันภัย หรือดำเนินการใด ที่เกี่ยวข้องกับกรมธรรม์ประกันภัย</p>
          <p>ข้าพเจ้าในฐานะที่เป็นผู้รับประโยชน์ หรือผู้แทนโดยชอบธรรมของผู้รับประโยชน์ ยินยอมให้ บริษัท เก็บรวบรวม ใช้ และเปิดเผยข้อมูลส่วนบุคคลของข้าพเจ้าและ / หรือผู้รับประโยชน์ (กรณีเป็นผู้เยาว์) และผู้เอาประกันภัยที่รวมถึง ข้อมูลสุขภาพและประวัติการรักษาพยาบาลของผู้เอาประกันภัย ต่อหน่วยงานที่มีอำนาจตามกฎหมาย หรือต่อบริษัทประกันภัยต่อ บุคคลที่เกี่ยวข้อง ตัวแทนประกันชีวิตของบริษัท บุคลากร หรือ ผู้แทนของบริษัท หรือผู้ถือกรมธรรม์ / ผู้ทรงกรมธรรม์ และ / หรือบริษัทนายหน้าประกันภัย เพื่อการพิจารณาสินไหมตามเงื่อนไขกรมธรรม์ประกันภัย หรือใช้ประโยชน์ทางการแพทย์หรือเพื่อใช้ในการดำเนินการใดๆ ที่เกี่ยวกับกรมธรรม์ประกันภัย</p>
          <p>อนึ่ง สำเนาใบหนังสือให้ความยินยอมนี้ให้ถือว่ามีผลบังคับได้เช่นเดียวกับต้นฉบับ</p>
          <p>ข้าพเจ้าได้ทราบและเข้าใจข้อความตลอดจนเงื่อนไขและวิธีปฏิบัติของบริษัทตามเอกสารฉบับนี้ เป็นอย่างดีโดยละเอียดครบถ้วนแล้ว เห็นว่าถูกต้องตามเจตนาของข้าพเจ้าจึงได้ตกลงยินยอมผูกพันปฏิบัติตามเงื่อนไข และวิธีปฏิบัติของบริษัททุกประการ</p>
          <p>ข้าพเจ้าขอรับรองว่าข้อเท็จจริงตามหนังสือเรียกร้องฉบับนี้ตลอดจนเอกสารและหลักฐานต่างๆ ที่ได้แถลงและส่งมอบให้ไว้แก่บริษัท ดังกล่าว ข้าพเจ้าได้ทราบและเข้าใจข้อเท็จจริงทั้งหมดเป็นอย่างดี และยอมรับว่าถูกต้องตรงตามความเป็นจริงทุกประการ</p>
          <div style="margin-top:3px;"><strong>หมายเหตุ :</strong> - กรณีผู้รับประโยชน์เป็นผู้เยาว์ให้ผู้ปกครองลงนามแทนพร้อมระบุความสัมพันธ์ - กรณีลงนามโดยใช้วิธีพิมพ์ลายนิ้วมือ ต้องมีพยานลงนามรับรอง 2 คน</div>
        </div>

        <div class="sig-grid">
          <div class="sig-col">
            <div class="line"><span>ลงชื่อ <strong style="font-style:italic; font-size:13.5pt;">X</strong></span>${fDot('', 1)}</div>
            <div class="line" style="padding-left:28px;"><span>(</span>${fDot(form.beneficiaryName, 1, 'center')}<span>)</span></div>
            <div class="sig-caption">ผู้รับประโยชน์/ ผู้เรียกร้อง</div>
          </div>

          <div class="sig-col">
            <div class="line"><span>ลงชื่อ</span>${fDot('', 1)}<span>ผู้ให้ความยินยอมในฐานะ</span></div>
            <div class="line" style="padding-left:20px;">
              <span>(</span>${fDot(form.consentSignerName, 1, 'center')}<span>)</span>
              <span style="margin-left:4px;">${box(form.consentRole === 'PARENT')} บิดา/มารดา</span>
            </div>
            <div style="padding-left:120px; font-size:10.5pt; line-height:1.15;">
              ${box(form.consentRole === 'GUARDIAN')} ผู้แทนโดยชอบธรรมของผู้รับประโยชน์<br/>(กรณีผู้รับประโยชน์ยังไม่บรรลุนิติภาวะ)
            </div>
          </div>

          <div class="sig-col">
            <div class="line"><span>ลงชื่อ</span>${fDot('', 1)}</div>
            <div class="line" style="padding-left:24px;"><span>(</span>${fDot(form.witness1Name, 1, 'center')}<span>)</span></div>
            <div class="sig-caption">พยาน/ตัวแทนประกันชีวิต/นายหน้าประกันชีวิต</div>
          </div>

          <div class="sig-col">
            <div class="line"><span>ลงชื่อ</span>${fDot('', 1)}</div>
            <div class="line" style="padding-left:24px;"><span>(</span>${fDot(form.witness2Name, 1, 'center')}<span>)</span></div>
            <div class="sig-caption">พยาน</div>
          </div>
        </div>
      </div>

      <!-- PDPA Footer -->
      <div class="pdpa-box">
        ผู้ลงลายมือชื่อในเอกสารฉบับนี้ขอยืนยันว่าได้รับทราบรายละเอียดและข้อกำหนดต่างๆ ตามที่ระบุไว้ในนโยบายคุ้มครองข้อมูลส่วนบุคคล ที่บริษัท ไทยประกันชีวิต จำกัด (มหาชน) ได้แจ้งให้ทราบก่อนหรือขณะเก็บรวบรวมข้อมูลส่วนบุคคลแล้ว ท่านสามารถศึกษารายละเอียดนโยบายคุ้มครองข้อมูลส่วนบุคคลของบริษัทและสิทธิ์ ของเจ้าของข้อมูลส่วนบุคคลได้ที่เว็บไซต์ <strong>https://www.thailife.com/PrivacyPolicy</strong>
      </div>
    </div>
    <div class="footer-code">ปช-09-02/เม.ย.64</div>
  </div>

  <script>
    window.onload = function () {
      try {
        ['pch11-p1', 'pch11-p2'].forEach(function (id) {
          var el = document.getElementById(id);
          if (el && el.scrollHeight > 1030) {
            var s = Math.max(0.75, Math.floor((1030 / el.scrollHeight) * 100) / 100);
            el.style.zoom = String(s);
          }
        });
      } catch (e) {}
      setTimeout(function () { window.print(); }, 350);
    };
  </script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=960,height=1100');
    if (!win) {
      alert('เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัปเพื่อสั่งพิมพ์เอกสาร ปช.11');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  return (
    <div className="container" style={{ paddingTop: '24px', paddingBottom: '48px' }}>
      {/* Header */}
      <div
        className="glass-panel"
        style={{
          padding: '22px 26px',
          marginBottom: '22px',
          borderLeft: '4px solid var(--cyan-accent)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px'
        }}
      >
        <div>
          <h1 style={{ fontSize: '21px', margin: 0, display: 'flex', alignItems: 'center', gap: '10px', color: '#fff' }}>
            <FileCheck2 size={24} color="var(--cyan-accent)" />
            <span>จัดทำหนังสือเรียกร้องค่าสินไหมมรณกรรม (แบบฟอร์ม ปช.11)</span>
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: 'var(--text-muted)' }}>
            กรอกข้อมูลตามแบบฟอร์ม บมจ.ไทยประกันชีวิต (ปช.11 หน้า 1/2 และ 2/2) ระบบนำข้อมูลวางบนเอกสารอัตโนมัติและสั่งพิมพ์ A4 เพื่อลงลายมือชื่อได้ทันที
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleReset}
            className="btn btn-secondary btn-sm"
            style={{ color: '#fca5a5', borderColor: 'rgba(239, 68, 68, 0.4)' }}
          >
            <RotateCcw size={14} />
            <span>ล้างฟอร์ม</span>
          </button>

          <button
            type="button"
            onClick={handlePrintA4}
            className="btn btn-primary"
            style={{ gap: '8px', fontWeight: 700 }}
          >
            <Printer size={17} />
            <span>พิมพ์เอกสาร ปช.11 (A4 2 หน้า)</span>
          </button>
        </div>
      </div>

      {/* Main Split: Form Left | Live A4 Preview Right */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '22px', alignItems: 'start' }}>
        {/* Left: Input Form */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* 1. ข้อมูลผู้เอาประกันภัย */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <h2 style={{ fontSize: '16px', margin: '0 0 14px', color: 'var(--cyan-accent)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <User size={17} />
              <span>1. ข้อมูลผู้เอาประกันภัย (กำลังพลผู้เสียชีวิต)</span>
            </h2>

            <div className="form-group">
              <label className="form-label required">ชื่อ-นามสกุลผู้เอาประกันภัย (ยศ ชื่อ - นามสกุล)</label>
              <input
                type="text"
                className="form-input"
                placeholder="เช่น ส.อ. สมชาย ใจดี"
                value={form.insuredName}
                onChange={(e) => setField('insuredName', e.target.value)}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '0.7fr 1.5fr', gap: '10px', marginBottom: '12px' }}>
              <div>
                <label className="form-label">อายุ (ปี)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="เช่น 32"
                  value={form.insuredAge}
                  onChange={(e) => setField('insuredAge', e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">เลขประจำตัวประชาชน (ตัวเลข 13 หลัก) {form.insuredCitizenId ? `(${form.insuredCitizenId.length}/13)` : ''}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  className="form-input"
                  maxLength={13}
                  placeholder="กรอกตัวเลข 13 หลัก"
                  value={form.insuredCitizenId}
                  onChange={(e) => setDigitsField('insuredCitizenId', e.target.value, 13)}
                />
              </div>
            </div>

            <div className="grid-cols-2" style={{ gap: '10px', marginBottom: '12px' }}>
              <div>
                <label className="form-label">วันที่มรณกรรม</label>
                <input
                  type="date"
                  className="form-input"
                  value={form.deathDate}
                  onChange={(e) => setField('deathDate', e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">เวลาที่มรณกรรม</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="เช่น 14.30 น."
                  value={form.deathTime}
                  onChange={(e) => setField('deathTime', e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">สถานที่มรณกรรม</label>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '13px' }}>
                {[
                  { val: 'HOME', label: 'ที่บ้าน' },
                  { val: 'HOSPITAL', label: 'ที่โรงพยาบาล' },
                  { val: 'INCIDENT_SCENE', label: 'สถานที่เกิดเหตุ (มรณกรรมผิดธรรมชาติ)' }
                ].map((opt) => (
                  <label key={opt.val} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', color: '#e2e8f0' }}>
                    <input
                      type="radio"
                      name="deathPlaceType"
                      checked={form.deathPlaceType === opt.val}
                      onChange={() => setField('deathPlaceType', opt.val)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">กรมธรรม์ทั้งหมดกับ บริษัท ไทยประกันชีวิต จำกัด (มหาชน)</label>
              <input
                type="text"
                className="form-input"
                placeholder="เช่น พิทักษ์พล เลขที่กรมธรรม์ ..."
                value={form.thaiLifePolicies}
                onChange={(e) => setField('thaiLifePolicies', e.target.value)}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">กรมธรรม์กับบริษัทประกันภัยอื่น (ชื่อบริษัท, เลขกรมธรรม์)</label>
              <input
                type="text"
                className="form-input"
                placeholder="ถ้าไม่มีปล่อยว่างหรือระบุ -"
                value={form.otherCompanyPolicies}
                onChange={(e) => setField('otherCompanyPolicies', e.target.value)}
              />
            </div>
          </div>

          {/* 2. สาเหตุการมรณกรรม */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <h2 style={{ fontSize: '16px', margin: '0 0 12px', color: 'var(--gold-light)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              {form.deathCategory === 'NATURAL' ? <HeartPulse size={17} color="var(--gold-primary)" /> : <AlertTriangle size={17} color="#f87171" />}
              <span>2. รายละเอียดสาเหตุการมรณกรรม</span>
            </h2>

            <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setField('deathCategory', 'NATURAL')}
                className={`btn btn-sm ${form.deathCategory === 'NATURAL' ? 'btn-primary' : 'btn-secondary'}`}
              >
                กรณีมรณกรรมตามธรรมชาติ (เจ็บป่วย/โรค)
              </button>
              <button
                type="button"
                onClick={() => setField('deathCategory', 'UNNATURAL')}
                className={`btn btn-sm ${form.deathCategory === 'UNNATURAL' ? 'btn-primary' : 'btn-secondary'}`}
              >
                กรณีมรณกรรมผิดธรรมชาติ (อุบัติเหตุ/เหตุอื่น)
              </button>
            </div>

            {form.deathCategory === 'NATURAL' ? (
              <>
                <div className="form-group">
                  <label className="form-label">มรณกรรมจากโรค</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="ระบุโรคตามใบมรณบัตร"
                    value={form.naturalDisease}
                    onChange={(e) => setField('naturalDisease', e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">รายละเอียดการเจ็บป่วย</label>
                  <textarea
                    className="form-textarea"
                    rows={2}
                    value={form.illnessDetail}
                    onChange={(e) => setField('illnessDetail', e.target.value)}
                  />
                </div>
                <div className="grid-cols-2" style={{ gap: '10px' }}>
                  <div>
                    <label className="form-label">เจ็บป่วยมานาน (เดือน/ปี)</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="เช่น 6 เดือน"
                      value={form.illnessDuration}
                      onChange={(e) => setField('illnessDuration', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label">สถานพยาบาลที่รับการรักษา (ทั้งหมด)</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="เช่น รพ.พระมงกุฎเกล้า"
                      value={form.hospitalsTreated}
                      onChange={(e) => setField('hospitalsTreated', e.target.value)}
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="form-group">
                  <label className="form-label">ประเภทมรณกรรมผิดธรรมชาติ</label>
                  <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '13px' }}>
                    {[
                      { val: 'ACCIDENT', label: 'อุบัติเหตุ' },
                      { val: 'HOMICIDE', label: 'ถูกฆาตกรรม' },
                      { val: 'SUICIDE', label: 'ฆ่าตัวตาย' },
                      { val: 'OTHER', label: 'อื่นๆ' }
                    ].map((opt) => (
                      <label key={opt.val} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', color: '#e2e8f0' }}>
                        <input
                          type="radio"
                          name="unnaturalType"
                          checked={form.unnaturalType === opt.val}
                          onChange={() => setField('unnaturalType', opt.val)}
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 0.7fr 1.3fr', gap: '10px', marginBottom: '12px' }}>
                  <div>
                    <label className="form-label">วันที่เกิดเหตุ</label>
                    <input
                      type="date"
                      className="form-input"
                      value={form.incidentDate}
                      onChange={(e) => setField('incidentDate', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label">เวลา</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="เช่น 18.00 น."
                      value={form.incidentTime}
                      onChange={(e) => setField('incidentTime', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label">สาเหตุจาก</label>
                    <input
                      type="text"
                      className="form-input"
                      value={form.incidentCause}
                      onChange={(e) => setField('incidentCause', e.target.value)}
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">สถานที่เกิดเหตุ</label>
                  <input
                    type="text"
                    className="form-input"
                    value={form.incidentPlace}
                    onChange={(e) => setField('incidentPlace', e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">รายละเอียดการเกิดเหตุ</label>
                  <textarea
                    className="form-textarea"
                    rows={2}
                    value={form.incidentDetail}
                    onChange={(e) => setField('incidentDetail', e.target.value)}
                  />
                </div>
                <div className="grid-cols-2" style={{ gap: '10px', alignItems: 'end' }}>
                  <div>
                    <label className="form-label">มีการแจ้งความหรือไม่</label>
                    <div style={{ display: 'flex', gap: '14px', padding: '8px 0', fontSize: '13px' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input type="radio" checked={form.policeReported === 'NO'} onChange={() => setField('policeReported', 'NO')} />
                        <span>ไม่มี</span>
                      </label>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                        <input type="radio" checked={form.policeReported === 'YES'} onChange={() => setField('policeReported', 'YES')} />
                        <span>มี</span>
                      </label>
                    </div>
                  </div>
                  {form.policeReported === 'YES' && (
                    <div>
                      <label className="form-label">ระบุชื่อสถานีตำรวจ</label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="เช่น สภ.เมืองกาญจนบุรี"
                        value={form.policeStation}
                        onChange={(e) => setField('policeStation', e.target.value)}
                      />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* 3. ข้อมูลผู้รับประโยชน์ (หน้า 2/2) */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <h2 style={{ fontSize: '16px', margin: '0 0 14px', color: 'var(--emerald-success)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={17} />
              <span>3. ข้อมูลผู้รับประโยชน์ / ผู้เรียกร้อง (หน้า 1 &amp; หน้า 2)</span>
            </h2>

            <div className="form-group">
              <label className="form-label required">ชื่อ-นามสกุลผู้รับประโยชน์</label>
              <input
                type="text"
                className="form-input"
                placeholder="เช่น นางสมหญิง ใจดี"
                value={form.beneficiaryName}
                onChange={(e) => {
                  setField('beneficiaryName', e.target.value);
                  if (!form.bankAccountName) setField('bankAccountName', e.target.value);
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '0.7fr 1.5fr', gap: '10px', marginBottom: '12px' }}>
              <div>
                <label className="form-label">อายุ (ปี)</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.beneficiaryAge}
                  onChange={(e) => setField('beneficiaryAge', e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">เลขประจำตัวประชาชนผู้รับประโยชน์ (ตัวเลข 13 หลัก) {form.beneficiaryCitizenId ? `(${form.beneficiaryCitizenId.length}/13)` : ''}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  className="form-input"
                  maxLength={13}
                  placeholder="กรอกตัวเลข 13 หลัก"
                  value={form.beneficiaryCitizenId}
                  onChange={(e) => setDigitsField('beneficiaryCitizenId', e.target.value, 13)}
                />
              </div>
            </div>

            <div className="grid-cols-2" style={{ gap: '10px', marginBottom: '12px' }}>
              <div>
                <label className="form-label">อาชีพ</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.beneficiaryOccupation}
                  onChange={(e) => setField('beneficiaryOccupation', e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">เบอร์โทรศัพท์ติดต่อ (ตัวเลข 10 หลัก) {form.beneficiaryPhone ? `(${form.beneficiaryPhone.length}/10)` : ''}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  className="form-input"
                  maxLength={10}
                  placeholder="08xxxxxxxx"
                  value={form.beneficiaryPhone}
                  onChange={(e) => setDigitsField('beneficiaryPhone', e.target.value, 10)}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 0.6fr 1.4fr', gap: '8px', marginBottom: '8px' }}>
              <div>
                <label className="form-label" style={{ fontSize: '12px' }}>ที่อยู่ปัจจุบัน เลขที่</label>
                <input type="text" className="form-input" value={form.benHouseNo} onChange={(e) => setField('benHouseNo', e.target.value)} />
              </div>
              <div>
                <label className="form-label" style={{ fontSize: '12px' }}>หมู่</label>
                <input type="text" className="form-input" value={form.benMoo} onChange={(e) => setField('benMoo', e.target.value)} />
              </div>
              <div>
                <label className="form-label" style={{ fontSize: '12px' }}>ถนน</label>
                <input type="text" className="form-input" value={form.benRoad} onChange={(e) => setField('benRoad', e.target.value)} />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
              <div>
                <label className="form-label" style={{ fontSize: '12px' }}>ตำบล/แขวง</label>
                <input type="text" className="form-input" value={form.benSubdistrict} onChange={(e) => setField('benSubdistrict', e.target.value)} />
              </div>
              <div>
                <label className="form-label" style={{ fontSize: '12px' }}>อำเภอ/เขต</label>
                <input type="text" className="form-input" value={form.benDistrict} onChange={(e) => setField('benDistrict', e.target.value)} />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.9fr', gap: '8px' }}>
              <div>
                <label className="form-label" style={{ fontSize: '12px' }}>จังหวัด</label>
                <input type="text" className="form-input" value={form.benProvince} onChange={(e) => setField('benProvince', e.target.value)} />
              </div>
              <div>
                <label className="form-label" style={{ fontSize: '12px' }}>รหัสไปรษณีย์ (ตัวเลข 5 หลัก) {form.benPostcode ? `(${form.benPostcode.length}/5)` : ''}</label>
                <input
                  type="text"
                  inputMode="numeric"
                  className="form-input"
                  maxLength={5}
                  placeholder="เช่น 31000"
                  value={form.benPostcode}
                  onChange={(e) => setDigitsField('benPostcode', e.target.value, 5)}
                />
              </div>
            </div>
          </div>

          {/* 4. การรับเงิน */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <h2 style={{ fontSize: '16px', margin: '0 0 14px', color: 'var(--gold-light)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CreditCard size={17} color="var(--gold-primary)" />
              <span>4. ช่องทางการรับเงินสินไหม (หน้า 2/2)</span>
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', fontSize: '13px' }}>
              {[
                { val: 'TRANSFER', label: 'โอนเงินเข้าบัญชีเงินฝากในนามผู้รับประโยชน์ (ต้องแนบสำเนาหน้าสมุดบัญชี)' },
                { val: 'CHEQUE_MAIL', label: 'ส่งเช็คให้ข้าพเจ้าตามที่อยู่ปัจจุบัน' },
                { val: 'CHEQUE_AGENT', label: 'ให้ตัวแทนเป็นผู้รับเช็ค' },
                { val: 'BRANCH_PICKUP', label: 'รับเงิน ที่สำนักงานใหญ่/สาขา' }
              ].map((opt) => (
                <label key={opt.val} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: '#e2e8f0' }}>
                  <input type="radio" checked={form.paymentMethod === opt.val} onChange={() => setField('paymentMethod', opt.val)} />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>

            {form.paymentMethod === 'TRANSFER' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.28)', marginBottom: '12px' }}>
                <div>
                  <label className="form-label">ธนาคาร</label>
                  <select className="form-select" value={form.bankName} onChange={(e) => setField('bankName', e.target.value)}>
                    <option value="">-- เลือกธนาคาร --</option>
                    {THAI_BANKS.map((bank) => (
                      <option key={bank} value={bank}>{bank}</option>
                    ))}
                  </select>
                </div>
                <div className="grid-cols-2" style={{ gap: '10px' }}>
                  <div>
                    <label className="form-label">ชื่อบัญชี</label>
                    <input type="text" className="form-input" value={form.bankAccountName} onChange={(e) => setField('bankAccountName', e.target.value)} />
                  </div>
                  <div>
                    <label className="form-label">เลขที่บัญชี (ตัวเลขสูงสุด 15 หลัก) {form.bankAccountNo ? `(${form.bankAccountNo.length}/15)` : ''}</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="form-input"
                      maxLength={15}
                      placeholder="กรอกเฉพาะตัวเลข"
                      value={form.bankAccountNo}
                      onChange={(e) => setDigitsField('bankAccountNo', e.target.value, 15)}
                    />
                  </div>
                </div>
              </div>
            )}

            {form.paymentMethod === 'BRANCH_PICKUP' && (
              <div className="form-group">
                <label className="form-label">ระบุสาขาที่ต้องการรับเงิน</label>
                <input type="text" className="form-input" value={form.pickupBranch} onChange={(e) => setField('pickupBranch', e.target.value)} />
              </div>
            )}

            <div className="grid-cols-2" style={{ gap: '10px', alignItems: 'end' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', padding: '8px 0' }}>
                <input type="checkbox" checked={form.smsNotify} onChange={(e) => setField('smsNotify', e.target.checked)} />
                <span>แจ้งผลอนุมัติผ่าน SMS</span>
              </label>
              {form.smsNotify && (
                <div>
                  <label className="form-label">หมายเลขมือถือรับ SMS (ตัวเลข 10 หลัก) {form.smsMobile ? `(${form.smsMobile.length}/10)` : ''}</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="form-input"
                    maxLength={10}
                    placeholder={form.beneficiaryPhone || '08xxxxxxxx'}
                    value={form.smsMobile}
                    onChange={(e) => setDigitsField('smsMobile', e.target.value, 10)}
                  />
                </div>
              )}
            </div>
          </div>

          {/* 5. สถานที่จัดทำหนังสือ & พยาน */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <h2 style={{ fontSize: '16px', margin: '0 0 14px', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Building2 size={17} />
              <span>5. สถานที่ทำหนังสือ &amp; รายชื่อพยาน (ถ้ามี)</span>
            </h2>

            <div className="grid-cols-2" style={{ gap: '10px', marginBottom: '12px' }}>
              <div>
                <label className="form-label">วันที่ลงนามเรียกร้อง</label>
                <input type="date" className="form-input" value={form.claimantSignDate} onChange={(e) => setField('claimantSignDate', e.target.value)} />
              </div>
              <div>
                <label className="form-label">สถานที่ทำหนังสือ</label>
                <select className="form-select" value={form.madeAtType} onChange={(e) => setField('madeAtType', e.target.value)}>
                  <option value="ADDRESS">ณ บ้านเลขที่ / ที่อยู่หน่วย</option>
                  <option value="THAILIFE">ณ บมจ.ไทยประกันชีวิต สำนักงานใหญ่/สาขา</option>
                </select>
              </div>
            </div>

            {form.madeAtType === 'THAILIFE' ? (
              <div className="form-group">
                <label className="form-label">ระบุสาขา</label>
                <input type="text" className="form-input" value={form.madeAtBranch} onChange={(e) => setField('madeAtBranch', e.target.value)} />
              </div>
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 0.6fr 1.4fr', gap: '8px', marginBottom: '8px' }}>
                  <input type="text" className="form-input" placeholder="บ้านเลขที่" value={form.madeHouseNo} onChange={(e) => setField('madeHouseNo', e.target.value)} />
                  <input type="text" className="form-input" placeholder="หมู่ที่" value={form.madeMoo} onChange={(e) => setField('madeMoo', e.target.value)} />
                  <input type="text" className="form-input" placeholder="ถนน" value={form.madeRoad} onChange={(e) => setField('madeRoad', e.target.value)} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', marginBottom: '12px' }}>
                  <input type="text" className="form-input" placeholder="ตำบล/แขวง" value={form.madeSubdistrict} onChange={(e) => setField('madeSubdistrict', e.target.value)} />
                  <input type="text" className="form-input" placeholder="อำเภอ/เขต" value={form.madeDistrict} onChange={(e) => setField('madeDistrict', e.target.value)} />
                  <input type="text" className="form-input" placeholder="จังหวัด" value={form.madeProvince} onChange={(e) => setField('madeProvince', e.target.value)} />
                </div>
              </>
            )}

            <div className="grid-cols-2" style={{ gap: '10px', marginBottom: '10px' }}>
              <div>
                <label className="form-label">พยานคนที่ 1 (พยาน/ตัวแทน)</label>
                <input type="text" className="form-input" value={form.witness1Name} onChange={(e) => setField('witness1Name', e.target.value)} />
              </div>
              <div>
                <label className="form-label">พยานคนที่ 2</label>
                <input type="text" className="form-input" value={form.witness2Name} onChange={(e) => setField('witness2Name', e.target.value)} />
              </div>
            </div>

            <div className="grid-cols-2" style={{ gap: '10px' }}>
              <div>
                <label className="form-label">ผู้ให้ความยินยอม (กรณีผู้เยาว์)</label>
                <input type="text" className="form-input" placeholder="ชื่อบิดา/มารดา/ผู้แทนโดยชอบธรรม" value={form.consentSignerName} onChange={(e) => setField('consentSignerName', e.target.value)} />
              </div>
              <div>
                <label className="form-label">ฐานะผู้ให้ความยินยอม</label>
                <select className="form-select" value={form.consentRole} onChange={(e) => setField('consentRole', e.target.value)}>
                  <option value="">-- ไม่ระบุ --</option>
                  <option value="PARENT">บิดา/มารดา</option>
                  <option value="GUARDIAN">ผู้แทนโดยชอบธรรมของผู้รับประโยชน์</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Live A4 Preview */}
        <div className="glass-panel" style={{ padding: '18px', position: 'sticky', top: '80px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setPreviewPage(1)}
                className={`btn btn-sm ${previewPage === 1 ? 'btn-primary' : 'btn-secondary'}`}
              >
                พรีวิว ปช.11 หน้า 1/2
              </button>
              <button
                type="button"
                onClick={() => setPreviewPage(2)}
                className={`btn btn-sm ${previewPage === 2 ? 'btn-primary' : 'btn-secondary'}`}
              >
                พรีวิว ปช.11 หน้า 2/2
              </button>
            </div>
            <button type="button" onClick={handlePrintA4} className="btn btn-primary btn-sm" style={{ gap: '6px' }}>
              <Printer size={14} />
              <span>สั่งพิมพ์ A4 (2 หน้า)</span>
            </button>
          </div>

          <div
            style={{
              background: '#fff',
              color: '#0b4a78',
              borderRadius: '6px',
              padding: '20px',
              boxShadow: '0 10px 35px rgba(0, 0, 0, 0.45)',
              fontFamily: "'TH Sarabun New', 'THSarabunNew', 'TH SarabunPSK', 'Sarabun', sans-serif",
              fontSize: '14px',
              lineHeight: 1.45,
              maxHeight: '78vh',
              overflowY: 'auto'
            }}
          >
            {previewPage === 1 ? (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <div style={{ background: '#0072bc', color: '#fff', padding: '4px 7px', fontWeight: 700, fontSize: '12px', lineHeight: 1.1, textAlign: 'center', borderRadius: '2px' }}>
                      ไทย<br />ประกัน<br />ชีวิต
                    </div>
                    <div style={{ fontSize: '10px', lineHeight: 1.25, color: '#0066a4' }}>
                      <strong>บริษัท ไทยประกันชีวิต จำกัด (มหาชน)</strong><br />
                      123 ถนนรัชดาภิเษก เขตดินแดง กรุงเทพฯ 10400
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '11px', fontWeight: 600 }}>ปช.11 หน้า 1/2</div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: '#0066a4' }}>หนังสือเรียกร้องค่าสินไหมมรณกรรม</div>
                  </div>
                </div>

                <div style={{ border: '1.2px solid #0072bc' }}>
                  <div style={{ padding: '6px 8px', borderBottom: '1px solid #0072bc', color: '#c82333', fontSize: '12px' }}>
                    <strong>ส่วนที่ 1</strong> เพื่อประโยชน์ของท่านกรุณากรอกข้อมูลให้ครบถ้วนสมบูรณ์ พร้อมลงชื่อรับรองและลงชื่อยินยอมเปิดเผยข้อมูลส่วนบุคคล
                  </div>
                  <div style={{ padding: '8px 10px', borderBottom: '1px solid #0072bc' }}>
                    <div>ชื่อ-นามสกุลผู้เอาประกันภัย: <strong style={{ color: '#000' }}>{form.insuredName || '...........................'}</strong> | อายุ: <strong style={{ color: '#000' }}>{form.insuredAge || '.....'}</strong> | ปชช.: <strong style={{ color: '#000' }}>{form.insuredCitizenId || '..................'}</strong></div>
                    <div>วันที่มรณกรรม: <strong style={{ color: '#000' }}>{formatThaiShortDate(form.deathDate) || '...............'}</strong> เวลา: <strong style={{ color: '#000' }}>{form.deathTime || '.......'}</strong> สถานที่: <strong style={{ color: '#000' }}>{form.deathPlaceType === 'HOME' ? 'ที่บ้าน' : form.deathPlaceType === 'HOSPITAL' ? 'ที่โรงพยาบาล' : 'สถานที่เกิดเหตุ'}</strong></div>
                    <div>กรมธรรม์ บมจ.ไทยประกันชีวิต: <strong style={{ color: '#000' }}>{form.thaiLifePolicies || '-'}</strong></div>
                  </div>

                  <div style={{ padding: '8px 10px', borderBottom: '1px solid #0072bc' }}>
                    <span style={{ background: '#d9edf7', padding: '1px 8px', fontWeight: 700, marginRight: '6px' }}>
                      {form.deathCategory === 'NATURAL' ? 'กรณีมรณกรรมตามธรรมชาติ' : 'กรณีมรณกรรมผิดธรรมชาติ'}
                    </span>
                    {form.deathCategory === 'NATURAL' ? (
                      <div style={{ marginTop: '4px' }}>
                        <div>มรณกรรมจากโรค: <strong style={{ color: '#000' }}>{form.naturalDisease || '-'}</strong></div>
                        <div>รายละเอียด: <strong style={{ color: '#000' }}>{form.illnessDetail || '-'}</strong></div>
                        <div>เจ็บป่วยมานาน: <strong style={{ color: '#000' }}>{form.illnessDuration || '-'}</strong> | สถานพยาบาล: <strong style={{ color: '#000' }}>{form.hospitalsTreated || '-'}</strong></div>
                      </div>
                    ) : (
                      <div style={{ marginTop: '4px' }}>
                        <div>ประเภทมรณกรรมผิดธรรมชาติ: <strong style={{ color: '#000' }}>{UNNATURAL_TYPE_LABELS[form.unnaturalType] || form.unnaturalType}</strong></div>
                        <div>วันที่เกิดเหตุ: <strong style={{ color: '#000' }}>{formatThaiShortDate(form.incidentDate) || '-'}</strong> เวลา: <strong style={{ color: '#000' }}>{form.incidentTime || '-'}</strong> | สาเหตุ: <strong style={{ color: '#000' }}>{form.incidentCause || '-'}</strong></div>
                        <div>สถานที่เกิดเหตุ: <strong style={{ color: '#000' }}>{form.incidentPlace || '-'}</strong></div>
                        <div>รายละเอียดการเกิดเหตุ: <strong style={{ color: '#000' }}>{form.incidentDetail || '-'}</strong></div>
                        <div>แจ้งความ: <strong style={{ color: '#000' }}>{form.policeReported === 'YES' ? `มี (${form.policeStation || '-'})` : 'ไม่มี'}</strong></div>
                      </div>
                    )}
                  </div>

                  <div style={{ padding: '8px 10px' }}>
                    <div style={{ fontSize: '12.5px', marginBottom: '6px' }}>
                      ลงชื่อ <strong>X</strong> ................................. ผู้รับประโยชน์/ผู้เรียกร้อง วันที่ <strong style={{ color: '#000' }}>{formatThaiShortDate(form.claimantSignDate)}</strong>
                    </div>
                    <div style={{ fontSize: '12.5px', paddingLeft: '36px' }}>
                      (<strong style={{ color: '#000' }}>{form.beneficiaryName || '........................'}</strong>) เบอร์โทร <strong style={{ color: '#000' }}>{form.beneficiaryPhone || '................'}</strong>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <div style={{ background: '#0072bc', color: '#fff', padding: '4px 7px', fontWeight: 700, fontSize: '12px', lineHeight: 1.1, textAlign: 'center', borderRadius: '2px' }}>
                    ไทย<br />ประกัน<br />ชีวิต
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '11px', border: '1px solid #0072bc', padding: '1px 8px', display: 'inline-block' }}>หนังสือเรียกร้องหนึ่งฉบับต่อผู้รับประโยชน์หนึ่งคน</div>
                    <div style={{ fontSize: '11px', fontWeight: 600 }}>ปช.11 หน้า 2/2</div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: '#0066a4' }}>หนังสือเรียกร้องค่าสินไหมมรณกรรม</div>
                  </div>
                </div>

                <div style={{ border: '1.2px solid #0072bc' }}>
                  <div style={{ padding: '8px 10px', borderBottom: '1px solid #0072bc' }}>
                    <div>ผู้เอาประกันภัย: <strong style={{ color: '#000' }}>{form.insuredName || '-'}</strong> | กรมธรรม์ที่: <strong style={{ color: '#000' }}>{form.thaiLifePolicies || '-'}</strong></div>
                  </div>
                  <div style={{ padding: '8px 10px', borderBottom: '1px solid #0072bc' }}>
                    <div>ผู้รับประโยชน์: <strong style={{ color: '#000' }}>{form.beneficiaryName || '-'}</strong> | อายุ: <strong style={{ color: '#000' }}>{form.beneficiaryAge || '-'}</strong> | ปชช.: <strong style={{ color: '#000' }}>{form.beneficiaryCitizenId || '-'}</strong></div>
                    <div>อาชีพ: <strong style={{ color: '#000' }}>{form.beneficiaryOccupation || '-'}</strong> | โทร: <strong style={{ color: '#000' }}>{form.beneficiaryPhone || '-'}</strong></div>
                    <div>ที่อยู่: <strong style={{ color: '#000' }}>{[form.benHouseNo, form.benMoo ? `หมู่ ${form.benMoo}` : '', form.benRoad, form.benSubdistrict, form.benDistrict, form.benProvince, form.benPostcode].filter(Boolean).join(' ') || '-'}</strong></div>
                  </div>
                  <div style={{ padding: '8px 10px', borderBottom: '1px solid #0072bc' }}>
                    <span style={{ background: '#d9edf7', padding: '1px 8px', fontWeight: 700, marginRight: '6px' }}>การรับเงิน</span>
                    {form.paymentMethod === 'TRANSFER' ? (
                      <span>โอนเข้าบัญชี <strong style={{ color: '#000' }}>{form.bankName || '-'}</strong> ชื่อบัญชี <strong style={{ color: '#000' }}>{form.bankAccountName || '-'}</strong> เลขที่ <strong style={{ color: '#000' }}>{form.bankAccountNo || '-'}</strong></span>
                    ) : (
                      <span><strong style={{ color: '#000' }}>{form.paymentMethod === 'CHEQUE_MAIL' ? 'ส่งเช็คตามที่อยู่ปัจจุบัน' : form.paymentMethod === 'CHEQUE_AGENT' ? 'ให้ตัวแทนรับเช็ค' : `รับเงินที่สาขา ${form.pickupBranch || '-'}`}</strong></span>
                    )}
                  </div>
                  <div style={{ background: '#d9edf7', textAlign: 'center', fontWeight: 700, padding: '2px', borderBottom: '1px solid #0072bc' }}>
                    หนังสือให้ความยินยอม (ฉบับเต็มปรากฏครบถ้วนเมื่อสั่งพิมพ์ A4)
                  </div>
                  <div style={{ padding: '8px 10px', fontSize: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', marginTop: '6px' }}>
                      <div>ลงชื่อ <strong>X</strong> .....................<br />({form.beneficiaryName || 'ผู้รับประโยชน์/ผู้เรียกร้อง'})</div>
                      <div>ลงชื่อ ..................... พยาน<br />({form.witness1Name || 'พยาน 1'})</div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


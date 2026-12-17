// app/beneficiary-form/page.js - ระบบจัดทำหนังสือแสดงเจตนาระบุตัวผู้รับเงินค่าสินไหมทดแทนประกันชีวิต (พิมพ์ A4)
'use client';

import { useState, useEffect } from 'react';
import {
  FileSignature,
  Printer,
  Plus,
  Trash2,
  RotateCcw,
  User,
  Users,
  CheckCircle2,
  Scale,
  Info
} from 'lucide-react';
import { ToggleSwitch, QuantityStepper, SwipeableItem, triggerUndoToast } from '@/components/MicroUX';

const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];

function toThaiNum(val) {
  return String(val ?? '').replace(/\d/g, (d) => THAI_DIGITS[Number(d)]);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createEmptyBeneficiary(id) {
  return {
    id,
    fullName: '',
    houseNo: '',
    moo: '',
    road: '',
    subdistrict: '',
    district: '',
    province: '',
    share: ''
  };
}

function getInitialFormState(unitName = '') {
  const now = new Date();
  return {
    writtenAt: unitName || '',
    day: String(now.getDate()),
    month: THAI_MONTHS[now.getMonth()],
    buddhistYear: String(now.getFullYear() + 543),
    declarantName: '',
    birthAddress: '',
    birthMoo: '',
    birthSubdistrict: '',
    birthDistrict: '',
    birthProvince: '',
    occupation: 'รับราชการทหาร',
    position: '',
    unit: unitName || '',
    beneficiaries: [
      createEmptyBeneficiary(1),
      createEmptyBeneficiary(2),
      createEmptyBeneficiary(3)
    ],
    witness1Name: '',
    witness2Name: ''
  };
}

export default function BeneficiaryFormPage() {
  const [form, setForm] = useState(() => getInitialFormState(''));
  const [useThaiDigits, setUseThaiDigits] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('rta_user');
      if (saved) {
        const u = JSON.parse(saved);
        setCurrentUser(u);
        if (u?.unitName) {
          setForm((prev) => ({
            ...prev,
            writtenAt: prev.writtenAt || u.unitName,
            unit: prev.unit || u.unitName
          }));
        }
      }
    } catch {}
  }, []);

  const fmt = (v) => {
    const s = String(v ?? '').trim();
    if (!s) return '';
    return useThaiDigits ? toThaiNum(s) : s;
  };

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const updateBeneficiary = (idx, key, value) => {
    setForm((prev) => {
      const next = [...prev.beneficiaries];
      next[idx] = { ...next[idx], [key]: value };
      return { ...prev, beneficiaries: next };
    });
  };

  const handleAddBeneficiary = () => {
    setForm((prev) => ({
      ...prev,
      beneficiaries: [...prev.beneficiaries, createEmptyBeneficiary(Date.now())]
    }));
  };

  const handleRemoveBeneficiary = (idx) => {
    let removedItem = null;
    setForm((prev) => {
      if (prev.beneficiaries.length <= 1) return prev;
      removedItem = prev.beneficiaries[idx];
      return {
        ...prev,
        beneficiaries: prev.beneficiaries.filter((_, i) => i !== idx)
      };
    });
    if (removedItem) {
      const snapshot = removedItem;
      const insertAt = idx;
      triggerUndoToast({
        message: `ลบผู้รับเงิน${snapshot.fullName ? ` "${snapshot.fullName}"` : `คนที่ ${idx + 1}`} แล้ว`,
        durationMs: 5000,
        onUndo: () => {
          setForm((prev) => {
            const next = [...prev.beneficiaries];
            const safeIdx = Math.min(insertAt, next.length);
            next.splice(safeIdx, 0, snapshot);
            return { ...prev, beneficiaries: next };
          });
        }
      });
    }
  };

  const handleSetBeneficiaryCount = (nextCount) => {
    setForm((prev) => {
      const current = prev.beneficiaries;
      if (nextCount === current.length) return prev;
      if (nextCount > current.length) {
        const extra = Array.from({ length: nextCount - current.length }, (_, i) =>
          createEmptyBeneficiary(Date.now() + i)
        );
        return { ...prev, beneficiaries: [...current, ...extra] };
      }
      return { ...prev, beneficiaries: current.slice(0, Math.max(1, nextCount)) };
    });
  };

  const handleSplitSharesEqually = () => {
    setForm((prev) => {
      const filledCount = prev.beneficiaries.filter((b) => b.fullName.trim()).length;
      const count = filledCount > 0 ? filledCount : prev.beneficiaries.length;
      if (count <= 0) return prev;
      const shareText = count === 1 ? 'ทั้งหมด (100%)' : `1 ใน ${count} ส่วนเท่ากัน`;
      return {
        ...prev,
        beneficiaries: prev.beneficiaries.map((b, i) => {
          if (filledCount > 0 && !b.fullName.trim()) return { ...b, share: '' };
          if (filledCount === 0 && i >= count) return b;
          return { ...b, share: shareText };
        })
      };
    });
  };

  const handleReset = () => {
    if (!confirm('ยืนยันการล้างข้อมูลในแบบฟอร์มทั้งหมดเพื่อกรอกใหม่หรือไม่?')) return;
    setForm(getInitialFormState(currentUser?.unitName || ''));
  };

  // สร้าง HTML เอกสาร A4 ตามแบบฟอร์มทางการของ ทบ. (TH Sarabun New พอดี 1 หน้า A4)
  const handlePrintA4 = () => {
    const dVal = (v) => escapeHtml(fmt(v));
    const fieldSpan = (val, flexGrow = 1, align = 'center') =>
      `<span class="dot-field" style="flex:${flexGrow} 1 0;text-align:${align};">${dVal(val) || '&nbsp;'}</span>`;

    const beneficiaryBlocks = form.beneficiaries
      .map((b, idx) => {
        const numLabel = fmt(idx + 1);
        return `
          <div class="ben-block">
            <div class="line">
              <span>(${numLabel})</span>${fieldSpan(b.fullName, 3.6, 'left')}<span>ซึ่งมีภูมิลำเนาบ้านเลขที่</span>${fieldSpan(b.houseNo, 0.9)}<span>หมู่ที่</span>${fieldSpan(b.moo, 0.7)}
            </div>
            <div class="line">
              <span>ถนน</span>${fieldSpan(b.road, 1.5, 'left')}<span>ตำบล</span>${fieldSpan(b.subdistrict, 1.4, 'left')}<span>อำเภอ</span>${fieldSpan(b.district, 1.4, 'left')}
            </div>
            <div class="line">
              <span>จังหวัด</span>${fieldSpan(b.province, 2.3, 'left')}<span>อัตราส่วน</span>${fieldSpan(b.share, 1.8)}<span>ส่วน</span>
            </div>
          </div>
        `;
      })
      .join('');

    const declarantBracket = dVal(form.declarantName);
    const witness1Bracket = dVal(form.witness1Name);
    const witness2Bracket = dVal(form.witness2Name);

    const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>หนังสือแสดงเจตนาระบุตัวผู้รับเงินค่าสินไหมทดแทนประกันชีวิต</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    @page {
      size: A4 portrait;
      margin: 1.5cm 2cm 1.5cm 3cm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      background: #fff;
      color: #000;
      font-family: 'TH Sarabun New', 'THSarabunNew', 'TH SarabunPSK', 'Sarabun', sans-serif;
      font-size: 14.5pt;
      line-height: 1.28;
    }
    .page {
      width: 100%;
      max-width: 160mm;
      margin: 0 auto;
    }
    .doc-title {
      text-align: center;
      font-size: 16.5pt;
      font-weight: 700;
      margin: 0 0 6px 0;
      line-height: 1.25;
    }
    .top-right {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      margin-bottom: 4px;
    }
    .line {
      display: flex;
      flex-wrap: nowrap;
      align-items: baseline;
      width: 100%;
      margin-bottom: 1px;
      gap: 2px;
    }
    .line > span:not(.dot-field) {
      white-space: nowrap;
      flex-shrink: 0;
    }
    .line-indent {
      padding-left: 34px;
    }
    .para-text {
      text-align: justify;
      margin: 1px 0 3px 0;
    }
    .dot-field {
      display: inline-block;
      min-width: 18px;
      border-bottom: 1px dotted #000;
      padding: 0 3px;
      line-height: 1.15;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .ben-block {
      margin-top: 2px;
    }
    .etc-line {
      text-align: center;
      margin: 3px 0 5px 0;
      font-weight: 600;
    }
    .sig-section {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      margin: 4px 0 6px 0;
      padding-right: 10px;
    }
    .sig-block {
      width: 265px;
      margin-bottom: 5px;
    }
    .sig-row {
      display: flex;
      align-items: baseline;
    }
    .sig-label-left {
      width: 46px;
      text-align: right;
      padding-right: 4px;
      white-space: nowrap;
    }
    .sig-line {
      flex: 1;
      border-bottom: 1px dotted #000;
      text-align: center;
      min-height: 16px;
    }
    .sig-label-right {
      width: 82px;
      padding-left: 4px;
      white-space: nowrap;
    }
    .sig-name-row {
      display: flex;
      align-items: baseline;
      padding-left: 38px;
      padding-right: 74px;
      margin-top: 1px;
    }
    .sig-name-inner {
      flex: 1;
      border-bottom: 1px dotted #000;
      text-align: center;
      min-height: 16px;
    }
    .notes {
      margin-top: 4px;
      font-size: 13.5pt;
      line-height: 1.24;
    }
    .notes-title {
      text-decoration: underline;
      font-weight: 600;
      margin-bottom: 2px;
    }
    .note-item {
      display: flex;
      align-items: flex-start;
      padding-left: 28px;
      margin-bottom: 1px;
    }
    .note-num {
      width: 22px;
      flex-shrink: 0;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="page" id="a4-page">
    <div class="doc-title">หนังสือแสดงเจตนาระบุตัวผู้รับเงินค่าสินไหมทดแทนประกันชีวิต</div>

    <div class="top-right">
      <div style="width: 260px; display:flex; align-items:baseline; gap:2px;">
        <span style="white-space:nowrap;">เขียนที่</span>${fieldSpan(form.writtenAt, 1, 'left')}
      </div>
      <div style="width: 300px; display:flex; align-items:baseline; gap:2px; margin-top:1px;">
        <span style="white-space:nowrap;">วันที่</span>${fieldSpan(form.day, 0.7)}
        <span style="white-space:nowrap;">เดือน</span>${fieldSpan(form.month, 1.8)}
        <span style="white-space:nowrap;">พ.ศ.</span>${fieldSpan(form.buddhistYear, 0.9)}
      </div>
    </div>

    <div class="line line-indent">
      <span>ข้าพเจ้า</span>${fieldSpan(form.declarantName, 2.2, 'left')}<span>ภูมิลำเนาบ้านเกิด</span>${fieldSpan(form.birthAddress, 1.3, 'left')}
    </div>
    <div class="line">
      <span>หมู่ที่</span>${fieldSpan(form.birthMoo, 0.6)}<span>ตำบล/แขวง</span>${fieldSpan(form.birthSubdistrict, 1.4, 'left')}<span>อำเภอ/เขต</span>${fieldSpan(form.birthDistrict, 1.4, 'left')}<span>จังหวัด</span>${fieldSpan(form.birthProvince, 1.3, 'left')}
    </div>
    <div class="line">
      <span>อาชีพ</span>${fieldSpan(form.occupation, 1.8, 'left')}<span>ตำแหน่ง</span>${fieldSpan(form.position, 2.2, 'left')}
    </div>
    <div class="line">
      <span>สังกัด</span>${fieldSpan(form.unit, 2.2, 'left')}<span>ขอแสดงเจตนาระบุตัวผู้รับเงินค่าสินไหมทดแทน</span>
    </div>
    <div class="para-text">
      ประกันชีวิตโดยหนังสือนี้ว่า ในกรณีที่ข้าพเจ้าถึงแก่ความตายในระหว่างรับราชการ และทางราชการจะต้องจ่ายเงินค่าสินไหมทดแทนประกันชีวิตตามระเบียบที่กำหนด ข้าพเจ้าประสงค์ให้จ่ายเงินค่าสินไหมทดแทนประกันชีวิตให้แก่
    </div>

    ${beneficiaryBlocks}

    <div class="etc-line">ฯลฯ</div>

    <div class="sig-section">
      <div class="sig-block">
        <div class="sig-row">
          <span class="sig-label-left">(ลงชื่อ)</span>
          <span class="sig-line">&nbsp;</span>
          <span class="sig-label-right">ผู้แสดงเจตนา</span>
        </div>
        <div class="sig-name-row">
          <span>(</span>
          <span class="sig-name-inner">${declarantBracket || '&nbsp;'}</span>
          <span>)</span>
        </div>
      </div>

      <div class="sig-block">
        <div class="sig-row">
          <span class="sig-label-left">(ลงชื่อ)</span>
          <span class="sig-line">&nbsp;</span>
          <span class="sig-label-right">พยาน</span>
        </div>
        <div class="sig-name-row">
          <span>(</span>
          <span class="sig-name-inner">${witness1Bracket || '&nbsp;'}</span>
          <span>)</span>
        </div>
      </div>

      <div class="sig-block">
        <div class="sig-row">
          <span class="sig-label-left">(ลงชื่อ)</span>
          <span class="sig-line">&nbsp;</span>
          <span class="sig-label-right">พยาน</span>
        </div>
        <div class="sig-name-row">
          <span>(</span>
          <span class="sig-name-inner">${witness2Bracket || '&nbsp;'}</span>
          <span>)</span>
        </div>
      </div>
    </div>

    <div class="notes">
      <div class="notes-title">หมายเหตุ</div>
      <div class="note-item">
        <span class="note-num">${fmt(1)}.</span>
        <span>ให้ระบุชื่อผู้รับเงินค่าสินไหมทดแทนประกันชีวิต ถ้าประสงค์จะระบุตัวผู้รับเงินเกินกว่า ${fmt(1)} คน ขอให้ระบุอัตราส่วนที่จะให้แต่ละคนรับด้วย</span>
      </div>
      <div class="note-item">
        <span class="note-num">${fmt(2)}.</span>
        <span>ผู้ที่ลงชื่อเป็นพยานจะต้องเป็นผู้บังคับบัญชาตามลำดับชั้นอย่างน้อย ${fmt(1)} คน</span>
      </div>
      <div class="note-item">
        <span class="note-num">${fmt(3)}.</span>
        <span>หนังสือแสดงเจตนาให้หน่วยต้นสังกัดระดับกองพันหรือเทียบเท่าเป็นหน่วยดำเนินการและเก็บรักษาไว้เป็นหลักฐาน โดยเก็บไว้ในสมุดประวัติหรือแฟ้มประวัติ และเมื่อมีการย้ายหน่วยก็ให้ส่งหนังสือดังกล่าวตามไปด้วย</span>
      </div>
      <div class="note-item">
        <span class="note-num">${fmt(4)}.</span>
        <span>การเปลี่ยนแปลงผู้รับเงินค่าสินไหมทดแทนภายหลังให้ทำโดยวิธีเขียนคำร้องขอเปลี่ยนแปลงตัวผู้รับเงินค่าสินไหมทดแทน</span>
      </div>
      <div class="note-item">
        <span class="note-num">${fmt(5)}.</span>
        <span>หนังสือแสดงเจตนาระบุตัวผู้รับเงินค่าสินไหมทดแทนประกันชีวิตสามารถใช้ได้ทั้ง ${fmt(4)} กรมธรรม์ (พิทักษ์พล, พิทักษ์พลพิเศษ, ภัยสงคราม และพิทักษ์พล กห.)</span>
      </div>
    </div>
  </div>
  <script>
    window.onload = function () {
      try {
        var page = document.getElementById('a4-page');
        var maxPrintPx = 990; // ความสูงปลอดภัย 1 แผ่น A4 สำหรับขอบบน-ล่าง 1.5 cm (26.7 cm)
        if (page && page.scrollHeight > maxPrintPx) {
          var scale = Math.max(0.72, Math.floor((maxPrintPx / page.scrollHeight) * 100) / 100);
          page.style.zoom = String(scale);
        }
      } catch (e) {}
      setTimeout(function () { window.print(); }, 350);
    };
  </script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=920,height=1100');
    if (!win) {
      alert('เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัปสำหรับเว็บไซต์นี้เพื่อสั่งพิมพ์เอกสาร A4');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const previewDotStyle = {
    display: 'inline-block',
    borderBottom: '1px dotted #111',
    padding: '0 4px',
    minHeight: '18px',
    color: '#0f172a',
    fontWeight: 600
  };

  return (
    <div className="container" style={{ paddingTop: '24px', paddingBottom: '48px' }}>
      {/* Header */}
      <div
        className="glass-panel"
        style={{
          padding: '22px 26px',
          marginBottom: '22px',
          borderLeft: '4px solid var(--gold-primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px'
        }}
      >
        <div>
          <h1 style={{ fontSize: '21px', margin: 0, display: 'flex', alignItems: 'center', gap: '10px', color: '#fff' }}>
            <FileSignature size={24} color="var(--gold-primary)" />
            <span>จัดทำหนังสือแสดงเจตนาระบุตัวผู้รับเงินค่าสินไหมทดแทนประกันชีวิต</span>
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: 'var(--text-muted)' }}>
            กรอกข้อมูลตามแบบฟอร์มทางการของ ทบ. ตรวจสอบพรีวิวและสั่งพิมพ์ลงกระดาษ A4 เพื่อนำไปลงลายมือชื่อผู้แสดงเจตนาและพยาน
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{
            padding: '5px 12px',
            borderRadius: '10px',
            background: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid var(--border-glass)'
          }}>
            <ToggleSwitch
              checked={useThaiDigits}
              onChange={setUseThaiDigits}
              label={useThaiDigits ? 'เลขไทย (๑๒๓)' : 'เลขอารบิก (123)'}
            />
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '12.5px', color: '#fca5a5', borderColor: 'rgba(239, 68, 68, 0.4)' }}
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
            <span>พิมพ์เอกสาร A4 (สำหรับลงลายมือชื่อ)</span>
          </button>
        </div>
      </div>

      {/* Main Split Layout: Form Left | Live A4 Preview Right */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '22px', alignItems: 'start' }}>
        {/* Left: Input Form */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Section 1: Header & Declarant */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <h2 style={{ fontSize: '16px', margin: '0 0 14px', color: 'var(--gold-light)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <User size={17} color="var(--gold-primary)" />
              <span>1. ข้อมูลผู้แสดงเจตนาและสถานที่จัดทำ</span>
            </h2>

            <div className="form-group">
              <label className="form-label">เขียนที่ (สถานที่จัดทำเอกสาร / หน่วยต้นสังกัด)</label>
              <input
                type="text"
                className="form-input"
                placeholder="เช่น กองพันทหารราบที่ 1 กรมทหารราบที่ 9"
                value={form.writtenAt}
                onChange={(e) => updateField('writtenAt', e.target.value)}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr 1fr', gap: '10px', marginBottom: '14px' }}>
              <div>
                <label className="form-label">วันที่</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.day}
                  onChange={(e) => updateField('day', e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">เดือน</label>
                <select
                  className="form-select"
                  value={form.month}
                  onChange={(e) => updateField('month', e.target.value)}
                >
                  {THAI_MONTHS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">พ.ศ.</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.buddhistYear}
                  onChange={(e) => updateField('buddhistYear', e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label required">ข้าพเจ้า (ยศ / คำนำหน้านาม ชื่อ - นามสกุล)</label>
              <input
                type="text"
                className="form-input"
                placeholder="เช่น ส.อ. สมชาย ใจดี"
                value={form.declarantName}
                onChange={(e) => updateField('declarantName', e.target.value)}
              />
            </div>

            <div className="grid-cols-2" style={{ gap: '10px', marginBottom: '12px' }}>
              <div>
                <label className="form-label">ภูมิลำเนาบ้านเกิด (บ้านเลขที่)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="เช่น 123/4"
                  value={form.birthAddress}
                  onChange={(e) => updateField('birthAddress', e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">หมู่ที่</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="เช่น 5"
                  value={form.birthMoo}
                  onChange={(e) => updateField('birthMoo', e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '12px' }}>
              <div>
                <label className="form-label">ตำบล/แขวง</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.birthSubdistrict}
                  onChange={(e) => updateField('birthSubdistrict', e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">อำเภอ/เขต</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.birthDistrict}
                  onChange={(e) => updateField('birthDistrict', e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">จังหวัด</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.birthProvince}
                  onChange={(e) => updateField('birthProvince', e.target.value)}
                />
              </div>
            </div>

            <div className="grid-cols-2" style={{ gap: '10px', marginBottom: '12px' }}>
              <div>
                <label className="form-label">อาชีพ</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.occupation}
                  onChange={(e) => updateField('occupation', e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">ตำแหน่ง</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="เช่น เสมียนกำลังพล"
                  value={form.position}
                  onChange={(e) => updateField('position', e.target.value)}
                />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">สังกัด (หน่วยต้นสังกัด)</label>
              <input
                type="text"
                className="form-input"
                placeholder="เช่น ร.9 พัน.1"
                value={form.unit}
                onChange={(e) => updateField('unit', e.target.value)}
              />
            </div>
          </div>

          {/* Section 2: Beneficiaries */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
              <h2 style={{ fontSize: '16px', margin: 0, color: 'var(--cyan-accent)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={17} color="var(--cyan-accent)" />
                <span>2. ผู้รับเงินค่าสินไหมทดแทน ({form.beneficiaries.length} รายการ)</span>
              </h2>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <QuantityStepper
                  value={form.beneficiaries.length}
                  min={1}
                  max={10}
                  onChange={handleSetBeneficiaryCount}
                  unit="คน"
                />
                <button
                  type="button"
                  onClick={handleSplitSharesEqually}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '12px', gap: '5px' }}
                  title="กำหนดอัตราส่วนแบ่งเท่ากันให้ผู้รับผลประโยชน์ทุกคนที่กรอกชื่อแล้ว"
                >
                  <Scale size={13} />
                  <span>แบ่งเท่ากัน</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddBeneficiary}
                  className="btn btn-primary btn-sm"
                  style={{ fontSize: '12px', gap: '5px' }}
                >
                  <Plus size={14} />
                  <span>เพิ่มผู้รับเงิน</span>
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {form.beneficiaries.map((b, idx) => (
                <SwipeableItem
                  key={b.id}
                  disabled={form.beneficiaries.length <= 1}
                  actionLabel="ลบ"
                  onAction={() => handleRemoveBeneficiary(idx)}
                >
                <div
                  style={{
                    padding: '14px',
                    borderRadius: '10px',
                    background: 'rgba(13, 33, 29, 0.92)',
                    border: '1px solid var(--border-glass)'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <span className="badge badge-blue" style={{ fontSize: '11.5px' }}>
                      ผู้รับเงินคนที่ ({fmt(idx + 1)})
                    </span>
                    {form.beneficiaries.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveBeneficiary(idx)}
                        className="btn btn-danger btn-sm"
                        style={{ padding: '3px 8px', fontSize: '11.5px' }}
                      >
                        <Trash2 size={12} />
                        <span>ลบ</span>
                      </button>
                    )}
                  </div>

                  <div className="form-group" style={{ marginBottom: '10px' }}>
                    <label className="form-label">ชื่อ - นามสกุล ผู้รับเงินค่าสินไหม</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="เช่น นางสมหญิง ใจดี (มารดา/คู่สมรส)"
                      value={b.fullName}
                      onChange={(e) => updateBeneficiary(idx, 'fullName', e.target.value)}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 0.7fr 1.3fr', gap: '8px', marginBottom: '8px' }}>
                    <div>
                      <label className="form-label" style={{ fontSize: '11.5px' }}>บ้านเลขที่</label>
                      <input
                        type="text"
                        className="form-input"
                        value={b.houseNo}
                        onChange={(e) => updateBeneficiary(idx, 'houseNo', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '11.5px' }}>หมู่ที่</label>
                      <input
                        type="text"
                        className="form-input"
                        value={b.moo}
                        onChange={(e) => updateBeneficiary(idx, 'moo', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '11.5px' }}>ถนน</label>
                      <input
                        type="text"
                        className="form-input"
                        value={b.road}
                        onChange={(e) => updateBeneficiary(idx, 'road', e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                    <div>
                      <label className="form-label" style={{ fontSize: '11.5px' }}>ตำบล</label>
                      <input
                        type="text"
                        className="form-input"
                        value={b.subdistrict}
                        onChange={(e) => updateBeneficiary(idx, 'subdistrict', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '11.5px' }}>อำเภอ</label>
                      <input
                        type="text"
                        className="form-input"
                        value={b.district}
                        onChange={(e) => updateBeneficiary(idx, 'district', e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '8px' }}>
                    <div>
                      <label className="form-label" style={{ fontSize: '11.5px' }}>จังหวัด</label>
                      <input
                        type="text"
                        className="form-input"
                        value={b.province}
                        onChange={(e) => updateBeneficiary(idx, 'province', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label" style={{ fontSize: '11.5px' }}>อัตราส่วน (ส่วน)</label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="เช่น 1 ใน 2 หรือ 50%"
                        value={b.share}
                        onChange={(e) => updateBeneficiary(idx, 'share', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
                </SwipeableItem>
              ))}
            </div>
          </div>

          {/* Section 3: Witnesses */}
          <div className="glass-panel" style={{ padding: '20px' }}>
            <h2 style={{ fontSize: '16px', margin: '0 0 12px', color: 'var(--emerald-success)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CheckCircle2 size={17} color="var(--emerald-success)" />
              <span>3. รายชื่อพยาน (สำหรับพิมพ์ในวงเล็บใต้ลายมือชื่อ)</span>
            </h2>
            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Info size={13} color="var(--gold-primary)" />
              <span>ผู้ที่ลงชื่อเป็นพยานจะต้องเป็นผู้บังคับบัญชาตามลำดับชั้นอย่างน้อย 1 คน</span>
            </div>
            <div className="grid-cols-2" style={{ gap: '10px' }}>
              <div>
                <label className="form-label">พยานคนที่ 1 (ผบช.ตามลำดับชั้น)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="เช่น ร.อ. วีระ กล้าหาญ"
                  value={form.witness1Name}
                  onChange={(e) => updateField('witness1Name', e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">พยานคนที่ 2</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="เช่น จ.ส.อ. มานะ อดทน"
                  value={form.witness2Name}
                  onChange={(e) => updateField('witness2Name', e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Live A4 Paper Preview */}
        <div className="glass-panel" style={{ padding: '18px', position: 'sticky', top: '80px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--gold-light)' }}>
              📄 พรีวิวตัวอย่างเอกสารขนาด A4 (ตามแบบฟอร์ม ทบ.)
            </div>
            <button
              type="button"
              onClick={handlePrintA4}
              className="btn btn-primary btn-sm"
              style={{ gap: '6px' }}
            >
              <Printer size={14} />
              <span>สั่งพิมพ์ A4</span>
            </button>
          </div>

          <div
            style={{
              background: '#ffffff',
              color: '#111827',
              borderRadius: '6px',
              padding: '28px 26px',
              boxShadow: '0 10px 35px rgba(0, 0, 0, 0.45)',
              fontFamily: "'TH Sarabun New', 'THSarabunNew', 'TH SarabunPSK', 'Sarabun', sans-serif",
              fontSize: '15px',
              lineHeight: 1.55,
              maxHeight: '78vh',
              overflowY: 'auto'
            }}
          >
            <div style={{ textAlign: 'center', fontWeight: 700, fontSize: '14.5px', marginBottom: '10px', color: '#000' }}>
              หนังสือแสดงเจตนาระบุตัวผู้รับเงินค่าสินไหมทดแทนประกันชีวิต
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', marginBottom: '8px', fontSize: '12px' }}>
              <div>
                เขียนที่ <span style={{ ...previewDotStyle, minWidth: '150px' }}>{fmt(form.writtenAt)}</span>
              </div>
              <div style={{ marginTop: '2px' }}>
                วันที่ <span style={{ ...previewDotStyle, minWidth: '32px', textAlign: 'center' }}>{fmt(form.day)}</span>{' '}
                เดือน <span style={{ ...previewDotStyle, minWidth: '75px', textAlign: 'center' }}>{fmt(form.month)}</span>{' '}
                พ.ศ. <span style={{ ...previewDotStyle, minWidth: '42px', textAlign: 'center' }}>{fmt(form.buddhistYear)}</span>
              </div>
            </div>

            <div style={{ textIndent: '28px' }}>
              ข้าพเจ้า <span style={{ ...previewDotStyle, minWidth: '170px' }}>{fmt(form.declarantName)}</span>{' '}
              ภูมิลำเนาบ้านเกิด <span style={{ ...previewDotStyle, minWidth: '110px' }}>{fmt(form.birthAddress)}</span>
            </div>
            <div>
              หมู่ที่ <span style={{ ...previewDotStyle, minWidth: '36px', textAlign: 'center' }}>{fmt(form.birthMoo)}</span>{' '}
              ตำบล/แขวง <span style={{ ...previewDotStyle, minWidth: '90px' }}>{fmt(form.birthSubdistrict)}</span>{' '}
              อำเภอ/เขต <span style={{ ...previewDotStyle, minWidth: '90px' }}>{fmt(form.birthDistrict)}</span>{' '}
              จังหวัด <span style={{ ...previewDotStyle, minWidth: '85px' }}>{fmt(form.birthProvince)}</span>
            </div>
            <div>
              อาชีพ <span style={{ ...previewDotStyle, minWidth: '150px' }}>{fmt(form.occupation)}</span>{' '}
              ตำแหน่ง <span style={{ ...previewDotStyle, minWidth: '170px' }}>{fmt(form.position)}</span>
            </div>
            <div>
              สังกัด <span style={{ ...previewDotStyle, minWidth: '165px' }}>{fmt(form.unit)}</span>{' '}
              ขอแสดงเจตนาระบุตัวผู้รับเงินค่าสินไหมทดแทนประกันชีวิตโดยหนังสือนี้ว่า ในกรณีที่ข้าพเจ้าถึงแก่ความตายในระหว่างรับราชการ และทางราชการจะต้องจ่ายเงินค่าสินไหมทดแทนประกันชีวิตตามระเบียบที่กำหนด ข้าพเจ้าประสงค์ให้จ่ายเงินค่าสินไหมทดแทนประกันชีวิตให้แก่
            </div>

            <div style={{ marginTop: '6px' }}>
              {form.beneficiaries.map((b, idx) => (
                <div key={b.id} style={{ marginBottom: '4px' }}>
                  <div>
                    ({fmt(idx + 1)}) <span style={{ ...previewDotStyle, minWidth: '175px' }}>{fmt(b.fullName)}</span>{' '}
                    ซึ่งมีภูมิลำเนาบ้านเลขที่ <span style={{ ...previewDotStyle, minWidth: '48px', textAlign: 'center' }}>{fmt(b.houseNo)}</span>{' '}
                    หมู่ที่ <span style={{ ...previewDotStyle, minWidth: '34px', textAlign: 'center' }}>{fmt(b.moo)}</span>
                  </div>
                  <div>
                    ถนน <span style={{ ...previewDotStyle, minWidth: '110px' }}>{fmt(b.road)}</span>{' '}
                    ตำบล <span style={{ ...previewDotStyle, minWidth: '105px' }}>{fmt(b.subdistrict)}</span>{' '}
                    อำเภอ <span style={{ ...previewDotStyle, minWidth: '100px' }}>{fmt(b.district)}</span>
                  </div>
                  <div>
                    จังหวัด <span style={{ ...previewDotStyle, minWidth: '165px' }}>{fmt(b.province)}</span>{' '}
                    อัตราส่วน <span style={{ ...previewDotStyle, minWidth: '110px', textAlign: 'center' }}>{fmt(b.share)}</span> ส่วน
                  </div>
                </div>
              ))}
            </div>

            <div style={{ textAlign: 'center', fontWeight: 600, margin: '6px 0' }}>ฯลฯ</div>

            {/* Signatures */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px', margin: '10px 0 12px', paddingRight: '8px' }}>
              {[
                { label: 'ผู้แสดงเจตนา', name: form.declarantName },
                { label: 'พยาน', name: form.witness1Name },
                { label: 'พยาน', name: form.witness2Name }
              ].map((sig, i) => (
                <div key={i} style={{ width: '235px' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                    <span>(ลงชื่อ)</span>
                    <span style={{ ...previewDotStyle, flex: 1 }}>&nbsp;</span>
                    <span style={{ minWidth: '68px' }}>{sig.label}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', paddingLeft: '36px', paddingRight: '64px' }}>
                    <span>(</span>
                    <span style={{ ...previewDotStyle, flex: 1, textAlign: 'center' }}>{fmt(sig.name)}</span>
                    <span>)</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Official Notes */}
            <div style={{ fontSize: '11.5px', lineHeight: 1.5, borderTop: '1px dashed #cbd5e1', paddingTop: '8px' }}>
              <div style={{ textDecoration: 'underline', fontWeight: 700, marginBottom: '3px' }}>หมายเหตุ</div>
              <div style={{ paddingLeft: '16px' }}>
                {fmt(1)}. ให้ระบุชื่อผู้รับเงินค่าสินไหมทดแทนประกันชีวิต ถ้าประสงค์จะระบุตัวผู้รับเงินเกินกว่า {fmt(1)} คน ขอให้ระบุอัตราส่วนที่จะให้แต่ละคนรับด้วย
              </div>
              <div style={{ paddingLeft: '16px' }}>
                {fmt(2)}. ผู้ที่ลงชื่อเป็นพยานจะต้องเป็นผู้บังคับบัญชาตามลำดับชั้นอย่างน้อย {fmt(1)} คน
              </div>
              <div style={{ paddingLeft: '16px' }}>
                {fmt(3)}. หนังสือแสดงเจตนาให้หน่วยต้นสังกัดระดับกองพันหรือเทียบเท่าเป็นหน่วยดำเนินการและเก็บรักษาไว้เป็นหลักฐาน โดยเก็บไว้ในสมุดประวัติหรือแฟ้มประวัติ และเมื่อมีการย้ายหน่วยก็ให้ส่งหนังสือดังกล่าวตามไปด้วย
              </div>
              <div style={{ paddingLeft: '16px' }}>
                {fmt(4)}. การเปลี่ยนแปลงผู้รับเงินค่าสินไหมทดแทนภายหลังให้ทำโดยวิธีเขียนคำร้องขอเปลี่ยนแปลงตัวผู้รับเงินค่าสินไหมทดแทน
              </div>
              <div style={{ paddingLeft: '16px' }}>
                {fmt(5)}. หนังสือแสดงเจตนาระบุตัวผู้รับเงินค่าสินไหมทดแทนประกันชีวิตสามารถใช้ได้ทั้ง {fmt(4)} กรมธรรม์ (พิทักษ์พล, พิทักษ์พลพิเศษ, ภัยสงคราม และพิทักษ์พล กห.)
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


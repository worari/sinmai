// components/KnowledgeCertificateModal.js
// ระบบพรีวิว สั่งพิมพ์ (A4 แนวนอน) และดาวน์โหลดใบประกาศเกียรติบัตร (หนังสือรับรองความรู้) ตามแบบฟอร์ม กพ.ทบ.
'use client';

import { useState, useEffect } from 'react';
import { Award, Printer, Download, X, Sparkles } from 'lucide-react';
import { ToggleSwitch } from '@/components/MicroUX';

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
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatThaiFullDate(dateInput) {
  const d = dateInput ? new Date(dateInput) : new Date();
  const valid = isNaN(d.getTime()) ? new Date() : d;
  const day = valid.getDate();
  const month = THAI_MONTHS[valid.getMonth()];
  const yearBE = valid.getFullYear() + 543;
  return `${day} ${month} พ.ศ. ${yearBE}`;
}

export default function KnowledgeCertificateModal({
  open,
  onClose,
  user,
  score,
  passedAt,
  certificateNo
}) {
  const defaultName = [user?.rank, user?.firstName, user?.lastName]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  const [recipientName, setRecipientName] = useState(defaultName);
  const [unitName, setUnitName] = useState(user?.unitName || '');
  const [showUnit, setShowUnit] = useState(Boolean(user?.unitName));
  const [useThaiDigits, setUseThaiDigits] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [templateUrl, setTemplateUrl] = useState('/api/knowledge/certificate-template');
  const [layout, setLayout] = useState({
    nameTop: 23.8,
    nameTopNoUnit: 26.2,
    unitTop: 32.8,
    scoreLeft: 67.6,
    scoreTop: 52.3,
    dateLeft: 48.4,
    dateTop: 60.2
  });

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch(`/api/knowledge/certificate-template?mode=meta&_t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (!active || !data?.success) return;
        if (data.imageUrl) setTemplateUrl(data.imageUrl);
        if (data.layout) setLayout((prev) => ({ ...prev, ...data.layout }));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [open]);

  useEffect(() => {
    if (open) {
      const name = [user?.rank, user?.firstName, user?.lastName]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      setRecipientName(name || 'ผู้ผ่านการทดสอบ');
      setUnitName(user?.unitName || '');
      setShowUnit(Boolean(user?.unitName));
    }
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const fmt = (val) => (useThaiDigits ? toThaiNum(val) : String(val ?? ''));
  const numericScore = Number.isFinite(Number(score)) ? Math.round(Number(score)) : 100;
  const scoreDisplay = fmt(numericScore);
  const dateDisplay = fmt(formatThaiFullDate(passedAt));
  const displayName = (recipientName || '').trim() || 'ผู้ผ่านการทดสอบ';
  const displayUnit = showUnit && unitName.trim() ? unitName.trim() : '';

  // สั่งพิมพ์ A4 แนวนอน (Landscape) แบบเต็มหน้า 297mm x 210mm
  const handlePrintA4 = () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const resolvedTemplateUrl = templateUrl.startsWith('http') ? templateUrl : `${origin}${templateUrl}`;

    const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>หนังสือรับรองความรู้ - ${escapeHtml(displayName)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700;800&display=swap" rel="stylesheet">
  <style>
    @page {
      size: A4 landscape;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 297mm;
      height: 210mm;
      background: #ffffff;
      font-family: "TH Sarabun New", "TH SarabunPSK", "Sarabun", sans-serif;
      overflow: hidden;
    }
    .cert-page {
      position: relative;
      width: 297mm;
      height: 210mm;
      overflow: hidden;
      background: #ffffff;
    }
    .cert-bg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: fill;
      display: block;
      z-index: 1;
    }
    .cert-overlay {
      position: absolute;
      inset: 0;
      z-index: 2;
      color: #111827;
    }
    .cert-name {
      position: absolute;
      left: 8%;
      right: 8%;
      top: ${displayUnit ? layout.nameTop : layout.nameTopNoUnit}%;
      text-align: center;
      font-size: 32pt;
      font-weight: 700;
      line-height: 1.2;
      color: #0f172a;
      letter-spacing: 0.2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .cert-unit {
      position: absolute;
      left: 10%;
      right: 10%;
      top: ${layout.unitTop}%;
      text-align: center;
      font-size: 19pt;
      font-weight: 600;
      line-height: 1.2;
      color: #1e293b;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .cert-score {
      position: absolute;
      left: ${layout.scoreLeft}%;
      top: ${layout.scoreTop}%;
      font-size: 21pt;
      font-weight: 700;
      line-height: 1.1;
      color: #0f172a;
      white-space: nowrap;
    }
    .cert-date {
      position: absolute;
      left: ${layout.dateLeft}%;
      top: ${layout.dateTop}%;
      font-size: 20pt;
      font-weight: 600;
      line-height: 1.1;
      color: #0f172a;
      white-space: nowrap;
    }
    ${certificateNo ? `
    .cert-code {
      position: absolute;
      right: 2.8%;
      top: 2.2%;
      font-size: 10.5pt;
      color: #64748b;
      font-weight: 600;
    }` : ''}
  </style>
</head>
<body>
  <div class="cert-page">
    <img class="cert-bg" src="${resolvedTemplateUrl}" alt="หนังสือรับรองความรู้" />
    <div class="cert-overlay">
      ${certificateNo ? `<div class="cert-code">เลขที่อ้างอิง: ${escapeHtml(certificateNo)}</div>` : ''}
      <div class="cert-name">${escapeHtml(displayName)}</div>
      ${displayUnit ? `<div class="cert-unit">${escapeHtml(displayUnit)}</div>` : ''}
      <div class="cert-score">${escapeHtml(scoreDisplay)}</div>
      <div class="cert-date">${escapeHtml(dateDisplay)}</div>
    </div>
  </div>
  <script>
    (function() {
      var img = document.querySelector('.cert-bg');
      function doPrint() {
        setTimeout(function() { window.print(); }, 250);
      }
      function waitFontsAndPrint() {
        if (document.fonts && document.fonts.ready) {
          document.fonts.ready.then(doPrint).catch(doPrint);
        } else {
          doPrint();
        }
      }
      if (img && !img.complete) {
        img.onload = waitFontsAndPrint;
        img.onerror = waitFontsAndPrint;
      } else {
        waitFontsAndPrint();
      }
    })();
  </script>
</body>
</html>`;

    const printWin = window.open('', '_blank', 'width=1120,height=794');
    if (!printWin) {
      alert('เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัปแล้วลองกดสั่งพิมพ์อีกครั้ง');
      return;
    }
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  };

  // ดาวน์โหลดเป็นไฟล์ภาพ PNG ความละเอียดต้นฉบับ 1426x1009 (ใช้ได้ทั้งมือถือและคอมพิวเตอร์)
  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = templateUrl || '/certificate-template.jpg';
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1426;
      canvas.height = img.naturalHeight || 1009;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const fontStack = '"TH Sarabun New", "Sarabun", sans-serif';
      const w = canvas.width;
      const h = canvas.height;

      ctx.fillStyle = '#0f172a';
      ctx.textBaseline = 'top';

      // ชื่อผู้รับใบรับรอง (ปรับขนาดอัตโนมัติหากชื่อยาว)
      let nameSize = Math.round(h * 0.056);
      ctx.font = `700 ${nameSize}px ${fontStack}`;
      const maxNameWidth = w * 0.82;
      while (ctx.measureText(displayName).width > maxNameWidth && nameSize > 28) {
        nameSize -= 2;
        ctx.font = `700 ${nameSize}px ${fontStack}`;
      }
      ctx.textAlign = 'center';
      ctx.fillText(displayName, w / 2, h * ((displayUnit ? layout.nameTop : layout.nameTopNoUnit) / 100));

      // หน่วยสังกัด (ถ้าเลือกแสดง)
      if (displayUnit) {
        let unitSize = Math.round(h * 0.034);
        ctx.font = `600 ${unitSize}px ${fontStack}`;
        ctx.fillStyle = '#1e293b';
        while (ctx.measureText(displayUnit).width > maxNameWidth && unitSize > 20) {
          unitSize -= 2;
          ctx.font = `600 ${unitSize}px ${fontStack}`;
        }
        ctx.fillText(displayUnit, w / 2, h * (layout.unitTop / 100));
      }

      // คะแนนร้อยละ
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'left';
      const scoreSize = Math.round(h * 0.038);
      ctx.font = `700 ${scoreSize}px ${fontStack}`;
      ctx.fillText(scoreDisplay, w * (layout.scoreLeft / 100), h * (layout.scoreTop / 100));

      // ออกให้ ณ วันที่
      const dateSize = Math.round(h * 0.036);
      ctx.font = `600 ${dateSize}px ${fontStack}`;
      ctx.fillText(dateDisplay, w * (layout.dateLeft / 100), h * (layout.dateTop / 100));

      // เลขที่อ้างอิง (มุมขวาบน)
      if (certificateNo) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#64748b';
        ctx.font = `600 ${Math.round(h * 0.018)}px ${fontStack}`;
        ctx.fillText(`เลขที่อ้างอิง: ${certificateNo}`, w * 0.972, h * 0.022);
      }

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const safeName = displayName.replace(/[\\/:*?"<>|\s]+/g, '_');
      link.download = `หนังสือรับรองความรู้_${safeName}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Download certificate PNG error:', err);
      alert('ไม่สามารถสร้างไฟล์ภาพได้ กรุณาใช้ปุ่ม "สั่งพิมพ์ / บันทึก PDF (A4)" แทนครับ');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="หนังสือรับรองความรู้ (ใบประกาศเกียรติบัตร)"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 250,
        background: 'rgba(2, 10, 14, 0.84)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        overflowY: 'auto'
      }}
    >
      <div
        className="glass-panel ux-pop"
        style={{
          width: '100%',
          maxWidth: '960px',
          maxHeight: '94vh',
          overflowY: 'auto',
          padding: '22px',
          border: '1px solid rgba(212, 175, 55, 0.45)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.6)'
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'rgba(212, 175, 55, 0.18)',
              border: '1px solid rgba(212, 175, 55, 0.45)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--gold-primary)'
            }}>
              <Award size={22} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>หนังสือรับรองความรู้ (ใบประกาศเกียรติบัตร)</span>
                <Sparkles size={15} color="var(--gold-primary)" />
              </h2>
              <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                ตรวจสอบความถูกต้องของชื่อ-สกุล คะแนน และวันที่ก่อนสั่งพิมพ์ขนาด A4 แนวนอน หรือดาวน์โหลดเป็นไฟล์ภาพ
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary btn-sm"
            aria-label="ปิดหน้าต่าง"
            style={{ padding: '6px 10px' }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Controls Bar */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '12px',
          marginBottom: '16px',
          padding: '12px 14px',
          borderRadius: '10px',
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid var(--border-glass)'
        }}>
          <div>
            <label className="form-label" style={{ fontSize: '12px', marginBottom: '4px' }}>
              ยศ ชื่อ - นามสกุล บนใบรับรอง
            </label>
            <input
              type="text"
              className="form-input"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="เช่น ร.อ. สมหมาย กล้าหาญ"
              style={{ padding: '7px 10px', fontSize: '13.5px' }}
            />
          </div>

          <div>
            <label className="form-label" style={{ fontSize: '12px', marginBottom: '4px' }}>
              หน่วยสังกัด (แสดงใต้ชื่อ)
            </label>
            <input
              type="text"
              className="form-input"
              value={unitName}
              disabled={!showUnit}
              onChange={(e) => setUnitName(e.target.value)}
              placeholder="เช่น กองพลทหารราบที่ 9 (พล.ร.9)"
              style={{ padding: '7px 10px', fontSize: '13.5px', opacity: showUnit ? 1 : 0.45 }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: '8px' }}>
            <ToggleSwitch
              checked={showUnit}
              onChange={setShowUnit}
              label="แสดงหน่วยสังกัดใต้ชื่อ"
            />
            <ToggleSwitch
              checked={useThaiDigits}
              onChange={setUseThaiDigits}
              label={useThaiDigits ? 'ใช้เลขไทย (๑๒๓)' : 'ใช้เลขอารบิก (123)'}
            />
          </div>
        </div>

        {/* Live A4 Landscape Preview */}
        <div style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '1426 / 1009',
          borderRadius: '8px',
          overflow: 'hidden',
          background: '#ffffff',
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
          border: '2px solid rgba(212, 175, 55, 0.5)',
          containerType: 'inline-size',
          fontFamily: '"TH Sarabun New", "Sarabun", sans-serif'
        }}>
          <img
            src={templateUrl || '/certificate-template.jpg'}
            alt="ตัวอย่างหนังสือรับรองความรู้"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'fill',
              display: 'block',
              userSelect: 'none',
              pointerEvents: 'none'
            }}
          />

          {/* Overlay Data */}
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', color: '#0f172a' }}>
            {certificateNo && (
              <div style={{
                position: 'absolute',
                right: '2.8%',
                top: '2.2%',
                fontSize: 'clamp(8px, 1.3cqw, 14px)',
                color: '#64748b',
                fontWeight: 600
              }}>
                เลขที่อ้างอิง: {certificateNo}
              </div>
            )}

            <div style={{
              position: 'absolute',
              left: '8%',
              right: '8%',
              top: `${displayUnit ? layout.nameTop : layout.nameTopNoUnit}%`,
              textAlign: 'center',
              fontSize: 'clamp(16px, 3.8cqw, 44px)',
              fontWeight: 700,
              lineHeight: 1.2,
              color: '#0f172a',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}>
              {displayName}
            </div>

            {displayUnit && (
              <div style={{
                position: 'absolute',
                left: '10%',
                right: '10%',
                top: `${layout.unitTop}%`,
                textAlign: 'center',
                fontSize: 'clamp(11px, 2.25cqw, 26px)',
                fontWeight: 600,
                lineHeight: 1.2,
                color: '#1e293b',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}>
                {displayUnit}
              </div>
            )}

            <div style={{
              position: 'absolute',
              left: `${layout.scoreLeft}%`,
              top: `${layout.scoreTop}%`,
              fontSize: 'clamp(11px, 2.55cqw, 29px)',
              fontWeight: 700,
              lineHeight: 1.1,
              color: '#0f172a',
              whiteSpace: 'nowrap'
            }}>
              {scoreDisplay}
            </div>

            <div style={{
              position: 'absolute',
              left: `${layout.dateLeft}%`,
              top: `${layout.dateTop}%`,
              fontSize: 'clamp(10px, 2.4cqw, 27px)',
              fontWeight: 600,
              lineHeight: 1.1,
              color: '#0f172a',
              whiteSpace: 'nowrap'
            }}>
              {dateDisplay}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginTop: '18px', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
            💡 แนะนำ: ตอนสั่งพิมพ์ให้เลือก <strong>แนวนอน (Landscape)</strong> และเปิด <strong>กราฟิกพื้นหลัง (Background graphics)</strong>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloading}
              className="btn btn-secondary"
              style={{ gap: '6px' }}
            >
              {downloading ? <span className="ux-spinner" /> : <Download size={16} />}
              <span>{downloading ? 'กำลังสร้างไฟล์ภาพ...' : 'ดาวน์โหลดรูปภาพ (.PNG)'}</span>
            </button>

            <button
              type="button"
              onClick={handlePrintA4}
              className="btn btn-primary"
              style={{ gap: '6px', fontWeight: 700 }}
            >
              <Printer size={16} />
              <span>สั่งพิมพ์ / บันทึก PDF (A4 แนวนอน)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}


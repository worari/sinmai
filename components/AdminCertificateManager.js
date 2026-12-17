// components/AdminCertificateManager.js
// แผงจัดการเทมเพลตใบประกาศเกียรติบัตร (หนังสือรับรองความรู้) สำหรับผู้ดูแลระบบ (ADMIN)
'use client';

import { useState, useEffect, useRef } from 'react';
import {
  Award,
  Upload,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  SlidersHorizontal,
  Printer,
  Image as ImageIcon
} from 'lucide-react';
import KnowledgeCertificateModal from '@/components/KnowledgeCertificateModal';

const DEFAULT_LAYOUT = {
  nameTop: 23.8,
  nameTopNoUnit: 26.2,
  unitTop: 32.8,
  scoreLeft: 67.6,
  scoreTop: 52.3,
  dateLeft: 48.4,
  dateTop: 60.2
};

export default function AdminCertificateManager({ user }) {
  const [meta, setMeta] = useState(null);
  const [layout, setLayout] = useState({ ...DEFAULT_LAYOUT });
  const [selectedFile, setSelectedFile] = useState(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [showSliders, setShowSliders] = useState(false);
  const [showTestModal, setShowTestModal] = useState(false);
  const fileInputRef = useRef(null);

  const loadMeta = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/knowledge/certificate-template?mode=meta&_t=${Date.now()}`, {
        cache: 'no-store'
      });
      const data = await res.json();
      if (data.success) {
        setMeta(data);
        setLayout({ ...DEFAULT_LAYOUT, ...(data.layout || {}) });
      }
    } catch (e) {
      setErrorMsg('โหลดข้อมูลเทมเพลตไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMeta();
  }, []);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const handleFileChange = (e) => {
    setErrorMsg('');
    setSuccessMsg('');
    const file = e.target.files?.[0];
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!validTypes.includes(file.type) && !['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
      setErrorMsg('รองรับเฉพาะไฟล์ภาพ JPG, PNG หรือ WebP เท่านั้น');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('ขนาดไฟล์ภาพต้องไม่เกิน 10 MB');
      return;
    }

    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    setSelectedFile(file);
    setLocalPreviewUrl(URL.createObjectURL(file));
  };

  const handleSaveTemplate = async () => {
    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      let res;
      if (selectedFile) {
        const fd = new FormData();
        fd.append('file', selectedFile);
        fd.append('layout', JSON.stringify(layout));
        res = await fetch('/api/knowledge/certificate-template', {
          method: 'POST',
          body: fd
        });
      } else {
        res = await fetch('/api/knowledge/certificate-template', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ layout })
        });
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'บันทึกเทมเพลตไม่สำเร็จ');
      }

      setSuccessMsg(data.message || 'บันทึกเทมเพลตใบประกาศเรียบร้อยแล้ว');
      setSelectedFile(null);
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
        setLocalPreviewUrl('');
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadMeta();
    } catch (err) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาดในการบันทึก');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    if (!confirm('ยืนยันกู้คืนเทมเพลตใบประกาศกลับเป็นแบบมาตรฐานเริ่มต้นของ กพ.ทบ. หรือไม่?')) return;
    setResetting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const res = await fetch('/api/knowledge/certificate-template', { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'กู้คืนเทมเพลตไม่สำเร็จ');
      }
      setSelectedFile(null);
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
        setLocalPreviewUrl('');
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
      setSuccessMsg(data.message || 'กู้คืนเทมเพลตเริ่มต้นเรียบร้อยแล้ว');
      await loadMeta();
    } catch (err) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาดในการกู้คืน');
    } finally {
      setResetting(false);
    }
  };

  const previewSrc = localPreviewUrl || meta?.imageUrl || '/certificate-template.jpg';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="glass-panel" style={{ padding: '22px', borderRadius: '12px' }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'rgba(212, 175, 55, 0.18)',
              border: '1px solid rgba(212, 175, 55, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--gold-primary)'
            }}>
              <Award size={22} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#fff' }}>
                จัดการแบบฟอร์มใบประกาศเกียรติบัตร (หนังสือรับรองความรู้)
              </h2>
              <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                แนบภาพเทมเพลตใบประกาศแบบใหม่ได้ทันที (รองรับ JPG, PNG, WebP แนะนำขนาด A4 แนวนอน 1426×1009 px หรือสัดส่วน 297×210 mm)
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setShowTestModal(true)}
              className="btn btn-secondary btn-sm"
              style={{ gap: '6px' }}
            >
              <Printer size={14} />
              <span>ทดสอบสั่งพิมพ์ A4</span>
            </button>

            {meta?.isCustom && (
              <button
                type="button"
                onClick={handleResetDefault}
                disabled={resetting}
                className="btn btn-secondary btn-sm"
                style={{ gap: '6px', color: '#fca5a5', borderColor: 'rgba(239, 68, 68, 0.4)' }}
              >
                <RotateCcw size={14} />
                <span>{resetting ? 'กำลังคืนค่า...' : 'ใช้เทมเพลตมาตรฐานเดิม'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Status Info Bar */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          padding: '10px 14px',
          borderRadius: '8px',
          background: meta?.isCustom ? 'rgba(16, 185, 129, 0.08)' : 'rgba(6, 182, 212, 0.08)',
          border: `1px solid ${meta?.isCustom ? 'rgba(16, 185, 129, 0.28)' : 'rgba(6, 182, 212, 0.25)'}`,
          marginBottom: '16px',
          fontSize: '13px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <ImageIcon size={16} color={meta?.isCustom ? 'var(--emerald-success)' : 'var(--cyan-accent)'} />
            <span style={{ color: 'var(--text-muted)' }}>เทมเพลตที่ใช้งานอยู่ปัจจุบัน:</span>
            <strong style={{ color: '#fff' }}>{loading ? 'กำลังโหลด...' : (meta?.fileName || 'เทมเพลตมาตรฐาน กพ.ทบ.')}</strong>
            {meta?.isCustom && (
              <span className="badge badge-emerald" style={{ fontSize: '11px' }}>แบบอัปโหลดใหม่</span>
            )}
          </div>
          {meta?.updatedBy && (
            <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
              อัปเดตโดย {meta.updatedBy}
            </div>
          )}
        </div>

        {errorMsg && (
          <div style={{
            padding: '10px 14px',
            borderRadius: '8px',
            background: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid rgba(239, 68, 68, 0.4)',
            color: '#fca5a5',
            fontSize: '13px',
            marginBottom: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div style={{
            padding: '10px 14px',
            borderRadius: '8px',
            background: 'rgba(16, 185, 129, 0.14)',
            border: '1px solid rgba(16, 185, 129, 0.4)',
            color: '#6ee7b7',
            fontSize: '13px',
            marginBottom: '14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <CheckCircle2 size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Upload Dropzone */}
        <div style={{
          padding: '18px',
          borderRadius: '10px',
          border: '1.5px dashed rgba(212, 175, 55, 0.45)',
          background: 'rgba(212, 175, 55, 0.05)',
          marginBottom: '18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px'
        }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--gold-light)', fontSize: '14px', marginBottom: '4px' }}>
              แนบไฟล์ภาพเทมเพลตใบประกาศแบบใหม่
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
              {selectedFile
                ? `ไฟล์ที่เลือกใหม่: ${selectedFile.name} (${(selectedFile.size / 1024).toFixed(0)} KB) — กดปุ่ม "บันทึกและใช้งานเทมเพลตนี้" เพื่อเปิดใช้งานทันที`
                : 'เลือกไฟล์ JPG, PNG หรือ WebP (ไม่เกิน 10 MB) ระบบจะนำชื่อ คะแนน และวันที่ของผู้สอบผ่านไปวางให้อัตโนมัติ'}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn btn-secondary btn-sm"
              style={{ gap: '6px' }}
            >
              <Upload size={15} />
              <span>{selectedFile ? 'เปลี่ยนไฟล์ภาพอื่น' : 'เลือกไฟล์ภาพเทมเพลตใหม่'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSliders((v) => !v)}
              className="btn btn-secondary btn-sm"
              style={{ gap: '6px' }}
            >
              <SlidersHorizontal size={14} />
              <span>{showSliders ? 'ซ่อนตัวปรับตำแหน่ง' : 'ปรับตำแหน่งวางข้อความ'}</span>
            </button>

            <button
              type="button"
              onClick={handleSaveTemplate}
              disabled={saving}
              className="btn btn-primary btn-sm"
              style={{ gap: '6px', fontWeight: 700 }}
            >
              {saving ? <span className="ux-spinner" /> : <Save size={15} />}
              <span>{saving ? 'กำลังบันทึก...' : (selectedFile ? 'บันทึกและใช้งานเทมเพลตนี้' : 'บันทึกตำแหน่งข้อความ')}</span>
            </button>
          </div>
        </div>

        {/* Optional Coordinate Sliders */}
        {showSliders && (
          <div style={{
            padding: '16px',
            borderRadius: '10px',
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid var(--border-glass)',
            marginBottom: '18px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ fontSize: '13.5px', fontWeight: 700, color: 'var(--cyan-accent)' }}>
                ปรับพิกัดการวางข้อความ (หน่วย % ของหน้ากระดาษ A4 แนวนอน) — ดูผลลัพธ์สดในพรีวิวด้านล่าง
              </div>
              <button
                type="button"
                onClick={() => setLayout({ ...DEFAULT_LAYOUT })}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '11.5px', padding: '4px 10px' }}
              >
                รีเซ็ตพิกัดมาตรฐาน
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px', fontSize: '12.5px' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span>ตำแหน่งชื่อ-สกุล (บน→ล่าง): <strong>{layout.nameTop}%</strong></span>
                <input type="range" min="10" max="60" step="0.2" value={layout.nameTop} onChange={(e) => setLayout({ ...layout, nameTop: Number(e.target.value) })} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span>ตำแหน่งหน่วยสังกัด (บน→ล่าง): <strong>{layout.unitTop}%</strong></span>
                <input type="range" min="15" max="65" step="0.2" value={layout.unitTop} onChange={(e) => setLayout({ ...layout, unitTop: Number(e.target.value) })} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span>ตำแหน่งคะแนน (ซ้าย→ขวา): <strong>{layout.scoreLeft}%</strong></span>
                <input type="range" min="10" max="90" step="0.2" value={layout.scoreLeft} onChange={(e) => setLayout({ ...layout, scoreLeft: Number(e.target.value) })} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span>ตำแหน่งคะแนน (บน→ล่าง): <strong>{layout.scoreTop}%</strong></span>
                <input type="range" min="20" max="85" step="0.2" value={layout.scoreTop} onChange={(e) => setLayout({ ...layout, scoreTop: Number(e.target.value) })} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span>ตำแหน่งวันที่ออกให้ (ซ้าย→ขวา): <strong>{layout.dateLeft}%</strong></span>
                <input type="range" min="10" max="85" step="0.2" value={layout.dateLeft} onChange={(e) => setLayout({ ...layout, dateLeft: Number(e.target.value) })} />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <span>ตำแหน่งวันที่ออกให้ (บน→ล่าง): <strong>{layout.dateTop}%</strong></span>
                <input type="range" min="25" max="90" step="0.2" value={layout.dateTop} onChange={(e) => setLayout({ ...layout, dateTop: Number(e.target.value) })} />
              </label>
            </div>
          </div>
        )}

        {/* Live Sample Preview */}
        <div>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px' }}>
            พรีวิวตัวอย่างใบประกาศเมื่อผู้สอบผ่าน (ข้อมูลจำลอง: ร.อ. สมหมาย กล้าหาญ • คะแนน ๙๐ • ๑๗ ธันวาคม พ.ศ. ๒๕๖๙)
          </div>

          <div style={{
            position: 'relative',
            width: '100%',
            maxWidth: '860px',
            margin: '0 auto',
            aspectRatio: '1426 / 1009',
            borderRadius: '8px',
            overflow: 'hidden',
            background: '#ffffff',
            border: '2px solid rgba(212, 175, 55, 0.5)',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
            containerType: 'inline-size',
            fontFamily: '"TH Sarabun New", "Sarabun", sans-serif'
          }}>
            <img
              src={previewSrc}
              alt="พรีวิวเทมเพลตใบประกาศเกียรติบัตร"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'fill',
                display: 'block'
              }}
            />

            <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', color: '#0f172a' }}>
              <div style={{
                position: 'absolute',
                left: '8%',
                right: '8%',
                top: `${layout.nameTop}%`,
                textAlign: 'center',
                fontSize: 'clamp(15px, 3.8cqw, 42px)',
                fontWeight: 700,
                lineHeight: 1.2
              }}>
                ร.อ. สมหมาย กล้าหาญ
              </div>

              <div style={{
                position: 'absolute',
                left: '10%',
                right: '10%',
                top: `${layout.unitTop}%`,
                textAlign: 'center',
                fontSize: 'clamp(10px, 2.25cqw, 24px)',
                fontWeight: 600,
                lineHeight: 1.2,
                color: '#1e293b'
              }}>
                กองพลทหารราบที่ 9 (พล.ร.9)
              </div>

              <div style={{
                position: 'absolute',
                left: `${layout.scoreLeft}%`,
                top: `${layout.scoreTop}%`,
                fontSize: 'clamp(10px, 2.55cqw, 28px)',
                fontWeight: 700,
                lineHeight: 1.1
              }}>
                ๙๐
              </div>

              <div style={{
                position: 'absolute',
                left: `${layout.dateLeft}%`,
                top: `${layout.dateTop}%`,
                fontSize: 'clamp(10px, 2.4cqw, 26px)',
                fontWeight: 600,
                lineHeight: 1.1
              }}>
                ๑๗ ธันวาคม พ.ศ. ๒๕๖๙
              </div>
            </div>
          </div>
        </div>
      </div>

      <KnowledgeCertificateModal
        open={showTestModal}
        onClose={() => setShowTestModal(false)}
        user={user || { rank: 'ร.อ.', firstName: 'สมหมาย', lastName: 'กล้าหาญ', unitName: 'กองพลทหารราบที่ 9 (พล.ร.9)' }}
        score={90}
        passedAt={new Date().toISOString()}
        certificateNo="RTA-PREVIEW"
      />
    </div>
  );
}


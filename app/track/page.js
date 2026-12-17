// app/track/page.js - ระบบตรวจสอบและติดตามสถานะสิทธิเงินค่าสินไหมทดแทน (สำหรับกำลังพลและทายาท)
'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Search,
  Clock,
  FileText,
  CreditCard,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  ShieldCheck
} from 'lucide-react';
import { formatThaiDate, validateCitizenId, formatCitizenId } from '@/lib/thai-utils';
import { CopyButton } from '@/components/MicroUX';

const STEPS = [
  { step: 1, title: 'หน่วยเสนอเรื่อง', desc: 'หน่วยต้นสังกัดจัดทำรายงานและแนบเอกสาร 12 รายการ' },
  { step: 2, title: 'กสพ. ตรวจเอกสาร', desc: 'กองสิทธิกำลังพล กรมกำลังพลทหารบก ตรวจสอบเอกสารหลักฐาน' },
  { step: 3, title: 'จก.กพ.ทบ. อนุมัติ', desc: 'ผู้บังคับบัญชาพิจารณาลงนามอนุมัติสิทธิเงินสินไหม' },
  { step: 4, title: 'บ.ประกันภัยจ่ายเงิน', desc: 'บริษัทประกันภัยตรวจสอบและโอนเงินเข้าบัญชีทายาท' },
  { step: 5, title: 'สก.ทบ. รับทราบยอด', desc: 'กรมสวัสดิการทหารบกรับทราบยอดและปิดเคสสมบูรณ์' }
];

function formatTimelineDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export default function TrackPage() {
  const [citizenId, setCitizenId] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  // รับผลลัพธ์ที่ส่งต่อมาจากหน้าแรก Portal (ไม่ต้องกรอกซ้ำ)
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('rta_track_handoff');
      if (raw) {
        sessionStorage.removeItem('rta_track_handoff');
        const parsed = JSON.parse(raw);
        if (parsed && parsed.trackingCode) {
          setResult(parsed);
        }
      }
    } catch {}
  }, []);

  const handleCitizenChange = (rawVal) => {
    const digits = rawVal.replace(/\D/g, '').slice(0, 13);
    setCitizenId(digits.length > 1 ? formatCitizenId(digits) : digits);
  };

  const handleTrack = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);

    const cleanId = citizenId.replace(/\D/g, '');
    if (cleanId.length !== 13) {
      setError('กรุณากรอกเลขประจำตัวประชาชนให้ครบ 13 หลัก');
      return;
    }

    if (!validateCitizenId(cleanId)) {
      setError('เลขประจำตัวประชาชนไม่ถูกต้องตามหลักตรวจสอบ (Mod 11)');
      return;
    }

    if (!birthDate) {
      setError('กรุณาระบุวัน/เดือน/ปีเกิดของผู้สูญเสีย');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ citizenId: cleanId, birthDate })
      });

      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        throw new Error(`เซิร์ฟเวอร์ตอบกลับผิดพลาด (HTTP ${res.status})`);
      }

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'ไม่พบข้อมูลคำร้องที่ตรงกับเลข ปชช. และวันเกิดที่ระบุ');
      }

      setResult(data.claim);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const isExceptionStatus = result?.status === 'REJECTED_BY_KSP' || result?.status === 'DOC_REQUESTED';
  const isPaidOrDone = Boolean(result?.paidAt || result?.status === 'PAID' || result?.status === 'SK_NOTIFIED');

  const cardTopBorderColor = isExceptionStatus
    ? '#f59e0b'
    : isPaidOrDone
      ? 'var(--emerald-success)'
      : 'var(--cyan-accent)';

  const slaPillClass =
    result?.slaStatus === 'COMPLETED' || isPaidOrDone
      ? 'sla-normal'
      : result?.slaStatus === 'OVERDUE'
        ? 'sla-overdue'
        : result?.slaStatus === 'WARNING'
          ? 'sla-warning'
          : 'sla-normal';

  const todayIso = new Date().toISOString().split('T')[0];

  return (
    <div className="container" style={{ paddingTop: 'clamp(16px, 3vw, 28px)', paddingBottom: '48px', maxWidth: '920px' }}>
      <div style={{ marginBottom: '14px' }}>
        <Link href="/" className="btn btn-secondary btn-sm" style={{ gap: '6px' }}>
          <ArrowLeft size={14} />
          <span>กลับหน้าหลักพอร์ทัล</span>
        </Link>
      </div>

      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '26px' }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '56px',
          height: '56px',
          borderRadius: '14px',
          background: 'rgba(16, 185, 129, 0.15)',
          border: '1px solid rgba(16, 185, 129, 0.4)',
          marginBottom: '12px'
        }}>
          <Search size={28} color="var(--emerald-success)" />
        </div>
        <h1 style={{ fontSize: 'clamp(20px, 4vw, 26px)', marginBottom: '6px' }}>
          ตรวจสอบและติดตามสถานะสิทธิเงินค่าสินไหมทดแทน
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '14px', maxWidth: '620px', margin: '0 auto' }}>
          สำหรับกำลังพลและทายาทผู้มีสิทธิ กรอกเลขประจำตัวประชาชน 13 หลัก และวัน/เดือน/ปีเกิดของผู้สูญเสีย เพื่อตรวจสอบขั้นตอนการดำเนินเรื่อง กรอบเวลา SLA และผลการโอนเงิน
        </p>
      </div>

      {/* Search Card */}
      <div className="glass-panel" style={{ padding: 'clamp(16px, 4vw, 28px)', marginBottom: '24px' }}>
        <form onSubmit={handleTrack}>
          <div className="grid-cols-2" style={{ gap: '16px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label required">เลขประจำตัวประชาชนผู้สูญเสีย (13 หลัก)</label>
              <input
                type="text"
                inputMode="numeric"
                className="form-input"
                placeholder="x-xxxx-xxxxx-xx-x"
                maxLength={17}
                value={citizenId}
                onChange={(e) => handleCitizenChange(e.target.value)}
                required
              />
              <div style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '4px' }}>
                สามารถวางเลขแบบมีขีดหรือพิมพ์ตัวเลข 13 หลักติดกันได้
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label required">วัน/เดือน/ปีเกิด (ปฏิทิน ค.ศ.)</label>
              <input
                type="date"
                className="form-input"
                max={todayIso}
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                required
              />
              {birthDate ? (
                <div style={{ fontSize: '11.5px', color: 'var(--cyan-accent)', marginTop: '4px' }}>
                  ตรงกับวันที่ (พ.ศ.): <strong>{formatThaiDate(birthDate)}</strong>
                </div>
              ) : (
                <div style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '4px' }}>
                  ระบุปีเป็น ค.ศ. (พ.ศ. ลบ 543 เช่น พ.ศ. 2538 = ค.ศ. 1995)
                </div>
              )}
            </div>
          </div>

          <div style={{ marginTop: '18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ fontSize: '12px', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck size={14} color="var(--emerald-success)" />
              <span>คุ้มครองข้อมูลส่วนบุคคลตาม พ.ร.บ. PDPA</span>
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Search size={16} />
              <span>{loading ? 'กำลังตรวจสอบ...' : 'ตรวจสอบสถานะสิทธิ'}</span>
            </button>
          </div>
        </form>

        {error && (
          <div style={{
            marginTop: '16px',
            background: 'rgba(239, 68, 68, 0.15)',
            border: '1px solid var(--ruby-danger)',
            borderRadius: '8px',
            padding: '12px 16px',
            color: '#fca5a5',
            fontSize: '13.5px'
          }}>
            ⚠️ {error}
          </div>
        )}
      </div>

      {/* Result View */}
      {result && (
        <div className="glass-panel" style={{ padding: 'clamp(16px, 4vw, 28px)', borderTop: `4px solid ${cardTopBorderColor}` }}>
          {/* Top Summary */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '16px',
            marginBottom: '20px',
            paddingBottom: '18px',
            borderBottom: '1px solid var(--border-glass)'
          }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                <span className={`badge badge-${result.statusBadge || 'blue'}`} style={{ fontSize: '12.5px' }}>
                  ขั้นตอนที่ {result.currentStep} จาก 5: {result.statusLabel}
                </span>
                <span className="badge badge-amber" style={{ fontSize: '12px' }}>
                  {result.claimType === 'HIGH_RISK' ? 'หน้าที่เสี่ยงภัย/สำคัญ' : 'ยามปกติ'}
                </span>
              </div>
              <h2 style={{ fontSize: '21px', color: '#fff', margin: '4px 0' }}>{result.casualtyName}</h2>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span>เลขที่คำร้อง: <strong style={{ color: 'var(--cyan-accent)' }}>{result.trackingCode}</strong></span>
                <CopyButton text={result.trackingCode} label="คัดลอกเลข" copiedLabel="คัดลอกแล้ว" size="xs" />
                <span>• สังกัด: {result.unitName}</span>
              </div>
              {result.otherClaimsCount > 0 && (
                <div style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '4px' }}>
                  * แสดงรายการคำร้องล่าสุด (มีประวัติคำร้องอื่นอีก {result.otherClaimsCount} เรื่อง)
                </div>
              )}
            </div>

            <div style={{ textAlign: 'left', minWidth: '190px' }}>
              <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>จำนวนเงินสินไหมทดแทน</div>
              <div style={{ fontSize: '25px', fontWeight: 800, color: 'var(--gold-primary)' }}>
                {Number(result.compensationAmount || 0).toLocaleString('th-TH')} <span style={{ fontSize: '14px', fontWeight: 400, color: '#fff' }}>บาท</span>
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                ยื่นเรื่องวันที่: {formatThaiDate(result.submittedAt || result.createdAt)}
              </div>
            </div>
          </div>

          {/* Warning Banner for Exception Statuses (REJECTED_BY_KSP / DOC_REQUESTED) */}
          {isExceptionStatus && (
            <div style={{
              marginBottom: '20px',
              padding: '14px 16px',
              borderRadius: '10px',
              background: 'rgba(245, 158, 11, 0.14)',
              border: '1px solid rgba(245, 158, 11, 0.45)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '10px',
              color: '#fde68a',
              fontSize: '13.5px'
            }}>
              <AlertTriangle size={20} color="#fbbf24" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <div style={{ fontWeight: 700, marginBottom: '2px' }}>
                  {result.status === 'REJECTED_BY_KSP'
                    ? 'อยู่ระหว่างส่งกลับหน่วยต้นสังกัดเพื่อแก้ไข/เพิ่มเติมเอกสาร'
                    : 'บริษัทประกันภัยขอเอกสารหลักฐานเพิ่มเติม'}
                </div>
                <div style={{ fontSize: '12.5px', color: '#fef3c7' }}>
                  กรุณาประสานเจ้าหน้าที่กำลังพลของหน่วยต้นสังกัด ({result.unitName}) เพื่อตรวจสอบและจัดส่งเอกสารเพิ่มเติมในระบบ
                </div>
              </div>
            </div>
          )}

          {/* SLA Status Box */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            padding: '14px 18px',
            borderRadius: '10px',
            background: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid var(--border-glass)',
            marginBottom: '20px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Clock size={18} color={isPaidOrDone ? 'var(--emerald-success)' : 'var(--gold-primary)'} />
              <div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                  กรอบระยะเวลาดำเนินการ (SLA {result.totalSlaDays || 30} วัน)
                </div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#fff' }}>
                  {isPaidOrDone
                    ? `ใช้เวลาดำเนินการรวม ${result.daysElapsed ?? 0} วัน`
                    : `ดำเนินการมาแล้ว ${result.daysElapsed ?? 0} วัน`}
                </div>
              </div>
            </div>

            <div className={`sla-pill ${slaPillClass}`}>
              {isPaidOrDone
                ? `✓ โอนเงินแล้ว (${result.slaLabel})`
                : result.slaLabel}
            </div>
          </div>

          {/* Payment Summary Card (PDPA-Safe) */}
          {result.paymentSummary?.isPaid && (
            <div style={{
              marginBottom: '24px',
              padding: '16px 18px',
              borderRadius: '10px',
              background: 'rgba(16, 185, 129, 0.12)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  background: 'rgba(16, 185, 129, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <CreditCard size={20} color="var(--emerald-success)" />
                </div>
                <div>
                  <div style={{ fontWeight: 700, color: '#6ee7b7', fontSize: '14.5px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle2 size={15} />
                    <span>ดำเนินการโอนเงินสินไหมทดแทนเรียบร้อยแล้ว</span>
                  </div>
                  <div style={{ fontSize: '13px', color: '#e2e8f0', marginTop: '4px' }}>
                    วันที่โอนเงิน: <strong>{formatThaiDate(result.paymentSummary.transferDate || result.paymentSummary.paidAt)}</strong>
                    {result.paymentSummary.totalHeirs > 1 && (
                      <span> • โอนให้ทายาทผู้มีสิทธิครบทั้ง <strong>{result.paymentSummary.paidHeirsCount}/{result.paymentSummary.totalHeirs} ราย</strong></span>
                    )}
                  </div>
                  {result.paymentSummary.bankNames?.length > 0 && (
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      ธนาคารปลายทาง: {result.paymentSummary.bankNames.join(', ')} (สงวนเลขที่บัญชีตาม พ.ร.บ. PDPA)
                    </div>
                  )}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '11.5px', color: '#a7f3d0' }}>ยอดเงินที่โอนรวม</div>
                <div style={{ fontSize: '18px', fontWeight: 800, color: '#6ee7b7' }}>
                  {Number(result.paymentSummary.totalAmount || result.compensationAmount || 0).toLocaleString('th-TH')} บาท
                </div>
              </div>
            </div>
          )}

          {/* 5-Step Progress Indicator (Responsive: Horizontal on Desktop, Clean Cards on Mobile) */}
          <div style={{ marginBottom: '28px' }}>
            <h3 style={{ fontSize: '15px', color: 'var(--gold-light)', marginBottom: '14px' }}>
              ความคืบหน้า 5 ขั้นตอนการดำเนินเรื่อง
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '10px' }}>
              {STEPS.map((s) => {
                const isCompletedStep =
                  s.step < result.currentStep ||
                  (s.step === 4 && (result.status === 'PAID' || result.status === 'SK_NOTIFIED')) ||
                  (s.step === 5 && result.status === 'SK_NOTIFIED');
                const isCurrent = !isCompletedStep && s.step === result.currentStep;
                const isWarningCurrent = isCurrent && isExceptionStatus;

                return (
                  <div
                    key={s.step}
                    style={{
                      padding: '12px 10px',
                      borderRadius: '10px',
                      background: isWarningCurrent
                        ? 'rgba(245, 158, 11, 0.16)'
                        : isCurrent
                          ? 'rgba(212, 175, 55, 0.18)'
                          : isCompletedStep
                            ? 'rgba(16, 185, 129, 0.12)'
                            : 'rgba(255, 255, 255, 0.03)',
                      border: isWarningCurrent
                        ? '1px solid #f59e0b'
                        : isCurrent
                          ? '1px solid var(--gold-primary)'
                          : isCompletedStep
                            ? '1px solid rgba(16, 185, 129, 0.4)'
                            : '1px solid var(--border-glass)',
                      textAlign: 'center'
                    }}
                  >
                    <div style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '50%',
                      margin: '0 auto 8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '12px',
                      fontWeight: 700,
                      background: isCompletedStep
                        ? 'var(--emerald-success)'
                        : isWarningCurrent
                          ? '#f59e0b'
                          : isCurrent
                            ? 'var(--gold-primary)'
                            : 'rgba(255, 255, 255, 0.1)',
                      color: isCompletedStep || isCurrent ? '#070d1e' : 'var(--text-dim)'
                    }}>
                      {isCompletedStep ? '✓' : isWarningCurrent ? '!' : s.step}
                    </div>
                    <div style={{
                      fontSize: '12.5px',
                      fontWeight: 600,
                      color: isCompletedStep || isCurrent ? '#fff' : 'var(--text-dim)'
                    }}>
                      {s.title}
                    </div>
                    <div style={{
                      fontSize: '11px',
                      color: 'var(--text-muted)',
                      marginTop: '4px',
                      lineHeight: 1.35
                    }}>
                      {s.desc}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Public Timeline */}
          <div>
            <h3 style={{ fontSize: '15px', color: 'var(--cyan-accent)', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileText size={16} />
              <span>ประวัติการดำเนินเรื่อง (Timeline)</span>
            </h3>

            {Array.isArray(result.timeline) && result.timeline.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingLeft: '8px', borderLeft: '2px solid rgba(255, 255, 255, 0.12)' }}>
                {result.timeline.map((t, idx) => (
                  <div key={idx} style={{ paddingLeft: '14px', position: 'relative' }}>
                    <div style={{
                      position: 'absolute',
                      left: '-7px',
                      top: '5px',
                      width: '12px',
                      height: '12px',
                      borderRadius: '50%',
                      background: idx === result.timeline.length - 1 ? 'var(--gold-primary)' : 'var(--cyan-accent)',
                      border: '2px solid var(--bg-dark)'
                    }} />
                    <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                      {formatTimelineDate(t.timestamp)}
                    </div>
                    <div style={{ fontSize: '13.5px', color: '#fff', fontWeight: 600, marginTop: '2px' }}>
                      {t.actionLabel || t.action}
                    </div>
                    {t.remark && (
                      <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {t.remark}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: '13px', color: 'var(--text-dim)', padding: '12px 0' }}>
                ยังไม่มีประวัติการอัปเดตเพิ่มเติมในระบบ
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

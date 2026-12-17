// app/register/page.js
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Shield, UserPlus, CheckCircle2, AlertCircle, ArrowLeft, Clock, LogIn, UserCheck } from 'lucide-react';
import { MILITARY_RANKS, validateCitizenId, validatePhoneNumber, validateEmail, validateName, formatPhoneNumber } from '@/lib/thai-utils';
import { USER_ROLES } from '@/lib/constants';
import UnitAutocomplete from '@/components/UnitAutocomplete';
import { PasswordStrengthMeter, InlineValidationHint } from '@/components/MicroUX';

export default function RegisterPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    citizenId: '',
    rank: 'ร.อ.',
    firstName: '',
    lastName: '',
    position: 'นายทหารฝ่ายกำลังพล',
    unitId: '',
    unitName: '',
    requestedRole: 'UNIT_OFFICER',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
    pdpaAccepted: false
  });

  const [units, setUnits] = useState([]);
  const [unitsLoading, setUnitsLoading] = useState(true);
  const [unitsError, setUnitsError] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [registeredUser, setRegisteredUser] = useState(null);

  const loadUnits = useCallback(async () => {
    setUnitsLoading(true);
    try {
      const res = await fetch('/api/units', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.units)) {
        throw new Error(data.message || 'ไม่สามารถโหลดโครงสร้างหน่วยได้');
      }
      setUnits(data.units);
      setUnitsError('');
    } catch (err) {
      setUnitsError(err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูลหน่วย');
    } finally {
      setUnitsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUnits();
    const handleFocus = () => loadUnits();
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [loadUnits]);

  const handleUnitSelect = (unit) => {
    setFormData((prev) => ({
      ...prev,
      unitId: unit ? unit.id : '',
      unitName: unit ? unit.name : ''
    }));
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    // Check citizen ID
    if (!validateCitizenId(formData.citizenId)) {
      setErrorMsg('เลขประจำตัวประชาชน 13 หลักไม่ถูกต้องตามหลักตรวจสอบทางการ (Mod 11 Checksum)');
      return;
    }

    if (!validateName(formData.firstName)) {
      setErrorMsg('กรุณากรอกชื่อจริงอย่างน้อย 2 ตัวอักษร และต้องไม่มีตัวเลขหรือสัญลักษณ์พิเศษ');
      return;
    }

    if (!validateName(formData.lastName)) {
      setErrorMsg('กรุณากรอกนามสกุลอย่างน้อย 2 ตัวอักษร และต้องไม่มีตัวเลขหรือสัญลักษณ์พิเศษ');
      return;
    }

    if (!formData.unitId) {
      setErrorMsg('กรุณาพิมพ์ค้นหาและคลิกเลือกหน่วยสังกัดจากรายการโครงสร้างหน่วย');
      return;
    }

    // Check phone number (10 digits starting with 0)
    if (!validatePhoneNumber(formData.phone)) {
      setErrorMsg('เบอร์โทรศัพท์ติดต่อต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0 เช่น 0812345678 หรือ 09x-xxx-xxxx');
      return;
    }

    // Check email (must contain @ and valid domain)
    if (!validateEmail(formData.email)) {
      setErrorMsg('รูปแบบอีเมลไม่ถูกต้อง กรุณากรอกอีเมลที่มีเครื่องหมาย @ และชื่อโดเมนที่ถูกต้อง เช่น officer@army.mil.th');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setErrorMsg('รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }

    if (formData.password.length < 8 || !/[a-zA-Z]/.test(formData.password) || !/\d/.test(formData.password)) {
      setErrorMsg('เพื่อความปลอดภัยไซเบอร์ รหัสผ่านต้องมีความยาวอย่างน้อย 8 ตัวอักษร และมีทั้งตัวอักษรภาษาอังกฤษและตัวเลข');
      return;
    }

    if (!formData.pdpaAccepted) {
      setErrorMsg('กรุณายอมรับนโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA) และการจัดเก็บประวัติการใช้งานก่อนลงทะเบียน');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'การลงทะเบียนไม่สำเร็จ');
      }

      setRegisteredUser(data.user);
      setIsSuccess(true);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="container" style={{ paddingTop: '60px', maxWidth: '640px' }}>
        <div className="glass-panel" style={{ padding: '40px 32px', textAlign: 'center' }}>
          <div style={{
            width: '68px',
            height: '68px',
            borderRadius: '20px',
            background: 'rgba(245, 158, 11, 0.18)',
            border: '2px solid var(--amber-warning)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 18px',
            color: 'var(--amber-warning)'
          }}>
            <Clock size={36} />
          </div>

          <span className="badge badge-amber" style={{ fontSize: '13px', padding: '6px 14px', marginBottom: '14px', display: 'inline-block' }}>
            สถานะ: รอการอนุมัติสิทธิ์ (Pending Approval)
          </span>

          <h1 style={{ fontSize: '24px', fontWeight: 700, margin: '8px 0' }}>
            ลงทะเบียนขอใช้งานระบบสำเร็จแล้ว
          </h1>

          <p style={{ color: 'var(--text-muted)', fontSize: '14.5px', lineHeight: 1.7, margin: '14px 0 24px' }}>
            ข้อมูลคำขอลงทะเบียนของ <strong>{formData.rank} {formData.firstName} {formData.lastName}</strong> สังกัด <strong>{registeredUser?.unitName || formData.unitName}</strong> ถูกบันทึกเข้าสู่ระบบเรียบร้อยแล้ว<br />
            ตามนโยบายความมั่นคงปลอดภัย (RBAC) บัญชีของท่านต้องได้รับการตรวจสอบและอนุมัติสิทธิ์จากผู้ดูแลระบบส่วนกลาง (Admin) ก่อนเข้าใช้งาน
          </p>

          <div style={{ background: 'rgba(255, 255, 255, 0.04)', borderRadius: '10px', padding: '16px', marginBottom: '26px', textAlign: 'left', fontSize: '13.5px', border: '1px solid var(--border-subtle)' }}>
            <div style={{ color: 'var(--text-dim)', marginBottom: '8px', fontWeight: 600 }}>สรุปข้อมูลการลงทะเบียน:</div>
            <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', gap: '6px' }}>
              <span style={{ color: 'var(--text-muted)' }}>เลข ปชช.:</span>
              <span style={{ fontFamily: 'monospace', color: 'var(--gold-primary)' }}>{formData.citizenId}</span>
              <span style={{ color: 'var(--text-muted)' }}>อีเมลเข้าใช้งาน:</span>
              <span>{formData.email}</span>
              <span style={{ color: 'var(--text-muted)' }}>บทบาทที่ขอ:</span>
              <span style={{ color: 'var(--cyan-accent)' }}>{USER_ROLES[formData.requestedRole]?.label || formData.requestedRole}</span>
              <span style={{ color: 'var(--text-muted)' }}>หน่วยงาน:</span>
              <span>{registeredUser?.unitName || formData.unitName}</span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <Link href="/login" className="btn btn-primary" style={{ padding: '10px 24px' }}>
              <LogIn size={16} />
              <span>ไปยังหน้าเข้าสู่ระบบ (Login)</span>
            </Link>
            <Link href="/" className="btn btn-secondary" style={{ padding: '10px 20px' }}>
              <ArrowLeft size={16} />
              <span>กลับสู่หน้าหลัก</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingTop: '30px', paddingBottom: '50px', maxWidth: '740px' }}>
      
      <div className="glass-panel" style={{ padding: 'clamp(20px, 5vw, 36px)' }}>
        
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div style={{
            width: '76px',
            height: '76px',
            borderRadius: '50%',
            overflow: 'hidden',
            margin: '0 auto 14px',
            boxShadow: '0 0 24px rgba(20, 184, 166, 0.45)',
            border: '2px solid rgba(255, 255, 255, 0.25)',
            background: '#041417',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <img 
              src="/logo.png" 
              alt="ตราสัญลักษณ์ กรมกำลังพลทหารบก" 
              width={76} 
              height={76} 
              style={{ objectFit: 'contain' }}
            />
          </div>
          <h1 style={{ fontSize: 'clamp(18px, 4.5vw, 22px)', fontWeight: 700 }}>ลงทะเบียนขอใช้งานระบบสินไหม ทบ.</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '13.5px', marginTop: '4px' }}>
            ระบบมีกลไกตรวจสอบเลขประจำตัวประชาชน 13 หลัก และแอดมินเป็นผู้อนุมัติสิทธิ์ก่อนเริ่มใช้งาน
          </p>
        </div>

        {errorMsg && (
          <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid var(--ruby-danger)', borderRadius: '8px', padding: '12px 16px', marginBottom: '20px', color: '#fca5a5', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13.5px' }}>
            <AlertCircle size={18} />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleRegister}>
          
          {/* เลขประจำตัวประชาชน 13 หลัก */}
          <div className="form-group">
            <label className="form-label required">เลขประจำตัวประชาชน (13 หลัก) - ใช้เป็นกุญแจตรวจสอบสิทธิ์</label>
            <input 
              type="text" 
              className="form-input"
              placeholder="เลขประจำตัวประชาชน 13 หลักของผู้ขอใช้งาน"
              maxLength={13}
              value={formData.citizenId}
              onChange={(e) => setFormData({ ...formData, citizenId: e.target.value.replace(/\D/g, '') })}
              required
            />
            {formData.citizenId && (
              <span style={{ fontSize: '12px', marginTop: '4px', display: 'block', color: validateCitizenId(formData.citizenId) ? 'var(--emerald-success)' : 'var(--ruby-danger)' }}>
                {validateCitizenId(formData.citizenId) ? '✓ เลขบัตรประจำตัวประชาชนถูกต้องตามเกณฑ์ Mod 11' : '✗ เลขบัตร ปชช. ไม่ถูกต้องตามหลักตรวจสอบ'}
              </span>
            )}
          </div>

          <div className="grid-cols-3">
            <div className="form-group">
              <label className="form-label required">ยศ / คำนำหน้านาม</label>
              <select 
                className="form-select"
                value={formData.rank}
                onChange={(e) => setFormData({ ...formData, rank: e.target.value })}
                required
              >
                {MILITARY_RANKS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label required">ชื่อ</label>
              <input 
                type="text" 
                className="form-input"
                placeholder="ชื่อจริง (เช่น สมศักดิ์)"
                value={formData.firstName}
                onChange={(e) => setFormData({ ...formData, firstName: e.target.value.replace(/[0-9]/g, '') })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label required">นามสกุล</label>
              <input 
                type="text" 
                className="form-input"
                placeholder="นามสกุล (เช่น มั่นคง)"
                value={formData.lastName}
                onChange={(e) => setFormData({ ...formData, lastName: e.target.value.replace(/[0-9]/g, '') })}
                required
              />
            </div>
          </div>

          {/* บทบาทที่ขอใช้งาน (Role Request) */}
          <div className="form-group">
            <label className="form-label required">บทบาทหน้าที่ที่ขอใช้งานในระบบ (Role)</label>
            <select 
              className="form-select"
              value={formData.requestedRole}
              onChange={(e) => setFormData({ ...formData, requestedRole: e.target.value })}
              required
            >
              <option value="UNIT_OFFICER">1. เจ้าหน้าที่หน่วย (ผู้เสนอเรื่อง กพ.4 และเอกสาร)</option>
              <option value="KSP_OFFICER">2. กพ.ทบ. (กสพ.ฯ ตรวจเอกสาร 10 รายการ)</option>
              <option value="COMMANDER">3. ผู้บังคับบัญชา (จก.กพ.ทบ. ลงนามอนุมัติ)</option>
              <option value="INSURANCE_REP">4. บริษัทประกันภัย (โอนเงินสินไหม)</option>
              <option value="SK_OFFICER">5. สก.ทบ. (รับทราบยอดจ่าย/สวัสดิการ)</option>
            </select>
            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '4px' }}>
              * ผู้ดูแลระบบ (Admin) จะพิจารณาอนุมัติและปรับบทบาทตามความเหมาะสมจริงก่อนเปิดใช้งาน
            </div>
          </div>

          <div className="form-group">
            <label className="form-label required">ตำแหน่ง</label>
            <input 
              type="text" 
              className="form-input"
              placeholder="เช่น นายทหารกำลังพล, หน.ฝกร."
              value={formData.position}
              onChange={(e) => setFormData({ ...formData, position: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label required">หน่วยสังกัด (สิทธิจะถูกผูกกับหน่วยนี้)</label>
            <UnitAutocomplete
              units={units}
              value={formData.unitId}
              onChange={handleUnitSelect}
              loading={unitsLoading}
              error={unitsError}
              onRetry={loadUnits}
              required
            />
            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '5px' }}>
              * ข้อมูลเชื่อมโยงโดยตรงกับโครงสร้างหน่วยในเมนู &quot;จัดการโครงสร้างหน่วย&quot; (พิมพ์ชื่อหน่วย ชื่อย่อ รหัสหน่วย หรือจังหวัดเพื่อค้นหา)
            </div>
          </div>

          <div className="grid-cols-2">
            {/* เบอร์โทรศัพท์ติดต่อ (บังคับ 10 หลัก) */}
            <div className="form-group">
              <label className="form-label required">
                เบอร์โทรศัพท์ติดต่อ (10 หลัก)
              </label>
              <input 
                type="tel" 
                className="form-input"
                placeholder="08xxxxxxxx (10 หลัก)"
                maxLength={10}
                value={formData.phone}
                onChange={(e) => {
                  const numOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                  setFormData({ ...formData, phone: numOnly });
                }}
                required
              />
              <div style={{ fontSize: '11.5px', marginTop: '4px' }}>
                {!formData.phone ? (
                  <span style={{ color: 'var(--text-dim)' }}>กรอกตัวเลข 10 หลักขึ้นต้นด้วย 0 เช่น 0812345678</span>
                ) : formData.phone.length < 10 ? (
                  <span style={{ color: '#fbbf24' }}>⚠️ กำลังกรอก {formData.phone.length}/10 หลัก (ต้องการอีก {10 - formData.phone.length} หลัก)</span>
                ) : validatePhoneNumber(formData.phone) ? (
                  <span style={{ color: 'var(--emerald-success)' }}>✓ เบอร์โทรศัพท์ถูกต้อง ({formatPhoneNumber(formData.phone)})</span>
                ) : (
                  <span style={{ color: 'var(--ruby-danger)' }}>✗ เบอร์โทรศัพท์ 10 หลักต้องขึ้นต้นด้วย 0</span>
                )}
              </div>
            </div>

            {/* Email (ใช้อีเมลสำหรับเข้าสู่ระบบ มี @) */}
            <div className="form-group">
              <label className="form-label required">
                Email (ใช้อีเมลสำหรับเข้าสู่ระบบ)
              </label>
              <input 
                type="email" 
                className="form-input"
                placeholder="officer@army.mil.th"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value.trim().toLowerCase() })}
                required
              />
              <div style={{ fontSize: '11.5px', marginTop: '4px' }}>
                {!formData.email ? (
                  <span style={{ color: 'var(--text-dim)' }}>อีเมลต้องมีเครื่องหมาย @ และชื่อโดเมนสำหรับเข้าสู่ระบบ</span>
                ) : !formData.email.includes('@') ? (
                  <span style={{ color: '#fbbf24' }}>⚠️ อีเมลจำเป็นต้องมีเครื่องหมาย @ (เช่น @army.mil.th หรือ @gmail.com)</span>
                ) : validateEmail(formData.email) ? (
                  <span style={{ color: 'var(--emerald-success)' }}>✓ รูปแบบอีเมลถูกต้องสำหรับเข้าใช้งาน</span>
                ) : (
                  <span style={{ color: 'var(--ruby-danger)' }}>✗ รูปแบบอีเมลไม่ถูกต้อง กรุณาระบุชื่อโดเมน เช่น .com, .mil.th</span>
                )}
              </div>
            </div>
          </div>

          <div className="grid-cols-2">
            <div className="form-group">
              <label className="form-label required">รหัสผ่าน</label>
              <input 
                type="password" 
                className="form-input"
                placeholder="อย่างน้อย 8 ตัวอักษร (ตัวอักษร + ตัวเลข)"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                required
              />
              <PasswordStrengthMeter password={formData.password} />
            </div>

            <div className="form-group">
              <label className="form-label required">ยืนยันรหัสผ่าน</label>
              <input 
                type="password" 
                className={`form-input ${formData.confirmPassword ? (formData.password === formData.confirmPassword ? 'input-valid' : 'input-invalid') : ''}`}
                placeholder="กรอกรหัสผ่านซ้ำอีกครั้ง"
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                required
              />
              <InlineValidationHint
                show={Boolean(formData.confirmPassword)}
                valid={formData.password === formData.confirmPassword}
                validText="รหัสผ่านตรงกัน"
                invalidText="รหัสผ่านไม่ตรงกัน กรุณาตรวจสอบอีกครั้ง"
              />
            </div>
          </div>

          <div style={{
            padding: '12px 14px',
            borderRadius: '8px',
            background: 'rgba(20, 184, 166, 0.08)',
            border: '1px solid rgba(20, 184, 166, 0.3)',
            marginBottom: '16px'
          }}>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.55 }}>
              <input
                type="checkbox"
                checked={formData.pdpaAccepted}
                onChange={(e) => setFormData({ ...formData, pdpaAccepted: e.target.checked })}
                style={{ marginTop: '3px', width: '16px', height: '16px', accentColor: 'var(--cyan-accent)' }}
                required
              />
              <span>
                ข้าพเจ้าได้อ่านและยินยอมตาม{' '}
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('rta_open_pdpa_settings', { detail: { tab: 'policy' } }))}
                  style={{ background: 'transparent', border: 'none', color: 'var(--gold-light)', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: '13px' }}
                >
                  นโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA)
                </button>{' '}
                และรับทราบการจัดเก็บประวัติการใช้งาน (Audit Log) ตามมาตรฐานความมั่นคงปลอดภัยไซเบอร์
              </span>
            </label>
          </div>

          <button 
            type="submit" 
            className="btn btn-primary"
            style={{ width: '100%', padding: '12px', marginTop: '10px' }}
            disabled={loading}
          >
            {loading ? <span className="ux-spinner" /> : <UserPlus size={18} />}
            <span>{loading ? 'กำลังส่งข้อมูลลงทะเบียน...' : 'ส่งคำขอลงทะเบียน (รอแอดมินอนุมัติ)'}</span>
          </button>

          <div style={{ textAlign: 'center', marginTop: '18px', fontSize: '13px', color: 'var(--text-dim)' }}>
            มีบัญชีผู้ใช้งานที่ได้รับการอนุมัติแล้ว? <Link href="/login" style={{ color: 'var(--cyan-accent)' }}>เข้าสู่ระบบที่นี่</Link>
          </div>

        </form>

      </div>

    </div>
  );
}

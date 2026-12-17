// app/reset-password/page.js
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  KeyRound,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  ShieldCheck,
  Mail,
  Send,
  Eye,
  EyeOff,
  Check,
  X,
  Clock
} from 'lucide-react';
import { validateCitizenId, validatePhoneNumber, validateEmail } from '@/lib/thai-utils';
import { PasswordStrengthMeter } from '@/components/MicroUX';

export default function ResetPasswordPage() {
  const router = useRouter();

  // Mode: 'email' (ส่งลิงก์ทางอีเมล) | 'mfa' (ยืนยันตัวตน 3 ขั้นตอน) | 'token' (เปิดจากลิงก์ในอีเมล)
  const [mode, setMode] = useState('email');
  const [urlToken, setUrlToken] = useState('');
  const [tokenInfo, setTokenInfo] = useState(null);
  const [checkingToken, setCheckingToken] = useState(false);

  // Email Request Mode
  const [emailIdentifier, setEmailIdentifier] = useState('');

  // MFA Mode
  const [citizenId, setCitizenId] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  // Password inputs (used in both token mode & mfa mode)
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const t = params.get('token');
    if (t) {
      setUrlToken(t);
      setMode('token');
      verifyToken(t);
    }
  }, []);

  const verifyToken = async (tokenVal) => {
    setCheckingToken(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/auth/reset-password?token=${encodeURIComponent(tokenVal)}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setTokenInfo({ valid: false, message: data.message || 'ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้องหรือหมดอายุแล้ว' });
      } else {
        setTokenInfo({ valid: true, userName: data.userName, email: data.email, expiresAt: data.expiresAt });
      }
    } catch (err) {
      setTokenInfo({ valid: false, message: 'ไม่สามารถตรวจสอบลิงก์รีเซ็ตรหัสผ่านได้' });
    } finally {
      setCheckingToken(false);
    }
  };

  // 1. ขอลิงก์รีเซ็ตรหัสผ่านทางอีเมล (Gmail SMTP)
  const handleRequestEmailReset = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!emailIdentifier.trim()) {
      setErrorMsg('กรุณากรอกอีเมล หรือเลขประจำตัวประชาชน 13 หลักที่ลงทะเบียนไว้');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: emailIdentifier.trim() })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'ไม่สามารถส่งลิงก์รีเซ็ตรหัสผ่านได้');
      }
      setSuccessMsg(data.message);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  // 2. ตั้งรหัสผ่านใหม่ผ่าน Token จากลิงก์อีเมล
  const handleTokenReset = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (newPassword !== confirmPassword) {
      setErrorMsg('รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    if (newPassword.length < 8 || !/[a-zA-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setErrorMsg('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 8 ตัวอักษร และประกอบด้วยตัวอักษรภาษาอังกฤษและตัวเลข');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: urlToken, newPassword })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'ตั้งรหัสผ่านใหม่ไม่สำเร็จ');
      }
      setSuccessMsg(data.message);
      setTimeout(() => {
        router.push('/login');
      }, 1800);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  // 3. รีเซ็ตรหัสผ่านแบบยืนยันตัวตน 3 ขั้นตอน (เดิม)
  const handleMfaReset = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!validateCitizenId(citizenId)) {
      setErrorMsg('เลขประจำตัวประชาชน 13 หลักไม่ถูกต้องตามหลักตรวจสอบทางการ (Mod 11 Checksum)');
      return;
    }
    if (!validateEmail(email)) {
      setErrorMsg('รูปแบบอีเมลไม่ถูกต้อง กรุณากรอกอีเมลที่มีเครื่องหมาย @ และชื่อโดเมน');
      return;
    }
    if (!validatePhoneNumber(phone)) {
      setErrorMsg('เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลัก ขึ้นต้นด้วย 0 เช่น 0812345678');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('รหัสผ่านใหม่และการยืนยันไม่ตรงกัน');
      return;
    }
    if (newPassword.length < 8 || !/[a-zA-Z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setErrorMsg('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 8 ตัวอักษร และประกอบด้วยตัวอักษรภาษาอังกฤษและตัวเลข');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ citizenId, email, phone, newPassword })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'รีเซ็ตรหัสผ่านไม่สำเร็จ');
      }
      setSuccessMsg(data.message);
      setTimeout(() => {
        router.push('/login');
      }, 1600);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const renderPasswordFields = () => (
    <>
      <div className="form-group">
        <label className="form-label required">รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร มีตัวอักษรอังกฤษ + ตัวเลข)</label>
        <div style={{ position: 'relative' }}>
          <input
            type={showNewPwd ? 'text' : 'password'}
            className="form-input"
            style={{ paddingRight: '40px' }}
            placeholder="ระบุรหัสผ่านใหม่ เช่น Army2026"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <button
            type="button"
            onClick={() => setShowNewPwd((v) => !v)}
            style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            {showNewPwd ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
      </div>

      <div className="form-group">
        <label className="form-label required">ยืนยันรหัสผ่านใหม่</label>
        <div style={{ position: 'relative' }}>
          <input
            type={showConfirmPwd ? 'text' : 'password'}
            className="form-input"
            style={{ paddingRight: '40px' }}
            placeholder="กรอกรหัสผ่านใหม่อีกครั้ง"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          <button
            type="button"
            onClick={() => setShowConfirmPwd((v) => !v)}
            style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
          >
            {showConfirmPwd ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
      </div>

      <div style={{
        background: 'rgba(0,0,0,0.25)',
        borderRadius: '8px',
        padding: '10px 12px',
        fontSize: '12px',
        marginBottom: '16px',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '6px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: newPassword.length >= 8 ? 'var(--emerald-success)' : 'var(--text-dim)' }}>
          {newPassword.length >= 8 ? <Check size={13} /> : <X size={13} />}
          <span>อย่างน้อย 8 ตัวอักษร</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: /[a-zA-Z]/.test(newPassword) ? 'var(--emerald-success)' : 'var(--text-dim)' }}>
          {/[a-zA-Z]/.test(newPassword) ? <Check size={13} /> : <X size={13} />}
          <span>มีตัวอักษรอังกฤษ</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: /\d/.test(newPassword) ? 'var(--emerald-success)' : 'var(--text-dim)' }}>
          {/\d/.test(newPassword) ? <Check size={13} /> : <X size={13} />}
          <span>มีตัวเลข 0-9</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: confirmPassword && newPassword === confirmPassword ? 'var(--emerald-success)' : 'var(--text-dim)' }}>
          {confirmPassword && newPassword === confirmPassword ? <Check size={13} /> : <X size={13} />}
          <span>ยืนยันรหัสผ่านตรงกัน</span>
        </div>
      </div>

      <PasswordStrengthMeter password={newPassword} />
    </>
  );

  return (
    <div className="container" style={{ paddingTop: '44px', paddingBottom: '60px', maxWidth: '560px' }}>
      <div className="glass-panel" style={{ padding: '32px' }}>
        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <div style={{
            width: '54px',
            height: '54px',
            borderRadius: '14px',
            background: mode === 'email' ? 'rgba(6, 182, 212, 0.18)' : 'rgba(212, 175, 55, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 12px',
            color: mode === 'email' ? 'var(--cyan-accent)' : 'var(--gold-primary)'
          }}>
            {mode === 'email' ? <Mail size={28} /> : <KeyRound size={28} />}
          </div>
          <h1 style={{ fontSize: '20px', fontWeight: 700 }}>
            {mode === 'token' ? 'ตั้งรหัสผ่านใหม่ (ผ่านลิงก์อีเมล)' : 'รีเซ็ตรหัสผ่านผู้ใช้งาน'}
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginTop: '4px' }}>
            {mode === 'token'
              ? 'กรุณากำหนดรหัสผ่านใหม่สำหรับเข้าสู่ระบบเสนอขอรับสิทธิเงินค่าสินไหมทดแทน ทบ.'
              : 'เลือกรับลิงก์ตั้งรหัสผ่านใหม่ทางอีเมล หรือยืนยันตัวตน 3 ขั้นตอน'}
          </p>
        </div>

        {/* Mode Switcher Tabs (เฉพาะเมื่อไม่ได้เปิดมาจากลิงก์ ?token=) */}
        {mode !== 'token' && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '8px',
            background: 'rgba(0,0,0,0.28)',
            padding: '4px',
            borderRadius: '10px',
            border: '1px solid var(--border-glass)',
            marginBottom: '20px'
          }}>
            <button
              type="button"
              onClick={() => {
                setMode('email');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`btn btn-sm ${mode === 'email' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ justifyContent: 'center', gap: '6px', padding: '9px 10px', fontSize: '12.5px' }}
            >
              <Mail size={14} />
              <span>ส่งลิงก์ทางอีเมล</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('mfa');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`btn btn-sm ${mode === 'mfa' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ justifyContent: 'center', gap: '6px', padding: '9px 10px', fontSize: '12.5px' }}
            >
              <ShieldCheck size={14} />
              <span>ยืนยันตัวตน 3 ขั้นตอน</span>
            </button>
          </div>
        )}

        {errorMsg && (
          <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid var(--ruby-danger)', borderRadius: '8px', padding: '10px 14px', marginBottom: '18px', color: '#fca5a5', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div style={{ background: 'rgba(16, 185, 129, 0.15)', border: '1px solid var(--emerald-success)', borderRadius: '8px', padding: '12px 14px', marginBottom: '18px', color: '#6ee7b7', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', lineHeight: 1.55 }}>
            <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* ============================================================ */}
        {/* MODE 1: เปิดจากลิงก์ในอีเมล (?token=...) */}
        {/* ============================================================ */}
        {mode === 'token' && (
          checkingToken ? (
            <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-muted)', fontSize: '14px' }}>
              <Clock size={24} style={{ margin: '0 auto 8px' }} />
              <div>กำลังตรวจสอบความถูกต้องของลิงก์รีเซ็ตรหัสผ่าน...</div>
            </div>
          ) : tokenInfo && !tokenInfo.valid ? (
            <div style={{ textAlign: 'center', padding: '16px 0' }}>
              <div style={{ color: '#fca5a5', fontSize: '14px', marginBottom: '18px' }}>
                ⚠️ {tokenInfo.message}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode('email');
                  setUrlToken('');
                  setTokenInfo(null);
                  setErrorMsg('');
                }}
                className="btn btn-primary"
                style={{ gap: '6px' }}
              >
                <Mail size={15} />
                <span>ขอลิงก์รีเซ็ตรหัสผ่านใหม่ทางอีเมล</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleTokenReset}>
              {tokenInfo?.userName && (
                <div style={{
                  padding: '12px 14px',
                  borderRadius: '8px',
                  background: 'rgba(16, 185, 129, 0.1)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  marginBottom: '18px',
                  fontSize: '13px'
                }}>
                  <div style={{ color: '#6ee7b7', fontWeight: 600 }}>บัญชีผู้ใช้งาน: {tokenInfo.userName}</div>
                  <div style={{ color: 'var(--text-dim)', fontSize: '12px', marginTop: '2px' }}>อีเมล: {tokenInfo.email}</div>
                </div>
              )}

              {renderPasswordFields()}

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary"
                style={{ width: '100%', justifyContent: 'center', padding: '12px', fontWeight: 700 }}
              >
                {loading ? 'กำลังบันทึกรหัสผ่านใหม่...' : 'ยืนยันตั้งรหัสผ่านใหม่'}
              </button>
            </form>
          )
        )}

        {/* ============================================================ */}
        {/* MODE 2: ขอรับลิงก์รีเซ็ตรหัสผ่านทางอีเมล (Gmail SMTP) */}
        {/* ============================================================ */}
        {mode === 'email' && (
          <form onSubmit={handleRequestEmailReset}>
            <div style={{
              padding: '11px 14px',
              borderRadius: '8px',
              background: 'rgba(6, 182, 212, 0.1)',
              border: '1px solid rgba(6, 182, 212, 0.3)',
              color: 'var(--text-muted)',
              fontSize: '12.5px',
              lineHeight: 1.55,
              marginBottom: '18px'
            }}>
              ระบบจะส่งลิงก์สำหรับกำหนดรหัสผ่านใหม่ (ใช้งานได้ครั้งเดียว หมดอายุใน 30 นาที) ไปยังอีเมลที่ท่านลงทะเบียนไว้ผ่าน <strong>Gmail SMTP</strong>
            </div>

            <div className="form-group">
              <label className="form-label required">อีเมล หรือ เลขประจำตัวประชาชน 13 หลัก ที่ลงทะเบียนไว้</label>
              <input
                type="text"
                className="form-input"
                placeholder="เช่น officer@army.mil.th หรือ 1100100100101"
                value={emailIdentifier}
                onChange={(e) => setEmailIdentifier(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '12px', fontWeight: 700, gap: '8px' }}
            >
              <Send size={16} />
              <span>{loading ? 'กำลังส่งอีเมล...' : 'ส่งลิงก์กำหนดรหัสผ่านใหม่ทางอีเมล'}</span>
            </button>
          </form>
        )}

        {/* ============================================================ */}
        {/* MODE 3: ยืนยันตัวตน 3 ขั้นตอน (เดิม) */}
        {/* ============================================================ */}
        {mode === 'mfa' && (
          <>
            <div style={{
              padding: '10px 12px',
              borderRadius: '8px',
              background: 'rgba(20, 184, 166, 0.1)',
              border: '1px solid rgba(20, 184, 166, 0.3)',
              color: 'var(--text-muted)',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              marginBottom: '18px'
            }}>
              <ShieldCheck size={16} color="var(--cyan-accent)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>บัญชีระดับผู้ดูแลระบบ (Admin) และผู้บังคับบัญชาไม่อนุญาตให้รีเซ็ตผ่านโหมด 3 ขั้นตอน กรุณาใช้โหมดส่งลิงก์ทางอีเมลหรือติดต่อผู้ดูแลระบบส่วนกลาง</span>
            </div>

            <form onSubmit={handleMfaReset}>
              <div className="form-group">
                <label className="form-label required">1. เลขประจำตัวประชาชน (13 หลัก)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="กรอกตัวเลข 13 หลัก"
                  maxLength={13}
                  value={citizenId}
                  onChange={(e) => setCitizenId(e.target.value.replace(/\D/g, '').slice(0, 13))}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label required">2. อีเมลที่ลงทะเบียนไว้ (ต้องมี @)</label>
                <input
                  type="email"
                  className="form-input"
                  placeholder="officer@army.mil.th"
                  value={email}
                  onChange={(e) => setEmail(e.target.value.trim().toLowerCase())}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label required">3. เบอร์โทรศัพท์ที่ลงทะเบียนไว้ (10 หลัก)</label>
                <input
                  type="tel"
                  className="form-input"
                  placeholder="08xxxxxxxx (10 หลัก)"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  required
                />
              </div>

              {renderPasswordFields()}

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary"
                style={{ width: '100%', justifyContent: 'center', padding: '12px', fontWeight: 700 }}
              >
                {loading ? 'กำลังดำเนินการ...' : 'ยืนยันตัวตนและตั้งรหัสผ่านใหม่'}
              </button>
            </form>
          </>
        )}

        <div style={{ marginTop: '20px', textAlign: 'center', borderTop: '1px solid var(--border-glass)', paddingTop: '16px' }}>
          <Link href="/login" style={{ color: 'var(--cyan-accent)', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}>
            <ArrowLeft size={14} />
            <span>กลับสู่หน้าเข้าสู่ระบบ (Login)</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

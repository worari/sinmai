// components/GmailSmtpSettingsCard.js
// การ์ดตั้งค่าและทดสอบการส่งอีเมลผ่าน Gmail SMTP (App Password) สำหรับระบบรีเซ็ตรหัสผ่าน
'use client';

import { useState, useEffect } from 'react';
import {
  Mail,
  Send,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Save,
  ShieldCheck,
  RefreshCw
} from 'lucide-react';

export default function GmailSmtpSettingsCard() {
  const [config, setConfig] = useState({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    user: '',
    pass: '',
    hasPass: false,
    from: '',
    appUrl: 'https://sinmai.rta.mi.th',
    enabled: false
  });
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [verifyInfo, setVerifyInfo] = useState(null);

  const getCurrentUserId = () => {
    try {
      const saved = localStorage.getItem('rta_user');
      return saved ? JSON.parse(saved)?.id : null;
    } catch {
      return null;
    }
  };

  const loadMailConfig = async () => {
    try {
      const uid = getCurrentUserId();
      const res = await fetch('/api/mail', {
        cache: 'no-store',
        credentials: 'include',
        headers: uid ? { 'x-user-id': uid } : {}
      });
      const data = await res.json();
      if (data.success && data.config) {
        setConfig(data.config);
        if (!testEmail && data.config.user) {
          setTestEmail(data.config.user);
        }
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadMailConfig();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const uid = getCurrentUserId();
      const res = await fetch('/api/mail', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(uid ? { 'x-user-id': uid } : {})
        },
        body: JSON.stringify({
          action: 'UPDATE_CONFIG',
          ...config
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'บันทึกการตั้งค่าไม่สำเร็จ');
      }
      if (data.config) setConfig(data.config);
      if (data.verifyResult) setVerifyInfo(data.verifyResult);
      if (data.verifyResult && !data.verifyResult.ok) {
        setErrorMsg(`บันทึกแล้ว แต่เชื่อมต่อ Gmail SMTP ไม่สำเร็จ: ${data.verifyResult.error}`);
      } else {
        setStatusMsg(data.message || 'บันทึกการตั้งค่า Gmail SMTP เรียบร้อยแล้ว');
      }
    } catch (err) {
      const msg = String(err?.message || '');
      if (msg.includes('Failed to fetch')) {
        setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ (Failed to fetch) กรุณาตรวจสอบว่าเซิร์ฟเวอร์ทำงานอยู่แล้วรีเฟรชหน้าเว็บ');
      } else if (msg.includes('535') || msg.includes('BadCredentials')) {
        setErrorMsg('Gmail ปฏิเสธการเข้าสู่ระบบ (535): กรุณาตรวจสอบว่า App Password 16 หลักถูกสร้างจากบัญชี Gmail เดียวกันกับ SMTP_USER');
      } else {
        setErrorMsg(msg || 'บันทึกการตั้งค่าไม่สำเร็จ');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleTestMail = async () => {
    setTesting(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const uid = getCurrentUserId();
      const res = await fetch('/api/mail', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(uid ? { 'x-user-id': uid } : {})
        },
        body: JSON.stringify({
          action: 'TEST_MAIL',
          testEmail: testEmail.trim() || config.user
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'ส่งอีเมลทดสอบไม่สำเร็จ');
      }
      setStatusMsg(data.message);
      setVerifyInfo({ ok: true });
    } catch (err) {
      const msg = String(err?.message || '');
      if (msg.includes('Failed to fetch')) {
        setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ (Failed to fetch) กรุณาตรวจสอบว่าเซิร์ฟเวอร์ทำงานอยู่แล้วรีเฟรชหน้าเว็บ');
      } else if (msg.includes('535') || msg.includes('BadCredentials')) {
        setErrorMsg('Gmail ปฏิเสธการเข้าสู่ระบบ (535): กรุณาตรวจสอบว่า App Password 16 หลักถูกสร้างจากบัญชี Gmail เดียวกันกับ SMTP_USER');
      } else {
        setErrorMsg(msg || 'ส่งอีเมลทดสอบไม่สำเร็จ');
      }
      setVerifyInfo({ ok: false, error: msg });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="glass-panel" style={{ padding: '24px', marginBottom: '28px', borderTop: '3px solid #38bdf8' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
        <h2 style={{ fontSize: '17px', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
          <Mail size={19} color="#38bdf8" />
          <span>ตั้งค่าอีเมล Gmail SMTP (App Password) สำหรับรีเซ็ตรหัสผ่าน</span>
        </h2>

        <span className={`badge ${config.enabled && config.hasPass ? 'badge-emerald' : 'badge-amber'}`}>
          {config.enabled && config.hasPass ? '✓ เปิดใช้งาน Gmail SMTP' : 'ยังไม่ตั้งค่า / ปิดใช้งาน'}
        </span>
      </div>

      {/* คู่มือสั้นๆ การสร้าง Gmail App Password */}
      <div style={{
        background: 'rgba(56, 189, 248, 0.08)',
        border: '1px solid rgba(56, 189, 248, 0.28)',
        borderRadius: '10px',
        padding: '12px 16px',
        marginBottom: '16px',
        fontSize: '12.5px',
        color: 'var(--text-muted)',
        lineHeight: 1.65
      }}>
        <div style={{ fontWeight: 700, color: '#7dd3fc', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <ShieldCheck size={15} />
          <span>ขั้นตอนรับรหัสผ่าน Gmail App Password (16 หลัก):</span>
        </div>
        <div>
          1. เข้าบัญชี Google ที่ <strong>myaccount.google.com/security</strong> → เปิดใช้งาน <strong>2-Step Verification</strong><br />
          2. ค้นหาเมนู <strong>App passwords (รหัสผ่านสำหรับแอป)</strong> → ตั้งชื่อแอป เช่น <code>RTA Sinmai</code> → คัดลอกรหัส 16 หลักมาวางด้านล่าง
        </div>
      </div>

      {statusMsg && (
        <div style={{ background: 'rgba(16, 185, 129, 0.14)', border: '1px solid var(--emerald-success)', borderRadius: '8px', padding: '10px 14px', marginBottom: '14px', color: '#6ee7b7', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CheckCircle2 size={16} />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div style={{ background: 'rgba(239, 68, 68, 0.14)', border: '1px solid var(--ruby-danger)', borderRadius: '8px', padding: '10px 14px', marginBottom: '14px', color: '#fca5a5', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave}>
        <div style={{ marginBottom: '14px' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13.5px', color: '#fff', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
              style={{ width: '17px', height: '17px', accentColor: '#38bdf8' }}
            />
            <span>เปิดใช้งานระบบส่งอีเมลรีเซ็ตรหัสผ่าน (Gmail SMTP)</span>
          </label>
        </div>

        <div className="grid-cols-2" style={{ gap: '14px', marginBottom: '14px' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label required">บัญชี Gmail ผู้ส่ง (SMTP_USER)</label>
            <input
              type="email"
              className="form-input"
              placeholder="เช่น sinmai.rta@gmail.com"
              value={config.user}
              onChange={(e) => setConfig((prev) => ({ ...prev, user: e.target.value }))}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label required">รหัสผ่าน App Password 16 หลัก (SMTP_PASS)</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPass ? 'text' : 'password'}
                className="form-input"
                style={{ paddingRight: '40px' }}
                placeholder={config.hasPass ? 'บันทึกไว้แล้ว (กรอกใหม่เพื่อเปลี่ยน)' : 'xxxx xxxx xxxx xxxx'}
                value={config.pass}
                onChange={(e) => setConfig((prev) => ({ ...prev, pass: e.target.value }))}
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
        </div>

        <div className="grid-cols-2" style={{ gap: '14px', marginBottom: '14px' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">ชื่อผู้ส่งที่แสดงในอีเมล (SMTP_FROM)</label>
            <input
              type="text"
              className="form-input"
              placeholder='ระบบสินไหมทดแทน กพ.ทบ. <sinmai.rta@gmail.com>'
              value={config.from}
              onChange={(e) => setConfig((prev) => ({ ...prev, from: e.target.value }))}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">URL เว็บไซต์หลัก (สำหรับสร้างลิงก์รีเซ็ต)</label>
            <input
              type="text"
              className="form-input"
              placeholder="https://sinmai.rta.mi.th"
              value={config.appUrl}
              onChange={(e) => setConfig((prev) => ({ ...prev, appUrl: e.target.value }))}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingTop: '12px', borderTop: '1px solid var(--border-glass)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="email"
              className="form-input"
              style={{ width: '240px', padding: '7px 12px', fontSize: '13px' }}
              placeholder="อีเมลปลายทางสำหรับทดสอบ..."
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
            />
            <button
              type="button"
              onClick={handleTestMail}
              disabled={testing || saving}
              className="btn btn-secondary btn-sm"
              style={{ gap: '6px', borderColor: 'rgba(56, 189, 248, 0.45)', color: '#7dd3fc' }}
            >
              <Send size={14} />
              <span>{testing ? 'กำลังส่งทดสอบ...' : 'ทดสอบส่งอีเมล'}</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={saving || testing}
            className="btn btn-primary"
            style={{ gap: '6px', padding: '9px 20px' }}
          >
            {saving ? <RefreshCw size={15} className="animate-spin" /> : <Save size={15} />}
            <span>{saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า Gmail SMTP'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}


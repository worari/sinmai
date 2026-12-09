// lib/mailer.js
// โมดูลส่งอีเมลผ่าน Gmail SMTP (App Password) ด้วย Nodemailer + ระบบ Token รีเซ็ตรหัสผ่านแบบปลอดภัย (SHA-256, หมดอายุ 30 นาที, ใช้ครั้งเดียว)

import crypto from 'crypto';
import nodemailer from 'nodemailer';

const RESET_TOKEN_TTL_MINUTES = 30;

function getDefaultMailConfig() {
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_PASS || '').replace(/\s+/g, '').trim();
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure = String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;
  const from = (process.env.SMTP_FROM || (user ? `ระบบสินไหมทดแทน กพ.ทบ. <${user}>` : '')).trim();
  const appUrl = (process.env.APP_URL || 'https://sinmai.rta.mi.th').replace(/\/+$/, '');
  const enabled = process.env.SMTP_ENABLED !== undefined
    ? String(process.env.SMTP_ENABLED).toLowerCase() === 'true'
    : Boolean(user && pass);

  return { host, port, secure, user, pass, from, appUrl, enabled };
}

function getStore() {
  if (!globalThis.__rtaMailStore) {
    globalThis.__rtaMailStore = {
      config: getDefaultMailConfig(),
      tokens: [] // [{ tokenHash, userId, email, createdAt, expiresAt, usedAt }]
    };
  }
  return globalThis.__rtaMailStore;
}

export function hydrateMailState({ config, tokens } = {}) {
  const store = getStore();
  if (config && typeof config === 'object') {
    const defaults = getDefaultMailConfig();
    store.config = {
      ...defaults,
      ...config,
      host: (config.host || defaults.host || 'smtp.gmail.com').trim(),
      port: Number(config.port || defaults.port || 587),
      secure: config.secure !== undefined ? Boolean(config.secure) : Number(config.port || 587) === 465,
      user: (config.user !== undefined ? config.user : defaults.user).trim(),
      pass: (config.pass !== undefined ? config.pass : defaults.pass).replace(/\s+/g, '').trim(),
      from: (config.from !== undefined ? config.from : defaults.from).trim(),
      appUrl: (config.appUrl || defaults.appUrl || 'https://sinmai.rta.mi.th').replace(/\/+$/, ''),
      enabled: config.enabled !== undefined ? Boolean(config.enabled) : defaults.enabled
    };
  }
  if (Array.isArray(tokens)) {
    const now = Date.now();
    store.tokens = tokens.filter((t) => t && t.tokenHash && !t.usedAt && new Date(t.expiresAt).getTime() > now);
  }
}

export function getMailConfig() {
  return { ...getStore().config };
}

export function getMailStateSnapshot() {
  const store = getStore();
  return {
    mailConfig: { ...store.config },
    passwordResetTokens: [...store.tokens]
  };
}

export function updateMailConfig(partial = {}) {
  const store = getStore();
  const prev = store.config;
  const nextPort = partial.port !== undefined ? Number(partial.port) || 587 : prev.port;
  const nextUser = partial.user !== undefined ? String(partial.user).trim() : prev.user;
  const nextPass = partial.pass !== undefined
    ? String(partial.pass).replace(/\s+/g, '').trim()
    : prev.pass;
  const nextFrom = partial.from !== undefined
    ? String(partial.from).trim()
    : (prev.from || (nextUser ? `ระบบสินไหมทดแทน กพ.ทบ. <${nextUser}>` : ''));

  store.config = {
    host: partial.host !== undefined ? String(partial.host).trim() || 'smtp.gmail.com' : prev.host,
    port: nextPort,
    secure: partial.secure !== undefined ? Boolean(partial.secure) : nextPort === 465,
    user: nextUser,
    pass: nextPass,
    from: nextFrom,
    appUrl: partial.appUrl !== undefined
      ? String(partial.appUrl).trim().replace(/\/+$/, '') || 'https://sinmai.rta.mi.th'
      : prev.appUrl,
    enabled: partial.enabled !== undefined ? Boolean(partial.enabled) : prev.enabled
  };
  return { ...store.config };
}

export function maskSmtpPassword(pass) {
  if (!pass) return '';
  if (pass.length <= 4) return '••••';
  return `${pass.slice(0, 2)}••••••••${pass.slice(-2)}`;
}

// ============================================================
// Password Reset Token Helpers (SHA-256, 30 นาที, ใช้ครั้งเดียว)
// ============================================================
function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

function pruneTokens() {
  const store = getStore();
  const now = Date.now();
  store.tokens = store.tokens.filter((t) => t && t.tokenHash && !t.usedAt && new Date(t.expiresAt).getTime() > now);
}

export function createPasswordResetToken(user, ttlMinutes = RESET_TOKEN_TTL_MINUTES) {
  if (!user?.id) throw new Error('ไม่พบข้อมูลผู้ใช้งาน');
  pruneTokens();
  const store = getStore();

  // ยกเลิก Token เก่าที่ยังไม่ถูกใช้ของผู้ใช้คนเดียวกัน เพื่อความปลอดภัย
  store.tokens = store.tokens.filter((t) => t.userId !== user.id);

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const expiresAt = new Date(now + ttlMinutes * 60 * 1000).toISOString();

  store.tokens.push({
    tokenHash,
    userId: user.id,
    email: user.email || '',
    createdAt: new Date(now).toISOString(),
    expiresAt,
    usedAt: null
  });

  return { rawToken, expiresAt, expiresMinutes: ttlMinutes };
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyPasswordResetToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.trim().length < 20) {
    return { valid: false, reason: 'ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้อง' };
  }
  pruneTokens();
  const store = getStore();
  const targetHash = hashToken(rawToken.trim());
  const record = store.tokens.find((t) => timingSafeHexEqual(t.tokenHash, targetHash));
  if (!record) {
    return { valid: false, reason: 'ลิงก์รีเซ็ตรหัสผ่านหมดอายุหรือถูกใช้งานไปแล้ว กรุณาขอลิงก์ใหม่อีกครั้ง' };
  }
  if (record.usedAt) {
    return { valid: false, reason: 'ลิงก์รีเซ็ตรหัสผ่านนี้ถูกใช้งานไปแล้ว' };
  }
  if (new Date(record.expiresAt).getTime() <= Date.now()) {
    return { valid: false, reason: 'ลิงก์รีเซ็ตรหัสผ่านหมดอายุแล้ว (เกิน 30 นาที)' };
  }
  return { valid: true, userId: record.userId, email: record.email, expiresAt: record.expiresAt };
}

export function consumePasswordResetToken(rawToken) {
  const store = getStore();
  const targetHash = hashToken(String(rawToken || '').trim());
  const record = store.tokens.find((t) => timingSafeHexEqual(t.tokenHash, targetHash));
  if (record) {
    record.usedAt = new Date().toISOString();
  }
  pruneTokens();
}

// ============================================================
// Nodemailer Transport & Email Templates (Gmail SMTP)
// ============================================================
function createTransporter() {
  const cfg = getMailConfig();
  if (!cfg.enabled) {
    throw new Error('ระบบส่งอีเมล (Gmail SMTP) ยังไม่เปิดใช้งาน กรุณาตั้งค่าที่เมนู "ตั้งค่า Telegram / SLA"');
  }
  if (!cfg.user || !cfg.pass) {
    throw new Error('ยังไม่ได้ตั้งค่าบัญชี Gmail (SMTP_USER) หรือรหัสผ่าน App Password (SMTP_PASS)');
  }

  return {
    cfg,
    transporter: nodemailer.createTransport({
      host: cfg.host || 'smtp.gmail.com',
      port: Number(cfg.port || 587),
      secure: Boolean(cfg.secure),
      auth: {
        user: cfg.user,
        pass: cfg.pass
      },
      connectionTimeout: 12000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    })
  };
}

export async function verifyMailConnection() {
  try {
    const { cfg, transporter } = createTransporter();
    await transporter.verify();
    return { ok: true, user: cfg.user, host: cfg.host, port: cfg.port };
  } catch (err) {
    return { ok: false, error: err.message || 'ไม่สามารถเชื่อมต่อ Gmail SMTP ได้' };
  }
}

function buildOfficialEmailShell({ heading, bodyHtml, footerNote }) {
  return `<!DOCTYPE html>
<html lang="th">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#0b1622;font-family:'Sarabun','Segoe UI',Tahoma,sans-serif;color:#1e293b;">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 12px 32px rgba(0,0,0,0.25);">
    <div style="background:linear-gradient(135deg,#042f2e 0%,#0f766e 100%);padding:22px 26px;color:#ffffff;border-bottom:4px solid #d4af37;">
      <div style="font-size:12px;color:#fde68a;letter-spacing:0.5px;font-weight:600;">กองทัพบก • กรมกำลังพลทหารบก (กพ.ทบ.)</div>
      <h1 style="margin:6px 0 0;font-size:19px;font-weight:700;color:#ffffff;">${heading}</h1>
    </div>
    <div style="padding:26px;font-size:14.5px;line-height:1.7;color:#1e293b;">
      ${bodyHtml}
    </div>
    <div style="background:#f8fafc;padding:14px 26px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;line-height:1.6;">
      ${footerNote || 'อีเมลฉบับนี้ส่งโดยอัตโนมัติจากระบบเสนอขอรับสิทธิเงินค่าสินไหมทดแทน กองทัพบก กรุณาอย่าตอบกลับอีเมลนี้'}
    </div>
  </div>
</body>
</html>`;
}

export async function sendPasswordResetEmail({ to, userName, resetUrl, expiresMinutes = RESET_TOKEN_TTL_MINUTES, requestedBy = null }) {
  const { cfg, transporter } = createTransporter();
  const fromAddress = cfg.from || `ระบบสินไหมทดแทน กพ.ทบ. <${cfg.user}>`;

  const html = buildOfficialEmailShell({
    heading: 'คำขอรีเซ็ตรหัสผ่านเข้าใช้งานระบบสินไหมทดแทน ทบ.',
    bodyHtml: `
      <p style="margin-top:0;">เรียน <strong>${userName || 'เจ้าหน้าที่ผู้ใช้งานระบบ'}</strong>,</p>
      <p>
        ${requestedBy
          ? `ผู้ดูแลระบบ (${requestedBy}) ได้ส่งคำขอรีเซ็ตรหัสผ่านสำหรับบัญชีของท่านในระบบเสนอขอรับสิทธิเงินค่าสินไหมทดแทน กองทัพบก`
          : 'ระบบได้รับคำขอรีเซ็ตรหัสผ่านสำหรับบัญชีของท่านในระบบเสนอขอรับสิทธิเงินค่าสินไหมทดแทน กองทัพบก'}
      </p>
      <p>กรุณาคลิกปุ่มด้านล่างเพื่อกำหนดรหัสผ่านใหม่ (ลิงก์นี้ใช้งานได้ครั้งเดียวและจะหมดอายุภายใน <strong>${expiresMinutes} นาที</strong>):</p>
      <div style="text-align:center;margin:24px 0;">
        <a href="${resetUrl}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 28px;border-radius:8px;font-size:15px;">
          ตั้งรหัสผ่านใหม่ (Reset Password)
        </a>
      </div>
      <p style="font-size:12.5px;color:#475569;">หากปุ่มด้านบนไม่สามารถคลิกได้ กรุณาคัดลอกลิงก์นี้ไปวางในเบราว์เซอร์:</p>
      <div style="background:#f1f5f9;padding:10px 12px;border-radius:6px;word-break:break-all;font-size:12px;color:#0f172a;font-family:monospace;">
        ${resetUrl}
      </div>
      <p style="margin-top:18px;font-size:12.5px;color:#b91c1c;">
        ⚠️ หากท่านไม่ได้เป็นผู้ร้องขอ กรุณาเพิกเฉยต่ออีเมลฉบับนี้ รหัสผ่านเดิมของท่านจะยังคงปลอดภัยและไม่ถูกเปลี่ยนแปลง
      </p>
    `
  });

  const info = await transporter.sendMail({
    from: fromAddress,
    to,
    subject: '[กพ.ทบ.] ลิงก์กำหนดรหัสผ่านใหม่ - ระบบเสนอขอรับสิทธิเงินค่าสินไหมทดแทน ทบ.',
    html,
    text: `เรียน ${userName || 'เจ้าหน้าที่'}\nกรุณาเปิดลิงก์ด้านล่างเพื่อกำหนดรหัสผ่านใหม่ (หมดอายุใน ${expiresMinutes} นาที):\n${resetUrl}`
  });

  return { success: true, messageId: info.messageId };
}

export async function sendAdminNewPasswordEmail({ to, userName, newPassword, loginUrl, adminName }) {
  const { cfg, transporter } = createTransporter();
  const fromAddress = cfg.from || `ระบบสินไหมทดแทน กพ.ทบ. <${cfg.user}>`;

  const html = buildOfficialEmailShell({
    heading: 'แจ้งการกำหนดรหัสผ่านใหม่โดยผู้ดูแลระบบ (Admin)',
    bodyHtml: `
      <p style="margin-top:0;">เรียน <strong>${userName || 'เจ้าหน้าที่ผู้ใช้งานระบบ'}</strong>,</p>
      <p>ผู้ดูแลระบบ (${adminName || 'Admin'}) ได้ดำเนินการกำหนดรหัสผ่านใหม่ให้บัญชีผู้ใช้งานของท่านเรียบร้อยแล้ว</p>
      <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:8px;padding:14px 18px;margin:18px 0;">
        <div style="font-size:12.5px;color:#0f766e;margin-bottom:4px;">รหัสผ่านใหม่สำหรับเข้าสู่ระบบ:</div>
        <div style="font-size:20px;font-weight:800;letter-spacing:1px;color:#042f2e;font-family:monospace;">${newPassword}</div>
      </div>
      <div style="text-align:center;margin:20px 0;">
        <a href="${loginUrl}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:700;padding:11px 24px;border-radius:8px;font-size:14.5px;">
          เข้าสู่ระบบสินไหมทดแทน ทบ.
        </a>
      </div>
      <p style="font-size:12.5px;color:#475569;">เพื่อความปลอดภัย แนะนำให้เก็บรักษารหัสผ่านนี้เป็นความลับและไม่เผยแพร่แก่ผู้อื่น</p>
    `
  });

  const info = await transporter.sendMail({
    from: fromAddress,
    to,
    subject: '[กพ.ทบ.] แจ้งรหัสผ่านใหม่เข้าใช้งานระบบเสนอขอรับสิทธิเงินค่าสินไหมทดแทน ทบ.',
    html,
    text: `เรียน ${userName || 'เจ้าหน้าที่'}\nผู้ดูแลระบบได้กำหนดรหัสผ่านใหม่ของท่านเป็น: ${newPassword}\nเข้าสู่ระบบได้ที่: ${loginUrl}`
  });

  return { success: true, messageId: info.messageId };
}

export async function sendTestEmail({ to }) {
  const { cfg, transporter } = createTransporter();
  const fromAddress = cfg.from || `ระบบสินไหมทดแทน กพ.ทบ. <${cfg.user}>`;

  const html = buildOfficialEmailShell({
    heading: 'ทดสอบการเชื่อมต่อ Gmail SMTP (App Password) สำเร็จ',
    bodyHtml: `
      <p style="margin-top:0;">ระบบเสนอขอรับสิทธิเงินค่าสินไหมทดแทน กองทัพบก สามารถเชื่อมต่อและส่งอีเมลผ่าน <strong>Gmail SMTP (${cfg.user})</strong> ได้สำเร็จเรียบร้อยแล้ว</p>
      <p>พร้อมใช้งานสำหรับส่งลิงก์รีเซ็ตรหัสผ่านและแจ้งรหัสผ่านใหม่ให้แก่เจ้าหน้าที่ผู้ใช้งานระบบ</p>
      <p style="font-size:12.5px;color:#64748b;">เวลาทดสอบ: ${new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })}</p>
    `
  });

  const info = await transporter.sendMail({
    from: fromAddress,
    to,
    subject: '[ทดสอบ] เชื่อมต่อ Gmail SMTP สำเร็จ - ระบบสินไหมทดแทน กพ.ทบ.',
    html,
    text: `ทดสอบการเชื่อมต่อ Gmail SMTP (${cfg.user}) สำเร็จเรียบร้อยแล้ว`
  });

  return { success: true, messageId: info.messageId };
}


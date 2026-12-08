// app/settings/page.js
'use client';

import { useState, useEffect } from 'react';
import {
  Send,
  Settings,
  CheckCircle2,
  AlertCircle,
  Clock,
  Bell,
  Shield,
  RefreshCw,
  Terminal,
  Building2,
  GitFork,
  ExternalLink,
  Palette,
  Check,
  Wifi,
  Bot,
  MessageSquare,
  Trash2,
  ShieldAlert,
  Database,
  Eye,
  EyeOff,
  Smartphone,
  X
} from 'lucide-react';
import { getSocketClient } from '@/lib/socket-client';
import PaginationBar from '@/components/PaginationBar';
import GmailSmtpSettingsCard from '@/components/GmailSmtpSettingsCard';

const LOGS_PER_PAGE = 5;

export default function SettingsPage() {
  const [config, setConfig] = useState({ botToken: '', chatId: '', enabled: true, hasBotToken: false });
  const [history, setHistory] = useState([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [selectedLogDetail, setSelectedLogDetail] = useState(null);
  const [botInfo, setBotInfo] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [socketClients, setSocketClients] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [checkingBot, setCheckingBot] = useState(false);
  const [sendingCustom, setSendingCustom] = useState(false);
  const [scanningSla, setScanningSla] = useState(false);
  const [runningBotCmd, setRunningBotCmd] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // LINE Messaging API state
  const [lineConfig, setLineConfig] = useState({
    channelId: '2008072444',
    channelSecret: '',
    hasChannelSecret: true,
    userId: 'U0c2d860736a215cc3dbd3ecad1f8074b',
    enabled: true
  });
  const [lineBotInfo, setLineBotInfo] = useState(null);
  const [savingLine, setSavingLine] = useState(false);
  const [testingLine, setTestingLine] = useState(false);
  const [checkingLineBot, setCheckingLineBot] = useState(false);
  const [showLineSecret, setShowLineSecret] = useState(false);
  const [customLineMessage, setCustomLineMessage] = useState('');
  const [sendingLineCustom, setSendingLineCustom] = useState(false);

  // Custom Broadcast Alert & Bot Command states
  const [customTitle, setCustomTitle] = useState('ประกาศแจ้งเตือนจาก กพ.ทบ.');
  const [customMessage, setCustomMessage] = useState('');
  const [slaScanResult, setSlaScanResult] = useState(null);
  const [botCommandInput, setBotCommandInput] = useState('/stats');
  const [botCommandReply, setBotCommandReply] = useState('');
  const [pdpaSummary, setPdpaSummary] = useState(null);
  const [storageInfo, setStorageInfo] = useState(null);

  // SLA Policy settings
  const [slaDays, setSlaDays] = useState(30);
  const [warningDays, setWarningDays] = useState(7);
  const [currentTheme, setCurrentTheme] = useState('teal');

  const getCurrentUserId = () => {
    try {
      const saved = localStorage.getItem('rta_user');
      return saved ? JSON.parse(saved)?.id : null;
    } catch (e) {
      return null;
    }
  };

  useEffect(() => {
    loadSettings(true);
    runSlaScan(true);
    const rawTheme = localStorage.getItem('rta_theme') || 'teal';
    const savedTheme = rawTheme === 'sky-indigo' ? 'sky-indigo' : 'teal';
    if (savedTheme !== rawTheme) localStorage.setItem('rta_theme', savedTheme);
    setCurrentTheme(savedTheme);

    const socket = getSocketClient();
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onSocketReady = (info) => {
      setSocketConnected(true);
      if (typeof info?.onlineClients === 'number') setSocketClients(info.onlineClients);
    };
    const onNewNotif = (notif) => {
      setHistory((prev) => [notif, ...prev.filter((item) => item.id !== notif.id)].slice(0, 200));
    };
    const onUpdatedNotif = (notif) => {
      setHistory((prev) => prev.map((item) => (item.id === notif.id ? notif : item)));
    };
    const onCleared = () => setHistory([]);

    if (socket) {
      setSocketConnected(Boolean(socket.connected));
      socket.on('connect', onConnect);
      socket.on('disconnect', onDisconnect);
      socket.on('socket_ready', onSocketReady);
      socket.on('new_notification', onNewNotif);
      socket.on('notification_updated', onUpdatedNotif);
      socket.on('notifications_cleared', onCleared);
    }

    return () => {
      if (socket) {
        socket.off('connect', onConnect);
        socket.off('disconnect', onDisconnect);
        socket.off('socket_ready', onSocketReady);
        socket.off('new_notification', onNewNotif);
        socket.off('notification_updated', onUpdatedNotif);
        socket.off('notifications_cleared', onCleared);
      }
    };
  }, []);

  const changeTheme = (newTheme) => {
    const safeTheme = newTheme === 'sky-indigo' ? 'sky-indigo' : 'teal';
    setCurrentTheme(safeTheme);
    localStorage.setItem('rta_theme', safeTheme);
    document.documentElement.setAttribute('data-theme', safeTheme);
    window.dispatchEvent(new CustomEvent('rta_theme_change', { detail: safeTheme }));
    setMessage(`เปลี่ยนธีมสีการแสดงผลเป็น: ${safeTheme === 'teal' ? 'เขียวคราม (Emerald & Deep Teal)' : 'ฟ้าคราม (Sky Blue & Deep Indigo)'} เรียบร้อยแล้ว`);
  };

  const loadSettings = async (withBotCheck = false) => {
    setLoading(true);
    try {
      const uid = getCurrentUserId();
      const params = new URLSearchParams();
      if (uid) params.set('userId', uid);
      if (withBotCheck) params.set('checkBot', 'true');

      const [res, pdpaRes, lineRes] = await Promise.all([
        fetch(`/api/telegram?${params.toString()}`, { cache: 'no-store' }),
        fetch('/api/pdpa?admin=true', { cache: 'no-store' }).catch(() => null),
        fetch(`/api/line?${params.toString()}`, { cache: 'no-store' }).catch(() => null)
      ]);
      const data = await res.json();
      if (data.success) {
        setConfig(data.config);
        setHistory(data.history || []);
        if (typeof data.socketClients === 'number') setSocketClients(data.socketClients);
        if (data.botInfo) setBotInfo(data.botInfo);
      }
      if (pdpaRes && pdpaRes.ok) {
        const pdpaData = await pdpaRes.json();
        if (pdpaData.success) {
          setPdpaSummary(pdpaData.summary);
          if (pdpaData.storage) setStorageInfo(pdpaData.storage);
        }
      }
      if (lineRes && lineRes.ok) {
        const lineData = await lineRes.json();
        if (lineData.success) {
          setLineConfig((prev) => ({
            ...prev,
            ...lineData.config,
            channelSecret: lineData.config.channelSecret || prev.channelSecret
          }));
          if (lineData.botInfo) setLineBotInfo(lineData.botInfo);
        }
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckBot = async () => {
    setCheckingBot(true);
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CHECK_BOT',
          botToken: config.botToken,
          chatId: config.chatId
        })
      });
      const data = await res.json();
      if (data.botInfo) setBotInfo(data.botInfo);
      if (!data.success) throw new Error(data.message || 'ตรวจสอบการเชื่อมต่อ Bot ไม่สำเร็จ');
      setMessage(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setCheckingBot(false);
    }
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');

    try {
      const res = await fetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_CONFIG',
          userId: getCurrentUserId(),
          botToken: config.botToken,
          chatId: config.chatId,
          enabled: config.enabled
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'บันทึกไม่สำเร็จ');

      setMessage(data.message || 'บันทึกการตั้งค่า Telegram Bot สำเร็จเรียบร้อย');
      loadSettings(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    setTesting(true);
    setMessage('');
    setError('');

    try {
      const res = await fetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SEND_TEST',
          userId: getCurrentUserId(),
          testMessage: 'ทดสอบส่งข้อความแจ้งเตือนจากระบบเสนอขอรับสิทธิเงินค่าสินไหมทดแทน กองทัพบก (Socket.IO & Telegram Bot)'
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'ส่งทดสอบไม่สำเร็จ');

      if (data.telegramSent) {
        setMessage(data.message);
      } else {
        setError(data.message);
      }
      loadSettings();
    } catch (err) {
      setError(err.message);
    } finally {
      setTesting(false);
    }
  };

  const handleCheckLineBot = async () => {
    setCheckingLineBot(true);
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/line', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CHECK_BOT',
          userId: getCurrentUserId(),
          channelId: lineConfig.channelId,
          channelSecret: lineConfig.channelSecret
        })
      });
      const data = await res.json();
      if (data.botInfo) setLineBotInfo(data.botInfo);
      if (!data.success) throw new Error(data.message || 'ตรวจสอบการเชื่อมต่อ LINE Bot ไม่สำเร็จ');
      setMessage(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setCheckingLineBot(false);
    }
  };

  const handleSaveLineConfig = async (e) => {
    e.preventDefault();
    setSavingLine(true);
    setMessage('');
    setError('');

    try {
      const res = await fetch('/api/line', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_CONFIG',
          userId: getCurrentUserId(),
          channelId: lineConfig.channelId,
          channelSecret: lineConfig.channelSecret,
          userIdTarget: lineConfig.userId,
          enabled: lineConfig.enabled
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'บันทึกไม่สำเร็จ');

      setMessage(data.message || 'บันทึกการตั้งค่า LINE Messaging API สำเร็จเรียบร้อย');
      loadSettings(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingLine(false);
    }
  };

  const handleSendLineTest = async () => {
    setTestingLine(true);
    setMessage('');
    setError('');

    try {
      const res = await fetch('/api/line', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'TEST_LINE',
          userId: getCurrentUserId(),
          targetUserId: lineConfig.userId,
          testMessage: '🎖️ ทดสอบส่งข้อความแจ้งเตือนจากระบบเสนอขอรับสิทธิเงินค่าสินไหมทดแทน กองทัพบก (LINE Messaging API: กองสิทธิกำลังพล) เรียบร้อยแล้วครับ'
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'ส่งทดสอบ LINE ไม่สำเร็จ');

      setMessage(data.message || 'ส่งแจ้งเตือนทดสอบเข้า LINE สำเร็จเรียบร้อย');
      loadSettings();
    } catch (err) {
      setError(err.message);
    } finally {
      setTestingLine(false);
    }
  };

  const handleSendCustomLine = async (e) => {
    e.preventDefault();
    if (!customLineMessage.trim()) {
      setError('กรุณากรอกข้อความที่ต้องการส่งแจ้งเตือน LINE');
      return;
    }
    setSendingLineCustom(true);
    setMessage('');
    setError('');

    try {
      const res = await fetch('/api/line', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'TEST_LINE',
          userId: getCurrentUserId(),
          targetUserId: lineConfig.userId,
          testMessage: customLineMessage.trim()
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'ส่งแจ้งเตือนเข้า LINE ไม่สำเร็จ');

      setMessage(data.message || 'ส่งข้อความเข้า LINE สำเร็จเรียบร้อย');
      setCustomLineMessage('');
      loadSettings();
    } catch (err) {
      setError(err.message);
    } finally {
      setSendingLineCustom(false);
    }
  };

  const handleSendCustomBroadcast = async (e) => {
    e.preventDefault();
    if (!customMessage.trim()) {
      setError('กรุณากรอกข้อความที่ต้องการส่งแจ้งเตือน');
      return;
    }
    setSendingCustom(true);
    setMessage('');
    setError('');

    try {
      const res = await fetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SEND_TO_TELEGRAM',
          userId: getCurrentUserId(),
          title: customTitle.trim() || 'ประกาศแจ้งเตือนจากส่วนกลาง กพ.ทบ.',
          message: customMessage.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'ส่งข้อความไม่สำเร็จ');
      setCustomMessage('');
      if (data.telegramSent) {
        setMessage(data.message);
      } else {
        setError(data.message);
      }
      loadSettings();
    } catch (err) {
      setError(err.message);
    } finally {
      setSendingCustom(false);
    }
  };

  const runSlaScan = async (dryRun = false) => {
    setScanningSla(true);
    if (!dryRun) {
      setMessage('');
      setError('');
    }
    try {
      const res = await fetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SCAN_SLA',
          dryRun,
          userId: getCurrentUserId()
        })
      });
      const data = await res.json();
      if (data.success) {
        setSlaScanResult(data);
        if (!dryRun) {
          setMessage(data.message);
          loadSettings();
        }
      }
    } catch (err) {
      if (!dryRun) setError(err.message);
    } finally {
      setScanningSla(false);
    }
  };

  const handleRunBotCommand = async (sendToTelegram = false) => {
    setRunningBotCmd(true);
    setError('');
    try {
      const res = await fetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'BOT_COMMAND',
          command: botCommandInput,
          sendToTelegram,
          userId: getCurrentUserId()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'คำสั่งไม่ถูกต้อง');
      setBotCommandReply(data.reply || '');
      if (sendToTelegram) {
        if (data.sent?.ok) {
          setMessage(`ส่งผลลัพธ์คำสั่ง ${botCommandInput} เข้า Telegram Bot สำเร็จแล้ว`);
        } else {
          setError(data.sent?.description || 'ไม่สามารถส่งผลคำสั่งเข้า Telegram ได้');
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setRunningBotCmd(false);
    }
  };

  const handleClearHistory = async () => {
    try {
      const res = await fetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CLEAR_HISTORY', userId: getCurrentUserId() })
      });
      const data = await res.json();
      if (data.success) {
        setHistory([]);
        setMessage(data.message);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="container" style={{ paddingTop: '28px' }}>

      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '24px', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Settings size={24} color="var(--gold-primary)" />
          <span>การตั้งค่าระบบแจ้งเตือน (LINE Messaging API &amp; Telegram) &amp; กรอบเวลา SLA</span>
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>
          กำหนดค่าการเชื่อมต่อ LINE Official Account และ Telegram Bot เพื่อแจ้งเตือนอัตโนมัติเมื่อมีการเสนอเรื่อง, ตีกลับเอกสาร, อนุมัติ จก.กพ.ทบ., โอนเงิน และแจ้งเตือน SLA
        </p>
      </div>

      {message && (
        <div style={{ background: 'rgba(16, 185, 129, 0.15)', border: '1px solid var(--emerald-success)', borderRadius: '8px', padding: '12px 16px', marginBottom: '20px', color: '#6ee7b7', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CheckCircle2 size={18} />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid var(--ruby-danger)', borderRadius: '8px', padding: '12px 16px', marginBottom: '20px', color: '#fca5a5', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Military Unit Hierarchy Banner */}
      <div className="glass-panel" style={{
        padding: '20px 24px',
        marginBottom: '28px',
        borderLeft: '4px solid var(--gold-primary)',
        background: 'linear-gradient(135deg, rgba(212, 175, 55, 0.08) 0%, rgba(9, 17, 38, 0.6) 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '10px',
            background: 'rgba(212, 175, 55, 0.15)',
            border: '1px solid rgba(212, 175, 55, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--gold-primary)'
          }}>
            <GitFork size={24} />
          </div>
          <div>
            <div style={{ fontSize: '16px', fontWeight: 600, color: '#fff' }}>
              ระบบจัดการโครงสร้างหน่วย กองทัพบก (RTA Unit Organization Hierarchy)
            </div>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '2px' }}>
              จัดการสายการบังคับบัญชา 3 ระดับ: 1. ระดับ ทบ. (ทภ.1-4, นสศ., นปอ., ยศ.ทบ.) ➔ 2. ระดับ กองพล/มทบ. ➔ 3. ระดับ กรม หรือ กองพัน
            </div>
          </div>
        </div>

        <a
          href="/units"
          className="btn btn-primary"
          style={{ display: 'flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
        >
          <span>เข้าสู่ระบบจัดการโครงสร้างหน่วย</span>
          <ExternalLink size={14} />
        </a>
      </div>

      {/* Theme Settings Card: ธีม แนวสี เขียวคราม ไล่เฉด สะอาดตาอ่านง่าย */}
      <div className="glass-panel" style={{
        padding: '24px',
        marginBottom: '28px',
        borderTop: '4px solid var(--cyan-accent)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px', color: '#fff' }}>
              <Palette size={20} color="var(--cyan-accent)" />
              <span>ปรับแต่งรูปแบบธีมสีการแสดงผล (Visual Theme Settings)</span>
            </h2>
            <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px' }}>
              เลือกลักษณะสีพื้นหลังและคอนทราสต์ที่เหมาะกับการทำงาน โดยเฉพาะแนวสีเขียวครามไล่เฉด สบายตา อ่านง่าย
            </div>
          </div>
          <span className="badge badge-emerald">Real-time Apply</span>
        </div>

        <div className="grid-cols-2" style={{ gap: '16px' }}>

          {/* Theme 1: เขียวคราม */}
          <div
            onClick={() => changeTheme('teal')}
            style={{
              padding: '16px',
              borderRadius: '12px',
              border: currentTheme === 'teal' ? '2px solid var(--cyan-accent)' : '1px solid var(--border-subtle)',
              background: 'linear-gradient(135deg, rgba(13, 148, 136, 0.15) 0%, rgba(4, 20, 23, 0.8) 100%)',
              cursor: 'pointer',
              position: 'relative',
              boxShadow: currentTheme === 'teal' ? '0 0 16px rgba(20, 184, 166, 0.3)' : 'none',
              transition: 'all 0.2s ease'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, #0d9488 0%, #14b8a6 50%, #059669 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '18px'
              }}>
                🌿
              </div>
              {currentTheme === 'teal' && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'var(--cyan-accent)', color: '#041417', padding: '2px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 700 }}>
                  <Check size={12} /> ใช้งานอยู่
                </span>
              )}
            </div>
            <div style={{ fontSize: '15px', fontWeight: 700, color: '#fff', marginBottom: '4px' }}>
              1. ธีมเขียวคราม (ค่าเริ่มต้น)
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              เฉดมรกต-ครามเข้ม ไล่เฉดนุ่มนวล สะอาดตา อ่านตัวหนังสือภาษาไทยได้ง่าย ลดความเมื่อยล้าสายตา
            </div>
          </div>

          {/* Theme 2: ฟ้าคราม */}
          <div
            onClick={() => changeTheme('sky-indigo')}
            style={{
              padding: '16px',
              borderRadius: '12px',
              border: currentTheme === 'sky-indigo' ? '2px solid #38bdf8' : '1px solid var(--border-subtle)',
              background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.2) 0%, rgba(6, 19, 38, 0.88) 100%)',
              cursor: 'pointer',
              position: 'relative',
              boxShadow: currentTheme === 'sky-indigo' ? '0 0 16px rgba(56, 189, 248, 0.35)' : 'none',
              transition: 'all 0.2s ease'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                background: 'linear-gradient(135deg, #0284c7 0%, #38bdf8 50%, #4f46e5 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '18px'
              }}>
                🌊
              </div>
              {currentTheme === 'sky-indigo' && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#38bdf8', color: '#061326', padding: '2px 8px', borderRadius: '12px', fontSize: '11px', fontWeight: 700 }}>
                  <Check size={12} /> ใช้งานอยู่
                </span>
              )}
            </div>
            <div style={{ fontSize: '15px', fontWeight: 700, color: '#fff', marginBottom: '4px' }}>
              2. ธีมฟ้าคราม
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              เฉดฟ้า-ครามเข้ม ไล่เฉดนุ่มนวล สดใส คมชัด อ่านข้อมูลและตารางได้สบายสายตา
            </div>
          </div>

        </div>
      </div>

      <div className="grid-cols-2" style={{ marginBottom: '28px' }}>

        {/* Telegram Configuration Form */}
        <div className="glass-panel" style={{ padding: '24px', borderTop: '3px solid var(--gold-primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
            <h2 style={{ fontSize: '17px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Send size={18} color="var(--cyan-accent)" />
              <span>ตั้งค่า Telegram Bot API &amp; Socket.IO</span>
            </h2>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span className={`badge ${socketConnected ? 'badge-emerald' : 'badge-amber'}`} style={{ fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Wifi size={11} />
                {socketConnected ? `Socket.IO Live (${socketClients} เครื่อง)` : 'Socket กำลังเชื่อมต่อ'}
              </span>
              <span className={`badge ${botInfo?.ok ? 'badge-emerald' : botInfo ? 'badge-red' : 'badge-slate'}`} style={{ fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Bot size={11} />
                {botInfo?.ok ? `@${botInfo.bot?.username || 'Bot'}` : botInfo ? 'Bot ขัดข้อง' : 'ยังไม่ตรวจ Bot'}
              </span>
            </div>
          </div>

          {botInfo && (
            <div style={{
              marginBottom: '14px',
              padding: '10px 12px',
              borderRadius: '8px',
              fontSize: '12px',
              background: botInfo.ok ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)',
              border: `1px solid ${botInfo.ok ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
              color: botInfo.ok ? '#a7f3d0' : '#fca5a5'
            }}>
              {botInfo.ok ? (
                <div>
                  <div><strong>✓ Bot พร้อมใช้งาน:</strong> {botInfo.bot?.firstName} (@{botInfo.bot?.username})</div>
                  <div style={{ marginTop: '2px', color: 'var(--text-muted)' }}>
                    กลุ่ม/ช่องทางเป้าหมาย: <strong>{botInfo.chat?.title || config.chatId || '-'}</strong>
                    {botInfo.chatError && <span style={{ color: '#fca5a5' }}> ({botInfo.chatError})</span>}
                  </div>
                </div>
              ) : (
                <div>⚠ {botInfo.description || 'ไม่สามารถเชื่อมต่อ Telegram API'}</div>
              )}
            </div>
          )}

          <form onSubmit={handleSaveConfig}>

            <div className="form-group">
              <label className="form-label">Telegram Bot Token</label>
              <input
                type="text"
                className="form-input"
                placeholder="เช่น 7123456789:AAFxAbcDeFg..."
                value={config.botToken}
                onChange={(e) => setConfig({ ...config, botToken: e.target.value })}
              />
              <span style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                สร้าง Bot ได้จาก @BotFather (หากแสดง ... คือค่าที่บันทึกไว้ในระบบแล้ว เว้นไว้ได้หากไม่ต้องการเปลี่ยน)
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">Telegram Chat ID / Group ID</label>
              <input
                type="text"
                className="form-input"
                placeholder="เช่น -100xxxxxxxxxx หรือ ID ผู้รับ"
                value={config.chatId}
                onChange={(e) => setConfig({ ...config, chatId: e.target.value })}
              />
              <span style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                ระบุ Chat ID บุคคล หรือ Group/Channel ID ที่ต้องการให้ข้อความแจ้งเตือนไปถึง
              </span>
            </div>

            <div className="form-group">
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                />
                <span style={{ fontSize: '14px', color: '#fff' }}>เปิดใช้งานระบบส่งข้อความแจ้งเตือนอัตโนมัติ (Telegram Bot)</span>
              </label>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginTop: '20px', flexWrap: 'wrap' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า Telegram'}
              </button>

              <button
                type="button"
                onClick={handleSendTest}
                className="btn btn-secondary"
                disabled={testing}
              >
                <Terminal size={14} />
                <span>{testing ? 'กำลังส่ง...' : 'ทดสอบยิง Alert'}</span>
              </button>

              <button
                type="button"
                onClick={handleCheckBot}
                className="btn btn-secondary"
                disabled={checkingBot}
              >
                <Bot size={14} />
                <span>{checkingBot ? 'กำลังตรวจ...' : 'ตรวจสถานะ Bot'}</span>
              </button>
            </div>

          </form>
        </div>

        {/* SLA Timeline Rules & SLA Bot Scanner */}
        <div className="glass-panel" style={{ padding: '24px', borderTop: '3px solid var(--emerald-success)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ fontSize: '17px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Clock size={18} color="var(--emerald-success)" />
              <span>กรอบเวลาการดำเนินเรื่อง (SLA Standard Policy)</span>
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>

              <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '12px 14px', borderRadius: '8px', borderLeft: '3px solid var(--emerald-success)' }}>
                <div style={{ fontWeight: 600, color: '#fff', fontSize: '14px' }}>1. กรอบเวลามาตรฐาน (Total SLA)</div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                  กำหนดระยะเวลาดำเนินเรื่องทั้งหมดให้แล้วเสร็จภายใน <strong>30 วัน</strong> นับจากวันที่เจ้าหน้าที่หน่วยเสนอเรื่อง
                </div>
              </div>

              <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '12px 14px', borderRadius: '8px', borderLeft: '3px solid var(--amber-warning)' }}>
                <div style={{ fontWeight: 600, color: '#fff', fontSize: '14px' }}>2. การแจ้งเตือนล่วงหน้า (Warning Period)</div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                  เมื่อเรื่องดำเนินมาถึง <strong>วันที่ 23 ขึ้นไป (เหลือก่อนถึง 7 วัน)</strong> ระบบจะแสดงแถบเตือนสีส้ม และแจ้งเตือนเร่งรัดไปยังหน่วยและ กสพ.
                </div>
              </div>

              <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '12px 14px', borderRadius: '8px', borderLeft: '3px solid var(--ruby-danger)' }}>
                <div style={{ fontWeight: 600, color: '#fff', fontSize: '14px' }}>3. เกินกำหนดเวลา (&gt; 30 วัน) บังคับชี้แจงเหตุผล</div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                  หากเกิน 30 วัน ระบบจะล็อคเตือนสีแดง และเปิดฟังก์ชัน <strong>&quot;รายงานผลการล่าช้า&quot;</strong> เพื่อชี้แจงเหตุผลและส่งแจ้งเตือนเข้า Bot ทันที
                </div>
              </div>

            </div>
          </div>

          {/* SLA Scanner Box */}
          <div style={{
            marginTop: '16px',
            padding: '12px 14px',
            borderRadius: '10px',
            background: 'rgba(245, 158, 11, 0.08)',
            border: '1px solid rgba(245, 158, 11, 0.25)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--gold-light)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ShieldAlert size={15} color="var(--amber-warning)" />
                <span>ตรวจสอบและแจ้งเตือน SLA อัตโนมัติ (Bot Digest)</span>
              </div>
              {slaScanResult && (
                <div style={{ fontSize: '11.5px', display: 'flex', gap: '8px' }}>
                  <span style={{ color: '#fca5a5' }}>เกินกำหนด: <strong>{slaScanResult.overdueCount}</strong></span>
                  <span style={{ color: '#fcd34d' }}>เฝ้าระวัง: <strong>{slaScanResult.warningCount}</strong></span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => runSlaScan(true)}
                className="btn btn-secondary btn-sm"
                disabled={scanningSla}
              >
                <RefreshCw size={13} />
                <span>สแกนตรวจ SLA ปัจจุบัน</span>
              </button>
              <button
                type="button"
                onClick={() => runSlaScan(false)}
                className="btn btn-primary btn-sm"
                disabled={scanningSla}
              >
                <Send size={13} />
                <span>{scanningSla ? 'กำลังส่ง...' : 'ส่งสรุป SLA เข้า Socket & Telegram'}</span>
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* LINE Messaging API Configuration & Live Announcement */}
      <div className="grid-cols-2" style={{ marginBottom: '28px' }}>

        {/* LINE Configuration Form */}
        <div className="glass-panel" style={{ padding: '24px', borderTop: '3px solid #06c755' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
            <h2 style={{ fontSize: '17px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Smartphone size={18} color="#06c755" />
              <span>ตั้งค่า LINE Messaging API (LINE Official Account)</span>
            </h2>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span className={`badge ${lineBotInfo?.ok ? 'badge-emerald' : lineBotInfo ? 'badge-red' : 'badge-slate'}`} style={{ fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px', borderColor: lineBotInfo?.ok ? 'rgba(6, 199, 85, 0.4)' : undefined }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: lineBotInfo?.ok ? '#06c755' : '#ef4444', display: 'inline-block' }}></span>
                {lineBotInfo?.ok ? `@${lineBotInfo.bot?.basicId || '060kdplv'}` : lineBotInfo ? 'LINE ขัดข้อง' : 'ยังไม่ตรวจ LINE'}
              </span>
            </div>
          </div>

          {lineBotInfo && (
            <div style={{
              marginBottom: '14px',
              padding: '12px 14px',
              borderRadius: '8px',
              fontSize: '12.5px',
              background: lineBotInfo.ok ? 'rgba(6, 199, 85, 0.08)' : 'rgba(239, 68, 68, 0.08)',
              border: `1px solid ${lineBotInfo.ok ? 'rgba(6, 199, 85, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
              color: lineBotInfo.ok ? '#a7f3d0' : '#fca5a5'
            }}>
              {lineBotInfo.ok ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  {lineBotInfo.bot?.pictureUrl && (
                    <img
                      src={lineBotInfo.bot.pictureUrl}
                      alt={lineBotInfo.bot.displayName}
                      style={{ width: '38px', height: '38px', borderRadius: '50%', border: '2px solid #06c755' }}
                    />
                  )}
                  <div>
                    <div>
                      <strong style={{ color: '#fff' }}>✓ Official Account พร้อมใช้งาน:</strong>{' '}
                      <span style={{ color: '#06c755', fontWeight: 600 }}>{lineBotInfo.bot?.displayName}</span>{' '}
                      (@{lineBotInfo.bot?.basicId})
                    </div>
                    <div style={{ marginTop: '2px', color: 'var(--text-muted)', fontSize: '11.5px' }}>
                      OAuth 2.0 Token: <strong>Active (Client Credentials)</strong> • User ID เป้าหมาย: <strong>{lineConfig.userId || 'ยังไม่กำหนด'}</strong>
                    </div>
                  </div>
                </div>
              ) : (
                <div>⚠ {lineBotInfo.description || 'ไม่สามารถเชื่อมต่อ LINE Messaging API ได้'}</div>
              )}
            </div>
          )}

          <form onSubmit={handleSaveLineConfig}>

            <div className="form-group">
              <label className="form-label">LINE Channel ID</label>
              <input
                type="text"
                className="form-input"
                placeholder="เช่น 2008072444"
                value={lineConfig.channelId}
                onChange={(e) => setLineConfig({ ...lineConfig, channelId: e.target.value })}
              />
              <span style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                Channel ID จาก LINE Developers Console (Official Account: กองสิทธิกำลังพล)
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">LINE Channel Secret</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showLineSecret ? 'text' : 'password'}
                  className="form-input"
                  style={{ paddingRight: '42px' }}
                  placeholder="เช่น 544681060829d50b24e740428b35f8fa"
                  value={lineConfig.channelSecret}
                  onChange={(e) => setLineConfig({ ...lineConfig, channelSecret: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() => setShowLineSecret(!showLineSecret)}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                  title={showLineSecret ? 'ซ่อน Channel Secret' : 'แสดง Channel Secret'}
                >
                  {showLineSecret ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <span style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                Channel Secret สำหรับขอรับ Access Token อัตโนมัติ (หากแสดง ... คือค่าที่บันทึกไว้ในระบบแล้ว)
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">LINE Target User ID / Group ID</label>
              <input
                type="text"
                className="form-input"
                placeholder="เช่น U0c2d860736a215cc3dbd3ecad1f8074b"
                value={lineConfig.userId}
                onChange={(e) => setLineConfig({ ...lineConfig, userId: e.target.value })}
              />
              <span style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                Your User ID จากแถบ Basic Settings ใน LINE Developers Console ที่ต้องการให้ข้อความแจ้งเตือนไปถึง
              </span>
            </div>

            <div className="form-group">
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={lineConfig.enabled}
                  onChange={(e) => setLineConfig({ ...lineConfig, enabled: e.target.checked })}
                />
                <span style={{ fontSize: '14px', color: '#fff' }}>เปิดใช้งานระบบส่งข้อความแจ้งเตือนอัตโนมัติ (LINE Messaging API)</span>
              </label>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginTop: '20px', flexWrap: 'wrap' }}>
              <button
                type="submit"
                className="btn"
                disabled={savingLine}
                style={{ background: '#06c755', color: '#fff', border: 'none' }}
              >
                {savingLine ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า LINE'}
              </button>

              <button
                type="button"
                onClick={handleSendLineTest}
                className="btn btn-secondary"
                disabled={testingLine}
              >
                <Send size={14} color="#06c755" />
                <span>{testingLine ? 'กำลังส่ง...' : 'ทดสอบยิง Alert LINE'}</span>
              </button>

              <button
                type="button"
                onClick={handleCheckLineBot}
                className="btn btn-secondary"
                disabled={checkingLineBot}
              >
                <Bot size={14} />
                <span>{checkingLineBot ? 'กำลังตรวจ...' : 'ตรวจสถานะ LINE Official'}</span>
              </button>
            </div>

          </form>
        </div>

        {/* LINE Custom Push Broadcast & Feature Summary */}
        <div className="glass-panel" style={{ padding: '24px', borderTop: '3px solid #06c755', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ fontSize: '16.5px', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Send size={18} color="#06c755" />
              <span>ส่งข้อความประกาศแจ้งเตือนด่วนเข้า LINE (LINE Push Announcement)</span>
            </h2>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '12px' }}>
              ส่งข้อความแจ้งเตือนเข้า LINE User ID เป้าหมายโดยตรงผ่าน LINE Official Account (&quot;กองสิทธิกำลังพล&quot;)
            </div>

            <form onSubmit={handleSendCustomLine}>
              <div className="form-group">
                <label className="form-label">ข้อความแจ้งเตือนที่ต้องการส่งเข้า LINE</label>
                <textarea
                  className="form-input"
                  rows={3}
                  value={customLineMessage}
                  onChange={(e) => setCustomLineMessage(e.target.value)}
                  placeholder="พิมพ์ข้อความ เช่น แจ้งเตือนด่วน: มีรายการคำร้องเสนอขอรับสิทธิเงินค่าสินไหมทดแทนเข้าใหม่ กรุณาตรวจสอบ..."
                />
              </div>

              <button
                type="submit"
                className="btn"
                disabled={sendingLineCustom}
                style={{ background: '#06c755', color: '#fff', border: 'none', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Send size={14} />
                <span>{sendingLineCustom ? 'กำลังส่ง...' : 'ส่งประกาศเข้า LINE ทันที'}</span>
              </button>
            </form>
          </div>

          {/* Highlights & Security Notice */}
          <div style={{
            marginTop: '18px',
            padding: '12px 14px',
            borderRadius: '10px',
            background: 'rgba(6, 199, 85, 0.05)',
            border: '1px solid rgba(6, 199, 85, 0.2)'
          }}>
            <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#34d399', marginBottom: '6px' }}>
              จุดเด่นระบบแจ้งเตือน LINE Messaging API กพ.ทบ.:
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '11.8px', color: 'var(--text-muted)', lineHeight: 1.6 }}>
              <li><strong>OAuth 2.0 Client Credentials:</strong> ออก Token อัตโนมัติ ปลอดภัย ไม่ต้องป้อน Channel Access Token ด้วยตนเอง</li>
              <li><strong>Flex Message Army Theme:</strong> แจ้งเตือนคำร้องด้วยรูปแบบการ์ดสีเขียวทหารบก พร้อมปุ่มกดตรวจสอบรายละเอียด</li>
              <li><strong>Real-time Workflow Events:</strong> แจ้งเตือนเมื่อมีคำร้องใหม่, ตรวจเอกสาร, ตีกลับแก้ไข, อนุมัติ และโอนเงินประกัน</li>
            </ul>
          </div>
        </div>

      </div>

      {/* Direct SendToTelegram & Interactive Bot Commands */}
      <div className="grid-cols-2" style={{ marginBottom: '28px' }}>
        <div className="glass-panel" style={{ padding: '24px', borderTop: '3px solid var(--cyan-accent)' }}>
          <h2 style={{ fontSize: '16.5px', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <MessageSquare size={18} color="var(--cyan-accent)" />
            <span>ส่งข้อความประกาศแจ้งเตือนด่วน (Socket.IO &amp; SendToTelegram)</span>
          </h2>
          <form onSubmit={handleSendCustomBroadcast}>
            <div className="form-group">
              <label className="form-label">หัวข้อการแจ้งเตือน</label>
              <input
                type="text"
                className="form-input"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="เช่น ประกาศแจ้งเตือนจาก กพ.ทบ."
              />
            </div>
            <div className="form-group">
              <label className="form-label">ข้อความแจ้งเตือน (ส่งถึงทั้งผู้ใช้งานในระบบและ Telegram Bot)</label>
              <textarea
                className="form-input"
                rows={3}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="พิมพ์ข้อความแจ้งเตือน เช่น ขอให้หน่วยตรวจสอบเอกสารคำร้องประจำสัปดาห์ภายในวันศุกร์..."
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={sendingCustom}>
              <Send size={14} />
              <span>{sendingCustom ? 'กำลังส่งข้อความ...' : 'ส่งประกาศแจ้งเตือนทันที'}</span>
            </button>
          </form>
        </div>

        <div className="glass-panel" style={{ padding: '24px', borderTop: '3px solid var(--gold-primary)' }}>
          <h2 style={{ fontSize: '16.5px', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Bot size={18} color="var(--gold-primary)" />
            <span>ทดสอบคำสั่ง Telegram Bot (/stats, /sla, /pending, /track)</span>
          </h2>
          <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '12px' }}>
            รองรับ Telegram Webhook ที่ <code>/api/telegram/webhook</code> และทดสอบคำสั่ง Bot ได้ทันทีจากที่นี่
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
            {['/stats', '/sla', '/pending', '/help'].map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => setBotCommandInput(cmd)}
                className={`btn btn-sm ${botCommandInput === cmd ? 'btn-primary' : 'btn-secondary'}`}
              >
                {cmd}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <input
              type="text"
              className="form-input"
              value={botCommandInput}
              onChange={(e) => setBotCommandInput(e.target.value)}
              placeholder="พิมพ์คำสั่ง เช่น /track ทบ-กพ-69/001"
            />
            <button
              type="button"
              onClick={() => handleRunBotCommand(false)}
              className="btn btn-secondary"
              disabled={runningBotCmd}
              style={{ whiteSpace: 'nowrap' }}
            >
              ดูตัวอย่างผลลัพธ์
            </button>
            <button
              type="button"
              onClick={() => handleRunBotCommand(true)}
              className="btn btn-primary"
              disabled={runningBotCmd}
              style={{ whiteSpace: 'nowrap' }}
            >
              ยิงเข้า Telegram
            </button>
          </div>
          {botCommandReply && (
            <pre style={{
              margin: 0,
              padding: '10px 12px',
              borderRadius: '8px',
              background: 'rgba(0,0,0,0.35)',
              border: '1px solid var(--border-glass)',
              color: 'var(--text-main)',
              fontSize: '12px',
              whiteSpace: 'pre-wrap',
              maxHeight: '140px',
              overflowY: 'auto'
            }}>
              {botCommandReply.replace(/<[^>]+>/g, '')}
            </pre>
          )}
        </div>
      </div>

      {/* Gmail SMTP Settings Card (App Password) */}
      <GmailSmtpSettingsCard />

      {/* Notification Logs Table (แสดงผล 5 แถวต่อหน้า + Pagination + ปุ่มดูรายละเอียดเพิ่มเติม) */}
      {(() => {
        const safeHistory = Array.isArray(history) ? history : [];
        const totalHistoryPages = Math.max(1, Math.ceil(safeHistory.length / LOGS_PER_PAGE));
        const safeHistoryPage = Math.min(Math.max(1, historyPage), totalHistoryPages);
        const startIdx = (safeHistoryPage - 1) * LOGS_PER_PAGE;
        const paginatedHistory = safeHistory.slice(startIdx, startIdx + LOGS_PER_PAGE);

        return (
          <div className="glass-panel" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
              <h2 style={{ fontSize: '17px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <Bell size={18} color="var(--gold-primary)" />
                <span>ประวัติการส่งการแจ้งเตือน (Real-time Socket.IO &amp; Bot Logs)</span>
                <span className="badge badge-blue" style={{ fontSize: '12px', fontWeight: 600 }}>
                  {safeHistory.length.toLocaleString('th-TH')} รายการ
                </span>
              </h2>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" onClick={() => loadSettings(false)} className="btn btn-secondary btn-sm">
                  <RefreshCw size={14} /> รีเฟรช
                </button>
                {safeHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryPage(1);
                      handleClearHistory();
                    }}
                    className="btn btn-secondary btn-sm"
                    style={{ color: '#fca5a5' }}
                  >
                    <Trash2 size={14} /> ล้าง Log
                  </button>
                )}
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '10px 12px', width: '52px' }}>ลำดับ</th>
                    <th style={{ padding: '10px 12px' }}>เวลาส่ง</th>
                    <th style={{ padding: '10px 12px' }}>หัวข้อ / ประเภท</th>
                    <th style={{ padding: '10px 12px' }}>รายละเอียดข้อความ</th>
                    <th style={{ padding: '10px 12px' }}>เลขที่คำร้อง</th>
                    <th style={{ padding: '10px 12px' }}>สถานะ Telegram &amp; Socket</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>รายละเอียด</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedHistory.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-dim)' }}>
                        ยังไม่มีประวัติการส่งการแจ้งเตือน
                      </td>
                    </tr>
                  ) : (
                    paginatedHistory.map((log, idx) => {
                      const rowNum = startIdx + idx + 1;
                      const rawMsg = String(log.message || '');
                      const shortMsg = rawMsg.length > 95 ? `${rawMsg.slice(0, 95)}...` : rawMsg;

                      return (
                        <tr key={log.id || `${log.timestamp}-${rowNum}`} style={{ borderBottom: '1px solid var(--border-glass)' }}>
                          <td style={{ padding: '10px 12px', color: 'var(--text-dim)', fontWeight: 600 }}>
                            {rowNum}
                          </td>
                          <td style={{ padding: '10px 12px', color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                            {log.timestamp ? new Date(log.timestamp).toLocaleString('th-TH') : '-'}
                          </td>
                          <td style={{ padding: '10px 12px', fontWeight: 600, color: '#fff' }}>
                            <div>{log.title || '-'}</div>
                            {log.by && <div style={{ fontSize: '11px', color: 'var(--text-dim)', fontWeight: 400 }}>โดย: {log.by}</div>}
                          </td>
                          <td style={{ padding: '10px 12px', color: 'var(--text-muted)', whiteSpace: 'pre-line', maxWidth: '360px' }}>
                            {shortMsg || '-'}
                          </td>
                          <td style={{ padding: '10px 12px', color: 'var(--gold-primary)', fontWeight: 500, whiteSpace: 'nowrap' }}>
                            {log.trackingCode || '-'}
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <span
                              title={log.error || ''}
                              className={`badge ${log.status === 'SENT'
                                  ? 'badge-emerald'
                                  : log.status === 'FAILED' || log.status === 'ERROR'
                                    ? 'badge-red'
                                    : log.status === 'SENDING'
                                      ? 'badge-amber'
                                      : 'badge-cyan'
                                }`}
                            >
                              {log.status === 'SENT'
                                ? 'SENT (Telegram + Socket)'
                                : log.status === 'LOCAL_ONLY'
                                  ? 'Socket.IO Only'
                                  : log.status}
                            </span>
                            {log.error && (
                              <div style={{ fontSize: '11px', color: '#fca5a5', marginTop: '3px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={log.error}>
                                {log.error}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              onClick={() => setSelectedLogDetail({ ...log, rowNum })}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '5px 10px', fontSize: '12px', gap: '5px', display: 'inline-flex', alignItems: 'center' }}
                              title="กดดูรายละเอียดข้อความและสถานะการส่งแบบเต็ม"
                            >
                              <Eye size={13} />
                              <span>ดูรายละเอียดเพิ่มเติม</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {safeHistory.length > 0 && (
              <PaginationBar
                currentPage={safeHistoryPage}
                totalItems={safeHistory.length}
                itemsPerPage={LOGS_PER_PAGE}
                onPageChange={setHistoryPage}
              />
            )}
          </div>
        );
      })()}

      {/* Modal: ดูรายละเอียดประวัติการส่งการแจ้งเตือน (Bot Log Detail Modal) */}
      {selectedLogDetail && (
        <div
          onClick={() => setSelectedLogDetail(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 8, 12, 0.82)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '20px'
          }}
        >
          <div
            className="glass-panel"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '620px',
              background: 'rgba(4, 20, 23, 0.98)',
              border: '1px solid var(--gold-primary)',
              borderRadius: '14px',
              overflow: 'hidden',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.78)'
            }}
          >
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'rgba(212, 175, 55, 0.1)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Bell size={18} color="var(--gold-primary)" />
                <h3 style={{ fontSize: '16px', margin: 0, color: '#fff' }}>
                  รายละเอียดการแจ้งเตือน (ลำดับที่ {selectedLogDetail.rowNum})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLogDetail(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                aria-label="ปิดหน้าต่าง"
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13.5px' }}>
              <div>
                <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '3px' }}>หัวข้อ / ประเภท</div>
                <div style={{ color: '#fff', fontWeight: 700, fontSize: '15px' }}>{selectedLogDetail.title || '-'}</div>
                {selectedLogDetail.type && (
                  <div style={{ fontSize: '11.5px', color: 'var(--cyan-accent)', marginTop: '2px' }}>
                    ประเภทเหตุการณ์: {selectedLogDetail.type}
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '3px' }}>เวลาส่ง</div>
                  <div style={{ color: '#fff' }}>
                    {selectedLogDetail.timestamp ? new Date(selectedLogDetail.timestamp).toLocaleString('th-TH') : '-'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '3px' }}>ผู้ดำเนินการ</div>
                  <div style={{ color: 'var(--gold-light)', fontWeight: 500 }}>{selectedLogDetail.by || '-'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '3px' }}>เลขที่คำร้อง</div>
                  <div style={{ color: 'var(--gold-primary)', fontWeight: 600 }}>{selectedLogDetail.trackingCode || '-'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '3px' }}>สถานะการส่ง</div>
                  <span
                    className={`badge ${selectedLogDetail.status === 'SENT'
                        ? 'badge-emerald'
                        : selectedLogDetail.status === 'FAILED' || selectedLogDetail.status === 'ERROR'
                          ? 'badge-red'
                          : selectedLogDetail.status === 'SENDING'
                            ? 'badge-amber'
                            : 'badge-cyan'
                      }`}
                  >
                    {selectedLogDetail.status === 'SENT'
                      ? 'SENT (Telegram + Socket)'
                      : selectedLogDetail.status === 'LOCAL_ONLY'
                        ? 'Socket.IO Only'
                        : selectedLogDetail.status || '-'}
                  </span>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '6px' }}>รายละเอียดข้อความฉบับเต็ม</div>
                <div style={{
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid var(--border-glass)',
                  borderRadius: '8px',
                  padding: '12px 14px',
                  color: '#e2e8f0',
                  lineHeight: 1.65,
                  whiteSpace: 'pre-wrap',
                  maxHeight: '260px',
                  overflowY: 'auto'
                }}>
                  {selectedLogDetail.message || 'ไม่มีรายละเอียดข้อความ'}
                </div>
              </div>

              {selectedLogDetail.error && (
                <div style={{
                  background: 'rgba(239, 68, 68, 0.14)',
                  border: '1px solid var(--ruby-danger)',
                  borderRadius: '8px',
                  padding: '10px 14px',
                  color: '#fca5a5',
                  fontSize: '12.5px'
                }}>
                  <strong>ข้อผิดพลาดในการส่ง:</strong> {selectedLogDetail.error}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                {selectedLogDetail.link && (
                  <a
                    href={selectedLogDetail.link}
                    className="btn btn-primary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', textDecoration: 'none' }}
                  >
                    <ExternalLink size={13} />
                    <span>เปิดหน้าที่เกี่ยวข้อง</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedLogDetail(null)}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '6px 16px' }}
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cybersecurity & PDPA / Website Visit Analytics Panel */}
      <div className="glass-panel" style={{ padding: '24px', marginTop: '28px', borderTop: '3px solid var(--emerald-success)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <h2 style={{ fontSize: '17px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Shield size={18} color="var(--emerald-success)" />
            <span>มาตรฐานความปลอดภัยไซเบอร์ &amp; สถิติความยินยอม PDPA / การเยี่ยมชมเว็บไซต์</span>
          </h2>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('rta_open_pdpa_settings', { detail: { tab: 'settings' } }))}
            className="btn btn-secondary btn-sm"
          >
            ตั้งค่า PDPA &amp; คุกกี้
          </button>
        </div>

        <div className="grid-cols-2" style={{ gap: '18px' }}>
          <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '10px', padding: '16px', border: '1px solid var(--border-glass)' }}>
            <div style={{ fontWeight: 700, fontSize: '14px', color: '#fff', marginBottom: '10px' }}>
              🔒 มาตรการป้องกันการโจรกรรมข้อมูลที่เปิดใช้งานอยู่
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.8 }}>
              <li><strong style={{ color: '#6ee7b7' }}>Signed HttpOnly Session Cookie (HMAC-SHA256)</strong> ป้องกัน XSS อ่าน Token และ Impersonation API</li>
              <li><strong style={{ color: '#6ee7b7' }}>Salted Scrypt Password Hashing</strong> เข้ารหัสรหัสผ่านผู้ใช้ทุกบัญชีในฐานข้อมูล</li>
              <li><strong style={{ color: '#6ee7b7' }}>Strict RBAC + Hierarchical Unit Scoping</strong> API และ Socket.IO ห้องแยกตามสิทธิ์และสังกัด</li>
              <li><strong style={{ color: '#6ee7b7' }}>Brute-Force Rate Limiting &amp; 3-Factor Reset</strong> จำกัดความถี่ Login / Track / Reset Password</li>
              <li><strong style={{ color: '#6ee7b7' }}>Upload Allowlist &amp; CSP / Security Headers</strong> บล็อก .html / .svg / .exe และ X-Content-Type-Options: nosniff</li>
            </ul>
          </div>

          <div style={{ background: 'rgba(255,255,255,0.03)', borderRadius: '10px', padding: '16px', border: '1px solid var(--border-glass)' }}>
            <div style={{ fontWeight: 700, fontSize: '14px', color: '#fff', marginBottom: '10px' }}>
              📊 สถิติการยินยอม PDPA &amp; การเยี่ยมชมเว็บไซต์ (Privacy-by-Design)
            </div>
            {pdpaSummary ? (
              <div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px', marginBottom: '12px' }}>
                  <div style={{ padding: '10px', borderRadius: '8px', background: 'rgba(20, 184, 166, 0.1)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>ผู้ยืนยัน PDPA / คุกกี้</div>
                    <div style={{ fontSize: '18px', fontWeight: 700, color: '#fff' }}>{pdpaSummary.totalConsents} ครั้ง</div>
                    <div style={{ fontSize: '11px', color: '#6ee7b7' }}>ยินยอมสถิติ {pdpaSummary.analyticsOptInRate}%</div>
                  </div>
                  <div style={{ padding: '10px', borderRadius: '8px', background: 'rgba(212, 175, 55, 0.1)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>ยอดเข้าชม (เฉพาะผู้ยินยอม)</div>
                    <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--gold-primary)' }}>{pdpaSummary.totalVisits} ครั้ง</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>วันนี้ {pdpaSummary.todayVisits} | ผู้เยี่ยมชม {pdpaSummary.uniqueVisitors}</div>
                  </div>
                </div>
                {Array.isArray(pdpaSummary.topPaths) && pdpaSummary.topPaths.length > 0 && (
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    <strong style={{ color: '#fff' }}>หน้าที่เยี่ยมชมสูงสุด:</strong>{' '}
                    {pdpaSummary.topPaths.slice(0, 4).map((p) => `${p.path} (${p.count})`).join(' • ')}
                  </div>
                )}
              </div>
            ) : (
              <div style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>กำลังโหลดสถิติ PDPA...</div>
            )}

            {storageInfo && (
              <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Database size={14} color={storageInfo.connected ? '#6ee7b7' : '#f87171'} />
                    ฐานข้อมูล PostgreSQL: {storageInfo.database || 'rta_sinmai'}
                  </span>
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: storageInfo.connected ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                      color: storageInfo.connected ? '#6ee7b7' : '#fca5a5'
                    }}
                  >
                    {storageInfo.connected ? 'เชื่อมต่อฐานข้อมูลจริงแล้ว' : 'ไม่สามารถเชื่อมต่อได้'}
                  </span>
                </div>
                {storageInfo.connected ? (
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    ผู้ใช้ {storageInfo.users_count} • คำร้อง {storageInfo.claims_count} • หน่วย {storageInfo.units_count} • Log {storageInfo.logs_count} • PDPA {storageInfo.pdpa_count} • Visit {storageInfo.visits_count}
                  </div>
                ) : (
                  <div style={{ fontSize: '11.5px', color: '#fca5a5' }}>{storageInfo.error}</div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

    </div>
  );
}

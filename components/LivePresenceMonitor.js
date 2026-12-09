// components/LivePresenceMonitor.js
'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  Users,
  Building2,
  Bot,
  Globe,
  Monitor,
  Smartphone,
  Tablet,
  MapPin,
  Wifi,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  X,
  Clock,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  BarChart3,
  Calendar,
  Cpu
} from 'lucide-react';
import { getSocketClient } from '@/lib/socket-client';

const PAGE_SIZE = 5;

export function getOrCreatePresenceSessionId() {
  if (typeof window === 'undefined') return '';
  try {
    let sid = sessionStorage.getItem('rta_presence_sid');
    if (!sid) {
      sid = 'ps-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
      sessionStorage.setItem('rta_presence_sid', sid);
    }
    return sid;
  } catch {
    return 'ps-' + Math.random().toString(36).slice(2, 10);
  }
}

// สร้างรหัสประจำเครื่อง (Device Hardware ID) แบบถาวรสำหรับระบุตัวตนอุปกรณ์เมื่อเบราว์เซอร์/เราเตอร์ไม่ส่ง Hardware MAC ข้ามเครือข่าย
export function getOrCreateDeviceFingerprint() {
  if (typeof window === 'undefined') return '';
  try {
    let existing = localStorage.getItem('rta_device_id');
    if (existing && /^DEV-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/.test(existing)) {
      return existing;
    }
    const nav = window.navigator || {};
    const scr = window.screen || {};
    const tz = Intl?.DateTimeFormat?.().resolvedOptions?.().timeZone || '';
    const rawSig = [
      nav.platform || '',
      nav.hardwareConcurrency || '',
      nav.deviceMemory || '',
      scr.width || '',
      scr.height || '',
      scr.colorDepth || '',
      nav.language || '',
      nav.maxTouchPoints || 0,
      tz,
      Math.random().toString(36).slice(2, 6)
    ].join('|');
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < rawSig.length; i++) {
      const ch = rawSig.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= ch + i;
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    const hex = (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).toUpperCase();
    const id = `DEV-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
    localStorage.setItem('rta_device_id', id);
    return id;
  } catch {
    return '';
  }
}

function DeviceIcon({ deviceType, size = 14 }) {
  if (deviceType === 'mobile') return <Smartphone size={size} />;
  if (deviceType === 'tablet') return <Tablet size={size} />;
  if (deviceType === 'bot') return <Bot size={size} />;
  return <Monitor size={size} />;
}

function formatTimeShort(iso) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '-';
  }
}

function ThreatBadge({ level, isForeign }) {
  if (level === 'HIGH') {
    return (
      <span style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '10px',
        fontWeight: 700,
        padding: '2px 7px',
        borderRadius: '999px',
        background: 'rgba(239, 68, 68, 0.2)',
        border: '1px solid rgba(239, 68, 68, 0.45)',
        color: '#fca5a5'
      }}>
        <ShieldAlert size={11} />
        เสี่ยงสูง / เฝ้าระวังโจมตี
      </span>
    );
  }
  if (level === 'MEDIUM') {
    return (
      <span style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '10px',
        fontWeight: 700,
        padding: '2px 7px',
        borderRadius: '999px',
        background: 'rgba(245, 158, 11, 0.18)',
        border: '1px solid rgba(245, 158, 11, 0.4)',
        color: '#fcd34d'
      }}>
        <AlertTriangle size={11} />
        เฝ้าระวัง (อัตโนมัติ)
      </span>
    );
  }
  if (isForeign) {
    return (
      <span style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        fontSize: '10px',
        fontWeight: 600,
        padding: '2px 7px',
        borderRadius: '999px',
        background: 'rgba(245, 158, 11, 0.14)',
        border: '1px solid rgba(245, 158, 11, 0.35)',
        color: '#fde68a'
      }}>
        ต่างประเทศ
      </span>
    );
  }
  return null;
}

function MiniPagination({ page, totalItems, pageSize = PAGE_SIZE, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize + 1;
  const endIdx = Math.min(safePage * pageSize, totalItems);

  const pageNumbers = [];
  const maxVisible = 5;
  let startP = Math.max(1, safePage - 2);
  let endP = Math.min(totalPages, startP + maxVisible - 1);
  if (endP - startP + 1 < maxVisible) {
    startP = Math.max(1, endP - maxVisible + 1);
  }
  for (let p = startP; p <= endP; p++) pageNumbers.push(p);

  return (
    <div style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: '10px',
      marginTop: '12px',
      paddingTop: '10px',
      borderTop: '1px solid var(--border-glass)',
      fontSize: '12px'
    }}>
      <div style={{ color: 'var(--text-dim)' }}>
        แสดง <strong style={{ color: '#fff' }}>{startIdx}–{endIdx}</strong> จากทั้งหมด{' '}
        <strong style={{ color: '#fff' }}>{totalItems}</strong> รายการ (หน้า {safePage}/{totalPages})
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          className="btn btn-secondary btn-sm"
          style={{ padding: '4px 9px', opacity: safePage <= 1 ? 0.45 : 1, cursor: safePage <= 1 ? 'not-allowed' : 'pointer' }}
        >
          <ChevronLeft size={13} />
          <span>ก่อนหน้า</span>
        </button>

        {pageNumbers.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            className={`btn btn-sm ${p === safePage ? 'btn-primary' : 'btn-secondary'}`}
            style={{ minWidth: '30px', padding: '4px 8px', cursor: 'pointer' }}
          >
            {p}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          className="btn btn-secondary btn-sm"
          style={{ padding: '4px 9px', opacity: safePage >= totalPages ? 0.45 : 1, cursor: safePage >= totalPages ? 'not-allowed' : 'pointer' }}
        >
          <span>ถัดไป</span>
          <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}

function formatCoord(lat, lon) {
  if (typeof lat !== 'number' || typeof lon !== 'number') return null;
  return `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
}

function LocationMapModal({ target, onClose }) {
  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onClose]);

  if (!target || typeof target.lat !== 'number' || typeof target.lon !== 'number') return null;
  if (typeof document === 'undefined') return null;
  const lat = Number(target.lat);
  const lon = Number(target.lon);
  const delta = 0.08;
  const bbox = `${(lon - delta).toFixed(5)},${(lat - delta).toFixed(5)},${(lon + delta).toFixed(5)},${(lat + delta).toFixed(5)}`;
  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat},${lon}`;
  const googleMapsUrl = `https://www.google.com/maps?q=${lat},${lon}`;
  const osmDirectUrl = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=12/${lat}/${lon}`;

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10050,
        background: 'rgba(2, 8, 23, 0.82)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '760px',
          padding: '20px',
          border: '1px solid rgba(56, 189, 248, 0.45)',
          position: 'relative',
          background: 'rgba(4, 18, 28, 0.98)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '12px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '20px', lineHeight: 1 }}>{target.flag || '🌐'}</span>
              <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#fff' }}>
                พิกัดแผนที่ผู้เข้าชม: {target.label || target.countryName || 'ไม่ระบุ'}
              </h4>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
              <span style={{ color: '#fde68a' }}>
                {target.countryName || '-'}{target.continent ? ` • ${target.continent}` : ''} ({target.location || '-'})
              </span>
              <span style={{ color: '#7dd3fc', fontFamily: 'monospace' }}>
                Lat: {lat.toFixed(4)}, Lon: {lon.toFixed(4)}
              </span>
              {target.ip && <span style={{ color: '#99f6e4', fontFamily: 'monospace' }}>IP: {target.ip}</span>}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.16)',
              color: '#fff',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
            aria-label="ปิดแผนที่"
          >
            <X size={16} />
          </button>
        </div>

        <div style={{
          width: '100%',
          height: '380px',
          borderRadius: '10px',
          overflow: 'hidden',
          border: '1px solid var(--border-glass)',
          background: '#0b1622'
        }}>
          <iframe
            title="Visitor World Map Location"
            src={osmEmbedUrl}
            style={{ width: '100%', height: '100%', border: 0 }}
            loading="lazy"
          />
        </div>

        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          marginTop: '12px'
        }}>
          <div style={{ fontSize: '11.5px', color: 'var(--text-dim)' }}>
            {target.isp ? `ผู้ให้บริการเครือข่าย (ISP): ${target.isp}` : 'พิกัดโดยประมาณจาก IP Address (GeoIP)'}
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', textDecoration: 'none' }}
            >
              <ExternalLink size={13} />
              <span>เปิดใน Google Maps</span>
            </a>
            <a
              href={osmDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', textDecoration: 'none' }}
            >
              <Globe size={13} />
              <span>OpenStreetMap</span>
            </a>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

function PresencePanelContent({ data, loading, onRefresh, compact = false }) {
  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'bots'
  const [usersPage, setUsersPage] = useState(1);
  const [botsPage, setBotsPage] = useState(1);
  const [mapTarget, setMapTarget] = useState(null);

  const summary = data?.summary || {
    totalOnline: 0,
    authenticatedOnline: 0,
    guestsOnline: 0,
    activeUnitsCount: 0,
    botsOnline: 0,
    botsDetected24h: 0,
    foreignVisitorsCount: 0,
    foreignBotsCount: 0,
    highThreatBotsCount: 0,
    countriesCount: 0
  };
  const selfInfo = data?.self || null;
  const visitStats = data?.visitStats || {
    totalVisits: 0,
    todayVisits: 0,
    monthVisits: 0,
    yearVisits: 0,
    todayLabel: 'วันนี้',
    monthLabel: 'เดือนนี้',
    yearLabel: 'ปีนี้'
  };
  const onlineUsers = data?.onlineUsers || [];
  const onlineGuests = data?.onlineGuests || [];
  const activeUnits = data?.activeUnits || [];
  const countryStats = data?.countryStats || [];
  const recentBots = data?.recentBots || [];

  const combinedOnline = useMemo(
    () => [
      ...onlineUsers.map((u) => ({ ...u, _rowType: 'officer' })),
      ...onlineGuests.map((g) => ({ ...g, _rowType: 'guest' }))
    ],
    [onlineUsers, onlineGuests]
  );

  const totalUserPages = Math.max(1, Math.ceil(combinedOnline.length / PAGE_SIZE));
  const safeUsersPage = Math.min(usersPage, totalUserPages);
  const paginatedUsers = combinedOnline.slice((safeUsersPage - 1) * PAGE_SIZE, safeUsersPage * PAGE_SIZE);

  const totalBotPages = Math.max(1, Math.ceil(recentBots.length / PAGE_SIZE));
  const safeBotsPage = Math.min(botsPage, totalBotPages);
  const paginatedBots = recentBots.slice((safeBotsPage - 1) * PAGE_SIZE, safeBotsPage * PAGE_SIZE);

  const hasSecurityAlert = (summary.highThreatBotsCount || 0) > 0 || (summary.foreignBotsCount || 0) > 0;

  return (
    <div>
      {/* Header Row */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '10px',
        marginBottom: '16px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: '36px',
            height: '36px',
            borderRadius: '10px',
            background: 'rgba(16, 185, 129, 0.16)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#34d399'
          }}>
            <Activity size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: compact ? '15px' : '16.5px', fontWeight: 700, color: '#fff' }}>
                ระบบตรวจนับผู้กำลังใช้งาน, ประเทศผู้เข้าชม & เฝ้าระวัง Bot (Live Security Monitor)
              </h3>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '11px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '999px',
                background: 'rgba(16, 185, 129, 0.16)',
                color: '#34d399',
                border: '1px solid rgba(16, 185, 129, 0.35)'
              }}>
                <span className="live-dot" style={{ width: '6px', height: '6px' }}></span>
                LIVE
              </span>
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>
              แสดงผู้ใช้งานออนไลน์ หน่วยสังกัด ธงชาติ/ประเทศทั่วโลก อุปกรณ์ IP และตรวจจับ Bot/ผู้ไม่หวังดีแบบ Real-time
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="btn btn-secondary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          <span>อัปเดตสด</span>
        </button>
      </div>

      {/* 4 Summary Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
        gap: '12px',
        marginBottom: '14px'
      }}>
        <div style={{
          padding: '14px 16px',
          borderRadius: '10px',
          background: 'rgba(16, 185, 129, 0.08)',
          border: '1px solid rgba(16, 185, 129, 0.28)'
        }}>
          <div style={{ fontSize: '11.5px', color: '#6ee7b7', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
            <Users size={14} />
            <span>ผู้กำลังใช้งานขณะนี้</span>
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#fff' }}>
            {summary.totalOnline} <span style={{ fontSize: '12.5px', fontWeight: 500, color: '#a7f3d0' }}>คน</span>
          </div>
        </div>

        <div style={{
          padding: '14px 16px',
          borderRadius: '10px',
          background: 'rgba(56, 189, 248, 0.08)',
          border: '1px solid rgba(56, 189, 248, 0.28)'
        }}>
          <div style={{ fontSize: '11.5px', color: '#7dd3fc', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
            <Building2 size={14} />
            <span>เจ้าหน้าที่ ทบ. ออนไลน์</span>
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#fff' }}>
            {summary.authenticatedOnline}{' '}
            <span style={{ fontSize: '12px', fontWeight: 500, color: '#bae6fd' }}>
              คน ({summary.activeUnitsCount} หน่วย)
            </span>
          </div>
        </div>

        <div style={{
          padding: '14px 16px',
          borderRadius: '10px',
          background: 'rgba(212, 175, 55, 0.08)',
          border: '1px solid rgba(212, 175, 55, 0.28)'
        }}>
          <div style={{ fontSize: '11.5px', color: '#fde68a', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
            <Globe size={14} />
            <span>ประเทศที่เข้าชม / ต่างประเทศ</span>
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#fff' }}>
            {summary.countriesCount || countryStats.length}{' '}
            <span style={{ fontSize: '12px', fontWeight: 500, color: summary.foreignVisitorsCount > 0 ? '#fcd34d' : '#fef08a' }}>
              ประเทศ {summary.foreignVisitorsCount > 0 ? `(ต่างชาติ ${summary.foreignVisitorsCount})` : '(ในไทย)'}
            </span>
          </div>
        </div>

        <div style={{
          padding: '14px 16px',
          borderRadius: '10px',
          background: hasSecurityAlert ? 'rgba(239, 68, 68, 0.12)' : (summary.botsDetected24h > 0 ? 'rgba(244, 63, 94, 0.08)' : 'rgba(148, 163, 184, 0.08)'),
          border: hasSecurityAlert ? '1px solid rgba(239, 68, 68, 0.45)' : '1px solid rgba(148, 163, 184, 0.22)'
        }}>
          <div style={{ fontSize: '11.5px', color: hasSecurityAlert ? '#fca5a5' : '#cbd5e1', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
            <Bot size={14} />
            <span>Bot / เฝ้าระวังโจมตี (24 ชม.)</span>
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#fff' }}>
            {summary.botsDetected24h}{' '}
            <span style={{ fontSize: '12px', fontWeight: 500, color: hasSecurityAlert ? '#fca5a5' : '#cbd5e1' }}>
              {summary.highThreatBotsCount > 0 ? `(เสี่ยงสูง ${summary.highThreatBotsCount})` : 'รายการ'}
            </span>
          </div>
        </div>
      </div>

      {/* แถบสถิติผู้เข้าใช้งานรวมสะสม / วันนี้ (ต่อวัน) / เดือนนี้ (ต่อเดือน) / ปีนี้ (ต่อปี) */}
      <div style={{
        padding: '12px 14px',
        borderRadius: '10px',
        background: 'rgba(15, 23, 42, 0.45)',
        border: '1px solid rgba(56, 189, 248, 0.22)',
        marginBottom: '14px'
      }}>
        <div style={{
          fontSize: '12px',
          fontWeight: 700,
          color: 'var(--cyan-accent)',
          marginBottom: '10px',
          display: 'flex',
          alignItems: 'center',
          gap: '6px'
        }}>
          <BarChart3 size={14} />
          <span>สถิติผู้เข้าใช้งานระบบ (รวมสะสม • รายวัน • รายเดือน • รายปี)</span>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '10px'
        }}>
          <div style={{
            padding: '10px 12px',
            borderRadius: '8px',
            background: 'rgba(20, 184, 166, 0.1)',
            border: '1px solid rgba(20, 184, 166, 0.28)'
          }}>
            <div style={{ fontSize: '11px', color: '#99f6e4', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Users size={12} />
              <span>ผู้เข้าใช้งานรวมสะสม</span>
            </div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#fff', marginTop: '3px' }}>
              {Number(visitStats.totalVisits || 0).toLocaleString('th-TH')}{' '}
              <span style={{ fontSize: '11px', fontWeight: 500, color: '#a7f3d0' }}>ครั้ง</span>
            </div>
            <div style={{ fontSize: '10.5px', color: 'var(--text-dim)', marginTop: '2px' }}>ยอดสะสมทั้งหมด</div>
          </div>

          <div style={{
            padding: '10px 12px',
            borderRadius: '8px',
            background: 'rgba(56, 189, 248, 0.1)',
            border: '1px solid rgba(56, 189, 248, 0.28)'
          }}>
            <div style={{ fontSize: '11px', color: '#bae6fd', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Calendar size={12} />
              <span>ผู้ใช้งานวันนี้ (ต่อวัน)</span>
            </div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#fff', marginTop: '3px' }}>
              {Number(visitStats.todayVisits || 0).toLocaleString('th-TH')}{' '}
              <span style={{ fontSize: '11px', fontWeight: 500, color: '#7dd3fc' }}>ครั้ง</span>
            </div>
            <div style={{ fontSize: '10.5px', color: 'var(--text-dim)', marginTop: '2px' }}>{visitStats.todayLabel || 'วันนี้'}</div>
          </div>

          <div style={{
            padding: '10px 12px',
            borderRadius: '8px',
            background: 'rgba(99, 102, 241, 0.12)',
            border: '1px solid rgba(129, 140, 248, 0.3)'
          }}>
            <div style={{ fontSize: '11px', color: '#c7d2fe', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Calendar size={12} />
              <span>ผู้ใช้งานต่อเดือน</span>
            </div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#fff', marginTop: '3px' }}>
              {Number(visitStats.monthVisits || 0).toLocaleString('th-TH')}{' '}
              <span style={{ fontSize: '11px', fontWeight: 500, color: '#a5b4fc' }}>ครั้ง</span>
            </div>
            <div style={{ fontSize: '10.5px', color: 'var(--text-dim)', marginTop: '2px' }}>{visitStats.monthLabel || 'เดือนนี้'}</div>
          </div>

          <div style={{
            padding: '10px 12px',
            borderRadius: '8px',
            background: 'rgba(212, 175, 55, 0.1)',
            border: '1px solid rgba(212, 175, 55, 0.3)'
          }}>
            <div style={{ fontSize: '11px', color: '#fde68a', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Calendar size={12} />
              <span>ผู้ใช้งานต่อปี</span>
            </div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#fff', marginTop: '3px' }}>
              {Number(visitStats.yearVisits || 0).toLocaleString('th-TH')}{' '}
              <span style={{ fontSize: '11px', fontWeight: 500, color: '#fcd34d' }}>ครั้ง</span>
            </div>
            <div style={{ fontSize: '10.5px', color: 'var(--text-dim)', marginTop: '2px' }}>{visitStats.yearLabel || 'ปีนี้'}</div>
          </div>
        </div>
      </div>

      {/* Foreign / High-Threat Security Alert Banner */}
      {hasSecurityAlert && (
        <div style={{
          padding: '10px 14px',
          borderRadius: '10px',
          background: 'rgba(239, 68, 68, 0.14)',
          border: '1px solid rgba(239, 68, 68, 0.45)',
          color: '#fecaca',
          fontSize: '12.5px',
          marginBottom: '12px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap'
        }}>
          <ShieldAlert size={16} color="#f87171" style={{ flexShrink: 0 }} />
          <span>
            <strong>แจ้งเตือนเฝ้าระวังไซเบอร์:</strong> ตรวจพบ Bot จากต่างประเทศ{' '}
            <strong>{summary.foreignBotsCount}</strong> รายการ
            {summary.highThreatBotsCount > 0 ? ` (ระดับเสี่ยงสูง/สแกนเนอร์ ${summary.highThreatBotsCount} รายการ)` : ''} — กดแท็บ &quot;ตรวจสอบ Bot เข้าเยี่ยมชม&quot; เพื่อดูธงชาติ ประเทศ IP และเส้นทางที่ถูกเรียก
          </span>
        </div>
      )}

      {/* Current Visitor Connection Info Strip */}
      {selfInfo && (
        <div style={{
          padding: '10px 14px',
          borderRadius: '10px',
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid var(--border-glass)',
          marginBottom: '12px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '14px',
          fontSize: '12px'
        }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            fontWeight: 700,
            color: selfInfo.isBot ? '#fb7185' : '#34d399'
          }}>
            {selfInfo.isBot ? <AlertTriangle size={14} /> : <ShieldCheck size={14} />}
            <span>{selfInfo.isBot ? `ตรวจพบ Bot: ${selfInfo.botName}` : 'การเชื่อมต่อของคุณ (ผู้ใช้งานจริง)'}</span>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#e2e8f0' }}>
            <DeviceIcon deviceType={selfInfo.deviceType} size={13} />
            <span>{selfInfo.device}</span>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#7dd3fc', fontFamily: 'monospace' }}>
            <Wifi size={13} />
            <span>IP: {selfInfo.ip}</span>
          </span>
          {(selfInfo.macAddress || selfInfo.deviceId) && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                color: selfInfo.macAddress ? '#6ee7b7' : '#c4b5fd',
                fontFamily: 'monospace',
                fontSize: '11.5px'
              }}
              title={
                selfInfo.macAddress
                  ? 'Hardware MAC Address จากตาราง LAN ARP ของเซิร์ฟเวอร์'
                  : 'รหัสประจำอุปกรณ์ (Device ID) — เว็บเบราว์เซอร์และเครือข่าย WAN/4G/5G ไม่อนุญาตให้อ่าน Hardware MAC โดยตรง'
              }
            >
              <Cpu size={13} />
              <span>{selfInfo.macAddress ? `MAC: ${selfInfo.macAddress}` : `MAC/ID: ${selfInfo.deviceId}`}</span>
            </span>
          )}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#fde68a' }}>
            <span style={{ fontSize: '15px', lineHeight: 1 }}>{selfInfo.flag || '🌐'}</span>
            <span>
              {selfInfo.countryName || 'กำลังตรวจสอบ'} • {selfInfo.location}
            </span>
          </span>
          {formatCoord(selfInfo.lat, selfInfo.lon) && (
            <button
              type="button"
              onClick={() => setMapTarget({
                label: 'ตำแหน่งของคุณ',
                flag: selfInfo.flag,
                countryName: selfInfo.countryName,
                continent: selfInfo.continent,
                location: selfInfo.location,
                lat: selfInfo.lat,
                lon: selfInfo.lon,
                ip: selfInfo.ip,
                isp: selfInfo.isp
              })}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 8px',
                borderRadius: '999px',
                background: 'rgba(56, 189, 248, 0.14)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                color: '#7dd3fc',
                fontSize: '11px',
                fontFamily: 'monospace',
                cursor: 'pointer'
              }}
              title="คลิกเพื่อดูพิกัดบนแผนที่โลก"
            >
              <MapPin size={11} />
              <span>{formatCoord(selfInfo.lat, selfInfo.lon)}</span>
            </button>
          )}
        </div>
      )}

      {/* Geo / Country Breakdown Bar (ธงชาติ & ภูมิภาคทั่วโลก) */}
      {countryStats.length > 0 && (
        <div style={{ marginBottom: '12px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Globe size={13} color="var(--cyan-accent)" />
            <span>วิเคราะห์ประเทศผู้เข้าชมจากทั่วโลก (แยกธงชาติ &amp; เฝ้าระวังต่างประเทศ):</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {countryStats.map((c) => (
              <span
                key={c.countryCode || c.countryName}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  background: c.isForeign ? 'rgba(245, 158, 11, 0.14)' : 'rgba(56, 189, 248, 0.12)',
                  border: c.isForeign ? '1px solid rgba(245, 158, 11, 0.38)' : '1px solid rgba(56, 189, 248, 0.3)',
                  color: c.isForeign ? '#fde68a' : '#bae6fd'
                }}
                title={c.continent ? `ภูมิภาค: ${c.continent}` : undefined}
              >
                <span style={{ fontSize: '15px', lineHeight: 1 }}>{c.flag || '🌐'}</span>
                <span>{c.countryName}</span>
                {c.continent && (
                  <span style={{ fontSize: '10px', opacity: 0.78 }}>({c.continent})</span>
                )}
                {c.visitors > 0 && (
                  <span style={{
                    background: 'rgba(16, 185, 129, 0.28)',
                    color: '#fff',
                    padding: '1px 6px',
                    borderRadius: '999px',
                    fontSize: '10.5px'
                  }}>
                    👤 {c.visitors}
                  </span>
                )}
                {c.bots > 0 && (
                  <span style={{
                    background: 'rgba(239, 68, 68, 0.35)',
                    color: '#fecaca',
                    padding: '1px 6px',
                    borderRadius: '999px',
                    fontSize: '10.5px'
                  }}>
                    🤖 {c.bots}
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Active Units Chips */}
      {activeUnits.length > 0 && (
        <div style={{ marginBottom: '14px' }}>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Building2 size={13} color="var(--gold-primary)" />
            <span>หน่วยสังกัดที่กำลังเข้าใช้งานระบบ ณ ปัจจุบัน ({activeUnits.length} หน่วย):</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {activeUnits.map((u) => (
              <span
                key={u.unitName}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  background: 'rgba(20, 184, 166, 0.14)',
                  border: '1px solid rgba(20, 184, 166, 0.32)',
                  color: '#99f6e4'
                }}
              >
                <span>🏛️ {u.unitName}</span>
                <span style={{
                  background: 'rgba(16, 185, 129, 0.25)',
                  color: '#fff',
                  padding: '1px 6px',
                  borderRadius: '999px',
                  fontSize: '10.5px'
                }}>
                  {u.count}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`btn btn-sm ${activeTab === 'users' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <Users size={14} />
          <span>ผู้กำลังใช้งาน &amp; สังกัดหน่วย ({combinedOnline.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('bots')}
          className={`btn btn-sm ${activeTab === 'bots' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <Bot size={14} />
          <span>ตรวจสอบ Bot &amp; ผู้ไม่หวังดี ({recentBots.length})</span>
        </button>
      </div>

      {/* Tab 1: Active Users & Guests Table (5 rows/page + Pagination) */}
      {activeTab === 'users' && (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }}>
              <thead>
                <tr>
                  <th>ผู้ใช้งาน / สถานะ</th>
                  <th>หน่วยสังกัด ณ ปัจจุบัน</th>
                  <th>หน้าที่กำลังใช้งาน</th>
                  <th>อุปกรณ์</th>
                  <th>IP Address (จริง)</th>
                  <th>MAC / รหัสอุปกรณ์</th>
                  <th>ประเทศ / สถานที่ (Location)</th>
                  <th>อัปเดตล่าสุด</th>
                </tr>
              </thead>
              <tbody>
                {paginatedUsers.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '20px', color: 'var(--text-dim)' }}>
                      กำลังเชื่อมต่อข้อมูลผู้ใช้งานออนไลน์...
                    </td>
                  </tr>
                ) : (
                  paginatedUsers.map((item) => (
                    <tr key={item.sessionId}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                          {item._rowType === 'officer' ? (
                            <span className="live-dot" style={{ width: '7px', height: '7px', flexShrink: 0 }}></span>
                          ) : (
                            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#fbbf24', flexShrink: 0 }}></span>
                          )}
                          <div>
                            <div style={{ fontWeight: item._rowType === 'officer' ? 700 : 600, color: item._rowType === 'officer' ? '#fff' : '#e2e8f0' }}>
                              {item._rowType === 'officer' ? item.name : 'ผู้เยี่ยมชมพอร์ทัล'}{' '}
                              {item.isSelf && <span style={{ fontSize: '10.5px', color: '#34d399' }}>(คุณ)</span>}
                            </div>
                            <div style={{ fontSize: '11px', color: item._rowType === 'officer' ? 'var(--gold-light)' : 'var(--text-dim)' }}>
                              {item._rowType === 'officer' ? item.roleLabel : 'บุคคลทั่วไป / ทายาท (Human)'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        {item._rowType === 'officer' ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            background: 'rgba(20, 184, 166, 0.14)',
                            border: '1px solid rgba(20, 184, 166, 0.3)',
                            color: '#99f6e4',
                            fontWeight: 600,
                            fontSize: '11.5px'
                          }}>
                            <Building2 size={12} />
                            <span>{item.unitName}</span>
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-dim)' }}>ผู้เยี่ยมชมหน้าพอร์ทัล</span>
                        )}
                      </td>
                      <td style={{ color: '#e2e8f0' }}>{item.pageLabel}</td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#cbd5e1' }}>
                          <DeviceIcon deviceType={item.deviceType} size={13} />
                          <span>{item.device}</span>
                        </span>
                      </td>
                      <td style={{ fontFamily: 'monospace', color: '#7dd3fc' }}>
                        <div>{item.ip}</div>
                        {item.ip && !item.ip.includes('xxx') && item.ip !== '127.0.0.1' && (
                          <div style={{ fontSize: '10px', color: '#34d399', fontFamily: 'inherit' }}>Real IP</div>
                        )}
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: '11.5px' }}>
                        {item.macAddress ? (
                          <div>
                            <span style={{
                              color: '#6ee7b7',
                              background: 'rgba(16, 185, 129, 0.14)',
                              border: '1px solid rgba(16, 185, 129, 0.35)',
                              padding: '2px 6px',
                              borderRadius: '5px',
                              fontWeight: 600
                            }}>
                              {item.macAddress}
                            </span>
                            <div style={{ fontSize: '10px', color: '#34d399', fontFamily: 'inherit', marginTop: '2px' }}>LAN MAC (ARP)</div>
                          </div>
                        ) : item.deviceId ? (
                          <div title="เบราว์เซอร์และเครือข่าย WAN/อินเทอร์เน็ตไม่อนุญาตให้อ่าน Hardware MAC โดยตรง จึงแสดงรหัสประจำอุปกรณ์ (Device ID)">
                            <span style={{ color: '#c4b5fd' }}>{item.deviceId}</span>
                            <div style={{ fontSize: '10px', color: 'var(--text-dim)', fontFamily: 'inherit', marginTop: '2px' }}>Device ID (Browser)</div>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-dim)' }}>-</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '16px', lineHeight: 1 }} title={item.countryName || ''}>
                            {item.flag || '🌐'}
                          </span>
                          <div>
                            <div style={{ color: item.isForeign ? '#fcd34d' : '#fde68a', fontWeight: 600, fontSize: '12px' }}>
                              {item.countryName || 'ไม่ทราบประเทศ'}
                              {item.continent ? ` • ${item.continent}` : ''}
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <MapPin size={10} />
                              <span>{item.location}</span>
                            </div>
                            {formatCoord(item.lat, item.lon) && (
                              <button
                                type="button"
                                onClick={() => setMapTarget({
                                  label: item._rowType === 'officer' ? `${item.name} (${item.unitName})` : 'ผู้เยี่ยมชมพอร์ทัล',
                                  flag: item.flag,
                                  countryName: item.countryName,
                                  continent: item.continent,
                                  location: item.location,
                                  lat: item.lat,
                                  lon: item.lon,
                                  ip: item.ip,
                                  isp: item.isp
                                })}
                                style={{
                                  marginTop: '3px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '1px 7px',
                                  borderRadius: '999px',
                                  background: 'rgba(56, 189, 248, 0.14)',
                                  border: '1px solid rgba(56, 189, 248, 0.32)',
                                  color: '#7dd3fc',
                                  fontSize: '10.5px',
                                  fontFamily: 'monospace',
                                  cursor: 'pointer'
                                }}
                                title="คลิกเพื่อเปิดดูพิกัดบนแผนที่โลก"
                              >
                                <MapPin size={10} />
                                <span>{formatCoord(item.lat, item.lon)}</span>
                                <ExternalLink size={9} />
                              </button>
                            )}
                          </div>
                          <ThreatBadge level={item.threatLevel} isForeign={item.isForeign} />
                        </div>
                      </td>
                      <td style={{ color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={11} />
                          {formatTimeShort(item.lastSeenAt)}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <MiniPagination
            page={safeUsersPage}
            totalItems={combinedOnline.length}
            pageSize={PAGE_SIZE}
            onPageChange={setUsersPage}
          />
        </>
      )}

      {/* Tab 2: Bot Detection Table (5 rows/page + Pagination) */}
      {activeTab === 'bots' && (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }}>
              <thead>
                <tr>
                  <th>ชื่อ Bot / ระดับความเสี่ยง</th>
                  <th>เส้นทางที่เข้าชม</th>
                  <th>อุปกรณ์ / User-Agent</th>
                  <th>IP Address</th>
                  <th>ประเทศ / สถานที่ (Location)</th>
                  <th>จำนวนครั้ง</th>
                  <th>พบล่าสุด</th>
                </tr>
              </thead>
              <tbody>
                {paginatedBots.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: '#6ee7b7' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                        <ShieldCheck size={16} />
                        <span>ยังไม่พบ Bot หรือผู้ไม่หวังดีเข้าเยี่ยมชมเว็บไซต์ในช่วง 24 ชั่วโมงที่ผ่านมา</span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedBots.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '7px' }}>
                          <Bot size={15} color={b.threatLevel === 'HIGH' ? '#f87171' : '#fb7185'} style={{ marginTop: '2px', flexShrink: 0 }} />
                          <div>
                            <div style={{ fontWeight: 700, color: '#fda4af', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span>{b.botName}</span>
                              {b.isOnline && (
                                <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '999px', background: 'rgba(244,63,94,0.2)', color: '#fda4af' }}>
                                  กำลังเข้า
                                </span>
                              )}
                              <ThreatBadge level={b.threatLevel} isForeign={b.isForeign} />
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px' }}>{b.botCategory}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ color: '#e2e8f0' }}>{b.lastPageLabel || b.lastPath}</td>
                      <td>
                        <div style={{ color: '#cbd5e1' }}>{b.device}</div>
                        {b.userAgent && (
                          <div style={{ fontSize: '10.5px', color: 'var(--text-dim)', maxWidth: '210px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={b.userAgent}>
                            {b.userAgent}
                          </div>
                        )}
                      </td>
                      <td style={{ fontFamily: 'monospace', color: '#7dd3fc' }}>{b.ip}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '16px', lineHeight: 1 }}>{b.flag || '🌐'}</span>
                          <div>
                            <div style={{ color: b.isForeign ? '#fca5a5' : '#fde68a', fontWeight: 600, fontSize: '12px' }}>
                              {b.countryName || 'ไม่ทราบประเทศ'}
                              {b.continent ? ` • ${b.continent}` : ''}
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{b.location}</div>
                            {formatCoord(b.lat, b.lon) && (
                              <button
                                type="button"
                                onClick={() => setMapTarget({
                                  label: `Bot: ${b.botName} (${b.botCategory})`,
                                  flag: b.flag,
                                  countryName: b.countryName,
                                  continent: b.continent,
                                  location: b.location,
                                  lat: b.lat,
                                  lon: b.lon,
                                  ip: b.ip,
                                  isp: b.isp
                                })}
                                style={{
                                  marginTop: '3px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '1px 7px',
                                  borderRadius: '999px',
                                  background: 'rgba(244, 63, 94, 0.16)',
                                  border: '1px solid rgba(244, 63, 94, 0.38)',
                                  color: '#fda4af',
                                  fontSize: '10.5px',
                                  fontFamily: 'monospace',
                                  cursor: 'pointer'
                                }}
                                title="คลิกเพื่อเปิดดูพิกัด Bot บนแผนที่โลก"
                              >
                                <MapPin size={10} />
                                <span>{formatCoord(b.lat, b.lon)}</span>
                                <ExternalLink size={9} />
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                      <td style={{ fontWeight: 700, color: '#fff' }}>{b.hits} ครั้ง</td>
                      <td style={{ color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>{formatTimeShort(b.lastSeenAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <MiniPagination
            page={safeBotsPage}
            totalItems={recentBots.length}
            pageSize={PAGE_SIZE}
            onPageChange={setBotsPage}
          />
        </>
      )}

      {/* Interactive World Map Modal */}
      <LocationMapModal target={mapTarget} onClose={() => setMapTarget(null)} />
    </div>
  );
}

export default function LivePresenceMonitor({ variant = 'portal' }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const fetchSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const sid = getOrCreatePresenceSessionId();
      const did = getOrCreateDeviceFingerprint();
      const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';
      const res = await fetch('/api/presence', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sid, deviceId: did, path: currentPath, action: 'ping' })
      });
      const json = await res.json();
      if (json?.success) {
        setData(json);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // รับข้อมูลจาก Heartbeat กลางใน AppShell และ Socket.io โดยไม่สร้าง setInterval ซ้ำซ้อน
    if (variant === 'full') {
      fetchSnapshot();
    }

    const handlePresenceEvent = (e) => {
      if (e?.detail?.summary) {
        setData(e.detail);
      }
    };
    window.addEventListener('rta_presence_snapshot', handlePresenceEvent);

    const socket = getSocketClient();
    const onPresenceUpdated = (summary) => {
      if (summary) {
        setData((prev) => (prev ? { ...prev, summary } : { summary, onlineUsers: [], onlineGuests: [], activeUnits: [], countryStats: [], recentBots: [] }));
      }
    };
    if (socket) {
      socket.on('presence_updated', onPresenceUpdated);
    }

    return () => {
      window.removeEventListener('rta_presence_snapshot', handlePresenceEvent);
      if (socket) socket.off('presence_updated', onPresenceUpdated);
    };
  }, [fetchSnapshot, variant]);

  // โหลดรายละเอียด Snapshot เต็มเฉพาะเมื่อเปิด Popup Modal เท่านั้น
  useEffect(() => {
    if (modalOpen) {
      fetchSnapshot();
    }
  }, [modalOpen, fetchSnapshot]);

  // ปิดหน้าต่าง Popup เมื่อกดปุ่ม ESC
  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  if (variant === 'navbar') {
    const totalOnline = data?.summary?.totalOnline ?? 1;
    const botsCount = data?.summary?.botsDetected24h ?? 0;

    return (
      <>
        <button
          type="button"
          onClick={() => {
            setModalOpen((prev) => {
              const next = !prev;
              if (next) fetchSnapshot();
              return next;
            });
          }}
          className="btn btn-secondary btn-sm"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            borderRadius: '999px',
            padding: '5px 11px',
            background: 'rgba(16, 185, 129, 0.12)',
            borderColor: 'rgba(16, 185, 129, 0.35)',
            color: '#6ee7b7',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap'
          }}
          title="ดูรายชื่อผู้กำลังใช้งานระบบ สังกัดหน่วย ประเทศผู้เข้าชม และตรวจสอบ Bot"
        >
          <span className="live-dot" style={{ width: '7px', height: '7px' }}></span>
          <span>ออนไลน์ {totalOnline}</span>
          {botsCount > 0 && (
            <span style={{
              fontSize: '10px',
              padding: '1px 5px',
              borderRadius: '999px',
              background: 'rgba(244, 63, 94, 0.25)',
              color: '#fda4af'
            }}>
              🤖 {botsCount}
            </span>
          )}
        </button>

        {modalOpen && typeof document !== 'undefined' && createPortal(
          <div
            onClick={() => setModalOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              background: 'rgba(2, 8, 23, 0.78)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px'
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="glass-panel"
              style={{
                width: '100%',
                maxWidth: '1080px',
                maxHeight: '88vh',
                display: 'flex',
                flexDirection: 'column',
                border: '1px solid rgba(20, 184, 166, 0.45)',
                background: 'rgba(4, 20, 23, 0.98)',
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.75)',
                overflow: 'hidden'
              }}
            >
              {/* แถบหัวหน้าต่างแบบตรึงด้านบนเพื่อให้กดปิดได้เสมอ */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '12px 18px',
                borderBottom: '1px solid var(--border-glass)',
                background: 'rgba(16, 185, 129, 0.08)',
                flexShrink: 0
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px', fontWeight: 700, color: '#6ee7b7' }}>
                  <span className="live-dot" style={{ width: '8px', height: '8px' }}></span>
                  <span>ผู้กำลังใช้งานระบบออนไลน์ ({totalOnline} คน)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn btn-secondary btn-sm"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '5px 12px',
                    fontSize: '12px',
                    borderColor: 'rgba(255,255,255,0.2)',
                    color: '#fff',
                    cursor: 'pointer'
                  }}
                  aria-label="ปิดหน้าต่าง"
                >
                  <X size={15} />
                  <span>ปิดหน้าต่าง</span>
                </button>
              </div>

              {/* เนื้อหาแบบเลื่อนภายใน */}
              <div style={{ padding: '20px 22px', overflowY: 'auto', flex: 1 }}>
                <PresencePanelContent data={data} loading={loading} onRefresh={fetchSnapshot} compact />
              </div>

              {/* แถบท้ายหน้าต่างสำหรับกดยุบ/ปิด */}
              <div style={{
                display: 'flex',
                justifyContent: 'flex-end',
                padding: '10px 18px',
                borderTop: '1px solid var(--border-glass)',
                background: 'rgba(2, 12, 16, 0.9)',
                flexShrink: 0
              }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '6px 16px', fontSize: '12.5px', gap: '5px' }}
                >
                  <X size={14} />
                  <span>ปิด / ยุบหน้าต่าง</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </>
    );
  }

  return (
    <div
      id="live-presence-section"
      className="glass-panel"
      style={{
        padding: 'clamp(16px, 3vw, 24px)',
        marginTop: '28px',
        marginBottom: '12px',
        borderTop: '3px solid #10b981'
      }}
    >
      <PresencePanelContent data={data} loading={loading} onRefresh={fetchSnapshot} />
    </div>
  );
}

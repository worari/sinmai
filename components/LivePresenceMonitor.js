// components/LivePresenceMonitor.js
'use client';

import { useState, useEffect, useCallback } from 'react';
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
  AlertTriangle,
  X,
  Clock
} from 'lucide-react';
import { getSocketClient } from '@/lib/socket-client';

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

function PresencePanelContent({ data, loading, onRefresh, compact = false }) {
  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'bots'
  const summary = data?.summary || {
    totalOnline: 0,
    authenticatedOnline: 0,
    guestsOnline: 0,
    activeUnitsCount: 0,
    botsOnline: 0,
    botsDetected24h: 0
  };
  const selfInfo = data?.self || null;
  const onlineUsers = data?.onlineUsers || [];
  const onlineGuests = data?.onlineGuests || [];
  const activeUnits = data?.activeUnits || [];
  const recentBots = data?.recentBots || [];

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
                ระบบตรวจนับผู้กำลังใช้งาน & ตรวจสอบ Bot ณ ปัจจุบัน (Live Monitor)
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
              แสดงผู้ใช้งานที่กำลังออนไลน์ หน่วยสังกัดที่เข้าใช้งาน อุปกรณ์ ไอพี พิกัดสถานที่ และตรวจจับ Bot อัตโนมัติ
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
        marginBottom: '16px'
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
            <span>ผู้เยี่ยมชมหน้าพอร์ทัล</span>
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#fff' }}>
            {summary.guestsOnline} <span style={{ fontSize: '12.5px', fontWeight: 500, color: '#fef08a' }}>คน</span>
          </div>
        </div>

        <div style={{
          padding: '14px 16px',
          borderRadius: '10px',
          background: summary.botsDetected24h > 0 ? 'rgba(244, 63, 94, 0.1)' : 'rgba(148, 163, 184, 0.08)',
          border: summary.botsDetected24h > 0 ? '1px solid rgba(244, 63, 94, 0.35)' : '1px solid rgba(148, 163, 184, 0.22)'
        }}>
          <div style={{ fontSize: '11.5px', color: summary.botsDetected24h > 0 ? '#fda4af' : '#cbd5e1', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
            <Bot size={14} />
            <span>Bot ที่ตรวจพบ (24 ชม.)</span>
          </div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#fff' }}>
            {summary.botsDetected24h}{' '}
            <span style={{ fontSize: '12px', fontWeight: 500, color: summary.botsOnline > 0 ? '#fda4af' : '#cbd5e1' }}>
              รายการ {summary.botsOnline > 0 ? `(กำลังเข้า ${summary.botsOnline})` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Current Visitor Connection Info Strip */}
      {selfInfo && (
        <div style={{
          padding: '11px 14px',
          borderRadius: '10px',
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid var(--border-glass)',
          marginBottom: '14px',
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
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#7dd3fc' }}>
            <Wifi size={13} />
            <span>IP: {selfInfo.ip}</span>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#fde68a' }}>
            <MapPin size={13} />
            <span>สถานที่: {selfInfo.location}</span>
          </span>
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
          <span>ผู้กำลังใช้งาน & สังกัดหน่วย ({onlineUsers.length + onlineGuests.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('bots')}
          className={`btn btn-sm ${activeTab === 'bots' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <Bot size={14} />
          <span>ตรวจสอบ Bot เข้าเยี่ยมชม ({recentBots.length})</span>
        </button>
      </div>

      {/* Tab 1: Active Users & Guests Table */}
      {activeTab === 'users' && (
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }}>
            <thead>
              <tr>
                <th>ผู้ใช้งาน / สถานะ</th>
                <th>หน่วยสังกัด ณ ปัจจุบัน</th>
                <th>หน้าที่กำลังใช้งาน</th>
                <th>อุปกรณ์</th>
                <th>IP Address</th>
                <th>สถานที่ (Location)</th>
                <th>อัปเดตล่าสุด</th>
              </tr>
            </thead>
            <tbody>
              {onlineUsers.length === 0 && onlineGuests.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '20px', color: 'var(--text-dim)' }}>
                    กำลังเชื่อมต่อข้อมูลผู้ใช้งานออนไลน์...
                  </td>
                </tr>
              ) : (
                <>
                  {onlineUsers.map((u) => (
                    <tr key={u.sessionId}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                          <span className="live-dot" style={{ width: '7px', height: '7px', flexShrink: 0 }}></span>
                          <div>
                            <div style={{ fontWeight: 700, color: '#fff' }}>
                              {u.name} {u.isSelf && <span style={{ fontSize: '10.5px', color: '#34d399' }}>(คุณ)</span>}
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--gold-light)' }}>{u.roleLabel}</div>
                          </div>
                        </div>
                      </td>
                      <td>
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
                          <span>{u.unitName}</span>
                        </span>
                      </td>
                      <td style={{ color: '#e2e8f0' }}>{u.pageLabel}</td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#cbd5e1' }}>
                          <DeviceIcon deviceType={u.deviceType} size={13} />
                          <span>{u.device}</span>
                        </span>
                      </td>
                      <td style={{ fontFamily: 'monospace', color: '#7dd3fc' }}>{u.ip}</td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#fde68a' }}>
                          <MapPin size={12} />
                          <span>{u.location}</span>
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={11} />
                          {formatTimeShort(u.lastSeenAt)}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {onlineGuests.map((g) => (
                    <tr key={g.sessionId}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#fbbf24', flexShrink: 0 }}></span>
                          <div>
                            <div style={{ fontWeight: 600, color: '#e2e8f0' }}>
                              ผู้เยี่ยมชมพอร์ทัล {g.isSelf && <span style={{ fontSize: '10.5px', color: '#34d399' }}>(คุณ)</span>}
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>บุคคลทั่วไป / ทายาท (Human)</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ color: 'var(--text-dim)' }}>ผู้เยี่ยมชมหน้าพอร์ทัล</td>
                      <td style={{ color: '#e2e8f0' }}>{g.pageLabel}</td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#cbd5e1' }}>
                          <DeviceIcon deviceType={g.deviceType} size={13} />
                          <span>{g.device}</span>
                        </span>
                      </td>
                      <td style={{ fontFamily: 'monospace', color: '#7dd3fc' }}>{g.ip}</td>
                      <td>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#fde68a' }}>
                          <MapPin size={12} />
                          <span>{g.location}</span>
                        </span>
                      </td>
                      <td style={{ color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={11} />
                          {formatTimeShort(g.lastSeenAt)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 2: Bot Detection Table */}
      {activeTab === 'bots' && (
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }}>
            <thead>
              <tr>
                <th>ชื่อ Bot / ประเภท</th>
                <th>เส้นทางที่เข้าชม</th>
                <th>อุปกรณ์ / User-Agent</th>
                <th>IP Address</th>
                <th>สถานที่ (Location)</th>
                <th>จำนวนครั้ง</th>
                <th>พบล่าสุด</th>
              </tr>
            </thead>
            <tbody>
              {recentBots.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '24px', color: '#6ee7b7' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                      <ShieldCheck size={16} />
                      <span>ยังไม่พบ Bot หรือโปรแกรมอัตโนมัติเข้าเยี่ยมชมเว็บไซต์ในช่วง 24 ชั่วโมงที่ผ่านมา</span>
                    </div>
                  </td>
                </tr>
              ) : (
                recentBots.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                        <Bot size={15} color="#fb7185" />
                        <div>
                          <div style={{ fontWeight: 700, color: '#fda4af' }}>
                            {b.botName}{' '}
                            {b.isOnline && (
                              <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '999px', background: 'rgba(244,63,94,0.2)', color: '#fda4af' }}>
                                กำลังเข้า
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-dim)' }}>{b.botCategory}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ color: '#e2e8f0' }}>{b.lastPageLabel || b.lastPath}</td>
                    <td>
                      <div style={{ color: '#cbd5e1' }}>{b.device}</div>
                      {b.userAgent && (
                        <div style={{ fontSize: '10.5px', color: 'var(--text-dim)', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={b.userAgent}>
                          {b.userAgent}
                        </div>
                      )}
                    </td>
                    <td style={{ fontFamily: 'monospace', color: '#7dd3fc' }}>{b.ip}</td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#fde68a' }}>
                        <MapPin size={12} />
                        <span>{b.location}</span>
                      </span>
                    </td>
                    <td style={{ fontWeight: 700, color: '#fff' }}>{b.hits} ครั้ง</td>
                    <td style={{ color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>{formatTimeShort(b.lastSeenAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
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
      const currentPath = typeof window !== 'undefined' ? window.location.pathname : '/';
      const res = await fetch('/api/presence', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: sid, path: currentPath, action: 'ping' })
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
    fetchSnapshot();

    const interval = setInterval(fetchSnapshot, 25000);
    const handlePresenceEvent = (e) => {
      if (e?.detail?.summary) {
        setData(e.detail);
      }
    };
    window.addEventListener('rta_presence_snapshot', handlePresenceEvent);

    const socket = getSocketClient();
    const onPresenceUpdated = (summary) => {
      if (summary) {
        setData((prev) => (prev ? { ...prev, summary } : { summary, onlineUsers: [], onlineGuests: [], activeUnits: [], recentBots: [] }));
      }
    };
    if (socket) {
      socket.on('presence_updated', onPresenceUpdated);
    }

    return () => {
      clearInterval(interval);
      window.removeEventListener('rta_presence_snapshot', handlePresenceEvent);
      if (socket) socket.off('presence_updated', onPresenceUpdated);
    };
  }, [fetchSnapshot]);

  if (variant === 'navbar') {
    const totalOnline = data?.summary?.totalOnline ?? 1;
    const botsCount = data?.summary?.botsDetected24h ?? 0;

    return (
      <>
        <button
          type="button"
          onClick={() => {
            setModalOpen(true);
            fetchSnapshot();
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
          title="ดูรายชื่อผู้กำลังใช้งานระบบ สังกัดหน่วย และตรวจสอบ Bot"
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

        {modalOpen && (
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
                maxWidth: '1040px',
                maxHeight: '88vh',
                overflowY: 'auto',
                padding: '22px',
                border: '1px solid rgba(20, 184, 166, 0.4)',
                position: 'relative'
              }}
            >
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{
                  position: 'absolute',
                  top: '14px',
                  right: '14px',
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  color: '#fff',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
                aria-label="ปิดหน้าต่าง"
              >
                <X size={16} />
              </button>

              <PresencePanelContent data={data} loading={loading} onRefresh={fetchSnapshot} compact />
            </div>
          </div>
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
        marginBottom: '28px',
        borderTop: '3px solid #10b981'
      }}
    >
      <PresencePanelContent data={data} loading={loading} onRefresh={fetchSnapshot} />
    </div>
  );
}

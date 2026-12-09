// components/VideoEmbedPlayer.js - คอมโพเนนต์เล่นคลิปวิดีโอ YouTube, TikTok และ MP4 บน Portal และหน้าจัดการสื่อ
'use client';

import { useMemo } from 'react';
import { PlayCircle, ExternalLink, Video } from 'lucide-react';
import { parseVideoUrl } from '@/lib/video-utils';

export default function VideoEmbedPlayer({
  videoUrl = '',
  title = '',
  duration = '',
  compact = false
}) {
  const info = useMemo(() => parseVideoUrl(videoUrl), [videoUrl]);

  const badgeStyle =
    info.platform === 'youtube'
      ? { background: 'rgba(239, 68, 68, 0.2)', border: '1px solid rgba(239, 68, 68, 0.5)', color: '#fca5a5' }
      : info.platform === 'tiktok'
        ? { background: 'rgba(6, 182, 212, 0.2)', border: '1px solid rgba(6, 182, 212, 0.5)', color: '#67e8f9' }
        : { background: 'rgba(212, 175, 55, 0.2)', border: '1px solid rgba(212, 175, 55, 0.45)', color: 'var(--gold-light)' };

  // 1. YouTube Embed Player
  if (info.platform === 'youtube' && info.embedUrl) {
    return (
      <div style={{
        width: '100%',
        background: '#050a18',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        height: '100%'
      }}>
        <div style={{
          position: 'relative',
          width: '100%',
          paddingTop: info.isVertical && !compact ? '56.25%' : '56.25%',
          background: '#000',
          flex: 1,
          minHeight: compact ? '200px' : '280px'
        }}>
          <iframe
            src={info.embedUrl}
            title={title || 'YouTube Video'}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              border: 'none'
            }}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
        <div style={{
          padding: '8px 14px',
          background: 'rgba(7, 13, 30, 0.95)',
          borderTop: '1px solid var(--border-glass)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
            <span style={{ ...badgeStyle, padding: '2px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 700 }}>
              ▶ {info.label}
            </span>
            {duration && <span style={{ color: 'var(--text-dim)' }}>{duration}</span>}
          </div>
          <a
            href={info.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontSize: '11.5px',
              color: 'var(--cyan-accent)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              textDecoration: 'none'
            }}
          >
            <span>เปิดดูบน YouTube</span>
            <ExternalLink size={12} />
          </a>
        </div>
      </div>
    );
  }

  // 2. TikTok Embed Player (มี Video ID)
  if (info.platform === 'tiktok' && info.embedUrl) {
    return (
      <div style={{
        width: '100%',
        background: 'radial-gradient(circle at center, #0f2027 0%, #050a18 100%)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        height: '100%'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: compact ? '10px' : '14px',
          flex: 1
        }}>
          <div style={{
            width: '100%',
            maxWidth: compact ? '280px' : '325px',
            height: compact ? '420px' : '540px',
            borderRadius: '12px',
            overflow: 'hidden',
            background: '#000',
            border: '1px solid rgba(6, 182, 212, 0.35)',
            boxShadow: '0 10px 30px rgba(0, 0, 0, 0.5)'
          }}>
            <iframe
              src={info.embedUrl}
              title={title || 'TikTok Video'}
              style={{
                width: '100%',
                height: '100%',
                border: 'none'
              }}
              allow="encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              loading="lazy"
            />
          </div>
        </div>
        <div style={{
          padding: '8px 14px',
          background: 'rgba(7, 13, 30, 0.95)',
          borderTop: '1px solid var(--border-glass)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexWrap: 'wrap'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
            <span style={{ ...badgeStyle, padding: '2px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 700 }}>
              ♪ TikTok
            </span>
            {duration && <span style={{ color: 'var(--text-dim)' }}>{duration}</span>}
          </div>
          <a
            href={info.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              fontSize: '11.5px',
              color: 'var(--cyan-accent)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              textDecoration: 'none'
            }}
          >
            <span>เปิดดูบน TikTok</span>
            <ExternalLink size={12} />
          </a>
        </div>
      </div>
    );
  }

  // 3. Direct MP4 / WebM
  if (info.platform === 'mp4' && info.embedUrl) {
    return (
      <div style={{
        width: '100%',
        background: '#000',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        height: '100%'
      }}>
        <video
          src={info.embedUrl}
          controls
          playsInline
          style={{
            width: '100%',
            minHeight: compact ? '200px' : '300px',
            maxHeight: '460px',
            background: '#000',
            display: 'block'
          }}
        />
        <div style={{
          padding: '8px 14px',
          background: 'rgba(7, 13, 30, 0.95)',
          borderTop: '1px solid var(--border-glass)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px'
        }}>
          <span style={{ ...badgeStyle, padding: '2px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 700 }}>
            🎬 {info.label}
          </span>
          {duration && <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{duration}</span>}
        </div>
      </div>
    );
  }

  // 4. Fallback (ลิงก์ย่อ TikTok ที่ยังไม่ resolve หรือลิงก์ภายนอก หรือยังไม่ใส่ลิงก์)
  return (
    <div style={{
      minHeight: compact ? '200px' : '320px',
      height: '100%',
      background: 'radial-gradient(circle at center, #162447 0%, #070d1e 100%)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      textAlign: 'center',
      gap: '10px'
    }}>
      {info.originalUrl ? (
        <a
          href={info.originalUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            width: '68px',
            height: '68px',
            borderRadius: '50%',
            background: 'rgba(212, 175, 55, 0.28)',
            border: '2px solid var(--gold-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 25px rgba(212, 175, 55, 0.35)',
            textDecoration: 'none'
          }}
          title="เปิดดูวิดีโอ"
        >
          <PlayCircle size={38} color="var(--gold-primary)" />
        </a>
      ) : (
        <div style={{
          width: '64px',
          height: '64px',
          borderRadius: '50%',
          background: 'rgba(255, 255, 255, 0.06)',
          border: '1px solid var(--border-glass)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}>
          <Video size={30} color="var(--text-muted)" />
        </div>
      )}

      {info.platform !== 'none' && (
        <span style={{ ...badgeStyle, padding: '3px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700 }}>
          {info.label}
        </span>
      )}

      <div style={{ fontSize: '15.5px', fontWeight: 600, color: '#fff', maxWidth: '92%' }}>
        {title || 'คลิปวิดีโอแนะนำการใช้งานระบบ'}
      </div>

      {duration && (
        <div style={{ fontSize: '12px', color: 'var(--gold-light)' }}>
          ความยาว: {duration} • กรมกำลังพลทหารบก (กสพ.กพ.ทบ.)
        </div>
      )}

      {info.originalUrl && (
        <a
          href={info.originalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-primary btn-sm"
          style={{ marginTop: '6px', gap: '6px', textDecoration: 'none' }}
        >
          <ExternalLink size={14} />
          <span>เปิดรับชมคลิปบน {info.platform === 'tiktok' ? 'TikTok' : info.platform === 'youtube' ? 'YouTube' : 'หน้าต่างใหม่'}</span>
        </a>
      )}
    </div>
  );
}


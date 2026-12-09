// lib/video-utils.js - ตัวแปลงลิงก์วิดีโอ YouTube, TikTok และ MP4 สำหรับฝังเล่นในระบบ

/**
 * แปลง URL วิดีโอจาก YouTube / TikTok / MP4 เป็นข้อมูลสำหรับแสดงผลและฝังเล่น
 * @param {string} rawUrl
 * @returns {{
 *   platform: 'youtube' | 'tiktok' | 'mp4' | 'external' | 'none',
 *   label: string,
 *   videoId: string | null,
 *   embedUrl: string | null,
 *   originalUrl: string,
 *   isVertical: boolean,
 *   isShortLink: boolean
 * }}
 */
export function parseVideoUrl(rawUrl) {
  const originalUrl = String(rawUrl || '').trim();
  if (!originalUrl) {
    return {
      platform: 'none',
      label: 'ยังไม่ได้ระบุลิงก์วิดีโอ',
      videoId: null,
      embedUrl: null,
      originalUrl: '',
      isVertical: false,
      isShortLink: false
    };
  }

  let parsed = null;
  try {
    parsed = new URL(originalUrl);
  } catch {
    return {
      platform: 'external',
      label: 'ลิงก์วิดีโอภายนอก',
      videoId: null,
      embedUrl: null,
      originalUrl,
      isVertical: false,
      isShortLink: false
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const pathname = parsed.pathname || '';

  // 1. YouTube (watch, youtu.be, shorts, live, embed, youtube-nocookie)
  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com' ||
    host === 'youtu.be'
  ) {
    let videoId = null;
    let isVertical = false;

    if (host === 'youtu.be') {
      videoId = pathname.split('/').filter(Boolean)[0] || null;
    } else if (pathname.startsWith('/watch')) {
      videoId = parsed.searchParams.get('v');
    } else if (pathname.startsWith('/shorts/')) {
      videoId = pathname.split('/')[2] || null;
      isVertical = true;
    } else if (pathname.startsWith('/embed/')) {
      videoId = pathname.split('/')[2] || null;
    } else if (pathname.startsWith('/live/')) {
      videoId = pathname.split('/')[2] || null;
    } else if (pathname.startsWith('/v/')) {
      videoId = pathname.split('/')[2] || null;
    }

    if (videoId) {
      const cleanId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
      if (cleanId) {
        return {
          platform: 'youtube',
          label: isVertical ? 'YouTube Shorts' : 'YouTube',
          videoId: cleanId,
          embedUrl: `https://www.youtube-nocookie.com/embed/${cleanId}?rel=0&modestbranding=1`,
          originalUrl,
          isVertical,
          isShortLink: false
        };
      }
    }

    return {
      platform: 'youtube',
      label: 'YouTube',
      videoId: null,
      embedUrl: null,
      originalUrl,
      isVertical: false,
      isShortLink: false
    };
  }

  // 2. TikTok (tiktok.com/@user/video/ID, m.tiktok.com/v/ID, tiktok.com/embed/v2/ID, vt.tiktok.com, vm.tiktok.com)
  if (
    host === 'tiktok.com' ||
    host === 'm.tiktok.com' ||
    host === 'vt.tiktok.com' ||
    host === 'vm.tiktok.com' ||
    host.endsWith('.tiktok.com')
  ) {
    let videoId = null;
    const matchVideo = pathname.match(/\/(?:video|photo|v|embed\/v2|embed)\/(\d+)/i);
    if (matchVideo && matchVideo[1]) {
      videoId = matchVideo[1];
    } else {
      const itemId = parsed.searchParams.get('item_id') || parsed.searchParams.get('share_item_id');
      if (itemId && /^\d+$/.test(itemId)) {
        videoId = itemId;
      }
    }

    if (videoId) {
      return {
        platform: 'tiktok',
        label: 'TikTok',
        videoId,
        embedUrl: `https://www.tiktok.com/embed/v2/${videoId}`,
        originalUrl,
        isVertical: true,
        isShortLink: false
      };
    }

    const isShortLink =
      host === 'vt.tiktok.com' ||
      host === 'vm.tiktok.com' ||
      pathname.startsWith('/t/');

    return {
      platform: 'tiktok',
      label: 'TikTok',
      videoId: null,
      embedUrl: null,
      originalUrl,
      isVertical: true,
      isShortLink
    };
  }

  // 3. Direct MP4 / WebM / OGG video files
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(pathname)) {
    return {
      platform: 'mp4',
      label: 'ไฟล์วิดีโอ (MP4)',
      videoId: null,
      embedUrl: originalUrl,
      originalUrl,
      isVertical: false,
      isShortLink: false
    };
  }

  return {
    platform: 'external',
    label: 'ลิงก์วิดีโอภายนอก',
    videoId: null,
    embedUrl: null,
    originalUrl,
    isVertical: false,
    isShortLink: false
  };
}


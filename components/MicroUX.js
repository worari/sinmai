// components/MicroUX.js
// ชุด Micro-Interactions กลางของระบบ:
// ToggleSwitch, QuantityStepper, PasswordStrengthMeter, InlineValidationHint,
// LoadingButton, SkeletonBox/TableSkeleton/CardGridSkeleton, CopyButton,
// HoldToConfirmButton, UndoToastHost (+ triggerUndoToast), SwipeableItem, PullToRefresh
'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Check, Copy, Minus, Plus, RotateCcw, RefreshCw, AlertCircle, CheckCircle2, X } from 'lucide-react';

// =========================================================================
// 1. ToggleSwitch — สวิตช์เปิด-ปิดพร้อมแอนิเมชันลื่นไหล
// =========================================================================
export function ToggleSwitch({ checked, onChange, label = '', disabled = false, size = 'md' }) {
  const w = size === 'sm' ? 38 : 46;
  const h = size === 'sm' ? 21 : 25;
  const thumb = size === 'sm' ? 15 : 19;

  return (
    <label
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '10px',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        userSelect: 'none'
      }}
    >
      <button
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        disabled={disabled}
        onClick={() => !disabled && onChange?.(!checked)}
        style={{
          width: `${w}px`,
          height: `${h}px`,
          borderRadius: '999px',
          border: checked ? '1px solid rgba(20, 184, 166, 0.8)' : '1px solid rgba(255, 255, 255, 0.22)',
          background: checked
            ? 'linear-gradient(135deg, #14b8a6 0%, #0d9488 100%)'
            : 'rgba(255, 255, 255, 0.1)',
          position: 'relative',
          padding: 0,
          cursor: disabled ? 'not-allowed' : 'pointer',
          transition: 'background 0.2s ease, border-color 0.2s ease',
          flexShrink: 0
        }}
      >
        <span
          style={{
            position: 'absolute',
            top: '2px',
            left: checked ? `${w - thumb - 4}px` : '2px',
            width: `${thumb}px`,
            height: `${thumb}px`,
            borderRadius: '50%',
            background: '#fff',
            boxShadow: '0 1px 4px rgba(0,0,0,0.4)',
            transition: 'left 0.2s cubic-bezier(0.22, 1, 0.36, 1)'
          }}
        />
      </button>
      {label && <span style={{ fontSize: '13px', color: '#e2e8f0', fontWeight: 500 }}>{label}</span>}
    </label>
  );
}

// =========================================================================
// 2. QuantityStepper — ตัวเพิ่ม-ลดจำนวนแบบกดสะดวก (- / +)
// =========================================================================
export function QuantityStepper({ value, onChange, min = 1, max = 20, label = '', unit = '' }) {
  const num = Number(value || min);
  const canDec = num > min;
  const canInc = num < max;

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
      {label && <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>{label}</span>}
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          background: 'rgba(255, 255, 255, 0.05)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '8px',
          overflow: 'hidden'
        }}
      >
        <button
          type="button"
          className="btn"
          disabled={!canDec}
          onClick={() => canDec && onChange?.(num - 1)}
          style={{
            padding: '5px 9px',
            background: 'transparent',
            border: 'none',
            color: canDec ? '#fff' : 'var(--text-dim)',
            cursor: canDec ? 'pointer' : 'not-allowed'
          }}
          aria-label="ลดจำนวน"
        >
          <Minus size={14} />
        </button>
        <span
          key={num}
          className="ux-badge-bump"
          style={{
            minWidth: '34px',
            textAlign: 'center',
            fontWeight: 700,
            fontSize: '13.5px',
            color: 'var(--gold-light)',
            padding: '0 4px'
          }}
        >
          {num}
        </span>
        <button
          type="button"
          className="btn"
          disabled={!canInc}
          onClick={() => canInc && onChange?.(num + 1)}
          style={{
            padding: '5px 9px',
            background: 'transparent',
            border: 'none',
            color: canInc ? '#fff' : 'var(--text-dim)',
            cursor: canInc ? 'pointer' : 'not-allowed'
          }}
          aria-label="เพิ่มจำนวน"
        >
          <Plus size={14} />
        </button>
      </div>
      {unit && <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>{unit}</span>}
    </div>
  );
}

// =========================================================================
// 3. PasswordStrengthMeter — แถบวัดความแข็งแรงรหัสผ่าน 4 ระดับ + Checklist
// =========================================================================
export function PasswordStrengthMeter({ password = '' }) {
  const pwd = String(password || '');
  const hasLen = pwd.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(pwd);
  const hasNumber = /\d/.test(pwd);
  const hasSpecialOrMixed = (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) || /[^a-zA-Z0-9]/.test(pwd);

  let score = 0;
  if (hasLen) score += 1;
  if (hasLetter) score += 1;
  if (hasNumber) score += 1;
  if (hasSpecialOrMixed && pwd.length >= 10) score += 1;

  const levels = [
    { label: 'ยังไม่ระบุ', color: 'rgba(255,255,255,0.14)' },
    { label: 'อ่อนมาก (ไม่ปลอดภัย)', color: '#ef4444' },
    { label: 'พอใช้ (ควรเพิ่มตัวอักษร/ตัวเลข)', color: '#f59e0b' },
    { label: 'ดี (ผ่านเกณฑ์มาตรฐาน)', color: '#14b8a6' },
    { label: 'แข็งแรงมาก (ปลอดภัยสูง)', color: '#10b981' }
  ];
  const current = pwd.length === 0 ? levels[0] : levels[Math.max(1, score)];

  return (
    <div style={{ marginTop: '8px' }}>
      <div style={{ display: 'flex', gap: '5px', marginBottom: '5px' }}>
        {[1, 2, 3, 4].map((lvl) => (
          <div
            key={lvl}
            style={{
              flex: 1,
              height: '5px',
              borderRadius: '999px',
              background: pwd.length > 0 && score >= lvl ? current.color : 'rgba(255,255,255,0.1)',
              transition: 'background 0.25s ease'
            }}
          />
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11.5px', flexWrap: 'wrap', gap: '6px' }}>
        <span style={{ color: pwd.length > 0 ? current.color : 'var(--text-dim)', fontWeight: 600 }}>
          ความแข็งแรงรหัสผ่าน: {current.label}
        </span>
        <span style={{ color: 'var(--text-dim)', fontSize: '11px' }}>
          {hasLen ? '✓' : '○'} 8+ ตัว • {hasLetter ? '✓' : '○'} อังกฤษ • {hasNumber ? '✓' : '○'} ตัวเลข
        </span>
      </div>
    </div>
  );
}

// =========================================================================
// 4. InlineValidationHint — แจ้งผลการตรวจสอบช่องกรอกข้อมูลแบบทันที
// =========================================================================
export function InlineValidationHint({ valid, validText = 'รูปแบบถูกต้อง', invalidText = '', show = false }) {
  if (!show) return null;
  return (
    <div
      className="ux-pop"
      style={{
        marginTop: '4px',
        fontSize: '11.5px',
        display: 'flex',
        alignItems: 'center',
        gap: '5px',
        color: valid ? 'var(--emerald-success)' : '#f87171'
      }}
    >
      {valid ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
      <span>{valid ? validText : invalidText}</span>
    </div>
  );
}

// =========================================================================
// 5. LoadingButton — ปุ่มกดพร้อม Spinner และล็อกการกดซ้ำ
// =========================================================================
export function LoadingButton({
  loading = false,
  loadingText = 'กำลังดำเนินการ...',
  children,
  className = 'btn btn-primary',
  disabled = false,
  ...rest
}) {
  return (
    <button
      {...rest}
      className={className}
      disabled={disabled || loading}
      aria-busy={loading}
    >
      {loading && <span className="ux-spinner" />}
      <span>{loading ? loadingText : children}</span>
    </button>
  );
}

// =========================================================================
// 6. Skeleton Loaders (Box / Table / CardGrid)
// =========================================================================
export function SkeletonBox({ width = '100%', height = '16px', borderRadius = '6px', style = {} }) {
  return (
    <div
      className="ux-skeleton"
      style={{ width, height, borderRadius, ...style }}
      aria-hidden="true"
    />
  );
}

export function TableSkeleton({ rows = 5, cols = 6 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px 0' }} aria-label="กำลังโหลดข้อมูล">
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${cols}, 1fr)`,
            gap: '12px',
            padding: '12px 14px',
            borderRadius: '8px',
            background: 'rgba(255, 255, 255, 0.025)',
            border: '1px solid rgba(255, 255, 255, 0.05)'
          }}
        >
          {Array.from({ length: cols }).map((__, c) => (
            <SkeletonBox key={c} height="14px" width={c === 0 ? '70%' : '90%'} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function CardGridSkeleton({ count = 4 }) {
  return (
    <div className="grid-cols-4" style={{ marginBottom: '24px' }} aria-label="กำลังโหลดสถิติ">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="glass-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <SkeletonBox width="55%" height="13px" />
          <SkeletonBox width="45%" height="30px" />
          <SkeletonBox width="100%" height="10px" />
          <SkeletonBox width="80%" height="10px" />
        </div>
      ))}
    </div>
  );
}

// =========================================================================
// 7. CopyButton — ปุ่มคัดลอกพร้อมแอนิเมชัน "✓ คัดลอกแล้ว"
// =========================================================================
export function CopyButton({ text, label = '', size = 13, title = 'คัดลอก' }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!text) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(String(text));
      } else {
        const ta = document.createElement('textarea');
        ta.value = String(text);
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={copied ? 'คัดลอกเรียบร้อยแล้ว' : title}
      className={copied ? 'ux-pop' : ''}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: label ? '3px 8px' : '3px 6px',
        borderRadius: '6px',
        border: copied ? '1px solid rgba(16, 185, 129, 0.5)' : '1px solid rgba(255, 255, 255, 0.14)',
        background: copied ? 'rgba(16, 185, 129, 0.18)' : 'rgba(255, 255, 255, 0.05)',
        color: copied ? '#6ee7b7' : 'var(--text-muted)',
        fontSize: '11px',
        cursor: 'pointer',
        verticalAlign: 'middle',
        transition: 'all 0.16s ease'
      }}
    >
      {copied ? <Check size={size} /> : <Copy size={size} />}
      {(copied || label) && <span>{copied ? 'คัดลอกแล้ว' : label}</span>}
    </button>
  );
}

// =========================================================================
// 8. HoldToConfirmButton — กดค้างเพื่อยืนยันการลบ/คำสั่งเสี่ยงสูง
// =========================================================================
export function HoldToConfirmButton({
  onConfirm,
  holdMs = 1200,
  label = 'กดค้างเพื่อยืนยันการลบ',
  holdingLabel = 'กำลังยืนยัน... กดค้างไว้',
  loading = false,
  disabled = false,
  className = 'btn btn-danger',
  style = {}
}) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const rafRef = useRef(null);
  const startRef = useRef(0);
  const firedRef = useRef(false);

  const stopHold = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    setProgress(0);
  }, []);

  const startHold = (e) => {
    if (disabled || loading) return;
    if (e.type === 'mousedown' && e.button !== 0) return;
    firedRef.current = false;
    setHolding(true);
    startRef.current = performance.now();

    const tick = (now) => {
      const elapsed = now - startRef.current;
      const pct = Math.min(100, (elapsed / holdMs) * 100);
      setProgress(pct);
      if (pct >= 100) {
        if (!firedRef.current) {
          firedRef.current = true;
          stopHold();
          onConfirm?.();
        }
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  return (
    <button
      type="button"
      className={className}
      disabled={disabled || loading}
      onMouseDown={startHold}
      onMouseUp={stopHold}
      onMouseLeave={stopHold}
      onTouchStart={startHold}
      onTouchEnd={stopHold}
      onTouchCancel={stopHold}
      style={{
        position: 'relative',
        overflow: 'hidden',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        ...style
      }}
    >
      <span
        style={{
          position: 'absolute',
          inset: 0,
          width: `${progress}%`,
          background: 'rgba(255, 255, 255, 0.25)',
          transition: holding ? 'none' : 'width 0.15s ease',
          pointerEvents: 'none'
        }}
      />
      <span style={{ position: 'relative', zIndex: 1, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        {loading && <span className="ux-spinner" />}
        <span>{loading ? 'กำลังดำเนินการ...' : holding ? holdingLabel : label}</span>
      </span>
    </button>
  );
}

// =========================================================================
// 9. UndoToastHost & triggerUndoToast — แถบแจ้งผลพร้อมปุ่มเลิกทำ (Undo)
// =========================================================================
const UNDO_EVENT = 'rta_undo_toast';

export function triggerUndoToast({ message, onUndo = null, undoLabel = 'เลิกทำ (Undo)', durationMs = 5000 }) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(UNDO_EVENT, {
      detail: {
        id: 'ut-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        message,
        onUndo,
        undoLabel,
        durationMs
      }
    })
  );
}

export function UndoToastHost() {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    const onEvent = (e) => {
      const detail = e?.detail;
      if (!detail?.message) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      setToast(detail);
      timerRef.current = setTimeout(() => {
        setToast(null);
      }, detail.durationMs || 5000);
    };
    window.addEventListener(UNDO_EVENT, onEvent);
    return () => {
      window.removeEventListener(UNDO_EVENT, onEvent);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!toast) return null;

  const handleUndo = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const fn = toast.onUndo;
    setToast(null);
    if (typeof fn === 'function') fn();
  };

  return (
    <div
      className="ux-undo-toast"
      style={{
        position: 'fixed',
        bottom: '24px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 2500,
        minWidth: '300px',
        maxWidth: '92vw',
        background: 'rgba(8, 22, 34, 0.96)',
        border: '1px solid rgba(20, 184, 166, 0.5)',
        borderRadius: '12px',
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.6)',
        overflow: 'hidden',
        color: '#fff'
      }}
    >
      <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <span style={{ fontSize: '13.5px', color: '#e2e8f0' }}>{toast.message}</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          {typeof toast.onUndo === 'function' && (
            <button
              type="button"
              onClick={handleUndo}
              className="btn btn-sm"
              style={{
                background: 'rgba(212, 175, 55, 0.2)',
                border: '1px solid var(--gold-primary)',
                color: 'var(--gold-light)',
                padding: '4px 10px',
                fontSize: '12px',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              <RotateCcw size={12} />
              <span>{toast.undoLabel}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setToast(null)}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
            aria-label="ปิด"
          >
            <X size={15} />
          </button>
        </div>
      </div>
      <div
        key={toast.id}
        style={{
          height: '3px',
          background: 'var(--cyan-accent)',
          animation: `ux-countdown ${toast.durationMs || 5000}ms linear forwards`
        }}
      />
    </div>
  );
}

// =========================================================================
// 10. SwipeableItem — ปัดซ้ายบนมือถือเพื่อเปิดปุ่มลัด (Swipe Action)
// =========================================================================
export function SwipeableItem({ children, actions, actionWidth = 140 }) {
  const [offset, setOffset] = useState(0);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const draggingRef = useRef(false);

  const onTouchStart = (e) => {
    const t = e.touches?.[0];
    if (!t) return;
    startXRef.current = t.clientX;
    startYRef.current = t.clientY;
    draggingRef.current = true;
  };

  const onTouchMove = (e) => {
    if (!draggingRef.current) return;
    const t = e.touches?.[0];
    if (!t) return;
    const dx = t.clientX - startXRef.current;
    const dy = t.clientY - startYRef.current;
    if (Math.abs(dy) > Math.abs(dx)) return;
    if (dx < 0) {
      setOffset(Math.max(-actionWidth, dx));
    } else if (offset < 0) {
      setOffset(Math.min(0, -actionWidth + dx));
    }
  };

  const onTouchEnd = () => {
    draggingRef.current = false;
    setOffset((prev) => (prev < -(actionWidth * 0.4) ? -actionWidth : 0));
  };

  return (
    <div style={{ position: 'relative', overflow: 'hidden', borderRadius: '10px' }}>
      <div
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          bottom: 0,
          width: `${actionWidth}px`,
          display: 'flex',
          alignItems: 'stretch',
          justifyContent: 'flex-end',
          gap: '4px',
          padding: '4px',
          background: 'rgba(15, 23, 42, 0.95)'
        }}
      >
        {actions}
      </div>
      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onClick={() => offset !== 0 && setOffset(0)}
        style={{
          position: 'relative',
          zIndex: 1,
          transform: `translateX(${offset}px)`,
          transition: draggingRef.current ? 'none' : 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)'
        }}
      >
        {children}
      </div>
    </div>
  );
}

// =========================================================================
// 11. PullToRefresh — ดึงลงบนมือถือเพื่อรีเฟรชข้อมูลล่าสุด
// =========================================================================
export function PullToRefresh({ onRefresh, children }) {
  const [pullDist, setPullDist] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef(null);
  const THRESHOLD = 68;

  const onTouchStart = (e) => {
    if (typeof window !== 'undefined' && window.scrollY <= 4 && !refreshing) {
      startYRef.current = e.touches?.[0]?.clientY ?? null;
    } else {
      startYRef.current = null;
    }
  };

  const onTouchMove = (e) => {
    if (startYRef.current === null || refreshing) return;
    const currentY = e.touches?.[0]?.clientY;
    if (currentY == null) return;
    const diff = currentY - startYRef.current;
    if (diff > 0 && window.scrollY <= 4) {
      setPullDist(Math.min(100, diff * 0.55));
    }
  };

  const onTouchEnd = async () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    if (pullDist >= THRESHOLD && typeof onRefresh === 'function') {
      setRefreshing(true);
      setPullDist(48);
      try {
        await onRefresh();
      } finally {
        setTimeout(() => {
          setRefreshing(false);
          setPullDist(0);
        }, 300);
      }
    } else {
      setPullDist(0);
    }
  };

  return (
    <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
      {(pullDist > 6 || refreshing) && (
        <div
          style={{
            height: `${pullDist}px`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            color: 'var(--cyan-accent)',
            fontSize: '12.5px',
            fontWeight: 600,
            overflow: 'hidden',
            transition: refreshing ? 'height 0.2s ease' : 'none'
          }}
        >
          <RefreshCw
            size={16}
            style={{
              animation: refreshing ? 'ux-spin 0.7s linear infinite' : 'none',
              transform: refreshing ? 'none' : `rotate(${pullDist * 3}deg)`
            }}
          />
          <span>{refreshing ? 'กำลังรีเฟรชข้อมูลล่าสุด...' : pullDist >= THRESHOLD ? 'ปล่อยเพื่อรีเฟรช' : 'ดึงลงเพื่อรีเฟรช'}</span>
        </div>
      )}
      {children}
    </div>
  );
}


// app/dashboard/page.js
'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
// xlsx ถูกโหลดแบบ dynamic import เฉพาะตอนกดปุ่มส่งออก Excel เพื่อลดขนาด JS Bundle หน้าแรก
import { getSocketClient } from '@/lib/socket-client';
import { 
  Users, 
  HeartCrack, 
  Accessibility, 
  Coins, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  FileText, 
  ArrowUpRight, 
  ShieldAlert,
  Flame,
  Activity,
  Send,
  Stethoscope,
  Car,
  ShieldCheck,
  XCircle,
  CreditCard,
  Filter,
  Layers,
  Sparkles,
  TrendingUp,
  Inbox,
  Shield,
  FileCheck,
  X,
  Search,
  Download,
  ChevronRight,
  Check,
  RotateCcw
} from 'lucide-react';
import { formatThaiDate, getFiscalYear } from '@/lib/thai-utils';
import { CLAIM_STATUS } from '@/lib/constants';
import PaginationBar from '@/components/PaginationBar';
import { CardGridSkeleton, PullToRefresh } from '@/components/MicroUX';

const DASHBOARD_CARD_STYLE = {
  padding: '24px',
  minHeight: '385px',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between'
};

const CLAIMS_PER_PAGE = 5;
const WORKFLOW_CLAIMS_PER_PAGE = 10;
const STATS_PREVIEW_LIMIT = 5;

const WORKFLOW_STAGES = [
  {
    key: 'ALL_SUBMITTED',
    title: 'เสนอขอรับสินไหม',
    stepBadge: 'ขั้นตอนที่ 1',
    badgeClass: 'badge-blue',
    accentColor: '#3b82f6',
    titleColor: '#93c5fd',
    subTextColor: '#bfdbfe',
    numberColor: '#fff',
    bgGradient: 'linear-gradient(135deg, rgba(59, 130, 246, 0.14) 0%, rgba(30, 58, 138, 0.08) 100%)',
    borderColor: 'rgba(59, 130, 246, 0.35)',
    activeBorder: '#60a5fa',
    activeShadow: '0 0 0 2px rgba(59, 130, 246, 0.45), 0 12px 28px rgba(59, 130, 246, 0.22)',
    footerNote: 'ยื่นเสนอโดยหน่วยต้นสังกัดทั่วประเทศ',
    statKey: 'totalClaims',
    matcher: (c) => c.status !== 'DRAFT',
    subFilters: [
      { key: 'ALL', label: 'ทั้งหมด' },
      { key: 'SUBMITTED', label: 'รอ กสพ. รับเรื่อง', matcher: (c) => c.status === 'SUBMITTED' },
      { key: 'UNDER_REVIEW', label: 'กสพ. ตรวจเอกสาร', matcher: (c) => c.status === 'UNDER_REVIEW' },
      { key: 'PENDING_APPROVAL', label: 'รอ จก.กพ.ทบ. อนุมัติ', matcher: (c) => c.status === 'PENDING_APPROVAL' },
      { key: 'APPROVED_INS', label: 'อนุมัติแล้ว/รอ บ.ประกันโอน', matcher: (c) => ['APPROVED', 'INSURANCE_PROCESSING', 'DOC_REQUESTED'].includes(c.status) },
      { key: 'PAID_GROUP', label: 'จ่ายโอนเงินแล้ว', matcher: (c) => c.status === 'PAID' || c.status === 'SK_NOTIFIED' },
      { key: 'REJECTED_BY_KSP', label: 'ตีกลับแก้ไข', matcher: (c) => c.status === 'REJECTED_BY_KSP' }
    ]
  },
  {
    key: 'IN_PROGRESS',
    title: 'กำลังดำเนินการ',
    stepBadge: 'ขั้นตอนที่ 2-4',
    badgeClass: 'badge-amber',
    accentColor: '#f59e0b',
    titleColor: '#fcd34d',
    subTextColor: '#fde68a',
    numberColor: '#fff',
    bgGradient: 'linear-gradient(135deg, rgba(245, 158, 11, 0.14) 0%, rgba(180, 83, 9, 0.08) 100%)',
    borderColor: 'rgba(245, 158, 11, 0.35)',
    activeBorder: '#fbbf24',
    activeShadow: '0 0 0 2px rgba(245, 158, 11, 0.45), 0 12px 28px rgba(245, 158, 11, 0.22)',
    footerNote: 'อยู่ระหว่างตรวจหลักฐาน 12 รายการและดำเนินการ',
    statKey: 'inProgressCount',
    matcher: (c) => ['SUBMITTED', 'UNDER_REVIEW', 'PENDING_APPROVAL', 'APPROVED', 'INSURANCE_PROCESSING', 'DOC_REQUESTED'].includes(c.status),
    subFilters: [
      { key: 'ALL', label: 'ทั้งหมด' },
      { key: 'SUBMITTED', label: '1. เสนอเรื่องใหม่', matcher: (c) => c.status === 'SUBMITTED' },
      { key: 'UNDER_REVIEW', label: '2. กสพ. ตรวจเอกสาร', matcher: (c) => c.status === 'UNDER_REVIEW' },
      { key: 'PENDING_APPROVAL', label: '3. รอ จก.กพ.ทบ. อนุมัติ', matcher: (c) => c.status === 'PENDING_APPROVAL' },
      { key: 'APPROVED_INS', label: '4. อนุมัติ/บ.ประกันภัยดำเนินการ', matcher: (c) => ['APPROVED', 'INSURANCE_PROCESSING', 'DOC_REQUESTED'].includes(c.status) }
    ]
  },
  {
    key: 'COMMANDER_APPROVED',
    title: 'อนุมัติ จก.กพ.ทบ.',
    stepBadge: 'ขั้นตอนที่ 3',
    badgeClass: 'badge-purple',
    accentColor: '#a855f7',
    titleColor: '#d8b4fe',
    subTextColor: '#e9d5ff',
    numberColor: '#fff',
    bgGradient: 'linear-gradient(135deg, rgba(168, 85, 247, 0.14) 0%, rgba(107, 33, 168, 0.08) 100%)',
    borderColor: 'rgba(168, 85, 247, 0.35)',
    activeBorder: '#c084fc',
    activeShadow: '0 0 0 2px rgba(168, 85, 247, 0.45), 0 12px 28px rgba(168, 85, 247, 0.22)',
    footerNote: 'แนบเอกสารตัวเรื่องส่งให้ บ.ประกันภัย แล้ว',
    statKey: 'commanderApprovedCount',
    matcher: (c) => ['APPROVED', 'INSURANCE_PROCESSING', 'PAID', 'SK_NOTIFIED'].includes(c.status),
    subFilters: [
      { key: 'ALL', label: 'ทั้งหมด' },
      { key: 'AWAITING_PAY', label: 'รอ บ.ประกันภัยโอนเงิน', matcher: (c) => c.status === 'APPROVED' || c.status === 'INSURANCE_PROCESSING' },
      { key: 'PAID_GROUP', label: 'จ่ายโอนเงินแล้ว', matcher: (c) => c.status === 'PAID' || c.status === 'SK_NOTIFIED' }
    ]
  },
  {
    key: 'PAID',
    title: 'จ่ายโอนเงินแล้ว',
    stepBadge: 'ขั้นตอนที่ 4-5',
    badgeClass: 'badge-emerald',
    accentColor: '#10b981',
    titleColor: '#6ee7b7',
    subTextColor: '#a7f3d0',
    numberColor: '#34d399',
    bgGradient: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, rgba(4, 120, 87, 0.08) 100%)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
    activeBorder: '#34d399',
    activeShadow: '0 0 0 2px rgba(16, 185, 129, 0.45), 0 12px 28px rgba(16, 185, 129, 0.22)',
    footerNote: 'โอนเข้าบัญชีทายาทพร้อมหลักฐาน e-Slip',
    statKey: 'paidClaimsCount',
    matcher: (c) => c.status === 'PAID' || c.status === 'SK_NOTIFIED',
    subFilters: [
      { key: 'ALL', label: 'ทั้งหมด' },
      { key: 'PAID', label: 'โอนเงินสินไหมแล้ว', matcher: (c) => c.status === 'PAID' },
      { key: 'SK_NOTIFIED', label: 'สก.ทบ. รับทราบยอด (เสร็จสมบูรณ์)', matcher: (c) => c.status === 'SK_NOTIFIED' }
    ]
  },
  {
    key: 'REJECTED',
    title: 'ไม่อนุมัติ / ส่งกลับแก้ไข',
    stepBadge: 'ตีกลับ',
    badgeClass: 'badge-red',
    accentColor: '#ef4444',
    titleColor: '#fca5a5',
    subTextColor: '#fecaca',
    numberColor: '#f87171',
    bgGradient: 'linear-gradient(135deg, rgba(239, 68, 68, 0.14) 0%, rgba(185, 28, 28, 0.08) 100%)',
    borderColor: 'rgba(239, 68, 68, 0.35)',
    activeBorder: '#f87171',
    activeShadow: '0 0 0 2px rgba(239, 68, 68, 0.45), 0 12px 28px rgba(239, 68, 68, 0.22)',
    footerNote: 'รอหน่วยต้นสังกัดปรับปรุงเอกสารส่งใหม่',
    statKey: 'rejectedClaimsCount',
    matcher: (c) => c.status === 'REJECTED_BY_KSP',
    subFilters: []
  }
];

const renderWorkflowStatusBadge = (status) => {
  const info = CLAIM_STATUS[status];
  if (!info) {
    return <span className="badge badge-slate">{status || '-'}</span>;
  }
  return <span className={`badge badge-${info.badge}`}>{info.label}</span>;
};

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [recentClaims, setRecentClaims] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);
  const [selectedFiscalYear, setSelectedFiscalYear] = useState('LATEST');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [dateMode, setDateMode] = useState('report'); // 'report' | 'paid' | 'activity'
  const [claimsPage, setClaimsPage] = useState(1);
  const [statModalType, setStatModalType] = useState(null); // null | 'cause' | 'personnel'
  const [statModalSearch, setStatModalSearch] = useState('');

  // สถานะสำหรับ Interactive Drill-Down ของแผง Workflow Lifecycle Statuses
  const [selectedWorkflowKey, setSelectedWorkflowKey] = useState(null);
  const [workflowSubStatus, setWorkflowSubStatus] = useState('ALL');
  const [workflowSearch, setWorkflowSearch] = useState('');
  const [workflowPage, setWorkflowPage] = useState(1);

  const selectedFiscalYearRef = useRef('LATEST');
  const startDateRef = useRef('');
  const endDateRef = useRef('');
  const dateModeRef = useRef('report');
  const workflowPanelRef = useRef(null);

  useEffect(() => {
    selectedFiscalYearRef.current = selectedFiscalYear;
  }, [selectedFiscalYear]);

  useEffect(() => {
    startDateRef.current = startDate;
  }, [startDate]);

  useEffect(() => {
    endDateRef.current = endDate;
  }, [endDate]);

  useEffect(() => {
    dateModeRef.current = dateMode;
  }, [dateMode]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setStatModalType(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    let user = null;
    const saved = localStorage.getItem('rta_user');
    if (saved) {
      try { 
        user = JSON.parse(saved);
        setCurrentUser(user); 
      } catch (e) {}
    }

    loadDashboardData(user, selectedFiscalYearRef.current);

    const handleAuth = () => {
      let u = null;
      const s = localStorage.getItem('rta_user');
      if (s) {
        try { u = JSON.parse(s); } catch (e) {}
      }
      setCurrentUser(u);
      loadDashboardData(u, selectedFiscalYearRef.current);
    };
    window.addEventListener('rta_auth_change', handleAuth);

    // เชื่อมต่อ Socket.io (Singleton) สำหรับ Live Dashboard
    const socket = getSocketClient();

    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);
    const onStatsUpdated = async (newStats) => {
      const savedUserStr = typeof window !== 'undefined' ? localStorage.getItem('rta_user') : null;
      let u = null;
      try { u = savedUserStr ? JSON.parse(savedUserStr) : null; } catch (e) {}
      if (!u?.id) return;
      const fy = selectedFiscalYearRef.current;
      const sd = startDateRef.current;
      const ed = endDateRef.current;
      const dm = dateModeRef.current;
      const params = new URLSearchParams();
      if (fy && fy !== 'LATEST') params.set('fiscalYear', String(fy));
      if (sd) params.set('startDate', sd);
      if (ed) params.set('endDate', ed);
      if (sd || ed) params.set('dateMode', dm || 'report');
      const targetUrl = `/api/stats${params.toString() ? `?${params.toString()}` : ''}`;
      try {
        const res = await fetch(targetUrl, { cache: 'no-store', credentials: 'include' }).then((r) => r.json());
        if (res.success && res.stats) {
          setStats(res.stats);
        } else if (newStats) {
          setStats(newStats);
        }
      } catch (e) {
        if (newStats) setStats(newStats);
      }
      setLastEvent('อัปเดตสถิติสดล่าสุด ' + new Date().toLocaleTimeString('th-TH'));
    };
    const onClaimCreated = (claim) => {
      setRecentClaims((prev) => [claim, ...prev.filter((c) => c.id !== claim.id)]);
      setClaimsPage(1);
      setWorkflowPage(1);
      setLastEvent(`มีเรื่องเสนอใหม่: ${claim.trackingCode}`);
    };
    const onClaimUpdated = ({ id, claim }) => {
      setRecentClaims((prev) => prev.map((c) => (c.id === id ? claim : c)));
      setLastEvent(`อัปเดตสถานะคำร้อง ${claim.trackingCode}`);
    };
    const onClaimDeleted = ({ id }) => {
      setRecentClaims((prev) => prev.filter((c) => c.id !== id));
      setLastEvent('อัปเดตรายการคำร้องล่าสุด');
    };

    if (socket) {
      setSocketConnected(Boolean(socket.connected));
      socket.on('connect', onConnect);
      socket.on('disconnect', onDisconnect);
      socket.on('stats_updated', onStatsUpdated);
      socket.on('claim_created', onClaimCreated);
      socket.on('claim_updated', onClaimUpdated);
      socket.on('claim_deleted', onClaimDeleted);
    }

    return () => {
      window.removeEventListener('rta_auth_change', handleAuth);
      if (socket) {
        socket.off('connect', onConnect);
        socket.off('disconnect', onDisconnect);
        socket.off('stats_updated', onStatsUpdated);
        socket.off('claim_created', onClaimCreated);
        socket.off('claim_updated', onClaimUpdated);
        socket.off('claim_deleted', onClaimDeleted);
      }
    };
  }, []);

  const loadDashboardData = async (
    user = currentUser,
    fy = selectedFiscalYear,
    sd = startDate,
    ed = endDate,
    skipClaimsFetch = false,
    dm = dateMode
  ) => {
    try {
      let activeUser = user;
      if (!activeUser && typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem('rta_user');
          if (raw) activeUser = JSON.parse(raw);
        } catch (e) {}
      }
      // หากยังไม่ได้เข้าสู่ระบบ ไม่ต้องยิง /api/stats และ /api/claims เพื่อป้องกัน 401 Unauthorized
      if (!activeUser?.id) return;

      const statsParams = new URLSearchParams();
      if (fy && fy !== 'LATEST') statsParams.set('fiscalYear', String(fy));
      if (sd) statsParams.set('startDate', sd);
      if (ed) statsParams.set('endDate', ed);
      if (sd || ed) statsParams.set('dateMode', dm || 'report');
      const statsUrl = `/api/stats${statsParams.toString() ? `?${statsParams.toString()}` : ''}`;

      if (skipClaimsFetch) {
        const resStats = await fetch(statsUrl, { cache: 'no-store', credentials: 'include' }).then((r) => r.json());
        if (resStats.success && resStats.stats) {
          setStats(resStats.stats);
          if (fy === 'LATEST' && resStats.stats.availableFiscalYears?.length > 0) {
            const latestYr = String(resStats.stats.activeFiscalYear || resStats.stats.availableFiscalYears[0]);
            setSelectedFiscalYear(latestYr);
            selectedFiscalYearRef.current = latestYr;
          }
        }
        return;
      }

      const [resStats, resClaims] = await Promise.all([
        fetch(statsUrl, { cache: 'no-store', credentials: 'include' }).then((r) => r.json()),
        fetch('/api/claims', { cache: 'no-store', credentials: 'include' }).then((r) => r.json())
      ]);

      if (resStats.success && resStats.stats) {
        setStats(resStats.stats);
        if (fy === 'LATEST' && resStats.stats.availableFiscalYears?.length > 0) {
          const latestYr = String(resStats.stats.activeFiscalYear || resStats.stats.availableFiscalYears[0]);
          setSelectedFiscalYear(latestYr);
          selectedFiscalYearRef.current = latestYr;
        }
      }
      if (resClaims.success) {
        setRecentClaims(resClaims.claims || []);
        setClaimsPage(1);
        setWorkflowPage(1);
      }
    } catch (e) {
      console.error('Error fetching dashboard', e);
    }
  };

  const handleFiscalYearChange = (fy) => {
    setSelectedFiscalYear(fy);
    setStartDate('');
    setEndDate('');
    startDateRef.current = '';
    endDateRef.current = '';
    setWorkflowPage(1);
    setClaimsPage(1);
    loadDashboardData(currentUser, fy, '', '', true);
  };

  const handleDateRangeChange = (nextStart, nextEnd, nextMode = dateMode) => {
    setStartDate(nextStart);
    setEndDate(nextEnd);
    setDateMode(nextMode);
    startDateRef.current = nextStart;
    endDateRef.current = nextEnd;
    dateModeRef.current = nextMode;
    setWorkflowPage(1);
    setClaimsPage(1);
    loadDashboardData(currentUser, selectedFiscalYear, nextStart, nextEnd, true, nextMode);
  };

  const handleClearDateRange = () => {
    setStartDate('');
    setEndDate('');
    startDateRef.current = '';
    endDateRef.current = '';
    setWorkflowPage(1);
    setClaimsPage(1);
    loadDashboardData(currentUser, selectedFiscalYear, '', '', true);
  };

  const handleSelectWorkflowCard = (stageKey) => {
    if (selectedWorkflowKey === stageKey) {
      setSelectedWorkflowKey(null);
      setWorkflowSubStatus('ALL');
      setWorkflowSearch('');
      setWorkflowPage(1);
      setClaimsPage(1);
      return;
    }
    setSelectedWorkflowKey(stageKey);
    setWorkflowSubStatus('ALL');
    setWorkflowSearch('');
    setWorkflowPage(1);
    setClaimsPage(1);
    setTimeout(() => {
      workflowPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const availableYears = stats?.availableFiscalYears || [2570, 2569, 2568, 2567];
  const effectiveFiscalYear = selectedFiscalYear === 'LATEST'
    ? (stats?.activeFiscalYear || availableYears[0])
    : Number(selectedFiscalYear);
  const isDateRangeActive = Boolean(startDate || endDate);
  const activePeriodLabel = isDateRangeActive
    ? `ช่วงวันที่ ${startDate ? formatThaiDate(startDate, true) : '...'} - ${endDate ? formatThaiDate(endDate, true) : '...'}`
    : `ปีงบประมาณ ${effectiveFiscalYear}`;
  const activePeriodFileTag = isDateRangeActive
    ? `ช่วงวันที่_${startDate || 'start'}_ถึง_${endDate || 'end'}`
    : `ปีงบ_${effectiveFiscalYear}`;

  // กรองรายการคำร้องตามช่วงวันที่ (หากระบุ) หรือตามปีงบประมาณล่าสุดที่เลือก และไม่นับ DRAFT
  const fiscalScopedClaims = useMemo(() => {
    const toDateKey = (raw) => {
      if (!raw) return '';
      if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
        return raw.trim();
      }
      if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(raw)) {
        const d = new Date(raw);
        if (!isNaN(d.getTime())) {
          const bkk = new Date(d.getTime() + 7 * 60 * 60 * 1000);
          return bkk.toISOString().slice(0, 10);
        }
        return raw.slice(0, 10);
      }
      const d = new Date(raw);
      if (isNaN(d.getTime())) return '';
      const bkk = new Date(d.getTime() + 7 * 60 * 60 * 1000);
      return bkk.toISOString().slice(0, 10);
    };

    const isKeyInRange = (dk) => {
      if (!dk) return false;
      if (startDate && dk < startDate) return false;
      if (endDate && dk > endDate) return false;
      return true;
    };

    const getPaidDateKeys = (c) => {
      const keys = [];
      const add = (val) => {
        const k = toDateKey(val);
        if (k) keys.push(k);
      };
      add(c.transferDetails?.transferDate);
      add(c.paymentDetails?.transferDate);
      if (Array.isArray(c.paymentDetails?.transfers)) {
        c.paymentDetails.transfers.forEach((t) => add(t?.transferDate));
      }
      add(c.paidAt);
      return keys;
    };

    return recentClaims.filter((c) => {
      if (c.status === 'DRAFT') return false;
      if (startDate || endDate) {
        if (dateMode === 'report') {
          return isKeyInRange(toDateKey(c.reportDate || c.createdAt));
        }
        if (dateMode === 'paid') {
          const isPaidClaim = c.status === 'PAID' || c.status === 'SK_NOTIFIED';
          if (!isPaidClaim) return false;
          return getPaidDateKeys(c).some(isKeyInRange);
        }
        if (isKeyInRange(toDateKey(c.reportDate || c.createdAt))) return true;
        if (isKeyInRange(toDateKey(c.approvalDocument?.approvedDate))) return true;
        if (getPaidDateKeys(c).some(isKeyInRange)) return true;
        return false;
      }
      return getFiscalYear(c.reportDate || c.createdAt) === Number(effectiveFiscalYear);
    });
  }, [recentClaims, effectiveFiscalYear, startDate, endDate, dateMode]);

  // รายการคำร้องที่โอนเงินจริงในช่วงวันที่ที่เลือก (ยึดวันที่โอนเงิน transferDate / paidAt เพื่อเชื่อมโยงขั้นตอนที่ 4 กับ Dashboard)
  const paidInRangeClaims = useMemo(() => {
    if (!startDate && !endDate) return [];
    const toDateKey = (raw) => {
      if (!raw) return '';
      if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return raw.trim();
      if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(raw)) {
        const d = new Date(raw);
        if (!isNaN(d.getTime())) {
          const bkk = new Date(d.getTime() + 7 * 60 * 60 * 1000);
          return bkk.toISOString().slice(0, 10);
        }
        return raw.slice(0, 10);
      }
      const d = new Date(raw);
      if (isNaN(d.getTime())) return '';
      const bkk = new Date(d.getTime() + 7 * 60 * 60 * 1000);
      return bkk.toISOString().slice(0, 10);
    };
    const isKeyInRange = (dk) => {
      if (!dk) return false;
      if (startDate && dk < startDate) return false;
      if (endDate && dk > endDate) return false;
      return true;
    };
    return recentClaims.filter((c) => {
      if (c.status !== 'PAID' && c.status !== 'SK_NOTIFIED') return false;
      const keys = [];
      const add = (val) => { const k = toDateKey(val); if (k) keys.push(k); };
      add(c.transferDetails?.transferDate);
      add(c.paymentDetails?.transferDate);
      if (Array.isArray(c.paymentDetails?.transfers)) {
        c.paymentDetails.transfers.forEach((t) => add(t?.transferDate));
      }
      add(c.paidAt);
      return keys.some(isKeyInRange);
    });
  }, [recentClaims, startDate, endDate]);

  // ข้อมูล Workflow Stage ที่ถูกคลิกเลือก
  const activeWorkflowStage = useMemo(
    () => WORKFLOW_STAGES.find((s) => s.key === selectedWorkflowKey) || null,
    [selectedWorkflowKey]
  );

  // รายการคำร้องทั้งหมดใน Workflow Stage ที่เลือก
  const workflowStageClaims = useMemo(() => {
    if (!activeWorkflowStage) return [];
    if (activeWorkflowStage.key === 'PAID' && isDateRangeActive && dateMode === 'report') {
      return paidInRangeClaims;
    }
    return fiscalScopedClaims.filter((c) => activeWorkflowStage.matcher(c));
  }, [fiscalScopedClaims, paidInRangeClaims, activeWorkflowStage, isDateRangeActive, dateMode]);

  // กรองเพิ่มเติมด้วย Sub-status และคำค้นหาภายในแผง Workflow
  const filteredWorkflowClaims = useMemo(() => {
    if (!activeWorkflowStage) return [];
    let list = workflowStageClaims;

    if (workflowSubStatus && workflowSubStatus !== 'ALL') {
      const subDef = activeWorkflowStage.subFilters.find((sf) => sf.key === workflowSubStatus);
      if (subDef?.matcher) {
        list = list.filter((c) => subDef.matcher(c));
      }
    }

    const q = workflowSearch.trim().toLowerCase();
    if (q) {
      list = list.filter((c) => {
        const fullName = `${c.casualtyRank || ''} ${c.casualtyFirstName || ''} ${c.casualtyLastName || ''}`.toLowerCase();
        const cause = `${c.causeOfLoss || ''} ${c.lossSpecificCause || ''} ${c.deathCertificateCause || ''} ${c.disabledOrganDetail || ''}`.toLowerCase();
        const statusLabel = (CLAIM_STATUS[c.status]?.label || c.status || '').toLowerCase();
        return (
          (c.trackingCode || '').toLowerCase().includes(q) ||
          fullName.includes(q) ||
          (c.unitName || '').toLowerCase().includes(q) ||
          (c.personnelType || '').toLowerCase().includes(q) ||
          cause.includes(q) ||
          statusLabel.includes(q)
        );
      });
    }

    return list;
  }, [activeWorkflowStage, workflowStageClaims, workflowSubStatus, workflowSearch]);

  const workflowTotalPages = Math.max(1, Math.ceil(filteredWorkflowClaims.length / WORKFLOW_CLAIMS_PER_PAGE));
  const safeWorkflowPage = Math.min(Math.max(1, workflowPage), workflowTotalPages);
  const paginatedWorkflowClaims = filteredWorkflowClaims.slice(
    (safeWorkflowPage - 1) * WORKFLOW_CLAIMS_PER_PAGE,
    safeWorkflowPage * WORKFLOW_CLAIMS_PER_PAGE
  );

  const workflowTotalAmount = useMemo(() => {
    return filteredWorkflowClaims.reduce(
      (sum, c) => sum + Number(c.compensationAmount || (c.claimType === 'HIGH_RISK' ? 300000 : 60000)),
      0
    );
  }, [filteredWorkflowClaims]);

  const handleExportWorkflowExcel = async () => {
    if (!activeWorkflowStage || filteredWorkflowClaims.length === 0) return;
    try {
      const XLSX = await import('xlsx');
      const headers = [
        'ลำดับ',
        'เลขที่คำร้อง',
        'วันที่รายงาน',
        'หน่วยเสนอเรื่อง',
        'ยศ-ชื่อ-สกุล ผู้สูญเสีย',
        'ประเภทการสูญเสีย',
        'ประเภทกำลังพล',
        'สาเหตุการสูญเสีย',
        'ประเภทสินไหม',
        'วงเงินสินไหม (บาท)',
        'สถานะ Workflow'
      ];
      const rows = filteredWorkflowClaims.map((c, idx) => {
        const amount = Number(c.compensationAmount || (c.claimType === 'HIGH_RISK' ? 300000 : 60000));
        return [
          idx + 1,
          c.trackingCode || '-',
          formatThaiDate(c.reportDate || c.createdAt, true),
          c.unitName || '-',
          `${c.casualtyRank || ''} ${c.casualtyFirstName || ''} ${c.casualtyLastName || ''}`.trim(),
          c.lossType === 'DECEASED' ? 'เสียชีวิต' : 'พิการทุพพลภาพ',
          c.personnelType || '-',
          c.causeOfLoss || c.lossSpecificCause || '-',
          c.claimType === 'HIGH_RISK' ? 'ปฏิบัติหน้าที่สำคัญ/เสี่ยงภัย' : 'ยามปกติ',
          amount,
          CLAIM_STATUS[c.status]?.label || c.status || '-'
        ];
      });

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      ws['!cols'] = [
        { wch: 8 },
        { wch: 22 },
        { wch: 15 },
        { wch: 28 },
        { wch: 28 },
        { wch: 16 },
        { wch: 22 },
        { wch: 36 },
        { wch: 24 },
        { wch: 18 },
        { wch: 34 }
      ];
      XLSX.utils.book_append_sheet(wb, ws, 'รายการตาม Workflow');
      const fyTag = activePeriodFileTag;
      XLSX.writeFile(wb, `รายการคำร้อง_${activeWorkflowStage.title.replace(/[\\/:*?"<>|\s]+/g, '_')}_${fyTag}.xlsx`);
    } catch (err) {
      console.error('Export workflow Excel error:', err);
    }
  };

  // เตรียมข้อมูลสถิติแบบเรียงลำดับจากมากไปน้อย สำหรับการ์ดความสูงเท่ากันและ Popup Modal
  const causeEntries = Object.entries(stats?.causeStats || {}).sort((a, b) => b[1] - a[1]);
  const personnelEntries = Object.entries(stats?.personnelStats || {}).sort((a, b) => b[1] - a[1]);
  const totalStatsDenominator = stats?.totalClaims || 1;

  // คำนวณ Pagination สำหรับตารางคำร้องเสนอล่าสุด & SLA 30 วัน (แสดงหน้าละ 5 แถว และซิงค์กับปีงบประมาณ + สถานะ Workflow ที่เลือก)
  const tableSourceClaims = activeWorkflowStage ? workflowStageClaims : fiscalScopedClaims;
  const totalClaimsCount = tableSourceClaims.length;
  const totalClaimsPages = Math.max(1, Math.ceil(totalClaimsCount / CLAIMS_PER_PAGE));
  const safeClaimsPage = Math.min(Math.max(1, claimsPage), totalClaimsPages);
  const paginatedClaims = tableSourceClaims.slice(
    (safeClaimsPage - 1) * CLAIMS_PER_PAGE,
    safeClaimsPage * CLAIMS_PER_PAGE
  );

  // เตรียมข้อมูลสำหรับ Popup Modal
  const modalEntries = statModalType === 'cause' ? causeEntries : statModalType === 'personnel' ? personnelEntries : [];
  const filteredModalEntries = statModalSearch.trim()
    ? modalEntries.filter(([label]) => label.toLowerCase().includes(statModalSearch.trim().toLowerCase()))
    : modalEntries;

  // ฟังก์ชันช่วยแสดงผล Card สถิติที่มีความสูงเท่ากับการ์ดสิทธิสินไหม พร้อมปุ่ม "อ่านต่อ" เปิด Popup Modal
  const renderBreakdownCard = ({ type, title, subtitle, icon, entries, emptyText, countColor, barGradient }) => {
    const previewEntries = entries.slice(0, STATS_PREVIEW_LIMIT);
    const remainingCount = Math.max(0, entries.length - STATS_PREVIEW_LIMIT);

    return (
      <div className="glass-panel" style={DASHBOARD_CARD_STYLE}>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
            <h2 style={{ fontSize: '17px', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
              {icon}
              <span>{title}</span>
            </h2>
            <span style={{ fontSize: '12px', color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>{subtitle}</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, justifyContent: previewEntries.length > 0 ? 'flex-start' : 'center' }}>
            {previewEntries.length > 0 ? (
              previewEntries.map(([label, count]) => {
                const percent = Math.round((count / totalStatsDenominator) * 100);
                return (
                  <div key={label}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', fontSize: '13.5px', marginBottom: '5px' }}>
                      <span
                        title={label}
                        style={{
                          color: 'var(--text-main)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          maxWidth: '70%'
                        }}
                      >
                        {label}
                      </span>
                      <span style={{ fontWeight: 600, color: countColor, whiteSpace: 'nowrap' }}>
                        {count} เรื่อง ({percent}%)
                      </span>
                    </div>
                    <div style={{ width: '100%', height: '8px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                      <div style={{ width: `${percent}%`, height: '100%', background: barGradient, borderRadius: '4px' }}></div>
                    </div>
                  </div>
                );
              })
            ) : (
              <p style={{ color: 'var(--text-dim)', textAlign: 'center', padding: '20px 0' }}>{emptyText}</p>
            )}
          </div>
        </div>

        {/* Footer พร้อมลิงก์ "อ่านต่อ" เพื่อเปิด Popup Modal ดูรายละเอียดทั้งหมด */}
        <div style={{
          marginTop: '14px',
          paddingTop: '12px',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
          fontSize: '12.5px'
        }}>
          <span style={{ color: 'var(--text-dim)' }}>
            {remainingCount > 0
              ? `แสดง ${STATS_PREVIEW_LIMIT} อันดับแรก (มีเพิ่มเติมอีก ${remainingCount} รายการ)`
              : `แสดงครบทั้ง ${entries.length} รายการ`}
          </span>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setStatModalSearch('');
                setStatModalType(type);
              }}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--gold-primary)',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: 0,
                textDecoration: 'underline'
              }}
            >
              <span>{remainingCount > 0 ? `อ่านต่อ (+${remainingCount} รายการที่เหลือ)` : 'อ่านต่อ / ดูรายละเอียดทั้งหมด'}</span>
              <ArrowUpRight size={14} />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <PullToRefresh onRefresh={() => loadDashboardData(currentUser, selectedFiscalYear, startDate, endDate)}>
    <div className="container" style={{ paddingTop: '28px', paddingBottom: '40px' }}>
      
      {/* Top Banner & Real-time Status */}
      <div className="glass-panel" style={{
        padding: '24px 28px',
        marginBottom: '24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
        borderLeft: '4px solid var(--gold-primary)'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '23px', margin: 0, fontWeight: 700 }}>
              ศูนย์บริหารจัดการสิทธิเงินค่าสินไหมทดแทนกำลังพล ทบ.
            </h1>
            <span className="badge badge-emerald" style={{ fontSize: '11px' }}>
              <span className="live-dot"></span>
              {socketConnected ? 'Live Socket.io เชื่อมต่อแล้ว' : 'กำลังเชื่อมต่อ Live...'}
            </span>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '13.5px', marginTop: '6px', margin: '6px 0 0' }}>
            ระบบประมวลผลสถิติแบบเรียลไทม์ • จำแนกการเสียชีวิต (ป่วย/อุบัติเหตุ) • สถิติขั้นตอน Workflow • สถิติยอดเงินโอนยามปกติและเสี่ยงภัย
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <Link href="/submit" className="btn btn-primary">
            <ArrowUpRight size={16} />
            <span>ยื่นเสนอเรื่องผู้สูญเสีย</span>
          </Link>
          <Link href="/claims" className="btn btn-secondary">
            <FileText size={16} />
            <span>จัดการ Workflow</span>
          </Link>
        </div>
      </div>

      {/* Control Bar: ตัวกรองห้วงปีงบประมาณ & เหตุการณ์เรียลไทม์ */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '14px',
        marginBottom: '24px',
        padding: '14px 18px',
        background: 'rgba(255, 255, 255, 0.03)',
        borderRadius: '10px',
        border: '1px solid var(--border-glass)'
      }}>
        {/* Fiscal Year & Custom Date Range Filter Bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--gold-light)', fontSize: '13.5px', fontWeight: 600 }}>
            <Filter size={16} color="var(--gold-primary)" />
            <span>ห้วงเวลาแสดงข้อมูล:</span>
          </div>

          <select 
            className="form-select"
            value={selectedFiscalYear === 'LATEST' ? String(effectiveFiscalYear || '') : selectedFiscalYear}
            onChange={(e) => handleFiscalYearChange(e.target.value)}
            style={{ minWidth: '220px', padding: '6px 14px', fontSize: '13px', background: 'rgba(4, 20, 23, 0.95)', borderColor: isDateRangeActive ? 'var(--border-glass)' : 'var(--gold-primary)', color: '#fff' }}
          >
            {availableYears.map((yr) => (
              <option key={yr} value={String(yr)}>
                ปีงบประมาณ {yr} (1 ต.ค. {yr - 1} - 30 ก.ย. {yr})
              </option>
            ))}
          </select>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>ตั้งแต่วันที่:</span>
            <input
              type="date"
              className="form-input"
              value={startDate}
              onChange={(e) => handleDateRangeChange(e.target.value, endDate)}
              style={{ width: 'auto', minWidth: '145px', padding: '5px 10px', fontSize: '12.5px', background: 'rgba(4, 20, 23, 0.95)', borderColor: startDate ? 'var(--cyan-accent)' : 'var(--border-subtle)', color: '#fff' }}
            />
            <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>ถึงวันที่:</span>
            <input
              type="date"
              className="form-input"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => handleDateRangeChange(startDate, e.target.value)}
              style={{ width: 'auto', minWidth: '145px', padding: '5px 10px', fontSize: '12.5px', background: 'rgba(4, 20, 23, 0.95)', borderColor: endDate ? 'var(--cyan-accent)' : 'var(--border-subtle)', color: '#fff' }}
            />
            {isDateRangeActive && (
              <>
                <select
                  className="form-select"
                  value={dateMode}
                  onChange={(e) => handleDateRangeChange(startDate, endDate, e.target.value)}
                  title="เลือกเกณฑ์วันที่ใช้กรองข้อมูล"
                  style={{ width: 'auto', minWidth: '210px', padding: '5px 10px', fontSize: '12px', background: 'rgba(4, 20, 23, 0.95)', borderColor: 'var(--cyan-accent)', color: '#fff' }}
                >
                  <option value="report">ตามวันที่รายงานเรื่อง (มาตรฐาน)</option>
                  <option value="paid">ตามวันที่โอนเงินจริง</option>
                  <option value="activity">รวมทุกกิจกรรม (รายงาน/อนุมัติ/โอนเงิน)</option>
                </select>
                <button
                  type="button"
                  onClick={handleClearDateRange}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '5px 10px', fontSize: '12px', color: '#fca5a5', borderColor: 'rgba(239, 68, 68, 0.4)' }}
                  title="ล้างช่วงวันที่และกลับไปแสดงยอดปีงบประมาณ"
                >
                  <X size={13} />
                  <span>ล้างช่วงวันที่</span>
                </button>
              </>
            )}
          </div>

          <span className={`badge ${isDateRangeActive ? 'badge-cyan' : 'badge-amber'}`} style={{ fontSize: '11px' }}>
            {isDateRangeActive
              ? `ช่วงวันที่ ${startDate ? formatThaiDate(startDate, true) : '...'} - ${endDate ? formatThaiDate(endDate, true) : '...'}`
              : `ปีงบประมาณ ${effectiveFiscalYear}`}
          </span>
        </div>

        {/* Live Notification Event */}
        {lastEvent ? (
          <div style={{
            fontSize: '12.5px',
            color: 'var(--emerald-success)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}>
            <Activity size={14} />
            <span>{lastEvent}</span>
          </div>
        ) : (
          <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
            ข้อมูลอัปเดตอัตโนมัติตามเวลาจริง (Real-time Live Sync)
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* SECTION 1: 4 SUMMARY METRIC CARDS (เน้นจำแนกผู้เสียชีวิต ป่วย/อุบัติเหตุ) */}
      {/* ========================================================================= */}
      {!stats ? (
        <div style={{ marginBottom: '24px' }}>
          <CardGridSkeleton count={4} />
        </div>
      ) : (
      <div className="grid-cols-4" style={{ marginBottom: '24px' }}>
        
        {/* Card 1: ผู้เสียชีวิต (กำลังพล) พร้อมแจกแจง ป่วย และ อุบัติเหตุ */}
        <div className="glass-panel" style={{ padding: '20px', borderTop: '3.5px solid var(--ruby-danger)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>ผู้เสียชีวิต (กำลังพล)</div>
                <div style={{ fontSize: '32px', fontWeight: 800, color: '#fff', marginTop: '4px' }}>
                  {stats?.deceasedCount ?? 0} <span style={{ fontSize: '15px', color: 'var(--text-dim)', fontWeight: 400 }}>นาย</span>
                </div>
              </div>
              <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <HeartCrack size={22} color="#f87171" />
              </div>
            </div>

            {/* รายละเอียดเพิ่มเติมจากการป่วย และ อุบัติเหตุ ตามที่ระบุ */}
            <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#93c5fd', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Stethoscope size={13} /> จากการป่วย:
                </span>
                <strong style={{ color: '#fff' }}>{stats?.deceasedIllnessCount ?? 0} นาย</strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#fcd34d', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Car size={13} /> จากอุบัติเหตุ:
                </span>
                <strong style={{ color: '#fff' }}>{stats?.deceasedAccidentCount ?? 0} นาย</strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#fca5a5', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Shield size={13} /> ปฏิบัติหน้าที่สนาม/ปะทะ:
                </span>
                <strong style={{ color: '#fff' }}>{stats?.deceasedCombatCount ?? 0} นาย</strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-dim)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  • สาเหตุอื่น / ไม่ระบุ:
                </span>
                <strong style={{ color: '#cbd5e1' }}>{stats?.deceasedOtherCount ?? 0} นาย</strong>
              </div>
            </div>
          </div>
          
          <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '10px' }}>
            จำแนกจากผลชันสูตรและการรายงานของหน่วย
          </div>
        </div>

        {/* Card 2: พิการทุพพลภาพ */}
        <div className="glass-panel" style={{ padding: '20px', borderTop: '3.5px solid var(--amber-warning)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>พิการทุพพลภาพ</div>
                <div style={{ fontSize: '32px', fontWeight: 800, color: '#fff', marginTop: '4px' }}>
                  {stats?.disabledCount ?? 0} <span style={{ fontSize: '15px', color: 'var(--text-dim)', fontWeight: 400 }}>นาย</span>
                </div>
              </div>
              <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Accessibility size={22} color="#fbbf24" />
              </div>
            </div>

            <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#93c5fd' }}>🩺 จากการป่วย:</span>
                <strong style={{ color: '#fff' }}>{stats?.disabledIllnessCount ?? 0} นาย</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#fcd34d' }}>🚗 จากอุบัติเหตุ:</span>
                <strong style={{ color: '#fff' }}>{stats?.disabledAccidentCount ?? 0} นาย</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#fbbf24' }}>🛡️ หน้าที่สนาม/ปะทะ:</span>
                <strong style={{ color: '#fff' }}>{stats?.disabledCombatCount ?? 0} นาย</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: 'var(--text-dim)' }}>• สาเหตุอื่น / ไม่ระบุ:</span>
                <strong style={{ color: '#cbd5e1' }}>{stats?.disabledOtherCount ?? 0} นาย</strong>
              </div>
            </div>
          </div>

          <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '10px' }}>
            มีคำสั่งปลด/ประเมินสูญเสียอวัยวะ
          </div>
        </div>

        {/* Card 3: ยอดเงินสินไหมที่จ่ายโอนแล้ว (เชื่อมโยงตามวันที่ทำการโอนเงินจริงเมื่อเลือกช่วงวันที่) */}
        {(() => {
          const usePaidDateInRange = isDateRangeActive && dateMode === 'report';
          const displayPaidAmount = usePaidDateInRange
            ? (stats?.paidInRangeAmount ?? stats?.totalPaidAmount ?? 0)
            : (stats?.totalPaidAmount ?? 0);
          const displayPaidCount = usePaidDateInRange
            ? (stats?.paidInRangeCount ?? stats?.paidClaimsCount ?? 0)
            : (stats?.paidClaimsCount ?? 0);
          const samePeriodPaid = stats?.paidClaimsCount ?? 0;
          const carryOverPaid = Math.max(0, displayPaidCount - samePeriodPaid);

          return (
            <div className="glass-panel" style={{ padding: '20px', borderTop: '3.5px solid var(--emerald-success)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>ยอดเงินสินไหมจ่ายโอนแล้ว</div>
                    <div style={{ fontSize: '26px', fontWeight: 800, color: '#34d399', marginTop: '4px' }}>
                      {Number(displayPaidAmount || 0).toLocaleString('th-TH')} <span style={{ fontSize: '15px', color: 'var(--text-dim)', fontWeight: 400 }}>บาท</span>
                    </div>
                  </div>
                  <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Coins size={22} color="#34d399" />
                  </div>
                </div>

                <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#6ee7b7' }}>✓ โอนสำเร็จ{usePaidDateInRange ? ' (ตามวันที่โอน)' : 'แล้ว'}:</span>
                    <strong style={{ color: '#fff' }}>{displayPaidCount} เรื่อง</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--text-dim)' }}>ยอดรวมที่ยื่นทั้งหมด:</span>
                    <span style={{ color: 'var(--gold-light)' }}>{stats ? stats.totalCompensationAmount?.toLocaleString('th-TH') : 0} บ.</span>
                  </div>
                  {usePaidDateInRange && carryOverPaid > 0 ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ color: 'var(--text-dim)' }}>ยื่นในห้วง / ยื่นก่อนหน้า:</span>
                      <span style={{ color: '#6ee7b7', fontWeight: 600 }}>
                        {samePeriodPaid} / {carryOverPaid} เรื่อง
                      </span>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ color: 'var(--text-dim)' }}>อัตราจ่ายเงินสำเร็จ:</span>
                      <span style={{ color: '#34d399', fontWeight: 700 }}>
                        {stats?.totalClaims > 0 ? Math.round(((stats.paidClaimsCount || 0) / stats.totalClaims) * 100) : 0}%
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '10px' }}>
                {usePaidDateInRange
                  ? 'เชื่อมโยงตามวันที่ทำการโอนเงิน (ขั้นตอนที่ 4) ในช่วงวันที่ที่เลือก'
                  : 'โอนเข้าบัญชีทายาทโดย บ.ประกันภัย'}
              </div>
            </div>
          );
        })()}

        {/* Card 4: เรื่องค้างดำเนินการ & SLA */}
        <div className="glass-panel" style={{ padding: '20px', borderTop: '3.5px solid var(--cyan-accent)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>กำลังดำเนินการ / เกิน SLA</div>
                <div style={{ fontSize: '32px', fontWeight: 800, color: '#fff', marginTop: '4px' }}>
                  {stats?.inProgressCount ?? 0} <span style={{ fontSize: '14px', color: (stats?.overdueCount || 0) > 0 ? '#f87171' : 'var(--text-dim)', fontWeight: 600 }}>
                    ({stats?.overdueCount ?? 0} เกิน 30 วัน)
                  </span>
                </div>
              </div>
              <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(6, 182, 212, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Clock size={22} color="#38bdf8" />
              </div>
            </div>

            <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '12.5px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#93c5fd' }}>รอ กสพ. รับเรื่อง:</span>
                <strong style={{ color: '#fff' }}>{stats?.submittedCount ?? 0} เรื่อง</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#38bdf8' }}>ตรวจเอกสาร (กสพ.):</span>
                <strong style={{ color: '#fff' }}>{stats?.underReviewCount ?? 0} เรื่อง</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#d8b4fe' }}>รอ จก.กพ.ทบ. อนุมัติ:</span>
                <strong style={{ color: '#fff' }}>{stats?.pendingApprovalCount ?? 0} เรื่อง</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ color: '#6ee7b7' }}>อนุมัติแล้ว / รอ บ.ประกันโอน:</span>
                <strong style={{ color: '#fff' }}>
                  {Math.max(
                    0,
                    (stats?.inProgressCount ?? 0) -
                      (stats?.submittedCount ?? 0) -
                      (stats?.underReviewCount ?? 0) -
                      (stats?.pendingApprovalCount ?? 0)
                  )} เรื่อง
                </strong>
              </div>
            </div>
          </div>

          <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '10px' }}>
            ควบคุมกรอบเวลา SLA 30 วัน • ตีกลับแก้ไข (แยกต่างหาก): <strong style={{ color: '#fca5a5' }}>{stats?.rejectedClaimsCount ?? 0} เรื่อง</strong>
          </div>
        </div>

      </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 2 (NEW!): แผงรายงานสถานะคำร้องตาม Workflow 5 ขั้นตอนสำคัญ (Interactive Drill-Down) */}
      {/* เสนอขอรับกี่เรื่อง / กำลังดำเนินการกี่เรื่อง / อนุมัติ จก.กพ.ทบ. / โอนแล้ว / ไม่อนุมัติ */}
      {/* ========================================================================= */}
      <div className="glass-panel" style={{ padding: '24px', marginBottom: '28px', borderTop: '3px solid var(--gold-primary)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h2 style={{ fontSize: '18px', margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: '#fff', fontWeight: 700 }}>
              <Activity size={20} color="var(--gold-primary)" />
              <span>สรุปสถานะกระบวนการคำร้องตาม Workflow (Workflow Lifecycle Statuses)</span>
            </h2>
            <p style={{ fontSize: '13px', color: 'var(--text-dim)', marginTop: '3px', margin: '3px 0 0' }}>
              คลิกที่การ์ดสถานะแต่ละขั้นตอนเพื่อดูรายละเอียดรายการคำร้องทั้งหมดในกลุ่มนั้นทันที ({activePeriodLabel})
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {activeWorkflowStage && (
              <button
                type="button"
                onClick={() => {
                  setSelectedWorkflowKey(null);
                  setWorkflowSubStatus('ALL');
                  setWorkflowSearch('');
                  setWorkflowPage(1);
                  setClaimsPage(1);
                }}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <RotateCcw size={13} />
                <span>ล้างตัวกรองสถานะ</span>
              </button>
            )}
            <span className="badge badge-amber" style={{ fontSize: '12px' }}>
              รวมคำร้องทั้งหมด: {stats?.totalClaims ?? 0} เรื่อง
            </span>
          </div>
        </div>

        {/* 5 Interactive Status Cards Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
          {WORKFLOW_STAGES.map((stage) => {
            const isActive = selectedWorkflowKey === stage.key;
            const usePaidDateInRange = stage.key === 'PAID' && isDateRangeActive && dateMode === 'report';
            const statValue = usePaidDateInRange
              ? (stats?.paidInRangeCount ?? stats?.[stage.statKey] ?? 0)
              : (stats?.[stage.statKey] ?? 0);
            const paidStageAmount = usePaidDateInRange
              ? (stats?.paidInRangeAmount ?? stats?.totalPaidAmount ?? 0)
              : (stats?.totalPaidAmount ?? 0);

            const StageIcon =
              stage.key === 'ALL_SUBMITTED'
                ? Inbox
                : stage.key === 'IN_PROGRESS'
                  ? Clock
                  : stage.key === 'COMMANDER_APPROVED'
                    ? ShieldCheck
                    : stage.key === 'PAID'
                      ? CreditCard
                      : XCircle;

            const subMetricLine =
              stage.key === 'ALL_SUBMITTED'
                ? <>• เรื่องใหม่รอ กสพ. รับเรื่อง: <strong>{stats?.submittedCount ?? 0} เรื่อง</strong></>
                : stage.key === 'IN_PROGRESS'
                  ? <>• กสพ. กำลังตรวจเอกสาร: <strong>{stats?.underReviewCount ?? 0} เรื่อง</strong></>
                  : stage.key === 'COMMANDER_APPROVED'
                    ? <>• ผ่านการลงนามอนุมัติ: <strong>{stats?.commanderApprovedCount ?? 0} เรื่อง</strong></>
                    : stage.key === 'PAID'
                      ? <>• ยอดเงินโอนรวม: <strong>{Number(paidStageAmount || 0).toLocaleString('th-TH')} บ.</strong></>
                      : <>• ตีกลับเอกสารให้หน่วยแก้ไข: <strong>{stats?.rejectedClaimsCount ?? 0} เรื่อง</strong></>;

            return (
              <button
                key={stage.key}
                type="button"
                onClick={() => handleSelectWorkflowCard(stage.key)}
                aria-pressed={isActive}
                style={{
                  textAlign: 'left',
                  width: '100%',
                  padding: '18px',
                  borderRadius: '10px',
                  background: stage.bgGradient,
                  border: isActive ? `2px solid ${stage.activeBorder}` : `1.5px solid ${stage.borderColor}`,
                  boxShadow: isActive ? stage.activeShadow : 'none',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  transform: isActive ? 'translateY(-2px)' : 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  position: 'relative'
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '6px' }}>
                    <span style={{ fontSize: '13px', color: stage.titleColor, fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <StageIcon size={16} /> {stage.title}
                    </span>
                    <span className={`badge ${stage.badgeClass}`} style={{ fontSize: '10.5px', whiteSpace: 'nowrap' }}>
                      {stage.stepBadge}
                    </span>
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: stage.numberColor }}>
                    {statValue.toLocaleString('th-TH')} <span style={{ fontSize: '14px', fontWeight: 400, color: 'var(--text-dim)' }}>เรื่อง</span>
                  </div>
                  <div style={{ fontSize: '12px', color: stage.subTextColor, marginTop: '6px' }}>
                    {subMetricLine}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '3px' }}>
                    {stage.footerNote}
                  </div>
                </div>

                <div style={{
                  marginTop: '12px',
                  paddingTop: '8px',
                  borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '11.5px',
                  fontWeight: 600,
                  color: isActive ? '#fff' : stage.titleColor
                }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    {isActive ? (
                      <>
                        <Check size={13} /> กำลังแสดงรายการด้านล่าง
                      </>
                    ) : (
                      <>คลิกดูรายการ ({statValue.toLocaleString('th-TH')} เรื่อง)</>
                    )}
                  </span>
                  <ChevronRight
                    size={14}
                    style={{
                      transform: isActive ? 'rotate(90deg)' : 'none',
                      transition: 'transform 0.2s ease'
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* ===================================================================== */}
        {/* INTERACTIVE DRILL-DOWN PANEL: แสดงรายการคำร้องตามสถานะ Workflow ที่กดเลือก */}
        {/* ===================================================================== */}
        {activeWorkflowStage && (
          <div
            ref={workflowPanelRef}
            style={{
              marginTop: '20px',
              padding: '20px',
              borderRadius: '12px',
              background: 'rgba(3, 15, 20, 0.88)',
              border: `1.5px solid ${activeWorkflowStage.activeBorder}`,
              boxShadow: '0 14px 36px rgba(0, 0, 0, 0.45)'
            }}
          >
            {/* Drill-Down Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              flexWrap: 'wrap',
              gap: '12px',
              paddingBottom: '14px',
              borderBottom: '1px solid var(--border-glass)'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className={`badge ${activeWorkflowStage.badgeClass}`} style={{ fontSize: '11.5px' }}>
                    {activeWorkflowStage.stepBadge}
                  </span>
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#fff' }}>
                    รายการคำร้อง: {activeWorkflowStage.title}
                  </h3>
                  <span className="badge badge-amber" style={{ fontSize: '12px' }}>
                    พบ {filteredWorkflowClaims.length.toLocaleString('th-TH')} เรื่อง
                  </span>
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-dim)', marginTop: '6px', display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                  <span>
                    ห้วงเวลา: <strong style={{ color: '#e2e8f0' }}>{activePeriodLabel}</strong>
                  </span>
                  <span>
                    • วงเงินสินไหมรวมในรายการนี้: <strong style={{ color: 'var(--gold-light)' }}>{workflowTotalAmount.toLocaleString('th-TH')} บาท</strong>
                  </span>
                </div>

                {currentUser?.role === 'UNIT_OFFICER' && workflowStageClaims.length !== (stats?.[activeWorkflowStage.statKey] ?? 0) && (
                  <div style={{
                    marginTop: '8px',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    background: 'rgba(59, 130, 246, 0.12)',
                    border: '1px solid rgba(59, 130, 246, 0.3)',
                    fontSize: '12px',
                    color: '#bfdbfe'
                  }}>
                    หมายเหตุ: ระบบแสดงเฉพาะรายการคำร้องภายในสังกัดหน่วยของท่าน ({workflowStageClaims.length.toLocaleString('th-TH')} เรื่อง) จากยอดรวมทั้ง ทบ. ({(stats?.[activeWorkflowStage.statKey] ?? 0).toLocaleString('th-TH')} เรื่อง) ตามสิทธิ์การเข้าถึงข้อมูล
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {filteredWorkflowClaims.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportWorkflowExcel}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px' }}
                  >
                    <Download size={14} />
                    <span>ส่งออก Excel</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWorkflowKey(null);
                    setWorkflowSubStatus('ALL');
                    setWorkflowSearch('');
                    setWorkflowPage(1);
                    setClaimsPage(1);
                  }}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12.5px' }}
                  title="ปิดรายการรายละเอียด"
                >
                  <X size={15} />
                  <span>ปิด</span>
                </button>
              </div>
            </div>

            {/* Sub-status Filter Pills & Search Input */}
            <div style={{
              marginTop: '14px',
              marginBottom: '14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px'
            }}>
              {activeWorkflowStage.subFilters.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {activeWorkflowStage.subFilters.map((sf) => {
                    const sfCount = sf.key === 'ALL'
                      ? workflowStageClaims.length
                      : workflowStageClaims.filter((c) => sf.matcher(c)).length;
                    const isSubActive = workflowSubStatus === sf.key;
                    return (
                      <button
                        key={sf.key}
                        type="button"
                        onClick={() => {
                          setWorkflowSubStatus(sf.key);
                          setWorkflowPage(1);
                        }}
                        style={{
                          padding: '5px 11px',
                          borderRadius: '999px',
                          fontSize: '12px',
                          fontWeight: isSubActive ? 700 : 500,
                          cursor: 'pointer',
                          border: isSubActive ? `1px solid ${activeWorkflowStage.activeBorder}` : '1px solid var(--border-glass)',
                          background: isSubActive ? 'rgba(255, 255, 255, 0.14)' : 'rgba(255, 255, 255, 0.04)',
                          color: isSubActive ? '#fff' : 'var(--text-muted)',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        {sf.label} ({sfCount.toLocaleString('th-TH')})
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div style={{ fontSize: '12.5px', color: 'var(--text-dim)' }}>
                  แสดงรายการคำร้องทั้งหมดในกลุ่มสถานะนี้
                </div>
              )}

              <div style={{ position: 'relative', minWidth: '250px', flex: '0 1 320px' }}>
                <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
                <input
                  type="text"
                  className="form-input"
                  value={workflowSearch}
                  onChange={(e) => {
                    setWorkflowSearch(e.target.value);
                    setWorkflowPage(1);
                  }}
                  placeholder="ค้นหาเลขที่คำร้อง, ชื่อ-สกุล, หน่วย, สาเหตุ..."
                  style={{ paddingLeft: '34px', paddingRight: workflowSearch ? '30px' : '12px', fontSize: '13px', height: '36px' }}
                />
                {workflowSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setWorkflowSearch('');
                      setWorkflowPage(1);
                    }}
                    style={{
                      position: 'absolute',
                      right: '8px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-dim)',
                      cursor: 'pointer',
                      padding: '2px'
                    }}
                    title="ล้างคำค้นหา"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Drill-Down Claims Table */}
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13.5px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', background: 'rgba(255, 255, 255, 0.02)' }}>
                    <th style={{ padding: '10px 12px', width: '52px' }}>#</th>
                    <th style={{ padding: '10px 12px' }}>เลขที่คำร้อง / วันที่รายงาน</th>
                    <th style={{ padding: '10px 12px' }}>หน่วยเสนอเรื่อง</th>
                    <th style={{ padding: '10px 12px' }}>กำลังพลผู้สูญเสีย / สาเหตุ</th>
                    <th style={{ padding: '10px 12px' }}>ประเภทสินไหม</th>
                    <th style={{ padding: '10px 12px' }}>สถานะ Workflow</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>รายละเอียด</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedWorkflowClaims.length === 0 ? (
                    <tr>
                      <td colSpan="7" style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-dim)' }}>
                        {workflowSearch.trim()
                          ? `ไม่พบรายการคำร้องที่ตรงกับคำค้นหา "${workflowSearch}" ในสถานะ ${activeWorkflowStage.title}`
                          : `ไม่มีรายการคำร้องในสถานะ "${activeWorkflowStage.title}" สำหรับห้วงเวลาที่เลือก`}
                      </td>
                    </tr>
                  ) : (
                    paginatedWorkflowClaims.map((claim, idx) => {
                      const rowNum = (safeWorkflowPage - 1) * WORKFLOW_CLAIMS_PER_PAGE + idx + 1;
                      const causeSummary = claim.causeOfLoss || claim.lossSpecificCause || claim.deathCertificateCause || claim.disabledOrganDetail || '-';
                      return (
                        <tr key={claim.id} style={{ borderBottom: '1px solid var(--border-glass)' }}>
                          <td style={{ padding: '12px', color: 'var(--text-dim)', fontWeight: 600 }}>
                            {rowNum}
                          </td>
                          <td style={{ padding: '12px' }}>
                            <div style={{ fontWeight: 700, color: 'var(--gold-primary)', whiteSpace: 'nowrap' }}>
                              {claim.trackingCode}
                            </div>
                            <div style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '2px' }}>
                              {formatThaiDate(claim.reportDate || claim.createdAt, true)}
                            </div>
                          </td>
                          <td style={{ padding: '12px', color: 'var(--text-main)' }}>
                            {claim.unitName || '-'}
                          </td>
                          <td style={{ padding: '12px' }}>
                            <div style={{ fontWeight: 600, color: '#fff' }}>
                              {claim.casualtyRank} {claim.casualtyFirstName} {claim.casualtyLastName}
                            </div>
                            <div style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '2px' }}>
                              {claim.lossType === 'DECEASED' ? 'เสียชีวิต' : 'พิการทุพพลภาพ'} • {claim.personnelType || '-'}
                            </div>
                            <div
                              title={causeSummary}
                              style={{
                                fontSize: '11.5px',
                                color: '#94a3b8',
                                marginTop: '2px',
                                maxWidth: '280px',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis'
                              }}
                            >
                              สาเหตุ: {causeSummary}
                            </div>
                          </td>
                          <td style={{ padding: '12px' }}>
                            <span className={`badge ${claim.claimType === 'HIGH_RISK' ? 'badge-amber' : 'badge-blue'}`}>
                              {claim.claimType === 'HIGH_RISK' ? 'เสี่ยงภัย 300,000 บ.' : 'ยามปกติ 60,000 บ.'}
                            </span>
                          </td>
                          <td style={{ padding: '12px' }}>
                            {renderWorkflowStatusBadge(claim.status)}
                            {claim.status === 'REJECTED_BY_KSP' && claim.rejectionReason && (
                              <div style={{ fontSize: '11.5px', color: '#fca5a5', marginTop: '4px', maxWidth: '240px' }}>
                                เหตุผล: {claim.rejectionReason}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '12px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <Link href={`/claims/${claim.id}`} className="btn btn-secondary btn-sm">
                              เปิดดู / ตรวจเรื่อง
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredWorkflowClaims.length > 0 && (
              <PaginationBar
                currentPage={safeWorkflowPage}
                totalItems={filteredWorkflowClaims.length}
                itemsPerPage={WORKFLOW_CLAIMS_PER_PAGE}
                onPageChange={setWorkflowPage}
                nextLabel="หน้าต่อไป"
              />
            )}
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* SECTION 3 (NEW!): แผงรายงานยอดเงินโอนและจำนวนเรื่อง แยก ยามปกติ (60,000) & เสี่ยงภัย (300,000) */}
      {/* ========================================================================= */}
      <div className="grid-cols-2" style={{ marginBottom: '28px' }}>
        
        {/* คอลัมน์ที่ 1: กรณียามปกติ (60,000 บาท) */}
        <div className="glass-panel" style={{
          ...DASHBOARD_CARD_STYLE,
          borderTop: '4px solid var(--cyan-accent)',
          background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.05) 0%, rgba(4, 20, 23, 0.95) 100%)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="badge badge-blue" style={{ fontSize: '12px', padding: '4px 10px' }}>
                  วงเงิน 60,000 บาท
                </span>
                <h3 style={{ fontSize: '18px', color: '#fff', margin: 0, fontWeight: 700 }}>
                  สิทธิสินไหม: กรณียามปกติ
                </h3>
              </div>
              <p style={{ fontSize: '12.5px', color: 'var(--text-dim)', marginTop: '4px', margin: '4px 0 0' }}>
                การเสียชีวิตหรือทุพพลภาพจากการปฏิบัติหน้าที่ยามปกติ / เจ็บป่วย / โรคประจำตัว / อุบัติเหตุทั่วไป
              </p>
            </div>

            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '10px',
              background: 'rgba(6, 182, 212, 0.15)',
              color: 'var(--cyan-accent)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Coins size={22} />
            </div>
          </div>

          {/* ยอดเงินโอนจริง & จำนวนเรื่องที่โอนแล้ว */}
          {(() => {
            const usePaidInRange = isDateRangeActive && dateMode === 'report';
            const displayNormalPaidAmt = usePaidInRange
              ? (stats?.normalPaidInRangeAmount ?? stats?.normalPaidAmount ?? 0)
              : (stats?.normalPaidAmount ?? 0);
            const displayNormalPaidCnt = usePaidInRange
              ? (stats?.normalPaidInRangeCount ?? stats?.normalPaidCount ?? 0)
              : (stats?.normalPaidCount ?? 0);
            return (
              <div style={{
                padding: '16px',
                borderRadius: '10px',
                background: 'rgba(0, 0, 0, 0.35)',
                border: '1px solid var(--border-glass)',
                marginBottom: '16px'
              }}>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  ยอดเงินโอนเข้าบัญชีทายาทแล้ว (ยามปกติ){usePaidInRange ? ' • ตามวันที่โอนเงินในห้วง' : ''}:
                </div>
                <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--cyan-accent)', marginTop: '4px' }}>
                  {Number(displayNormalPaidAmt || 0).toLocaleString('th-TH')} <span style={{ fontSize: '16px', color: '#fff', fontWeight: 400 }}>บาท</span>
                </div>
                <div style={{ fontSize: '13px', color: '#e2e8f0', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={15} color="var(--cyan-accent)" />
                  <span>
                    โอนเงินแล้ว: <strong style={{ color: '#fff' }}>{displayNormalPaidCnt}</strong> เรื่อง
                    {usePaidInRange
                      ? ` (ยื่นในห้วงนี้ ${stats?.normalClaimCount ?? 0} เรื่อง)`
                      : ` (จากที่ยื่นทั้งหมด ${stats?.normalClaimCount ?? 0} เรื่อง)`}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Progress Bar & Details */}
          <div style={{ fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-dim)' }}>
              <span>อัตราการโอนเงินสำเร็จ:</span>
              <span style={{ color: 'var(--cyan-accent)', fontWeight: 700 }}>
                {stats?.normalClaimCount > 0 ? Math.round(((stats.normalPaidCount || 0) / stats.normalClaimCount) * 100) : 0}%
              </span>
            </div>
            <div style={{ width: '100%', height: '8px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '4px', overflow: 'hidden' }}>
              <div style={{
                width: `${stats?.normalClaimCount > 0 ? Math.round(((stats.normalPaidCount || 0) / stats.normalClaimCount) * 100) : 0}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #0284c7, #06b6d4)',
                borderRadius: '4px',
                transition: 'width 0.5s ease'
              }}></div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '6px', fontSize: '12px' }}>
              <div style={{ padding: '8px 12px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '6px' }}>
                <span style={{ color: 'var(--text-dim)', display: 'block' }}>ยื่นเสนอทั้งหมด:</span>
                <strong style={{ color: '#fff', fontSize: '14px' }}>{stats?.normalClaimCount ?? 0} เรื่อง</strong>
              </div>
              <div style={{ padding: '8px 12px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '6px' }}>
                <span style={{ color: 'var(--text-dim)', display: 'block' }}>วงเงินสิทธิเสนอทั้งหมด:</span>
                <strong style={{ color: 'var(--gold-light)', fontSize: '14px' }}>
                  {stats ? stats.normalTotalAmount?.toLocaleString('th-TH') : 0} บ.
                </strong>
              </div>
            </div>
          </div>
        </div>

        {/* คอลัมน์ที่ 2: กรณีหน้าที่สำคัญ / เสี่ยงภัย (300,000 บาท) */}
        <div className="glass-panel" style={{
          ...DASHBOARD_CARD_STYLE,
          borderTop: '4px solid var(--gold-primary)',
          background: 'linear-gradient(135deg, rgba(212, 175, 55, 0.05) 0%, rgba(4, 20, 23, 0.95) 100%)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="badge badge-amber" style={{ fontSize: '12px', padding: '4px 10px' }}>
                  วงเงิน 300,000 บาท
                </span>
                <h3 style={{ fontSize: '18px', color: '#fff', margin: 0, fontWeight: 700 }}>
                  สิทธิสินไหม: ปฏิบัติหน้าที่สำคัญ / เสี่ยงภัย
                </h3>
              </div>
              <p style={{ fontSize: '12.5px', color: 'var(--text-dim)', marginTop: '4px', margin: '4px 0 0' }}>
                การสูญเสียจากการปฏิบัติการรบ / ปะทะ / ลาดตระเวนชายแดน / รักษาความสงบพื้นที่จังหวัดชายแดนใต้
              </p>
            </div>

            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '10px',
              background: 'rgba(212, 175, 55, 0.15)',
              color: 'var(--gold-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <ShieldAlert size={22} />
            </div>
          </div>

          {/* ยอดเงินโอนจริง & จำนวนเรื่องที่โอนแล้ว */}
          {(() => {
            const usePaidInRange = isDateRangeActive && dateMode === 'report';
            const displayHighRiskPaidAmt = usePaidInRange
              ? (stats?.highRiskPaidInRangeAmount ?? stats?.highRiskPaidAmount ?? 0)
              : (stats?.highRiskPaidAmount ?? 0);
            const displayHighRiskPaidCnt = usePaidInRange
              ? (stats?.highRiskPaidInRangeCount ?? stats?.highRiskPaidCount ?? 0)
              : (stats?.highRiskPaidCount ?? 0);
            return (
              <div style={{
                padding: '16px',
                borderRadius: '10px',
                background: 'rgba(0, 0, 0, 0.35)',
                border: '1px solid var(--border-glass)',
                marginBottom: '16px'
              }}>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  ยอดเงินโอนเข้าบัญชีทายาทแล้ว (เสี่ยงภัย){usePaidInRange ? ' • ตามวันที่โอนเงินในห้วง' : ''}:
                </div>
                <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--gold-primary)', marginTop: '4px' }}>
                  {Number(displayHighRiskPaidAmt || 0).toLocaleString('th-TH')} <span style={{ fontSize: '16px', color: '#fff', fontWeight: 400 }}>บาท</span>
                </div>
                <div style={{ fontSize: '13px', color: '#e2e8f0', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={15} color="var(--gold-primary)" />
                  <span>
                    โอนเงินแล้ว: <strong style={{ color: '#fff' }}>{displayHighRiskPaidCnt}</strong> เรื่อง
                    {usePaidInRange
                      ? ` (ยื่นในห้วงนี้ ${stats?.highRiskClaimCount ?? 0} เรื่อง)`
                      : ` (จากที่ยื่นทั้งหมด ${stats?.highRiskClaimCount ?? 0} เรื่อง)`}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* Progress Bar & Details */}
          <div style={{ fontSize: '13px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-dim)' }}>
              <span>อัตราการโอนเงินสำเร็จ:</span>
              <span style={{ color: 'var(--gold-primary)', fontWeight: 700 }}>
                {stats?.highRiskClaimCount > 0 ? Math.round(((stats.highRiskPaidCount || 0) / stats.highRiskClaimCount) * 100) : 0}%
              </span>
            </div>
            <div style={{ width: '100%', height: '8px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '4px', overflow: 'hidden' }}>
              <div style={{
                width: `${stats?.highRiskClaimCount > 0 ? Math.round(((stats.highRiskPaidCount || 0) / stats.highRiskClaimCount) * 100) : 0}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #d4af37, #10b981)',
                borderRadius: '4px',
                transition: 'width 0.5s ease'
              }}></div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '6px', fontSize: '12px' }}>
              <div style={{ padding: '8px 12px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '6px' }}>
                <span style={{ color: 'var(--text-dim)', display: 'block' }}>ยื่นเสนอทั้งหมด:</span>
                <strong style={{ color: '#fff', fontSize: '14px' }}>{stats?.highRiskClaimCount ?? 0} เรื่อง</strong>
              </div>
              <div style={{ padding: '8px 12px', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '6px' }}>
                <span style={{ color: 'var(--text-dim)', display: 'block' }}>วงเงินสิทธิเสนอทั้งหมด:</span>
                <strong style={{ color: 'var(--gold-light)', fontSize: '14px' }}>
                  {stats ? stats.highRiskTotalAmount?.toLocaleString('th-TH') : 0} บ.
                </strong>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* ========================================================================= */}
      {/* SECTION 4: MAIN BREAKDOWN GRIDS: สาเหตุการสูญเสีย & ประเภทกำลังพล */}
      {/* (ความสูงเท่ากับ Card สิทธิสินไหม พร้อมปุ่ม "อ่านต่อ" แสดงเป็น Popup Modal) */}
      {/* ========================================================================= */}
      <div className="grid-cols-2" style={{ marginBottom: '28px' }}>
        {renderBreakdownCard({
          type: 'cause',
          title: 'สถิติตามสาเหตุการสูญเสีย',
          subtitle: 'อัปเดตอัตโนมัติ',
          icon: <Flame size={18} color="var(--amber-warning)" />,
          entries: causeEntries,
          emptyText: 'ยังไม่มีข้อมูลสาเหตุ',
          countColor: 'var(--gold-primary)',
          barGradient: 'linear-gradient(90deg, #d4af37, #ef4444)'
        })}

        {renderBreakdownCard({
          type: 'personnel',
          title: 'สถิติตามประเภทกำลังพล',
          subtitle: 'สัญญาบัตร / ประทวน / อส.ทพ. / พลทหาร',
          icon: <Users size={18} color="var(--gold-primary)" />,
          entries: personnelEntries,
          emptyText: 'ยังไม่มีข้อมูลกำลังพล',
          countColor: '#38bdf8',
          barGradient: 'linear-gradient(90deg, #06b6d4, #10b981)'
        })}
      </div>

      {/* ========================================================================= */}
      {/* SECTION 5: RECENT CLAIMS TABLE & SLA INDICATOR (5 แถวต่อหน้า + Pagination) */}
      {/* ========================================================================= */}
      <div className="glass-panel" style={{ padding: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '18px', margin: 0, fontWeight: 700 }}>
                {activeWorkflowStage
                  ? `รายการคำร้อง: ${activeWorkflowStage.title} & สถานะกรอบเวลา (SLA 30 วัน)`
                  : 'รายการคำร้องเสนอล่าสุด & สถานะกรอบเวลา (SLA 30 วัน)'}
              </h2>
              <span className={`badge ${activeWorkflowStage ? activeWorkflowStage.badgeClass : 'badge-amber'}`} style={{ fontSize: '11.5px' }}>
                {totalClaimsCount.toLocaleString('th-TH')} เรื่อง
              </span>
            </div>
            <p style={{ fontSize: '13px', color: 'var(--text-dim)', marginTop: '4px', margin: '4px 0 0' }}>
              {activePeriodLabel} • ติดตามสถานะความคืบหน้ารายเรื่องตามขั้นตอน Workflows 5 ระดับ • แสดงหน้าละ {CLAIMS_PER_PAGE} แถว
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {activeWorkflowStage && (
              <button
                type="button"
                onClick={() => {
                  setSelectedWorkflowKey(null);
                  setWorkflowSubStatus('ALL');
                  setWorkflowSearch('');
                  setWorkflowPage(1);
                  setClaimsPage(1);
                }}
                className="btn btn-secondary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <RotateCcw size={13} />
                <span>แสดงทุกสถานะ</span>
              </button>
            )}
            <Link href="/claims" className="btn btn-secondary btn-sm" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>ดูรายการทั้งหมดในระบบ</span>
              <ArrowUpRight size={14} />
            </Link>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                <th style={{ padding: '12px 14px' }}>เลขที่คำร้อง</th>
                <th style={{ padding: '12px 14px' }}>หน่วยเสนอเรื่อง</th>
                <th style={{ padding: '12px 14px' }}>กำลังพลผู้สูญเสีย</th>
                <th style={{ padding: '12px 14px' }}>ประเภทสินไหม</th>
                <th style={{ padding: '12px 14px' }}>สถานะ Workflow</th>
                <th style={{ padding: '12px 14px' }}>กรอบเวลา SLA 30 วัน</th>
                <th style={{ padding: '12px 14px', textAlign: 'right' }}>ดำเนินการ</th>
              </tr>
            </thead>
            <tbody>
              {paginatedClaims.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-dim)' }}>
                    {activeWorkflowStage
                      ? `ไม่มีรายการคำร้องในสถานะ "${activeWorkflowStage.title}" สำหรับห้วงเวลาที่เลือก`
                      : 'ยังไม่มีรายการคำร้อง'}
                  </td>
                </tr>
              ) : (
                paginatedClaims.map((claim) => {
                  const daysDiff = Math.floor((new Date() - new Date(claim.createdAt)) / (1000 * 60 * 60 * 24));
                  const remaining = 30 - daysDiff;
                  const isOverdue = remaining <= 0;
                  const isWarning = remaining > 0 && remaining <= 7;

                  return (
                    <tr key={claim.id} style={{ borderBottom: '1px solid var(--border-glass)' }}>
                      <td style={{ padding: '14px', fontWeight: 600, color: 'var(--gold-primary)' }}>
                        <div>{claim.trackingCode}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-dim)', fontWeight: 400, marginTop: '2px' }}>
                          {formatThaiDate(claim.reportDate || claim.createdAt, true)}
                        </div>
                      </td>
                      <td style={{ padding: '14px', color: 'var(--text-main)' }}>
                        {claim.unitName}
                      </td>
                      <td style={{ padding: '14px' }}>
                        <div style={{ fontWeight: 600 }}>{claim.casualtyRank} {claim.casualtyFirstName} {claim.casualtyLastName}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                          {claim.lossType === 'DECEASED' ? 'เสียชีวิต' : 'พิการทุพพลภาพ'} • {claim.personnelType}
                        </div>
                      </td>
                      <td style={{ padding: '14px' }}>
                        <span className={`badge ${claim.claimType === 'HIGH_RISK' ? 'badge-amber' : 'badge-blue'}`}>
                          {claim.claimType === 'HIGH_RISK' ? 'เสี่ยงภัย 300,000 บ.' : 'ยามปกติ 60,000 บ.'}
                        </span>
                      </td>
                      <td style={{ padding: '14px' }}>
                        {renderWorkflowStatusBadge(claim.status)}
                      </td>
                      <td style={{ padding: '14px' }}>
                        {claim.status === 'PAID' || claim.status === 'SK_NOTIFIED' ? (
                          <span className="sla-pill sla-normal">
                            <CheckCircle2 size={12} /> เสร็จสิ้นในกรอบเวลา
                          </span>
                        ) : isOverdue ? (
                          <span className="sla-pill sla-overdue">
                            <AlertTriangle size={12} /> เกินกำหนด {Math.abs(remaining)} วัน (มีเหตุผลชี้แจง)
                          </span>
                        ) : isWarning ? (
                          <span className="sla-pill sla-warning">
                            <Clock size={12} /> ใกล้ครบกำหนด (เหลือ {remaining} วัน)
                          </span>
                        ) : (
                          <span className="sla-pill sla-normal">
                            <Clock size={12} /> ปกติ (เหลือ {remaining} วัน)
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '14px', textAlign: 'right' }}>
                        <Link href={`/claims/${claim.id}`} className="btn btn-secondary btn-sm">
                          เปิดดู / ตรวจเรื่อง
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls (แสดงหน้าละ 5 แถว พร้อมปุ่ม หน้าแรก / ก่อนหน้า / เลขหน้า / หน้าถัดไป / หน้าสุดท้าย) */}
        <PaginationBar
          currentPage={safeClaimsPage}
          totalItems={totalClaimsCount}
          itemsPerPage={CLAIMS_PER_PAGE}
          onPageChange={setClaimsPage}
          nextLabel="หน้าต่อไป"
        />
      </div>

      {/* ========================================================================= */}
      {/* POPUP MODAL: อ่านต่อเพื่อดูรายละเอียดทั้งหมด (สาเหตุการสูญเสีย / ประเภทกำลังพล) */}
      {/* ========================================================================= */}
      {statModalType && (
        <div
          onClick={() => setStatModalType(null)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(2, 8, 12, 0.86)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 120,
            padding: '20px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: '720px',
              maxHeight: '85vh',
              display: 'flex',
              flexDirection: 'column',
              background: 'rgba(4, 20, 23, 0.98)',
              border: `1px solid ${statModalType === 'cause' ? 'var(--amber-warning)' : 'var(--cyan-accent)'}`,
              boxShadow: '0 24px 60px rgba(0,0,0,0.85)',
              borderRadius: '16px',
              overflow: 'hidden'
            }}
          >
            {/* Modal Header */}
            <div style={{
              padding: '18px 24px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              background: statModalType === 'cause' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(6, 182, 212, 0.1)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: statModalType === 'cause' ? 'rgba(245, 158, 11, 0.2)' : 'rgba(6, 182, 212, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {statModalType === 'cause' ? <Flame size={20} color="var(--amber-warning)" /> : <Users size={20} color="var(--gold-primary)" />}
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#fff' }}>
                    {statModalType === 'cause' ? 'รายละเอียดสถิติตามสาเหตุการสูญเสียทั้งหมด' : 'รายละเอียดสถิติตามประเภทกำลังพลทั้งหมด'}
                  </h3>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>
                    {activePeriodLabel} • ทั้งหมด {modalEntries.length} รายการ (จาก {stats?.totalClaims ?? 0} เรื่อง)
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStatModalType(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                title="ปิดหน้าต่าง"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Search Box */}
            <div style={{ padding: '14px 24px', borderBottom: '1px solid var(--border-glass)' }}>
              <div style={{ position: 'relative' }}>
                <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
                <input
                  type="text"
                  className="form-input"
                  placeholder={statModalType === 'cause' ? 'ค้นหาตามสาเหตุการสูญเสีย...' : 'ค้นหาตามประเภทกำลังพล...'}
                  value={statModalSearch}
                  onChange={(e) => setStatModalSearch(e.target.value)}
                  style={{ paddingLeft: '36px', fontSize: '13.5px' }}
                />
              </div>
            </div>

            {/* Modal Body (Scrollable List of All Items) */}
            <div style={{ padding: '18px 24px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {filteredModalEntries.length === 0 ? (
                <p style={{ textAlign: 'center', color: 'var(--text-dim)', padding: '30px 0' }}>
                  ไม่พบรายการที่ตรงกับคำค้นหา "{statModalSearch}"
                </p>
              ) : (
                filteredModalEntries.map(([label, count], idx) => {
                  const percent = Math.round((count / totalStatsDenominator) * 100);
                  const isRemainingSection = idx === STATS_PREVIEW_LIMIT && !statModalSearch.trim();
                  const countColor = statModalType === 'cause' ? 'var(--gold-primary)' : '#38bdf8';
                  const barGradient = statModalType === 'cause'
                    ? 'linear-gradient(90deg, #d4af37, #ef4444)'
                    : 'linear-gradient(90deg, #06b6d4, #10b981)';

                  return (
                    <div key={label}>
                      {isRemainingSection && (
                        <div style={{
                          fontSize: '11.5px',
                          color: 'var(--gold-light)',
                          padding: '6px 0 10px',
                          marginBottom: '6px',
                          borderTop: '1px dashed rgba(212, 175, 55, 0.35)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}>
                          <span>📌 รายการเพิ่มเติมที่เหลือ (อันดับที่ {STATS_PREVIEW_LIMIT + 1} เป็นต้นไป)</span>
                        </div>
                      )}
                      <div style={{
                        padding: '10px 14px',
                        borderRadius: '8px',
                        background: idx < STATS_PREVIEW_LIMIT && !statModalSearch.trim() ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 255, 255, 0.015)',
                        border: '1px solid var(--border-glass)'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', fontSize: '13.5px', marginBottom: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                            <span style={{
                              minWidth: '28px',
                              height: '22px',
                              padding: '0 6px',
                              borderRadius: '6px',
                              background: idx < 3 ? 'rgba(212, 175, 55, 0.2)' : 'rgba(255, 255, 255, 0.08)',
                              color: idx < 3 ? 'var(--gold-primary)' : 'var(--text-dim)',
                              fontSize: '11.5px',
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0
                            }}>
                              #{idx + 1}
                            </span>
                            <span style={{ color: '#fff', fontWeight: 500, wordBreak: 'break-word' }}>{label}</span>
                          </div>
                          <span style={{ fontWeight: 700, color: countColor, whiteSpace: 'nowrap', flexShrink: 0 }}>
                            {count} เรื่อง ({percent}%)
                          </span>
                        </div>
                        <div style={{ width: '100%', height: '8px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                          <div style={{ width: `${percent}%`, height: '100%', background: barGradient, borderRadius: '4px' }}></div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '14px 24px',
              borderTop: '1px solid var(--border-glass)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'rgba(3, 16, 19, 0.95)',
              fontSize: '12.5px',
              color: 'var(--text-dim)'
            }}>
              <span>แสดง {filteredModalEntries.length} จากทั้งหมด {modalEntries.length} รายการ</span>
              <button
                type="button"
                onClick={() => setStatModalType(null)}
                className="btn btn-secondary btn-sm"
                style={{ padding: '6px 18px' }}
              >
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
    </PullToRefresh>
  );
}

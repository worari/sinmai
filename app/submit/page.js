// app/submit/page.js
'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import UnitAutocomplete from '@/components/UnitAutocomplete';
import { 
  FileCheck, 
  Upload, 
  CheckCircle2, 
  AlertCircle, 
  Shield, 
  ArrowLeft,
  Calendar,
  Building,
  User,
  HeartCrack,
  Paperclip,
  Info,
  MapPin,
  GitFork,
  Layers,
  ChevronRight,
  ExternalLink,
  Eye,
  Trash2,
  X,
  Clock,
  Save,
  FileEdit,
  Plus,
  Users
} from 'lucide-react';
import SampleDocumentViewer from '@/components/SampleDocumentViewer';
import { 
  MILITARY_RANKS, 
  PERSONNEL_TYPES, 
  MILITARY_UNITS, 
  REQUIRED_DOCUMENTS, 
  validateCitizenId, 
  formatCitizenId,
  formatThaiDate,
  getLevel1Units,
  getLevel2Units,
  getLevel3Units,
  findUnitById,
  getUnitBreadcrumb,
  validateAttachmentFile,
  MAX_FILE_SIZE_MB,
  getPersonnelTypeFromRank,
  getGenderFromRank,
  INCIDENT_TYPES,
  DRIVER_STATUSES,
  ALCOHOL_TEST_RESULTS,
  validateName,
  validateDateNotFuture,
  THAI_BANKS
} from '@/lib/thai-utils';
import { INITIAL_MILITARY_UNITS } from '@/lib/military-units';
import LocationPicker from '@/components/LocationPicker';
import { triggerStatusPopup } from '@/components/StatusModal';
import { CLAIM_STATUS } from '@/lib/constants';

export default function SubmitClaimPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [duplicateAlert, setDuplicateAlert] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);

  // Draft / Existing Claim Edit State
  const [isEditingDraft, setIsEditingDraft] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState(null);
  const [editingClaimStatus, setEditingClaimStatus] = useState(null);
  const [draftTrackingCode, setDraftTrackingCode] = useState('');
  const [savingDraft, setSavingDraft] = useState(false);
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [draftPopup, setDraftPopup] = useState(null); // { status: 'success' | 'error', title, message, trackingCode, casualtyName, uploadedDocsCount, isUpdate }

  const isEditingExistingClaim = Boolean(isEditingDraft && editingClaimStatus && editingClaimStatus !== 'DRAFT');

  // Form State
  const [formData, setFormData] = useState({
    reportDate: new Date().toISOString().split('T')[0],
    unitId: '',
    unitName: '',
    casualtyRank: 'ส.อ.',
    casualtyFirstName: '',
    casualtyLastName: '',
    casualtyCitizenId: '',
    casualtyBirthDate: '1995-01-01',
    lossDate: new Date().toISOString().split('T')[0],
    claimType: 'NORMAL', // ค่าเริ่มต้น: NORMAL ยามปกติ (60,000) หรือ HIGH_RISK เสี่ยงภัย (300,000)
    lossType: 'DECEASED', // DECEASED or DISABLED
    incidentType: 'ILLNESS', // ILLNESS (ป่วย), ACCIDENT (อุบัติเหตุ), COMBAT (การรบ/ปะทะ), OTHER (อื่นๆ)
    isDriver: 'YES', // YES (เป็นผู้ขับขี่), NO (ไม่ใช่ผู้ขับขี่)
    alcoholTestResult: 'NOT_EXCEEDED', // NOT_EXCEEDED (ไม่เกินที่กฎหมายกำหนด), EXCEEDED (เกิน), PENDING (รอผล), NOT_TESTED (ไม่ได้ตรวจ)
    personnelType: 'นายทหารประทวน',
    casualtyGender: 'ชาย',
    causeOfLoss: '',
    deathCertificateCause: '', // สาเหตุการเสียชีวิต (ตามใบมรณบัตร)
    disabledOrganDetail: '', // อวัยวะที่สูญเสีย (กรณีพิการทุพพลภาพ)
    lossSpecificCause: '', // ข้อมูลสาเหตุการสูญเสียเฉพาะกรณี (มรณบัตร / อวัยวะที่สูญเสีย)
    locationOfLoss: {
      lat: 14.0228,
      lng: 99.5328,
      street: 'ถ.แสงชูโต',
      subdistrict: 'ลาดหญ้า',
      district: 'เมืองกาญจนบุรี',
      province: 'กาญจนบุรี',
      fullAddress: 'ถ.แสงชูโต ต.ลาดหญ้า อ.เมืองกาญจนบุรี จ.กาญจนบุรี'
    },
    // ข้อมูลทายาท / ผู้รับเงินค่าสินไหม (เอกสารข้อ 11) - รองรับกรณีมีทายาท 1 หรือหลายคน
    heirs: [
      {
        id: 1,
        name: '',
        relation: 'คู่สมรส',
        percentage: 100,
        bank: '',
        bankAccount: '',
        phone: '',
        email: '',
        address: ''
      }
    ],
    heirName: '',
    heirBank: '',
    heirBankAccount: '',
    heirAddress: '',
    heirPhone: '',
    heirEmail: '',
    // รายงานสาเหตุความล่าช้า กรณีเสนอเรื่องเกิน 30 วัน (เอกสารข้อ 12)
    delayReason: ''
  });

  // จัดการข้อมูลทายาทหลายคน (เอกสารข้อ 11)
  const handleAddHeir = () => {
    setFormData((prev) => {
      const currentHeirs = Array.isArray(prev.heirs) && prev.heirs.length > 0 ? prev.heirs : [
        {
          id: 1,
          name: prev.heirName || '',
          relation: 'คู่สมรส',
          percentage: 100,
          bank: prev.heirBank || '',
          bankAccount: prev.heirBankAccount || '',
          phone: prev.heirPhone || '',
          email: prev.heirEmail || '',
          address: prev.heirAddress || ''
        }
      ];

      const newHeirCount = currentHeirs.length + 1;
      const defaultRelation = newHeirCount === 2 ? 'บุตร' : (newHeirCount === 3 ? 'บิดา' : 'มารดา');
      const updatedHeirs = [
        ...currentHeirs,
        {
          id: Date.now() + Math.random(),
          name: '',
          relation: defaultRelation,
          percentage: '',
          bank: '',
          bankAccount: '',
          phone: '',
          email: '',
          address: currentHeirs[0]?.address || ''
        }
      ];

      return {
        ...prev,
        heirs: updatedHeirs
      };
    });
  };

  const handleRemoveHeir = (indexToRemove) => {
    setFormData((prev) => {
      const currentHeirs = Array.isArray(prev.heirs) ? prev.heirs : [];
      if (currentHeirs.length <= 1) return prev;
      const updated = currentHeirs.filter((_, idx) => idx !== indexToRemove);
      const primary = updated[0] || {};
      return {
        ...prev,
        heirs: updated,
        heirName: updated.map((h) => h.name).filter(Boolean).join(', ') || primary.name || '',
        heirBank: primary.bank || '',
        heirBankAccount: primary.bankAccount || '',
        heirPhone: primary.phone || '',
        heirEmail: primary.email || '',
        heirAddress: primary.address || ''
      };
    });
  };

  const handleHeirChange = (index, field, value) => {
    setFormData((prev) => {
      const currentHeirs = Array.isArray(prev.heirs) && prev.heirs.length > 0 ? prev.heirs : [
        {
          id: 1,
          name: prev.heirName || '',
          relation: 'คู่สมรส',
          percentage: 100,
          bank: prev.heirBank || '',
          bankAccount: prev.heirBankAccount || '',
          phone: prev.heirPhone || '',
          email: prev.heirEmail || '',
          address: prev.heirAddress || ''
        }
      ];

      // Sanitization per field: เลขที่บัญชีไม่เกิน 15 หลัก, เบอร์โทรตัวเลข 10 หลัก
      let sanitizedValue = value;
      if (field === 'bankAccount') {
        sanitizedValue = String(value || '').replace(/\D/g, '').slice(0, 15);
      } else if (field === 'phone') {
        sanitizedValue = String(value || '').replace(/\D/g, '').slice(0, 10);
      }

      const updatedHeirs = currentHeirs.map((h, idx) => {
        if (idx === index) {
          return { ...h, [field]: sanitizedValue };
        }
        return h;
      });

      const primary = updatedHeirs[0] || {};
      return {
        ...prev,
        heirs: updatedHeirs,
        heirName: updatedHeirs.map((h) => h.name).filter(Boolean).join(', ') || primary.name || '',
        heirBank: primary.bank || '',
        heirBankAccount: primary.bankAccount || '',
        heirPhone: primary.phone || '',
        heirEmail: primary.email || '',
        heirAddress: primary.address || ''
      };
    });
  };

  const handleSplitEqualPercentage = () => {
    setFormData((prev) => {
      const currentHeirs = Array.isArray(prev.heirs) ? prev.heirs : [];
      if (currentHeirs.length === 0) return prev;
      const count = currentHeirs.length;
      const equalShare = Number((100 / count).toFixed(2));
      const updatedHeirs = currentHeirs.map((h, idx) => ({
        ...h,
        percentage: idx === count - 1 ? Number((100 - (equalShare * (count - 1))).toFixed(2)) : equalShare
      }));
      return {
        ...prev,
        heirs: updatedHeirs
      };
    });
  };

  // State เก็บรายการเอกสารแนบ 12 รายการ ตามระเบียบ ทบ.
  const [attachedDocs, setAttachedDocs] = useState(
    REQUIRED_DOCUMENTS.map((doc) => ({
      index: doc.index,
      name: doc.name,
      uploaded: false,
      fileName: '',
      fileUrl: '',
      fileSize: 0,
      note: doc.note || ''
    }))
  );

  // คำนวณจำนวนวันที่เสนอเรื่องนับจากวันสูญเสีย (กรณีเกิน 30 วัน)
  const calculateDaysOverdue = useCallback(() => {
    if (!formData.lossDate) return 0;
    const lossTime = new Date(formData.lossDate).getTime();
    const reportTime = formData.reportDate ? new Date(formData.reportDate).getTime() : Date.now();
    const diff = Math.floor((reportTime - lossTime) / (1000 * 60 * 60 * 24));
    return Math.max(0, diff);
  }, [formData.lossDate, formData.reportDate]);

  const daysOverdue = calculateDaysOverdue();
  const isOverdue30Days = daysOverdue > 30;

  // Auto-complete rank filter state
  const [rankInput, setRankInput] = useState('ส.อ.');
  const [filteredRanks, setFilteredRanks] = useState([]);
  const [showRankDropdown, setShowRankDropdown] = useState(false);

  // โครงสร้างหน่วย 3 ระดับ (ระดับ ทบ. -> ระดับ กองพล -> ระดับ กรม/กองพัน)
  const [allUnits, setAllUnits] = useState(INITIAL_MILITARY_UNITS);
  const [unitsLoading, setUnitsLoading] = useState(true);
  const [unitsError, setUnitsError] = useState('');
  const [level1Id, setLevel1Id] = useState('');
  const [level2Id, setLevel2Id] = useState('');
  const [level3Id, setLevel3Id] = useState('');
  const [subUnitName, setSubUnitName] = useState('');

  // ข้อมูลระบุตัวตนของผู้ใช้งานที่ล็อกอินจริงในระบบ (สำหรับแสดงผลผู้เสนอเรื่อง และผูกกับบันทึกคำร้อง)
  const currentUserDisplayName = 
    (currentUser?.name && !currentUser.name.includes('undefined'))
      ? currentUser.name
      : [currentUser?.rank, currentUser?.firstName, currentUser?.lastName].filter(Boolean).join(' ').trim() ||
        currentUser?.email ||
        'เจ้าหน้าที่ผู้เสนอเรื่อง';

  const currentUserUnitName = 
    currentUser?.unitName || 
    (currentUser?.unitId ? (allUnits.find((u) => u.id === currentUser.unitId)?.name || currentUser.unitId) : '') ||
    'หน่วยต้นสังกัด ทบ.';

  const currentUserPosition = currentUser?.position || '';
  const currentUserRoleBadge = 
    currentUser?.role === 'ADMIN' ? 'ผู้ดูแลระบบ (ADMIN)' :
    currentUser?.role === 'UNIT_OFFICER' ? 'เจ้าหน้าที่หน่วย' :
    currentUser?.role === 'KSP_OFFICER' ? 'เจ้าหน้าที่ กพ.ทบ.' :
    currentUser?.role === 'COMMANDER' ? 'ผู้บังคับบัญชา' :
    currentUser?.role === 'INSURANCE_REP' ? 'บ.ประกันภัย' :
    (currentUser?.role || '');

  // โหลดรายการหน่วยทั้งหมดจาก API (/api/units) เชื่อมโยงฐานข้อมูลจริง 860+ หน่วย
  const loadUnits = useCallback(async () => {
    setUnitsLoading(true);
    try {
      const res = await fetch('/api/units', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.units)) {
        throw new Error(data.message || 'ไม่สามารถโหลดโครงสร้างหน่วยได้');
      }
      setAllUnits(data.units);
      setUnitsError('');
      return data.units;
    } catch (err) {
      console.error('Fetch units failed', err);
      setUnitsError(err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูลโครงสร้างหน่วย');
      return [];
    } finally {
      setUnitsLoading(false);
    }
  }, []);

  const normalizeUserData = (rawUser) => {
    if (!rawUser) return null;
    const fullName = (rawUser.name && !rawUser.name.includes('undefined'))
      ? rawUser.name.trim()
      : [rawUser.rank, rawUser.firstName, rawUser.lastName].filter(Boolean).join(' ').trim();
    return {
      ...rawUser,
      name: fullName || 'เจ้าหน้าที่ ทบ.'
    };
  };

  // โหลดรายการหน่วยทั้งหมดจาก API และผูกกับสังกัดผู้ใช้งาน หรือโหลดข้อมูลแบบร่าง (ถ้ามี draftId)
  useEffect(() => {
    let cancelled = false;
    let activeUser = null;
    const saved = localStorage.getItem('rta_user');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        activeUser = normalizeUserData(parsed);
        setCurrentUser(activeUser);
      } catch (e) {}
    }

    const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const targetDraftId = urlParams ? (urlParams.get('editId') || urlParams.get('draftId') || urlParams.get('id')) : null;

    // หากเปิดมาจากปุ่มแก้ไขร่าง ให้ตั้งสถานะ Draft ทันทีป้องกันฟอร์มว่างหรือถูกส่งเป็นคำร้องใหม่
    if (targetDraftId) {
      setIsEditingDraft(true);
      setEditingDraftId(targetDraftId);
      setLoadingDraft(true);
    }

    // โหลด session ผู้ใช้งานจริงและรายการหน่วยพร้อมกัน ป้องกัน Race Condition ที่ทำให้สังกัดถูกเขียนทับ
    const sessionPromise = fetch('/api/auth/session', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data?.authenticated && data?.user) {
          const verifiedUser = normalizeUserData(data.user);
          if (!cancelled) setCurrentUser(verifiedUser);
          try {
            localStorage.setItem('rta_user', JSON.stringify(verifiedUser));
          } catch (e) {}
          return verifiedUser;
        }
        return activeUser;
      })
      .catch(() => activeUser);

    if (targetDraftId) {
      // โหลดแบบร่างทันทีควบคู่กับรายการหน่วย (ไม่ต้องรอ 860+ หน่วยเสร็จก่อนจึงเริ่มโหลดร่าง)
      Promise.all([
        sessionPromise.then((resolvedUser) => {
          if (cancelled) return null;
          return loadDraftClaim(targetDraftId, resolvedUser || activeUser, INITIAL_MILITARY_UNITS);
        }),
        loadUnits()
      ]).then(([loadedClaim, fetchedUnits]) => {
        if (cancelled) return;
        const list = fetchedUnits && fetchedUnits.length > 0 ? fetchedUnits : INITIAL_MILITARY_UNITS;
        if (loadedClaim) {
          const savedUnitId = loadedClaim.unitId || loadedClaim.unitLevel3Id || loadedClaim.unitLevel2Id || loadedClaim.unitLevel1Id || '';
          resolveInitialUnitHierarchy(savedUnitId, list, {
            preserveSubUnit: loadedClaim.subUnitName || '',
            fallbackUnitName: loadedClaim.unitName || '',
            fallbackUnitPath: loadedClaim.unitPath || '',
            fallbackL1: loadedClaim.unitLevel1Id || '',
            fallbackL2: loadedClaim.unitLevel2Id || '',
            fallbackL3: loadedClaim.unitLevel3Id || '',
            allowDefaultFallback: false
          });
        }
      });
    } else {
      Promise.all([sessionPromise, loadUnits()]).then(([resolvedUser, fetchedUnits]) => {
        if (cancelled) return;
        const effectiveUser = resolvedUser || activeUser;
        const list = fetchedUnits && fetchedUnits.length > 0 ? fetchedUnits : INITIAL_MILITARY_UNITS;

        // กรณีสร้างคำร้องใหม่ ให้ผูกสังกัดตามสิทธิ์ผู้ใช้งานที่ล็อกอินจริง
        if (effectiveUser?.unitId || effectiveUser?.unitName) {
          resolveInitialUnitHierarchy(effectiveUser.unitId || '', list, {
            fallbackUnitName: effectiveUser.unitName || '',
            allowDefaultFallback: false
          });
        }
      });
    }

    const handleFocus = () => loadUnits();
    const handleAuthChange = () => {
      const freshSaved = localStorage.getItem('rta_user');
      if (freshSaved) {
        try {
          const parsed = JSON.parse(freshSaved);
          setCurrentUser(normalizeUserData(parsed));
        } catch (e) {}
      }
    };

    window.addEventListener('focus', handleFocus);
    window.addEventListener('rta_auth_change', handleAuthChange);
    window.addEventListener('storage', handleAuthChange);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('rta_auth_change', handleAuthChange);
      window.removeEventListener('storage', handleAuthChange);
    };
  }, [loadUnits]);

  const loadDraftClaim = async (draftId, user, unitsList = allUnits) => {
    setLoadingDraft(true);
    try {
      // โหลดแบบร่างโหมด Lightweight (<30ms ไม่ดึง Base64 ขนาดใหญ่มาให้ช้าหรือ Timeout)
      // ไฟล์แนบเดิมจะถูกคงไว้ที่เซิร์ฟเวอร์อัตโนมัติ และกดพรีวิวรายข้อแบบ On-Demand ผ่าน /api/claims/[id]/document
      const queryParams = new URLSearchParams();
      if (user?.id) queryParams.set('userId', user.id);
      const qs = queryParams.toString();
      const res = await fetch(`/api/claims/${encodeURIComponent(draftId)}${qs ? `?${qs}` : ''}`, {
        cache: 'no-store',
        credentials: 'include',
        headers: user?.id ? { 'x-user-id': user.id } : {}
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.claim) {
        throw new Error(data.message || 'ไม่สามารถโหลดข้อมูลแบบร่างได้');
      }

      const c = data.claim;
      setIsEditingDraft(true);
      setEditingDraftId(c.id);
      setEditingClaimStatus(c.status || 'DRAFT');
      setDraftTrackingCode(c.trackingCode);

      const savedUnitId = c.unitId || c.unitLevel3Id || c.unitLevel2Id || c.unitLevel1Id || user?.unitId || '';
      const savedUnitName = c.unitName || user?.unitName || '';
      const savedSubUnit = c.subUnitName || '';

      setFormData((prev) => ({
        ...prev,
        reportDate: c.reportDate || new Date().toISOString().split('T')[0],
        unitId: savedUnitId,
        unitName: savedUnitName,
        unitPath: c.unitPath || '',
        unitLevel1Id: c.unitLevel1Id || '',
        unitLevel1Name: c.unitLevel1Name || '',
        unitLevel2Id: c.unitLevel2Id || '',
        unitLevel2Name: c.unitLevel2Name || '',
        unitLevel3Id: c.unitLevel3Id || '',
        unitLevel3Name: c.unitLevel3Name || '',
        subUnitName: savedSubUnit,
        casualtyRank: c.casualtyRank || 'ส.อ.',
        casualtyFirstName: c.casualtyFirstName || '',
        casualtyLastName: c.casualtyLastName || '',
        casualtyCitizenId: c.casualtyCitizenId || '',
        casualtyBirthDate: c.casualtyBirthDate || '1995-01-01',
        lossDate: c.lossDate || new Date().toISOString().split('T')[0],
        claimType: c.claimType || 'NORMAL',
        lossType: c.lossType || 'DECEASED',
        incidentType: c.incidentType || 'ILLNESS',
        isDriver: c.isDriver || 'YES',
        alcoholTestResult: c.alcoholTestResult || 'NOT_EXCEEDED',
        personnelType: c.personnelType || 'นายทหารประทวน',
        casualtyGender: c.casualtyGender || 'ชาย',
        causeOfLoss: c.causeOfLoss || '',
        deathCertificateCause: c.deathCertificateCause || '',
        disabledOrganDetail: c.disabledOrganDetail || '',
        lossSpecificCause: c.lossSpecificCause || '',
        locationOfLoss: c.locationOfLoss || prev.locationOfLoss,
        heirs: Array.isArray(c.heirs) && c.heirs.length > 0 
          ? c.heirs 
          : [
              {
                id: 1,
                name: c.heirName || prev.heirName || '',
                relation: c.heirRelation || 'คู่สมรส',
                percentage: 100,
                bank: c.heirBank || prev.heirBank || '',
                bankAccount: c.heirBankAccount || prev.heirBankAccount || '',
                phone: c.heirPhone || prev.heirPhone || '',
                email: c.heirEmail || prev.heirEmail || '',
                address: c.heirAddress || prev.heirAddress || ''
              }
            ],
        heirName: c.heirName || prev.heirName || '',
        heirBank: c.heirBank || prev.heirBank || '',
        heirBankAccount: c.heirBankAccount || prev.heirBankAccount || '',
        heirAddress: c.heirAddress || prev.heirAddress || '',
        heirPhone: c.heirPhone || prev.heirPhone || '',
        heirEmail: c.heirEmail || prev.heirEmail || '',
        delayReason: c.delayReason || prev.delayReason || ''
      }));

      if (c.casualtyRank) {
        setRankInput(c.casualtyRank);
      }

      setSubUnitName(savedSubUnit);

      // นำไฟล์เอกสารที่เคยแนบไว้กลับมาใส่ใน state (คงสถานะ hasFileData เพื่อพรีวิว On-Demand และไม่ส่ง Base64 ซ้ำตอน PUT)
      if (Array.isArray(c.documents) && c.documents.length > 0) {
        setAttachedDocs((prev) =>
          prev.map((docDef) => {
            const found = c.documents.find((d) => d.index === docDef.index);
            if (found && found.uploaded) {
              return {
                ...docDef,
                uploaded: true,
                fileName: found.fileName,
                fileUrl: found.fileUrl,
                fileData: found.fileData || null,
                hasFileData: Boolean(found.hasFileData || found.fileData),
                fileSize: found.fileSize || 0,
                status: found.status || 'PENDING',
                comment: found.comment || ''
              };
            }
            return docDef;
          })
        );
      }

      // คืนค่าโครงสร้างหน่วยตามที่บันทึกไว้ในแบบร่าง โดยห้ามเขียนทับกลับเป็น พล.ร.9
      resolveInitialUnitHierarchy(savedUnitId, unitsList, {
        preserveSubUnit: savedSubUnit,
        fallbackUnitName: savedUnitName,
        fallbackUnitPath: c.unitPath || '',
        fallbackL1: c.unitLevel1Id || '',
        fallbackL2: c.unitLevel2Id || '',
        fallbackL3: c.unitLevel3Id || '',
        allowDefaultFallback: false
      });
      return c;
    } catch (err) {
      console.error(err);
      setErrorMsg('เกิดข้อผิดพลาดในการโหลดแบบร่าง: ' + err.message);
      return null;
    } finally {
      setLoadingDraft(false);
    }
  };

  // ค้นหาหน่วยแบบยืดหยุ่น (รองรับทั้ง id, code, name, shortName)
  const findUnitFlexible = (targetValue, unitsList = allUnits, fallbackName = '') => {
    const list = unitsList && unitsList.length > 0 ? unitsList : allUnits;
    if (targetValue) {
      const exact = findUnitById(targetValue, list);
      if (exact) return exact;
      const byCodeOrName = list.find(
        (u) => u && (u.code === targetValue || u.name === targetValue || u.shortName === targetValue)
      );
      if (byCodeOrName) return byCodeOrName;
    }
    if (fallbackName) {
      const byFallback = list.find(
        (u) => u && (u.name === fallbackName || u.shortName === fallbackName || u.code === fallbackName)
      );
      if (byFallback) return byFallback;
    }
    return null;
  };

  const resolveInitialUnitHierarchy = (
    targetUnitId,
    unitsList = allUnits,
    {
      preserveSubUnit = undefined,
      fallbackUnitName = '',
      fallbackUnitPath = '',
      fallbackL1 = '',
      fallbackL2 = '',
      fallbackL3 = '',
      allowDefaultFallback = false
    } = {}
  ) => {
    const list = unitsList && unitsList.length > 0 ? unitsList : allUnits;
    const effectiveSub = preserveSubUnit !== undefined ? preserveSubUnit : subUnitName;
    const unit = findUnitFlexible(targetUnitId, list, fallbackUnitName);
    let l1 = '';
    let l2 = '';
    let l3 = '';

    if (unit) {
      const lvl = Number(unit.level) || 3;
      if (lvl === 3) {
        l3 = unit.id;
        l2 = unit.parentId || '';
        const parentL2 = findUnitById(l2, list);
        if (parentL2) {
          if (Number(parentL2.level) === 1) {
            l1 = parentL2.id;
            l2 = '';
          } else {
            l1 = parentL2.parentId || '';
          }
        }
      } else if (lvl === 2) {
        l2 = unit.id;
        l1 = unit.parentId || '';
        l3 = '';
      } else {
        l1 = unit.id;
        l2 = '';
        l3 = '';
      }

      // ไล่สายการบังคับบัญชาขึ้นไปหาระดับ 1 หากยังว่าง
      if (!l1) {
        let curr = unit;
        const visited = new Set([curr.id]);
        while (curr.parentId && !visited.has(curr.parentId)) {
          visited.add(curr.parentId);
          const p = findUnitById(curr.parentId, list);
          if (!p) break;
          if (Number(p.level) === 1) {
            l1 = p.id;
            break;
          }
          curr = p;
        }
      }

      setLevel1Id(l1);
      setLevel2Id(l2);
      setLevel3Id(l3);
      updateFormUnit(l1, l2, l3, effectiveSub, list, unit);
      return;
    }

    // กรณีไม่พบในรายการหน่วย (หรือหน่วยถูกบันทึกแบบกำหนดเอง): คงค่าเดิมของแบบร่าง/ผู้ใช้ไว้ ห้ามรีเซ็ตเป็น พล.ร.9
    if (targetUnitId || fallbackUnitName || fallbackL1 || fallbackL2 || fallbackL3) {
      setLevel1Id(fallbackL1 || '');
      setLevel2Id(fallbackL2 || '');
      setLevel3Id(fallbackL3 || '');
      setFormData((prev) => ({
        ...prev,
        unitId: targetUnitId || prev.unitId || '',
        unitName: fallbackUnitName || prev.unitName || '',
        unitLevel1Id: fallbackL1 || prev.unitLevel1Id || '',
        unitLevel2Id: fallbackL2 || prev.unitLevel2Id || '',
        unitLevel3Id: fallbackL3 || prev.unitLevel3Id || '',
        subUnitName: effectiveSub || '',
        unitPath: fallbackUnitPath || fallbackUnitName || prev.unitPath || ''
      }));
      return;
    }

    if (allowDefaultFallback && list.length > 0) {
      const firstL1 = getLevel1Units(list)[0];
      if (firstL1) {
        setLevel1Id(firstL1.id);
        setLevel2Id('');
        setLevel3Id('');
        updateFormUnit(firstL1.id, '', '', effectiveSub, list, firstL1);
      }
    }
  };

  const updateFormUnit = (l1, l2, l3, sub, unitsList = allUnits, explicitUnit = null) => {
    const list = unitsList && unitsList.length > 0 ? unitsList : allUnits;
    const l1Obj = findUnitById(l1, list);
    const l2Obj = findUnitById(l2, list);
    const l3Obj = findUnitById(l3, list);

    const activeObj = explicitUnit || l3Obj || l2Obj || l1Obj;
    const finalUnitId = activeObj?.id || l3 || l2 || l1;
    const finalUnitName = activeObj?.name || 'กองทัพบก';

    const pathParts = [];
    if (l1Obj) pathParts.push(l1Obj.shortName || l1Obj.name);
    if (l2Obj) pathParts.push(l2Obj.shortName || l2Obj.name);
    if (l3Obj) pathParts.push(l3Obj.shortName || l3Obj.name);
    if (sub && sub.trim()) pathParts.push(sub.trim());

    let unitPath = pathParts.join(' ➔ ');
    if (!unitPath && activeObj) {
      unitPath = getUnitBreadcrumb(activeObj.id, list);
      if (sub && sub.trim()) unitPath += ` ➔ ${sub.trim()}`;
    }

    setFormData((prev) => ({
      ...prev,
      unitId: finalUnitId,
      unitName: finalUnitName,
      unitLevel1Id: l1,
      unitLevel1Name: l1Obj?.name || '',
      unitLevel2Id: l2,
      unitLevel2Name: l2Obj?.name || '',
      unitLevel3Id: l3,
      unitLevel3Name: l3Obj?.name || '',
      subUnitName: sub || '',
      unitPath
    }));
  };

  // เลือกหน่วยจาก UnitAutocomplete (รูปแบบเดียวกับหน้าลงทะเบียน)
  const handleUnitSelect = (selectedUnit) => {
    if (!selectedUnit) {
      setFormData((prev) => ({
        ...prev,
        unitId: '',
        unitName: '',
        unitPath: ''
      }));
      return;
    }

    let l1 = '';
    let l2 = '';
    let l3 = '';

    const lvl = Number(selectedUnit.level) || 3;
    if (lvl === 3) {
      l3 = selectedUnit.id;
      l2 = selectedUnit.parentId || '';
      const parentL2 = findUnitById(l2, allUnits);
      if (parentL2) {
        if (Number(parentL2.level) === 1) {
          l1 = parentL2.id;
          l2 = '';
        } else {
          l1 = parentL2.parentId || '';
        }
      }
    } else if (lvl === 2) {
      l2 = selectedUnit.id;
      l1 = selectedUnit.parentId || '';
      l3 = '';
    } else {
      l1 = selectedUnit.id;
      l2 = '';
      l3 = '';
    }

    if (!l1) {
      let curr = selectedUnit;
      const visited = new Set([curr.id]);
      while (curr.parentId && !visited.has(curr.parentId)) {
        visited.add(curr.parentId);
        const p = findUnitById(curr.parentId, allUnits);
        if (!p) break;
        if (Number(p.level) === 1) {
          l1 = p.id;
          break;
        }
        curr = p;
      }
    }

    setLevel1Id(l1);
    setLevel2Id(l2);
    setLevel3Id(l3);
    updateFormUnit(l1, l2, l3, subUnitName, allUnits, selectedUnit);
  };

  const handleLevel1Change = (newL1) => {
    setLevel1Id(newL1);
    const availableL2 = getLevel2Units(newL1, allUnits);
    const nextL2 = availableL2.length > 0 ? availableL2[0].id : '';
    setLevel2Id(nextL2);

    let nextL3 = '';
    if (nextL2) {
      const availableL3 = getLevel3Units(nextL2, allUnits);
      nextL3 = availableL3.length > 0 ? availableL3[0].id : '';
    }
    setLevel3Id(nextL3);

    updateFormUnit(newL1, nextL2, nextL3, subUnitName, allUnits);
  };

  const handleLevel2Change = (newL2) => {
    setLevel2Id(newL2);
    let nextL3 = '';
    if (newL2) {
      const availableL3 = getLevel3Units(newL2, allUnits);
      nextL3 = availableL3.length > 0 ? availableL3[0].id : '';
    }
    setLevel3Id(nextL3);

    updateFormUnit(level1Id, newL2, nextL3, subUnitName, allUnits);
  };

  const handleLevel3Change = (newL3) => {
    setLevel3Id(newL3);
    updateFormUnit(level1Id, level2Id, newL3, subUnitName, allUnits);
  };

  const handleSubUnitChange = (sub) => {
    setSubUnitName(sub);
    const activeUnit = findUnitFlexible(formData.unitId, allUnits, formData.unitName);
    updateFormUnit(level1Id, level2Id, level3Id, sub, allUnits, activeUnit);
  };

  const handleCitizenIdChange = async (val) => {
    const clean = val.replace(/\D/g, '').slice(0, 13);
    setFormData((prev) => ({ ...prev, casualtyCitizenId: clean }));
    setDuplicateAlert(null);
    setErrorMsg('');

    if (clean.length === 13) {
      if (validateCitizenId(clean)) {
        try {
          const res = await fetch(`/api/claims?checkCitizenId=${clean}`);
          const data = await res.json();
          if (data.isDuplicate) {
            setDuplicateAlert({
              trackingCode: data.trackingCode,
              casualtyName: data.casualtyName,
              unitName: data.unitName
            });
            setErrorMsg(`ห้ามยื่นเรื่องซ้ำ: เลขประจำตัวประชาชน ${formatCitizenId(clean)} เคยมีการยื่นเสนอเรื่องแล้ว (${data.trackingCode}) โดย ${data.unitName}`);
          }
        } catch (e) {
          console.error(e);
        }
      }
    }
  };

  const handleRankChange = (val) => {
    setRankInput(val);
    const autoType = getPersonnelTypeFromRank(val);
    const autoGender = getGenderFromRank(val);
    setFormData((prev) => ({ 
      ...prev, 
      casualtyRank: val,
      personnelType: autoType,
      ...(autoGender ? { casualtyGender: autoGender } : {})
    }));
    if (val.trim()) {
      const matched = MILITARY_RANKS.filter((r) => r.toLowerCase().includes(val.toLowerCase()));
      setFilteredRanks(matched);
      setShowRankDropdown(true);
    } else {
      setFilteredRanks(MILITARY_RANKS);
      setShowRankDropdown(false);
    }
  };

  const selectRank = (rank) => {
    setRankInput(rank);
    const autoType = getPersonnelTypeFromRank(rank);
    const autoGender = getGenderFromRank(rank);
    setFormData((prev) => ({ 
      ...prev, 
      casualtyRank: rank,
      personnelType: autoType,
      ...(autoGender ? { casualtyGender: autoGender } : {})
    }));
    setShowRankDropdown(false);
  };

  const handleFileUpload = (docIndex, e) => {
    const file = e.target.files[0];
    if (!file) return;

    // ตรวจสอบความปลอดภัยและขนาดไฟล์ (ป้องกันไฟล์สั่งรัน .exe และจำกัดไม่เกิน 10MB)
    const validation = validateAttachmentFile(file);
    if (!validation.valid) {
      triggerStatusPopup({
        type: 'danger',
        title: 'ไม่อนุญาตให้อัปโหลดไฟล์นี้',
        message: validation.error
      });
      setErrorMsg(validation.error);
      e.target.value = '';
      return;
    }

    setErrorMsg('');

    const reader = new FileReader();
    reader.onload = (event) => {
      const fileData = event.target?.result;
      const updatedInfo = {
        uploaded: true,
        fileName: file.name,
        fileUrl: `/uploads/${file.name}`,
        fileData: fileData,
        fileSize: file.size,
        status: 'PENDING'
      };

      setAttachedDocs((prev) =>
        prev.map((d) =>
          d.index === docIndex
            ? {
                ...d,
                ...updatedInfo
              }
            : d
        )
      );

      if (previewDoc && previewDoc.index === docIndex) {
        setPreviewDoc((prev) => ({
          ...prev,
          ...updatedInfo
        }));
      }

      triggerStatusPopup({
        type: 'success',
        title: 'แนบเอกสารสำเร็จ',
        message: `แนบไฟล์ "${file.name}" (${(file.size / (1024 * 1024)).toFixed(2)} MB) สำหรับเอกสารข้อที่ ${docIndex} เรียบร้อยแล้ว ตรวจสอบผ่านตามเกณฑ์ความปลอดภัย`
      });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveFile = (docIndex) => {
    const docToRemove = attachedDocs.find((d) => d.index === docIndex);
    setAttachedDocs((prev) =>
      prev.map((d) =>
        d.index === docIndex
          ? {
              ...d,
              uploaded: false,
              fileName: '',
              fileUrl: '',
              fileData: null,
              fileSize: 0,
              status: 'PENDING'
            }
          : d
      )
    );

    if (previewDoc && previewDoc.index === docIndex) {
      setPreviewDoc(null);
    }

    triggerStatusPopup({
      type: 'warning',
      title: 'ลบเอกสารแนบเรียบร้อย',
      message: `ลบไฟล์แนบของ "${docToRemove?.name || `เอกสารข้อที่ ${docIndex}`}" เรียบร้อยแล้ว สามารถกดแนบไฟล์ใหม่ได้ทันที`
    });
  };

  const handleOpenPreviewDoc = (doc) => {
    const currentDoc = attachedDocs.find((d) => d.index === doc.index) || doc;
    setPreviewDoc(currentDoc);
  };

  const handleDownloadDoc = (doc) => {
    if (!doc) return;
    if (doc.fileData) {
      const a = document.createElement('a');
      a.href = doc.fileData;
      a.download = doc.fileName || `${doc.name || 'document'}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else if (editingDraftId && doc.uploaded && doc.index) {
      const a = document.createElement('a');
      a.href = `/api/claims/${encodeURIComponent(editingDraftId)}/document?docIndex=${doc.index}&download=1`;
      a.download = doc.fileName || `${doc.name || 'document'}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      const content = `เอกสารแนบทางราชการ กองทัพบก\nเอกสาร: ${doc.name || doc.title}\nไฟล์แนบ: ${doc.fileName || 'doc_attached.pdf'}\nผู้เสนอเรื่อง: ${currentUserDisplayName} (${currentUserUnitName})\nกำลังพล: ${formData.casualtyRank} ${formData.casualtyFirstName} ${formData.casualtyLastName}\nสังกัด: ${formData.unitName}`;
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName || `doc_${doc.index || 'attached'}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  const parseJsonSafe = async (res) => {
    if (res.status === 413) {
      throw new Error('ขนาดไฟล์แนบรวมใหญ่เกินขีดจำกัดของเซิร์ฟเวอร์ (413) กรุณาลดขนาดไฟล์หรือบันทึกทีละส่วน');
    }
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`เซิร์ฟเวอร์ตอบกลับผิดพลาด (HTTP ${res.status})`);
    }
  };

  // บันทึกร่างคำร้อง (กรณีรอรวบรวมเอกสารอื่นเพิ่มเติม สามารถบันทึกไว้แล้วกลับมาทำต่อได้)
  const handleSaveDraft = async (e) => {
    if (e) e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    // สำหรับบันทึกแบบร่าง ขอเพียงมีชื่อหรือนามสกุลอย่างน้อย 1 ช่อง เพื่อใช้แสดงในการ์ด/ตารางค้นหา
    if (!formData.casualtyFirstName && !formData.casualtyLastName) {
      const msg = 'กรุณากรอกชื่อหรือนามสกุลของผู้สูญเสียอย่างน้อย 1 ช่อง เพื่อบันทึกแบบร่างสำหรับกลับมาค้นหาแก้ไข';
      setErrorMsg(msg);
      setDraftPopup({
        status: 'error',
        title: 'ยังไม่สามารถบันทึกแบบร่างได้',
        message: msg
      });
      return;
    }

    // ตรวจสอบความปลอดภัยของไฟล์แนบ (ถ้ามีไฟล์อัปโหลดไว้)
    for (const doc of attachedDocs) {
      if (doc.uploaded && doc.fileName) {
        const val = validateAttachmentFile({ name: doc.fileName, size: doc.fileSize });
        if (!val.valid) {
          const msg = `เอกสารข้อที่ ${doc.index} (${doc.name}): ${val.error}`;
          setErrorMsg(msg);
          setDraftPopup({
            status: 'error',
            title: 'พบไฟล์แนบไม่ผ่านเกณฑ์ความปลอดภัย',
            message: msg
          });
          return;
        }
      }
    }

    setSavingDraft(true);

    try {
      const specificCause = (
        formData.lossSpecificCause || 
        (formData.lossType === 'DECEASED' ? formData.deathCertificateCause : formData.disabledOrganDetail) || 
        formData.deathCertificateCause || 
        formData.disabledOrganDetail || 
        ''
      ).trim();

      const resolvedUnitId = formData.unitId || currentUser?.unitId || '';
      const resolvedUnitName = formData.unitName || currentUser?.unitName || currentUserUnitName || '';

      const claimPayload = {
        ...formData,
        unitId: resolvedUnitId,
        unitName: resolvedUnitName,
        reporterId: currentUser?.id || undefined,
        reporterName: currentUserDisplayName,
        reporterUnit: currentUserUnitName,
        reporterPosition: currentUserPosition,
        reporterPhone: currentUser?.phone || '',
        reporterEmail: currentUser?.email || '',
        incidentType: formData.incidentType,
        isDriver: formData.incidentType === 'ACCIDENT' ? formData.isDriver : null,
        alcoholTestResult: formData.incidentType === 'ACCIDENT' ? formData.alcoholTestResult : null,
        lossSpecificCause: specificCause,
        deathCertificateCause: formData.lossType === 'DECEASED' ? specificCause : (formData.deathCertificateCause || ''),
        disabledOrganDetail: formData.lossType === 'DISABLED' ? specificCause : '',
        documents: attachedDocs
      };

      let res, resData;
      if (isEditingDraft && editingDraftId) {
        res = await fetch(`/api/claims/${editingDraftId}`, {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser?.id || undefined,
            claimData: claimPayload,
            submitNow: false
          })
        });
        resData = await parseJsonSafe(res);
      } else {
        res = await fetch('/api/claims', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser?.id || undefined,
            claimData: claimPayload,
            isDraft: true
          })
        });
        resData = await parseJsonSafe(res);
      }

      if (!res.ok || !resData.success) {
        throw new Error(resData.message || 'เกิดข้อผิดพลาดในการบันทึกแบบร่าง');
      }

      // เคลียร์ Base64 ที่ส่งขึ้นเซิร์ฟเวอร์แล้วออกจากหน่วยความจำฝั่ง Client เพื่อไม่ให้ส่งซ้ำในการบันทึก/ส่งเรื่องครั้งถัดไป
      setAttachedDocs((prev) =>
        prev.map((d) => (d.uploaded && d.fileData ? { ...d, fileData: null, hasFileData: true } : d))
      );

      const savedClaim = resData.claim;
      const wasUpdate = Boolean(isEditingDraft && editingDraftId);
      const uploadedDocsCount = attachedDocs.filter((d) => d.uploaded).length;
      setSuccessMsg(`บันทึกแบบร่างเรียบร้อยแล้ว! เลขที่แบบร่าง: ${savedClaim.trackingCode} (สถานะ: ยังไม่ส่งเรื่องไป กพ.ทบ.)`);

      // แสดง Modal Popup แจ้งเตือนผลการบันทึกแบบร่างและย้ำว่ายังไม่ได้ส่งเรื่องไป กพ.ทบ.
      setDraftPopup({
        status: 'success',
        isUpdate: wasUpdate,
        title: wasUpdate ? 'บันทึกแบบร่างต่อสำเร็จ (ยังไม่ส่งเรื่องไป กพ.ทบ.)' : 'บันทึกร่างคำร้องสำเร็จ (ยังไม่ส่งเรื่องไป กพ.ทบ.)',
        message: `ระบบได้บันทึกข้อมูลและเอกสารที่แนบไว้ในแบบร่าง "${savedClaim.trackingCode}" เรียบร้อยแล้ว`,
        trackingCode: savedClaim.trackingCode,
        casualtyName: `${savedClaim.casualtyRank || ''} ${savedClaim.casualtyFirstName || ''} ${savedClaim.casualtyLastName || ''}`.trim(),
        uploadedDocsCount
      });

      if (!isEditingDraft) {
        setIsEditingDraft(true);
        setEditingDraftId(savedClaim.id);
        setDraftTrackingCode(savedClaim.trackingCode);
      }
    } catch (err) {
      setErrorMsg(err.message);
      setDraftPopup({
        status: 'error',
        title: 'บันทึกแบบร่างไม่สำเร็จ',
        message: err.message || 'เกิดข้อผิดพลาดในการบันทึกแบบร่าง กรุณาลองใหม่อีกครั้ง'
      });
    } finally {
      setSavingDraft(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const failValidation = (msg) => {
      setErrorMsg(msg);
      triggerStatusPopup({
        type: 'warning',
        title: isEditingExistingClaim ? 'ยังไม่สามารถบันทึกการแก้ไขได้' : 'ยังไม่สามารถยื่นเสนอเรื่องได้',
        message: msg
      });
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    // โหมดแก้ไขคำร้องที่ยื่นเข้าสู่ระบบแล้ว (กดจากปุ่มดินสอหน้า /claims)
    if (isEditingExistingClaim && editingDraftId) {
      if (!formData.casualtyFirstName || !formData.casualtyLastName) {
        failValidation('กรุณากรอกชื่อและนามสกุลของผู้สูญเสีย');
        return;
      }
      if (!validateName(formData.casualtyFirstName) || !validateName(formData.casualtyLastName)) {
        failValidation('ชื่อและนามสกุลของผู้สูญเสียต้องมีอย่างน้อย 2 ตัวอักษร และต้องไม่มีตัวเลขหรือสัญลักษณ์พิเศษ');
        return;
      }
      if (formData.casualtyCitizenId && !validateCitizenId(formData.casualtyCitizenId)) {
        failValidation('เลขประจำตัวประชาชนผู้สูญเสีย 13 หลักไม่ถูกต้องตามหลักตรวจสอบทางการ (Mod 11 Checksum)');
        return;
      }

      setSubmitting(true);
      try {
        const specificCause = (
          formData.lossSpecificCause ||
          (formData.lossType === 'DECEASED' ? formData.deathCertificateCause : formData.disabledOrganDetail) ||
          formData.deathCertificateCause ||
          formData.disabledOrganDetail ||
          ''
        ).trim();

        const resolvedUnitId = formData.unitId || currentUser?.unitId || '';
        const resolvedUnitName = formData.unitName || currentUser?.unitName || currentUserUnitName || '';

        const claimPayload = {
          ...formData,
          unitId: resolvedUnitId,
          unitName: resolvedUnitName,
          incidentType: formData.incidentType,
          isDriver: formData.incidentType === 'ACCIDENT' ? formData.isDriver : null,
          alcoholTestResult: formData.incidentType === 'ACCIDENT' ? formData.alcoholTestResult : null,
          lossSpecificCause: specificCause,
          deathCertificateCause: formData.lossType === 'DECEASED' ? specificCause : (formData.deathCertificateCause || ''),
          disabledOrganDetail: formData.lossType === 'DISABLED' ? specificCause : '',
          documents: attachedDocs
        };

        const res = await fetch(`/api/claims/${editingDraftId}`, {
          method: 'PUT',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...(currentUser?.id ? { 'x-user-id': currentUser.id } : {})
          },
          body: JSON.stringify({
            userId: currentUser?.id || undefined,
            claimData: claimPayload,
            submitNow: false
          })
        });
        const resData = await parseJsonSafe(res);
        if (!res.ok || !resData.success) {
          throw new Error(resData.message || 'เกิดข้อผิดพลาดในการบันทึกการแก้ไขข้อมูลคำร้อง');
        }

        setAttachedDocs((prev) =>
          prev.map((d) => (d.uploaded && d.fileData ? { ...d, fileData: null, hasFileData: true } : d))
        );
        setSuccessMsg(`บันทึกการแก้ไขข้อมูลคำร้องเลขที่ ${resData.claim.trackingCode} เรียบร้อยแล้ว`);

        triggerStatusPopup({
          type: 'success',
          title: 'บันทึกการแก้ไขข้อมูลคำร้องสำเร็จ',
          message: `ปรับปรุงข้อมูลคำร้องเลขที่ ${resData.claim.trackingCode} เรียบร้อยแล้ว (คงสถานะคำร้องเดิมไว้)`,
          trackingCode: resData.claim.trackingCode,
          casualtyName: `${resData.claim.casualtyRank || ''} ${resData.claim.casualtyFirstName || ''} ${resData.claim.casualtyLastName || ''}`.trim(),
          action: 'แก้ไขข้อมูลคำร้อง (Full Form Update)',
          by: `${currentUserDisplayName} (${currentUserUnitName})`,
          ref: resData.claim.trackingCode
        });

        router.refresh();
        setTimeout(() => {
          router.push('/claims');
        }, 1400);
      } catch (err) {
        failValidation(err.message || 'เกิดข้อผิดพลาดในการบันทึกการแก้ไข');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Validation
    if (!formData.unitId) {
      failValidation('กรุณาพิมพ์ค้นหาหรือคลิกเลือกหน่วยสังกัดของผู้สูญเสียจากรายการโครงสร้างหน่วย');
      return;
    }

    if (!formData.casualtyFirstName || !formData.casualtyLastName) {
      failValidation('กรุณากรอกชื่อและนามสกุลของผู้สูญเสีย');
      return;
    }

    if (!validateName(formData.casualtyFirstName)) {
      failValidation('ชื่อของผู้สูญเสียต้องมีอย่างน้อย 2 ตัวอักษร และต้องไม่มีตัวเลขหรือสัญลักษณ์พิเศษ');
      return;
    }

    if (!validateName(formData.casualtyLastName)) {
      failValidation('นามสกุลของผู้สูญเสียต้องมีอย่างน้อย 2 ตัวอักษร และต้องไม่มีตัวเลขหรือสัญลักษณ์พิเศษ');
      return;
    }

    if (!validateCitizenId(formData.casualtyCitizenId)) {
      failValidation('เลขประจำตัวประชาชนผู้สูญเสีย 13 หลักไม่ถูกต้องตามหลักตรวจสอบทางการ (Mod 11 Checksum)');
      return;
    }

    if (duplicateAlert && (!isEditingDraft || duplicateAlert.trackingCode !== draftTrackingCode)) {
      failValidation(`ห้ามยื่นเรื่องซ้ำ: กำลังพลเลขประจำตัวประชาชน ${formatCitizenId(formData.casualtyCitizenId)} เคยมีการยื่นเสนอเรื่องแล้ว (${duplicateAlert.trackingCode})`);
      return;
    }

    // ตรวจสอบความถูกต้องของวันที่ (ห้ามเป็นวันที่ในอนาคต และลำดับวันต้องสัมพันธ์กัน)
    if (!formData.casualtyBirthDate || !validateDateNotFuture(formData.casualtyBirthDate)) {
      failValidation('วัน/เดือน/ปีเกิดของผู้สูญเสียไม่ถูกต้อง หรือเป็นวันที่ในอนาคต');
      return;
    }

    if (!formData.lossDate || !validateDateNotFuture(formData.lossDate)) {
      failValidation('วันที่เกิดเหตุ/สูญเสีย ต้องไม่เป็นวันที่ในอนาคต');
      return;
    }

    if (formData.casualtyBirthDate && formData.lossDate < formData.casualtyBirthDate) {
      failValidation('วันที่เกิดเหตุ/สูญเสีย ต้องอยู่หลังจากวัน/เดือน/ปีเกิดของผู้สูญเสีย');
      return;
    }

    if (!formData.reportDate || !validateDateNotFuture(formData.reportDate)) {
      failValidation('วันที่รายงานต้องไม่เป็นวันที่ในอนาคต');
      return;
    }

    if (formData.lossDate && formData.reportDate < formData.lossDate) {
      failValidation('วันที่รายงานต้องเป็นวันเดียวกันหรือหลังจากวันที่เกิดเหตุ/สูญเสีย');
      return;
    }

    if (!formData.causeOfLoss || formData.causeOfLoss.trim().length < 10) {
      failValidation('กรุณาระบุสาเหตุการสูญเสีย (รายละเอียดและพฤติการณ์เหตุการณ์ตาม กพ.4 อย่างน้อย 10 ตัวอักษร)');
      return;
    }

    const specificCause = (formData.lossSpecificCause || (formData.lossType === 'DECEASED' ? formData.deathCertificateCause : formData.disabledOrganDetail) || formData.deathCertificateCause || '').trim();

    if (formData.lossType === 'DECEASED' && (!specificCause || specificCause.length < 3)) {
      failValidation('กรุณาระบุสาเหตุการเสียชีวิต (ตามใบมรณบัตร) ให้ชัดเจนอย่างน้อย 3 ตัวอักษร');
      return;
    }

    if (formData.lossType === 'DISABLED' && (!specificCause || specificCause.length < 3)) {
      failValidation('กรุณาระบุสาเหตุการสูญเสีย / อวัยวะที่สูญเสีย (กรณีพิการทุพพลภาพ) ให้ชัดเจนอย่างน้อย 3 ตัวอักษร');
      return;
    }

    // ตรวจสอบเอกสารบังคับตามระเบียบ 12 รายการ
    const missingDocs = [];

    // ข้อ 1: หนังสือราชการของหน่วย
    if (!attachedDocs.find((d) => d.index === 1)?.uploaded) {
      missingDocs.push('1. หนังสือราชการของหน่วย ขอรับเงินค่าสินไหมทดแทน');
    }

    // ข้อ 2: รายงานการสูญเสีย (กพ.3 หรือ กพ.4)
    if (!attachedDocs.find((d) => d.index === 2)?.uploaded) {
      missingDocs.push(formData.lossType === 'DISABLED' ? '2. รายงานการสูญเสีย (กพ.3)' : '2. รายงานการสูญเสีย (กพ.4)');
    }

    // ข้อ 3: รายงานการสอบสวนเกี่ยวกับสาเหตุแห่งการเสียชีวิตของหน่วย (ยกเว้นป่วยเจ็บ หรือพิการ)
    const isExemptDoc3 = formData.incidentType === 'ILLNESS' || formData.lossType === 'DISABLED';
    if (!isExemptDoc3 && !attachedDocs.find((d) => d.index === 3)?.uploaded) {
      missingDocs.push('3. รายงานการสอบสวนของหน่วย (ยกเว้นกรณีป่วยเจ็บ)');
    }

    // ข้อ 4: เอกสารผู้เสียชีวิต (สำเนาใบมรณบัตร และ สำเนาทะเบียนบ้านประทับตรา "ตาย")
    if (formData.lossType === 'DECEASED' && !attachedDocs.find((d) => d.index === 4)?.uploaded) {
      missingDocs.push('4. เอกสารผู้เสียชีวิต (ใบมรณบัตร และ ทะเบียนบ้านประทับตรา "ตาย")');
    }

    // ข้อ 5: หนังสือแสดงเจตนาระบุผู้รับประโยชน์ / คำสั่ง / ป.ค.14
    if (!attachedDocs.find((d) => d.index === 5)?.uploaded) {
      missingDocs.push('5. หนังสือแสดงเจตนาระบุผู้รับประโยชน์ หรือ ป.ค.14');
    }

    // ข้อ 6: เอกสารผู้รับเงินสินไหม (บัตร ปปช. + ทะเบียนบ้าน + ยินยอม)
    if (!attachedDocs.find((d) => d.index === 6)?.uploaded) {
      missingDocs.push('6. เอกสารผู้รับเงินสินไหม (บัตร ปปช., ทะเบียนบ้าน, หนังสือยินยอม)');
    }

    // ข้อ 7: หนังสือเรียกร้องค่าสินไหมมรณกรรม (ปช.11)
    if (!attachedDocs.find((d) => d.index === 7)?.uploaded) {
      missingDocs.push('7. หนังสือเรียกร้องค่าสินไหมมรณกรรม (ปช.11)');
    }

    // ข้อ 8: หลักฐานพิสูจน์ระดับสารเสพติดและแอลกอฮอล์ในเลือด (กรณีอุบัติเหตุและเป็นผู้ขับขี่)
    if (formData.incidentType === 'ACCIDENT' && formData.isDriver === 'YES' && !attachedDocs.find((d) => d.index === 8)?.uploaded) {
      missingDocs.push('8. หลักฐานพิสูจน์ระดับสารเสพติดและแอลกอฮอล์ในเลือด (กรณีขับขี่)');
    }

    // ข้อ 10: รูปถ่าย 4x6 นิ้ว (กรณีรับเงินเกิน 100,000 บาท)
    if (formData.claimType === 'HIGH_RISK' && !attachedDocs.find((d) => d.index === 10)?.uploaded) {
      missingDocs.push('10. รูปถ่ายขนาด 4x6 นิ้ว (จำเป็นสำหรับกรณีรับเงินเกิน 100,000 บาท)');
    }

    // ข้อ 11: สำเนาสมุดบัญชีเงินฝากทายาท
    if (!attachedDocs.find((d) => d.index === 11)?.uploaded) {
      missingDocs.push('11. สำเนาสมุดบัญชีเงินฝากของทายาท');
    }

    // ข้อ 12: รายงานสาเหตุความล่าช้า (กรณีเสนอเรื่องเกินกว่า 30 วันหลังจากกำลังพลเสียชีวิต)
    if (isOverdue30Days && !attachedDocs.find((d) => d.index === 12)?.uploaded) {
      missingDocs.push(`12. รายงานสาเหตุความล่าช้า (เนื่องจากเสนอเรื่องเกิน 30 วัน: ${daysOverdue} วัน)`);
    }

    if (missingDocs.length > 0) {
      failValidation(`กรุณาแนบเอกสารสำคัญให้ครบถ้วนก่อนส่งเรื่อง: ${missingDocs.join(', ')} (หากเอกสารยังไม่ครบ สามารถกดปุ่ม "บันทึกร่าง" เพื่อรอเอกสารได้)`);
      return;
    }

    // ตรวจสอบข้อมูลทายาทในข้อ 11 (รองรับทั้งทายาท 1 คน และหลายคน)
    const heirsList = Array.isArray(formData.heirs) && formData.heirs.length > 0
      ? formData.heirs
      : [{ name: formData.heirName, phone: formData.heirPhone, address: formData.heirAddress }];

    for (let i = 0; i < heirsList.length; i++) {
      const h = heirsList[i];
      if (!h.name || h.name.trim().length < 2) {
        failValidation(`กรุณาระบุชื่อ-นามสกุล ของทายาทคนที่ ${i + 1} ในเอกสารข้อ 11 ให้ถูกต้องอย่างน้อย 2 ตัวอักษร`);
        return;
      }
      const cleanPhone = String(h.phone || '').replace(/\D/g, '');
      if (!cleanPhone) {
        failValidation(`กรุณาระบุเบอร์โทรศัพท์ติดต่อของทายาทคนที่ ${i + 1} (${h.name}) ในเอกสารข้อ 11`);
        return;
      }
      if (cleanPhone.length !== 10) {
        failValidation(`เบอร์โทรศัพท์ติดต่อของทายาทคนที่ ${i + 1} (${h.name}) ต้องเป็นตัวเลข 10 หลัก (ปัจจุบันมี ${cleanPhone.length} หลัก)`);
        return;
      }
      const cleanBankAcc = String(h.bankAccount || '').replace(/\D/g, '');
      if (cleanBankAcc && cleanBankAcc.length > 15) {
        failValidation(`เลขที่บัญชีเงินฝากของทายาทคนที่ ${i + 1} (${h.name}) ต้องกรอกได้ไม่เกิน 15 หลัก (ปัจจุบันมี ${cleanBankAcc.length} หลัก)`);
        return;
      }
      if (!h.address || h.address.trim().length < 5) {
        failValidation(`กรุณาระบุที่อยู่ปัจจุบันของทายาทคนที่ ${i + 1} (${h.name}) ในเอกสารข้อ 11`);
        return;
      }
    }

    // ตรวจสอบรายงานความล่าช้าในข้อ 12 กรณีเกิน 30 วัน
    if (isOverdue30Days && (!formData.delayReason || formData.delayReason.trim().length < 5)) {
      failValidation(`เนื่องจากเสนอเรื่องเกิน 30 วันหลังจากวันสูญเสีย (${daysOverdue} วัน) กรุณาระบุ "บันทึกชี้แจงรายงานสาเหตุความล่าช้า" ในเอกสารข้อ 12 อย่างน้อย 5 ตัวอักษร`);
      return;
    }

    // ตรวจสอบความปลอดภัยและขนาดไฟล์ของเอกสารที่แนบทั้งหมด (ป้องกันไฟล์สั่งรัน .exe และจำกัดขนาดไม่เกิน 10MB)
    for (const doc of attachedDocs) {
      if (doc.uploaded && doc.fileName) {
        const val = validateAttachmentFile({ name: doc.fileName, size: doc.fileSize });
        if (!val.valid) {
          failValidation(`เอกสารข้อที่ ${doc.index} (${doc.name}): ${val.error}`);
          return;
        }
      }
    }

    setSubmitting(true);

    try {
      const resolvedUnitId = formData.unitId || currentUser?.unitId || '';
      const resolvedUnitName = formData.unitName || currentUser?.unitName || currentUserUnitName || '';

      const claimPayload = {
        ...formData,
        unitId: resolvedUnitId,
        unitName: resolvedUnitName,
        reporterId: currentUser?.id || undefined,
        reporterName: currentUserDisplayName,
        reporterUnit: currentUserUnitName,
        reporterPosition: currentUserPosition,
        reporterPhone: currentUser?.phone || '',
        reporterEmail: currentUser?.email || '',
        incidentType: formData.incidentType,
        isDriver: formData.incidentType === 'ACCIDENT' ? formData.isDriver : null,
        alcoholTestResult: formData.incidentType === 'ACCIDENT' ? formData.alcoholTestResult : null,
        lossSpecificCause: specificCause,
        deathCertificateCause: formData.lossType === 'DECEASED' ? specificCause : (formData.deathCertificateCause || ''),
        disabledOrganDetail: formData.lossType === 'DISABLED' ? specificCause : '',
        documents: attachedDocs
      };

      let res, resData;
      if (isEditingDraft && editingDraftId) {
        res = await fetch(`/api/claims/${editingDraftId}`, {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser?.id || undefined,
            claimData: claimPayload,
            submitNow: true
          })
        });
        resData = await parseJsonSafe(res);
      } else {
        res = await fetch('/api/claims', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: currentUser?.id || undefined,
            claimData: claimPayload,
            isDraft: false
          })
        });
        resData = await parseJsonSafe(res);
      }

      if (!res.ok || !resData.success) {
        throw new Error(resData.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
      }

      const wasDraft = Boolean(isEditingDraft);
      if (wasDraft) {
        setIsEditingDraft(false);
      }
      setSuccessMsg(`ยื่นเสนอเรื่องสำเร็จ! เลขที่อ้างอิง: ${resData.claim.trackingCode} (ส่งเรื่องให้ กสพ.กพ.ทบ. ตรวจสอบแล้ว)`);

      // แจ้งเตือน Popup Modal ยืนยันการยื่นเสนอเรื่อง
      triggerStatusPopup({
        type: 'success',
        title: 'ยื่นเสนอเรื่องส่งตรวจ กสพ.กพ.ทบ. สำเร็จ',
        message: `ระบบได้ส่งคำร้องพร้อมออกเลขติดตามทางการ ${resData.claim.trackingCode} ไปยังเจ้าหน้าที่ กสพ.กพ.ทบ. เพื่อตรวจสอบตามกรอบเวลา SLA 30 วันเรียบร้อยแล้ว`,
        trackingCode: resData.claim.trackingCode,
        casualtyName: `${resData.claim.casualtyRank} ${resData.claim.casualtyFirstName} ${resData.claim.casualtyLastName}`,
        action: wasDraft ? 'ยื่นเสนอเรื่องขอรับสิทธิสินไหม (ส่งจากแบบร่าง -> กสพ.กพ.ทบ.)' : 'ยื่นเสนอเรื่องขอรับสิทธิสินไหม (สร้างคำร้องใหม่ -> กสพ.กพ.ทบ.)',
        by: `${currentUserDisplayName} (${currentUserUnitName})`,
        ref: resData.claim.trackingCode
      });

      router.refresh();
      setTimeout(() => {
        router.push(wasDraft ? '/claims' : `/claims/${resData.claim.id}`);
      }, 1800);
    } catch (err) {
      failValidation(err.message || 'เกิดข้อผิดพลาดในการส่งเรื่อง');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container" style={{ paddingTop: '28px' }}>
      
      {/* Navigation & Header */}
      <div style={{ marginBottom: '24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <button 
            onClick={() => router.back()} 
            className="btn btn-secondary btn-sm"
            style={{ marginBottom: '10px' }}
          >
            <ArrowLeft size={14} />
            <span>ย้อนกลับ</span>
          </button>
          <h1 style={{ fontSize: '24px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span>
              {isEditingExistingClaim
                ? 'แก้ไขข้อมูลแบบรายงานเสนอขอรับสิทธิเงินค่าสินไหมทดแทน'
                : isEditingDraft
                  ? 'แก้ไขแบบร่างคำร้องเสนอขอรับสิทธิ'
                  : 'แบบรายงานเสนอขอรับสิทธิเงินค่าสินไหมทดแทน'}
            </span>
            {isEditingDraft && (
              <span className={`badge ${isEditingExistingClaim ? 'badge-blue' : 'badge-amber'}`} style={{ fontSize: '12px' }}>
                {draftTrackingCode || 'แบบร่าง'}
              </span>
            )}
            {isEditingExistingClaim && editingClaimStatus && (
              <span className="badge badge-emerald" style={{ fontSize: '12px' }}>
                {CLAIM_STATUS[editingClaimStatus]?.label || editingClaimStatus}
              </span>
            )}
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginTop: '4px' }}>
            {isEditingExistingClaim
              ? 'โหมดปรับแก้ไขข้อมูลคำร้องตามแบบรายงานเต็มรูปแบบ (ข้อมูลกำลังพล • สถานที่เกิดเหตุ • ทายาทและบัญชีธนาคาร • เอกสารแนบ 12 รายการ)'
              : isEditingDraft 
                ? 'ท่านสามารถปรับปรุงข้อมูล แนบเอกสารเพิ่มเติมที่ได้รับมา และกดบันทึกแบบร่างต่อ หรือกดยื่นเสนอเรื่องสมบูรณ์เข้าสู่ระบบ' 
                : 'สำหรับเจ้าหน้าที่หน่วยต้นสังกัดบันทึกรายงานผู้สูญเสีย (เสียชีวิต หรือ พิการทุพพลภาพ)'}
          </p>
        </div>

        {/* กล่องแสดงผลผู้เสนอเรื่อง (เข้าสู่ระบบโดย) ดึงข้อมูลจริงของผู้ใช้งานที่ล็อกอิน */}
        <div 
          className="glass-panel" 
          style={{ 
            padding: '12px 18px', 
            textAlign: 'right', 
            borderLeft: '4px solid var(--gold-primary)',
            background: 'linear-gradient(135deg, rgba(20, 30, 48, 0.75) 0%, rgba(36, 59, 85, 0.55) 100%)',
            boxShadow: '0 4px 18px rgba(0,0,0,0.3)',
            borderRadius: '10px',
            minWidth: '240px'
          }}
        >
          <div style={{ fontSize: '11px', color: 'var(--text-dim)', letterSpacing: '0.4px', textTransform: 'uppercase', marginBottom: '3px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
            <span style={{ display: 'inline-block', width: '7px', height: '7px', borderRadius: '50%', background: 'var(--emerald-success)', boxShadow: '0 0 8px rgba(16,185,129,0.8)' }}></span>
            <span>ผู้เสนอเรื่อง (เข้าสู่ระบบโดย)</span>
          </div>
          <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#fff', letterSpacing: '0.2px' }}>
            {currentUserDisplayName}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--gold-primary)', fontWeight: 600, marginTop: '2px' }}>
            🏛️ {currentUserUnitName}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '2px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px', flexWrap: 'wrap' }}>
            {currentUserPosition && <span>{currentUserPosition}</span>}
            {currentUserPosition && currentUserRoleBadge && <span>•</span>}
            {currentUserRoleBadge && <span className="badge badge-blue" style={{ fontSize: '10px', padding: '1px 6px' }}>{currentUserRoleBadge}</span>}
          </div>
        </div>
      </div>

      {/* Loading Draft / Claim Indicator */}
      {loadingDraft && (
        <div className="glass-panel" style={{ padding: '20px', textAlign: 'center', marginBottom: '20px', color: 'var(--gold-primary)' }}>
          <Clock size={24} className="spin" style={{ margin: '0 auto 8px' }} />
          <div>กำลังโหลดข้อมูลคำร้องเข้าสู่แบบฟอร์ม...</div>
        </div>
      )}

      {/* Draft / Edit Mode Notice Banner */}
      {isEditingDraft && !loadingDraft && (
        <div style={{
          background: isEditingExistingClaim ? 'rgba(6, 182, 212, 0.12)' : 'rgba(245, 158, 11, 0.12)',
          border: isEditingExistingClaim ? '1px solid rgba(6, 182, 212, 0.45)' : '1px solid rgba(245, 158, 11, 0.45)',
          borderRadius: '12px',
          padding: '16px 20px',
          marginBottom: '22px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              background: isEditingExistingClaim ? 'rgba(6, 182, 212, 0.25)' : 'rgba(245, 158, 11, 0.25)',
              color: isEditingExistingClaim ? '#38bdf8' : '#fbbf24',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <FileEdit size={22} />
            </div>
            <div>
              <div style={{ fontSize: '15px', fontWeight: 600, color: isEditingExistingClaim ? '#38bdf8' : '#fbbf24' }}>
                {isEditingExistingClaim ? `โหมดแก้ไขข้อมูลคำร้อง: ${draftTrackingCode}` : `โหมดปรับปรุงแบบร่าง: ${draftTrackingCode}`}
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-dim)', marginTop: '2px' }}>
                {isEditingExistingClaim
                  ? <>ระบบดึงข้อมูลคำร้องเดิมทั้งหมดเข้าสู่แบบฟอร์มรายงานแล้ว เมื่อปรับปรุงข้อมูลเสร็จสิ้นให้กดปุ่ม <strong>&quot;บันทึกการแก้ไขข้อมูลคำร้อง&quot;</strong> ด้านล่าง (ระบบจะคงสถานะคำร้องเดิมไว้)</>
                  : <>คำร้องนี้ถูกบันทึกร่างไว้เพื่อรอรวบรวมเอกสารอื่นเพิ่มเติม ท่านสามารถแก้ไขข้อมูล กรอกรายละเอียด และแนบไฟล์เอกสารต่อได้ เมื่อพร้อมส่งเรื่องให้กดปุ่ม <strong>&quot;ยื่นเสนอเรื่องขอรับสิทธิเงินสินไหม&quot;</strong> ด้านล่าง</>}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <span className={`badge ${isEditingExistingClaim ? 'badge-blue' : 'badge-amber'}`} style={{ padding: '6px 12px', fontSize: '12px' }}>
              {isEditingExistingClaim ? `✏️ ${CLAIM_STATUS[editingClaimStatus]?.label || editingClaimStatus}` : '📝 ร่างคำร้อง (รอเอกสาร)'}
            </span>
          </div>
        </div>
      )}

      {errorMsg && (
        <div style={{
          background: 'rgba(239, 68, 68, 0.15)',
          border: '1px solid var(--ruby-danger)',
          borderRadius: '8px',
          padding: '12px 16px',
          marginBottom: '20px',
          color: '#fca5a5',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <AlertCircle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div style={{
          background: 'rgba(16, 185, 129, 0.15)',
          border: '1px solid var(--emerald-success)',
          borderRadius: '8px',
          padding: '12px 16px',
          marginBottom: '20px',
          color: '#6ee7b7',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        
        {/* Section 1: ข้อมูลการเสนอเรื่อง & สังกัด */}
        <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
            <h2 style={{ fontSize: '17px', margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--gold-light)' }}>
              <Building size={18} />
              <span>1. ข้อมูลรายงาน และ หน่วยสังกัด</span>
            </h2>
            <a 
              href="/units" 
              target="_blank"
              style={{ fontSize: '12px', color: 'var(--gold-primary)', display: 'flex', alignItems: 'center', gap: '4px', textDecoration: 'none' }}
            >
              <GitFork size={13} />
              <span>ระบบผังโครงสร้างหน่วย ทบ.</span>
              <ExternalLink size={12} />
            </a>
          </div>

          {/* แถวที่ 1: วันที่รายงาน และ สิทธิที่ขอรับ */}
          <div className="grid-cols-2" style={{ marginBottom: '18px' }}>
            <div className="form-group">
              <label className="form-label required">วันที่รายงาน (พ.ศ.)</label>
              <input 
                type="date" 
                className="form-input"
                max={new Date().toISOString().split('T')[0]}
                value={formData.reportDate}
                onChange={(e) => setFormData({ ...formData, reportDate: e.target.value })}
                required
              />
              <span style={{ fontSize: '12px', color: 'var(--gold-primary)', marginTop: '4px', display: 'block' }}>
                วันที่ พ.ศ.: {formatThaiDate(formData.reportDate)}
              </span>
            </div>

            <div className="form-group">
              <label className="form-label required">ประเภทสิทธิเงินสินไหมทดแทน</label>
              <select 
                className="form-select"
                value={formData.claimType}
                onChange={(e) => setFormData({ ...formData, claimType: e.target.value })}
                required
              >
                <option value="NORMAL">ยามปกติ หรือ ปฏิบัติราชการทั่วไป (รับเงิน 60,000 บาท)</option>
                <option value="HIGH_RISK">หน้าที่สำคัญ หรือ ปฏิบัติหน้าที่สำคัญ (รับเงิน 300,000 บาท)</option>
              </select>
              <span style={{ fontSize: '12px', color: formData.claimType === 'HIGH_RISK' ? 'var(--gold-primary)' : 'var(--emerald-success)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                {formData.claimType === 'HIGH_RISK' ? (
                  <><span>⭐</span> <span>รับเงินสินไหม 300,000 บาท (ต้องแนบเอกสารข้อ 10: รูปถ่ายขนาด 4x6 นิ้ว)</span></>
                ) : (
                  <><span>✓</span> <span>รับเงินสินไหม 60,000 บาท (ไม่ต้องแนบเอกสารข้อ 10: รูปถ่ายขนาด 4x6 นิ้ว)</span></>
                )}
              </span>
            </div>
          </div>

          {/* แถวที่ 2: โครงสร้างสายการบังคับบัญชา 3 ระดับ พร้อมช่องค้นหา Autocomplete รูปแบบเดียวกับหน้าลงทะเบียน */}
          <div style={{
            background: 'rgba(255, 255, 255, 0.02)',
            border: '1px solid rgba(212, 175, 55, 0.25)',
            borderRadius: '12px',
            padding: '20px',
            marginBottom: '16px'
          }}>
            {/* ช่องกรอกข้อมูลแบบเดียวกับหน้าลงทะเบียน: หน่วยสังกัด (สิทธิจะถูกผูกกับหน่วยนี้) */}
            <div className="form-group" style={{ marginBottom: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '6px' }}>
                <label className="form-label required" style={{ margin: 0, fontSize: '13.5px', color: 'var(--gold-light)' }}>
                  หน่วยสังกัด (สิทธิจะถูกผูกกับหน่วยนี้)
                </label>
                <span style={{ fontSize: '11.5px', color: 'var(--cyan-accent)' }}>
                  * พิมพ์ชื่อหน่วย ชื่อย่อ รหัสหน่วย หรือจังหวัดเพื่อค้นหา
                </span>
              </div>
              <UnitAutocomplete
                units={allUnits}
                value={formData.unitId}
                onChange={handleUnitSelect}
                loading={unitsLoading}
                error={unitsError}
                onRetry={loadUnits}
                placeholder="พิมพ์ค้นหาชื่อหน่วย, ตัวย่อ (เช่น พล.ร.9, ร.19 พัน.1, นสศ.), รหัสหน่วย หรือจังหวัด..."
                required
              />
              <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '6px' }}>
                * ข้อมูลเชื่อมโยงโดยตรงกับฐานข้อมูลในเมนู &quot;จัดการโครงสร้างหน่วย&quot; ({allUnits.length > 0 ? `${allUnits.length} หน่วย` : 'กำลังโหลด...'})
              </div>
            </div>

            {/* แถบหัวข้อย่อยสำหรับ 3 ระดับ */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '12px',
              paddingTop: '12px',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
              flexWrap: 'wrap',
              gap: '6px'
            }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--gold-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Layers size={16} />
                <span>หรือปรับเลือกลำดับสายการบังคับบัญชา (3 ระดับ เชื่อมโยงฐานข้อมูล)</span>
              </div>
              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                ซิงค์กับหน่วยที่ค้นหาอัตโนมัติ
              </span>
            </div>

            <div className="grid-cols-3" style={{ gap: '14px' }}>
              
              {/* ระดับ 1: ระดับ ทบ. */}
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label required" style={{ fontSize: '12.5px', color: 'var(--gold-light)' }}>
                  1. ระดับ ทบ. / บชร. / กองทัพภาค
                </label>
                <select 
                  className="form-select"
                  value={level1Id}
                  onChange={(e) => handleLevel1Change(e.target.value)}
                >
                  <option value="">-- เลือกระดับ ทบ. / กองทัพภาค --</option>
                  {getLevel1Units(allUnits).map((u) => (
                    <option key={u.id} value={u.id}>
                      [{u.code || u.shortName}] {u.name}
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                  เช่น ทภ.1 - 4, นสศ., นปอ., ยศ.ทบ., กพ.ทบ.
                </span>
              </div>

              {/* ระดับ 2: ระดับ กองพล / มณฑลทหารบก */}
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontSize: '12.5px', color: 'var(--cyan-accent)' }}>
                  2. ระดับ กองพล / มณฑลทหารบก (มทบ.)
                </label>
                {getLevel2Units(level1Id, allUnits).length > 0 ? (
                  <select 
                    className="form-select"
                    value={level2Id}
                    onChange={(e) => handleLevel2Change(e.target.value)}
                  >
                    <option value="">-- ไม่ระบุ / ขึ้นตรง ทบ. --</option>
                    {getLevel2Units(level1Id, allUnits).map((u) => (
                      <option key={u.id} value={u.id}>
                        [{u.code || u.shortName}] {u.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input 
                    type="text" 
                    className="form-input" 
                    value="หน่วยขึ้นตรงระดับ ทบ. (ไม่มีระดับกองพล)" 
                    disabled 
                    style={{ opacity: 0.6, fontSize: '12.5px' }} 
                  />
                )}
                <span style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                  เช่น พล.1 รอ., พล.ร.2 รอ., พล.ร.3, พล.ร.9, มทบ.
                </span>
              </div>

              {/* ระดับ 3: ระดับ กรม หรือ กองพัน */}
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontSize: '12.5px', color: 'var(--emerald-light, #a7f3d0)' }}>
                  3. ระดับ กรม หรือ กองพัน
                </label>
                {getLevel3Units(level2Id || level1Id, allUnits).length > 0 ? (
                  <select 
                    className="form-select"
                    value={level3Id}
                    onChange={(e) => handleLevel3Change(e.target.value)}
                  >
                    <option value="">-- ไม่ระบุ / ขึ้นตรงกองพล --</option>
                    {getLevel3Units(level2Id || level1Id, allUnits).map((u) => (
                      <option key={u.id} value={u.id}>
                        [{u.code || u.shortName}] {u.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input 
                    type="text" 
                    className="form-input" 
                    value="ขึ้นตรงตามสายบังคับบัญชากองพล" 
                    disabled 
                    style={{ opacity: 0.6, fontSize: '12.5px' }} 
                  />
                )}
                <span style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                  เช่น ร.2 รอ., ร.2 พัน.1 รอ., ร.12 รอ., ร.21 รอ., ร.9 พัน.1
                </span>
              </div>

            </div>

            {/* แถวที่ 3: ระบุหน่วยเฉพาะกิจ / กองร้อย / หมวด เพิ่มเติม */}
            <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  หน่วยย่อยเฉพาะกิจ / กองร้อย / ชุดปฏิบัติการ (ถ้ามี)
                </label>
                <input 
                  type="text" 
                  className="form-input"
                  placeholder="เช่น ร้อย.ร.111, ชคต.บาเจาะ, ฉก.ทพ.41, มว.ปล.ที่ 1"
                  value={subUnitName}
                  onChange={(e) => handleSubUnitChange(e.target.value)}
                  style={{ fontSize: '13px' }}
                />
              </div>
            </div>

            {/* แถบสรุปสายการบังคับบัญชาแบบ Breadcrumb Preview */}
            <div style={{
              marginTop: '14px',
              padding: '12px 16px',
              background: 'rgba(212, 175, 55, 0.08)',
              border: '1px solid rgba(212, 175, 55, 0.25)',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', color: 'var(--gold-primary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Shield size={14} />
                  <span>สายการบังคับบัญชาที่รายงาน:</span>
                </span>
                <span style={{ fontSize: '13px', color: '#fff', fontWeight: 500 }}>
                  {formData.unitPath || `${formData.unitName}`}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="badge badge-gold" style={{ fontSize: '11px' }}>
                  {level3Id ? 'ระดับ กรม/กองพัน' : level2Id ? 'ระดับ กองพล' : 'ระดับ ทบ.'}
                </span>
                <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                  รหัสหน่วย: {formData.unitId}
                </span>
              </div>
            </div>

          </div>
        </div>

        {/* Section 2: ข้อมูลผู้สูญเสีย */}
        <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px' }}>
          <h2 style={{ fontSize: '17px', marginBottom: '18px', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--gold-light)' }}>
            <User size={18} />
            <span>2. ข้อมูลกำลังพลผู้สูญเสีย</span>
          </h2>

          <div className="grid-cols-4">
            
            {/* Auto-complete ยศ */}
            <div className="form-group" style={{ position: 'relative' }}>
              <label className="form-label required">ยศ / คำนำหน้านาม (Auto-complete)</label>
              <input 
                type="text" 
                className="form-input"
                placeholder="พิมพ์ค้นหายศ เช่น ร.ต., ส.ต.หญิง, นาย, นาง, น.ส."
                value={rankInput}
                onChange={(e) => handleRankChange(e.target.value)}
                onFocus={() => {
                  setFilteredRanks(MILITARY_RANKS);
                  setShowRankDropdown(true);
                }}
                required
              />

              {showRankDropdown && (
                <div className="glass-panel" style={{
                  position: 'absolute',
                  top: '72px',
                  left: 0,
                  width: '100%',
                  maxHeight: '180px',
                  overflowY: 'auto',
                  zIndex: 20,
                  background: 'rgba(12, 22, 48, 0.98)',
                  padding: '4px'
                }}>
                  {filteredRanks.map((r) => (
                    <div 
                      key={r}
                      onClick={() => selectRank(r)}
                      style={{
                        padding: '6px 10px',
                        cursor: 'pointer',
                        fontSize: '13.5px',
                        borderRadius: '4px',
                        color: '#fff'
                      }}
                      onMouseEnter={(e) => e.target.style.background = 'rgba(212, 175, 55, 0.2)'}
                      onMouseLeave={(e) => e.target.style.background = 'transparent'}
                    >
                      {r}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label required">ชื่อ</label>
              <input 
                type="text" 
                className="form-input"
                placeholder="ชื่อตัว (เช่น สมศักดิ์)"
                value={formData.casualtyFirstName}
                onChange={(e) => setFormData({ ...formData, casualtyFirstName: e.target.value.replace(/[0-9]/g, '') })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label required">นามสกุล</label>
              <input 
                type="text" 
                className="form-input"
                placeholder="นามสกุล (เช่น ใจภักดี)"
                value={formData.casualtyLastName}
                onChange={(e) => setFormData({ ...formData, casualtyLastName: e.target.value.replace(/[0-9]/g, '') })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label required">เลขประจำตัวประชาชน (13 หลัก)</label>
              <input 
                type="text" 
                className="form-input"
                placeholder="กรอกตัวเลข 13 หลัก"
                maxLength={13}
                value={formData.casualtyCitizenId}
                onChange={(e) => handleCitizenIdChange(e.target.value)}
                required
              />
              {duplicateAlert ? (
                <div style={{
                  fontSize: '12px',
                  marginTop: '6px',
                  padding: '6px 10px',
                  background: 'rgba(239, 68, 68, 0.2)',
                  border: '1px solid var(--ruby-danger)',
                  borderRadius: '4px',
                  color: '#f87171'
                }}>
                  ⚠️ <strong>ห้ามยื่นเรื่องซ้ำ:</strong> เลขประจำตัวประชาชนนี้เคยยื่นเสนอเรื่องแล้ว ({duplicateAlert.trackingCode}) โดย {duplicateAlert.unitName}
                </div>
              ) : formData.casualtyCitizenId ? (
                <div style={{ fontSize: '11.5px', marginTop: '4px' }}>
                  {formData.casualtyCitizenId.length < 13 ? (
                    <span style={{ color: '#fbbf24' }}>
                      ⚠️ กรอกแล้ว {formData.casualtyCitizenId.length}/13 หลัก (ต้องการอีก {13 - formData.casualtyCitizenId.length} หลัก)
                    </span>
                  ) : validateCitizenId(formData.casualtyCitizenId) ? (
                    <span style={{ color: 'var(--emerald-success)' }}>
                      ✓ เลขบัตร ปชช. ถูกต้อง ({formatCitizenId(formData.casualtyCitizenId)})
                    </span>
                  ) : (
                    <span style={{ color: 'var(--ruby-danger)' }}>
                      ✗ เลขบัตร ปชช. 13 หลักไม่ถูกต้องตามหลัก Mod 11
                    </span>
                  )}
                </div>
              ) : (
                <span style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                  กรอกตัวเลข 13 หลักของผู้สูญเสีย ระบบจะตรวจสอบความถูกต้องทางการทันที
                </span>
              )}
            </div>

          </div>

          <div className="grid-cols-4">
            
            <div className="form-group">
              <label className="form-label required">ประเภทการสูญเสีย</label>
              <select 
                className="form-select"
                value={formData.lossType}
                onChange={(e) => {
                  const newType = e.target.value;
                  setFormData((prev) => ({ 
                    ...prev, 
                    lossType: newType,
                    deathCertificateCause: newType === 'DECEASED' ? (prev.lossSpecificCause || prev.deathCertificateCause) : '',
                    disabledOrganDetail: newType === 'DISABLED' ? (prev.lossSpecificCause || prev.disabledOrganDetail) : ''
                  }));
                }}
                required
              >
                <option value="DECEASED">ผู้เสียชีวิต</option>
                <option value="DISABLED">พิการทุพพลภาพ</option>
              </select>
            </div>

            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label className="form-label required" style={{ margin: 0 }}>ประเภทกำลังพล</label>
                <span style={{ fontSize: '11px', color: 'var(--emerald-success)', fontWeight: 500 }}>
                  ✨ อัตโนมัติตามยศ
                </span>
              </div>
              <select 
                className="form-select"
                value={formData.personnelType}
                onChange={(e) => setFormData({ ...formData, personnelType: e.target.value })}
                required
              >
                {PERSONNEL_TYPES.map((pt) => (
                  <option key={pt} value={pt}>{pt}</option>
                ))}
              </select>
              <span style={{ fontSize: '11px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                เทียบสัมพันธ์กับยศ {formData.casualtyRank || '...'} (ปรับเปลี่ยนเองได้)
              </span>
            </div>

            <div className="form-group">
              <label className="form-label required">เพศ</label>
              <select 
                className="form-select"
                value={formData.casualtyGender}
                onChange={(e) => setFormData({ ...formData, casualtyGender: e.target.value })}
                required
              >
                <option value="ชาย">ชาย</option>
                <option value="หญิง">หญิง</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label required">วัน/เดือน/ปีเกิด (พ.ศ.)</label>
              <input 
                type="date" 
                className="form-input"
                max={new Date().toISOString().split('T')[0]}
                value={formData.casualtyBirthDate}
                onChange={(e) => setFormData({ ...formData, casualtyBirthDate: e.target.value })}
                required
              />
              <span style={{ fontSize: '12px', color: 'var(--gold-primary)', marginTop: '4px', display: 'block' }}>
                เกิด พ.ศ.: {formatThaiDate(formData.casualtyBirthDate)} (ใช้ยืนยันสถานะสิทธิ)
              </span>
            </div>

            <div className="form-group">
              <label className="form-label required">วันที่สูญเสีย (พ.ศ.)</label>
              <input 
                type="date" 
                className="form-input"
                max={new Date().toISOString().split('T')[0]}
                value={formData.lossDate}
                onChange={(e) => setFormData({ ...formData, lossDate: e.target.value })}
                required
              />
              <span style={{ fontSize: '12px', color: 'var(--gold-primary)', marginTop: '4px', display: 'block' }}>
                สูญเสีย พ.ศ.: {formatThaiDate(formData.lossDate)}
              </span>
            </div>

          </div>

          {/* ข้อมูลลักษณะการเกิดเหตุ: ป่วย หรือ อุบัติเหตุ */}
          <div style={{
            marginTop: '16px',
            padding: '16px',
            background: formData.incidentType === 'ACCIDENT' ? 'rgba(234, 179, 8, 0.08)' : 'rgba(255, 255, 255, 0.02)',
            border: formData.incidentType === 'ACCIDENT' ? '1px solid rgba(234, 179, 8, 0.3)' : '1px solid var(--border-glass)',
            borderRadius: '8px'
          }}>
            <div style={{ display: 'grid', gridTemplateColumns: formData.incidentType === 'ACCIDENT' ? '1fr 1fr 1.2fr' : '1fr 2fr', gap: '14px', alignItems: 'flex-start' }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label required" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>ลักษณะการเกิดเหตุ</span>
                  <span className="badge badge-gold" style={{ fontSize: '10.5px' }}>ป่วย / อุบัติเหตุ</span>
                </label>
                <select
                  className="form-select"
                  value={formData.incidentType}
                  onChange={(e) => setFormData({ ...formData, incidentType: e.target.value })}
                  required
                >
                  <option value="ILLNESS">ป่วย (โรคประจำตัว / เจ็บป่วยขณะปฏิบัติหน้าที่ / หัวใจวาย)</option>
                  <option value="ACCIDENT">อุบัติเหตุ (อุบัติเหตุจราจร / ยานพาหนะ / การฝึก / อาวุธ)</option>
                  <option value="COMBAT">การปฏิบัติการรบ / ปะทะ / ลอบโจมตี / เสี่ยงภัยความมั่นคง</option>
                  <option value="OTHER">อื่นๆ / ไม่ระบุ</option>
                </select>
                <span style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                  เลือกกรณี ป่วย หรือ อุบัติเหตุ เพื่อระบุข้อมูลประกอบ
                </span>
              </div>

              {/* เงื่อนไขเฉพาะกรณีเลือก "อุบัติเหตุ": เลือกว่าเป็นผู้ขับขี่หรือไม่ใช่ผู้ขับขี่ & ผลการตรวจวัดแอลกอฮอล์ */}
              {formData.incidentType === 'ACCIDENT' ? (
                <>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label required" style={{ color: 'var(--gold-light)' }}>
                      สถานะการขับขี่ (กรณีอุบัติเหตุ)
                    </label>
                    <select
                      className="form-select"
                      value={formData.isDriver}
                      onChange={(e) => setFormData({ ...formData, isDriver: e.target.value })}
                      required
                      style={{ borderColor: 'rgba(234, 179, 8, 0.4)' }}
                    >
                      <option value="YES">🚗 เป็นผู้ขับขี่</option>
                      <option value="NO">🚶/🚌 ไม่ใช่ผู้ขับขี่ (ผู้โดยสาร / เดินเท้า / ผู้ประสบเหตุ)</option>
                    </select>
                    <span style={{ fontSize: '11.5px', color: 'var(--gold-primary)', marginTop: '4px', display: 'block' }}>
                      {formData.isDriver === 'YES' ? '✓ ผู้สูญเสียเป็นผู้ขับขี่หรือควบคุมยานพาหนะ' : '✓ ผู้สูญเสียเป็นผู้โดยสารหรือบุคคลภายนอก'}
                    </span>
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label required" style={{ color: 'var(--gold-light)' }}>
                      ผลการตรวจวัดแอลกอฮอล์ในเลือด
                    </label>
                    <select
                      className="form-select"
                      value={formData.alcoholTestResult}
                      onChange={(e) => setFormData({ ...formData, alcoholTestResult: e.target.value })}
                      required
                      style={{ borderColor: formData.alcoholTestResult === 'EXCEEDED' ? 'var(--ruby-danger)' : 'rgba(234, 179, 8, 0.4)' }}
                    >
                      <option value="NOT_EXCEEDED">✓ ไม่เกินที่กฎหมายกำหนด (ไม่พบหรือ ≤ 50 mg%)</option>
                      <option value="EXCEEDED">⚠️ เกินที่กฎหมายกำหนด (&gt; 50 mg%)</option>
                      <option value="PENDING">⏳ อยู่ระหว่างรอผลตรวจจากนิติเวช / รพ.</option>
                      <option value="NOT_TESTED">⚪ ไม่ได้ตรวจ / ไม่สามารถตรวจได้</option>
                    </select>
                    <span style={{
                      fontSize: '11.5px',
                      color: formData.alcoholTestResult === 'EXCEEDED' ? 'var(--ruby-danger)' : formData.alcoholTestResult === 'NOT_EXCEEDED' ? 'var(--emerald-success)' : 'var(--text-dim)',
                      marginTop: '4px',
                      display: 'block'
                    }}>
                      {formData.alcoholTestResult === 'EXCEEDED' 
                        ? '⚠️ ผลตรวจเกิน 50 mg% ต้องแนบหลักฐานข้อ 8 ชี้แจง' 
                        : 'ผลตรวจระดับแอลกอฮอล์ตามหลักฐานข้อ 8'}
                    </span>
                  </div>
                </>
              ) : (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  padding: '12px 14px',
                  background: 'rgba(255, 255, 255, 0.02)',
                  borderRadius: '6px',
                  fontSize: '12.5px',
                  color: 'var(--text-dim)',
                  height: '100%',
                  boxSizing: 'border-box'
                }}>
                  {formData.incidentType === 'ILLNESS'
                    ? '🏥 กรณีป่วย / โรคประจำตัว: ได้รับการยกเว้นไม่ต้องระบุสถานะผู้ขับขี่และผลตรวจแอลกอฮอล์จราจร'
                    : '🛡️ กรณีปฏิบัติการรบ / เสี่ยงภัยความมั่นคง: เป็นไปตามระเบียบเงินสินไหมทดแทน ทบ.'}
                </div>
              )}
            </div>

            {formData.incidentType === 'ACCIDENT' && (
              <div style={{
                marginTop: '12px',
                padding: '8px 12px',
                background: 'rgba(234, 179, 8, 0.12)',
                border: '1px dashed rgba(234, 179, 8, 0.35)',
                borderRadius: '6px',
                fontSize: '12px',
                color: '#fef08a',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <Info size={16} color="var(--gold-primary)" />
                <span>
                  <strong>ข้อสังเกตกรณีอุบัติเหตุ:</strong> กรุณาแนบเอกสารข้อที่ 8 (หลักฐานพิสูจน์ระดับแอลกอฮอล์ในเลือด) และเอกสารข้อที่ 9 (ผลการสอบสวนของเจ้าหน้าที่ตำรวจ กรณีอุบัติเหตุทางถนน)
                </span>
              </div>
            )}
          </div>

          {/* ข้อมูลสาเหตุการสูญเสียเฉพาะกรณี (เสียชีวิต: ตามใบมรณบัตร / พิการ: อวัยวะที่สูญเสีย) */}
          <div style={{ marginTop: '16px' }}>
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label className="form-label required" style={{ marginBottom: 0 }}>
                  {formData.lossType === 'DECEASED' ? (
                    <span>สาเหตุการเสียชีวิต (ตามใบมรณบัตร)</span>
                  ) : (
                    <span>สาเหตุการสูญเสีย / อวัยวะที่สูญเสีย (กรณีพิการทุพพลภาพ)</span>
                  )}
                </label>
                <span className="badge" style={{
                  fontSize: '11px',
                  background: formData.lossType === 'DECEASED' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(234, 179, 8, 0.15)',
                  color: formData.lossType === 'DECEASED' ? '#fca5a5' : 'var(--gold-primary)',
                  border: formData.lossType === 'DECEASED' ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(234, 179, 8, 0.3)'
                }}>
                  {formData.lossType === 'DECEASED' ? '🏥 บันทึกตามใบมรณบัตร' : '♿ บันทึกอวัยวะที่สูญเสีย / ความพิการ'}
                </span>
              </div>
              <input 
                type="text" 
                className="form-input" 
                placeholder={
                  formData.lossType === 'DECEASED'
                    ? 'เช่น บาดแผลจากสะเก็ดระเบิดหลายแห่ง, เลือดออกในช่องท้องรุนแรง, ภาวะหัวใจหยุดเต้น...'
                    : 'เช่น สูญเสียขาทั้งสองข้างระดับเหนือเข่า, สูญเสียแขนซ้ายและสายตาข้างขวา, ทุพพลภาพอัมพาตท่อนล่าง...'
                }
                value={formData.lossSpecificCause || (formData.lossType === 'DECEASED' ? formData.deathCertificateCause : formData.disabledOrganDetail) || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormData((prev) => ({ 
                    ...prev, 
                    lossSpecificCause: val,
                    deathCertificateCause: prev.lossType === 'DECEASED' ? val : prev.deathCertificateCause,
                    disabledOrganDetail: prev.lossType === 'DISABLED' ? val : prev.disabledOrganDetail
                  }));
                }}
                required
              />
              <span style={{ fontSize: '11.5px', color: 'var(--text-dim)', marginTop: '4px', display: 'block' }}>
                {formData.lossType === 'DECEASED'
                  ? 'คัดลอกข้อความระบุสาเหตุการตายตามที่ปรากฏในเอกสารใบมรณบัตร (แบบ ท.ร.๔)'
                  : 'ระบุรายละเอียดอวัยวะที่สูญเสีย หรือลักษณะความพิการทุพพลภาพตามใบรับรองแพทย์หรือผลการประเมิน'}
              </span>
            </div>

            {/* สาเหตุการสูญเสีย (รายละเอียดและพฤติการณ์เหตุการณ์ - ตามพฤติกรรมในรายงาน กพ.4) - ขยายช่องกรอกขนาดใหญ่ */}
            <div className="form-group" style={{ marginTop: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label className="form-label required" style={{ marginBottom: 0, fontSize: '14.5px', color: 'var(--gold-light)' }}>
                  สาเหตุการสูญเสีย (รายละเอียดและพฤติการณ์เหตุการณ์ - ตามพฤติกรรมในรายงาน กพ.4)
                </label>
                <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                  {formData.causeOfLoss ? `${formData.causeOfLoss.length} ตัวอักษร` : 'กรอกได้หลายบรรทัด'}
                </span>
              </div>
              <textarea 
                className="form-textarea" 
                rows={5}
                style={{
                  width: '100%',
                  minHeight: '130px',
                  lineHeight: '1.6',
                  fontSize: '14px',
                  resize: 'vertical',
                  padding: '12px 14px',
                  borderRadius: '8px',
                  background: 'rgba(15, 23, 42, 0.65)',
                  border: '1px solid var(--border-glass)'
                }}
                placeholder="ระบุรายละเอียดและพฤติการณ์เหตุการณ์โดยละเอียดตามที่ระบุในแบบรายงานการสูญเสียกำลังพล (กพ.4) เช่น วัน เวลา เกิดเหตุ ขณะที่หน่วยทำการลาดตระเวนเส้นทาง รปภ.ครู ในพื้นที่... ได้ถูกกลุ่มผู้ก่อเหตุรุนแรงลอบวางระเบิดแสวงเครื่อง... ส่งผลให้กำลังพลได้รับบาดเจ็บบริเวณ... และเสียชีวิตระหว่างนำส่งโรงพยาบาล..."
                value={formData.causeOfLoss}
                onChange={(e) => setFormData({ ...formData, causeOfLoss: e.target.value })}
                required
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                  💡 ระบุรายละเอียดและพฤติการณ์ตามที่ระบุในแบบรายงานการสูญเสียกำลังพล (กพ.4) สามารถกรอกข้อความยาวและขึ้นบรรทัดใหม่ได้
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '11.5px', padding: '3px 10px' }}
                  onClick={() => {
                    if (!formData.causeOfLoss) {
                      setFormData({
                        ...formData,
                        causeOfLoss: `เมื่อวันที่ ${formatThaiDate(formData.lossDate) || '...'} เวลาประมาณ ... น. ขณะที่กำลังพลสังกัด ${formData.unitName || 'หน่วย...'} ได้รับคำสั่งให้ปฏิบัติภารกิจ... ในพื้นที่... ได้เกิดเหตุ... ส่งผลให้ได้รับบาดเจ็บบริเวณ... และเสียชีวิตในเวลาต่อมา ตามที่ปรากฏในแบบรายงาน กพ.4`
                      });
                    }
                  }}
                >
                  📝 ใส่โครงข้อความตัวอย่าง กพ.4
                </button>
              </div>
            </div>
          </div>

        </div>

        {/* Section 3: สถานที่เสียชีวิต / ปักหมุด Google Map */}
        <div className="glass-panel" style={{ padding: '24px', marginBottom: '24px', borderLeft: '4px solid var(--emerald-success)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div>
              <h2 style={{ fontSize: '17px', color: 'var(--gold-light)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MapPin size={18} color="var(--emerald-success)" />
                <span>3. สถานที่เสียชีวิต / เกิดเหตุ (ปักหมุด Google Map)</span>
              </h2>
              <p style={{ fontSize: '13px', color: 'var(--text-dim)', marginTop: '2px' }}>
                คลิกปักหมุดบนแผนที่ หรือเลือกพิกัดด่วน ระบบจะดึงข้อมูล ถนน ตำบล/แขวง อำเภอ/เขต จังหวัด อัตโนมัติ
              </p>
            </div>
          </div>

          <LocationPicker 
            value={formData.locationOfLoss}
            onChange={(loc) => setFormData({ ...formData, locationOfLoss: loc })}
          />
        </div>

        {/* Section 4: รายการเอกสารหลักฐานแนบ 12 รายการ ตามระเบียบ ทบ. */}
        <div className="glass-panel" style={{ padding: '24px', marginBottom: '28px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <h2 style={{ fontSize: '17px', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--gold-light)' }}>
                <Paperclip size={18} />
                <span>4. เอกสารหลักฐานประกอบแนบไฟล์ 12 รายการ (ตามระเบียบ ทบ.)</span>
              </h2>
              <p style={{ fontSize: '12.5px', color: 'var(--text-dim)', margin: '4px 0 0 0' }}>
                หลักเกณฑ์และเอกสารประกอบตามระเบียบกองทัพบก ว่าด้วยการประกันชีวิตกำลังพล ทบ. • หากเอกสารยังไม่ครบถ้วน สามารถกด &quot;บันทึกร่าง&quot; ไว้ก่อนได้
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '12px', color: 'var(--gold-primary)', fontWeight: 600 }}>
                🛡️ ไฟล์ขนาดไม่เกิน 10MB ต่อไฟล์ (PDF, JPG, PNG, DOC, DOCX)
              </div>
              <div style={{ fontSize: '11px', color: 'var(--ruby-danger)', marginTop: '2px' }}>
                🔒 ระบบมีระบบป้องกันความปลอดภัย ปฏิเสธไฟล์สั่งรัน (.exe, .bat, .cmd, .sh ฯลฯ) อัตโนมัติ
              </div>
            </div>
          </div>

          {/* ป้ายเตือนกรณีเสนอเรื่องเกินกว่า 30 วันหลังจากวันสูญเสีย */}
          {isOverdue30Days && (
            <div style={{
              marginBottom: '16px',
              padding: '12px 16px',
              borderRadius: '8px',
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              color: '#fca5a5',
              fontSize: '13px'
            }}>
              <AlertCircle size={20} color="var(--ruby-danger)" style={{ flexShrink: 0 }} />
              <div>
                <strong>⚠️ เสนอเรื่องเกินกว่า 30 วันหลังจากวันสูญเสีย ({daysOverdue} วัน)</strong>
                <span style={{ display: 'block', fontSize: '12px', color: '#fecaca', marginTop: '2px' }}>
                  ตามระเบียบ ทบ. กำหนดให้เสนอเรื่องภายใน 30 วันหลังเกิดเหตุ ในกรณีนี้จึง<strong>บังคับแนบเอกสารข้อ 12 (รายงานสาเหตุความล่าช้า)</strong> พร้อมระบุชี้แจงเหตุผลความจำเป็นในแบบฟอร์มด้านล่าง
                </span>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {attachedDocs.map((doc) => {
              const isHighRisk = formData.claimType === 'HIGH_RISK';
              const isDeceased = formData.lossType === 'DECEASED';
              const isDisabled = formData.lossType === 'DISABLED';
              const isIllness = formData.incidentType === 'ILLNESS';
              const isAccident = formData.incidentType === 'ACCIDENT';
              const isDriver = isAccident && formData.isDriver === 'YES';

              // กำหนดเงื่อนไขบังคับและข้อยกเว้นของแต่ละเอกสาร
              let isMandatory = false;
              let isExempt = false;
              let badgeText = '';
              let badgeType = 'default'; // 'mandatory' | 'exempt' | 'info'
              let displayNote = doc.note || '';

              if (doc.index === 1) {
                isMandatory = true;
                badgeText = '★ บังคับแนบ (ทุกกรณี)';
                badgeType = 'mandatory';
                displayNote = 'หนังสือราชการของหน่วย เสนอขอรับเงินค่าสินไหมทดแทนในการประกันชีวิต';
              } else if (doc.index === 2) {
                isMandatory = true;
                badgeText = isDeceased ? '★ บังคับแนบ (รายงาน กพ.4)' : '★ บังคับแนบ (รายงาน กพ.3)';
                badgeType = 'mandatory';
                displayNote = isDeceased ? 'กรณีเสียชีวิตแนบแบบรายงาน กพ.4' : 'กรณีทุพพลภาพแนบแบบรายงาน กพ.3';
              } else if (doc.index === 3) {
                // รายงานการสอบสวนของหน่วย (ยกเว้นป่วยเจ็บ)
                if (isIllness || isDisabled) {
                  isExempt = true;
                  badgeText = '✓ ยกเว้นไม่ต้องแนบ (กรณีป่วยเจ็บ/ทุพพลภาพ)';
                  badgeType = 'exempt';
                  displayNote = 'ได้รับการยกเว้นไม่ต้องแนบรายงานการสอบสวน (ยกเว้นกรณีเสียชีวิตจากการป่วยเจ็บ)';
                } else {
                  isMandatory = true;
                  badgeText = '★ บังคับแนบ (กรณีอุบัติเหตุ/การรบ/อื่นๆ)';
                  badgeType = 'mandatory';
                  displayNote = 'รายงานหรือบันทึกการสอบสวนเกี่ยวกับสาเหตุแห่งการเสียชีวิตของหน่วย';
                }
              } else if (doc.index === 4) {
                // เอกสารผู้เสียชีวิต (มรณบัตร + ทะเบียนบ้านประทับตราตาย)
                if (isDisabled) {
                  isExempt = true;
                  badgeText = '✓ ยกเว้นไม่ต้องแนบ (กรณีพิการทุพพลภาพ)';
                  badgeType = 'exempt';
                  displayNote = 'กรณีพิการทุพพลภาพได้รับการยกเว้นไม่ต้องแนบ';
                } else {
                  isMandatory = true;
                  badgeText = '★ บังคับแนบ (มรณบัตร & ทะเบียนบ้านตาย)';
                  badgeType = 'mandatory';
                  displayNote = 'สำเนาใบมรณบัตร และ สำเนาทะเบียนบ้านประทับตรา "ตาย"';
                }
              } else if (doc.index === 5) {
                isMandatory = true;
                badgeText = '★ บังคับแนบ (หนังสือแสดงเจตนา/ป.ค.14)';
                badgeType = 'mandatory';
                displayNote = 'หนังสือแสดงเจตนาระบุผู้รับประโยชน์ หรือคำสั่งกำหนดให้เป็นผู้รับประโยชน์ หรือผลสอบสวนทายาท ป.ค.14';
              } else if (doc.index === 6) {
                isMandatory = true;
                badgeText = '★ บังคับแนบ (บัตร ปปช. + ทะเบียนบ้าน + ยินยอม)';
                badgeType = 'mandatory';
                displayNote = 'สำเนาบัตร ปปช. ผู้รับเงินสินไหม, สำเนาทะเบียนบ้าน และ หนังสือแสดงความยินยอมเปิดเผยข้อมูลส่วนบุคคล';
              } else if (doc.index === 7) {
                isMandatory = true;
                badgeText = '★ บังคับแนบ (แบบฟอร์ม ปช.11)';
                badgeType = 'mandatory';
                displayNote = 'หนังสือเรียกร้องค่าสินไหมมรณกรรม ของบริษัทประกันชีวิต (แบบ ปช.11)';
              } else if (doc.index === 8) {
                // หลักฐานสารเสพติด/แอลกอฮอล์ (กรณีอุบัติเหตุและเป็นผู้ขับขี่)
                if (isAccident && isDriver) {
                  isMandatory = true;
                  badgeText = '★ บังคับแนบ (กรณีอุบัติเหตุและเป็นผู้ขับขี่)';
                  badgeType = 'mandatory';
                  displayNote = 'ผลตรวจวัดระดับสารเสพติดและแอลกอฮอล์ในเลือดของกำลังพลผู้ขับขี่';
                } else {
                  isExempt = true;
                  badgeText = '✓ ยกเว้นไม่ต้องแนบ (มิใช่อุบัติเหตุที่เป็นผู้ขับขี่)';
                  badgeType = 'exempt';
                  displayNote = 'ยกเว้นไม่ต้องแนบสำหรับกรณีที่มิใช่อุบัติเหตุที่เป็นผู้ขับขี่';
                }
              } else if (doc.index === 9) {
                // เอกสารสอบสวน ตร.
                if (isIllness) {
                  isExempt = true;
                  badgeText = '✓ ยกเว้นไม่ต้องแนบ (กรณีป่วยเจ็บทั่วไป)';
                  badgeType = 'exempt';
                  displayNote = 'กรณีเสียชีวิตจากการป่วยเจ็บทั่วไป ไม่จำเป็นต้องแนบบันทึกประจำวัน ตร.';
                } else if (isAccident) {
                  badgeText = '★ ควรแนบ (กรณีเกิดอุบัติเหตุ/ผิดธรรมชาติ)';
                  badgeType = 'info';
                  displayNote = 'กรณีเสียชีวิตจากอุบัติเหตุหรือผิดธรรมชาติ ซึ่งการตายไม่แน่ชัด';
                } else {
                  badgeText = 'เอกสารประกอบเพิ่มเติม';
                  badgeType = 'default';
                  displayNote = 'เอกสารสอบสวนหรือบันทึกประจำวัน ตร. (ถ้ามี)';
                }
              } else if (doc.index === 10) {
                // รูปถ่าย 4x6 นิ้ว (กรณีรับเงินเกิน 100,000 บ.)
                if (isHighRisk) {
                  isMandatory = true;
                  badgeText = '★ บังคับแนบ (กรณีรับเงินเกิน 100,000 บาท)';
                  badgeType = 'mandatory';
                  displayNote = 'บังคับแนบรูปถ่ายขนาด 4x6 นิ้ว สำหรับกรณีรับเงินค่าสินไหม 300,000 บาท';
                } else {
                  isExempt = true;
                  badgeText = '✓ ยกเว้นไม่ต้องแนบ (กรณีรับเงิน 60,000 บาท)';
                  badgeType = 'exempt';
                  displayNote = 'กรณีรับเงินค่าสินไหม 60,000 บาท ได้รับการยกเว้นไม่ต้องแนบ';
                }
              } else if (doc.index === 11) {
                isMandatory = true;
                badgeText = '★ บังคับแนบ (พร้อมกรอกที่อยู่ เบอร์โทร อีเมล)';
                badgeType = 'mandatory';
                displayNote = 'สำเนาสมุดบัญชีเงินฝาก (ไม่ระบุธนาคาร) ของทายาท พร้อมกรอกข้อมูลที่อยู่ เบอร์โทรศัพท์ และอีเมล';
              } else if (doc.index === 12) {
                // รายงานสาเหตุความล่าช้า (เกิน 30 วัน)
                if (isOverdue30Days) {
                  isMandatory = true;
                  badgeText = `★ บังคับแนบ (เสนอเรื่องเกิน 30 วัน: ${daysOverdue} วัน)`;
                  badgeType = 'mandatory';
                  displayNote = 'กรณีเสนอเรื่องถึง กพ.ทบ. เกินกว่า 30 วันหลังจากกำลังพลเสียชีวิต ต้องแนบรายงานชี้แจงความล่าช้า';
                } else {
                  isExempt = true;
                  badgeText = `✓ ยกเว้นไม่ต้องแนบ (เสนอเรื่องภายใน 30 วัน: ${daysOverdue} วัน)`;
                  badgeType = 'exempt';
                  displayNote = 'เสนอเรื่องภายในระยะเวลา 30 วันตามระเบียบ ได้รับการยกเว้นไม่ต้องแนบ';
                }
              }

              return (
                <div 
                  key={doc.index}
                  style={{
                    padding: '14px 16px',
                    borderRadius: '8px',
                    background: doc.uploaded 
                      ? 'rgba(16, 185, 129, 0.08)' 
                      : (isExempt ? 'rgba(255, 255, 255, 0.015)' : 'rgba(255, 255, 255, 0.03)'),
                    border: doc.uploaded 
                      ? '1px solid rgba(16, 185, 129, 0.3)' 
                      : (isExempt ? '1px dashed rgba(255, 255, 255, 0.08)' : '1px solid var(--border-glass)'),
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    opacity: (isExempt && !doc.uploaded) ? 0.75 : 1
                  }}
                >
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        background: doc.uploaded 
                          ? 'var(--emerald-success)' 
                          : (isExempt ? 'rgba(255, 255, 255, 0.05)' : 'rgba(255, 255, 255, 0.1)'),
                        color: doc.uploaded ? '#070d1e' : 'var(--text-dim)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: '12px',
                        flexShrink: 0
                      }}>
                        {doc.index}
                      </div>

                      <div>
                        <div style={{ fontWeight: 600, fontSize: '14px', color: doc.uploaded ? '#fff' : '#cbd5e1', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                          <span>{doc.name}</span>
                          {isMandatory && <span style={{ color: 'var(--ruby-danger)', fontWeight: 700 }}>*</span>}
                          {badgeText && (
                            <span style={{
                              fontSize: '11px',
                              padding: '1px 8px',
                              borderRadius: '4px',
                              background: badgeType === 'mandatory' 
                                ? 'rgba(239, 68, 68, 0.15)' 
                                : badgeType === 'exempt' 
                                ? 'rgba(16, 185, 129, 0.12)' 
                                : 'rgba(234, 179, 8, 0.15)',
                              color: badgeType === 'mandatory' 
                                ? '#fca5a5' 
                                : badgeType === 'exempt' 
                                ? 'var(--emerald-success)' 
                                : 'var(--gold-primary)',
                              border: badgeType === 'mandatory' 
                                ? '1px solid rgba(239, 68, 68, 0.3)' 
                                : badgeType === 'exempt' 
                                ? '1px solid rgba(16, 185, 129, 0.25)' 
                                : '1px solid rgba(234, 179, 8, 0.3)'
                            }}>
                              {badgeText}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '12px', color: badgeType === 'mandatory' ? 'var(--gold-primary)' : 'var(--text-dim)', marginTop: '2px' }}>
                          {displayNote ? `(${displayNote})` : 'เอกสารประกอบตามระเบียบ ทบ.'}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      {doc.uploaded ? (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginRight: '4px' }}>
                            <span 
                              style={{ 
                                fontSize: '12px', 
                                color: 'var(--emerald-success)', 
                                fontWeight: 500, 
                                maxWidth: '180px', 
                                overflow: 'hidden', 
                                textOverflow: 'ellipsis', 
                                whiteSpace: 'nowrap' 
                              }} 
                              title={doc.fileName}
                            >
                              📎 {doc.fileName}
                            </span>
                            {doc.fileSize > 0 && (
                              <span style={{ fontSize: '11px', color: 'var(--text-dim)' }}>
                                ({(doc.fileSize / (1024 * 1024)).toFixed(2)} MB)
                              </span>
                            )}
                          </div>

                          {/* ปุ่มพรีวิวเอกสารที่แนบ */}
                          <button
                            type="button"
                            onClick={() => handleOpenPreviewDoc(doc)}
                            className="btn btn-secondary btn-sm"
                            style={{
                              padding: '6px 12px',
                              fontSize: '12px',
                              gap: '5px',
                              background: 'rgba(20, 184, 166, 0.15)',
                              borderColor: 'var(--cyan-accent)',
                              color: 'var(--cyan-accent)'
                            }}
                            title="กดดูพรีวิวเอกสารที่แนบนี้"
                          >
                            <Eye size={14} />
                            <span>พรีวิวเอกสาร</span>
                          </button>

                          {/* ปุ่มเปลี่ยนไฟล์ */}
                          <label 
                            className="btn btn-secondary btn-sm" 
                            style={{ cursor: 'pointer', padding: '6px 10px', fontSize: '12px', gap: '5px' }}
                            title="เลือกไฟล์ใหม่เพื่อแทนที่เอกสารนี้ (ขนาดไม่เกิน 10MB)"
                          >
                            <Upload size={13} />
                            <span>เปลี่ยนไฟล์</span>
                            <input 
                              type="file" 
                              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                              style={{ display: 'none' }} 
                              onChange={(e) => {
                                handleFileUpload(doc.index, e);
                                e.target.value = '';
                              }} 
                            />
                          </label>

                          {/* ปุ่มลบเอกสารเพื่อแนบใหม่ */}
                          <button
                            type="button"
                            onClick={() => handleRemoveFile(doc.index)}
                            className="btn btn-sm"
                            style={{
                              padding: '6px 10px',
                              fontSize: '12px',
                              gap: '5px',
                              background: 'rgba(239, 68, 68, 0.15)',
                              border: '1px solid rgba(239, 68, 68, 0.4)',
                              color: '#fca5a5',
                              cursor: 'pointer'
                            }}
                            title="ลบเอกสารนี้เพื่อแนบไฟล์ใหม่"
                          >
                            <Trash2 size={13} />
                            <span>ลบเอกสาร</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenPreviewDoc(doc)}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '6px 10px', fontSize: '12px', gap: '5px', color: 'var(--text-dim)' }}
                            title="ดูตัวอย่างแบบฟอร์มทางการ"
                          >
                            <Eye size={13} />
                            <span>ดูตัวอย่าง</span>
                          </button>

                          <label 
                            className="btn btn-secondary btn-sm" 
                            style={{ 
                              cursor: 'pointer', 
                              padding: '6px 14px', 
                              fontSize: '12px', 
                              gap: '6px', 
                              borderColor: isExempt ? 'var(--border-glass)' : 'var(--gold-primary)', 
                              color: isExempt ? 'var(--text-dim)' : 'var(--gold-light)' 
                            }}
                            title="กดแนบไฟล์เอกสารนี้ (ขนาดไม่เกิน 10MB)"
                          >
                            <Upload size={14} />
                            <span>{isExempt ? 'แนบไฟล์ (ไม่บังคับ)' : 'แนบไฟล์'}</span>
                            <input 
                              type="file" 
                              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                              style={{ display: 'none' }} 
                              onChange={(e) => {
                                handleFileUpload(doc.index, e);
                                e.target.value = '';
                              }} 
                            />
                          </label>
                        </>
                      )}
                    </div>
                  </div>

                  {/* กล่องกรอกข้อมูลเพิ่มเติมเฉพาะสำหรับเอกสารข้อ 11: ข้อมูลทายาท/ผู้รับเงินสินไหม (รองรับกรณีมีทายาท 1 หรือหลายคน) */}
                  {doc.index === 11 && (
                    <div style={{
                      marginTop: '8px',
                      padding: '16px',
                      borderRadius: '8px',
                      background: 'rgba(212, 175, 55, 0.05)',
                      border: '1px solid rgba(212, 175, 55, 0.25)',
                      width: '100%'
                    }}>
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '10px',
                        marginBottom: '14px',
                        borderBottom: '1px solid rgba(212, 175, 55, 0.2)',
                        paddingBottom: '10px'
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--gold-primary)' }}>
                            👤 ข้อมูลทายาทผู้มีสิทธิรับเงินสินไหม และรายละเอียดบัญชีเงินฝาก (เอกสารข้อ 11)
                          </span>
                          <span style={{
                            fontSize: '11.5px',
                            padding: '2px 8px',
                            borderRadius: '12px',
                            background: 'rgba(212, 175, 55, 0.15)',
                            color: 'var(--gold-light)',
                            border: '1px solid rgba(212, 175, 55, 0.3)'
                          }}>
                            ทายาท {formData.heirs?.length || 1} คน
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          {formData.heirs?.length > 1 && (
                            <button
                              type="button"
                              onClick={handleSplitEqualPercentage}
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: '11.5px', padding: '4px 10px', color: '#93c5fd', borderColor: '#3b82f6' }}
                              title="แบ่งสัดส่วนการรับเงินสินไหมเท่าๆ กันอัตโนมัติ"
                            >
                              ⚖️ แบ่งสัดส่วนเท่ากัน ({Number((100 / (formData.heirs?.length || 1)).toFixed(1))}%)
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleAddHeir}
                            className="btn btn-primary btn-sm"
                            style={{
                              fontSize: '12px',
                              padding: '5px 12px',
                              gap: '6px',
                              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                              border: 'none',
                              color: '#fff',
                              fontWeight: 600
                            }}
                            title="กดเพื่อเพิ่มข้อมูลทายาทคนต่อไป"
                          >
                            <Plus size={14} />
                            <span>+ เพิ่มข้อมูลทายาทคนต่อไป</span>
                          </button>
                        </div>
                      </div>

                      {/* รายการทายาทแต่ละคน */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        {(formData.heirs || []).map((heir, hIdx) => {
                          const heirCompensation = ((formData.claimType === 'HIGH_RISK' ? 300000 : 60000) * (Number(heir.percentage) || (formData.heirs.length === 1 ? 100 : 0)) / 100);

                          return (
                            <div
                              key={heir.id || hIdx}
                              style={{
                                padding: '14px',
                                borderRadius: '8px',
                                background: 'rgba(255, 255, 255, 0.025)',
                                border: '1px solid rgba(255, 255, 255, 0.08)',
                                position: 'relative'
                              }}
                            >
                              <div style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                marginBottom: '12px',
                                flexWrap: 'wrap',
                                gap: '8px'
                              }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span style={{
                                    width: '24px',
                                    height: '24px',
                                    borderRadius: '50%',
                                    background: 'var(--gold-primary)',
                                    color: '#000',
                                    fontWeight: 700,
                                    fontSize: '12px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center'
                                  }}>
                                    {hIdx + 1}
                                  </span>
                                  <strong style={{ fontSize: '13.5px', color: '#fff' }}>
                                    ทายาทคนที่ {hIdx + 1}: {heir.name || '(ยังไม่ได้ระบุชื่อ)'}
                                  </strong>
                                  {heir.relation && (
                                    <span style={{ fontSize: '11px', color: '#93c5fd', background: 'rgba(59, 130, 246, 0.15)', padding: '1px 8px', borderRadius: '4px' }}>
                                      {heir.relation}
                                    </span>
                                  )}
                                  {heir.percentage && (
                                    <span style={{ fontSize: '11.5px', color: 'var(--emerald-success)', fontWeight: 600 }}>
                                      สัดส่วน: {heir.percentage}% (ประมาณ {heirCompensation.toLocaleString('th-TH')} บ.)
                                    </span>
                                  )}
                                </div>

                                {formData.heirs.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveHeir(hIdx)}
                                    className="btn btn-sm"
                                    style={{
                                      fontSize: '11.5px',
                                      padding: '3px 8px',
                                      background: 'rgba(239, 68, 68, 0.12)',
                                      border: '1px solid rgba(239, 68, 68, 0.3)',
                                      color: '#fca5a5'
                                    }}
                                    title="ลบข้อมูลทายาทคนนี้"
                                  >
                                    <Trash2 size={12} />
                                    <span>ลบทายาทคนที่ {hIdx + 1}</span>
                                  </button>
                                )}
                              </div>

                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
                                <div>
                                  <label style={{ fontSize: '12px', color: 'var(--text-dim)', display: 'block', marginBottom: '4px' }}>
                                    ชื่อ - สกุล ทายาท/ผู้รับเงิน <span style={{ color: 'var(--ruby-danger)' }}>*</span>
                                  </label>
                                  <input
                                    type="text"
                                    className="form-input"
                                    placeholder="เช่น นางสมศรี ใจภักดี"
                                    value={heir.name || ''}
                                    onChange={(e) => handleHeirChange(hIdx, 'name', e.target.value)}
                                    style={{ width: '100%', fontSize: '13px' }}
                                    required
                                  />
                                </div>

                                <div>
                                  <label style={{ fontSize: '12px', color: 'var(--text-dim)', display: 'block', marginBottom: '4px' }}>
                                    ความสัมพันธ์กับกำลังพล
                                  </label>
                                  <select
                                    className="form-select"
                                    value={heir.relation || 'คู่สมรส'}
                                    onChange={(e) => handleHeirChange(hIdx, 'relation', e.target.value)}
                                    style={{ width: '100%', fontSize: '13px' }}
                                  >
                                    <option value="คู่สมรส">คู่สมรส</option>
                                    <option value="บุตร">บุตร</option>
                                    <option value="บิดา">บิดา</option>
                                    <option value="มารดา">มารดา</option>
                                    <option value="พี่น้อง">พี่น้อง</option>
                                    <option value="ผู้รับประโยชน์ตามหนังสือแสดงเจตนา">ผู้รับประโยชน์ตามหนังสือแสดงเจตนา</option>
                                    <option value="ทายาทตาม ป.ค.14">ทายาทตาม ป.ค.14</option>
                                    <option value="อื่นๆ">อื่นๆ</option>
                                  </select>
                                </div>

                                <div>
                                  <label style={{ fontSize: '12px', color: 'var(--text-dim)', display: 'block', marginBottom: '4px' }}>
                                    สัดส่วนการรับเงิน (%)
                                  </label>
                                  <input
                                    type="number"
                                    min="1"
                                    max="100"
                                    step="0.01"
                                    className="form-input"
                                    placeholder="เช่น 100 หรือ 50"
                                    value={heir.percentage || ''}
                                    onChange={(e) => handleHeirChange(hIdx, 'percentage', e.target.value)}
                                    style={{ width: '100%', fontSize: '13px' }}
                                  />
                                </div>

                                <div>
                                  <label style={{ fontSize: '12px', color: 'var(--text-dim)', display: 'block', marginBottom: '4px' }}>
                                    ธนาคาร (มีตัวเลือก ธนาคารไทยทุกธนาคาร)
                                  </label>
                                  <select
                                    className="form-select"
                                    value={heir.bank && !THAI_BANKS.includes(heir.bank) && heir.bank !== 'ธนาคารอื่นๆ' ? heir.bank : (heir.bank || '')}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (val === 'OTHER') {
                                        handleHeirChange(hIdx, 'bank', 'ธนาคารอื่นๆ');
                                      } else {
                                        handleHeirChange(hIdx, 'bank', val);
                                      }
                                    }}
                                    style={{ width: '100%', fontSize: '13px' }}
                                  >
                                    <option value="">-- เลือกธนาคาร (ทุกธนาคารในประเทศไทย) --</option>
                                    {heir.bank && !THAI_BANKS.includes(heir.bank) && heir.bank !== 'ธนาคารอื่นๆ' && (
                                      <option value={heir.bank}>{heir.bank}</option>
                                    )}
                                    {THAI_BANKS.map((bName) => (
                                      <option key={bName} value={bName}>{bName}</option>
                                    ))}
                                    <option value="OTHER">🏦 ธนาคารอื่นๆ / สหกรณ์ออมทรัพย์ (ระบุเอง)...</option>
                                  </select>
                                  {(heir.bank === 'ธนาคารอื่นๆ' || (heir.bank && !THAI_BANKS.includes(heir.bank))) && (
                                    <input
                                      type="text"
                                      className="form-input"
                                      style={{ marginTop: '6px', width: '100%', fontSize: '12.5px' }}
                                      placeholder="พิมพ์ระบุชื่อธนาคาร หรือสหกรณ์ออมทรัพย์"
                                      value={heir.bank === 'ธนาคารอื่นๆ' ? '' : heir.bank}
                                      onChange={(e) => handleHeirChange(hIdx, 'bank', e.target.value || 'ธนาคารอื่นๆ')}
                                    />
                                  )}
                                </div>

                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                    <label style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                                      เลขที่บัญชีเงินฝากทายาท
                                    </label>
                                    <span style={{ fontSize: '11px', color: (heir.bankAccount || '').length === 15 ? 'var(--amber-warning)' : 'var(--text-muted)' }}>
                                      {(heir.bankAccount || '').length}/15 หลัก
                                    </span>
                                  </div>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    maxLength={15}
                                    className="form-input"
                                    placeholder="ระบุตัวเลขบัญชี ไม่เกิน 15 หลัก"
                                    value={heir.bankAccount || ''}
                                    onChange={(e) => handleHeirChange(hIdx, 'bankAccount', e.target.value.replace(/\D/g, '').slice(0, 15))}
                                    style={{ width: '100%', fontSize: '13px', fontFamily: 'monospace' }}
                                  />
                                  <span style={{ fontSize: '11px', color: 'var(--text-dim)', display: 'block', marginTop: '3px' }}>
                                    กรอกเฉพาะตัวเลข ไม่เกิน 15 หลัก
                                  </span>
                                </div>

                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                    <label style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                                      เบอร์โทรศัพท์ติดต่อทายาท <span style={{ color: 'var(--ruby-danger)' }}>*</span>
                                    </label>
                                    <span style={{
                                      fontSize: '11px',
                                      color: (heir.phone || '').length === 10 ? 'var(--emerald-success)' : ((heir.phone || '').length > 0 ? 'var(--amber-warning)' : 'var(--text-muted)'),
                                      fontWeight: (heir.phone || '').length === 10 ? 600 : 400
                                    }}>
                                      {(heir.phone || '').length === 10 ? '✓ ครบ 10 หลัก' : `${(heir.phone || '').length}/10 หลัก`}
                                    </span>
                                  </div>
                                  <input
                                    type="tel"
                                    inputMode="tel"
                                    pattern="[0-9]{10}"
                                    maxLength={10}
                                    className="form-input"
                                    placeholder="เช่น 0812345678 (ตัวเลข 10 หลัก)"
                                    value={heir.phone || ''}
                                    onChange={(e) => handleHeirChange(hIdx, 'phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                                    style={{ width: '100%', fontSize: '13px', fontFamily: 'monospace' }}
                                    required
                                  />
                                  <span style={{ fontSize: '11px', color: 'var(--text-dim)', display: 'block', marginTop: '3px' }}>
                                    กรอกตัวเลข 10 หลัก (เช่น 0812345678)
                                  </span>
                                </div>

                                <div>
                                  <label style={{ fontSize: '12px', color: 'var(--text-dim)', display: 'block', marginBottom: '4px' }}>
                                    อีเมลติดต่อทายาท (ถ้ามี)
                                  </label>
                                  <input
                                    type="email"
                                    className="form-input"
                                    placeholder="เช่น heir@example.com"
                                    value={heir.email || ''}
                                    onChange={(e) => handleHeirChange(hIdx, 'email', e.target.value)}
                                    style={{ width: '100%', fontSize: '13px' }}
                                  />
                                </div>

                                <div style={{ gridColumn: '1 / -1' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                    <label style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                                      ที่อยู่ปัจจุบันของทายาท (สำหรับจัดส่งเอกสารและประสานงาน) <span style={{ color: 'var(--ruby-danger)' }}>*</span>
                                    </label>
                                    {hIdx > 0 && formData.heirs[0]?.address && (
                                      <button
                                        type="button"
                                        onClick={() => handleHeirChange(hIdx, 'address', formData.heirs[0].address)}
                                        style={{ background: 'transparent', border: 'none', color: '#93c5fd', fontSize: '11px', cursor: 'pointer', textDecoration: 'underline' }}
                                      >
                                        🏠 ใช้ที่อยู่เดียวกับทายาทคนที่ 1
                                      </button>
                                    )}
                                  </div>
                                  <input
                                    type="text"
                                    className="form-input"
                                    placeholder="ระบุที่อยู่ปัจจุบัน เช่น เลขที่... หมู่... ถนน... ต.... อ.... จ.... รหัสไปรษณีย์..."
                                    value={heir.address || ''}
                                    onChange={(e) => handleHeirChange(hIdx, 'address', e.target.value)}
                                    style={{ width: '100%', fontSize: '13px' }}
                                    required
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* ปุ่มเพิ่มทายาทคนต่อไปด้านล่าง */}
                      <div style={{
                        marginTop: '14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '10px',
                        paddingTop: '10px',
                        borderTop: '1px dashed rgba(212, 175, 55, 0.2)'
                      }}>
                        <button
                          type="button"
                          onClick={handleAddHeir}
                          className="btn btn-secondary btn-sm"
                          style={{
                            fontSize: '12px',
                            gap: '6px',
                            borderColor: 'var(--gold-primary)',
                            color: 'var(--gold-light)'
                          }}
                        >
                          <Plus size={14} />
                          <span>+ เพิ่มข้อมูลทายาทคนต่อไป (ทายาทคนที่ {(formData.heirs?.length || 1) + 1})</span>
                        </button>

                        <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                          สัดส่วนรวม: <strong style={{
                            color: (formData.heirs || []).reduce((sum, h) => sum + (Number(h.percentage) || 0), 0) === 100
                              ? 'var(--emerald-success)'
                              : 'var(--gold-primary)'
                          }}>
                            {(formData.heirs || []).reduce((sum, h) => sum + (Number(h.percentage) || 0), 0)}%
                          </strong>
                          {formData.heirs?.length > 1 && (
                            <span style={{ marginLeft: '6px', color: '#94a3b8' }}>
                              (ยอดเงินรวม {((formData.claimType === 'HIGH_RISK' ? 300000 : 60000)).toLocaleString('th-TH')} บาท)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* กล่องกรอกข้อมูลเพิ่มเติมเฉพาะสำหรับเอกสารข้อ 12: รายงานสาเหตุความล่าช้า (กรณีเสนอเรื่องเกินกว่า 30 วันหลังจากกำลังพลเสียชีวิต) */}
                  {doc.index === 12 && (
                    <div style={{
                      marginTop: '8px',
                      padding: '14px 16px',
                      borderRadius: '8px',
                      background: isOverdue30Days ? 'rgba(239, 68, 68, 0.06)' : 'rgba(255, 255, 255, 0.02)',
                      border: isOverdue30Days ? '1px solid rgba(239, 68, 68, 0.3)' : '1px dashed var(--border-glass)',
                      width: '100%'
                    }}>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: isOverdue30Days ? '#fca5a5' : 'var(--text-dim)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>⏳ บันทึกชี้แจงรายงานสาเหตุความล่าช้า (กรณีเสนอเรื่องถึง กพ.ทบ. เกินกว่า 30 วัน)</span>
                        {isOverdue30Days && <span style={{ color: 'var(--ruby-danger)' }}>*</span>}
                      </div>
                      <textarea
                        className="form-textarea"
                        rows={2}
                        placeholder={
                          isOverdue30Days
                            ? `ระบุรายงานสาเหตุความล่าช้า (เนื่องจากเสนอเรื่องเกิน 30 วัน: ${daysOverdue} วัน) เช่น อยู่ระหว่างรอผลชันสูตรพลิกศพของแพทย์/ตร., รอคำสั่งปลด, รอการประสานงานรวบรวมเอกสารทายาทต่างพื้นที่ ฯลฯ`
                            : 'เสนอเรื่องภายในระยะเวลา 30 วันตามระเบียบ (ไม่จำเป็นต้องกรอก หรือระบุข้อความชี้แจงเพิ่มเติมถ้ามี)'
                        }
                        value={formData.delayReason}
                        onChange={(e) => setFormData({ ...formData, delayReason: e.target.value })}
                        style={{ width: '100%', fontSize: '13px' }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Submit Actions */}
        <div style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          flexWrap: 'wrap', 
          gap: '16px',
          padding: '20px 24px',
          background: 'rgba(255, 255, 255, 0.03)',
          border: '1px solid var(--border-glass)',
          borderRadius: '12px'
        }}>
          <div>
            <button 
              type="button" 
              onClick={() => router.push('/claims')} 
              className="btn btn-secondary"
              disabled={submitting || savingDraft}
            >
              ยกเลิก / กลับหน้ารายการ
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            {/* ปุ่มบันทึกร่าง: แสดงเฉพาะกรณีสร้างใหม่หรือแก้ไขแบบร่าง */}
            {!isEditingExistingClaim && (
              <button 
                type="button"
                onClick={handleSaveDraft}
                className="btn btn-secondary"
                style={{ 
                  background: 'rgba(245, 158, 11, 0.15)', 
                  color: '#fbbf24', 
                  border: '1px solid rgba(245, 158, 11, 0.45)',
                  padding: '12px 24px', 
                  fontSize: '14px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
                disabled={submitting || savingDraft}
                title="บันทึกข้อมูลและไฟล์ที่แนบไว้ชั่วคราว เพื่อรอรวบรวมเอกสารอื่นเพิ่มเติม"
              >
                <Save size={18} />
                <span>{savingDraft ? 'กำลังบันทึกแบบร่าง...' : isEditingDraft ? '💾 บันทึกแบบร่างต่อ (ยังไม่ส่งเรื่อง)' : '💾 บันทึกร่าง (รอเอกสารอื่น)'}</span>
              </button>
            )}

            {/* ปุ่มส่งเรื่อง / บันทึกการแก้ไข */}
            <button 
              type="submit" 
              className="btn btn-primary"
              style={{ padding: '12px 28px', fontSize: '15px', display: 'inline-flex', alignItems: 'center', gap: '8px' }}
              disabled={submitting || savingDraft}
              title={isEditingExistingClaim ? 'บันทึกการแก้ไขข้อมูลคำร้องทั้งหมด' : 'ตรวจสอบเอกสารครบถ้วนแล้วและส่งเรื่องเสนอขอรับสิทธิสินไหมเข้าสู่ระบบ'}
            >
              {isEditingExistingClaim ? <Save size={18} /> : <FileCheck size={18} />}
              <span>
                {isEditingExistingClaim
                  ? (submitting ? 'กำลังบันทึกการแก้ไข...' : '💾 บันทึกการแก้ไขข้อมูลคำร้อง')
                  : (submitting ? 'กำลังส่งเรื่องเสนอ...' : isEditingDraft ? '🚀 ส่งเรื่องเสนอขอรับสิทธิสินไหม' : '🚀 ยื่นเสนอเรื่องขอรับสิทธิเงินสินไหม')}
              </span>
            </button>
          </div>
        </div>

      </form>

      {/* ========================================================================= */}
      {/* MODAL: แจ้งเตือนสถานะการบันทึกแบบร่าง (ย้ำรับทราบว่ายังไม่ส่งเรื่องไป กพ.ทบ.) */}
      {/* ========================================================================= */}
      {draftPopup && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(2, 8, 12, 0.85)',
          backdropFilter: 'blur(10px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 250,
          padding: '20px'
        }}>
          <div className="glass-panel" style={{
            width: '100%',
            maxWidth: '520px',
            background: 'var(--bg-surface, rgba(4, 20, 23, 0.98))',
            border: `2px solid ${draftPopup.status === 'success' ? 'var(--amber-warning)' : 'var(--ruby-danger)'}`,
            boxShadow: '0 25px 60px rgba(0, 0, 0, 0.85)',
            borderRadius: '16px',
            overflow: 'hidden',
            position: 'relative'
          }}>
            <div style={{
              height: '5px',
              background: draftPopup.status === 'success'
                ? 'linear-gradient(90deg, #f59e0b, #10b981)'
                : 'var(--ruby-danger)'
            }} />

            <button
              type="button"
              onClick={() => setDraftPopup(null)}
              style={{
                position: 'absolute',
                top: '14px',
                right: '14px',
                background: 'rgba(255, 255, 255, 0.08)',
                border: 'none',
                borderRadius: '50%',
                width: '32px',
                height: '32px',
                color: 'var(--text-muted)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
              title="ปิดหน้าต่าง"
            >
              <X size={18} />
            </button>

            <div style={{ padding: '26px 24px 22px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
                <div style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '12px',
                  background: draftPopup.status === 'success' ? 'rgba(245, 158, 11, 0.2)' : 'rgba(239, 68, 68, 0.2)',
                  color: draftPopup.status === 'success' ? '#fbbf24' : '#f87171',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  {draftPopup.status === 'success' ? <CheckCircle2 size={26} /> : <AlertCircle size={26} />}
                </div>
                <div>
                  <h3 style={{ fontSize: '17px', fontWeight: 700, color: '#fff', margin: 0 }}>
                    {draftPopup.title}
                  </h3>
                  {draftPopup.trackingCode && (
                    <div style={{ fontSize: '12.5px', color: 'var(--gold-light)', marginTop: '2px' }}>
                      รหัสแบบร่าง: <strong>{draftPopup.trackingCode}</strong>
                    </div>
                  )}
                </div>
              </div>

              <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', marginBottom: '14px', lineHeight: 1.6 }}>
                {draftPopup.message}
              </p>

              {draftPopup.status === 'success' && (
                <>
                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'rgba(245, 158, 11, 0.14)',
                    border: '1px solid rgba(245, 158, 11, 0.45)',
                    color: '#fde68a',
                    fontSize: '13px',
                    lineHeight: 1.55,
                    marginBottom: '14px'
                  }}>
                    <strong>⚠️ แจ้งเพื่อรับทราบ:</strong> คำร้องนี้อยู่ในสถานะ <strong>"แบบร่าง (Draft)"</strong> และ <strong>ยังไม่ได้ส่งเรื่องไปยัง กพ.ทบ. (กสพ.ฯ)</strong> กรุณากลับมาแนบเอกสารให้ครบถ้วนแล้วกดปุ่ม <strong>"ส่งเรื่องเสนอขอรับสิทธิสินไหม"</strong> เพื่อเข้าสู่ขั้นตอนพิจารณา
                  </div>

                  <div style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    background: 'rgba(0, 0, 0, 0.28)',
                    border: '1px solid var(--border-glass)',
                    fontSize: '12.5px',
                    color: 'var(--text-muted)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    marginBottom: '18px'
                  }}>
                    <div><strong>ผู้สูญเสีย:</strong> <span style={{ color: '#fff' }}>{draftPopup.casualtyName || '-'}</span></div>
                    <div><strong>เอกสารที่แนบแล้ว:</strong> <span style={{ color: 'var(--emerald-success)', fontWeight: 600 }}>{draftPopup.uploadedDocsCount} / 12 รายการ</span></div>
                  </div>
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
                {draftPopup.status === 'success' && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftPopup(null);
                      router.push('/claims');
                    }}
                    className="btn btn-secondary"
                    style={{ fontSize: '13.5px' }}
                  >
                    ไปหน้ารายการคำร้อง
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDraftPopup(null)}
                  className={draftPopup.status === 'success' ? 'btn btn-primary' : 'btn btn-danger'}
                  style={{ fontSize: '13.5px', padding: '8px 20px' }}
                >
                  {draftPopup.status === 'success' ? 'รับทราบ / ดำเนินการต่อ' : 'รับทราบ / กลับไปตรวจสอบ'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: พรีวิวเอกสารที่แนบในหน้ายื่นเสนอเรื่อง (Attached Document Preview Modal) */}
      {/* ========================================================================= */}
      {previewDoc && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(2, 8, 12, 0.88)',
          backdropFilter: 'blur(10px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 100,
          padding: '20px'
        }}>
          <div className="glass-panel" style={{
            width: '100%',
            maxWidth: '850px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            background: 'rgba(4, 20, 23, 0.98)',
            border: '1px solid var(--cyan-accent)',
            boxShadow: '0 20px 50px rgba(0,0,0,0.8)',
            borderRadius: '16px',
            overflow: 'hidden'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '16px 24px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'rgba(20, 184, 166, 0.1)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'var(--cyan-accent)',
                  color: '#041417',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800
                }}>
                  {previewDoc.index}
                </div>
                <div>
                  <h3 style={{ fontSize: '16px', color: '#fff', margin: 0 }}>
                    พรีวิวเอกสาร: {previewDoc.name}
                  </h3>
                  <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginTop: '2px' }}>
                    {previewDoc.uploaded 
                      ? `ไฟล์แนบ: ${previewDoc.fileName} • สังกัด: ${formData.unitName}` 
                      : `ตัวอย่างแบบฟอร์มทางการ • สังกัด: ${formData.unitName}`}
                  </div>
                </div>
              </div>

              <button 
                type="button"
                onClick={() => setPreviewDoc(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                title="ปิดหน้าต่างพรีวิว"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body: SampleDocumentViewer */}
            <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1, background: '#0b1619' }}>
              <SampleDocumentViewer 
                doc={previewDoc} 
                claim={{
                  ...formData,
                  id: editingDraftId || undefined,
                  compensationAmount: formData.claimType === 'HIGH_RISK' ? 300000 : 60000,
                  trackingCode: draftTrackingCode || 'แบบร่างคำร้อง ทบ.'
                }} 
                onDownload={handleDownloadDoc} 
              />
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '14px 24px',
              borderTop: '1px solid var(--border-glass)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'rgba(3, 16, 19, 0.95)',
              flexWrap: 'wrap',
              gap: '10px'
            }}>
              <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>
                {previewDoc.uploaded ? (
                  <span style={{ color: 'var(--emerald-success)' }}>
                    ✓ แนบไฟล์เรียบร้อยแล้ว: <strong>{previewDoc.fileName}</strong>
                  </span>
                ) : (
                  <span>ยังไม่มีการแนบไฟล์สำหรับเอกสารข้อนี้</span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {/* เปลี่ยนไฟล์ใน Modal */}
                <label 
                  className="btn btn-secondary btn-sm"
                  style={{ cursor: 'pointer', gap: '6px' }}
                >
                  <Upload size={14} />
                  <span>{previewDoc.uploaded ? 'เปลี่ยนไฟล์แนบ' : 'แนบไฟล์นี้'}</span>
                  <input 
                    type="file" 
                    accept=".pdf,.png,.jpg,.jpeg"
                    style={{ display: 'none' }} 
                    onChange={(e) => {
                      handleFileUpload(previewDoc.index, e);
                      e.target.value = '';
                    }} 
                  />
                </label>

                {/* ลบเอกสารใน Modal */}
                {previewDoc.uploaded && (
                  <button 
                    type="button"
                    onClick={() => handleRemoveFile(previewDoc.index)}
                    className="btn btn-danger btn-sm"
                    style={{ gap: '6px' }}
                    title="ลบไฟล์แนบนี้ออกเพื่อแนบใหม่"
                  >
                    <Trash2 size={14} />
                    <span>ลบเอกสารแนบ</span>
                  </button>
                )}

                <button 
                  type="button"
                  onClick={() => setPreviewDoc(null)} 
                  className="btn btn-secondary btn-sm"
                >
                  ปิดหน้าต่าง
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}

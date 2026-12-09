// components/OfficialLossReports.js
// รายงานสรุปข้อมูลอย่างเป็นทางการ 2 รูปแบบ (ทบ.):
// รูปแบบที่ 1: สรุปยอดการสูญเสียรายเดือน ตามช่วงวันที่ (5 ประเภทกำลังพล)
// รูปแบบที่ 2: บัญชีสรุปยอดกำลังพลที่สูญเสียในปีงบประมาณ 3 ปี และประมาณการสูญเสียปีถัดไป สัญญากรมธรรม์ "พิทักษ์พล" (10 ประเภทกำลังพล)
'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FileSpreadsheet,
  Printer,
  RefreshCw,
  Calendar,
  FileText,
  RotateCcw,
  Calculator
} from 'lucide-react';
// xlsx ถูกโหลดแบบ dynamic import เฉพาะตอนกดปุ่มส่งออก Excel เพื่อลดขนาด JS Bundle

const THAI_DIGITS = ['๐', '๑', '๒', '๓', '๔', '๕', '๖', '๗', '๘', '๙'];
const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

function toThaiNum(val) {
  return String(val ?? '').replace(/\d/g, (d) => THAI_DIGITS[Number(d)]);
}

function formatNumDisplay(val, useThaiDigits, dashForZero = false) {
  const num = Number(val || 0);
  if (dashForZero && num === 0) return '-';
  const formatted = num.toLocaleString('en-US');
  return useThaiDigits ? toThaiNum(formatted) : formatted;
}

function formatThaiShortDate(ymd, useThaiDigits = true) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return '';
  const [y, m, d] = ymd.split('-').map(Number);
  const yearBE2 = String(y + 543).slice(-2);
  const str = `${d} ${THAI_MONTHS_SHORT[m - 1]} ${yearBE2}`;
  return useThaiDigits ? toThaiNum(str) : str;
}

function getClaimDateStr(claim) {
  const raw = claim?.lossDate || claim?.reportDate || claim?.createdAt || '';
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw)) {
    return raw.slice(0, 10);
  }
  const d = new Date(raw);
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getFiscalYearBE(ymd) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const [y, m] = ymd.split('-').map(Number);
  // ปีงบประมาณไทย: 1 ต.ค. (ปีก่อน) - 30 ก.ย. (ปีปัจจุบัน)
  return m >= 10 ? y + 544 : y + 543;
}

// 5 ประเภทกำลังพล สำหรับรูปแบบที่ 1
const REPORT1_GROUPS = [
  { key: 'COMMISSIONED', label: 'ข้าราชการชั้นสัญญาบัตร' },
  { key: 'NON_COMMISSIONED', label: 'ข้าราชการต่ำกว่าชั้นสัญญาบัตร' },
  { key: 'RANGER', label: 'อาสาสมัครทหารพราน' },
  { key: 'EMPLOYEE', label: 'ลูกจ้าง/พนักงานราชการ' },
  { key: 'CONSCRIPT', label: 'ทหารกองประจำการ' }
];

// 10 ประเภทกำลังพล สำหรับรูปแบบที่ 2 (สัญญากรมธรรม์ "พิทักษ์พล")
const REPORT2_GROUPS = [
  { order: 1, key: 'OFFICER_COMMISSIONED', label: 'ข้าราชการชั้นสัญญาบัตร' },
  { order: 2, key: 'PERM_EMP_COMMISSIONED', label: 'ลูกจ้างประจำชั้นสัญญาบัตร' },
  { order: 3, key: 'OFFICER_NCO', label: 'ข้าราชการต่ำกว่าชั้นสัญญาบัตร' },
  { order: 4, key: 'PERM_EMP_NCO', label: 'ลูกจ้างประจำต่ำกว่าชั้นสัญญาบัตร' },
  { order: 5, key: 'VOLUNTEER', label: 'พลอาสาสมัคร' },
  { order: 6, key: 'RANGER', label: 'พลอาสาพิเศษ อาสาสมัครทหารพราน, อาสาสมัครทหารพราน' },
  { order: 7, key: 'TEMP_EMP', label: 'ลูกจ้างชั่วคราว' },
  { order: 8, key: 'GOV_EMP', label: 'พนักงานราชการ' },
  { order: 9, key: 'CONSCRIPT', label: 'ทหารกองประจำการ' },
  { order: 10, key: 'CADET', label: 'นักเรียนทหาร' }
];

// จัดกลุ่มกำลังพลสำหรับรูปแบบที่ 1 (5 กลุ่ม)
function classifyReport1Group(claim) {
  const pt = String(claim?.personnelType || '').trim();
  const rank = String(claim?.casualtyRank || '').trim();
  const combined = `${pt} ${rank}`;

  if (combined.includes('ทหารพราน') || combined.includes('อส.ทพ')) return 'RANGER';
  if (combined.includes('ลูกจ้าง') || combined.includes('พนักงานราชการ') || combined.includes('พลเรือน')) return 'EMPLOYEE';
  if (combined.includes('พลทหาร') || combined.includes('กองประจำการ') || combined.includes('นักเรียนทหาร')) return 'CONSCRIPT';
  if (
    pt.includes('สัญญาบัตร') ||
    ['พล.อ', 'พล.ท', 'พล.ต', 'พ.อ', 'พ.ท', 'พ.ต', 'ร.อ', 'ร.ท', 'ร.ต'].some((p) => rank.startsWith(p))
  ) {
    return 'COMMISSIONED';
  }
  return 'NON_COMMISSIONED';
}

// จัดกลุ่มกำลังพลสำหรับรูปแบบที่ 2 (10 กลุ่มตามสัญญากรมธรรม์ "พิทักษ์พล")
function classifyReport2Group(claim) {
  const pt = String(claim?.personnelType || '').trim();
  const rank = String(claim?.casualtyRank || '').trim();
  const combined = `${pt} ${rank}`;

  if (combined.includes('นักเรียนทหาร') || rank.startsWith('นร.')) return 'CADET';
  if (combined.includes('ทหารพราน') || combined.includes('อส.ทพ') || combined.includes('พลอาสาพิเศษ')) return 'RANGER';
  if (combined.includes('พลอาสา')) return 'VOLUNTEER';
  if (combined.includes('พนักงานราชการ')) return 'GOV_EMP';
  if (combined.includes('ลูกจ้างชั่วคราว')) return 'TEMP_EMP';
  if (combined.includes('ลูกจ้างประจำ')) {
    if (combined.includes('สัญญาบัตร') && !combined.includes('ต่ำกว่า')) return 'PERM_EMP_COMMISSIONED';
    return 'PERM_EMP_NCO';
  }
  if (combined.includes('ลูกจ้าง') || combined.includes('พลเรือน')) return 'PERM_EMP_NCO';
  if (combined.includes('พลทหาร') || combined.includes('กองประจำการ')) return 'CONSCRIPT';
  if (
    (pt.includes('สัญญาบัตร') && !pt.includes('ต่ำกว่า')) ||
    ['พล.อ', 'พล.ท', 'พล.ต', 'พ.อ', 'พ.ท', 'พ.ต', 'ร.อ', 'ร.ท', 'ร.ต'].some((p) => rank.startsWith(p))
  ) {
    return 'OFFICER_COMMISSIONED';
  }
  return 'OFFICER_NCO';
}

function buildMonthsBetween(startYmd, endYmd) {
  if (!startYmd || !endYmd || startYmd > endYmd) return [];
  const [sy, sm] = startYmd.split('-').map(Number);
  const [ey, em] = endYmd.split('-').map(Number);
  const months = [];
  let y = sy;
  let m = sm;
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 24) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    const be2 = String(y + 543).slice(-2);
    months.push({
      key,
      yearCE: y,
      month: m,
      labelArabic: `${THAI_MONTHS_SHORT[m - 1]} ${be2}`,
      labelThai: `${THAI_MONTHS_SHORT[m - 1]} ${toThaiNum(be2)}`
    });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return months;
}

export default function OfficialLossReports({ currentUser, selectedPolicyYear = 2569 }) {
  const [activeFormat, setActiveFormat] = useState('format1'); // 'format1' | 'format2'
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [useThaiDigits, setUseThaiDigits] = useState(true);

  // รูปแบบที่ 1: ช่วงวันที่ (ค่าเริ่มต้น 1 เม.ย. – 31 ต.ค. ของปีที่เลือก เช่น 1 เม.ย. 69 - 31 ต.ค. 69)
  const defaultYearCE = Math.max(2020, (Number(selectedPolicyYear) || 2569) - 543);
  const [r1StartDate, setR1StartDate] = useState(`${defaultYearCE}-04-01`);
  const [r1EndDate, setR1EndDate] = useState(`${defaultYearCE}-10-31`);

  // รูปแบบที่ 2: ปีงบประมาณล่าสุด (ค่าเริ่มต้น 2569 -> แสดง 2567–2569 และประมาณการ 2570)
  const [r2BaseFiscalYear, setR2BaseFiscalYear] = useState(2569);
  const [customForecasts, setCustomForecasts] = useState({}); // { [groupKey]: number }

  const fetchClaims = useCallback(async () => {
    setLoading(true);
    try {
      const uid = currentUser?.id;
      const url = uid ? `/api/claims?userId=${encodeURIComponent(uid)}` : '/api/claims';
      const headers = uid ? { 'x-user-id': uid } : {};
      const res = await fetch(url, { cache: 'no-store', headers });
      const data = await res.json();
      if (data.success && Array.isArray(data.claims)) {
        setClaims(data.claims.filter((c) => c && c.status !== 'DRAFT'));
      }
    } catch (err) {
      console.error('OfficialLossReports fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    fetchClaims();
  }, [fetchClaims]);

  // =========================================================================
  // คำนวณข้อมูลรูปแบบที่ 1 (สรุปยอดการสูญเสียรายเดือน 5 ประเภทกำลังพล)
  // =========================================================================
  const report1Data = useMemo(() => {
    const months = buildMonthsBetween(r1StartDate, r1EndDate);
    const monthKeys = new Set(months.map((m) => m.key));
    const matrix = {};
    for (const g of REPORT1_GROUPS) {
      matrix[g.key] = { total: 0 };
      for (const m of months) matrix[g.key][m.key] = 0;
    }
    const colTotals = {};
    for (const m of months) colTotals[m.key] = 0;
    let grandTotal = 0;

    for (const c of claims) {
      const dateStr = getClaimDateStr(c);
      if (!dateStr || dateStr < r1StartDate || dateStr > r1EndDate) continue;
      const ym = dateStr.slice(0, 7);
      if (!monthKeys.has(ym)) continue;
      const gKey = classifyReport1Group(c);
      if (matrix[gKey]) {
        matrix[gKey][ym] = (matrix[gKey][ym] || 0) + 1;
        matrix[gKey].total += 1;
        colTotals[ym] = (colTotals[ym] || 0) + 1;
        grandTotal += 1;
      }
    }

    return { months, matrix, colTotals, grandTotal };
  }, [claims, r1StartDate, r1EndDate]);

  const report1Title = `สรุปยอดการสูญเสีย ${formatThaiShortDate(r1StartDate, useThaiDigits)}  -  ${formatThaiShortDate(r1EndDate, useThaiDigits)}`;

  // =========================================================================
  // คำนวณข้อมูลรูปแบบที่ 2 (บัญชีสรุปยอด 3 ปีงบประมาณ + ประมาณการปีถัดไป 10 ประเภท)
  // =========================================================================
  const r2Years = useMemo(
    () => [r2BaseFiscalYear - 2, r2BaseFiscalYear - 1, r2BaseFiscalYear],
    [r2BaseFiscalYear]
  );
  const r2ForecastYear = r2BaseFiscalYear + 1;

  const report2Data = useMemo(() => {
    const counts = {};
    for (const g of REPORT2_GROUPS) {
      counts[g.key] = {
        [r2Years[0]]: 0,
        [r2Years[1]]: 0,
        [r2Years[2]]: 0
      };
    }

    for (const c of claims) {
      const dateStr = getClaimDateStr(c);
      const fy = getFiscalYearBE(dateStr);
      if (!fy || !r2Years.includes(fy)) continue;
      const gKey = classifyReport2Group(c);
      if (counts[gKey]) {
        counts[gKey][fy] = (counts[gKey][fy] || 0) + 1;
      }
    }

    const rows = REPORT2_GROUPS.map((g) => {
      const y1 = counts[g.key][r2Years[0]] || 0;
      const y2 = counts[g.key][r2Years[1]] || 0;
      const y3 = counts[g.key][r2Years[2]] || 0;
      // คำนวณประมาณการปีถัดไปจากค่าเฉลี่ยของปีที่มีข้อมูล (ปัดขึ้นเล็กน้อยตามแนวโน้ม)
      const nonZero = [y1, y2, y3].filter((v) => v > 0);
      const autoForecast = nonZero.length > 0
        ? Math.ceil(nonZero.reduce((s, v) => s + v, 0) / nonZero.length)
        : 0;
      const forecast = customForecasts[g.key] !== undefined ? Number(customForecasts[g.key]) : autoForecast;
      return {
        ...g,
        y1,
        y2,
        y3,
        autoForecast,
        forecast: isNaN(forecast) ? 0 : forecast
      };
    });

    const totals = rows.reduce(
      (acc, r) => {
        acc.y1 += r.y1;
        acc.y2 += r.y2;
        acc.y3 += r.y3;
        acc.forecast += r.forecast;
        return acc;
      },
      { y1: 0, y2: 0, y3: 0, forecast: 0 }
    );

    return { rows, totals };
  }, [claims, r2Years, customForecasts]);

  const report2TitleLine1 = `บัญชีสรุปยอดกำลังพลที่สูญเสียในปีงบประมาณ ${useThaiDigits ? toThaiNum(r2Years[0]) : r2Years[0]} – ${useThaiDigits ? toThaiNum(r2Years[2]) : r2Years[2]}`;
  const report2TitleLine2 = `และประมาณการสูญเสียปี ${useThaiDigits ? toThaiNum(r2ForecastYear) : r2ForecastYear} สัญญากรมธรรม์ “พิทักษ์พล”`;

  // =========================================================================
  // Export Excel (.xlsx)
  // =========================================================================
  const handleExportReport1Excel = async () => {
    const XLSX = await import('xlsx');
    const headerRow = [
      'ประเภทกำลังพล',
      ...report1Data.months.map((m) => (useThaiDigits ? m.labelThai : m.labelArabic)),
      'รวม'
    ];
    const dataRows = REPORT1_GROUPS.map((g) => [
      g.label,
      ...report1Data.months.map((m) => {
        const v = report1Data.matrix[g.key]?.[m.key] || 0;
        return v === 0 ? '-' : (useThaiDigits ? toThaiNum(v) : v);
      }),
      useThaiDigits ? toThaiNum(report1Data.matrix[g.key]?.total || 0) : (report1Data.matrix[g.key]?.total || 0)
    ]);
    const totalRow = [
      'รวม',
      ...report1Data.months.map((m) => {
        const v = report1Data.colTotals[m.key] || 0;
        return v === 0 ? '-' : (useThaiDigits ? toThaiNum(v) : v);
      }),
      useThaiDigits ? toThaiNum(report1Data.grandTotal) : report1Data.grandTotal
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([[report1Title], [], headerRow, ...dataRows, totalRow]);
    ws['!cols'] = [{ wch: 32 }, ...report1Data.months.map(() => ({ wch: 12 })), { wch: 12 }];
    XLSX.utils.book_append_sheet(wb, ws, 'สรุปยอดการสูญเสีย');
    XLSX.writeFile(wb, `สรุปยอดการสูญเสีย_${r1StartDate}_ถึง_${r1EndDate}.xlsx`);
  };

  const handleExportReport2Excel = async () => {
    const XLSX = await import('xlsx');
    const yrLabel = (y) => (useThaiDigits ? toThaiNum(y) : String(y));
    const headerRow = [
      'ลำดับ',
      'ประเภทกำลังพล',
      `ยอดการสูญเสีย ปี ${yrLabel(r2Years[0])}`,
      `ยอดการสูญเสีย ปี ${yrLabel(r2Years[1])}`,
      `ยอดประมาณการสูญเสีย ปี ${yrLabel(r2Years[2])}`,
      `ยอดประมาณการสูญเสีย ปี ${yrLabel(r2ForecastYear)}`
    ];
    const dataRows = report2Data.rows.map((r) => [
      useThaiDigits ? toThaiNum(r.order) : r.order,
      r.label,
      useThaiDigits ? toThaiNum(r.y1) : r.y1,
      useThaiDigits ? toThaiNum(r.y2) : r.y2,
      useThaiDigits ? toThaiNum(r.y3) : r.y3,
      useThaiDigits ? toThaiNum(r.forecast) : r.forecast
    ]);
    const totalRow = [
      '',
      'รวม',
      useThaiDigits ? toThaiNum(report2Data.totals.y1) : report2Data.totals.y1,
      useThaiDigits ? toThaiNum(report2Data.totals.y2) : report2Data.totals.y2,
      useThaiDigits ? toThaiNum(report2Data.totals.y3) : report2Data.totals.y3,
      useThaiDigits ? toThaiNum(report2Data.totals.forecast) : report2Data.totals.forecast
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([[report2TitleLine1], [report2TitleLine2], [], headerRow, ...dataRows, totalRow]);
    ws['!cols'] = [{ wch: 8 }, { wch: 46 }, { wch: 18 }, { wch: 18 }, { wch: 22 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(wb, ws, 'บัญชีสรุปยอดพิทักษ์พล');
    XLSX.writeFile(wb, `บัญชีสรุปยอดกำลังพลสูญเสีย_${r2Years[0]}-${r2Years[2]}_ประมาณการ_${r2ForecastYear}.xlsx`);
  };

  // =========================================================================
  // พิมพ์รายงานแบบหนังสือราชการ ทบ. (Print-Ready A4 Window)
  // =========================================================================
  const handlePrintOfficialReport = (formatType) => {
    const win = window.open('', '_blank', 'width=1024,height=768');
    if (!win) {
      alert('กรุณาอนุญาต Pop-up เพื่อพิมพ์รายงาน');
      return;
    }

    let bodyHtml = '';
    if (formatType === 'format1') {
      const thMonths = report1Data.months
        .map((m) => `<th>${useThaiDigits ? m.labelThai : m.labelArabic}</th>`)
        .join('');
      const rowsHtml = REPORT1_GROUPS.map((g) => {
        const tds = report1Data.months
          .map((m) => `<td class="num">${formatNumDisplay(report1Data.matrix[g.key]?.[m.key] || 0, useThaiDigits, true)}</td>`)
          .join('');
        return `<tr><td class="label">${g.label}</td>${tds}<td class="num bold">${formatNumDisplay(report1Data.matrix[g.key]?.total || 0, useThaiDigits, false)}</td></tr>`;
      }).join('');
      const totalTds = report1Data.months
        .map((m) => `<td class="num">${formatNumDisplay(report1Data.colTotals[m.key] || 0, useThaiDigits, true)}</td>`)
        .join('');

      bodyHtml = `
        <h1>${report1Title}</h1>
        <table>
          <thead>
            <tr>
              <th style="min-width: 210px;">ประเภทกำลังพล</th>
              ${thMonths}
              <th>รวม</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr class="total-row">
              <td class="center bold">รวม</td>
              ${totalTds}
              <td class="num bold">${formatNumDisplay(report1Data.grandTotal, useThaiDigits, false)}</td>
            </tr>
          </tbody>
        </table>
      `;
    } else {
      const yr = (y) => (useThaiDigits ? toThaiNum(y) : String(y));
      const rowsHtml = report2Data.rows.map((r) => `
        <tr>
          <td class="center">${useThaiDigits ? toThaiNum(r.order) : r.order}</td>
          <td class="label">${r.label}</td>
          <td class="num">${formatNumDisplay(r.y1, useThaiDigits, false)}</td>
          <td class="num">${formatNumDisplay(r.y2, useThaiDigits, false)}</td>
          <td class="num">${formatNumDisplay(r.y3, useThaiDigits, false)}</td>
          <td class="num">${formatNumDisplay(r.forecast, useThaiDigits, false)}</td>
        </tr>
      `).join('');

      bodyHtml = `
        <h1>${report2TitleLine1}<br/>${report2TitleLine2}</h1>
        <table>
          <thead>
            <tr>
              <th style="width: 56px;">ลำดับ</th>
              <th style="min-width: 260px;">ประเภทกำลังพล</th>
              <th>ยอดการสูญเสีย<br/>ปี ${yr(r2Years[0])}</th>
              <th>ยอดการสูญเสีย<br/>ปี ${yr(r2Years[1])}</th>
              <th>ยอดประมาณ<br/>การสูญเสีย<br/>ปี ${yr(r2Years[2])}</th>
              <th>ยอดประมาณ<br/>การสูญเสีย<br/>ปี ${yr(r2ForecastYear)}</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr class="total-row">
              <td></td>
              <td class="center bold">รวม</td>
              <td class="num bold">${formatNumDisplay(report2Data.totals.y1, useThaiDigits, false)}</td>
              <td class="num bold">${formatNumDisplay(report2Data.totals.y2, useThaiDigits, false)}</td>
              <td class="num bold">${formatNumDisplay(report2Data.totals.y3, useThaiDigits, false)}</td>
              <td class="num bold">${formatNumDisplay(report2Data.totals.forecast, useThaiDigits, false)}</td>
            </tr>
          </tbody>
        </table>
      `;
    }

    win.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>รายงานสรุปยอดการสูญเสียกำลังพล ทบ.</title>
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 ${formatType === 'format1' && report1Data.months.length > 8 ? 'landscape' : 'portrait'}; margin: 18mm; }
    body { font-family: 'TH SarabunPSK', 'Sarabun', sans-serif; color: #000; background: #fff; margin: 0; padding: 12px; }
    h1 { text-align: center; font-size: 20px; font-weight: 700; margin: 0 0 18px; line-height: 1.5; }
    table { width: 100%; border-collapse: collapse; font-size: 16px; }
    th, td { border: 1px solid #000; padding: 7px 10px; vertical-align: middle; }
    th { font-weight: 700; text-align: center; background: #f8fafc; }
    td.label { text-align: left; }
    td.num, td.center { text-align: center; }
    .bold { font-weight: 700; }
    .total-row td { font-weight: 700; background: #f8fafc; }
  </style>
</head>
<body>
  ${bodyHtml}
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div className="glass-panel" style={{ padding: '24px', marginBottom: '28px', borderTop: '3px solid var(--gold-primary)' }}>
      {/* Section Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        flexWrap: 'wrap',
        gap: '14px',
        marginBottom: '18px'
      }}>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px', margin: 0, color: '#fff' }}>
            <FileText size={20} color="var(--gold-primary)" />
            <span>รายงานสรุปข้อมูลทางการ ทบ. (2 รูปแบบมาตรฐาน)</span>
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px', marginBottom: 0 }}>
            ประมวลผลสดจากฐานข้อมูลคำร้องจริงในระบบ ({claims.length.toLocaleString('th-TH')} เรื่อง) • รองรับเลขไทย/อารบิก • พิมพ์ฟอร์มราชการ A4 และส่งออก Excel
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setUseThaiDigits((prev) => !prev)}
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '12px', gap: '5px', borderColor: 'rgba(212, 175, 55, 0.45)', color: 'var(--gold-light)' }}
            title="สลับการแสดงผลตัวเลขไทย / เลขอารบิก"
          >
            <span>{useThaiDigits ? 'เลขไทย (๑, ๒, ๓)' : 'เลขอารบิก (1, 2, 3)'}</span>
          </button>

          <button
            type="button"
            onClick={fetchClaims}
            className="btn btn-secondary btn-sm"
            disabled={loading}
            style={{ fontSize: '12px', gap: '5px' }}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>อัปเดตข้อมูล</span>
          </button>
        </div>
      </div>

      {/* 2 Report Format Tabs */}
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '18px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
        <button
          type="button"
          onClick={() => setActiveFormat('format1')}
          className={`btn btn-sm ${activeFormat === 'format1' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '8px 16px', fontSize: '13px', fontWeight: 600, gap: '6px' }}
        >
          <Calendar size={15} />
          <span>รูปแบบที่ 1: สรุปยอดการสูญเสียรายเดือน (5 ประเภทกำลังพล)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveFormat('format2')}
          className={`btn btn-sm ${activeFormat === 'format2' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '8px 16px', fontSize: '13px', fontWeight: 600, gap: '6px' }}
        >
          <Calculator size={15} />
          <span>รูปแบบที่ 2: บัญชีสรุปยอด 3 ปีงบประมาณ & ประมาณการ “พิทักษ์พล” (10 ประเภท)</span>
        </button>
      </div>

      {/* ===================================================================== */}
      {/* รูปแบบที่ 1: สรุปยอดการสูญเสียรายเดือน ตามช่วงวันที่ (5 ประเภทกำลังพล) */}
      {/* ===================================================================== */}
      {activeFormat === 'format1' && (
        <div>
          {/* Filter Controls */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '16px',
            padding: '12px 16px',
            borderRadius: '10px',
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid var(--border-glass)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <label style={{ fontSize: '12.5px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>ตั้งแต่:</span>
                <input
                  type="date"
                  className="form-input"
                  style={{ padding: '5px 10px', fontSize: '13px', width: 'auto' }}
                  value={r1StartDate}
                  onChange={(e) => setR1StartDate(e.target.value)}
                />
              </label>

              <label style={{ fontSize: '12.5px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>ถึง:</span>
                <input
                  type="date"
                  className="form-input"
                  style={{ padding: '5px 10px', fontSize: '13px', width: 'auto' }}
                  value={r1EndDate}
                  onChange={(e) => setR1EndDate(e.target.value)}
                />
              </label>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => {
                    setR1StartDate(`${defaultYearCE}-04-01`);
                    setR1EndDate(`${defaultYearCE}-10-31`);
                  }}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '11.5px', padding: '5px 10px' }}
                >
                  เม.ย. – ต.ค. (7 เดือน)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setR1StartDate(`${defaultYearCE}-04-01`);
                    setR1EndDate(`${defaultYearCE + 1}-03-31`);
                  }}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '11.5px', padding: '5px 10px' }}
                >
                  รอบปีกรมธรรม์ (12 เดือน)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setR1StartDate(`${defaultYearCE - 1}-10-01`);
                    setR1EndDate(`${defaultYearCE}-09-30`);
                  }}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '11.5px', padding: '5px 10px' }}
                >
                  ปีงบประมาณ (ต.ค.–ก.ย.)
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleExportReport1Excel}
                className="btn btn-secondary btn-sm"
                style={{ gap: '5px', borderColor: 'rgba(16, 185, 129, 0.45)', color: '#6ee7b7' }}
              >
                <FileSpreadsheet size={14} />
                <span>ส่งออก Excel</span>
              </button>
              <button
                type="button"
                onClick={() => handlePrintOfficialReport('format1')}
                className="btn btn-primary btn-sm"
                style={{ gap: '5px' }}
              >
                <Printer size={14} />
                <span>พิมพ์รายงาน (A4)</span>
              </button>
            </div>
          </div>

          {/* Official Paper Preview Table (Format 1) */}
          <div style={{
            background: '#ffffff',
            color: '#111827',
            borderRadius: '10px',
            padding: '24px 20px',
            boxShadow: '0 8px 30px rgba(0,0,0,0.35)',
            overflowX: 'auto'
          }}>
            <div style={{ textAlign: 'center', fontSize: '18px', fontWeight: 700, marginBottom: '16px', color: '#000' }}>
              {report1Title}
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14.5px', color: '#000' }}>
              <thead>
                <tr>
                  <th style={{ border: '1px solid #1f2937', padding: '9px 12px', textAlign: 'center', background: '#f8fafc', fontWeight: 700, minWidth: '210px' }}>
                    ประเภทกำลังพล
                  </th>
                  {report1Data.months.map((m) => (
                    <th key={m.key} style={{ border: '1px solid #1f2937', padding: '9px 10px', textAlign: 'center', background: '#f8fafc', fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {useThaiDigits ? m.labelThai : m.labelArabic}
                    </th>
                  ))}
                  <th style={{ border: '1px solid #1f2937', padding: '9px 12px', textAlign: 'center', background: '#f8fafc', fontWeight: 700, minWidth: '72px' }}>
                    รวม
                  </th>
                </tr>
              </thead>
              <tbody>
                {REPORT1_GROUPS.map((g) => (
                  <tr key={g.key}>
                    <td style={{ border: '1px solid #1f2937', padding: '8px 12px', textAlign: 'left', fontWeight: 500 }}>
                      {g.label}
                    </td>
                    {report1Data.months.map((m) => (
                      <td key={m.key} style={{ border: '1px solid #1f2937', padding: '8px 10px', textAlign: 'center' }}>
                        {formatNumDisplay(report1Data.matrix[g.key]?.[m.key] || 0, useThaiDigits, true)}
                      </td>
                    ))}
                    <td style={{ border: '1px solid #1f2937', padding: '8px 12px', textAlign: 'center', fontWeight: 700 }}>
                      {formatNumDisplay(report1Data.matrix[g.key]?.total || 0, useThaiDigits, false)}
                    </td>
                  </tr>
                ))}
                <tr style={{ background: '#f8fafc' }}>
                  <td style={{ border: '1px solid #1f2937', padding: '9px 12px', textAlign: 'center', fontWeight: 700 }}>
                    รวม
                  </td>
                  {report1Data.months.map((m) => (
                    <td key={m.key} style={{ border: '1px solid #1f2937', padding: '9px 10px', textAlign: 'center', fontWeight: 700 }}>
                      {formatNumDisplay(report1Data.colTotals[m.key] || 0, useThaiDigits, true)}
                    </td>
                  ))}
                  <td style={{ border: '1px solid #1f2937', padding: '9px 12px', textAlign: 'center', fontWeight: 800 }}>
                    {formatNumDisplay(report1Data.grandTotal, useThaiDigits, false)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* รูปแบบที่ 2: บัญชีสรุปยอด 3 ปีงบประมาณ + ประมาณการ "พิทักษ์พล" (10 ประเภท) */}
      {/* ===================================================================== */}
      {activeFormat === 'format2' && (
        <div>
          {/* Filter Controls */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '16px',
            padding: '12px 16px',
            borderRadius: '10px',
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid var(--border-glass)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <label style={{ fontSize: '12.5px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>ปีงบประมาณล่าสุด (เปรียบเทียบ 3 ปี):</span>
                <select
                  className="form-select"
                  style={{ padding: '5px 12px', fontSize: '13px', width: 'auto' }}
                  value={r2BaseFiscalYear}
                  onChange={(e) => {
                    setR2BaseFiscalYear(Number(e.target.value));
                    setCustomForecasts({});
                  }}
                >
                  {[2567, 2568, 2569, 2570, 2571].map((yr) => (
                    <option key={yr} value={yr}>
                      ปีงบประมาณ {yr - 2} – {yr} (ประมาณการปี {yr + 1})
                    </option>
                  ))}
                </select>
              </label>

              {Object.keys(customForecasts).length > 0 && (
                <button
                  type="button"
                  onClick={() => setCustomForecasts({})}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '11.5px', gap: '4px', padding: '5px 10px' }}
                >
                  <RotateCcw size={12} />
                  <span>รีเซ็ตค่าประมาณการอัตโนมัติ</span>
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleExportReport2Excel}
                className="btn btn-secondary btn-sm"
                style={{ gap: '5px', borderColor: 'rgba(16, 185, 129, 0.45)', color: '#6ee7b7' }}
              >
                <FileSpreadsheet size={14} />
                <span>ส่งออก Excel</span>
              </button>
              <button
                type="button"
                onClick={() => handlePrintOfficialReport('format2')}
                className="btn btn-primary btn-sm"
                style={{ gap: '5px' }}
              >
                <Printer size={14} />
                <span>พิมพ์รายงาน (A4)</span>
              </button>
            </div>
          </div>

          <div style={{ fontSize: '12px', color: 'var(--text-dim)', marginBottom: '10px' }}>
            * คอลัมน์ <strong>ยอดประมาณการสูญเสีย ปี {useThaiDigits ? toThaiNum(r2ForecastYear) : r2ForecastYear}</strong> คำนวณอัตโนมัติจากค่าเฉลี่ยย้อนหลัง 3 ปีงบประมาณ และสามารถคลิกปรับแก้ไขตัวเลขประมาณการได้โดยตรงก่อนพิมพ์หรือส่งออก Excel
          </div>

          {/* Official Paper Preview Table (Format 2) */}
          <div style={{
            background: '#ffffff',
            color: '#111827',
            borderRadius: '10px',
            padding: '24px 20px',
            boxShadow: '0 8px 30px rgba(0,0,0,0.35)',
            overflowX: 'auto'
          }}>
            <div style={{ textAlign: 'center', fontSize: '17.5px', fontWeight: 700, marginBottom: '16px', lineHeight: 1.55, color: '#000' }}>
              <div>{report2TitleLine1}</div>
              <div>{report2TitleLine2}</div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14.5px', color: '#000' }}>
              <thead>
                <tr style={{ background: '#f8fafc' }}>
                  <th style={{ border: '1px solid #1f2937', padding: '9px 8px', textAlign: 'center', fontWeight: 700, width: '58px' }}>
                    ลำดับ
                  </th>
                  <th style={{ border: '1px solid #1f2937', padding: '9px 12px', textAlign: 'center', fontWeight: 700, minWidth: '250px' }}>
                    ประเภทกำลังพล
                  </th>
                  <th style={{ border: '1px solid #1f2937', padding: '9px 10px', textAlign: 'center', fontWeight: 700, minWidth: '115px' }}>
                    ยอดการสูญเสีย<br />ปี {useThaiDigits ? toThaiNum(r2Years[0]) : r2Years[0]}
                  </th>
                  <th style={{ border: '1px solid #1f2937', padding: '9px 10px', textAlign: 'center', fontWeight: 700, minWidth: '115px' }}>
                    ยอดการสูญเสีย<br />ปี {useThaiDigits ? toThaiNum(r2Years[1]) : r2Years[1]}
                  </th>
                  <th style={{ border: '1px solid #1f2937', padding: '9px 10px', textAlign: 'center', fontWeight: 700, minWidth: '125px' }}>
                    ยอดประมาณ<br />การสูญเสีย<br />ปี {useThaiDigits ? toThaiNum(r2Years[2]) : r2Years[2]}
                  </th>
                  <th style={{ border: '1px solid #1f2937', padding: '9px 10px', textAlign: 'center', fontWeight: 700, minWidth: '125px' }}>
                    ยอดประมาณ<br />การสูญเสีย<br />ปี {useThaiDigits ? toThaiNum(r2ForecastYear) : r2ForecastYear}
                  </th>
                </tr>
              </thead>
              <tbody>
                {report2Data.rows.map((r) => (
                  <tr key={r.key}>
                    <td style={{ border: '1px solid #1f2937', padding: '8px', textAlign: 'center' }}>
                      {useThaiDigits ? toThaiNum(r.order) : r.order}
                    </td>
                    <td style={{ border: '1px solid #1f2937', padding: '8px 12px', textAlign: 'left' }}>
                      {r.label}
                    </td>
                    <td style={{ border: '1px solid #1f2937', padding: '8px 10px', textAlign: 'center' }}>
                      {formatNumDisplay(r.y1, useThaiDigits, false)}
                    </td>
                    <td style={{ border: '1px solid #1f2937', padding: '8px 10px', textAlign: 'center' }}>
                      {formatNumDisplay(r.y2, useThaiDigits, false)}
                    </td>
                    <td style={{ border: '1px solid #1f2937', padding: '8px 10px', textAlign: 'center' }}>
                      {formatNumDisplay(r.y3, useThaiDigits, false)}
                    </td>
                    <td style={{ border: '1px solid #1f2937', padding: '4px 8px', textAlign: 'center', background: '#fefce8' }}>
                      <input
                        type="number"
                        min={0}
                        value={r.forecast}
                        onChange={(e) => {
                          const v = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value));
                          setCustomForecasts((prev) => ({ ...prev, [r.key]: v }));
                        }}
                        style={{
                          width: '72px',
                          textAlign: 'center',
                          border: '1px dashed #cbd5e1',
                          borderRadius: '4px',
                          padding: '3px 4px',
                          fontSize: '14px',
                          fontWeight: 600,
                          color: '#000',
                          background: '#fff'
                        }}
                        title="คลิกเพื่อแก้ไขยอดประมาณการ"
                      />
                    </td>
                  </tr>
                ))}
                <tr style={{ background: '#f8fafc' }}>
                  <td style={{ border: '1px solid #1f2937', padding: '9px 8px' }}></td>
                  <td style={{ border: '1px solid #1f2937', padding: '9px 12px', textAlign: 'center', fontWeight: 700 }}>
                    รวม
                  </td>
                  <td style={{ border: '1px solid #1f2937', padding: '9px 10px', textAlign: 'center', fontWeight: 700 }}>
                    {formatNumDisplay(report2Data.totals.y1, useThaiDigits, false)}
                  </td>
                  <td style={{ border: '1px solid #1f2937', padding: '9px 10px', textAlign: 'center', fontWeight: 700 }}>
                    {formatNumDisplay(report2Data.totals.y2, useThaiDigits, false)}
                  </td>
                  <td style={{ border: '1px solid #1f2937', padding: '9px 10px', textAlign: 'center', fontWeight: 700 }}>
                    {formatNumDisplay(report2Data.totals.y3, useThaiDigits, false)}
                  </td>
                  <td style={{ border: '1px solid #1f2937', padding: '9px 10px', textAlign: 'center', fontWeight: 800 }}>
                    {formatNumDisplay(report2Data.totals.forecast, useThaiDigits, false)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}


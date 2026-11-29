// components/AdminSurveyManager.js
// แผงจัดการคำถามแบบประเมินความพึงพอใจ และดูผลสรุปคะแนน + ข้อเสนอแนะการพัฒนาระบบ (สำหรับ ADMIN)
'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Star,
  PlusCircle,
  Edit3,
  Trash2,
  Power,
  RefreshCw,
  MessageSquare,
  BarChart3,
  Save,
  X
} from 'lucide-react';
import { triggerStatusPopup } from '@/components/StatusModal';

const SURVEY_CATEGORIES = [
  'ภาพรวมระบบ',
  'การยื่นเสนอเรื่อง',
  'ความเร็วและเสถียรภาพ',
  'การตรวจสอบเอกสาร',
  'แบบทดสอบความรู้',
  'ความพึงพอใจโดยรวม',
  'อื่นๆ'
];

export default function AdminSurveyManager() {
  const [config, setConfig] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    category: 'ภาพรวมระบบ',
    questionText: '',
    orderIndex: 1,
    isActive: true
  });

  const loadSurveyAdmin = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/knowledge/survey?admin=1', { credentials: 'include', cache: 'no-store' });
      const data = await res.json();
      if (data?.success) {
        setConfig(data.config);
        setAnalytics(data.analytics);
        setForm((prev) => ({
          ...prev,
          orderIndex: (data.config?.questions?.length || 0) + 1
        }));
      }
    } catch (err) {
      console.error('Load survey admin error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSurveyAdmin();
  }, [loadSurveyAdmin]);

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    if (!form.questionText.trim()) return;
    setSaving(true);
    try {
      const res = await fetch('/api/knowledge/survey', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_QUESTION',
          question: {
            id: editingId || undefined,
            category: form.category,
            questionText: form.questionText.trim(),
            orderIndex: Number(form.orderIndex) || 1,
            isActive: form.isActive
          }
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'บันทึกคำถามไม่สำเร็จ');

      triggerStatusPopup({
        type: 'success',
        title: editingId ? 'แก้ไขคำถามแบบประเมินสำเร็จ' : 'เพิ่มคำถามแบบประเมินสำเร็จ',
        message: data.message
      });

      setEditingId(null);
      setForm({
        category: 'ภาพรวมระบบ',
        questionText: '',
        orderIndex: (data.config?.questions?.length || 0) + 1,
        isActive: true
      });
      loadSurveyAdmin();
    } catch (err) {
      triggerStatusPopup({ type: 'danger', title: 'เกิดข้อผิดพลาด', message: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (q) => {
    setEditingId(q.id);
    setForm({
      category: q.category || 'ภาพรวมระบบ',
      questionText: q.questionText || '',
      orderIndex: q.orderIndex || 1,
      isActive: q.isActive !== false
    });
  };

  const handleToggle = async (questionId) => {
    try {
      const res = await fetch('/api/knowledge/survey', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'TOGGLE_QUESTION', questionId })
      });
      const data = await res.json();
      if (data?.success) loadSurveyAdmin();
    } catch {}
  };

  const handleDelete = async (questionId) => {
    if (!confirm('ยืนยันการลบคำถามแบบประเมินข้อนี้?')) return;
    try {
      const res = await fetch(`/api/knowledge/survey?questionId=${encodeURIComponent(questionId)}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      const data = await res.json();
      if (data?.success) {
        triggerStatusPopup({ type: 'warning', title: 'ลบคำถามเรียบร้อย', message: data.message });
        loadSurveyAdmin();
      }
    } catch {}
  };

  const questions = config?.questions || [];
  const responses = analytics?.responses || [];
  const questionStats = analytics?.questionStats || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header & Summary */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Star size={19} color="#fbbf24" />
            <span>จัดการคำถามแบบประเมินความพึงพอใจ &amp; ข้อเสนอแนะการพัฒนาระบบ</span>
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--text-dim)' }}>
            ตั้งสร้าง/แก้ไขคำถามแบบประเมินที่แสดงหลังทำแบบทดสอบความรู้ พร้อมดูคะแนนเฉลี่ยและข้อเสนอแนะจากผู้ใช้งาน
          </p>
        </div>
        <button
          type="button"
          onClick={loadSurveyAdmin}
          disabled={loading}
          className="btn btn-secondary btn-sm"
          style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <RefreshCw size={13} />
          <span>รีเฟรชข้อมูล</span>
        </button>
      </div>

      {/* 3 Analytics Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
        <div className="glass-panel" style={{ padding: '16px', borderTop: '3px solid #fbbf24' }}>
          <div style={{ fontSize: '12px', color: '#fde68a' }}>⭐ คะแนนพึงพอใจเฉลี่ยรวม</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: '#fff', marginTop: '4px' }}>
            {analytics?.overallAverage ? analytics.overallAverage.toFixed(2) : '0.00'}{' '}
            <span style={{ fontSize: '13px', color: 'var(--text-dim)', fontWeight: 500 }}>/ 5.00</span>
          </div>
        </div>
        <div className="glass-panel" style={{ padding: '16px', borderTop: '3px solid #14b8a6' }}>
          <div style={{ fontSize: '12px', color: '#99f6e4' }}>👥 ผู้ร่วมทำแบบประเมินทั้งหมด</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: '#fff', marginTop: '4px' }}>
            {analytics?.totalResponses || 0}{' '}
            <span style={{ fontSize: '13px', color: 'var(--text-dim)', fontWeight: 500 }}>ครั้ง</span>
          </div>
        </div>
        <div className="glass-panel" style={{ padding: '16px', borderTop: '3px solid #38bdf8' }}>
          <div style={{ fontSize: '12px', color: '#bae6fd' }}>💡 ข้อเสนอแนะการพัฒนาระบบ</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: '#fff', marginTop: '4px' }}>
            {analytics?.suggestionsCount || 0}{' '}
            <span style={{ fontSize: '13px', color: 'var(--text-dim)', fontWeight: 500 }}>รายการ</span>
          </div>
        </div>
      </div>

      {/* Create / Edit Question Form */}
      <div className="glass-panel" style={{ padding: '20px', border: '1px solid rgba(212, 175, 55, 0.35)' }}>
        <h3 style={{ margin: '0 0 14px', fontSize: '15px', color: 'var(--gold-light)', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <PlusCircle size={16} />
          <span>{editingId ? 'แก้ไขหัวข้อคำถามแบบประเมิน' : 'สร้างคำถามแบบประเมินความพึงพอใจใหม่'}</span>
        </h3>

        <form onSubmit={handleSaveQuestion} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">หมวดหมู่ / ส่วนงานที่ประเมิน</label>
            <select
              className="form-select"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {SURVEY_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div className="form-group" style={{ margin: 0, gridColumn: 'span 2' }}>
            <label className="form-label required">ข้อความคำถามแบบประเมิน (ให้คะแนน 1-5 ดาว)</label>
            <input
              type="text"
              className="form-input"
              value={form.questionText}
              onChange={(e) => setForm({ ...form, questionText: e.target.value })}
              placeholder="เช่น ความสะดวกในการแนบและดูพรีวิวเอกสารหลักฐาน 12 รายการ"
              required
            />
          </div>

          <div className="form-group" style={{ margin: 0 }}>
            <label className="form-label">ลำดับแสดงผล</label>
            <input
              type="number"
              min={1}
              className="form-input"
              value={form.orderIndex}
              onChange={(e) => setForm({ ...form, orderIndex: Number(e.target.value) || 1 })}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '8px', gridColumn: 'span 2' }}>
            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary"
              style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Save size={15} />
              <span>{saving ? 'กำลังบันทึก...' : editingId ? 'บันทึกการแก้ไขคำถาม' : 'เพิ่มคำถามแบบประเมิน'}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setForm({ category: 'ภาพรวมระบบ', questionText: '', orderIndex: questions.length + 1, isActive: true });
                }}
                className="btn btn-secondary"
                style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <X size={14} />
                <span>ยกเลิกแก้ไข</span>
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Questions List & Average Score per Question */}
      <div className="glass-panel" style={{ padding: '20px' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '15px', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <BarChart3 size={16} color="var(--cyan-accent)" />
          <span>รายการคำถามแบบประเมิน ({questions.length} ข้อ) และคะแนนเฉลี่ยรายข้อ</span>
        </h3>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', fontSize: '13px' }}>
            <thead>
              <tr>
                <th style={{ width: '60px' }}>ลำดับ</th>
                <th>หมวดหมู่</th>
                <th>ข้อความคำถาม</th>
                <th style={{ width: '140px' }}>คะแนนเฉลี่ย</th>
                <th style={{ width: '100px' }}>สถานะ</th>
                <th style={{ width: '150px' }}>จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {questions.map((q) => {
                const stat = questionStats.find((s) => s.questionId === q.id);
                return (
                  <tr key={q.id}>
                    <td style={{ fontWeight: 700, color: 'var(--gold-primary)' }}>#{q.orderIndex}</td>
                    <td><span className="badge badge-blue">{q.category || 'ภาพรวมระบบ'}</span></td>
                    <td style={{ color: '#fff' }}>{q.questionText}</td>
                    <td>
                      <span style={{ color: '#fde68a', fontWeight: 700 }}>
                        ⭐ {stat && stat.count > 0 ? `${stat.average.toFixed(2)} (${stat.count})` : '-'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${q.isActive !== false ? 'badge-emerald' : 'badge-red'}`}>
                        {q.isActive !== false ? 'เปิดใช้งาน' : 'ปิดไว้'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" onClick={() => handleEdit(q)} className="btn btn-secondary btn-sm" title="แก้ไข" style={{ padding: '4px 8px', cursor: 'pointer' }}>
                          <Edit3 size={13} />
                        </button>
                        <button type="button" onClick={() => handleToggle(q.id)} className="btn btn-secondary btn-sm" title="เปิด/ปิด" style={{ padding: '4px 8px', cursor: 'pointer' }}>
                          <Power size={13} />
                        </button>
                        <button type="button" onClick={() => handleDelete(q.id)} className="btn btn-danger btn-sm" title="ลบ" style={{ padding: '4px 8px', cursor: 'pointer' }}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* User Responses & Suggestions Table */}
      <div className="glass-panel" style={{ padding: '20px' }}>
        <h3 style={{ margin: '0 0 12px', fontSize: '15px', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <MessageSquare size={16} color="#34d399" />
          <span>ผลการประเมินและข้อเสนอแนะเพื่อการพัฒนาระบบ ({responses.length} รายการ)</span>
        </h3>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', fontSize: '12.5px' }}>
            <thead>
              <tr>
                <th>ผู้ประเมิน</th>
                <th>หน่วยสังกัด</th>
                <th>คะแนนเฉลี่ย</th>
                <th>ข้อเสนอแนะเพื่อการพัฒนาระบบ</th>
                <th>วันเวลา</th>
              </tr>
            </thead>
            <tbody>
              {responses.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '22px', color: 'var(--text-dim)' }}>
                    ยังไม่มีข้อมูลการประเมินความพึงพอใจจากผู้ใช้งาน
                  </td>
                </tr>
              ) : (
                responses.slice(0, 50).map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600, color: '#fff' }}>{r.userName}</td>
                    <td style={{ color: '#99f6e4' }}>{r.unitName || '-'}</td>
                    <td style={{ color: '#fde68a', fontWeight: 700 }}>
                      ⭐ {r.averageScore ? Number(r.averageScore).toFixed(2) : '-'} / 5
                    </td>
                    <td style={{ color: r.suggestion ? '#e2e8f0' : 'var(--text-dim)', maxWidth: '380px' }}>
                      {r.suggestion || '- (ไม่มีข้อเสนอแนะเพิ่มเติม)'}
                    </td>
                    <td style={{ color: 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                      {r.createdAt ? new Date(r.createdAt).toLocaleString('th-TH') : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

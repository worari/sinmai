// components/SatisfactionSurveyPanel.js
// แบบประเมินความพึงพอใจการใช้งานระบบ (เลือกทำหรือไม่ทำก็ได้ หลังส่งแบบทดสอบ) พร้อมให้คะแนน 1-5 ดาวและข้อเสนอแนะ
'use client';

import { useState, useEffect } from 'react';
import { Star, MessageSquarePlus, CheckCircle2, Send, SkipForward, Sparkles } from 'lucide-react';
import { triggerStatusPopup } from '@/components/StatusModal';

const RATING_LABELS = {
  1: 'ควรปรับปรุง',
  2: 'พอใช้',
  3: 'ปานกลาง',
  4: 'ดี',
  5: 'ดีมาก'
};

export default function SatisfactionSurveyPanel({ examId, examTitle, attemptId, user }) {
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState('prompt'); // 'prompt' | 'form' | 'skipped' | 'done'
  const [ratings, setRatings] = useState({});
  const [suggestion, setSuggestion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedAvg, setSubmittedAvg] = useState(null);

  useEffect(() => {
    fetch('/api/knowledge/survey', { credentials: 'include', cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && data.config) {
          setConfig(data.config);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading || !config || config.enabled === false) return null;
  const questions = Array.isArray(config.questions) ? config.questions : [];
  if (questions.length === 0) return null;

  const ratedValues = Object.values(ratings).filter((v) => v >= 1 && v <= 5);
  const liveAverage = ratedValues.length > 0
    ? (ratedValues.reduce((a, b) => a + b, 0) / ratedValues.length).toFixed(2)
    : null;

  const handleSubmitSurvey = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const ratingPayload = questions
      .filter((q) => ratings[q.id] >= 1 && ratings[q.id] <= 5)
      .map((q) => ({
        questionId: q.id,
        questionText: q.questionText,
        category: q.category,
        score: ratings[q.id]
      }));

    if (ratingPayload.length === 0 && !suggestion.trim()) {
      setErrorMsg('กรุณาให้คะแนนความพึงพอใจอย่างน้อย 1 ข้อ หรือพิมพ์ข้อเสนอแนะเพื่อพัฒนาระบบ');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/knowledge/survey', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          examId,
          examTitle,
          attemptId,
          ratings: ratingPayload,
          suggestion: suggestion.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'บันทึกแบบประเมินไม่สำเร็จ');
      }

      setSubmittedAvg(data.response?.averageScore || liveAverage);
      setMode('done');
      triggerStatusPopup({
        type: 'success',
        title: 'ขอบคุณสำหรับการประเมินความพึงพอใจ',
        message: 'ระบบได้บันทึกคะแนนความพึงพอใจและข้อเสนอแนะเพื่อการพัฒนาระบบเรียบร้อยแล้ว',
        action: 'ส่งแบบประเมินความพึงพอใจระบบ',
        by: user?.name || 'ผู้ใช้งานระบบ'
      });
    } catch (err) {
      setErrorMsg(err.message || 'เกิดข้อผิดพลาดในการส่งแบบประเมิน');
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === 'skipped') {
    return (
      <div className="glass-panel" style={{
        padding: '14px 20px',
        marginBottom: '22px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '10px',
        border: '1px solid var(--border-glass)'
      }}>
        <span style={{ fontSize: '13px', color: 'var(--text-dim)' }}>
          ข้ามการทำแบบประเมินความพึงพอใจในครั้งนี้แล้ว
        </span>
        <button
          type="button"
          onClick={() => setMode('form')}
          className="btn btn-secondary btn-sm"
          style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <Star size={14} color="#fbbf24" />
          <span>เปิดทำแบบประเมิน</span>
        </button>
      </div>
    );
  }

  if (mode === 'done') {
    return (
      <div className="glass-panel" style={{
        padding: '22px 24px',
        marginBottom: '22px',
        border: '1px solid rgba(16, 185, 129, 0.45)',
        background: 'rgba(16, 185, 129, 0.08)',
        display: 'flex',
        alignItems: 'center',
        gap: '14px',
        flexWrap: 'wrap'
      }}>
        <CheckCircle2 size={32} color="#34d399" style={{ flexShrink: 0 }} />
        <div>
          <div style={{ fontSize: '15.5px', fontWeight: 700, color: '#6ee7b7' }}>
            ขอบคุณสำหรับการร่วมประเมินความพึงพอใจและเสนอแนะการพัฒนาระบบ!
          </div>
          <div style={{ fontSize: '13px', color: '#d1fae5', marginTop: '3px' }}>
            {submittedAvg ? `คะแนนความพึงพอใจเฉลี่ยที่ท่านให้: ${submittedAvg} / 5.00 ดาว • ` : ''}
            ข้อมูลของท่านถูกส่งถึงผู้ดูแลระบบเพื่อนำไปพัฒนาปรับปรุงระบบสินไหม ทบ. ต่อไป
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'prompt') {
    return (
      <div className="glass-panel" style={{
        padding: '22px 24px',
        marginBottom: '22px',
        border: '1px solid rgba(212, 175, 55, 0.4)',
        background: 'linear-gradient(135deg, rgba(212, 175, 55, 0.08) 0%, rgba(20, 184, 166, 0.06) 100%)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
          <div style={{ flex: '1 1 360px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <Sparkles size={18} color="var(--gold-primary)" />
              <h3 style={{ margin: 0, fontSize: '16.5px', fontWeight: 700, color: '#fff' }}>
                {config.title || 'แบบประเมินความพึงพอใจการใช้งานระบบ'}
              </h3>
              <span className="badge badge-gold" style={{ fontSize: '10.5px' }}>ไม่บังคับ (เลือกทำได้)</span>
            </div>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)', lineHeight: 1.55 }}>
              ท่านสามารถร่วมให้คะแนนความพึงพอใจการใช้งานส่วนต่างๆ ของระบบ และเสนอแนะแนวทางการพัฒนาระบบ หรือเลือกข้ามเพื่อเข้าใช้งานระบบต่อได้ทันที
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setMode('form')}
              className="btn btn-primary"
              style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 18px' }}
            >
              <Star size={16} />
              <span>ทำแบบประเมินความพึงพอใจ</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('skipped')}
              className="btn btn-secondary"
              style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 16px' }}
            >
              <SkipForward size={15} />
              <span>ไม่ประเมิน / ข้าม</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-panel" style={{
      padding: '24px',
      marginBottom: '24px',
      border: '1px solid rgba(212, 175, 55, 0.45)'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', marginBottom: '18px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: 'var(--gold-light)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Star size={18} color="#fbbf24" />
            <span>{config.title}</span>
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--text-muted)' }}>
            {config.description}
          </p>
        </div>

        {liveAverage && (
          <div style={{
            padding: '6px 12px',
            borderRadius: '999px',
            background: 'rgba(251, 191, 36, 0.14)',
            border: '1px solid rgba(251, 191, 36, 0.35)',
            color: '#fde68a',
            fontSize: '12.5px',
            fontWeight: 700
          }}>
            ⭐ คะแนนเฉลี่ย: {liveAverage} / 5.00
          </div>
        )}
      </div>

      {errorMsg && (
        <div style={{
          padding: '10px 14px',
          borderRadius: '8px',
          background: 'rgba(239, 68, 68, 0.15)',
          border: '1px solid rgba(239, 68, 68, 0.4)',
          color: '#fca5a5',
          fontSize: '13px',
          marginBottom: '14px'
        }}>
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmitSurvey}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '18px' }}>
          {questions.map((q, idx) => {
            const currentScore = ratings[q.id] || 0;
            return (
              <div
                key={q.id}
                style={{
                  padding: '14px 16px',
                  borderRadius: '10px',
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid var(--border-glass)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                  <div>
                    <span className="badge badge-blue" style={{ fontSize: '10.5px', marginRight: '8px' }}>
                      {q.category || 'ภาพรวมระบบ'}
                    </span>
                    <span style={{ fontSize: '13.5px', fontWeight: 600, color: '#fff' }}>
                      {idx + 1}. {q.questionText}
                    </span>
                  </div>
                  {currentScore > 0 && (
                    <span style={{ fontSize: '12px', color: '#fcd34d', fontWeight: 700 }}>
                      {currentScore} ดาว ({RATING_LABELS[currentScore]})
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {[1, 2, 3, 4, 5].map((starVal) => {
                    const active = currentScore >= starVal;
                    const selected = currentScore === starVal;
                    return (
                      <button
                        key={starVal}
                        type="button"
                        onClick={() => setRatings((prev) => ({ ...prev, [q.id]: starVal }))}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '6px 12px',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '12px',
                          fontWeight: selected ? 700 : 500,
                          background: selected
                            ? 'rgba(251, 191, 36, 0.24)'
                            : active
                              ? 'rgba(251, 191, 36, 0.1)'
                              : 'rgba(255, 255, 255, 0.04)',
                          border: selected
                            ? '1.5px solid #fbbf24'
                            : '1px solid rgba(255, 255, 255, 0.12)',
                          color: active ? '#fde68a' : 'var(--text-dim)',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <Star size={14} fill={active ? '#fbbf24' : 'none'} color={active ? '#fbbf24' : '#94a3b8'} />
                        <span>{starVal} ({RATING_LABELS[starVal]})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* ช่องข้อเสนอแนะเพื่อการพัฒนาระบบ */}
        <div className="form-group" style={{ marginBottom: '18px' }}>
          <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--cyan-accent)' }}>
            <MessageSquarePlus size={15} />
            <span>ข้อเสนอแนะเพื่อการพัฒนาระบบ (ไม่บังคับ)</span>
          </label>
          <textarea
            className="form-input"
            rows={3}
            value={suggestion}
            onChange={(e) => setSuggestion(e.target.value)}
            placeholder="เสนอแนะสิ่งที่ต้องการให้ปรับปรุงเพิ่มเติม หรือฟังก์ชันที่ช่วยให้การปฏิบัติงานของหน่วยสะดวกรวดเร็วยิ่งขึ้น..."
            style={{ resize: 'vertical' }}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setMode('skipped')}
            className="btn btn-secondary"
            disabled={submitting}
            style={{ cursor: 'pointer' }}
          >
            ข้าม / ไม่ประเมิน
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
            style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '10px 22px' }}
          >
            <Send size={15} />
            <span>{submitting ? 'กำลังส่งแบบประเมิน...' : 'ส่งแบบประเมินความพึงพอใจ'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

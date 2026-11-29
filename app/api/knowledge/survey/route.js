// app/api/knowledge/survey/route.js
// API จัดการคำถามและบันทึกผลแบบประเมินความพึงพอใจการใช้งานระบบ + ข้อเสนอแนะการพัฒนา
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const auth = await requireAuth(request, db);
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const adminView = searchParams.get('admin') === '1' || searchParams.get('admin') === 'true';

    const config = db.getSurveyConfig();
    if (adminView) {
      if (auth.user.role !== 'ADMIN') {
        return NextResponse.json({ success: false, message: 'เฉพาะผู้ดูแลระบบ (ADMIN) เท่านั้น' }, { status: 403 });
      }
      const analytics = db.getSurveyAnalytics();
      return NextResponse.json({ success: true, config, analytics }, { headers: { 'Cache-Control': 'no-store' } });
    }

    const activeQuestions = (config.questions || [])
      .filter((q) => q.isActive !== false)
      .sort((a, b) => (Number(a.orderIndex) || 0) - (Number(b.orderIndex) || 0));

    return NextResponse.json(
      {
        success: true,
        config: {
          ...config,
          questions: activeQuestions
        }
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const auth = await requireAuth(request, db);
    if (auth.response) return auth.response;

    const body = await request.json();

    // กรณีผู้ดูแลระบบเพิ่มหรือแก้ไขคำถามแบบประเมิน
    if (body.action === 'SAVE_QUESTION') {
      if (auth.user.role !== 'ADMIN') {
        return NextResponse.json({ success: false, message: 'เฉพาะผู้ดูแลระบบ (ADMIN) เท่านั้น' }, { status: 403 });
      }
      const question = await db.saveSurveyQuestion(body.question || body, auth.user);
      return NextResponse.json({
        success: true,
        message: body.question?.id ? 'แก้ไขคำถามแบบประเมินเรียบร้อยแล้ว' : 'เพิ่มคำถามแบบประเมินเรียบร้อยแล้ว',
        question,
        config: db.getSurveyConfig()
      });
    }

    // กรณีผู้ใช้งานส่งแบบประเมินความพึงพอใจ + ข้อเสนอแนะ
    const responseRecord = await db.submitSurveyResponse(body, auth.user);
    return NextResponse.json({
      success: true,
      message: 'ขอบคุณสำหรับการประเมินความพึงพอใจและข้อเสนอแนะ ระบบได้บันทึกข้อมูลเรียบร้อยแล้ว',
      response: responseRecord
    });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }
}

export async function PATCH(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    const body = await request.json();
    if (body.action === 'TOGGLE_QUESTION' && body.questionId) {
      const updated = await db.toggleSurveyQuestion(body.questionId);
      return NextResponse.json({ success: true, question: updated, config: db.getSurveyConfig() });
    }

    const updatedConfig = await db.updateSurveyMeta(body);
    return NextResponse.json({ success: true, config: updatedConfig });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }
}

export async function DELETE(request) {
  try {
    const auth = await requireAuth(request, db, { roles: ['ADMIN'] });
    if (auth.response) return auth.response;

    const { searchParams } = new URL(request.url);
    const questionId = searchParams.get('questionId');
    if (!questionId) {
      return NextResponse.json({ success: false, message: 'ต้องระบุ questionId' }, { status: 400 });
    }

    await db.deleteSurveyQuestion(questionId);
    return NextResponse.json({
      success: true,
      message: 'ลบคำถามแบบประเมินเรียบร้อยแล้ว',
      config: db.getSurveyConfig()
    });
  } catch (error) {
    return NextResponse.json({ success: false, message: error.message }, { status: 400 });
  }
}

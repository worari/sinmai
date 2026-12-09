// app/api/telegram/webhook/route.js
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { db } from '@/lib/db';
import { SendToTelegram, getTelegramConfig } from '@/lib/telegram';
import { buildTelegramBotReply } from '@/lib/bot-commands';

export const dynamic = 'force-dynamic';

function isValidWebhookSecret(request) {
  const expected = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  if (!expected) return true; // หากยังไม่ได้ตั้ง env ให้ผ่านไปตรวจ chatId allowlist ต่อ
  const provided = (request.headers.get('x-telegram-bot-api-secret-token') || '').trim();
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function GET() {
  try {
    await db.ensureReady();
    const config = getTelegramConfig();
    return NextResponse.json({
      success: true,
      webhookActive: true,
      telegramEnabled: config.enabled,
      configured: Boolean(config.botToken && config.chatId),
      commands: ['/start', '/help', '/stats', '/sla', '/pending', '/track']
    });
  } catch (error) {
    return NextResponse.json({ success: false, message: 'ไม่สามารถตรวจสอบสถานะ Webhook ได้' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    if (!isValidWebhookSecret(request)) {
      return NextResponse.json({ ok: false, error: 'unauthorized_webhook' }, { status: 403 });
    }

    const update = await request.json().catch(() => null);
    const msg = update?.message || update?.edited_message;
    const text = msg?.text;
    const incomingChatId = msg?.chat?.id ? String(msg.chat.id) : null;

    if (!text || !incomingChatId) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    // ตรวจสอบเฉพาะคำสั่ง Bot (ขึ้นต้นด้วย /)
    if (!text.trim().startsWith('/')) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    await db.ensureReady();
    const config = getTelegramConfig();

    // บังคับ Allowlist ของ Chat ID เท่านั้น (ปิดช่องโหว่แชทส่วนตัวจากบุคคลภายนอก)
    const allowedChatIds = new Set(
      [config.chatId, process.env.TELEGRAM_ALLOWED_CHAT_IDS]
        .filter(Boolean)
        .flatMap((v) => String(v).split(','))
        .map((v) => v.trim())
        .filter(Boolean)
    );

    if (allowedChatIds.size === 0 || !allowedChatIds.has(incomingChatId)) {
      return NextResponse.json({ ok: true, ignored: 'unauthorized_chat' });
    }

    const reply = buildTelegramBotReply(text);
    if (!reply) {
      return NextResponse.json({ ok: true, ignored: 'unknown_command' });
    }

    const sendRes = await SendToTelegram(reply, {
      chatId: incomingChatId,
      bypassEnabled: true,
      parseMode: 'HTML'
    });

    return NextResponse.json({ ok: true, replied: sendRes.ok });
  } catch (error) {
    return NextResponse.json({ ok: false, message: error.message }, { status: 500 });
  }
}

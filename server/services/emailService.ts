import nodemailer from 'nodemailer';
import { db, newId } from '../db/database';
import {
  APPLICANT_TYPE_LABELS,
  URGENCY_LABELS,
  type ApplicantType,
  type UrgencyLevel,
} from '../../src/lib/domain';

function escapeHtml(val: unknown): string {
  const s = String(val ?? '');
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getOfficialFirmEmail(): string {
  if (process.env.COMPANY_NOTIFICATION_EMAIL && process.env.COMPANY_NOTIFICATION_EMAIL.includes('@')) {
    return process.env.COMPANY_NOTIFICATION_EMAIL.trim();
  }
  try {
    const row = db.prepare("SELECT setting_value FROM site_settings WHERE setting_key = 'branding'").get() as
      | { setting_value: string }
      | undefined;
    if (row) {
      const parsed = JSON.parse(row.setting_value);
      if (parsed?.email && String(parsed.email).includes('@')) {
        return String(parsed.email).trim();
      }
    }
  } catch {
    // fallback below
  }
  return 'lawhammer2026@gmail.com';
}

function createTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !user || !pass) return null;

  const port = Number(process.env.SMTP_PORT) || 587;
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

function logEmailDelivery(entry: {
  relatedEntityType: string;
  relatedEntityId: string;
  recipientEmail: string;
  subject: string;
  status: 'sent' | 'logged_pending_smtp' | 'failed';
  messageId?: string;
  errorMessage?: string;
}) {
  try {
    db.prepare(`
      INSERT INTO email_logs (id, related_entity_type, related_entity_id, recipient_email, subject, delivery_status, provider_message_id, error_message, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      newId(),
      entry.relatedEntityType,
      entry.relatedEntityId,
      entry.recipientEmail,
      entry.subject,
      entry.status,
      entry.messageId ?? null,
      entry.errorMessage ?? null,
      new Date().toISOString()
    );
  } catch {
    // Never break request lifecycle if log fails
  }
}

export interface LegalRequestEmailPayload {
  requestId: string;
  referenceCode: string;
  applicantType: ApplicantType;
  applicantDetails: Record<string, any>;
  fullName: string;
  phone: string;
  email?: string | null;
  serviceTitle: string;
  legalSpecialty: string;
  lawsuitType?: string | null;
  issueDetails: Record<string, any>;
  caseDetails?: Record<string, any> | null;
  urgencyLevel: UrgencyLevel;
  urgentDeadline?: string | null;
  summary: string;
  attachmentNames: Array<{ name: string; sizeBytes: number }>;
  createdAt: string;
}

export async function dispatchLegalRequestEmails(payload: LegalRequestEmailPayload): Promise<{
  firmEmailTarget: string;
  firmDeliveryStatus: 'sent' | 'logged_pending_smtp' | 'failed';
  clientDeliveryStatus?: 'sent' | 'logged_pending_smtp' | 'failed';
}> {
  const firmEmailTarget = getOfficialFirmEmail();
  const fromEmail = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim() || 'info@lawhammer.legal';
  const transporter = createTransporter();

  const urgencyInfo = URGENCY_LABELS[payload.urgencyLevel] || URGENCY_LABELS.normal;
  const applicantInfo = APPLICANT_TYPE_LABELS[payload.applicantType] || APPLICANT_TYPE_LABELS.individual;
  const appUrl = (process.env.APP_URL || 'https://lawhammer.legal').replace(/\/$/, '');

  const firmSubject = `[مطرقة القانون] طلب خدمة قانونية جديد (${payload.referenceCode}) - ${urgencyInfo.label}`;

  const renderApplicantRows = () => {
    const d = payload.applicantDetails || {};
    const rows: Array<[string, string]> = [
      ['صفة مقدم الطلب', applicantInfo.title],
      ['الاسم / الجهة المعتمدة', payload.fullName],
      ['رقم الهاتف', payload.phone],
      ['البريد الإلكتروني', payload.email || 'غير مدرج'],
      ['المحافظة', d.governorate || 'غير محدد'],
      ['العنوان', d.address || 'غير مدرج'],
    ];
    if (payload.applicantType === 'company') {
      rows.push(
        ['اسم الشركة', d.companyName || '-'],
        ['نوع الشركة', d.companyType || '-'],
        ['رقم التسجيل / الإجازة', d.registrationNumber || 'غير مدرج'],
        ['النشاط التجاري', d.businessActivity || 'غير مدرج'],
        ['المخوّل بالتواصل', d.authorizedPerson || '-'],
        ['المنصب الوظيفي', d.jobTitle || 'غير مدرج']
      );
    } else if (payload.applicantType === 'office') {
      rows.push(
        ['اسم المكتب', d.officeName || '-'],
        ['نوع المكتب ونشاطه', d.officeTypeActivity || '-'],
        ['صاحب المكتب / المخوّل', d.authorizedPerson || '-']
      );
    } else if (payload.applicantType === 'organization') {
      rows.push(
        ['اسم الجهة / المؤسسة', d.entityName || '-'],
        ['طبيعة الجهة', d.entityType || '-'],
        ['الشخص المخوّل', d.authorizedPerson || '-']
      );
    }
    return rows
      .map(
        ([k, v]) =>
          `<tr><td style="padding:8px 12px;border:1px solid #E8E6E1;font-weight:600;background:#F7F5F0;width:34%;">${escapeHtml(k)}</td><td style="padding:8px 12px;border:1px solid #E8E6E1;">${escapeHtml(v)}</td></tr>`
      )
      .join('');
  };

  const renderIssueRows = () => {
    const issue = payload.issueDetails || {};
    const rows: Array<[string, string]> = [
      ['الخدمة المطلوبة', payload.serviceTitle],
      ['التخصص القانوني', payload.legalSpecialty],
      ['نوع الدعوى / المسار', payload.lawsuitType || issue.nonLitigationFocus || 'غير منطبق'],
      ['عنوان الطلب المختصر', issue.shortTitle || '-'],
      ['وصف المشكلة بالتفصيل', payload.summary],
      ['تاريخ بدء المشكلة', issue.problemStartedAt || 'غير محدد'],
      ['هل توجد قضية منظورة حالياً؟', issue.hasActiveCase ? 'نعم' : 'لا'],
      ['هل سبق اتخاذ إجراء قانوني؟', issue.priorLegalAction ? 'نعم' : 'لا'],
      ['هل توجد جلسات أو مهل قريبة؟', issue.upcomingDeadlines ? 'نعم' : 'لا'],
      ['النتيجة المرجوة', issue.desiredOutcome || 'غير محدد'],
      ['درجة الاستعجال', urgencyInfo.label],
      ['تاريخ الجلسة / المهلة القانونية', payload.urgentDeadline || 'غير محدد'],
    ];
    return rows
      .map(
        ([k, v]) =>
          `<tr><td style="padding:8px 12px;border:1px solid #E8E6E1;font-weight:600;background:#F7F5F0;width:34%;">${escapeHtml(k)}</td><td style="padding:8px 12px;border:1px solid #E8E6E1;white-space:pre-line;">${escapeHtml(v)}</td></tr>`
      )
      .join('');
  };

  const renderCaseSection = () => {
    const c = payload.caseDetails;
    if (!c || !payload.issueDetails?.hasActiveCase) return '';
    const rows: Array<[string, string]> = [
      ['رقم الدعوى', c.caseNumber || 'غير مدرج'],
      ['اسم المحكمة', c.courtName || 'غير مدرج'],
      ['محافظة المحكمة', c.courtGovernorate || 'غير محددة'],
      ['المرحلة القضائية', c.judicialStage || 'غير محددة'],
      ['موعد الجلسة القادمة', c.nextHearingDate || 'غير محدد'],
      ['صفة مقدم الطلب في الدعوى', c.applicantRole || 'غير محدد'],
      ['هل يوجد محامٍ حالياً؟', c.hasExistingLawyer ? 'نعم' : 'لا'],
    ];
    return `
      <h3 style="color:#111318;margin:20px 0 8px;">بيانات القضية المنظورة</h3>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">${rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:8px 12px;border:1px solid #E8E6E1;font-weight:600;background:#F7F5F0;width:34%;">${escapeHtml(k)}</td><td style="padding:8px 12px;border:1px solid #E8E6E1;">${escapeHtml(v)}</td></tr>`
        )
        .join('')}</table>
    `;
  };

  const attachmentHtml =
    payload.attachmentNames.length > 0
      ? `<ul>${payload.attachmentNames
          .map(
            (a) =>
              `<li>${escapeHtml(a.name)} (${Math.max(1, Math.round(a.sizeBytes / 1024))} KB) — محفوظ في المخزن الخاص</li>`
          )
          .join('')}</ul>`
      : '<p style="color:#666;font-size:13px;">لا توجد مرفقات مرفوعة مع هذا الطلب.</p>';

  const firmHtml = `
    <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#F7F5F0;padding:24px;color:#111318;">
      <div style="max-width:720px;margin:0 auto;background:#FFFFFF;border:1px solid #B89A62;border-radius:12px;overflow:hidden;">
        <div style="background:#111318;padding:20px 24px;color:#F7F5F0;">
          <div style="color:#B89A62;font-size:12px;font-weight:bold;">LAW HAMMER · مطرقة القانون للمحاماة والاستشارات القانونية</div>
          <h2 style="margin:6px 0 0;font-size:20px;">طلب خدمة قانونية جديد: ${escapeHtml(payload.referenceCode)}</h2>
          <p style="margin:6px 0 0;font-size:12px;color:#E8E6E1;">تاريخ التسجيل: ${escapeHtml(payload.createdAt)}</p>
        </div>
        <div style="padding:24px;">
          <h3 style="color:#111318;margin:0 0 8px;">1. بيانات مقدم الطلب</h3>
          <table style="width:100%;border-collapse:collapse;font-size:13px;">${renderApplicantRows()}</table>
          <h3 style="color:#111318;margin:20px 0 8px;">2. تفاصيل الخدمة والموضوع</h3>
          <table style="width:100%;border-collapse:collapse;font-size:13px;">${renderIssueRows()}</table>
          ${renderCaseSection()}
          <h3 style="color:#111318;margin:20px 0 8px;">3. المستندات المرفقة</h3>
          ${attachmentHtml}
          <div style="margin-top:24px;padding-top:16px;border-top:1px solid #E8E6E1;text-align:center;">
            <a href="${escapeHtml(appUrl)}/admin" style="display:inline-block;background:#B89A62;color:#111318;text-decoration:none;padding:10px 24px;border-radius:8px;font-weight:bold;font-size:14px;">مراجعة الطلب وإسناده من لوحة الإدارة</a>
          </div>
        </div>
      </div>
    </div>
  `;

  let firmDeliveryStatus: 'sent' | 'logged_pending_smtp' | 'failed' = 'logged_pending_smtp';
  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: `"مطرقة القانون - LAW HAMMER" <${fromEmail}>`,
        to: firmEmailTarget,
        subject: firmSubject,
        html: firmHtml,
        text: `طلب خدمة قانونية جديد\nالرقم المرجعي: ${payload.referenceCode}\nمقدم الطلب: ${payload.fullName}\nالهاتف: ${payload.phone}\nالخدمة: ${payload.serviceTitle}\nدرجة الاستعجال: ${urgencyInfo.label}\nالملخص:\n${payload.summary}`,
      });
      firmDeliveryStatus = 'sent';
      logEmailDelivery({
        relatedEntityType: 'booking',
        relatedEntityId: payload.requestId,
        recipientEmail: firmEmailTarget,
        subject: firmSubject,
        status: 'sent',
        messageId: info.messageId,
      });
    } catch (err: any) {
      firmDeliveryStatus = 'failed';
      logEmailDelivery({
        relatedEntityType: 'booking',
        relatedEntityId: payload.requestId,
        recipientEmail: firmEmailTarget,
        subject: firmSubject,
        status: 'failed',
        errorMessage: String(err?.message || 'SMTP error'),
      });
    }
  } else {
    logEmailDelivery({
      relatedEntityType: 'booking',
      relatedEntityId: payload.requestId,
      recipientEmail: firmEmailTarget,
      subject: firmSubject,
      status: 'logged_pending_smtp',
      errorMessage: 'SMTP credentials not configured in environment yet',
    });
  }

  let clientDeliveryStatus: 'sent' | 'logged_pending_smtp' | 'failed' | undefined;
  if (payload.email && payload.email.includes('@')) {
    const clientSubject = `تأكيد استلام طلبكم القانوني (${payload.referenceCode}) — مطرقة القانون`;
    const clientHtml = `
      <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#F7F5F0;padding:24px;color:#111318;">
        <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #B89A62;border-radius:12px;overflow:hidden;">
          <div style="background:#111318;padding:20px 24px;color:#F7F5F0;">
            <div style="color:#B89A62;font-size:12px;font-weight:bold;">LAW HAMMER · مطرقة القانون</div>
            <h2 style="margin:6px 0 0;font-size:18px;">تم استلام طلب الخدمة القانونية بنجاح</h2>
          </div>
          <div style="padding:24px;font-size:14px;line-height:1.8;">
            <p>تحية طيبة <strong>${escapeHtml(payload.fullName)}</strong>،</p>
            <p>تم تسجيل طلبكم الخاص بخدمة <strong>${escapeHtml(payload.serviceTitle)}</strong> بنجاح لدى مكتب مطرقة القانون للمحاماة والاستشارات القانونية.</p>
            <div style="background:#111318;color:#B89A62;padding:14px 20px;border-radius:8px;text-align:center;font-weight:bold;font-size:18px;margin:16px 0;">
              الرقم المرجعي: ${escapeHtml(payload.referenceCode)}
            </div>
            <p>يمكنكم متابعة حالة الطلب عبر صفحة <a href="${escapeHtml(appUrl)}/track">تتبع الطلب</a> باستخدام الرقم المرجعي ورقم الهاتف أو البريد الإلكتروني المسجل.</p>
            <p style="font-size:12px;color:#666;">تنويه: إن تقديم هذا الطلب لا يُنشئ علاقة توكيل أو التزاماً قانونياً إلا بعد مراجعته والاتفاق الرسمي المباشر.</p>
          </div>
        </div>
      </div>
    `;

    if (transporter) {
      try {
        const info = await transporter.sendMail({
          from: `"مطرقة القانون - LAW HAMMER" <${fromEmail}>`,
          to: payload.email,
          subject: clientSubject,
          html: clientHtml,
          text: `تم استلام طلبكم القانوني بنجاح. الرقم المرجعي: ${payload.referenceCode}. لمتابعة الطلب: ${appUrl}/track`,
        });
        clientDeliveryStatus = 'sent';
        logEmailDelivery({
          relatedEntityType: 'booking_client',
          relatedEntityId: payload.requestId,
          recipientEmail: payload.email,
          subject: clientSubject,
          status: 'sent',
          messageId: info.messageId,
        });
      } catch (err: any) {
        clientDeliveryStatus = 'failed';
        logEmailDelivery({
          relatedEntityType: 'booking_client',
          relatedEntityId: payload.requestId,
          recipientEmail: payload.email,
          subject: clientSubject,
          status: 'failed',
          errorMessage: String(err?.message || 'SMTP error'),
        });
      }
    } else {
      clientDeliveryStatus = 'logged_pending_smtp';
      logEmailDelivery({
        relatedEntityType: 'booking_client',
        relatedEntityId: payload.requestId,
        recipientEmail: payload.email,
        subject: clientSubject,
        status: 'logged_pending_smtp',
      });
    }
  }

  return { firmEmailTarget, firmDeliveryStatus, clientDeliveryStatus };
}

export async function dispatchSecurityAlertEmail(params: {
  recipientEmail?: string | null;
  username: string;
  eventTitleAr: string;
  eventSummaryAr: string;
  ipAddress?: string;
  occurredAt: string;
}): Promise<'sent' | 'logged_pending_smtp' | 'failed'> {
  const target =
    params.recipientEmail && params.recipientEmail.includes('@')
      ? params.recipientEmail.trim()
      : getOfficialFirmEmail();
  const fromEmail = process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim() || 'info@lawhammer.legal';
  const subject = `[تنبيه أمني - مطرقة القانون] ${params.eventTitleAr}`;
  const html = `
    <div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#0E1015;padding:24px;color:#F7F5F0;">
      <div style="max-width:600px;margin:0 auto;background:#161920;border:1px solid #B89A62;border-radius:12px;overflow:hidden;">
        <div style="background:#111318;padding:18px 24px;border-bottom:1px solid #B89A62;">
          <div style="color:#B89A62;font-size:12px;font-weight:bold;">LAW HAMMER · إشعار أمان الحساب</div>
          <h2 style="margin:6px 0 0;font-size:18px;color:#F7F5F0;">${escapeHtml(params.eventTitleAr)}</h2>
        </div>
        <div style="padding:22px 24px;font-size:14px;line-height:1.8;color:#E8E6E1;">
          <p><strong>الحساب:</strong> ${escapeHtml(params.username)}</p>
          <p>${escapeHtml(params.eventSummaryAr)}</p>
          <p style="font-size:12px;color:#B89A62;">التوقيت (UTC): ${escapeHtml(params.occurredAt)}<br/>عنوان IP: ${escapeHtml(params.ipAddress || 'غير معروف')}</p>
          <p style="font-size:12px;color:#FCA5A5;margin-top:16px;">إذا لم تكن أنت من نفّذ هذا الإجراء، يرجى مراجعة سجل التدقيق الأمني فوراً وإبطال جميع الجلسات النشطة.</p>
        </div>
      </div>
    </div>
  `;

  const transporter = createTransporter();
  if (!transporter) {
    logEmailDelivery({
      relatedEntityType: 'security_alert',
      relatedEntityId: params.username,
      recipientEmail: target,
      subject,
      status: 'logged_pending_smtp',
      errorMessage: 'SMTP credentials not configured in environment yet',
    });
    return 'logged_pending_smtp';
  }

  try {
    const info = await transporter.sendMail({
      from: `"LAW HAMMER Security" <${fromEmail}>`,
      to: target,
      subject,
      html,
      text: `${params.eventTitleAr}\nAccount: ${params.username}\n${params.eventSummaryAr}\nUTC: ${params.occurredAt}\nIP: ${params.ipAddress || 'unknown'}`,
    });
    logEmailDelivery({
      relatedEntityType: 'security_alert',
      relatedEntityId: params.username,
      recipientEmail: target,
      subject,
      status: 'sent',
      messageId: info.messageId,
    });
    return 'sent';
  } catch (err: any) {
    logEmailDelivery({
      relatedEntityType: 'security_alert',
      relatedEntityId: params.username,
      recipientEmail: target,
      subject,
      status: 'failed',
      errorMessage: String(err?.message || 'SMTP error'),
    });
    return 'failed';
  }
}


import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db, newId, recordAuditLog } from '../db/database';
import { getSupabaseAdmin } from './supabaseClient';
import { signAttachmentToken } from '../security/crypto';
import {
  ALLOWED_TEAM_PHOTO_EXTS,
  matchTeamPhotoFilename,
  type TeamMatchCandidate,
} from '../../src/lib/domain';
import type { TeamPhotoMatchItem } from '../../src/types/platform';

const STAGED_TEAM_DIR = path.resolve(process.cwd(), 'uploads', 'staged', 'team');
const PUBLIC_TEAM_DIR = path.resolve(process.cwd(), 'uploads', 'public', 'team');

for (const dir of [STAGED_TEAM_DIR, PUBLIC_TEAM_DIR]) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export const ALLOWED_PORTRAIT_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const MAX_PORTRAIT_BYTES = 10 * 1024 * 1024;

export function verifyImageMagicBytes(ext: string, buf: Buffer): boolean {
  if (buf.length < 12) return false;
  if (ext === '.jpg' || ext === '.jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === '.png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (ext === '.webp') {
    return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

export function getStagedPhotoFilePath(storedFilename: string): string | null {
  const safeName = path.basename(storedFilename);
  const resolved = path.resolve(STAGED_TEAM_DIR, safeName);
  if (!resolved.startsWith(STAGED_TEAM_DIR + path.sep) || !fs.existsSync(resolved)) {
    return null;
  }
  return resolved;
}

export function buildStagedPreviewUrl(uploadId: string): string {
  return `/api/admin/team/photos/${uploadId}/preview?token=${signAttachmentToken(uploadId)}`;
}

export async function inspectAndStageTeamPhotos(params: {
  files: Express.Multer.File[];
  actorProfileId: string;
  actorUsername: string;
  actorRole: string;
  ipAddress?: string;
}): Promise<TeamPhotoMatchItem[]> {
  const members = db
    .prepare('SELECT id, full_name, full_name_en, slug FROM team_members WHERE deleted_at IS NULL ORDER BY display_order ASC')
    .all() as unknown as TeamMatchCandidate[];

  const existingHashesRows = db
    .prepare('SELECT sha256_hash FROM team_photo_uploads WHERE is_discarded = 0')
    .all() as Array<{ sha256_hash: string }>;
  const seenHashes = new Set<string>(existingHashesRows.map((r) => r.sha256_hash));

  const now = new Date().toISOString();
  const results: TeamPhotoMatchItem[] = [];

  for (const file of params.files) {
    const ext = path.extname(file.originalname).toLowerCase();
    const isMimeOk = ALLOWED_PORTRAIT_MIMES.has(file.mimetype);
    const isExtOk = ALLOWED_TEAM_PHOTO_EXTS.has(ext);
    const isSizeOk = file.size > 0 && file.size <= MAX_PORTRAIT_BYTES;
    const isMagicOk = isExtOk && verifyImageMagicBytes(ext, file.buffer);
    const isValidImageFile = isMimeOk && isExtOk && isSizeOk && isMagicOk;

    const sha256Hash = crypto.createHash('sha256').update(file.buffer).digest('hex');
    const isDuplicateHash = isValidImageFile && seenHashes.has(sha256Hash);
    if (isValidImageFile && !isDuplicateHash) {
      seenHashes.add(sha256Hash);
    }

    const match = matchTeamPhotoFilename(file.originalname, members, {
      isDuplicateHash,
      isValidImageFile,
    });

    const uploadId = newId();
    const storedFilename = `${uploadId}${isExtOk ? ext : '.bin'}`;
    const stagedPath = path.resolve(STAGED_TEAM_DIR, storedFilename);

    if (isValidImageFile && stagedPath.startsWith(STAGED_TEAM_DIR + path.sep)) {
      fs.writeFileSync(stagedPath, file.buffer);
    }

    db.prepare(`
      INSERT INTO team_photo_uploads (
        id, original_filename, stored_filename, staged_path, mime_type, size_bytes,
        sha256_hash, match_status, suggested_member_id, reason_ar, reason_en,
        is_confirmed, is_discarded, uploaded_by, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      uploadId,
      file.originalname.slice(0, 200),
      storedFilename,
      storedFilename,
      file.mimetype,
      file.size,
      sha256Hash,
      match.status,
      match.suggestedMemberId,
      match.reasonAr,
      match.reasonEn,
      isValidImageFile ? 0 : 1,
      params.actorProfileId,
      now
    );

    results.push({
      uploadId,
      originalFilename: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      sha256Hash,
      previewUrl: isValidImageFile ? buildStagedPreviewUrl(uploadId) : '',
      matchStatus: match.status,
      suggestedMemberId: match.suggestedMemberId,
      suggestedMemberName: match.suggestedMemberName,
      confirmedMemberId: null,
      reasonAr: match.reasonAr,
      reasonEn: match.reasonEn,
    });
  }

  recordAuditLog({
    actorProfileId: params.actorProfileId,
    actorUsername: params.actorUsername,
    actorRole: params.actorRole,
    action: 'TEAM_PHOTOS_INSPECTED',
    entityType: 'team_photo_uploads',
    ipAddress: params.ipAddress,
    outcome: 'success',
    details: { count: results.length, statuses: results.map((r) => r.matchStatus) },
  });

  return results;
}

export async function confirmAndPublishTeamPhoto(params: {
  uploadId: string;
  memberId: string;
  actorProfileId: string;
  actorUsername: string;
  actorRole: string;
  ipAddress?: string;
}): Promise<{ publicUrl: string; memberId: string }> {
  const uploadRow = db
    .prepare('SELECT * FROM team_photo_uploads WHERE id = ? AND is_discarded = 0')
    .get(params.uploadId) as any;
  if (!uploadRow) {
    throw new Error('ملف الصورة غير موجود أو تم تجاهله.');
  }
  if (uploadRow.match_status === 'invalid_file') {
    throw new Error('لا يمكن اعتماد ملف غير صالح كصورة رسمية.');
  }

  const member = db
    .prepare('SELECT id, slug, full_name, photo_url FROM team_members WHERE id = ? AND deleted_at IS NULL')
    .get(params.memberId) as any;
  if (!member) {
    throw new Error('المحامي المستهدف غير موجود في قاعدة البيانات.');
  }

  const stagedFile = getStagedPhotoFilePath(uploadRow.stored_filename);
  if (!stagedFile) {
    throw new Error('تعذر العثور على الملف المؤقت للصورة على الخادم. يرجى إعادة الرفع.');
  }

  const fileBuffer = fs.readFileSync(stagedFile);
  const ext = path.extname(uploadRow.stored_filename).toLowerCase() || '.jpg';
  const finalFilename = `${member.slug}-${Date.now()}${ext}`;
  let finalPublicUrl = '';

  // Keep existing member.photo_url intact until storage write completes!
  const supa = getSupabaseAdmin();
  if (supa) {
    const objectKey = `team/${finalFilename}`;
    const { error } = await supa.storage.from('team-photos').upload(objectKey, fileBuffer, {
      contentType: uploadRow.mime_type,
      upsert: true,
    });
    if (!error) {
      const { data } = supa.storage.from('team-photos').getPublicUrl(objectKey);
      if (data?.publicUrl) {
        finalPublicUrl = data.publicUrl;
      }
    }
  }

  if (!finalPublicUrl) {
    const publicTarget = path.resolve(PUBLIC_TEAM_DIR, finalFilename);
    if (!publicTarget.startsWith(PUBLIC_TEAM_DIR + path.sep)) {
      throw new Error('مسار النشر العام غير صالح.');
    }
    fs.writeFileSync(publicTarget, fileBuffer);
    finalPublicUrl = `/uploads/public/team/${finalFilename}`;
  }

  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE team_members
      SET photo_url = ?, photo_approved = 1, photo_status = 'approved', pending_photo_url = NULL, updated_at = ?, updated_by = ?
      WHERE id = ?
    `).run(finalPublicUrl, now, params.actorProfileId, member.id);

    db.prepare(`
      UPDATE team_photo_uploads
      SET is_confirmed = 1, confirmed_member_id = ?, final_public_url = ?, confirmed_by = ?, confirmed_at = ?
      WHERE id = ?
    `).run(member.id, finalPublicUrl, params.actorProfileId, now, uploadRow.id);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  recordAuditLog({
    actorProfileId: params.actorProfileId,
    actorUsername: params.actorUsername,
    actorRole: params.actorRole,
    action: 'TEAM_PHOTO_CONFIRMED',
    entityType: 'team_members',
    entityId: member.id,
    ipAddress: params.ipAddress,
    outcome: 'success',
    details: { uploadId: uploadRow.id, finalPublicUrl, previousUrl: member.photo_url || null },
  });

  return { publicUrl: finalPublicUrl, memberId: member.id };
}

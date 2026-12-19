import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  ImagePlus,
  Languages,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { PHOTO_MATCH_STATUS_LABELS, TRANSLATION_STATUS_LABELS, type TranslationStatus } from '../lib/domain';
import type { TeamMember, TeamPhotoMatchItem } from '../types/platform';

interface AdminTeamManagerProps {
  authToken: string;
  isEn: boolean;
  teamList: TeamMember[];
  pendingPhotos: TeamPhotoMatchItem[];
  onRefresh: () => Promise<void>;
  notify: (msg: string) => void;
  onOpenTranslation: (member: TeamMember) => void;
}

export const AdminTeamManager: React.FC<AdminTeamManagerProps> = ({
  authToken,
  isEn,
  teamList,
  pendingPhotos,
  onRefresh,
  notify,
  onOpenTranslation,
}) => {
  const [editingMember, setEditingMember] = useState<any | null>(null);
  const [newMember, setNewMember] = useState({
    full_name: '',
    full_name_en: '',
    job_title: '',
    job_title_en: '',
    qualificationsText: '',
    specializationsText: '',
    specialization_pending: false,
    bio: '',
    bio_en: '',
    photo_url: '',
  });
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [selectedTargets, setSelectedTargets] = useState<Record<string, string>>({});

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${authToken}`,
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/team', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        full_name: newMember.full_name,
        full_name_en: newMember.full_name_en,
        job_title: newMember.job_title,
        job_title_en: newMember.job_title_en,
        qualifications: newMember.qualificationsText.split(/[،,]/).map((s) => s.trim()).filter(Boolean),
        specializations: newMember.specializationsText.split(/[،,]/).map((s) => s.trim()).filter(Boolean),
        specialization_pending: newMember.specialization_pending,
        bio: newMember.bio,
        bio_en: newMember.bio_en,
        photo_url: newMember.photo_url,
      }),
    });
    if (res.ok) {
      setNewMember({
        full_name: '',
        full_name_en: '',
        job_title: '',
        job_title_en: '',
        qualificationsText: '',
        specializationsText: '',
        specialization_pending: false,
        bio: '',
        bio_en: '',
        photo_url: '',
      });
      notify(isEn ? 'Team member added.' : 'تمت إضافة عضو الفريق بنجاح.');
      await onRefresh();
    } else {
      const data = await res.json();
      notify(data.error || (isEn ? 'Failed to add member.' : 'تعذر إضافة العضو.'));
    }
  };

  const startEditMember = (tm: TeamMember) => {
    setEditingMember({
      ...tm,
      qualificationsText: (tm.qualifications || []).join('، '),
      qualificationsEnText: (tm.qualifications_en || []).join(', '),
      specializationsText: (tm.specializations || []).join('، '),
      specializationsEnText: (tm.specializations_en || []).join(', '),
      specialization_pending: Boolean(tm.specialization_pending === 1),
      is_published: Boolean(tm.is_published !== 0),
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    const res = await fetch(`/api/admin/team/${editingMember.id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        full_name: editingMember.full_name,
        full_name_en: editingMember.full_name_en,
        job_title: editingMember.job_title,
        job_title_en: editingMember.job_title_en,
        qualifications: String(editingMember.qualificationsText || '').split(/[،,]/).map((s: string) => s.trim()).filter(Boolean),
        qualifications_en: String(editingMember.qualificationsEnText || '').split(',').map((s: string) => s.trim()).filter(Boolean),
        specializations: String(editingMember.specializationsText || '').split(/[،,]/).map((s: string) => s.trim()).filter(Boolean),
        specializations_en: String(editingMember.specializationsEnText || '').split(',').map((s: string) => s.trim()).filter(Boolean),
        specialization_pending: Boolean(editingMember.specialization_pending),
        bio: editingMember.bio,
        bio_en: editingMember.bio_en,
        photo_url: editingMember.photo_url,
        is_published: Boolean(editingMember.is_published),
      }),
    });
    if (res.ok) {
      setEditingMember(null);
      notify(isEn ? 'Lawyer profile updated.' : 'تم تحديث بيانات المحامي بنجاح.');
      await onRefresh();
    } else {
      const data = await res.json();
      notify(data.error || (isEn ? 'Update failed.' : 'تعذر حفظ التعديلات.'));
    }
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= teamList.length) return;
    const reordered = [...teamList];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(swapIdx, 0, moved);
    const orderedIds = reordered.map((m) => m.id);
    const res = await fetch('/api/admin/team/reorder', {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ orderedIds }),
    });
    if (res.ok) {
      notify(isEn ? 'Display order updated.' : 'تم تحديث ترتيب عرض فريق العمل.');
      await onRefresh();
    }
  };

  const handlePortraitFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingPhotos(true);
    try {
      const fd = new FormData();
      Array.from(files).forEach((file) => fd.append('photos', file));
      const res = await fetch('/api/admin/team/photos/inspect', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
        body: fd,
      });
      const data = await res.json();
      if (res.ok) {
        notify(
          isEn
            ? `Staged ${data.items?.length || 0} photo(s) for filename verification and Director approval.`
            : `تم رفع ومعاينة ${data.items?.length || 0} صورة بانتظار تأكيد المدير قبل النشر.`
        );
        await onRefresh();
      } else {
        notify(data.error || (isEn ? 'Portrait upload failed.' : 'فشل رفع صور الفريق.'));
      }
    } finally {
      setUploadingPhotos(false);
      e.target.value = '';
    }
  };

  const handleConfirmPhoto = async (item: TeamPhotoMatchItem) => {
    const memberId = selectedTargets[item.uploadId] ?? item.suggestedMemberId ?? '';
    if (!memberId) {
      notify(isEn ? 'Please select the target lawyer first.' : 'يرجى تحديد المحامي المستهدف أولاً.');
      return;
    }
    const res = await fetch(`/api/admin/team/photos/${item.uploadId}/confirm`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ memberId }),
    });
    const data = await res.json();
    if (res.ok) {
      notify(
        isEn
          ? 'Portrait verified, published, and bound to lawyer profile.'
          : 'تم اعتماد الصورة وربطها بالمحامي ونشرها بنجاح.'
      );
      await onRefresh();
    } else {
      notify(data.error || (isEn ? 'Failed to confirm photo.' : 'تعذر اعتماد الصورة.'));
    }
  };

  const handleDiscardPhoto = async (uploadId: string) => {
    const res = await fetch(`/api/admin/team/photos/${uploadId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      notify(isEn ? 'Staged portrait discarded.' : 'تم استبعاد الصورة المؤقتة.');
      await onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      {/* Multi-File Staged Portrait Upload & Matcher Panel */}
      <div className="rounded-xl border border-[#B89A62]/35 bg-[#161920] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#B89A62] flex items-center gap-2">
              <ImagePlus className="h-5 w-5" />
              <span>
                {isEn
                  ? 'Staged Lawyer Portrait Upload & Identity Matcher'
                  : 'رفع ومعاينة صور المحامين والمطابقة الذكية قبل النشر'}
              </span>
            </h2>
            <p className="text-xs text-[#E8E6E1]/75 mt-1">
              {isEn
                ? 'Photos are staged privately, validated (MIME + magic bytes + SHA-256), and matched by name. Ambiguous files are never auto-guessed and require confirmation.'
                : 'تُرفع الصور لمسار معزول أولاً، وتُفحص أمنياً وبصمياً، وتُطابق مع الأسماء دون أي تخمين عشوائي حتى تأكيد المدير.'}
            </p>
          </div>
          <label className="inline-flex items-center gap-2 rounded-lg bg-[#B89A62] px-4 py-2.5 text-xs font-bold text-[#111318] cursor-pointer">
            <ImagePlus className="h-4 w-4" />
            <span>
              {uploadingPhotos
                ? isEn
                  ? 'Inspecting Photos...'
                  : 'جاري الفحص والمطابقة...'
                : isEn
                ? 'Upload Team Portraits (Multi-File)'
                : 'رفع صور الفريق (متعدد)'}
            </span>
            <input
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp"
              onChange={handlePortraitFilesUpload}
              className="hidden"
            />
          </label>
        </div>

        {pendingPhotos.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {pendingPhotos.map((item) => {
              const badge = PHOTO_MATCH_STATUS_LABELS[item.matchStatus];
              const chosenId = selectedTargets[item.uploadId] ?? item.suggestedMemberId ?? '';
              const canConfirm = item.matchStatus !== 'invalid_file' && item.matchStatus !== 'duplicate_image' && Boolean(chosenId);

              return (
                <div
                  key={item.uploadId}
                  className="rounded-xl border border-white/10 bg-[#111318] p-4 flex flex-col sm:flex-row gap-4"
                >
                  <div className="w-24 h-28 shrink-0 rounded-lg overflow-hidden border border-white/10 bg-[#1B1F27] flex items-center justify-center">
                    {item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.originalFilename}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <span className="text-[10px] text-red-300 text-center px-2">
                        {isEn ? 'Invalid' : 'ملف غير صالح'}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p dir="ltr" className="font-mono-num text-[11px] font-bold text-[#F7F5F0] truncate">
                        {item.originalFilename}
                      </p>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                          item.matchStatus === 'matched'
                            ? 'bg-emerald-900/50 text-emerald-300'
                            : item.matchStatus === 'pending_confirmation'
                            ? 'bg-amber-900/50 text-amber-200'
                            : 'bg-red-900/40 text-red-300'
                        }`}
                      >
                        {isEn ? badge.en : badge.ar}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#E8E6E1]/75">
                      {isEn ? item.reasonEn : item.reasonAr}
                    </p>

                    {item.matchStatus !== 'invalid_file' && item.matchStatus !== 'duplicate_image' && (
                      <select
                        value={chosenId}
                        onChange={(e) =>
                          setSelectedTargets((prev) => ({ ...prev, [item.uploadId]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-white/15 bg-[#161920] px-2.5 py-1.5 text-xs"
                      >
                        <option value="">
                          {isEn ? 'Select Lawyer to Bind...' : 'اختر المحامي للربط...'}
                        </option>
                        {teamList.map((tm) => (
                          <option key={tm.id} value={tm.id}>
                            {isEn ? `${tm.full_name_en || tm.full_name} (${tm.full_name})` : tm.full_name}
                          </option>
                        ))}
                      </select>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!canConfirm}
                        onClick={() => void handleConfirmPhoto(item)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#B89A62] px-3 py-1.5 text-[11px] font-bold text-[#111318] disabled:opacity-40 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{isEn ? 'Confirm & Bind Portrait' : 'تأكيد وربط الصورة'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDiscardPhoto(item.uploadId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-400/30 px-3 py-1.5 text-[11px] text-red-300 hover:bg-red-950/30 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>{isEn ? 'Discard' : 'استبعاد'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add/Edit Form + Team Roster List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {editingMember ? (
          <form onSubmit={handleSaveEdit} className="lg:col-span-5 rounded-xl border border-[#B89A62]/40 bg-[#161920] p-5 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#B89A62]">
                {isEn ? `Edit Lawyer: ${editingMember.full_name_en || editingMember.full_name}` : `تعديل: ${editingMember.full_name}`}
              </h2>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="text-xs text-[#E8E6E1]/70 hover:text-white cursor-pointer"
              >
                {isEn ? 'Cancel' : 'إلغاء'}
              </button>
            </div>
            <input
              required
              placeholder={isEn ? 'Full Name (AR) *' : 'الاسم بالعربية *'}
              value={editingMember.full_name}
              onChange={(e) => setEditingMember({ ...editingMember, full_name: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <input
              dir="ltr"
              placeholder={isEn ? 'Full Name (EN)' : 'الاسم بالإنجليزية'}
              value={editingMember.full_name_en || ''}
              onChange={(e) => setEditingMember({ ...editingMember, full_name_en: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <input
              required
              placeholder={isEn ? 'Job Title (AR) *' : 'المسمى الوظيفي بالعربية *'}
              value={editingMember.job_title}
              onChange={(e) => setEditingMember({ ...editingMember, job_title: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <input
              dir="ltr"
              placeholder={isEn ? 'Job Title (EN)' : 'المسمى الوظيفي بالإنجليزية'}
              value={editingMember.job_title_en || ''}
              onChange={(e) => setEditingMember({ ...editingMember, job_title_en: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <input
              placeholder={isEn ? 'Qualifications (AR)' : 'المؤهلات (مفصولة بفاصلة ،)'}
              value={editingMember.qualificationsText}
              onChange={(e) => setEditingMember({ ...editingMember, qualificationsText: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <input
              dir="ltr"
              placeholder={isEn ? 'Qualifications (EN, comma-separated)' : 'المؤهلات بالإنجليزية (مفصولة بفاصلة ,)'}
              value={editingMember.qualificationsEnText}
              onChange={(e) => setEditingMember({ ...editingMember, qualificationsEnText: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <label className="flex items-center gap-2 rounded-lg border border-amber-400/25 bg-amber-950/20 px-3 py-2 text-xs text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={editingMember.specialization_pending}
                onChange={(e) =>
                  setEditingMember({ ...editingMember, specialization_pending: e.target.checked })
                }
              />
              <span>
                {isEn
                  ? 'Specialization Pending Management Assignment (locks public specialization)'
                  : 'التخصص قيد التحديد من الإدارة (يُخفي التخصصات لحين اعتمادها)'}
              </span>
            </label>
            <input
              placeholder={isEn ? 'Specializations (AR)' : 'التخصصات بالعربية (مفصولة بفاصلة ،)'}
              value={editingMember.specializationsText}
              onChange={(e) => setEditingMember({ ...editingMember, specializationsText: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <input
              dir="ltr"
              placeholder={isEn ? 'Specializations (EN, comma-separated)' : 'التخصصات بالإنجليزية (مفصولة بفاصلة ,)'}
              value={editingMember.specializationsEnText}
              onChange={(e) => setEditingMember({ ...editingMember, specializationsEnText: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <input
              dir="ltr"
              placeholder={isEn ? 'Portrait Photo URL' : 'رابط الصورة'}
              value={editingMember.photo_url || ''}
              onChange={(e) => setEditingMember({ ...editingMember, photo_url: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              placeholder={isEn ? 'Bio (AR)' : 'السيرة المهنية بالعربية'}
              value={editingMember.bio || ''}
              onChange={(e) => setEditingMember({ ...editingMember, bio: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
            />
            <textarea
              rows={3}
              dir="ltr"
              placeholder={isEn ? 'Bio (EN)' : 'السيرة المهنية بالإنجليزية'}
              value={editingMember.bio_en || ''}
              onChange={(e) => setEditingMember({ ...editingMember, bio_en: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
            />
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={editingMember.is_published}
                onChange={(e) => setEditingMember({ ...editingMember, is_published: e.target.checked })}
              />
              <span>{isEn ? 'Published on Public Team Page' : 'ظاهر في صفحة الفريق العامة'}</span>
            </label>
            <button type="submit" className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer">
              {isEn ? 'Save Lawyer Profile' : 'حفظ التعديلات'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleCreateMember} className="lg:col-span-5 rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3 h-fit">
            <h2 className="font-display text-base font-bold text-[#B89A62] flex items-center gap-2">
              <Plus className="h-4 w-4" />
              <span>{isEn ? 'Add Team Member' : 'إضافة عضو فريق جديد'}</span>
            </h2>
            <input
              required
              placeholder={isEn ? 'Full Name (AR) *' : 'الاسم الكامل بالعربية *'}
              value={newMember.full_name}
              onChange={(e) => setNewMember({ ...newMember, full_name: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <input
              dir="ltr"
              placeholder={isEn ? 'Full Name (EN)' : 'الاسم الكامل بالإنجليزية'}
              value={newMember.full_name_en}
              onChange={(e) => setNewMember({ ...newMember, full_name_en: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <input
              required
              placeholder={isEn ? 'Job Title (AR) *' : 'المسمى الوظيفي *'}
              value={newMember.job_title}
              onChange={(e) => setNewMember({ ...newMember, job_title: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <input
              dir="ltr"
              placeholder={isEn ? 'Job Title (EN)' : 'المسمى الوظيفي بالإنجليزية'}
              value={newMember.job_title_en}
              onChange={(e) => setNewMember({ ...newMember, job_title_en: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <input
              placeholder={isEn ? 'Academic Qualifications (comma-separated)' : 'المؤهلات (مفصولة بفاصلة ،)'}
              value={newMember.qualificationsText}
              onChange={(e) => setNewMember({ ...newMember, qualificationsText: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <input
              placeholder={isEn ? 'Specializations (comma-separated)' : 'التخصصات (مفصولة بفاصلة ،)'}
              value={newMember.specializationsText}
              onChange={(e) => setNewMember({ ...newMember, specializationsText: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={newMember.specialization_pending}
                onChange={(e) =>
                  setNewMember({ ...newMember, specialization_pending: e.target.checked })
                }
              />
              <span>
                {isEn
                  ? 'Mark specialization as pending management assignment'
                  : 'تعيين التخصص كـ «يُحدد لاحقاً من الإدارة»'}
              </span>
            </label>
            <input
              dir="ltr"
              placeholder={isEn ? 'Photo URL (or upload via Staged Portrait Uploader)' : 'رابط الصورة (أو استخدم أداة رفع الصور أعلاه)'}
              value={newMember.photo_url}
              onChange={(e) => setNewMember({ ...newMember, photo_url: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              placeholder={isEn ? 'Professional Biography (AR)' : 'السيرة المهنية'}
              value={newMember.bio}
              onChange={(e) => setNewMember({ ...newMember, bio: e.target.value })}
              className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
            />
            <button type="submit" className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer">
              {isEn ? 'Add Team Member' : 'إضافة العضو'}
            </button>
          </form>
        )}

        <div className="lg:col-span-7 space-y-3">
          {teamList.map((tm, idx) => {
            const tStatus = (tm.translation_status || 'not_created') as TranslationStatus;
            return (
              <div
                key={tm.id}
                className="rounded-xl border border-white/10 bg-[#161920] p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-14 w-12 rounded-lg overflow-hidden border border-white/10 bg-[#111318] shrink-0 flex items-center justify-center">
                    {tm.photo_url ? (
                      <img
                        src={tm.photo_url}
                        alt={tm.full_name}
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <UserCheck className="h-5 w-5 text-[#B89A62]/50" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-sm font-bold truncate">
                        {isEn ? tm.full_name_en || tm.full_name : tm.full_name}
                      </h3>
                      {tm.is_director === 1 && (
                        <span className="rounded bg-[#B89A62]/20 px-2 py-0.5 text-[10px] font-bold text-[#B89A62]">
                          {isEn ? 'Director' : 'المدير'}
                        </span>
                      )}
                      {tm.specialization_pending === 1 && (
                        <span className="rounded bg-amber-900/40 px-2 py-0.5 text-[10px] text-amber-200">
                          {isEn ? 'Spec Pending' : 'التخصص قيد التحديد'}
                        </span>
                      )}
                      <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-[#E8E6E1]/80">
                        EN: {isEn ? TRANSLATION_STATUS_LABELS[tStatus]?.en : TRANSLATION_STATUS_LABELS[tStatus]?.ar}
                      </span>
                    </div>
                    <p className="text-xs text-[#B89A62]">
                      {isEn ? tm.job_title_en || tm.job_title : tm.job_title}
                    </p>
                    <p className="text-[11px] text-[#E8E6E1]/70">
                      {tm.specialization_pending === 1
                        ? isEn
                          ? 'Specialization pending management assignment'
                          : 'التخصص يُحدد لاحقاً من الإدارة'
                        : (isEn && tm.specializations_en?.length
                            ? tm.specializations_en
                            : tm.specializations || []
                          ).join(' · ') || '—'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Move up"
                    disabled={idx === 0}
                    onClick={() => void handleReorder(idx, -1)}
                    className="rounded border border-white/15 p-1.5 disabled:opacity-30 hover:border-[#B89A62] cursor-pointer"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    disabled={idx === teamList.length - 1}
                    onClick={() => void handleReorder(idx, 1)}
                    className="rounded border border-white/15 p-1.5 disabled:opacity-30 hover:border-[#B89A62] cursor-pointer"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditMember(tm)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs hover:border-[#B89A62] cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5 text-[#B89A62]" />
                    <span>{isEn ? 'Edit' : 'تعديل'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenTranslation(tm)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#B89A62]/40 px-2.5 py-1.5 text-xs text-[#B89A62] hover:bg-[#B89A62] hover:text-[#111318] cursor-pointer"
                  >
                    <Languages className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Translate EN' : 'ترجمة EN'}</span>
                  </button>
                  {!tm.is_director && (
                    <button
                      type="button"
                      aria-label={`Archive ${tm.full_name}`}
                      onClick={async () => {
                        await fetch(`/api/admin/team/${tm.id}`, {
                          method: 'DELETE',
                          headers: { Authorization: `Bearer ${authToken}` },
                        });
                        await onRefresh();
                      }}
                      className="text-red-400 p-2 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

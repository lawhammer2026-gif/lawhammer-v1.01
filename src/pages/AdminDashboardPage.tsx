import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  Briefcase,
  CalendarCheck,
  Check,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FileSignature,
  Globe,
  Image as ImageIcon,
  Languages,
  Layers,
  LogOut,
  MailCheck,
  Menu,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AdminGlossaryManager } from '../components/AdminGlossaryManager';
import { AdminTeamManager } from '../components/AdminTeamManager';
import { OfficialDocumentsCenter } from '../components/documents/OfficialDocumentsCenter';
import { TranslationStudioModal, type StudioEntityType } from '../components/TranslationStudioModal';
import { usePlatform } from '../context/PlatformContext';
import {
  APPLICANT_TYPE_LABELS,
  BOOKING_STATUS_LABELS,
  BOOKING_STATUS_LABELS_EN,
  CASE_CATEGORIES,
  CASE_CATEGORIES_EN_MAP,
  IRAQI_GOVERNORATES_EN_MAP,
  LAWSUIT_TYPE_EN_MAP,
  LEGAL_SPECIALTIES,
  LEGAL_SPECIALTIES_EN_MAP,
  PRIMARY_REQUEST_STATUSES,
  ROLE_LABELS,
  ROLE_LABELS_EN,
  TRANSLATION_STATUS_LABELS,
  URGENCY_LABELS,
  WORKFLOW_STATUS_LABELS,
  WORKFLOW_STATUS_LABELS_EN,
  type ApplicantType,
  type BookingStatus,
  type TranslationStatus,
  type UrgencyLevel,
} from '../lib/domain';
import type {
  Achievement,
  AdminBooking,
  GlossaryEntry,
  LegalCase,
  LibraryItem,
  TeamMember,
  TeamPhotoMatchItem,
} from '../types/platform';

const AdminSeoManager = lazy(() =>
  import('../components/AdminSeoManager').then((m) => ({ default: m.AdminSeoManager }))
);
const AdminSecurityManager = lazy(() =>
  import('../components/AdminSecurityManager').then((m) => ({ default: m.AdminSecurityManager }))
);

type AdminTab =
  | 'overview'
  | 'analytics'
  | 'bookings'
  | 'documents'
  | 'cms'
  | 'media'
  | 'services'
  | 'team'
  | 'editorial'
  | 'library'
  | 'cases'
  | 'glossary'
  | 'seo'
  | 'users'
  | 'security'
  | 'audit';

export const AdminDashboardPage: React.FC = () => {
  const { authToken, authUser, logout, navigate, refreshSiteData, siteData, locale, setLocale } = usePlatform();
  const isEn = locale === 'en';
  const [activeTab, setActiveTab] = useState<AdminTab>(
    authUser?.role === 'ACCOUNTANT' ? 'documents' : 'overview'
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [daysRange, setDaysRange] = useState(30);
  const [statusMsg, setStatusMsg] = useState('');

  // Server data states
  const [overview, setOverview] = useState<any>(null);
  const [requests, setRequests] = useState<{ bookings: AdminBooking[]; consultations: any[] }>({
    bookings: [],
    consultations: [],
  });
  const [cmsData, setCmsData] = useState<any>(null);
  const [mediaList, setMediaList] = useState<any[]>([]);
  const [servicesList, setServicesList] = useState<any[]>([]);
  const [teamList, setTeamList] = useState<TeamMember[]>([]);
  const [pendingPhotos, setPendingPhotos] = useState<TeamPhotoMatchItem[]>([]);
  const [glossaryList, setGlossaryList] = useState<GlossaryEntry[]>([]);
  const [libraryAdminList, setLibraryAdminList] = useState<LibraryItem[]>([]);
  const [casesAdminList, setCasesAdminList] = useState<LegalCase[]>([]);
  const [achievementsAdminList, setAchievementsAdminList] = useState<Achievement[]>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [editorialData, setEditorialData] = useState<{ articles: any[]; research: any[]; reports: any[] }>({
    articles: [],
    research: [],
    reports: [],
  });
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [emailLogs, setEmailLogs] = useState<any[]>([]);

  // Translation Studio Modal target
  const [studioTarget, setStudioTarget] = useState<{ entityType: StudioEntityType; entityRow: any } | null>(null);

  // Request Filters
  const [bookingSearch, setBookingSearch] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState<string>('all');
  const [bookingApplicantFilter, setBookingApplicantFilter] = useState<string>('all');
  const [bookingUrgencyFilter, setBookingUrgencyFilter] = useState<string>('all');
  const [bookingLawyerFilter, setBookingLawyerFilter] = useState<string>('all');
  const [bookingServiceFilter, setBookingServiceFilter] = useState<string>('all');

  // Selected Legal Request Detail Modal State
  const [selectedBooking, setSelectedBooking] = useState<AdminBooking | null>(null);
  const [detailStatus, setDetailStatus] = useState<BookingStatus>('new');
  const [detailLawyerId, setDetailLawyerId] = useState('');
  const [detailScheduledAt, setDetailScheduledAt] = useState('');
  const [detailNotes, setDetailNotes] = useState('');
  const [detailFollowUp, setDetailFollowUp] = useState('');

  // Editable Service State
  const [editingService, setEditingService] = useState<any | null>(null);

  // Forms state
  const [newService, setNewService] = useState({
    title_ar: '',
    short_description: '',
    detailed_description: '',
    legal_specialty: LEGAL_SPECIALTIES[0] as string,
    bulletsText: '',
    allowedLawsuitTypesText: '',
  });
  const [newUser, setNewUser] = useState({
    username: '',
    fullName: '',
    email: '',
    password: '',
    role: 'LAWYER',
    canPublishDirectly: false,
    teamMemberId: '',
  });
  const [newLibItem, setNewLibItem] = useState({
    title: '',
    description: '',
    document_type: 'قانون اتحادي',
    specialty: 'القانون المدني',
    source_info: 'مطرقة القانون',
    published_year: '2026',
    file_url: '',
    allow_download: true,
    category_id: '',
  });
  const [newCase, setNewCase] = useState({
    title: '',
    category: CASE_CATEGORIES[0] as string,
    short_description: '',
    legal_issue: '',
    legal_handling: '',
    published_outcome: '',
    is_anonymized_verified: false,
  });
  const [newAch, setNewAch] = useState({
    title: '',
    description: '',
    achievement_date: '',
  });

  const authHeaders = useCallback(
    () => ({
      Authorization: `Bearer ${authToken}`,
      'Content-Type': 'application/json',
    }),
    [authToken]
  );

  const loadAllAdminData = useCallback(async () => {
    if (!authToken || !authUser) return;
    const h = { Authorization: `Bearer ${authToken}` };

    const [
      ovRes,
      reqRes,
      cmsRes,
      medRes,
      srvRes,
      tmRes,
      photosRes,
      edRes,
      mailRes,
      glosRes,
      libRes,
      casRes,
      achRes,
    ] = await Promise.all([
      fetch(`/api/admin/overview?days=${daysRange}`, { headers: h }),
      fetch('/api/admin/requests', { headers: h }),
      fetch('/api/admin/cms', { headers: h }),
      fetch('/api/admin/media', { headers: h }),
      fetch('/api/admin/services', { headers: h }),
      fetch('/api/admin/team', { headers: h }),
      fetch('/api/admin/team/photos/pending', { headers: h }),
      fetch('/api/admin/editorial', { headers: h }),
      fetch('/api/admin/email-logs', { headers: h }),
      fetch('/api/admin/glossary', { headers: h }),
      fetch('/api/admin/library', { headers: h }),
      fetch('/api/admin/cases', { headers: h }),
      fetch('/api/admin/achievements', { headers: h }),
    ]);

    if (ovRes.ok) setOverview(await ovRes.json());
    if (reqRes.ok) {
      const reqData = await reqRes.json();
      setRequests(reqData);
      setSelectedBooking((prev) => {
        if (!prev) return null;
        return (reqData.bookings || []).find((b: AdminBooking) => b.id === prev.id) || prev;
      });
    }
    if (cmsRes.ok) setCmsData(await cmsRes.json());
    if (medRes.ok) setMediaList(await medRes.json());
    if (srvRes.ok) setServicesList(await srvRes.json());
    if (tmRes.ok) setTeamList(await tmRes.json());
    if (photosRes.ok) setPendingPhotos(await photosRes.json());
    if (edRes.ok) setEditorialData(await edRes.json());
    if (mailRes.ok) setEmailLogs(await mailRes.json());
    if (glosRes.ok) setGlossaryList(await glosRes.json());
    if (libRes.ok) setLibraryAdminList(await libRes.json());
    if (casRes.ok) setCasesAdminList(await casRes.json());
    if (achRes.ok) setAchievementsAdminList(await achRes.json());

    if (['SUPER_ADMIN', 'DIRECTOR'].includes(authUser.role)) {
      const [uRes, aRes] = await Promise.all([
        fetch('/api/admin/users', { headers: h }),
        fetch('/api/admin/audit-logs', { headers: h }),
      ]);
      if (uRes.ok) setUsersList(await uRes.json());
      if (aRes.ok) setAuditLogs(await aRes.json());
    }
  }, [authToken, authUser, daysRange]);

  useEffect(() => {
    if (!authToken || !authUser) {
      navigate('/team-login');
      return;
    }
    if (!['SUPER_ADMIN', 'DIRECTOR', 'ADMIN', 'ACCOUNTANT'].includes(authUser.role)) {
      navigate('/team-portal');
      return;
    }
    if (authUser.role === 'ACCOUNTANT') {
      setActiveTab('documents');
      return;
    }
    void loadAllAdminData();
  }, [authToken, authUser, navigate, loadAllAdminData]);

  const notify = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 4500);
  };

  const openBookingDetail = (b: AdminBooking) => {
    setSelectedBooking(b);
    setDetailStatus(b.status);
    setDetailLawyerId(b.assigned_lawyer_id || '');
    setDetailScheduledAt(b.scheduled_review_at || '');
    setDetailNotes(b.internal_notes || '');
    setDetailFollowUp('');
  };

  const handleSaveBookingDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking) return;
    const res = await fetch(`/api/admin/bookings/${selectedBooking.id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({
        status: detailStatus,
        assignedLawyerId: detailLawyerId,
        scheduledReviewAt: detailScheduledAt,
        internalNotes: detailNotes,
        followUpAction: detailFollowUp.trim() || undefined,
      }),
    });
    if (res.ok) {
      setDetailFollowUp('');
      setSelectedBooking(null);
      notify(isEn ? 'Request update and follow-up saved.' : 'تم حفظ تحديث الطلب وإضافة المتابعة بنجاح.');
      await loadAllAdminData();
    }
  };

  const handleUpdateBooking = async (
    id: string,
    payload: { status?: string; assignedLawyerId?: string; internalNotes?: string }
  ) => {
    const res = await fetch(`/api/admin/bookings/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      notify(isEn ? 'Request updated.' : 'تم تحديث حالة الطلب وحفظ التغييرات.');
      await loadAllAdminData();
    }
  };

  const handleUpdateConsultation = async (id: string, status: string, internalNotes?: string) => {
    const res = await fetch(`/api/admin/consultations/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ status, internalNotes }),
    });
    if (res.ok) {
      notify(isEn ? 'Consultation updated.' : 'تم تحديث طلب الاستشارة.');
      await loadAllAdminData();
    }
  };

  const exportBookingsCsv = () => {
    const headers = [
      'Reference',
      'ApplicantType',
      'Name',
      'Phone',
      'Governorate',
      'Service',
      'LawsuitType',
      'Urgency',
      'Status',
      'Date',
    ];
    const rows = requests.bookings.map((b) => [
      b.reference_code,
      isEn
        ? APPLICANT_TYPE_LABELS[b.applicant_type]?.titleEn || b.applicant_type
        : APPLICANT_TYPE_LABELS[b.applicant_type]?.title || b.applicant_type,
      b.full_name,
      b.phone,
      b.applicant_details?.governorate || '',
      b.service_title,
      b.lawsuit_type || '',
      isEn
        ? URGENCY_LABELS[b.urgency_level]?.labelEn || b.urgency_level
        : URGENCY_LABELS[b.urgency_level]?.label || b.urgency_level,
      isEn ? BOOKING_STATUS_LABELS_EN[b.status] || b.status : BOOKING_STATUS_LABELS[b.status] || b.status,
      b.created_at,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lawhammer-requests-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveSection = async (sec: any) => {
    const res = await fetch(`/api/admin/cms/sections/${sec.id}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(sec),
    });
    if (res.ok) {
      notify(isEn ? 'Section updated and published.' : 'تم حفظ القسم ونشره على الموقع مباشرة.');
      await Promise.all([loadAllAdminData(), refreshSiteData()]);
    }
  };

  const handleSaveIntroSettings = async () => {
    if (!cmsData?.settings?.intro) return;
    const res = await fetch('/api/admin/cms/settings/intro', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(cmsData.settings.intro),
    });
    if (res.ok) {
      notify(isEn ? 'Intro splash settings saved.' : 'تم حفظ إعدادات شاشة الترحيب (Intro Screen) بنجاح.');
      await Promise.all([loadAllAdminData(), refreshSiteData()]);
    }
  };

  const handleSaveBranding = async () => {
    if (!cmsData?.settings?.branding) return;
    const res = await fetch('/api/admin/cms/settings/branding', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(cmsData.settings.branding),
    });
    if (res.ok) {
      notify(isEn ? 'Branding and contact settings saved.' : 'تم حفظ إعدادات الهوية والتواصل.');
      await Promise.all([loadAllAdminData(), refreshSiteData()]);
    }
  };

  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !authToken) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', file.name);
    const res = await fetch('/api/admin/media/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
      body: fd,
    });
    const data = await res.json();
    if (res.ok) {
      notify(isEn ? `Uploaded: ${data.url}` : `تم رفع الملف بنجاح: ${data.url}`);
      await loadAllAdminData();
    } else {
      notify(data.error || (isEn ? 'Upload failed.' : 'فشل رفع الملف.'));
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/services', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        ...newService,
        bullet_points: newService.bulletsText.split('\n').map((s) => s.trim()).filter(Boolean),
        allowed_lawsuit_types: newService.allowedLawsuitTypesText.split('\n').map((s) => s.trim()).filter(Boolean),
      }),
    });
    if (res.ok) {
      setNewService({
        title_ar: '',
        short_description: '',
        detailed_description: '',
        legal_specialty: LEGAL_SPECIALTIES[0],
        bulletsText: '',
        allowedLawsuitTypesText: '',
      });
      notify(isEn ? 'Service created and published.' : 'تمت إضافة الخدمة القانونية ونشرها.');
      await Promise.all([loadAllAdminData(), refreshSiteData()]);
    }
  };

  const handleSaveServiceEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService) return;
    const res = await fetch(`/api/admin/services/${editingService.id}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({
        ...editingService,
        bullet_points: String(editingService.bulletsText || '')
          .split('\n')
          .map((x: string) => x.trim())
          .filter(Boolean),
        allowed_lawsuit_types: String(editingService.allowedLawsuitTypesText || '')
          .split('\n')
          .map((x: string) => x.trim())
          .filter(Boolean),
      }),
    });
    if (res.ok) {
      setEditingService(null);
      notify(isEn ? 'Service updated.' : 'تم تحديث الخدمة القانونية بنجاح.');
      await Promise.all([loadAllAdminData(), refreshSiteData()]);
    }
  };

  const handleToggleServicePublished = async (srv: any) => {
    const res = await fetch(`/api/admin/services/${srv.id}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({
        ...srv,
        is_published: srv.is_published ? 0 : 1,
      }),
    });
    if (res.ok) {
      notify(
        srv.is_published
          ? isEn
            ? 'Service unpublished.'
            : 'تم تعطيل الخدمة وإخفاؤها عن الموقع العام.'
          : isEn
          ? 'Service published.'
          : 'تم تفعيل ونشر الخدمة.'
      );
      await Promise.all([loadAllAdminData(), refreshSiteData()]);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(newUser),
    });
    const data = await res.json();
    if (res.ok) {
      setNewUser({
        username: '',
        fullName: '',
        email: '',
        password: '',
        role: 'LAWYER',
        canPublishDirectly: false,
        teamMemberId: '',
      });
      notify(isEn ? `Account ${data.username} created.` : `تم إنشاء حساب ${data.username} بنجاح.`);
      await loadAllAdminData();
    } else {
      notify(data.error || (isEn ? 'Account creation failed.' : 'تعذر إنشاء الحساب.'));
    }
  };

  const handleEditorialStatus = async (kind: string, id: string, workflow_status: string) => {
    const res = await fetch(`/api/admin/editorial/${kind}/${id}/status`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ workflow_status }),
    });
    if (res.ok) {
      notify(isEn ? 'Editorial status updated.' : 'تم تحديث حالة المراجعة والنشر.');
      await Promise.all([loadAllAdminData(), refreshSiteData()]);
    }
  };

  const handleCreateLibraryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/library', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(newLibItem),
    });
    if (res.ok) {
      setNewLibItem({ ...newLibItem, title: '', description: '', file_url: '' });
      notify(isEn ? 'Document added to library.' : 'تمت إضافة الوثيقة للمكتبة القانونية.');
      await Promise.all([loadAllAdminData(), refreshSiteData()]);
    }
  };

  const handleCreateCase = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/cases', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(newCase),
    });
    const data = await res.json();
    if (res.ok) {
      setNewCase({
        title: '',
        category: CASE_CATEGORIES[0],
        short_description: '',
        legal_issue: '',
        legal_handling: '',
        published_outcome: '',
        is_anonymized_verified: false,
      });
      notify(isEn ? 'Anonymized case added.' : 'تمت إضافة القضية المنزوعة الهوية.');
      await Promise.all([loadAllAdminData(), refreshSiteData()]);
    } else {
      notify(data.error || (isEn ? 'Failed to add case.' : 'تعذر إضافة القضية.'));
    }
  };

  const handleCreateAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/achievements', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(newAch),
    });
    if (res.ok) {
      setNewAch({ title: '', description: '', achievement_date: '' });
      notify(isEn ? 'Verified achievement published.' : 'تمت إضافة الإنجاز الموثق.');
      await Promise.all([loadAllAdminData(), refreshSiteData()]);
    }
  };

  if (!authUser) return null;

  const statusMap = isEn ? BOOKING_STATUS_LABELS_EN : BOOKING_STATUS_LABELS;
  const workflowMap = isEn ? WORKFLOW_STATUS_LABELS_EN : WORKFLOW_STATUS_LABELS;
  const roleLabel = isEn ? ROLE_LABELS_EN[authUser.role] : ROLE_LABELS[authUser.role];
  const canApproveTranslation = ['SUPER_ADMIN', 'DIRECTOR', 'ADMIN'].includes(authUser.role);

  const navItems: Array<{ id: AdminTab; label: string; labelEn: string; icon: any; superOrDirector?: boolean; allowAccountant?: boolean }> = [
    { id: 'overview', label: 'الرئيسية التنفيذية', labelEn: 'Executive Overview', icon: Activity },
    { id: 'analytics', label: 'تحليلات الزوار', labelEn: 'Visitor Analytics', icon: BarChart3 },
    { id: 'bookings', label: 'طلبات الخدمات القانونية', labelEn: 'Legal Service Requests', icon: CalendarCheck },
    { id: 'documents', label: 'المستندات الرسمية', labelEn: 'Official Documents', icon: FileSignature, allowAccountant: true },
    { id: 'cms', label: 'إدارة المحتوى (CMS)', labelEn: 'Content & Settings (CMS)', icon: Layers },
    { id: 'media', label: 'مكتبة الوسائط والفيديو', labelEn: 'Media & Video Library', icon: ImageIcon },
    { id: 'services', label: 'الخدمات القانونية', labelEn: 'Legal Services', icon: Briefcase },
    { id: 'team', label: 'فريق العمل', labelEn: 'Legal Team & Portraits', icon: Users },
    { id: 'editorial', label: 'اعتماد المقالات والأبحاث', labelEn: 'Editorial & Research', icon: FileCheck2 },
    { id: 'library', label: 'المكتبة القانونية', labelEn: 'Digital Legal Library', icon: BookOpen },
    { id: 'cases', label: 'القضايا والإنجازات', labelEn: 'Cases & Achievements', icon: Award },
    { id: 'glossary', label: 'القاموس القانوني (AR/EN)', labelEn: 'Legal Terminology Glossary', icon: BookMarked },
    { id: 'seo', label: 'إعدادات SEO', labelEn: 'SEO Settings', icon: Search, superOrDirector: true },
    { id: 'users', label: 'المستخدمون والصلاحيات', labelEn: 'Users & RBAC', icon: UserCheck, superOrDirector: true },
    { id: 'security', label: 'الأمان والمصادقة', labelEn: 'Security & Authentication', icon: ShieldAlert, superOrDirector: true },
    { id: 'audit', label: 'سجل التدقيق الأمني', labelEn: 'Security Audit Log', icon: ShieldAlert, superOrDirector: true },
  ];

  const renderTranslationBadge = (tStatusRaw?: string, enPub?: number) => {
    const tStatus = (tStatusRaw || 'not_created') as TranslationStatus;
    const labelMeta = TRANSLATION_STATUS_LABELS[tStatus] || TRANSLATION_STATUS_LABELS.not_created;
    return (
      <span
        className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
          enPub
            ? 'bg-emerald-900/50 text-emerald-300'
            : tStatus === 'needs_update'
            ? 'bg-amber-900/50 text-amber-200'
            : 'bg-white/10 text-[#E8E6E1]/75'
        }`}
      >
        EN: {isEn ? labelMeta.en : labelMeta.ar}
      </span>
    );
  };

  const filteredBookings = requests.bookings.filter((b) => {
    const matchStatus = bookingStatusFilter === 'all' || b.status === bookingStatusFilter;
    const matchApplicant = bookingApplicantFilter === 'all' || b.applicant_type === bookingApplicantFilter;
    const matchUrgency = bookingUrgencyFilter === 'all' || b.urgency_level === bookingUrgencyFilter;
    const matchLawyer = bookingLawyerFilter === 'all' || (b.assigned_lawyer_id || 'unassigned') === bookingLawyerFilter;
    const matchService = bookingServiceFilter === 'all' || b.service_title === bookingServiceFilter;
    const q = bookingSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      b.full_name.toLowerCase().includes(q) ||
      b.phone.toLowerCase().includes(q) ||
      b.reference_code.toLowerCase().includes(q) ||
      (b.summary || '').toLowerCase().includes(q);
    return matchStatus && matchApplicant && matchUrgency && matchLawyer && matchService && matchQ;
  });

  const PIE_COLORS = ['#B89A62', '#3B82F6', '#10B981', '#8B5CF6'];

  return (
    <div className="min-h-dvh flex bg-[#0E1015] text-[#F7F5F0]">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 z-50 w-64 bg-[#111318] flex flex-col transition-transform lg:static lg:translate-x-0 ${
          isEn
            ? `left-0 border-r border-white/10 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`
            : `right-0 border-l border-white/10 ${sidebarOpen ? 'translate-x-0' : 'translate-x-full'}`
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <img src="/assets/law_hammer_emblem_transparent.png" alt="LAW HAMMER" className="h-8 w-8 object-contain" />
            <div>
              <p className="font-display text-sm font-bold text-[#F7F5F0]">
                {isEn ? 'LAW HAMMER ERP' : 'مطرقة القانون ERP'}
              </p>
              <p className="text-[11px] text-[#B89A62]">{roleLabel}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label={isEn ? 'Close menu' : 'إغلاق القائمة'}
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems
            .filter((item) => {
              if (authUser.role === 'ACCOUNTANT') return Boolean(item.allowAccountant);
              return !item.superOrDirector || ['SUPER_ADMIN', 'DIRECTOR'].includes(authUser.role);
            })
            .map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors min-h-[42px] cursor-pointer ${
                    active ? 'bg-[#B89A62] text-[#111318] font-bold' : 'text-[#E8E6E1]/85 hover:bg-white/5'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{isEn ? item.labelEn : item.label}</span>
                </button>
              );
            })}
        </nav>

        <div className="border-t border-white/10 p-4 space-y-2">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full rounded-lg border border-white/15 py-2 text-xs font-medium hover:bg-white/5 cursor-pointer"
          >
            {isEn ? 'Preview Public Website' : 'معاينة الموقع العام'}
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-950/60 border border-red-400/20 py-2 text-xs font-medium text-red-200 hover:bg-red-900/50 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{isEn ? 'Sign Out' : 'تسجيل الخروج'}</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#111318]/95 px-6 py-3.5 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label={isEn ? 'Open menu' : 'فتح القائمة'}
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-xs md:text-sm font-medium text-[#E8E6E1]">
              <span className="text-[#B89A62]">{isEn ? 'Management Console' : 'لوحة التحكم'}</span>
              <span className="mx-2 text-white/30">/</span>
              <span>
                {isEn
                  ? navItems.find((i) => i.id === activeTab)?.labelEn
                  : navItems.find((i) => i.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setLocale(isEn ? 'ar' : 'en')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#B89A62]/40 px-3 py-1.5 text-xs text-[#B89A62] hover:bg-white/5 cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{isEn ? 'العربية' : 'EN'}</span>
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-[#E8E6E1]/80">
              <Bell className="h-4 w-4 text-[#B89A62]" />
              <span className="font-mono-num">
                {overview?.notifications?.length || 0} {isEn ? 'alerts' : 'إشعار'}
              </span>
            </div>
            <span className="text-xs font-semibold text-[#B89A62]">{authUser.username}</span>
          </div>
        </header>

        {statusMsg && (
          <div className="mx-6 mt-4 rounded-xl border border-[#B89A62]/40 bg-[#181B22] px-4 py-3 text-xs text-[#B89A62]">
            {statusMsg}
          </div>
        )}

        <main className="flex-1 p-5 md:p-8 space-y-6 overflow-x-hidden">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && overview && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {[
                  { label: isEn ? 'Total Visitors' : 'إجمالي الزوار', val: overview.kpis.totalVisitors },
                  { label: isEn ? 'Visitors Today' : 'زوار اليوم', val: overview.kpis.visitorsToday },
                  { label: isEn ? 'Live Now' : 'المتواجدون حالياً', val: overview.kpis.liveVisitors },
                  { label: isEn ? 'Consultations' : 'طلبات الاستشارة', val: overview.kpis.consultationsCount },
                  { label: isEn ? 'Service Requests' : 'حجوزات الخدمات', val: overview.kpis.bookingsCount },
                  { label: isEn ? 'New Requests' : 'الطلبات الجديدة', val: overview.kpis.newRequests },
                  { label: isEn ? 'Active Matters' : 'قيد المعالجة', val: overview.kpis.activeRequests },
                  { label: isEn ? 'This Week' : 'الزوار هذا الأسبوع', val: overview.kpis.visitorsWeek },
                  { label: isEn ? 'This Month' : 'الزوار هذا الشهر', val: overview.kpis.visitorsMonth },
                  { label: isEn ? 'Published Articles' : 'المقالات المنشورة', val: overview.kpis.publishedArticles },
                  { label: isEn ? 'Team Members' : 'أعضاء الفريق', val: overview.kpis.teamCount },
                  { label: isEn ? 'Library Visits' : 'زيارات المكتبة', val: overview.kpis.libraryVisits },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-xl border border-white/10 bg-[#161920] p-4 space-y-1">
                    <p className="text-[11px] text-[#E8E6E1]/70">{kpi.label}</p>
                    <p className="font-mono-num text-2xl font-bold text-[#B89A62]">{kpi.val}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8 rounded-xl border border-white/10 bg-[#161920] p-5 space-y-4">
                  <h2 className="font-display text-sm font-bold text-[#F7F5F0]">
                    {isEn ? 'Daily Platform Traffic' : 'حركة الزيارات اليومية'}
                  </h2>
                  <div className="h-64 w-full" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={overview.charts.dailySeries}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                        <XAxis dataKey="day" stroke="#9ca3af" fontSize={11} />
                        <YAxis stroke="#9ca3af" fontSize={11} />
                        <Tooltip contentStyle={{ background: '#111318', borderColor: '#B89A62' }} />
                        <Area type="monotone" dataKey="views" stroke="#B89A62" fill="#B89A62" fillOpacity={0.2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-4 rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3">
                  <h2 className="font-display text-sm font-bold text-[#B89A62]">
                    {isEn ? 'Recent Notifications' : 'أحدث الإشعارات'}
                  </h2>
                  <div className="space-y-2.5 max-h-64 overflow-y-auto">
                    {overview.notifications.map((n: any) => (
                      <div key={n.id} className="rounded-lg border border-white/5 bg-[#111318] p-3 text-xs space-y-1">
                        <p className="font-semibold text-[#F7F5F0]">{n.title}</p>
                        <p className="text-[#E8E6E1]/75">{n.message}</p>
                      </div>
                    ))}
                    {overview.notifications.length === 0 && (
                      <p className="text-xs text-[#E8E6E1]/60">
                        {isEn ? 'No new notifications.' : 'لا توجد إشعارات جديدة.'}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: VISITOR ANALYTICS */}
          {activeTab === 'analytics' && overview && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-lg font-bold">
                  {isEn ? 'Visitor Analytics, Geography & Devices' : 'تحليلات الزوار والسلوك الجغرافي والأجهزة'}
                </h2>
                <div className="flex gap-2">
                  {[7, 30, 90].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDaysRange(d)}
                      className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                        daysRange === d ? 'bg-[#B89A62] text-[#111318]' : 'bg-[#161920] border border-white/10'
                      }`}
                    >
                      {isEn ? `Last ${d} Days` : `آخر ${d} يوم`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-4">
                  <h3 className="text-sm font-bold text-[#B89A62]">
                    {isEn ? 'Most Viewed Services' : 'أكثر الخدمات مشاهدة'}
                  </h3>
                  <div className="h-56" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={overview.charts.topServices}>
                        <XAxis dataKey="slug" stroke="#9ca3af" fontSize={10} />
                        <YAxis stroke="#9ca3af" fontSize={11} />
                        <Tooltip contentStyle={{ background: '#111318', borderColor: '#B89A62' }} />
                        <Bar dataKey="view_count" fill="#B89A62" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-4">
                  <h3 className="text-sm font-bold text-[#B89A62]">
                    {isEn ? 'Device Breakdown' : 'توزيع الأجهزة'}
                  </h3>
                  <div className="h-56" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={overview.charts.devices} dataKey="count" nameKey="name" outerRadius={75} label>
                          {overview.charts.devices.map((_: any, i: number) => (
                            <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ background: '#111318', borderColor: '#B89A62' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#B89A62]">
                    {isEn ? 'Approximate Geographic Distribution' : 'التوزيع الجغرافي التقريبي'}
                  </h3>
                  <div className="space-y-2 text-xs">
                    {overview.charts.geo.map((g: any, i: number) => (
                      <div key={i} className="flex justify-between border-b border-white/5 pb-1.5">
                        <span>{g.country} · {g.region}</span>
                        <span className="font-mono-num text-[#B89A62]">{g.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-2.5">
                  <h3 className="text-sm font-bold text-[#B89A62]">{isEn ? 'Top Pages' : 'أكثر الصفحات زيارة'}</h3>
                  {overview.charts.topPages.map((p: any, i: number) => (
                    <div key={i} className="flex justify-between text-xs border-b border-white/5 pb-1.5">
                      <span dir="ltr" className="truncate">{p.page_path}</span>
                      <span className="font-mono-num text-[#B89A62]">{p.views}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-2.5">
                  <h3 className="text-sm font-bold text-[#B89A62]">{isEn ? 'Interactions & Clicks' : 'تحليل النقرات والأحداث'}</h3>
                  {overview.charts.clicks.map((c: any, i: number) => (
                    <div key={i} className="flex justify-between text-xs border-b border-white/5 pb-1.5">
                      <span className="truncate">{c.target_label || c.event_type}</span>
                      <span className="font-mono-num text-[#B89A62]">{c.count}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-2.5">
                  <h3 className="text-sm font-bold text-[#B89A62]">{isEn ? 'Operating Systems' : 'أنظمة التشغيل والمتصفحات'}</h3>
                  {overview.charts.osBreakdown.map((o: any, i: number) => (
                    <div key={i} className="flex justify-between text-xs border-b border-white/5 pb-1.5">
                      <span>{o.name}</span>
                      <span className="font-mono-num text-[#B89A62]">{o.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LEGAL REQUESTS & CONSULTATIONS */}
          {activeTab === 'bookings' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-white/10 bg-[#161920] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <input
                    placeholder={
                      isEn
                        ? 'Search by name, phone, reference code, or description...'
                        : 'ابحث بالاسم، الهاتف، الرقم المرجعي، أو الوصف...'
                    }
                    value={bookingSearch}
                    onChange={(e) => setBookingSearch(e.target.value)}
                    className="flex-1 min-w-[220px] rounded-lg border border-white/15 bg-[#111318] px-4 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={exportBookingsCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#B89A62] px-4 py-2 text-xs font-bold text-[#111318] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isEn ? 'Export CSV' : 'تصدير CSV'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  <select
                    aria-label={isEn ? 'Filter by status' : 'تصفية حسب الحالة'}
                    value={bookingStatusFilter}
                    onChange={(e) => setBookingStatusFilter(e.target.value)}
                    className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  >
                    <option value="all">{isEn ? 'All Statuses' : 'جميع الحالات'}</option>
                    {PRIMARY_REQUEST_STATUSES.map((k) => (
                      <option key={k} value={k}>{statusMap[k]}</option>
                    ))}
                  </select>
                  <select
                    aria-label={isEn ? 'Filter by applicant type' : 'تصفية حسب صفة مقدم الطلب'}
                    value={bookingApplicantFilter}
                    onChange={(e) => setBookingApplicantFilter(e.target.value)}
                    className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  >
                    <option value="all">{isEn ? 'All Applicant Types' : 'كل الفئات'}</option>
                    {Object.entries(APPLICANT_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{isEn ? v.titleEn : v.title}</option>
                    ))}
                  </select>
                  <select
                    aria-label={isEn ? 'Filter by urgency' : 'تصفية حسب الاستعجال'}
                    value={bookingUrgencyFilter}
                    onChange={(e) => setBookingUrgencyFilter(e.target.value)}
                    className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  >
                    <option value="all">{isEn ? 'All Urgency Levels' : 'كل مستويات الاستعجال'}</option>
                    {Object.entries(URGENCY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{isEn ? v.labelEn : v.label}</option>
                    ))}
                  </select>
                  <select
                    aria-label={isEn ? 'Filter by service' : 'تصفية حسب الخدمة'}
                    value={bookingServiceFilter}
                    onChange={(e) => setBookingServiceFilter(e.target.value)}
                    className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  >
                    <option value="all">{isEn ? 'All Services' : 'كل الخدمات'}</option>
                    {servicesList.map((srv) => (
                      <option key={srv.id} value={srv.title_ar}>
                        {isEn && srv.title_en ? srv.title_en : srv.title_ar}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={isEn ? 'Filter by assigned lawyer' : 'تصفية حسب المحامي المكلف'}
                    value={bookingLawyerFilter}
                    onChange={(e) => setBookingLawyerFilter(e.target.value)}
                    className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  >
                    <option value="all">{isEn ? 'All Lawyers' : 'كل المحامين'}</option>
                    <option value="unassigned">{isEn ? 'Unassigned' : 'غير مسند لمحامٍ'}</option>
                    {teamList.map((tm) => (
                      <option key={tm.id} value={tm.id}>
                        {isEn ? tm.full_name_en || tm.full_name : tm.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#B89A62]">
                  {isEn ? `Legal Service Requests (${filteredBookings.length})` : `طلبات الخدمات القانونية (${filteredBookings.length})`}
                </h3>
                {filteredBookings.map((b) => {
                  const isUrgent = b.urgency_level === 'urgent' || b.urgency_level === 'very_urgent';
                  const govDisplay = b.applicant_details?.governorate
                    ? isEn
                      ? IRAQI_GOVERNORATES_EN_MAP[b.applicant_details.governorate] || b.applicant_details.governorate
                      : b.applicant_details.governorate
                    : '';
                  return (
                    <div key={b.id} className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2.5 text-xs">
                          <span className="font-mono-num font-bold text-[#B89A62]">{b.reference_code}</span>
                          <span className="rounded bg-white/10 px-2 py-0.5 text-[11px]">
                            {isEn
                              ? APPLICANT_TYPE_LABELS[b.applicant_type as ApplicantType]?.titleEn || b.applicant_type
                              : APPLICANT_TYPE_LABELS[b.applicant_type as ApplicantType]?.title || b.applicant_type}
                          </span>
                          <span className="font-bold text-sm text-[#F7F5F0]">{b.full_name}</span>
                          <span dir="ltr" className="font-mono-num text-[#E8E6E1]/80">{b.phone}</span>
                          {govDisplay && <span className="text-[#E8E6E1]/65">· {govDisplay}</span>}
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          {isUrgent && (
                            <span className="rounded bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                              {isEn
                                ? URGENCY_LABELS[b.urgency_level as UrgencyLevel]?.labelEn
                                : URGENCY_LABELS[b.urgency_level as UrgencyLevel]?.label}
                            </span>
                          )}
                          <span className="text-[#B89A62] font-semibold">
                            {b.service_title}{' '}
                            {b.lawsuit_type
                              ? `— ${isEn ? LAWSUIT_TYPE_EN_MAP[b.lawsuit_type] || b.lawsuit_type : b.lawsuit_type}`
                              : ''}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs text-[#E8E6E1]/85 leading-relaxed line-clamp-2">{b.summary}</p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                        <select
                          aria-label={`Status ${b.reference_code}`}
                          value={b.status}
                          onChange={(e) => void handleUpdateBooking(b.id, { status: e.target.value as BookingStatus })}
                          className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                        >
                          {PRIMARY_REQUEST_STATUSES.map((k) => (
                            <option key={k} value={k}>{statusMap[k]}</option>
                          ))}
                        </select>
                        <select
                          aria-label={`Assign ${b.reference_code}`}
                          value={b.assigned_lawyer_id || ''}
                          onChange={(e) => void handleUpdateBooking(b.id, { assignedLawyerId: e.target.value })}
                          className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                        >
                          <option value="">{isEn ? 'Assign Counsel...' : 'تعيين محامٍ مسؤول...'}</option>
                          {teamList.map((tm) => (
                            <option key={tm.id} value={tm.id}>
                              {isEn ? tm.full_name_en || tm.full_name : tm.full_name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => openBookingDetail(b)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#B89A62]/50 bg-[#111318] px-3 py-2 text-xs font-semibold text-[#B89A62] hover:bg-[#B89A62] hover:text-[#111318] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>
                            {isEn
                              ? `Details & Files (${b.attachments?.length || 0})`
                              : `التفاصيل والمتابعة (${b.attachments?.length || 0} مرفق)`}
                          </span>
                        </button>
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {b.attachments?.slice(0, 2).map((att) => (
                            <a
                              key={att.id}
                              href={att.downloadUrl}
                              className="inline-flex items-center gap-1 rounded border border-white/15 px-2.5 py-1 text-[11px] text-[#E8E6E1] hover:border-[#B89A62]"
                            >
                              <Download className="h-3 w-3 text-[#B89A62]" />
                              <span className="truncate max-w-[110px]">{att.original_name}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {filteredBookings.length === 0 && (
                  <div className="rounded-xl border border-white/10 bg-[#161920] p-8 text-center text-xs text-[#E8E6E1]/70">
                    {isEn ? 'No matching legal requests.' : 'لا توجد طلبات مطابقة لعوامل البحث أو التصفية الحالية.'}
                  </div>
                )}
              </div>

              {/* Consultations Section */}
              <div className="space-y-3 pt-4">
                <h3 className="text-sm font-bold text-[#B89A62]">
                  {isEn ? `Quick Consultations (${requests.consultations.length})` : `طلبات الاستشارة السريعة (${requests.consultations.length})`}
                </h3>
                {requests.consultations.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-white/10 bg-[#161920] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono-num text-[#B89A62]">{c.reference_code}</span>
                        <span className="font-bold">{c.full_name}</span>
                        <span dir="ltr" className="font-mono-num text-[#E8E6E1]/70">{c.phone}</span>
                      </div>
                      <p className="text-xs text-[#E8E6E1]/90">{c.subject} — {c.summary}</p>
                    </div>
                    <select
                      value={c.status}
                      onChange={(e) => void handleUpdateConsultation(c.id, e.target.value)}
                      className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs shrink-0"
                    >
                      {PRIMARY_REQUEST_STATUSES.map((k) => (
                        <option key={k} value={k}>{statusMap[k]}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              {/* Email Delivery Logs */}
              <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#B89A62]">
                  <MailCheck className="h-4 w-4" />
                  <span>
                    {isEn ? `Outbound Email Notification Logs (${emailLogs.length})` : `سجل إشعارات البريد الإلكتروني الصادرة (${emailLogs.length})`}
                  </span>
                </div>
                {emailLogs.length === 0 ? (
                  <p className="text-xs text-[#E8E6E1]/65">
                    {isEn ? 'No email dispatches recorded yet.' : 'لم يتم تسجيل إرسالات بريدية بعد.'}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {emailLogs.slice(0, 20).map((log) => (
                      <div key={log.id} className="rounded-lg border border-white/5 bg-[#111318] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="space-y-0.5">
                          <p className="font-semibold text-[#F7F5F0]">{log.subject}</p>
                          <p className="text-[11px] text-[#E8E6E1]/70">
                            {isEn ? 'To:' : 'إلى:'} <span dir="ltr" className="font-mono-num">{log.recipient_email}</span> · {log.related_entity_type}
                          </p>
                        </div>
                        <div className="text-end">
                          <span className={`font-mono-num text-[11px] font-bold ${log.delivery_status === 'sent' ? 'text-emerald-400' : log.delivery_status === 'failed' ? 'text-red-400' : 'text-amber-300'}`}>
                            {log.delivery_status}
                          </span>
                          <p className="font-mono-num text-[10px] text-[#E8E6E1]/55">{log.created_at?.slice(0, 16)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Request Detail Modal */}
              {selectedBooking && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={isEn ? 'Request Details' : 'تفاصيل طلب الخدمة القانونية'}
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
                >
                  <div className="w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-2xl border border-[#B89A62]/40 bg-[#161920] overflow-hidden shadow-2xl">
                    <div className="flex items-center justify-between bg-[#111318] px-6 py-4 border-b border-white/10">
                      <div>
                        <span className="font-mono-num text-xs font-bold text-[#B89A62]">{selectedBooking.reference_code}</span>
                        <h3 className="font-display text-base font-bold text-[#F7F5F0]">{selectedBooking.full_name}</h3>
                      </div>
                      <button
                        type="button"
                        aria-label={isEn ? 'Close' : 'إغلاق التفاصيل'}
                        onClick={() => setSelectedBooking(null)}
                        className="rounded-lg p-2 hover:bg-white/10 cursor-pointer"
                      >
                        <X className="h-5 w-5" />
                      </button>
                    </div>

                    <form onSubmit={handleSaveBookingDetail} className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="rounded-xl bg-[#111318] p-4 space-y-1.5 border border-white/5">
                          <h4 className="font-bold text-[#B89A62] mb-2">{isEn ? 'Applicant Details' : 'بيانات مقدم الطلب'}</h4>
                          <p><strong>{isEn ? 'Category:' : 'الصفة:'}</strong> {isEn ? APPLICANT_TYPE_LABELS[selectedBooking.applicant_type]?.titleEn : APPLICANT_TYPE_LABELS[selectedBooking.applicant_type]?.title}</p>
                          <p><strong>{isEn ? 'Phone:' : 'الهاتف:'}</strong> <span dir="ltr" className="font-mono-num">{selectedBooking.phone}</span></p>
                          {selectedBooking.email && <p><strong>{isEn ? 'Email:' : 'البريد:'}</strong> <span dir="ltr">{selectedBooking.email}</span></p>}
                          <p><strong>{isEn ? 'Governorate:' : 'المحافظة:'}</strong> {selectedBooking.applicant_details?.governorate || '-'}</p>
                          {selectedBooking.applicant_details?.companyName && <p><strong>{isEn ? 'Company:' : 'الشركة:'}</strong> {selectedBooking.applicant_details.companyName} ({selectedBooking.applicant_details.companyType})</p>}
                          {selectedBooking.applicant_details?.registrationNumber && <p><strong>{isEn ? 'Registration No.:' : 'رقم التسجيل:'}</strong> {selectedBooking.applicant_details.registrationNumber}</p>}
                        </div>

                        <div className="rounded-xl bg-[#111318] p-4 space-y-1.5 border border-white/5">
                          <h4 className="font-bold text-[#B89A62] mb-2">{isEn ? 'Service & Urgency' : 'تفاصيل الخدمة والاستعجال'}</h4>
                          <p><strong>{isEn ? 'Service:' : 'الخدمة:'}</strong> {selectedBooking.service_title}</p>
                          <p><strong>{isEn ? 'Specialty:' : 'التخصص:'}</strong> {selectedBooking.legal_specialty}</p>
                          {selectedBooking.lawsuit_type && <p><strong>{isEn ? 'Matter Type:' : 'نوع الدعوى:'}</strong> {selectedBooking.lawsuit_type}</p>}
                          <p><strong>{isEn ? 'Priority:' : 'الأولوية:'}</strong> {isEn ? URGENCY_LABELS[selectedBooking.urgency_level]?.labelEn : URGENCY_LABELS[selectedBooking.urgency_level]?.label}</p>
                          {selectedBooking.urgent_deadline && (
                            <p className="text-amber-300"><strong>{isEn ? 'Deadline:' : 'موعد/مهلة:'}</strong> {selectedBooking.urgent_deadline}</p>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#111318] p-4 space-y-2 border border-white/5">
                        <h4 className="font-bold text-[#B89A62]">{isEn ? 'Summary & Case Context' : 'وصف المشكلة ومعلومات الدعوى'}</h4>
                        <p className="text-[#E8E6E1] leading-relaxed">{selectedBooking.summary}</p>
                        {selectedBooking.case_details?.courtName && (
                          <p className="text-[#E8E6E1]/80 pt-1">
                            <strong>{isEn ? 'Pending Case:' : 'القضية المنظورة:'}</strong> {selectedBooking.case_details.caseNumber || '-'} · {selectedBooking.case_details.courtName} · {selectedBooking.case_details.judicialStage}
                          </p>
                        )}
                      </div>

                      {selectedBooking.attachments?.length > 0 && (
                        <div className="rounded-xl bg-[#111318] p-4 space-y-2 border border-white/5">
                          <h4 className="font-bold text-[#B89A62]">{isEn ? 'Confidential Attachments' : 'المرفقات السرية'}</h4>
                          <div className="flex flex-wrap gap-2">
                            {selectedBooking.attachments.map((att) => (
                              <a
                                key={att.id}
                                href={att.downloadUrl}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B89A62]/40 px-3 py-1.5 text-xs text-[#B89A62]"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>{att.original_name}</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-white/10 pt-4">
                        <div>
                          <label className="block mb-1 text-[#E8E6E1]/80">{isEn ? 'Status' : 'الحالة'}</label>
                          <select
                            value={detailStatus}
                            onChange={(e) => setDetailStatus(e.target.value as BookingStatus)}
                            className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                          >
                            {PRIMARY_REQUEST_STATUSES.map((k) => (
                              <option key={k} value={k}>{statusMap[k]}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block mb-1 text-[#E8E6E1]/80">{isEn ? 'Assign Counsel' : 'إسناد إلى المحامي'}</label>
                          <select
                            value={detailLawyerId}
                            onChange={(e) => setDetailLawyerId(e.target.value)}
                            className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                          >
                            <option value="">{isEn ? 'Unassigned' : 'غير مسند'}</option>
                            {teamList.map((tm) => (
                              <option key={tm.id} value={tm.id}>{tm.full_name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block mb-1 text-[#E8E6E1]/80">{isEn ? 'Consultation Schedule' : 'تحديد موعد استشارة / مراجعة'}</label>
                          <input
                            value={detailScheduledAt}
                            onChange={(e) => setDetailScheduledAt(e.target.value)}
                            placeholder="2026-12-24 11:30 AM"
                            className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block mb-1 text-[#E8E6E1]/80">{isEn ? 'Confidential Internal Notes' : 'ملاحظات داخلية سرية'}</label>
                        <textarea
                          rows={2}
                          value={detailNotes}
                          onChange={(e) => setDetailNotes(e.target.value)}
                          className="w-full rounded-lg border border-white/15 bg-[#111318] p-3 text-xs"
                        />
                      </div>

                      <div>
                        <label className="block mb-1 text-[#E8E6E1]/80">{isEn ? 'Add Follow-up Log Entry' : 'تسجيل إجراء متابعة جديد'}</label>
                        <input
                          value={detailFollowUp}
                          onChange={(e) => setDetailFollowUp(e.target.value)}
                          placeholder={isEn ? 'Client contacted and preliminary session scheduled...' : 'مثال: تم التواصل هاتفياً وتحديد جلسة مبدئية...'}
                          className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                        />
                      </div>

                      <div className="sticky bottom-0 -mx-6 -mb-6 mt-4 flex justify-end gap-2 border-t border-white/10 bg-[#111318] px-6 py-4">
                        <button
                          type="button"
                          onClick={() => setSelectedBooking(null)}
                          className="rounded-lg border border-white/15 px-4 py-2 text-xs hover:bg-white/5 cursor-pointer"
                        >
                          {isEn ? 'Close' : 'إغلاق'}
                        </button>
                        <button
                          type="submit"
                          className="rounded-lg bg-[#B89A62] px-6 py-2 text-xs font-bold text-[#111318] hover:bg-[#cbb07d] cursor-pointer"
                        >
                          {isEn ? 'Save Changes' : 'حفظ التعديلات'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: CMS */}
          {activeTab === 'cms' && cmsData && (
            <div className="space-y-6">
              {cmsData.settings?.intro && (
                <div className="rounded-xl border border-[#B89A62]/30 bg-[#161920] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-[#B89A62]">
                      {isEn ? 'Cinematic Intro Screen Settings (AR / EN)' : 'إعدادات شاشة الترحيب السينمائية (Intro Screen)'}
                    </h2>
                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cmsData.settings.intro.enabled !== false}
                        onChange={(e) =>
                          setCmsData({
                            ...cmsData,
                            settings: { ...cmsData.settings, intro: { ...cmsData.settings.intro, enabled: e.target.checked } },
                          })
                        }
                      />
                      <span>{isEn ? 'Enabled on first visit' : 'مفعّلة عند أول زيارة للجلسة'}</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <input
                      value={cmsData.settings.intro.titleAr || ''}
                      onChange={(e) =>
                        setCmsData({ ...cmsData, settings: { ...cmsData.settings, intro: { ...cmsData.settings.intro, titleAr: e.target.value } } })
                      }
                      placeholder="العنوان العربي في شاشة الترحيب"
                      className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                    />
                    <input
                      dir="ltr"
                      value={cmsData.settings.intro.titleEn || ''}
                      onChange={(e) =>
                        setCmsData({ ...cmsData, settings: { ...cmsData.settings, intro: { ...cmsData.settings.intro, titleEn: e.target.value } } })
                      }
                      placeholder="LAW HAMMER"
                      className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                    />
                    <input
                      value={cmsData.settings.intro.taglineAr || ''}
                      onChange={(e) =>
                        setCmsData({ ...cmsData, settings: { ...cmsData.settings, intro: { ...cmsData.settings.intro, taglineAr: e.target.value } } })
                      }
                      placeholder="الجملة التعريفية العربية"
                      className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                    />
                    <input
                      dir="ltr"
                      value={cmsData.settings.intro.taglineEn || ''}
                      onChange={(e) =>
                        setCmsData({ ...cmsData, settings: { ...cmsData.settings, intro: { ...cmsData.settings.intro, taglineEn: e.target.value } } })
                      }
                      placeholder="English Intro Tagline"
                      className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      min={1200}
                      max={4500}
                      value={cmsData.settings.intro.durationMs || 2600}
                      onChange={(e) =>
                        setCmsData({
                          ...cmsData,
                          settings: { ...cmsData.settings, intro: { ...cmsData.settings.intro, durationMs: Number(e.target.value) || 2600 } },
                        })
                      }
                      placeholder="Duration ms (2600)"
                      className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs font-mono-num"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveIntroSettings()}
                    className="rounded-lg bg-[#B89A62] px-5 py-2 text-xs font-bold text-[#111318] cursor-pointer"
                  >
                    {isEn ? 'Save Intro Settings' : 'حفظ إعدادات شاشة الترحيب'}
                  </button>
                </div>
              )}

              <div className="space-y-4">
                <h2 className="font-display text-lg font-bold text-[#B89A62]">
                  {isEn ? 'Home Sections & Bilingual Translation Studio' : 'تحرير أقسام الصفحة الرئيسية والفيديو الخلفي'}
                </h2>
                {cmsData.sections.map((sec: any, idx: number) => (
                  <div key={sec.id} className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-xs text-[#B89A62]">{sec.section_key}</span>
                        {renderTranslationBadge(sec.translation_status, sec.en_published)}
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setStudioTarget({ entityType: 'section', entityRow: sec })}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#B89A62]/40 px-3 py-1.5 text-xs text-[#B89A62] hover:bg-[#B89A62] hover:text-[#111318] cursor-pointer"
                        >
                          <Languages className="h-3.5 w-3.5" />
                          <span>{isEn ? 'Translate EN' : 'ترجمة EN'}</span>
                        </button>
                        <label className="flex items-center gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(sec.is_visible)}
                            onChange={(e) => {
                              const updated = [...cmsData.sections];
                              updated[idx] = { ...sec, is_visible: e.target.checked ? 1 : 0 };
                              setCmsData({ ...cmsData, sections: updated });
                            }}
                          />
                          <span>{isEn ? 'Visible' : 'ظاهر في الموقع'}</span>
                        </label>
                      </div>
                    </div>
                    <input
                      value={sec.title_ar || ''}
                      onChange={(e) => {
                        const updated = [...cmsData.sections];
                        updated[idx] = { ...sec, title_ar: e.target.value };
                        setCmsData({ ...cmsData, sections: updated });
                      }}
                      placeholder="العنوان الرئيسي"
                      className="w-full rounded-lg border border-white/15 bg-[#111318] px-4 py-2 text-sm"
                    />
                    <textarea
                      rows={3}
                      value={sec.body_ar || ''}
                      onChange={(e) => {
                        const updated = [...cmsData.sections];
                        updated[idx] = { ...sec, body_ar: e.target.value };
                        setCmsData({ ...cmsData, sections: updated });
                      }}
                      placeholder="النص الوصفي"
                      className="w-full rounded-lg border border-white/15 bg-[#111318] p-3 text-sm"
                    />
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <input
                        dir="ltr"
                        value={sec.media_url || ''}
                        onChange={(e) => {
                          const updated = [...cmsData.sections];
                          updated[idx] = { ...sec, media_url: e.target.value };
                          setCmsData({ ...cmsData, sections: updated });
                        }}
                        placeholder="Poster / Image URL"
                        className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                      />
                      <input
                        dir="ltr"
                        value={sec.video_url || ''}
                        onChange={(e) => {
                          const updated = [...cmsData.sections];
                          updated[idx] = { ...sec, video_url: e.target.value };
                          setCmsData({ ...cmsData, sections: updated });
                        }}
                        placeholder="Desktop Video URL (MP4/WebM)"
                        className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                      />
                      <input
                        dir="ltr"
                        value={sec.mobile_video_url || ''}
                        onChange={(e) => {
                          const updated = [...cmsData.sections];
                          updated[idx] = { ...sec, mobile_video_url: e.target.value };
                          setCmsData({ ...cmsData, sections: updated });
                        }}
                        placeholder="Mobile Video URL (MP4)"
                        className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSaveSection(cmsData.sections[idx])}
                      className="rounded-lg bg-[#B89A62] px-5 py-2 text-xs font-bold text-[#111318] cursor-pointer"
                    >
                      {isEn ? 'Save & Publish Arabic Source' : 'حفظ ونشر القسم'}
                    </button>
                  </div>
                ))}
              </div>

              {cmsData.settings?.branding && (
                <div className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-4">
                  <h3 className="font-display text-base font-bold text-[#B89A62]">
                    {isEn ? 'Contact & Firm Identity (AR / EN)' : 'إعدادات التواصل والهوية (بريد استقبال الطلبات)'}
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input
                      dir="ltr"
                      value={cmsData.settings.branding.email || ''}
                      onChange={(e) =>
                        setCmsData({
                          ...cmsData,
                          settings: { ...cmsData.settings, branding: { ...cmsData.settings.branding, email: e.target.value } },
                        })
                      }
                      placeholder="Email"
                      className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                    />
                    <input
                      dir="ltr"
                      value={cmsData.settings.branding.phone || ''}
                      onChange={(e) =>
                        setCmsData({
                          ...cmsData,
                          settings: { ...cmsData.settings, branding: { ...cmsData.settings.branding, phone: e.target.value } },
                        })
                      }
                      placeholder="Phone"
                      className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                    />
                    <input
                      value={cmsData.settings.branding.address || ''}
                      onChange={(e) =>
                        setCmsData({
                          ...cmsData,
                          settings: { ...cmsData.settings, branding: { ...cmsData.settings.branding, address: e.target.value } },
                        })
                      }
                      placeholder="العنوان بالعربية"
                      className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                    />
                    <input
                      dir="ltr"
                      value={cmsData.settings.branding.addressEn || ''}
                      onChange={(e) =>
                        setCmsData({
                          ...cmsData,
                          settings: { ...cmsData.settings, branding: { ...cmsData.settings.branding, addressEn: e.target.value } },
                        })
                      }
                      placeholder="Address (English)"
                      className="rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                    />
                    <input
                      dir="ltr"
                      value={cmsData.settings.branding.coverageNoteEn || ''}
                      onChange={(e) =>
                        setCmsData({
                          ...cmsData,
                          settings: { ...cmsData.settings, branding: { ...cmsData.settings.branding, coverageNoteEn: e.target.value } },
                        })
                      }
                      placeholder="Coverage Note (English)"
                      className="md:col-span-2 rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSaveBranding()}
                    className="rounded-lg bg-[#B89A62] px-5 py-2 text-xs font-bold text-[#111318] cursor-pointer"
                  >
                    {isEn ? 'Save Branding Settings' : 'حفظ الإعدادات'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: MEDIA LIBRARY */}
          {activeTab === 'media' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-dashed border-[#B89A62]/40 bg-[#161920] p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold text-[#B89A62]">
                    {isEn ? 'Upload New Media (Images / MP4-WebM / PDF)' : 'رفع وسائط جديدة (صور / فيديوهات MP4-WebM / PDF)'}
                  </h2>
                  <p className="text-xs text-[#E8E6E1]/75 mt-1">
                    {isEn ? 'All uploads undergo MIME validation and UUID renaming.' : 'تخضع جميع الملفات لفحص الصيغة والحجم وإعادة التسمية الآمنة.'}
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 rounded-lg bg-[#B89A62] px-5 py-2.5 text-xs font-bold text-[#111318] cursor-pointer">
                  <Upload className="h-4 w-4" />
                  <span>{isEn ? 'Upload File' : 'رفع ملف جديد'}</span>
                  <input type="file" accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,.pdf" onChange={handleMediaUpload} className="hidden" />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {mediaList.map((m) => (
                  <div key={m.id} className="rounded-xl border border-white/10 bg-[#161920] p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#B89A62] font-semibold">{m.media_type}</span>
                      <button
                        type="button"
                        aria-label={`Delete ${m.title}`}
                        onClick={async () => {
                          await fetch(`/api/admin/media/${m.id}`, { method: 'DELETE', headers: authHeaders() });
                          await loadAllAdminData();
                        }}
                        className="text-red-400 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-xs font-semibold truncate">{m.title}</p>
                    <input
                      readOnly
                      dir="ltr"
                      value={m.url}
                      onClick={(e) => (e.target as HTMLInputElement).select()}
                      className="w-full rounded bg-black/40 px-2.5 py-1.5 font-mono-num text-[11px] text-[#E8E6E1]"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 6: SERVICES */}
          {activeTab === 'services' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {editingService ? (
                <form onSubmit={handleSaveServiceEdit} className="lg:col-span-5 rounded-xl border border-[#B89A62]/40 bg-[#161920] p-5 space-y-3 h-fit">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-[#B89A62]">
                      {isEn ? `Edit Service: ${editingService.title_en || editingService.title_ar}` : `تعديل الخدمة: ${editingService.title_ar}`}
                    </h2>
                    <button type="button" onClick={() => setEditingService(null)} className="text-xs text-[#E8E6E1]/70 cursor-pointer">
                      {isEn ? 'Cancel' : 'إلغاء'}
                    </button>
                  </div>
                  <input
                    required
                    value={editingService.title_ar}
                    onChange={(e) => setEditingService({ ...editingService, title_ar: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  />
                  <select
                    value={editingService.legal_specialty}
                    onChange={(e) => setEditingService({ ...editingService, legal_specialty: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  >
                    {LEGAL_SPECIALTIES.map((s) => (
                      <option key={s} value={s}>{isEn ? LEGAL_SPECIALTIES_EN_MAP[s] || s : s}</option>
                    ))}
                  </select>
                  <textarea
                    rows={2}
                    required
                    value={editingService.short_description}
                    onChange={(e) => setEditingService({ ...editingService, short_description: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
                  />
                  <textarea
                    rows={3}
                    required
                    value={editingService.detailed_description}
                    onChange={(e) => setEditingService({ ...editingService, detailed_description: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
                  />
                  <textarea
                    rows={3}
                    placeholder={isEn ? 'Bullet points (1 per line)' : 'نقاط الخدمة (سطر لكل نقطة)'}
                    value={editingService.bulletsText}
                    onChange={(e) => setEditingService({ ...editingService, bulletsText: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
                  />
                  <textarea
                    rows={2}
                    placeholder={isEn ? 'Allowed lawsuit types (1 per line)' : 'أنواع الدعاوى المخصصة لهذه الخدمة'}
                    value={editingService.allowedLawsuitTypesText}
                    onChange={(e) => setEditingService({ ...editingService, allowedLawsuitTypesText: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
                  />
                  <button type="submit" className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer">
                    {isEn ? 'Save Changes' : 'حفظ التعديلات'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleCreateService} className="lg:col-span-5 rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3 h-fit">
                  <h2 className="font-display text-base font-bold text-[#B89A62] flex items-center gap-2">
                    <Plus className="h-4 w-4" />
                    <span>{isEn ? 'Add New Legal Service' : 'إضافة خدمة قانونية جديدة'}</span>
                  </h2>
                  <input
                    required
                    placeholder={isEn ? 'Service Title (AR) *' : 'اسم الخدمة *'}
                    value={newService.title_ar}
                    onChange={(e) => setNewService({ ...newService, title_ar: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  />
                  <select
                    value={newService.legal_specialty}
                    onChange={(e) => setNewService({ ...newService, legal_specialty: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  >
                    {LEGAL_SPECIALTIES.map((s) => (
                      <option key={s} value={s}>{isEn ? LEGAL_SPECIALTIES_EN_MAP[s] || s : s}</option>
                    ))}
                  </select>
                  <textarea
                    rows={2}
                    required
                    placeholder={isEn ? 'Short Description (AR) *' : 'وصف مختصر *'}
                    value={newService.short_description}
                    onChange={(e) => setNewService({ ...newService, short_description: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
                  />
                  <textarea
                    rows={3}
                    required
                    placeholder={isEn ? 'Detailed Description (AR) *' : 'وصف تفصيلي *'}
                    value={newService.detailed_description}
                    onChange={(e) => setNewService({ ...newService, detailed_description: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
                  />
                  <textarea
                    rows={3}
                    placeholder={isEn ? 'Key deliverables (1 per line)' : 'نقاط الخدمة (كل نقطة في سطر)'}
                    value={newService.bulletsText}
                    onChange={(e) => setNewService({ ...newService, bulletsText: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
                  />
                  <textarea
                    rows={2}
                    placeholder={isEn ? 'Lawsuit types (optional, 1 per line)' : 'أنواع الدعاوى المرتبطة (كل نوع في سطر - اختياري)'}
                    value={newService.allowedLawsuitTypesText}
                    onChange={(e) => setNewService({ ...newService, allowedLawsuitTypesText: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
                  />
                  <button type="submit" className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer">
                    {isEn ? 'Save & Publish Service' : 'حفظ ونشر الخدمة'}
                  </button>
                </form>
              )}

              <div className="lg:col-span-7 space-y-3">
                {servicesList.map((s) => (
                  <div key={s.id} className="rounded-xl border border-white/10 bg-[#161920] p-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-sm font-bold">
                          {isEn && s.title_en ? s.title_en : s.title_ar}
                        </h3>
                        <span className={`text-[10px] px-2 py-0.5 rounded ${s.is_published ? 'bg-emerald-900/50 text-emerald-300' : 'bg-white/10 text-[#E8E6E1]/60'}`}>
                          {s.is_published ? (isEn ? 'Active' : 'مفعّلة') : isEn ? 'Disabled' : 'معطلة'}
                        </span>
                        {renderTranslationBadge(s.translation_status, s.en_published)}
                      </div>
                      <p className="text-xs text-[#E8E6E1]/70 mt-0.5">
                        {isEn ? s.legal_specialty_en || LEGAL_SPECIALTIES_EN_MAP[s.legal_specialty] || s.legal_specialty : s.legal_specialty} · {s.view_count} {isEn ? 'views' : 'مشاهدة'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setStudioTarget({ entityType: 'service', entityRow: s })}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#B89A62]/40 px-2.5 py-1.5 text-xs text-[#B89A62] hover:bg-[#B89A62] hover:text-[#111318] cursor-pointer"
                      >
                        <Languages className="h-3.5 w-3.5" />
                        <span>{isEn ? 'Translate EN' : 'ترجمة EN'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingService({
                            ...s,
                            bulletsText: (s.bullet_points || []).join('\n'),
                            allowedLawsuitTypesText: (s.allowed_lawsuit_types || []).join('\n'),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs hover:border-[#B89A62] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-[#B89A62]" />
                        <span>{isEn ? 'Edit' : 'تعديل'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleServicePublished(s)}
                        className={`rounded-lg px-2.5 py-1.5 text-xs cursor-pointer ${
                          s.is_published ? 'border border-amber-400/30 text-amber-300' : 'bg-emerald-700 text-white'
                        }`}
                      >
                        {s.is_published ? (isEn ? 'Disable' : 'تعطيل') : isEn ? 'Enable' : 'تفعيل'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${s.title_ar}`}
                        onClick={async () => {
                          await fetch(`/api/admin/services/${s.id}`, { method: 'DELETE', headers: authHeaders() });
                          await Promise.all([loadAllAdminData(), refreshSiteData()]);
                        }}
                        className="text-red-400 hover:text-red-300 p-2 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 7: TEAM */}
          {activeTab === 'team' && authToken && (
            <AdminTeamManager
              authToken={authToken}
              isEn={isEn}
              teamList={teamList}
              pendingPhotos={pendingPhotos}
              onRefresh={async () => {
                await Promise.all([loadAllAdminData(), refreshSiteData()]);
              }}
              notify={notify}
              onOpenTranslation={(member) => setStudioTarget({ entityType: 'team', entityRow: member })}
            />
          )}

          {/* TAB 8: EDITORIAL REVIEW */}
          {activeTab === 'editorial' && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-bold text-[#B89A62]">
                {isEn ? 'Editorial, Research & Reports Workflow & EN Publishing' : 'مراجعة واعتماد المقالات والأبحاث والتقارير'}
              </h2>
              {[...editorialData.articles, ...editorialData.research, ...editorialData.reports].map((item) => (
                <div key={item.id} className="rounded-xl border border-white/10 bg-[#161920] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#B89A62]">
                      <span>
                        {isEn ? item.author_name_en || item.author_name : item.author_name} ·{' '}
                        {isEn ? item.specialty_en || LEGAL_SPECIALTIES_EN_MAP[item.specialty] || item.specialty : item.specialty} ·{' '}
                        {workflowMap[item.workflow_status as keyof typeof WORKFLOW_STATUS_LABELS]}
                      </span>
                      {renderTranslationBadge(item.translation_status, item.en_published)}
                    </div>
                    <h3 className="font-display text-base font-bold">
                      {isEn && item.title_en ? item.title_en : item.title}
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setStudioTarget({
                          entityType: (item.kind || 'article') as StudioEntityType,
                          entityRow: item,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#B89A62]/40 px-3 py-1.5 text-xs text-[#B89A62] hover:bg-[#B89A62] hover:text-[#111318] cursor-pointer"
                    >
                      <Languages className="h-3.5 w-3.5" />
                      <span>{isEn ? 'Translate EN' : 'ترجمة EN'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleEditorialStatus(item.kind, item.id, 'approved')}
                      className="rounded-lg border border-white/20 px-3 py-1.5 text-xs cursor-pointer"
                    >
                      {isEn ? 'Approve' : 'اعتماد'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleEditorialStatus(item.kind, item.id, 'published')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#B89A62] px-3 py-1.5 text-xs font-bold text-[#111318] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{isEn ? 'Publish' : 'نشر على الموقع'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleEditorialStatus(item.kind, item.id, 'draft')}
                      className="rounded-lg border border-red-400/30 px-3 py-1.5 text-xs text-red-300 cursor-pointer"
                    >
                      {isEn ? 'Return to Draft' : 'إعادة للمسودة'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 9: LIBRARY */}
          {activeTab === 'library' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={handleCreateLibraryItem} className="lg:col-span-5 rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3 h-fit">
                <h2 className="font-display text-base font-bold text-[#B89A62]">
                  {isEn ? 'Add Legal Library Document' : 'إضافة وثيقة للمكتبة القانونية'}
                </h2>
                <input
                  required
                  placeholder={isEn ? 'Statute or Document Title (AR) *' : 'عنوان الوثيقة أو القانون *'}
                  value={newLibItem.title}
                  onChange={(e) => setNewLibItem({ ...newLibItem, title: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                />
                <select
                  value={newLibItem.category_id}
                  onChange={(e) => setNewLibItem({ ...newLibItem, category_id: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                >
                  <option value="">{isEn ? 'Select Category...' : 'اختر التصنيف...'}</option>
                  {siteData?.libraryCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isEn ? c.name_en || c.name_ar : c.name_ar}
                    </option>
                  ))}
                </select>
                <input
                  placeholder={isEn ? 'Official Source *' : 'المصدر الرسمي *'}
                  value={newLibItem.source_info}
                  onChange={(e) => setNewLibItem({ ...newLibItem, source_info: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                />
                <input
                  dir="ltr"
                  placeholder={isEn ? 'PDF URL (from Media Library)' : 'رابط ملف PDF (من مكتبة الوسائط)'}
                  value={newLibItem.file_url}
                  onChange={(e) => setNewLibItem({ ...newLibItem, file_url: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                />
                <textarea
                  rows={3}
                  required
                  placeholder={isEn ? 'Description (AR) *' : 'الوصف *'}
                  value={newLibItem.description}
                  onChange={(e) => setNewLibItem({ ...newLibItem, description: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
                />
                <button type="submit" className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer">
                  {isEn ? 'Add to Library' : 'إضافة للمكتبة'}
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {libraryAdminList.map((item) => (
                  <div key={item.id} className="rounded-xl border border-white/10 bg-[#161920] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold">{isEn && item.title_en ? item.title_en : item.title}</h3>
                        {renderTranslationBadge(item.translation_status, item.en_published)}
                      </div>
                      <p className="text-xs text-[#E8E6E1]/70">
                        {isEn ? item.category_name_en || item.category_name : item.category_name} · {isEn ? item.source_info_en || item.source_info : item.source_info}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setStudioTarget({ entityType: 'library', entityRow: item })}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#B89A62]/40 px-2.5 py-1.5 text-xs text-[#B89A62] hover:bg-[#B89A62] hover:text-[#111318] cursor-pointer"
                      >
                        <Languages className="h-3.5 w-3.5" />
                        <span>{isEn ? 'Translate EN' : 'ترجمة EN'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/admin/library/${item.id}`, { method: 'DELETE', headers: authHeaders() });
                          await Promise.all([loadAllAdminData(), refreshSiteData()]);
                        }}
                        className="text-red-400 p-2 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 10: CASES & ACHIEVEMENTS */}
          {activeTab === 'cases' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form onSubmit={handleCreateCase} className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3">
                  <h2 className="font-display text-base font-bold text-[#B89A62]">
                    {isEn ? 'Add Anonymized Legal Case Experience' : 'إضافة قضية / خبرة قانونية مصرح بنشرها'}
                  </h2>
                  <input
                    required
                    placeholder={isEn ? 'Anonymized Case Title (AR) *' : 'عنوان القضية (منزوع الهوية) *'}
                    value={newCase.title}
                    onChange={(e) => setNewCase({ ...newCase, title: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  />
                  <select
                    value={newCase.category}
                    onChange={(e) => setNewCase({ ...newCase, category: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  >
                    {CASE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{isEn ? CASE_CATEGORIES_EN_MAP[c] || c : c}</option>
                    ))}
                  </select>
                  <textarea
                    rows={2}
                    required
                    placeholder={isEn ? 'Legal Issue (AR) *' : 'الإشكالية القانونية *'}
                    value={newCase.legal_issue}
                    onChange={(e) => setNewCase({ ...newCase, legal_issue: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
                  />
                  <textarea
                    rows={2}
                    required
                    placeholder={isEn ? 'Legal Handling (AR) *' : 'المعالجة القانونية *'}
                    value={newCase.legal_handling}
                    onChange={(e) => setNewCase({ ...newCase, legal_handling: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
                  />
                  <input
                    placeholder={isEn ? 'Published Outcome (if permitted)' : 'النتيجة المنشورة (إن وجدت)'}
                    value={newCase.published_outcome}
                    onChange={(e) => setNewCase({ ...newCase, published_outcome: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  />
                  <label className="flex items-center gap-2 text-xs text-[#E8E6E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newCase.is_anonymized_verified}
                      onChange={(e) => setNewCase({ ...newCase, is_anonymized_verified: e.target.checked })}
                    />
                    <span>
                      {isEn
                        ? 'I confirm all client/party names, case numbers, and confidential identifiers are removed.'
                        : 'أؤكد إخفاء كافة أسماء الموكلين والأطراف وأرقام الدعاوى والمعلومات السرية'}
                    </span>
                  </label>
                  <button type="submit" className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer">
                    {isEn ? 'Save Case' : 'حفظ القضية'}
                  </button>
                </form>

                <form onSubmit={handleCreateAchievement} className="rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3 h-fit">
                  <h2 className="font-display text-base font-bold text-[#B89A62]">
                    {isEn ? 'Add Verified Institutional Achievement' : 'إضافة إنجاز أو اعتماد مؤسسي موثق'}
                  </h2>
                  <input
                    required
                    placeholder={isEn ? 'Achievement Title (AR) *' : 'عنوان الإنجاز *'}
                    value={newAch.title}
                    onChange={(e) => setNewAch({ ...newAch, title: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  />
                  <input
                    type="date"
                    value={newAch.achievement_date}
                    onChange={(e) => setNewAch({ ...newAch, achievement_date: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                  />
                  <textarea
                    rows={4}
                    required
                    placeholder={isEn ? 'Verified Description (AR) *' : 'الوصف الموثق *'}
                    value={newAch.description}
                    onChange={(e) => setNewAch({ ...newAch, description: e.target.value })}
                    className="w-full rounded-lg border border-white/15 bg-[#111318] p-2.5 text-xs"
                  />
                  <button type="submit" className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer">
                    {isEn ? 'Publish Achievement' : 'نشر الإنجاز'}
                  </button>
                </form>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-[#B89A62]">
                    {isEn ? `Published Cases (${casesAdminList.length})` : `القضايا والخبرات (${casesAdminList.length})`}
                  </h3>
                  {casesAdminList.map((c) => (
                    <div key={c.id} className="rounded-xl border border-white/10 bg-[#161920] p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-bold truncate">{isEn && c.title_en ? c.title_en : c.title}</p>
                          {renderTranslationBadge(c.translation_status, c.en_published)}
                        </div>
                        <p className="text-[11px] text-[#E8E6E1]/65">{isEn ? c.category_en || CASE_CATEGORIES_EN_MAP[c.category] || c.category : c.category}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setStudioTarget({ entityType: 'case', entityRow: c })}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#B89A62]/40 px-2.5 py-1 text-[11px] text-[#B89A62] hover:bg-[#B89A62] hover:text-[#111318] cursor-pointer"
                        >
                          <Languages className="h-3 w-3" />
                          <span>EN</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/admin/cases/${c.id}`, { method: 'DELETE', headers: authHeaders() });
                            await Promise.all([loadAllAdminData(), refreshSiteData()]);
                          }}
                          className="text-red-400 p-1.5 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-[#B89A62]">
                    {isEn ? `Verified Achievements (${achievementsAdminList.length})` : `الإنجازات المعتمدة (${achievementsAdminList.length})`}
                  </h3>
                  {achievementsAdminList.map((a) => (
                    <div key={a.id} className="rounded-xl border border-white/10 bg-[#161920] p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-bold truncate">{isEn && a.title_en ? a.title_en : a.title}</p>
                          {renderTranslationBadge(a.translation_status, a.en_published)}
                        </div>
                        <p className="text-[11px] text-[#E8E6E1]/65">{a.achievement_date || ''}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setStudioTarget({ entityType: 'achievement', entityRow: a })}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#B89A62]/40 px-2.5 py-1 text-[11px] text-[#B89A62] hover:bg-[#B89A62] hover:text-[#111318] cursor-pointer"
                        >
                          <Languages className="h-3 w-3" />
                          <span>EN</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/admin/achievements/${a.id}`, { method: 'DELETE', headers: authHeaders() });
                            await Promise.all([loadAllAdminData(), refreshSiteData()]);
                          }}
                          className="text-red-400 p-1.5 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: OFFICIAL DOCUMENTS CENTER */}
          {activeTab === 'documents' && authToken && (
            <OfficialDocumentsCenter
              authToken={authToken}
              userRole={authUser.role}
              isEn={isEn}
              onNotify={notify}
            />
          )}

          {/* TAB 11: LEGAL GLOSSARY */}
          {activeTab === 'glossary' && authToken && (
            <AdminGlossaryManager
              authToken={authToken}
              isEn={isEn}
              glossaryList={glossaryList}
              onRefresh={loadAllAdminData}
              notify={notify}
            />
          )}

          {/* TAB 12: USERS & RBAC */}
          {activeTab === 'users' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form onSubmit={handleCreateUser} className="lg:col-span-5 rounded-xl border border-white/10 bg-[#161920] p-5 space-y-3 h-fit">
                <h2 className="font-display text-base font-bold text-[#B89A62]">
                  {isEn ? 'Create Team or Admin Account' : 'إنشاء حساب فريق أو مدير'}
                </h2>
                <p className="text-[11px] text-[#E8E6E1]/70">
                  {isEn
                    ? 'Security policy: SUPER_ADMIN authority is strictly locked to ABRAZ and cannot be granted to any other account.'
                    : 'ملاحظة أمنية: صلاحية SUPER_ADMIN محصورة بحساب ABRAZ ولا يمكن منحها لأي حساب آخر.'}
                </p>
                <input
                  required
                  dir="ltr"
                  placeholder="Username *"
                  value={newUser.username}
                  onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                />
                <input
                  required
                  placeholder={isEn ? 'Full Name *' : 'الاسم الكامل *'}
                  value={newUser.fullName}
                  onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                />
                <input
                  required
                  type="password"
                  dir="ltr"
                  placeholder={isEn ? 'Strong Password (10+ chars) *' : 'كلمة مرور قوية (10+ خانات) *'}
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                />
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                >
                  <option value="DIRECTOR">DIRECTOR — {isEn ? ROLE_LABELS_EN.DIRECTOR : ROLE_LABELS.DIRECTOR}</option>
                  <option value="ADMIN">ADMIN — {isEn ? ROLE_LABELS_EN.ADMIN : ROLE_LABELS.ADMIN}</option>
                  <option value="ACCOUNTANT">ACCOUNTANT — {isEn ? ROLE_LABELS_EN.ACCOUNTANT : ROLE_LABELS.ACCOUNTANT}</option>
                  <option value="LAWYER">LAWYER — {isEn ? ROLE_LABELS_EN.LAWYER : ROLE_LABELS.LAWYER}</option>
                  <option value="EDITOR">EDITOR — {isEn ? ROLE_LABELS_EN.EDITOR : ROLE_LABELS.EDITOR}</option>
                </select>
                <select
                  value={newUser.teamMemberId}
                  onChange={(e) => setNewUser({ ...newUser, teamMemberId: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-[#111318] px-3 py-2 text-xs"
                >
                  <option value="">{isEn ? 'Link to Lawyer Profile (Optional)...' : 'ربط ببطاقة عضو الفريق (اختياري)...'}</option>
                  {teamList.map((tm) => (
                    <option key={tm.id} value={tm.id}>
                      {isEn ? tm.full_name_en || tm.full_name : tm.full_name}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newUser.canPublishDirectly}
                    onChange={(e) => setNewUser({ ...newUser, canPublishDirectly: e.target.checked })}
                  />
                  <span>
                    {isEn
                      ? 'Grant direct publication privilege without prior editorial approval'
                      : 'منح صلاحية النشر المباشر دون مراجعة مسبقة'}
                  </span>
                </label>
                <button type="submit" className="w-full rounded-lg bg-[#B89A62] py-2.5 text-xs font-bold text-[#111318] cursor-pointer">
                  {isEn ? 'Create Account' : 'إنشاء الحساب'}
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {usersList.map((u) => (
                  <div key={u.id} className="rounded-xl border border-white/10 bg-[#161920] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold">
                        <span>{u.full_name}</span>
                        <span className="font-mono-num text-xs text-[#B89A62]">@{u.username}</span>
                      </div>
                      <p className="text-xs text-[#E8E6E1]/70">
                        {isEn
                          ? ROLE_LABELS_EN[u.role as keyof typeof ROLE_LABELS_EN]
                          : ROLE_LABELS[u.role as keyof typeof ROLE_LABELS]}{' '}
                        · {isEn ? 'Last login:' : 'آخر دخول:'}{' '}
                        {u.last_login_at ? u.last_login_at.slice(0, 16) : isEn ? 'Never' : 'لم يسجل بعد'}
                      </p>
                    </div>
                    {u.role !== 'SUPER_ADMIN' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/admin/users/${u.id}`, {
                            method: 'PATCH',
                            headers: authHeaders(),
                            body: JSON.stringify({ is_active: !u.is_active }),
                          });
                          await loadAllAdminData();
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                          u.is_active ? 'border border-red-400/30 text-red-300' : 'bg-emerald-700 text-white'
                        }`}
                      >
                        {u.is_active ? (isEn ? 'Disable Account' : 'تعطيل الحساب') : isEn ? 'Enable Account' : 'تفعيل الحساب'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: SEO SETTINGS (SUPER_ADMIN & DIRECTOR ONLY) */}
          {activeTab === 'seo' && authToken && ['SUPER_ADMIN', 'DIRECTOR'].includes(authUser.role) && (
            <Suspense
              fallback={
                <div className="rounded-xl border border-white/10 bg-[#161920] p-8 text-center text-sm text-[#E8E6E1]/70">
                  {isEn ? 'Loading SEO Settings...' : 'جاري تحميل إعدادات SEO...'}
                </div>
              }
            >
              <AdminSeoManager
                authToken={authToken}
                isEn={isEn}
                onSaved={refreshSiteData}
                notify={notify}
              />
            </Suspense>
          )}

          {/* TAB: SECURITY & AUTHENTICATION (Authenticated Owner / SUPER_ADMIN) */}
          {activeTab === 'security' && authToken && ['SUPER_ADMIN', 'DIRECTOR'].includes(authUser.role) && (
            <Suspense
              fallback={
                <div className="rounded-xl border border-white/10 bg-[#161920] p-8 text-center text-sm text-[#E8E6E1]/70">
                  {isEn ? 'Loading Security & Authentication...' : 'جاري تحميل الأمان والمصادقة...'}
                </div>
              }
            >
              <AdminSecurityManager
                authToken={authToken}
                isEn={isEn}
                notify={notify}
                onSessionRevoked={() => {
                  void logout();
                }}
              />
            </Suspense>
          )}

          {/* TAB 13: IMMUTABLE AUDIT LOGS */}
          {activeTab === 'audit' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#B89A62]">
                  {isEn ? 'Immutable Security Audit Log' : 'سجل العمليات والتدقيق الأمني (غير قابل للحذف)'}
                </h2>
                <span className="font-mono-num text-xs text-[#E8E6E1]/70">
                  {auditLogs.length} {isEn ? 'entries' : 'سجل'}
                </span>
              </div>
              <div className="space-y-2">
                {auditLogs.map((log) => (
                  <div key={log.id} className="rounded-xl border border-white/10 bg-[#161920] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-semibold ${log.outcome === 'success' ? 'text-emerald-400' : 'text-red-400'}`}>
                        [{log.outcome}]
                      </span>
                      <span className="font-mono-num text-[#B89A62]">{log.action}</span>
                      <span>· {log.actor_username} ({log.actor_role})</span>
                      <span>· {log.entity_type}</span>
                    </div>
                    <span className="font-mono-num text-[#E8E6E1]/60">{log.created_at}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Translation Studio Modal */}
      {studioTarget && authToken && (
        <TranslationStudioModal
          entityType={studioTarget.entityType}
          entityRow={studioTarget.entityRow}
          authToken={authToken}
          isEn={isEn}
          canApprove={canApproveTranslation}
          onClose={() => setStudioTarget(null)}
          onSaved={async () => {
            await Promise.all([loadAllAdminData(), refreshSiteData()]);
          }}
        />
      )}
    </div>
  );
};

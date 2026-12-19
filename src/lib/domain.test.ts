import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORE_SERVICES_V2,
  buildBilingualPath,
  canAssignRole,
  canTransitionWorkflow,
  computeSourceHash,
  generateBookingReference,
  getLawsuitTypesForService,
  getPublicMemberSpecializations,
  isValidIraqiOrIntlPhone,
  matchTeamPhotoFilename,
  parseBilingualRoute,
  validateApplicantData,
  validateAttachmentFilenameAndSize,
} from './domain';

test('generateBookingReference creates formatted LH-YYYYMMDD-SUFFIX reference', () => {
  const ref = generateBookingReference(new Date('2026-12-18T10:00:00Z'), 'ab12c');
  assert.equal(ref, 'LH-20261218-AB12C');
});

test('canAssignRole strictly forbids granting SUPER_ADMIN to anyone', () => {
  assert.equal(canAssignRole('SUPER_ADMIN', 'SUPER_ADMIN', 'director1'), false);
  assert.equal(canAssignRole('DIRECTOR', 'SUPER_ADMIN', 'director1'), false);
  assert.equal(canAssignRole('SUPER_ADMIN', 'DIRECTOR', 'abdulhameed'), true);
  assert.equal(canAssignRole('DIRECTOR', 'LAWYER', 'yasser'), true);
  assert.equal(canAssignRole('LAWYER', 'EDITOR', 'editor1'), false);
});

test('canTransitionWorkflow enforces review approval unless direct publish granted', () => {
  assert.equal(canTransitionWorkflow('LAWYER', false, 'draft', 'pending_review'), true);
  assert.equal(canTransitionWorkflow('LAWYER', false, 'draft', 'published'), false);
  assert.equal(canTransitionWorkflow('LAWYER', true, 'draft', 'published'), true);
  assert.equal(canTransitionWorkflow('DIRECTOR', false, 'pending_review', 'published'), true);
});

test('isValidIraqiOrIntlPhone validates Iraqi and international formats', () => {
  assert.equal(isValidIraqiOrIntlPhone('+964 770 123 4567'), true);
  assert.equal(isValidIraqiOrIntlPhone('07801234567'), true);
  assert.equal(isValidIraqiOrIntlPhone('1234'), false);
});

test('CORE_SERVICES_V2 provides all 13 structured legal services with bilingual metadata', () => {
  assert.equal(CORE_SERVICES_V2.length, 13);
  const slugs = new Set(CORE_SERVICES_V2.map((s) => s.slug));
  assert.ok(slugs.has('legal-consultations'));
  assert.ok(slugs.has('contract-drafting'));
  assert.ok(slugs.has('labor-cases'));
  assert.ok(slugs.has('other-legal-services'));
  assert.ok(CORE_SERVICES_V2.every((s) => s.title_en.length > 0 && s.short_description_en.length > 0));
});

test('getLawsuitTypesForService dynamically scopes lawsuit types to service category', () => {
  const civilTypes = getLawsuitTypesForService('civil-legal-services');
  assert.ok(civilTypes.includes('فسخ عقد'));
  assert.ok(!civilTypes.includes('قضية جزائية'));

  const criminalTypes = getLawsuitTypesForService('criminal-legal-services');
  assert.ok(criminalTypes.includes('احتيال / خيانة أمانة'));
  assert.ok(!criminalTypes.includes('إخلاء مأجور'));

  const contractDraftingTypes = getLawsuitTypesForService('contract-drafting');
  assert.equal(contractDraftingTypes.length, 0);
});

test('validateApplicantData applies minimal conditional fields and localizes errors', () => {
  const indOk = validateApplicantData({
    applicantType: 'individual',
    fullName: 'حيدر عادل كريم',
    phone: '07701234567',
    governorate: 'بغداد',
  });
  assert.equal(indOk.valid, true);

  const compBadEn = validateApplicantData({
    applicantType: 'company',
    companyName: 'Al-Nakheel Co.',
    phone: '07701234567',
    governorate: 'بغداد',
    locale: 'en',
  });
  assert.equal(compBadEn.valid, false);
  assert.match(compBadEn.error || '', /Please enter the company name/);

  const compOk = validateApplicantData({
    applicantType: 'company',
    companyName: 'شركة النخيل للتجارة',
    companyType: 'ذات مسؤولية محدودة',
    authorizedPerson: 'طارق جاسم',
    phone: '07701234567',
    governorate: 'البصرة',
  });
  assert.equal(compOk.valid, true);
  assert.match(compOk.normalizedDisplayName, /شركة النخيل/);
});

test('validateAttachmentFilenameAndSize blocks executables, scripts, and oversized files', () => {
  assert.equal(validateAttachmentFilenameAndSize('contract.pdf', 1024 * 500).valid, true);
  assert.equal(validateAttachmentFilenameAndSize('evidence.docx', 1024 * 120).valid, true);
  assert.equal(validateAttachmentFilenameAndSize('malware.exe', 1024).valid, false);
  assert.equal(validateAttachmentFilenameAndSize('script.sh', 1024).valid, false);
  assert.equal(validateAttachmentFilenameAndSize('vector.svg', 1024).valid, false);
  assert.equal(validateAttachmentFilenameAndSize('trick.php.pdf', 1024).valid, false);
  assert.equal(validateAttachmentFilenameAndSize('huge.pdf', 15 * 1024 * 1024).valid, false);
});

test('matchTeamPhotoFilename accurately matches lawyers and blocks guessing on ambiguity or duplicates', () => {
  const candidates = [
    { id: '1', full_name: 'عبدالحميد خليل محمد', full_name_en: 'Abdulhamid Khalil Mohammed', slug: 'abdulhamid-khalil-mohammed' },
    { id: '2', full_name: 'أسامة لطيف عزيز', full_name_en: 'Osama Latif Aziz', slug: 'osama-latif-aziz' },
    { id: '3', full_name: 'محمد خليل محمد', full_name_en: 'Mohammed Khalil Mohammed', slug: 'mohammed-khalil-mohammed' },
  ];

  const exactEn = matchTeamPhotoFilename('Abdulhamid_Khalil_Mohammed.jpg', candidates);
  assert.equal(exactEn.status, 'matched');
  assert.equal(exactEn.suggestedMemberId, '1');

  const exactAr = matchTeamPhotoFilename('أسامة لطيف عزيز.png', candidates);
  assert.equal(exactAr.status, 'matched');
  assert.equal(exactAr.suggestedMemberId, '2');

  const noMatch = matchTeamPhotoFilename('IMG_9921.jpg', candidates);
  assert.equal(noMatch.status, 'no_matching_member');
  assert.equal(noMatch.suggestedMemberId, null);

  const ambiguous = matchTeamPhotoFilename('Mohammed_Ali.jpg', [
    { id: '10', full_name: 'محمد علي جاسم', full_name_en: 'Mohammed Ali Jasim', slug: 'mohammed-ali-jasim' },
    { id: '11', full_name: 'محمد علي كريم', full_name_en: 'Mohammed Ali Karim', slug: 'mohammed-ali-karim' },
  ]);
  assert.equal(ambiguous.status, 'no_matching_member');
  assert.equal(ambiguous.suggestedMemberId, null);

  const partial = matchTeamPhotoFilename('Abdulhamid.jpg', candidates);
  assert.equal(partial.status, 'no_matching_member');
  assert.equal(partial.suggestedMemberId, null);

  const dup = matchTeamPhotoFilename('Osama_Latif_Aziz.jpg', candidates, { isDuplicateHash: true });
  assert.equal(dup.status, 'duplicate_image');
  assert.equal(dup.suggestedMemberId, null);

  const invalid = matchTeamPhotoFilename('avatar.svg', candidates, { isValidImageFile: false });
  assert.equal(invalid.status, 'invalid_file');
});

test('computeSourceHash detects Arabic source modifications cleanly', () => {
  const h1 = computeSourceHash(['القانون المدني', 'صياغة العقود']);
  const h2 = computeSourceHash(['القانون المدني', 'صياغة العقود']);
  const h3 = computeSourceHash(['القانون المدني المعدل', 'صياغة العقود']);
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test('getPublicMemberSpecializations enforces pending assignment for Osama Latif Aziz', () => {
  const osama = getPublicMemberSpecializations(
    {
      specialization_pending: 1,
      specializations: ['أي شيء'],
      specializations_en: ['Should Never Show'],
      en_published: 1,
    },
    'en'
  );
  assert.equal(osama.isPending, true);
  assert.deepEqual(osama.items, []);
  assert.match(osama.pendingLabel, /Pending Management Assignment/);

  const sajjadEn = getPublicMemberSpecializations(
    {
      specialization_pending: 0,
      specializations: ['القانون الجزائي', 'القانون المدني'],
      specializations_en: ['Criminal Law', 'Civil Law'],
      en_published: 1,
    },
    'en'
  );
  assert.equal(sajjadEn.isPending, false);
  assert.deepEqual(sajjadEn.items, ['Criminal Law', 'Civil Law']);
});

test('parseBilingualRoute & buildBilingualPath preserve routes while switching locales', () => {
  assert.deepEqual(parseBilingualRoute('/en/services/civil-legal-services'), {
    locale: 'en',
    explicitLocale: true,
    routePath: '/services/civil-legal-services',
  });
  assert.deepEqual(parseBilingualRoute('/ar/team'), {
    locale: 'ar',
    explicitLocale: true,
    routePath: '/team',
  });
  assert.equal(buildBilingualPath('/ar/book', 'en'), '/en/book');
  assert.equal(buildBilingualPath('/en/team', 'ar'), '/ar/team');
  assert.equal(buildBilingualPath('/admin', 'en'), '/admin');
});

import React, { Suspense, lazy } from 'react';
import { MotionConfig } from 'framer-motion';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { LayoutShell } from './components/LayoutShell';
import { IntroSplash } from './components/IntroSplash';
import { CustomHammerCursor } from './components/CustomHammerCursor';
import { HomePage } from './pages/HomePage';
import { ServicesListPage, ServiceDetailPage } from './pages/ServicesPages';
import { AboutPage, AchievementsPage, CasesPage, TeamPage } from './pages/TeamAndAboutPages';
import { EditorialListPage, LibraryPage } from './pages/LibraryAndEditorialPages';
import { ConsultationPage, ContactPage, PrivacyPage } from './pages/BookingAndContactPages';
import { LegalServiceRequestPage } from './pages/LegalServiceRequestPage';
import { TrackRequestPage } from './pages/TrackRequestPage';
import { TeamLoginPage } from './pages/TeamLoginPage';

// Lazy-load heavy Admin ERP (Recharts) and Team Portal chunks for fast public Core Web Vitals
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const TeamPortalPage = lazy(() =>
  import('./pages/TeamPortalPage').then((m) => ({ default: m.TeamPortalPage }))
);

const PageLoader: React.FC = () => (
  <div role="status" aria-busy="true" className="mx-auto max-w-6xl px-6 py-20 space-y-4">
    <span className="sr-only">Loading</span>
    <div className="h-8 w-56 rounded-lg bg-[#E8E6E1] animate-pulse" />
    <div className="h-44 w-full rounded-2xl bg-[#E8E6E1]/60 animate-pulse" />
  </div>
);

const AppRouter: React.FC = () => {
  const { routePath, loading, navigate, locale } = usePlatform();

  if (loading) {
    return <PageLoader />;
  }

  // Exact routing across all public pages + tracking + authenticated portals (via prefix-stripped routePath)
  if (routePath === '/' || routePath === '') {
    return <HomePage />;
  }
  if (routePath === '/about') {
    return <AboutPage />;
  }
  if (routePath === '/services') {
    return <ServicesListPage />;
  }
  if (routePath.startsWith('/services/')) {
    const slug = decodeURIComponent(routePath.replace('/services/', '').split('/')[0]);
    return <ServiceDetailPage slug={slug} />;
  }
  if (routePath === '/team') {
    return <TeamPage />;
  }
  if (routePath.startsWith('/team/')) {
    const slug = decodeURIComponent(routePath.replace('/team/', '').split('/')[0]);
    return <TeamPage memberSlug={slug} />;
  }
  if (routePath === '/director') {
    return <TeamPage forceDirector />;
  }
  if (routePath === '/achievements') {
    return <AchievementsPage />;
  }
  if (routePath === '/cases') {
    return <CasesPage />;
  }
  if (routePath === '/library') {
    return <LibraryPage />;
  }
  if (routePath === '/research') {
    return <EditorialListPage kind="research" />;
  }
  if (routePath === '/articles') {
    return <EditorialListPage kind="articles" />;
  }
  if (routePath === '/reports') {
    return <EditorialListPage kind="reports" />;
  }
  if (routePath === '/consultation') {
    return <ConsultationPage />;
  }
  if (routePath === '/book' || routePath === '/request') {
    return <LegalServiceRequestPage />;
  }
  if (routePath === '/track') {
    return <TrackRequestPage />;
  }
  if (routePath === '/contact') {
    return <ContactPage />;
  }
  if (routePath === '/privacy') {
    return <PrivacyPage />;
  }
  if (routePath === '/team-login') {
    return <TeamLoginPage />;
  }
  if (routePath.startsWith('/team-portal')) {
    return (
      <Suspense fallback={<PageLoader />}>
        <TeamPortalPage />
      </Suspense>
    );
  }
  if (routePath.startsWith('/admin')) {
    return (
      <Suspense fallback={<PageLoader />}>
        <AdminDashboardPage />
      </Suspense>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-24 text-center space-y-4">
      <h1 className="font-display text-3xl font-bold text-[#111318]">
        {locale === 'en' ? 'Page Not Found' : 'الصفحة غير موجودة'}
      </h1>
      <p className="text-sm text-[#292D33]">
        {locale === 'en'
          ? 'The requested URL is unavailable. You can return to the home page.'
          : 'الرابط المطلوب غير متاح، يمكنك العودة إلى الصفحة الرئيسية.'}
      </p>
      <button
        type="button"
        onClick={() => navigate('/')}
        className="rounded-lg bg-[#111318] px-6 py-3 text-sm font-semibold text-[#F7F5F0]"
      >
        {locale === 'en' ? 'Return Home' : 'العودة إلى الرئيسية'}
      </button>
    </div>
  );
};

const AppShellWithEffects: React.FC = () => {
  const { siteData } = usePlatform();
  return (
    <>
      <IntroSplash
        settings={siteData?.settings?.intro}
        logoFallback={siteData?.settings?.branding?.logoUrl}
      />
      <CustomHammerCursor />
      <LayoutShell>
        <AppRouter />
      </LayoutShell>
    </>
  );
};

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <PlatformProvider>
        <AppShellWithEffects />
      </PlatformProvider>
    </MotionConfig>
  );
}

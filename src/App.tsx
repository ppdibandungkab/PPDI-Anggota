import React, { Suspense, lazy, useState } from 'react';
import { PPDIProvider, usePPDI } from './context/PPDIContext';
import { LoginForm } from './components/LoginForm';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { AnggotaFullDetail, RegulasiItem } from './types/ppdi';

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await factory();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      return factory();
    }
  });
}

const PublicRegistrationForm = lazyWithRetry(() =>
  import('./components/PublicRegistrationForm').then((m) => ({ default: m.PublicRegistrationForm }))
);
const DashboardView = lazyWithRetry(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const AnggotaListView = lazyWithRetry(() =>
  import('./components/AnggotaListView').then((m) => ({ default: m.AnggotaListView }))
);
const JabatanVerificationView = lazyWithRetry(() =>
  import('./components/JabatanVerificationView').then((m) => ({ default: m.JabatanVerificationView }))
);
const EKTAView = lazyWithRetry(() =>
  import('./components/EKTAView').then((m) => ({ default: m.EKTAView }))
);
const RetirementAlertView = lazyWithRetry(() =>
  import('./components/RetirementAlertView').then((m) => ({ default: m.RetirementAlertView }))
);
const ArsipSKView = lazyWithRetry(() =>
  import('./components/ArsipSKView').then((m) => ({ default: m.ArsipSKView }))
);
const IuranView = lazyWithRetry(() =>
  import('./components/IuranView').then((m) => ({ default: m.IuranView }))
);
const SqlSchemaView = lazyWithRetry(() =>
  import('./components/SqlSchemaView').then((m) => ({ default: m.SqlSchemaView }))
);
const UserSettingsView = lazyWithRetry(() =>
  import('./components/UserSettingsView').then((m) => ({ default: m.UserSettingsView }))
);
const RoleManagementView = lazyWithRetry(() =>
  import('./components/RoleManagementView').then((m) => ({ default: m.RoleManagementView }))
);
const AppSettingsView = lazyWithRetry(() =>
  import('./components/AppSettingsView').then((m) => ({ default: m.AppSettingsView }))
);
const PendaftaranApprovalView = lazyWithRetry(() =>
  import('./components/PendaftaranApprovalView').then((m) => ({ default: m.PendaftaranApprovalView }))
);
const AnggotaFormModal = lazyWithRetry(() =>
  import('./components/AnggotaFormModal').then((m) => ({ default: m.AnggotaFormModal }))
);
const AnggotaDetailModal = lazyWithRetry(() =>
  import('./components/AnggotaDetailModal').then((m) => ({ default: m.AnggotaDetailModal }))
);
const PublicVerifyModal = lazyWithRetry(() =>
  import('./components/PublicVerifyModal').then((m) => ({ default: m.PublicVerifyModal }))
);
const DbConnectionModal = lazyWithRetry(() =>
  import('./components/DbConnectionModal').then((m) => ({ default: m.DbConnectionModal }))
);
const DbSettingsView = lazyWithRetry(() =>
  import('./components/DbSettingsView').then((m) => ({ default: m.DbSettingsView }))
);
const TelemetrySettingsView = lazyWithRetry(() =>
  import('./components/TelemetrySettingsView').then((m) => ({ default: m.TelemetrySettingsView }))
);
const WhatsAppSettingsView = lazyWithRetry(() =>
  import('./components/WhatsAppSettingsView').then((m) => ({ default: m.WhatsAppSettingsView }))
);
const StatistikWilayahView = lazyWithRetry(() =>
  import('./components/StatistikWilayahView').then((m) => ({ default: m.StatistikWilayahView }))
);
const LogAktivitasView = lazyWithRetry(() =>
  import('./components/LogAktivitasView').then((m) => ({ default: m.LogAktivitasView }))
);
const ChangePasswordModal = lazyWithRetry(() =>
  import('./components/ChangePasswordModal').then((m) => ({ default: m.ChangePasswordModal }))
);
const PustakaRegulasiView = lazyWithRetry(() =>
  import('./components/PustakaRegulasiView').then((m) => ({ default: m.PustakaRegulasiView }))
);
const PublicRegulasiModal = lazyWithRetry(() =>
  import('./components/PublicRegulasiModal').then((m) => ({ default: m.PublicRegulasiModal }))
);

const PageLoadingFallback: React.FC = () => (
  <div className="flex items-center justify-center py-20 text-xs text-neutral-500">
    <div className="flex items-center gap-2.5 px-4 py-2.5 bg-white rounded-xl border border-neutral-200 shadow-2xs">
      <div className="w-4 h-4 rounded-full border-2 border-emerald-700 border-t-transparent animate-spin" />
      <span className="font-medium text-neutral-700">Memuat modul...</span>
    </div>
  </div>
);

const MainAppContent: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    isAuthenticated,
    isDbModalOpen,
    setIsDbModalOpen,
    dbStatus,
    isCheckingDb,
    checkDbStatus,
    currentUser,
    isChangePasswordModalOpen,
    closeChangePasswordModal,
    mustChangeDefaultPassword,
  } = usePPDI();

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isRegistrationModalOpen, setIsRegistrationModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<AnggotaFullDetail | null>(null);
  const [detailMember, setDetailMember] = useState<AnggotaFullDetail | null>(null);
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);
  const [verifyInitialQuery, setVerifyInitialQuery] = useState('');
  const [isPublicRegulasiOpen, setIsPublicRegulasiOpen] = useState(false);
  const [publicRegulasiInitialItem, setPublicRegulasiInitialItem] = useState<RegulasiItem | null>(null);
  const [selectedKtaMemberId, setSelectedKtaMemberId] = useState<string>('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSidebarPinned, setIsSidebarPinned] = useState(false);


  // Auto-detect if visitor opened a short URL (/v/:token) or verification link
  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const pathname = window.location.pathname;
      const search = window.location.search;
      if (pathname.includes('/v/')) {
        const token = pathname.split('/v/')[1]?.split('?')[0]?.split('#')[0];
        if (token) {
          setVerifyInitialQuery(token);
          setIsVerifyModalOpen(true);
        }
      } else if (
        search.includes('v=') ||
        search.includes('token=') ||
        search.includes('verify=') ||
        search.includes('id_anggota=')
      ) {
        const params = new URLSearchParams(search);
        const token = params.get('v') || params.get('token') || params.get('id_anggota');
        if (token) {
          setVerifyInitialQuery(token);
        }
        if (token || params.get('verify')) {
          setIsVerifyModalOpen(true);
        }
      } else if (pathname.includes('/regulasi') || search.includes('regulasi=')) {
        setIsPublicRegulasiOpen(true);
      }
    }
  }, []);

  const handleOpenAddModal = () => {
    setEditingMember(null);
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (member: AnggotaFullDetail) => {
    setEditingMember(member);
    setIsAddModalOpen(true);
  };

  const handleOpenDetailModal = (member: AnggotaFullDetail) => {
    setDetailMember(member);
  };

  const handleSelectForKTA = (member: AnggotaFullDetail) => {
    setSelectedKtaMemberId(member.anggota.id_anggota);
    setActiveTab('ekta');
  };

  const handleOpenVerifyModalWithQuery = (query?: string) => {
    if (query) setVerifyInitialQuery(query);
    setIsVerifyModalOpen(true);
  };

  // Close topmost active App-level modal when pressing Escape
  React.useEffect(() => {
    const handleGlobalEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isChangePasswordModalOpen && !mustChangeDefaultPassword) {
        e.preventDefault();
        closeChangePasswordModal();
      } else if (isVerifyModalOpen) {
        e.preventDefault();
        setIsVerifyModalOpen(false);
      } else if (isPublicRegulasiOpen) {
        e.preventDefault();
        setIsPublicRegulasiOpen(false);
        setPublicRegulasiInitialItem(null);
      } else if (isDbModalOpen) {
        e.preventDefault();
        setIsDbModalOpen(false);
      } else if (detailMember) {
        e.preventDefault();
        setDetailMember(null);
      } else if (isAddModalOpen) {
        e.preventDefault();
        setIsAddModalOpen(false);
        setEditingMember(null);
      } else if (isRegistrationModalOpen) {
        e.preventDefault();
        setIsRegistrationModalOpen(false);
      }
    };

    window.addEventListener('keydown', handleGlobalEsc);
    return () => window.removeEventListener('keydown', handleGlobalEsc);
  }, [
    isChangePasswordModalOpen,
    mustChangeDefaultPassword,
    closeChangePasswordModal,
    isVerifyModalOpen,
    isPublicRegulasiOpen,
    isDbModalOpen,
    detailMember,
    isAddModalOpen,
    isRegistrationModalOpen,
  ]);

  if (!isAuthenticated) {
    return (
      <>
        <LoginForm
          onOpenPublicVerify={() => setIsRegistrationModalOpen(true)}
          onOpenPublicRegulasi={(initialItem) => {
            setPublicRegulasiInitialItem(initialItem || null);
            setIsPublicRegulasiOpen(true);
          }}
        />
        <Suspense fallback={null}>
          {isRegistrationModalOpen && (
            <PublicRegistrationForm
              isOpen={isRegistrationModalOpen}
              onClose={() => setIsRegistrationModalOpen(false)}
            />
          )}
          {isDbModalOpen && (
            <DbConnectionModal
              isOpen={isDbModalOpen}
              onClose={() => setIsDbModalOpen(false)}
            />
          )}
          {isVerifyModalOpen && (
            <PublicVerifyModal
              isOpen={isVerifyModalOpen}
              onClose={() => setIsVerifyModalOpen(false)}
              initialQuery={verifyInitialQuery}
            />
          )}
          {isPublicRegulasiOpen && (
            <PublicRegulasiModal
              isOpen={isPublicRegulasiOpen}
              onClose={() => {
                setIsPublicRegulasiOpen(false);
                setPublicRegulasiInitialItem(null);
              }}
              initialItem={publicRegulasiInitialItem}
            />
          )}
        </Suspense>
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-[#111113] flex flex-col font-sans relative selection:bg-[#FDE047] selection:text-[#064E3B]">
      {/* Background dot pattern */}
      <div className="bg-pattern fixed inset-0 pointer-events-none z-0 opacity-60 no-print" />

      {/* Top Header */}
      <Header
        onOpenAddModal={handleOpenAddModal}
        onOpenVerifyModal={() => handleOpenVerifyModalWithQuery()}
        onOpenDbModal={() => setIsDbModalOpen(true)}
        onSelectMemberProfile={handleOpenDetailModal}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
      />

      {/* Main Body Layout: Sidebar + Main Stage */}
      <div className={`relative z-10 flex-1 max-w-7xl w-full mx-auto flex flex-col md:flex-row print:max-w-none ${detailMember ? 'no-print' : ''}`}>
        {/* Navigation Sidebar */}
        <div className="no-print relative">
          <Sidebar
            onOpenVerifyModal={() => handleOpenVerifyModalWithQuery()}
            isOpen={sidebarOpen}
            setIsOpen={setSidebarOpen}
            isPinned={isSidebarPinned}
            setIsPinned={setIsSidebarPinned}
          />
        </div>

        {/* Content Viewport */}
        <main className={`flex-1 p-3 sm:p-6 lg:p-8 min-w-0 overflow-x-hidden print:p-0 print:overflow-visible ${!isSidebarPinned ? 'md:pl-9 print:pl-0' : ''}`}>
          <AppErrorBoundary resetKey={activeTab}>
          <Suspense fallback={<PageLoadingFallback />}>
            {activeTab === 'dashboard' && (
              <DashboardView
                onOpenAddModal={handleOpenAddModal}
                onOpenDetailModal={handleOpenDetailModal}
                onOpenEditModal={handleOpenEditModal}
              />
            )}
            {activeTab === 'pendaftaran' && (
              <PendaftaranApprovalView onOpenPublicForm={() => setIsRegistrationModalOpen(true)} />
            )}
            {activeTab === 'anggota' && (
              <AnggotaListView
                onOpenAddModal={handleOpenAddModal}
                onOpenDetailModal={handleOpenDetailModal}
                onOpenEditModal={handleOpenEditModal}
                onSelectForKTA={handleSelectForKTA}
                hasExternalModalOpen={
                  isAddModalOpen ||
                  Boolean(detailMember) ||
                  isVerifyModalOpen ||
                  isDbModalOpen ||
                  isRegistrationModalOpen ||
                  isChangePasswordModalOpen
                }
              />
            )}
            {activeTab === 'verifikasi-jabatan' && (
              <JabatanVerificationView
                onOpenDetailModal={handleOpenDetailModal}
                onOpenEditModal={handleOpenEditModal}
              />
            )}
            {activeTab === 'ekta' && (
              <EKTAView
                selectedMemberId={selectedKtaMemberId}
                onOpenVerifyModal={handleOpenVerifyModalWithQuery}
              />
            )}
            {activeTab === 'pensiun' && (
              <RetirementAlertView onOpenDetailModal={handleOpenDetailModal} />
            )}
            {activeTab === 'arsip' && <ArsipSKView onOpenDetailModal={handleOpenDetailModal} />}
            {activeTab === 'regulasi' && <PustakaRegulasiView />}
            {activeTab === 'iuran' && <IuranView />}
            {activeTab === 'log-aktivitas' && <LogAktivitasView />}
            {(activeTab === 'settings' || activeTab === 'settings-app') && <AppSettingsView />}
            {activeTab === 'settings-user' && <UserSettingsView />}
            {activeTab === 'settings-role' && <RoleManagementView />}
            {activeTab === 'settings-db' && <DbSettingsView />}
            {activeTab === 'settings-whatsapp' && <WhatsAppSettingsView />}
            {activeTab === 'settings-telemetry' && (
              <TelemetrySettingsView
                onOpenDbModal={() => setIsDbModalOpen(true)}
                onNavigateDbSettings={() => setActiveTab('settings-db')}
                pollIntervalMs={30000}
              />
            )}
            {activeTab === 'skema' && <SqlSchemaView />}
            {activeTab === 'statistik-wilayah' && <StatistikWilayahView />}
          </Suspense>
          </AppErrorBoundary>
        </main>
      </div>

      {/* Modals loaded on demand */}
      <Suspense fallback={null}>
        {/* Public Registration Form Modal (Accessible while logged in as well) */}
        {isRegistrationModalOpen && (
          <PublicRegistrationForm
            isOpen={isRegistrationModalOpen}
            onClose={() => setIsRegistrationModalOpen(false)}
          />
        )}

        {/* Add / Edit Member Modal */}
        {isAddModalOpen && (
          <AnggotaFormModal
            isOpen={isAddModalOpen}
            onClose={() => {
              setIsAddModalOpen(false);
              setEditingMember(null);
            }}
            editMember={editingMember}
          />
        )}

        {/* Detail Profile Drawer / Modal */}
        {Boolean(detailMember) && (
          <AnggotaDetailModal
            member={detailMember}
            isOpen={Boolean(detailMember)}
            onClose={() => setDetailMember(null)}
            onSelectForKTA={handleSelectForKTA}
          />
        )}

        {/* Database Connection & MySQL Status Modal */}
        {isDbModalOpen && (
          <DbConnectionModal
            isOpen={isDbModalOpen}
            onClose={() => setIsDbModalOpen(false)}
          />
        )}

        {/* Public KTA Verification Modal & QR Scan Result */}
        {isVerifyModalOpen && (
          <PublicVerifyModal
            isOpen={isVerifyModalOpen}
            onClose={() => setIsVerifyModalOpen(false)}
            initialQuery={verifyInitialQuery}
          />
        )}

        {/* Modal Popup Ganti Password Akun - Posisi Ditengah (Otomatis Aktif jika User Menggunakan Password Default) */}
        {isChangePasswordModalOpen && (
          <ChangePasswordModal
            isOpen={isChangePasswordModalOpen}
            onClose={closeChangePasswordModal}
            targetUser={currentUser}
            requireOldPassword={true}
            isDefaultPasswordMandatory={mustChangeDefaultPassword}
          />
        )}
      </Suspense>
    </div>
  );
};

export default function App() {
  return (
    <PPDIProvider>
      <MainAppContent />
    </PPDIProvider>
  );
}

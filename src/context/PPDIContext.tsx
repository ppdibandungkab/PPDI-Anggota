import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Anggota,
  RiwayatJabatan,
  KeanggotaanPPDI,
  IuranAnggota,
  RefDesa,
  RefKecamatan,
  RefJabatan,
  UserAccount,
  AnggotaFullDetail,
  StatusAktifJabatan,
  StatusKTA,
  StatusVerifikasiIuran,
  PendaftaranPerangkatDesa,
  AppSettings,
  DbStatusInfo,
  DbConnectionLogEntry,
  DEFAULT_ROLE_PERMISSIONS,
  ActivityLogEntry,
  AksiLog,
  UserRole,
  ArchivedPurnaRecord,
} from '../types/ppdi';
import { REF_KECAMATAN, REF_DESA, REF_JABATAN } from '../data/bandungWilayah';
import {
  INITIAL_ANGGOTA,
  INITIAL_RIWAYAT_JABATAN,
  INITIAL_KEANGGOTAAN_PPDI,
  INITIAL_IURAN,
  INITIAL_USERS,
} from '../data/initialData';
import {
  buildFullMember,
  generateNextKTA,
  safeFetchJson,
  updateFaviconAndTitle,
  getAuthToken,
  setAuthToken,
  clearAuthSessionStorage,
  isExemptFromPurnaTugas,
  parseCalendarDateParts,
  isApiRateLimited,
} from '../utils/ppdiHelpers';
import {
  PRIMARY_DEFAULT_PASSWORD,
  isKnownDefaultPassword,
  isDefaultPasswordRequired,
} from '../utils/authHelpers';
import { decodeKtaToken } from '../utils/qrCrypto';
import { checkUserPermission, sanitizeRolePermissions, PermissionAction } from '../utils/permissions';
import {
  readMemberBundleCache,
  writeMemberBundleCache,
  isMemberBundleCacheFresh,
  invalidateMemberBundleCache,
  readRefMasterCache,
  writeRefMasterCache,
  isRefMasterCacheFresh,
  invalidateRefMasterCache,
  clearAllMemberCaches,
} from '../utils/memberCache';
import {
  BrowserNotificationPermissionState,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  sendNewRegistrationBrowserNotification,
  sendTestBrowserNotification,
} from '../utils/browserNotifications';

interface PPDIContextType {
  // Role & Global Permissions
  hasPermission: (moduleId: string, action?: PermissionAction) => boolean;

  anggotaList: Anggota[];
  riwayatList: RiwayatJabatan[];
  keanggotaanList: KeanggotaanPPDI[];
  iuranList: IuranAnggota[];
  desaList: RefDesa[];
  kecamatanList: RefKecamatan[];
  jabatanList: RefJabatan[];
  users: UserAccount[];
  currentUser: UserAccount;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  arsipSubTab: 'sk' | 'purna';
  setArsipSubTab: (tab: 'sk' | 'purna') => void;
  selectedKecamatanFilter: string;
  setSelectedKecamatanFilter: (kecId: string) => void;
  fullMembers: AnggotaFullDetail[];
  visibleMembers: AnggotaFullDetail[];

  // Pengarsipan Otomatis Anggota Purna Tugas
  autoArchivePurnaEnabled: boolean;
  setAutoArchivePurnaEnabled: (enabled: boolean) => void;
  archivedPurnaMap: Record<string, ArchivedPurnaRecord>;
  archivedPurnaMembers: AnggotaFullDetail[];
  isMemberArchivedPurna: (member: AnggotaFullDetail) => boolean;
  archivePurnaMember: (member: AnggotaFullDetail, mode?: 'manual' | 'otomatis') => Promise<void>;
  unarchivePurnaMember: (idAnggota: string) => void;
  runAutoArchivePurnaTugas: () => Promise<number>;
  
  // Pendaftaran (Formulir Induk) & Approval Workflow
  pendaftaranList: PendaftaranPerangkatDesa[];
  visiblePendaftaran: PendaftaranPerangkatDesa[];
  pendingPendaftaranCount: number;
  submitPendaftaran: (data: any) => Promise<{ success: boolean; message: string; id_pendaftaran?: number }>;
  updatePendaftaran: (id: number, data: Partial<PendaftaranPerangkatDesa>) => Promise<{ success: boolean; message: string; pendaftaran?: PendaftaranPerangkatDesa }>;
  approvePendaftaran: (id: number, noKtaCustom?: string) => Promise<{ success: boolean; message: string; id_anggota?: number; no_kta?: string }>;
  rejectPendaftaran: (id: number, catatan: string) => Promise<{ success: boolean; message: string }>;
  deletePendaftaran: (id: number) => Promise<{ success: boolean; message: string }>;

  // Browser Notifications (Web Notifications API)
  browserNotifPermission: BrowserNotificationPermissionState;
  browserNotifEnabled: boolean;
  setBrowserNotifEnabled: (enabled: boolean) => void;
  requestBrowserNotifications: () => Promise<BrowserNotificationPermissionState>;
  testBrowserNotification: () => boolean;
  
  // User Management (CRUD)
  createUser: (data: Partial<UserAccount> & { password?: string }) => Promise<{ success: boolean; message: string }>;
  updateUser: (id: number, data: Partial<UserAccount> & { password?: string }) => Promise<{ success: boolean; message: string }>;
  deleteUser: (id: number) => Promise<{ success: boolean; message: string }>;
  changePassword: (params: {
    userId?: number;
    username?: string;
    oldPassword?: string;
    newPassword: string;
    requireOldPassword?: boolean;
  }) => Promise<{ success: boolean; message: string }>;
  isChangePasswordModalOpen: boolean;
  setIsChangePasswordModalOpen: (open: boolean) => void;
  mustChangeDefaultPassword: boolean;
  setMustChangeDefaultPassword: (must: boolean) => void;
  openChangePasswordModal: () => void;
  closeChangePasswordModal: () => void;

  // App Settings (Logo, Login Background, Branding)
  appSettings: AppSettings;
  updateAppSettings: (newSettings: Partial<AppSettings>) => Promise<{ success: boolean; message: string; settings?: AppSettings }>;
  updateChairmanSettings: (payload: {
    chairman_name?: string;
    chairman_title?: string;
    chairman_photo?: string;
    chairman_greeting?: string;
    remove_photo?: boolean;
  }) => Promise<{
    success: boolean;
    message: string;
    data?: Pick<AppSettings, 'chairman_name' | 'chairman_title' | 'chairman_photo' | 'chairman_greeting'>;
  }>;

  // Actions
  addAnggotaWithJobAndKta: (
    anggota: Omit<Anggota, 'id_anggota' | 'created_at' | 'updated_at'>,
    riwayat: {
      id_desa: string;
      id_jabatan: number;
      periode?: number | null;
      no_sk_pengangkatan: string;
      tgl_sk_pengangkatan: string;
      tmt_jabatan: string;
      file_sk?: string;
    },
    jabatanPengurus?: string
  ) => Promise<{ success: boolean; newId?: string; noKta: string }>;
  batchImportAnggota: (items: any[]) => Promise<{ success: boolean; insertedCount: number; skippedCount: number; skipped: any[]; message: string }>;
  bulkGenerateNipd: (options: {
    mode?: 'only_empty' | 'non_standard' | 'all';
    memberIds?: Array<string | number>;
    id_kecamatan?: string;
    id_desa?: string;
    id_jabatan?: string | number;
    defaultKadesPeriode?: 1 | 2 | 3 | null;
    dryRun?: boolean;
  }) => Promise<{
    success: boolean;
    dryRun: boolean;
    mode: string;
    summary: {
      totalScanned: number;
      eligible: number;
      updated: number;
      unchanged: number;
      skipped: number;
    };
    items: Array<{
      id_anggota: number;
      nik: string;
      nama_lengkap: string;
      id_jabatan: number | null;
      nama_jabatan: string;
      periode: number | null;
      nama_desa: string;
      nama_kecamatan: string;
      old_nipd: string;
      new_nipd: string | null;
      new_nipd_formatted: string | null;
      status: 'will_update' | 'updated' | 'unchanged' | 'skipped';
      reason: string;
    }>;
    message: string;
  }>;
  updateAnggota: (id: string | number, updated: Partial<Anggota>, jabatanPengurus?: string) => Promise<void>;
  updateKeanggotaanJabatan: (idAnggota: string | number, jabatanPengurus: string) => Promise<void>;
  deleteAnggota: (id: string | number) => Promise<{ success: boolean; message: string }>;
  addRiwayatJabatan: (data: Omit<RiwayatJabatan, 'id_riwayat'>) => Promise<void>;
  updateRiwayatJabatan: (idRiwayat: string | number, updated: Partial<RiwayatJabatan>) => Promise<void>;
  deleteRiwayatJabatan: (idRiwayat: string | number) => Promise<void>;
  updateRiwayatStatus: (idRiwayat: string | number, newStatus: StatusAktifJabatan) => Promise<void>;
  updateKTAStatus: (idAnggota: string | number, newStatus: StatusKTA) => Promise<void>;
  addIuran: (data: Omit<IuranAnggota, 'id_iuran'>) => Promise<void>;
  verifyIuran: (idIuran: string, newStatus: StatusVerifikasiIuran) => Promise<void>;
  switchUser: (userId: number) => void;
  resetAllData: () => void;
  refreshDataFromMySQL: (options?: { silent?: boolean; force?: boolean }) => Promise<void>;
  isSyncing: boolean;
  memberCacheUpdatedAt: number | null;
  invalidateMemberCache: () => void;
  
  // Authentication
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<{ success: boolean; message?: string }>;
  logout: (options?: { reason?: 'manual' | 'idle' }) => void;
  sessionExpiredNotice: string | null;
  clearSessionExpiredNotice: () => void;
  
  // MySQL Database Status & Hosting Diagnostics
  dbStatus: DbStatusInfo | null;
  isCheckingDb: boolean;
  initialDbCheckDone: boolean;
  dbAlertVisible: boolean;
  setDbAlertVisible: (visible: boolean) => void;
  isDbModalOpen: boolean;
  setIsDbModalOpen: (open: boolean) => void;
  checkDbStatus: (options?: { silent?: boolean }) => Promise<DbStatusInfo>;
  testCustomDbConnection: (config: { host?: string; port?: number; user?: string; password?: string; database?: string }) => Promise<any>;
  reconnectDb: (config?: any) => Promise<any>;
  saveDbEnvConfig: (config: any) => Promise<any>;
  initDbTables: () => Promise<{ success: boolean; message?: string }>;
  dbLogs: DbConnectionLogEntry[];
  addDbLogEntry: (entry: Omit<DbConnectionLogEntry, 'id' | 'timestamp'>) => void;
  clearDbLogs: () => void;

  // Audit Log Aktivitas Admin
  activityLogs: ActivityLogEntry[];
  addActivityLog: (
    entry: Omit<ActivityLogEntry, 'id' | 'timestamp' | 'user_id' | 'user_name' | 'user_role'> & {
      user_id?: number;
      user_name?: string;
      user_role?: UserRole;
    }
  ) => void;
  clearActivityLogs: () => void;

  // Verification lookup
  findMemberByKtaOrNik: (query: string) => AnggotaFullDetail | null;
}

const PPDIContext = createContext<PPDIContextType | undefined>(undefined);

const STORAGE_KEYS = {
  ANGGOTA: 'ppdi_bandung_anggota_db_v3',
  RIWAYAT: 'ppdi_bandung_riwayat_db_v3',
  KEANGGOTAAN: 'ppdi_bandung_keanggotaan_db_v3',
  IURAN: 'ppdi_bandung_iuran_db_v3',
  CURRENT_USER_ID: 'ppdi_bandung_curr_user_v3',
  AUTH: 'ppdi_bandung_auth_v3',
  SETTINGS: 'ppdi_app_settings_v2',
  ACTIVITY_LOGS: 'ppdi_activity_logs_v1',
  MUST_CHANGE_PASS: 'ppdi_must_change_pass_v1',
  USER_SESSION: 'ppdi_user_session_v1',
  LAST_ACTIVITY: 'ppdi_last_activity_at_v1',
  ARCHIVED_PURNA: 'ppdi_archived_purna_records_v1',
  UNARCHIVED_PURNA: 'ppdi_unarchived_purna_overrides_v1',
  AUTO_ARCHIVE_PURNA_ENABLED: 'ppdi_auto_archive_purna_enabled_v1',
};

const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 menit tidak aktif -> auto-logout
const IDLE_LOGOUT_NOTICE =
  'Sesi Anda telah berakhir secara otomatis karena tidak ada aktivitas selama 30 menit demi keamanan data anggota. Silakan login kembali.';

function isUserActivelyEditingForm(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function readCachedUserSession(): UserAccount | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.USER_SESSION);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.id_user) return parsed as UserAccount;
  } catch (_) {}
  return null;
}

function persistUserSessionSnapshot(user?: Partial<UserAccount> | null): void {
  try {
    if (!user || !user.id_user) return;
    const snapshot: UserAccount = {
      id_user: user.id_user,
      username: user.username || '',
      email: user.email || '',
      nama: user.nama || '',
      role: (user.role || 'Anggota') as UserRole,
      id_anggota: user.id_anggota,
      id_kecamatan: user.id_kecamatan,
      id_kecamatan_scope: user.id_kecamatan_scope,
      id_desa: user.id_desa,
      created_at: user.created_at,
      update_at: user.update_at || user.updated_at,
      updated_at: user.updated_at || user.update_at,
      is_default_password: isDefaultPasswordRequired(user),
    };
    localStorage.setItem(STORAGE_KEYS.USER_SESSION, JSON.stringify(snapshot));
  } catch (_) {}
}

function filterPendaftaranForUser(
  list: PendaftaranPerangkatDesa[],
  user?: UserAccount | null
): PendaftaranPerangkatDesa[] {
  if (!user) return list;
  const role = user.role;

  if (role === 'Superadmin_Kabupaten' || role === 'Admin_Kabupaten') {
    return list;
  }

  if (role === 'Admin_Kecamatan') {
    const userKecClean = (user.id_kecamatan || '').replace(/\./g, '').trim();
    if (!userKecClean) return list;
    return list.filter((p) => {
      const itemKecClean = (p.id_kecamatan || '').replace(/\./g, '').trim();
      const itemDesaClean = (p.id_desa || '').replace(/\./g, '').trim();
      return itemKecClean === userKecClean || (itemDesaClean.length >= 6 && itemDesaClean.startsWith(userKecClean));
    });
  }

  if (role === 'Admin_Desa') {
    const userDesaClean = (user.id_desa || '').replace(/\./g, '').trim();
    const userKecClean = (user.id_kecamatan || '').replace(/\./g, '').trim();
    return list.filter((p) => {
      const itemDesaClean = (p.id_desa || '').replace(/\./g, '').trim();
      if (userDesaClean && itemDesaClean === userDesaClean) return true;
      if (!userDesaClean && userKecClean) {
        const itemKecClean = (p.id_kecamatan || '').replace(/\./g, '').trim();
        return itemKecClean === userKecClean || itemDesaClean.startsWith(userKecClean);
      }
      return false;
    });
  }

  if (role === 'Anggota') {
    const userNik = user.id_anggota || user.username;
    return list.filter((p) => {
      if (userNik && p.nik === userNik) return true;
      if (user.email && p.email && p.email.toLowerCase() === user.email.toLowerCase()) return true;
      return false;
    });
  }

  return list;
}

const INITIAL_ACTIVITY_LOGS: ActivityLogEntry[] = [
  {
    id: 'log_init_1',
    timestamp: '05/11/2026, 14:30:15',
    user_id: 1,
    user_name: 'Administrator Kabupaten',
    user_role: 'Superadmin_Kabupaten',
    aksi: 'TAMBAH',
    modul: 'Data Induk Anggota',
    target_id: 'ANG-2026-001',
    target_nama: 'ASEP RIDWAN, S.IP',
    deskripsi: 'Menambahkan data anggota perangkat desa baru (Kec. Soreang, Desa Cingcin) dengan SK Pengangkatan No. 141/012/SK/2023.',
    ip_address: '127.0.0.1 (Sesi Lokal)',
  },
  {
    id: 'log_init_2',
    timestamp: '05/11/2026, 15:10:42',
    user_id: 1,
    user_name: 'Administrator Kabupaten',
    user_role: 'Superadmin_Kabupaten',
    aksi: 'APPROVE',
    modul: 'Registrasi & Approval',
    target_id: 'REG-320401',
    target_nama: 'DADANG HIDAYAT',
    deskripsi: 'Menyetujui pendaftaran perangkat desa (Kec. Banjaran) dan menerbitkan E-KTA No. 32.04.02.2001.0045.',
    ip_address: '127.0.0.1 (Sesi Lokal)',
  },
  {
    id: 'log_init_3',
    timestamp: '05/11/2026, 16:45:00',
    user_id: 1,
    user_name: 'Administrator Kabupaten',
    user_role: 'Superadmin_Kabupaten',
    aksi: 'EDIT',
    modul: 'Data Induk Anggota',
    target_id: 'ANG-2026-002',
    target_nama: 'SITI NURHALIZA, S.PD',
    deskripsi: 'Memperbarui informasi Jabatan Pengurus PPDI menjadi "Ketua Pengurus Kecamatan Soreang".',
    ip_address: '127.0.0.1 (Sesi Lokal)',
  },
  {
    id: 'log_init_4',
    timestamp: '05/11/2026, 17:22:10',
    user_id: 1,
    user_name: 'Administrator Kabupaten',
    user_role: 'Superadmin_Kabupaten',
    aksi: 'STATUS_KTA',
    modul: 'Status E-KTA',
    target_id: 'ANG-2026-003',
    target_nama: 'BUDI SANTOSO',
    deskripsi: 'Memperbarui status E-KTA dari "Pending" menjadi "Aktif".',
    ip_address: '127.0.0.1 (Sesi Lokal)',
  },
  {
    id: 'log_init_5',
    timestamp: '05/11/2026, 18:05:33',
    user_id: 1,
    user_name: 'Administrator Kabupaten',
    user_role: 'Superadmin_Kabupaten',
    aksi: 'IMPORT',
    modul: 'Data Induk Anggota',
    target_id: 'BATCH-EXCEL',
    target_nama: 'Impor Data Kolektif',
    deskripsi: 'Melakukan impor massal data perangkat desa dari berkas Excel spreadsheet.',
    ip_address: '127.0.0.1 (Sesi Lokal)',
  },
];

const DEFAULT_SETTINGS: AppSettings = {
  appName: 'PPDI KABUPATEN BANDUNG',
  appSubtitle: 'SISTEM INFORMASI DATABASE & E-KTA PERANGKAT DESA',
  logoUrl: '/logo_kabupaten_bandung.svg',
  watermarkLogoUrl: '',
  watermarkOpacity: 0.09,
  watermarkOpacityFront: 0.09,
  watermarkOpacityBack: 0.07,
  loginBackgroundType: 'preset_emerald',
  loginBackgroundImage: '',
  loginOverlayOpacity: '0.4',
  syncIntervalSeconds: 60,
  nilaiIuranDefault: 35000,
  chairman_name: 'Ketua PPDI Kabupaten Bandung',
  chairman_title: 'Ketua Pengurus Daerah PPDI Kabupaten Bandung',
  chairman_photo: '',
  chairman_greeting: '',
  rolePermissions: DEFAULT_ROLE_PERMISSIONS,
  whatsappSettings: {
    enabled: false,
    senderNumber: '',
    fonnteToken: '',
    webhookUrl: '',
    webhookSecret: '',
    autoReplyEnabled: true,
    countryCode: '62',
  },
};

export const PPDIProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Bersihkan data dummy legacy dari localStorage
  useEffect(() => {
    try {
      [
        'ppdi_bandung_anggota_v1',
        'ppdi_bandung_riwayat_v1',
        'ppdi_bandung_keanggotaan_v1',
        'ppdi_bandung_iuran_v1',
      ].forEach((k) => localStorage.removeItem(k));
    } catch (_) {}
  }, []);

  const initialMemberCacheRef = useRef(readMemberBundleCache());
  const initialRefCacheRef = useRef(readRefMasterCache());

  const [memberCacheUpdatedAt, setMemberCacheUpdatedAt] = useState<number | null>(
    () => initialMemberCacheRef.current?.updatedAt ?? null
  );

  const [anggotaList, setAnggotaList] = useState<Anggota[]>(() => {
    if (initialMemberCacheRef.current?.data.anggota.length) {
      return initialMemberCacheRef.current.data.anggota;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ANGGOTA);
      return saved ? JSON.parse(saved) : INITIAL_ANGGOTA;
    } catch (_) {
      return INITIAL_ANGGOTA;
    }
  });

  const [riwayatList, setRiwayatList] = useState<RiwayatJabatan[]>(() => {
    if (initialMemberCacheRef.current?.data.riwayat) {
      return initialMemberCacheRef.current.data.riwayat;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.RIWAYAT);
      return saved ? JSON.parse(saved) : INITIAL_RIWAYAT_JABATAN;
    } catch (_) {
      return INITIAL_RIWAYAT_JABATAN;
    }
  });

  const [keanggotaanList, setKeanggotaanList] = useState<KeanggotaanPPDI[]>(() => {
    if (initialMemberCacheRef.current?.data.keanggotaan) {
      return initialMemberCacheRef.current.data.keanggotaan;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.KEANGGOTAAN);
      return saved ? JSON.parse(saved) : INITIAL_KEANGGOTAAN_PPDI;
    } catch (_) {
      return INITIAL_KEANGGOTAAN_PPDI;
    }
  });

  const [iuranList, setIuranList] = useState<IuranAnggota[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.IURAN);
      return saved ? JSON.parse(saved) : INITIAL_IURAN;
    } catch (_) {
      return INITIAL_IURAN;
    }
  });

  const [desaList, setDesaList] = useState<RefDesa[]>(
    () => (initialRefCacheRef.current?.data.desa.length ? initialRefCacheRef.current.data.desa : REF_DESA)
  );
  const [kecamatanList, setKecamatanList] = useState<RefKecamatan[]>(
    () => (initialRefCacheRef.current?.data.kecamatan.length ? initialRefCacheRef.current.data.kecamatan : REF_KECAMATAN)
  );
  const [jabatanList, setJabatanList] = useState<RefJabatan[]>(
    () => (initialRefCacheRef.current?.data.jabatan.length ? initialRefCacheRef.current.data.jabatan : REF_JABATAN)
  );

  const [userList, setUserList] = useState<UserAccount[]>(() => {
    const cachedUser = readCachedUserSession();
    if (!cachedUser) return INITIAL_USERS;
    const existsIdx = INITIAL_USERS.findIndex((u) => u.id_user === cachedUser.id_user);
    if (existsIdx >= 0) {
      return INITIAL_USERS.map((u, idx) => (idx === existsIdx ? { ...u, ...cachedUser } : u));
    }
    return [...INITIAL_USERS, cachedUser];
  });
  const [hasLoadedUsersFromServer, setHasLoadedUsersFromServer] = useState<boolean>(false);

  const [mustChangeDefaultPassword, setMustChangeDefaultPassword] = useState<boolean>(() => {
    try {
      const cachedUser = readCachedUserSession();
      if (cachedUser) {
        return isDefaultPasswordRequired(cachedUser);
      }
      return false;
    } catch (_) {
      return false;
    }
  });

  const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState<boolean>(() => {
    try {
      const cachedUser = readCachedUserSession();
      if (cachedUser) {
        return isDefaultPasswordRequired(cachedUser);
      }
      return false;
    } catch (_) {
      return false;
    }
  });

  const openChangePasswordModal = useCallback(() => setIsChangePasswordModalOpen(true), []);
  const closeChangePasswordModal = useCallback(() => {
    setIsChangePasswordModalOpen((prev) => (mustChangeDefaultPassword ? prev : false));
  }, [mustChangeDefaultPassword]);
  const [pendaftaranList, setPendaftaranList] = useState<PendaftaranPerangkatDesa[]>([]);
  const [appSettings, setAppSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        const sanitizedLogo = parsed.logoUrl && parsed.logoUrl.includes('wikimedia.org')
          ? '/logo_kabupaten_bandung.svg'
          : (parsed.logoUrl || DEFAULT_SETTINGS.logoUrl);
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          logoUrl: sanitizedLogo,
          nilaiIuranDefault:
            Number.isFinite(Number(parsed.nilaiIuranDefault)) && Number(parsed.nilaiIuranDefault) > 0
              ? Math.round(Number(parsed.nilaiIuranDefault))
              : DEFAULT_SETTINGS.nilaiIuranDefault,
          rolePermissions: parsed.rolePermissions && Object.keys(parsed.rolePermissions).length > 0
            ? parsed.rolePermissions
            : DEFAULT_ROLE_PERMISSIONS,
          whatsappSettings: {
            ...DEFAULT_SETTINGS.whatsappSettings!,
            ...(parsed.whatsappSettings || {}),
          },
        };
      }
    } catch (_) {}
    return DEFAULT_SETTINGS;
  });

  const [currentUserId, setCurrentUserId] = useState<number>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.CURRENT_USER_ID);
    return saved ? Number(saved) : 1;
  });

  const initialIdleExpired = (() => {
    try {
      if (localStorage.getItem(STORAGE_KEYS.AUTH) !== 'true') return false;
      const lastRaw = localStorage.getItem(STORAGE_KEYS.LAST_ACTIVITY);
      if (!lastRaw) return false;
      const lastTs = Number(lastRaw);
      return Number.isFinite(lastTs) && lastTs > 0 && Date.now() - lastTs >= IDLE_TIMEOUT_MS;
    } catch {
      return false;
    }
  })();

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    if (initialIdleExpired) {
      try {
        clearAuthSessionStorage();
        localStorage.removeItem(STORAGE_KEYS.AUTH);
        localStorage.removeItem(STORAGE_KEYS.MUST_CHANGE_PASS);
        localStorage.removeItem(STORAGE_KEYS.USER_SESSION);
        localStorage.removeItem(STORAGE_KEYS.LAST_ACTIVITY);
        clearAllMemberCaches();
      } catch (_) {}
      return false;
    }
    return localStorage.getItem(STORAGE_KEYS.AUTH) === 'true';
  });

  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(() =>
    initialIdleExpired ? IDLE_LOGOUT_NOTICE : null
  );
  const clearSessionExpiredNotice = useCallback(() => setSessionExpiredNotice(null), []);
  const lastActivityAtRef = useRef<number>(Date.now());

  // Web Notifications API state & preferences
  const [browserNotifPermission, setBrowserNotifPermission] = useState<BrowserNotificationPermissionState>(() =>
    getBrowserNotificationPermission()
  );
  const [browserNotifEnabled, setBrowserNotifEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('ppdi_browser_notif_enabled');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const setBrowserNotifEnabled = useCallback((enabled: boolean) => {
    setBrowserNotifEnabledState(enabled);
    try {
      localStorage.setItem('ppdi_browser_notif_enabled', String(enabled));
    } catch {}
  }, []);

  useEffect(() => {
    const syncPerm = () => setBrowserNotifPermission(getBrowserNotificationPermission());
    window.addEventListener('focus', syncPerm);
    document.addEventListener('visibilitychange', syncPerm);
    return () => {
      window.removeEventListener('focus', syncPerm);
      document.removeEventListener('visibilitychange', syncPerm);
    };
  }, []);

  const [dbStatus, setDbStatus] = useState<DbStatusInfo | null>(() => {
    try {
      const savedCfg = localStorage.getItem('ppdi_saved_db_config');
      if (savedCfg) {
        const parsed = JSON.parse(savedCfg);
        return {
          success: false,
          status: 'Menghubungkan...',
          host: parsed.host || 'localhost',
          port: Number(parsed.port) || 3306,
          user: parsed.user || 'root',
          database: parsed.database || 'db_ppdi',
        };
      }
    } catch (_) {}
    return {
      success: false,
      status: 'Memeriksa Koneksi Database...',
      host: '',
      database: '',
      user: '',
    };
  });
  const [isCheckingDb, setIsCheckingDb] = useState<boolean>(true);
  const [initialDbCheckDone, setInitialDbCheckDone] = useState<boolean>(false);
  const [dbAlertVisible, setDbAlertVisible] = useState<boolean>(false);
  const [isDbModalOpen, setIsDbModalOpen] = useState<boolean>(false);

  const [dbLogs, setDbLogs] = useState<DbConnectionLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem('ppdi_db_connection_logs');
      return saved ? JSON.parse(saved) : [];
    } catch (_) {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('ppdi_db_connection_logs', JSON.stringify(dbLogs));
    } catch (_) {}
  }, [dbLogs]);

  const addDbLogEntry = (entry: Omit<DbConnectionLogEntry, 'id' | 'timestamp'>) => {
    setDbLogs((prev) => {
      // Prevent log spamming if latest entry has same type, success, host, and message
      if (prev.length > 0) {
        const last = prev[0];
        if (
          last.type === entry.type &&
          last.success === entry.success &&
          last.host === entry.host &&
          last.message === entry.message
        ) {
          return prev;
        }
      }

      const newLog: DbConnectionLogEntry = {
        id: 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        timestamp: new Date().toLocaleString('id-ID', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        ...entry,
      };
      return [newLog, ...prev].slice(0, 100);
    });
  };

  const clearDbLogs = () => {
    setDbLogs([]);
    localStorage.removeItem('ppdi_db_connection_logs');
  };

  const [isSyncing, setIsSyncing] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [selectedKecamatanFilter, setSelectedKecamatanFilter] = useState<string>('all');

  // Sync to localStorage as offline fallback
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.ANGGOTA, JSON.stringify(anggotaList));
  }, [anggotaList]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.RIWAYAT, JSON.stringify(riwayatList));
  }, [riwayatList]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.KEANGGOTAAN, JSON.stringify(keanggotaanList));
  }, [keanggotaanList]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.IURAN, JSON.stringify(iuranList));
  }, [iuranList]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER_ID, String(currentUserId));
  }, [currentUserId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(appSettings));
  }, [appSettings]);

  // Dynamically update document title & favicon generated from uploaded logo
  useEffect(() => {
    const title = `${appSettings.appName || 'PPDI KAB. BANDUNG'}${
      appSettings.appSubtitle ? ` - ${appSettings.appSubtitle}` : ' - Portal Keanggotaan'
    }`;
    updateFaviconAndTitle(appSettings.logoUrl, title);
  }, [appSettings.logoUrl, appSettings.appName, appSettings.appSubtitle]);

  // Signature refs to guarantee partial/no-op updates never trigger unnecessary React re-renders
  const lastSignaturesRef = useRef<Record<string, string>>({});
  const isRefreshInFlightRef = useRef<boolean>(false);
  const lastSettingsFetchAtRef = useRef<number>(0);
  const bgPollCycleRef = useRef<number>(0);
  const isChangePasswordOpenRef = useRef<boolean>(isChangePasswordModalOpen);
  useEffect(() => {
    isChangePasswordOpenRef.current = isChangePasswordModalOpen;
  }, [isChangePasswordModalOpen]);

  // Refs for non-disruptive Web Notifications registration detection
  const knownPendingPendaftaranIdsRef = useRef<Set<number> | null>(null);
  const knownPendingUserIdRef = useRef<number | null>(null);
  const isAuthenticatedRef = useRef<boolean>(isAuthenticated);
  const browserNotifEnabledRef = useRef<boolean>(browserNotifEnabled);
  const appSettingsRef = useRef<AppSettings>(appSettings);
  const desaListRef = useRef<RefDesa[]>(desaList);
  const kecamatanListRef = useRef<RefKecamatan[]>(kecamatanList);
  const currentUserRef = useRef<UserAccount | null>(null);

  useEffect(() => { isAuthenticatedRef.current = isAuthenticated; }, [isAuthenticated]);
  useEffect(() => { browserNotifEnabledRef.current = browserNotifEnabled; }, [browserNotifEnabled]);
  useEffect(() => { appSettingsRef.current = appSettings; }, [appSettings]);
  useEffect(() => { desaListRef.current = desaList; }, [desaList]);
  useEffect(() => { kecamatanListRef.current = kecamatanList; }, [kecamatanList]);

  const detectAndNotifyNewRegistrations = useCallback((allPend: PendaftaranPerangkatDesa[]) => {
    const user = currentUserRef.current;
    if (!isAuthenticatedRef.current || !user || user.role === 'Anggota') {
      return;
    }
    const canViewPendaftaran = checkUserPermission(
      user.role,
      'pendaftaran',
      'view',
      appSettingsRef.current.rolePermissions
    );
    if (!canViewPendaftaran) return;

    const scopedPending = filterPendaftaranForUser(allPend, user).filter(
      (p) => p.status_approval === 'Menunggu'
    );

    if (knownPendingUserIdRef.current !== user.id_user || knownPendingPendaftaranIdsRef.current === null) {
      knownPendingUserIdRef.current = user.id_user;
      knownPendingPendaftaranIdsRef.current = new Set(
        scopedPending.map((p) => Number(p.id_pendaftaran))
      );
      return;
    }

    const knownSet = knownPendingPendaftaranIdsRef.current;
    const newlyAdded = scopedPending.filter((p) => !knownSet.has(Number(p.id_pendaftaran)));
    scopedPending.forEach((p) => knownSet.add(Number(p.id_pendaftaran)));

    if (
      newlyAdded.length > 0 &&
      browserNotifEnabledRef.current &&
      getBrowserNotificationPermission() === 'granted'
    ) {
      const desaNameMap = new Map<string, string>();
      desaListRef.current.forEach((d) => {
        desaNameMap.set(d.id_desa, d.nama_desa);
        desaNameMap.set(d.id_desa.replace(/\./g, ''), d.nama_desa);
      });
      const kecamatanNameMap = new Map<string, string>();
      kecamatanListRef.current.forEach((k) => {
        kecamatanNameMap.set(k.id_kecamatan, k.nama_kecamatan);
        kecamatanNameMap.set(k.id_kecamatan.replace(/\./g, ''), k.nama_kecamatan);
      });

      sendNewRegistrationBrowserNotification({
        newRegistrations: newlyAdded,
        appName: appSettingsRef.current.appName,
        logoUrl: appSettingsRef.current.logoUrl,
        desaNameMap,
        kecamatanNameMap,
        onClick: () => setActiveTab('pendaftaran'),
      });
    }
  }, []);

  const invalidateMemberCache = useCallback(() => {
    invalidateMemberBundleCache();
    invalidateRefMasterCache();
    setMemberCacheUpdatedAt(null);
  }, []);

  // Fetch live data from remote MySQL database with TTL localStorage caching for rarely-changing member & ref data
  const refreshDataFromMySQL = useCallback(async (options?: { silent?: boolean; force?: boolean }) => {
    const isSilent = Boolean(options?.silent);
    const shouldForce = Boolean(options?.force) || !isSilent;

    // Avoid disturbing focused forms/inputs, hidden tabs, or rate-limited server during background polling
    if (
      isSilent &&
      (isUserActivelyEditingForm() ||
        isChangePasswordOpenRef.current ||
        (typeof document !== 'undefined' && document.hidden) ||
        isApiRateLimited() ||
        isRefreshInFlightRef.current)
    ) {
      return;
    }

    isRefreshInFlightRef.current = true;
    if (!isSilent) {
      setIsSyncing(true);
    }

    if (shouldForce) {
      invalidateMemberBundleCache();
    }

    const skipRefFetch = !shouldForce && isRefMasterCacheFresh();
    const skipMemberFetch = !shouldForce && isMemberBundleCacheFresh();
    const skipSettingsFetch =
      !shouldForce && Date.now() - lastSettingsFetchAtRef.current < 15000;

    try {
      const [refRes, angRes, iurRes, uRes, pendRes, setRes] = await Promise.allSettled([
        skipRefFetch ? Promise.resolve(null) : safeFetchJson('/api/ref/all'),
        skipMemberFetch ? Promise.resolve(null) : safeFetchJson('/api/anggota'),
        safeFetchJson('/api/iuran'),
        safeFetchJson('/api/users'),
        safeFetchJson('/api/pendaftaran'),
        skipSettingsFetch ? Promise.resolve(null) : safeFetchJson('/api/settings'),
      ]);

      // If user started typing while the network request was in-flight, defer DOM updates on silent poll
      if (isSilent && (isUserActivelyEditingForm() || isChangePasswordOpenRef.current)) {
        return;
      }

      const updateIfChanged = <T,>(key: string, nextVal: T, setter: React.Dispatch<React.SetStateAction<T>>) => {
        try {
          const nextSig = JSON.stringify(nextVal);
          if (lastSignaturesRef.current[key] === nextSig) {
            return;
          }
          lastSignaturesRef.current[key] = nextSig;
          setter(nextVal);
        } catch (_) {
          setter(nextVal);
        }
      };

      // 1. Process Master Wilayah & Jabatan (cached 60 min in localStorage)
      if (refRes.status === 'fulfilled' && refRes.value && refRes.value.ok && refRes.value.data?.success) {
        const nextKec = Array.isArray(refRes.value.data.kecamatan) ? refRes.value.data.kecamatan : [];
        const nextDesa = Array.isArray(refRes.value.data.desa) ? refRes.value.data.desa : [];
        const nextJab = Array.isArray(refRes.value.data.jabatan) ? refRes.value.data.jabatan : [];

        if (nextKec.length > 0) {
          updateIfChanged('kecamatan', nextKec, setKecamatanList);
        }
        if (nextDesa.length > 0) {
          updateIfChanged('desa', nextDesa, setDesaList);
        }
        if (nextJab.length > 0) {
          updateIfChanged('jabatan', nextJab, setJabatanList);
        }
        if (nextKec.length > 0 && nextDesa.length > 0) {
          writeRefMasterCache({ kecamatan: nextKec, desa: nextDesa, jabatan: nextJab });
        }
      }

      // 2. Process Anggota, Riwayat, Keanggotaan (cached 15 min in localStorage)
      if (angRes.status === 'fulfilled' && angRes.value && angRes.value.ok && angRes.value.data?.success) {
        const dbAnggota = (angRes.value.data.anggota || []).map((a: any) => ({
          ...a,
          id_anggota: String(a.id_anggota),
          nama_lengkap: (a.nama_lengkap || '').toUpperCase(),
        }));
        updateIfChanged('anggota', dbAnggota, setAnggotaList);

        const dbRiwayat = (angRes.value.data.riwayat || []).map((r: any) => ({
          ...r,
          id_riwayat: String(r.id_riwayat),
          id_anggota: String(r.id_anggota),
        }));
        updateIfChanged('riwayat', dbRiwayat, setRiwayatList);

        const dbKeanggotaan = (angRes.value.data.keanggotaan || []).map((k: any) => ({
          ...k,
          id_ppdi: String(k.id_ppdi),
          id_anggota: String(k.id_anggota),
        }));
        updateIfChanged('keanggotaan', dbKeanggotaan, setKeanggotaanList);

        const ts = writeMemberBundleCache({
          anggota: dbAnggota,
          riwayat: dbRiwayat,
          keanggotaan: dbKeanggotaan,
        });
        if (ts) {
          setMemberCacheUpdatedAt(ts);
        }
      }

      // 3. Process Iuran
      if (iurRes.status === 'fulfilled' && iurRes.value.ok && iurRes.value.data?.success) {
        const dbIuran = (iurRes.value.data.iuran || []).map((i: any) => ({
          ...i,
          id_iuran: String(i.id_iuran),
          id_anggota: String(i.id_anggota),
          jumlah: Number(i.jumlah),
        }));
        updateIfChanged('iuran', dbIuran, setIuranList);
      }

      // 4. Process Users (sync updated_at + is_default_password consistently)
      if (uRes.status === 'fulfilled' && uRes.value.ok && uRes.value.data?.success && Array.isArray(uRes.value.data.users)) {
        const mappedUsers: UserAccount[] = uRes.value.data.users.map((u: any) => {
          const normalizedTs = u.updated_at || u.update_at || undefined;
          const userObj: UserAccount = {
            ...u,
            nama: (u.nama || u.username).toUpperCase(),
            id_kecamatan: u.id_kecamatan_scope || u.id_kecamatan || undefined,
            id_desa: u.id_desa || undefined,
            updated_at: normalizedTs,
            update_at: normalizedTs,
            is_default_password: isDefaultPasswordRequired({
              ...u,
              updated_at: normalizedTs,
              update_at: normalizedTs,
            }),
          };
          return userObj;
        });
        updateIfChanged('users', mappedUsers, setUserList);
        setHasLoadedUsersFromServer(true);
      }

      // 5. Process Pendaftaran Perangkat Desa
      if (pendRes.status === 'fulfilled' && pendRes.value.ok && pendRes.value.data?.success && Array.isArray(pendRes.value.data.pendaftaran)) {
        const mappedPend = pendRes.value.data.pendaftaran.map((p: any) => ({
          ...p,
          nama_lengkap: (p.nama_lengkap || '').toUpperCase(),
        }));
        detectAndNotifyNewRegistrations(mappedPend);
        updateIfChanged('pendaftaran', mappedPend, setPendaftaranList);
      }

      // 6. Process Settings (only update React state if settings content truly changed)
      if (setRes.status === 'fulfilled' && setRes.value && setRes.value.ok && setRes.value.data?.success && setRes.value.data.settings) {
        lastSettingsFetchAtRef.current = Date.now();
        const incoming = setRes.value.data.settings;
        const incomingSig = JSON.stringify(incoming);
        if (lastSignaturesRef.current.settings !== incomingSig) {
          lastSignaturesRef.current.settings = incomingSig;
          setAppSettings((prev) => {
            const logo = incoming.logoUrl && incoming.logoUrl.includes('wikimedia.org')
              ? '/logo_kabupaten_bandung.svg'
              : (incoming.logoUrl || prev.logoUrl || '/logo_kabupaten_bandung.svg');
            const nextSettings: AppSettings = {
              ...DEFAULT_SETTINGS,
              ...prev,
              ...incoming,
              logoUrl: logo,
              nilaiIuranDefault:
                Number.isFinite(Number(incoming.nilaiIuranDefault)) && Number(incoming.nilaiIuranDefault) > 0
                  ? Math.round(Number(incoming.nilaiIuranDefault))
                  : Number.isFinite(Number(prev.nilaiIuranDefault)) && Number(prev.nilaiIuranDefault) > 0
                  ? Math.round(Number(prev.nilaiIuranDefault))
                  : DEFAULT_SETTINGS.nilaiIuranDefault,
              rolePermissions:
                incoming.rolePermissions && Object.keys(incoming.rolePermissions).length > 0
                  ? incoming.rolePermissions
                  : prev.rolePermissions && Object.keys(prev.rolePermissions).length > 0
                  ? prev.rolePermissions
                  : DEFAULT_ROLE_PERMISSIONS,
              whatsappSettings: {
                ...DEFAULT_SETTINGS.whatsappSettings!,
                ...(prev.whatsappSettings || {}),
                ...(incoming.whatsappSettings || {}),
              },
            };
            return JSON.stringify(prev) === JSON.stringify(nextSettings) ? prev : nextSettings;
          });
        }
      }
    } catch (err) {
      if (!isSilent) {
        console.warn('Gagal memuat langsung dari MySQL, menggunakan cache lokal:', err);
      }
    } finally {
      isRefreshInFlightRef.current = false;
      if (!isSilent) {
        setIsSyncing(false);
      }
    }
  }, []);

  // Cek status koneksi MySQL dan diagnosis hosting (supports silent background mode)
  const checkDbStatus = useCallback(async (options?: { silent?: boolean }): Promise<DbStatusInfo> => {
    const isSilent = Boolean(options?.silent);
    if (!isSilent) {
      setIsCheckingDb(true);
    }
    try {
      const fetchRes = await safeFetchJson<DbStatusInfo>('/api/db/status');
      if (fetchRes.ok && fetchRes.data && fetchRes.data.success) {
        const nextStatus = fetchRes.data;
        setDbStatus((prev) => {
          if (
            isSilent &&
            prev &&
            prev.success === nextStatus.success &&
            prev.status === nextStatus.status &&
            prev.host === nextStatus.host &&
            prev.port === nextStatus.port &&
            prev.database === nextStatus.database &&
            prev.tablesCount === nextStatus.tablesCount
          ) {
            return prev;
          }
          return nextStatus;
        });
        if (!isSilent) {
          addDbLogEntry({
            type: 'CHECK',
            success: true,
            host: nextStatus.host || 'localhost',
            port: nextStatus.port || 3306,
            database: nextStatus.database,
            latencyMs: nextStatus.latencyMs,
            message: `KONEKSI BERHASIL: Tersambung ke ${nextStatus.host}:${nextStatus.port || 3306} (${nextStatus.latencyMs} ms · ${nextStatus.tablesCount || 0} tabel SQL)`,
          });
        }
        return nextStatus;
      }

      if (fetchRes.status === 429 || fetchRes.data?.error === 'RATE_LIMITED') {
        return {
          success: false,
          status: 'Batas permintaan sementara tercapai',
          host: 'localhost',
          database: 'db_ppdi',
          user: 'root',
          code: 'HTTP_429',
          error: fetchRes.error || fetchRes.data?.message || 'Batas permintaan sementara tercapai. Mencoba ulang otomatis.',
        };
      }

      // If server returned error or HTML fallback
      const errorDetail = fetchRes.data?.error || fetchRes.error || fetchRes.data?.status || 'Gagal tersambung';
      const isHtmlOr404 = (fetchRes.error && (fetchRes.error.includes('HTML') || fetchRes.error.includes('404') || fetchRes.error.includes('Endpoint API'))) || fetchRes.status === 404;
      // Read saved local config as fallback if backend fetch failed
      let currentLocalHost = fetchRes.data?.host || '';
      let currentLocalDb = fetchRes.data?.database || '';
      let currentLocalUser = fetchRes.data?.user || '';
      let currentLocalPort = fetchRes.data?.port || 3306;
      try {
        const savedCfg = localStorage.getItem('ppdi_saved_db_config');
        if (savedCfg) {
          const parsed = JSON.parse(savedCfg);
          if (!currentLocalHost) currentLocalHost = parsed.host || 'localhost';
          if (!currentLocalDb) currentLocalDb = parsed.database || 'db_ppdi';
          if (!currentLocalUser) currentLocalUser = parsed.user || 'root';
          if (parsed.port) currentLocalPort = Number(parsed.port) || 3306;
        }
      } catch (_) {}

      const fallback: DbStatusInfo = {
        success: false,
        status: isHtmlOr404 ? 'Server Backend Node.js Belum Berjalan (404 / HTML)' : (fetchRes.data?.status || 'Koneksi Terputus / Timeout'),
        host: currentLocalHost || 'localhost',
        port: currentLocalPort,
        database: currentLocalDb || 'db_ppdi',
        user: currentLocalUser || 'root',
        error: errorDetail,
        code: fetchRes.data?.code || (fetchRes.status === 0 ? 'NETWORK_ERROR' : `HTTP_${fetchRes.status}`),
        hint: isHtmlOr404
          ? 'Endpoint API tidak ditemukan (404). Server backend Node.js (server.js) belum dijalankan di port 3000.'
          : (fetchRes.data?.hint || 'Gagal menghubungi database MySQL pada port 3306.'),
        diagnosis: isHtmlOr404
          ? 'Setelah "npm run build", Anda perlu menjalankan server backend Express: Jalankan "npm start" (atau "node server.js") di terminal server lokal Anda, lalu buka http://localhost:3000 di browser.'
          : (fetchRes.data?.diagnosis || 'Koneksi ke port 3306 diblokir firewall hosting atau kredensial database salah.'),
        hostingTips: isHtmlOr404
          ? [
              'Jalankan di terminal: npm start (atau node server.js)',
              'Buka browser di http://localhost:3000 (jangan buka file dist secara langsung tanpa server.js)',
              'Jika menggunakan Apache/XAMPP: aktifkan proxy /api ke http://127.0.0.1:3000 di .htaccess',
              'Pastikan file .env berada di direktori yang sama dengan server.js',
            ]
          : (fetchRes.data?.hostingTips || [
              'Pastikan file .env ada di hosting bersama server.js',
              'Pastikan di cPanel "Setup Node.js App" status aplikasi adalah "RUNNING"',
              'Jika di cPanel yang sama, ubah DB_HOST menjadi localhost',
              'Buka cPanel > Remote MySQL dan izinkan IP hosting atau masukkan %',
            ]),
      };
      setDbStatus(fallback);
      setDbAlertVisible(true);
      addDbLogEntry({
        type: 'CHECK',
        success: false,
        host: fallback.host || 'localhost',
        port: fallback.port || 3306,
        database: fallback.database,
        message: `KONEKSI GAGAL: ${fallback.status} - ${errorDetail}`,
        code: fallback.code,
      });
      return fallback;
    } catch (err: any) {
      let currentLocalHost = 'localhost';
      let currentLocalDb = 'db_ppdi';
      try {
        const savedCfg = localStorage.getItem('ppdi_saved_db_config');
        if (savedCfg) {
          const parsed = JSON.parse(savedCfg);
          currentLocalHost = parsed.host || 'localhost';
          currentLocalDb = parsed.database || 'db_ppdi';
        }
      } catch (_) {}

      const fallback: DbStatusInfo = {
        success: false,
        status: 'Koneksi Terputus / Timeout',
        host: currentLocalHost,
        port: 3306,
        database: currentLocalDb,
        user: 'root',
        error: err.message,
        code: 'NETWORK_ERROR',
        hint: 'Gagal menghubungi endpoint backend /api/db/status.',
        diagnosis: 'Koneksi ke server backend hosting gagal atau port 3306 diblokir firewall hosting.',
        hostingTips: [
          'Pastikan file .env ada di hosting bersama server.js',
          'Jika di cPanel yang sama, ubah DB_HOST menjadi localhost',
          'Buka cPanel > Remote MySQL dan izinkan IP hosting atau masukkan %',
        ],
      };
      setDbStatus(fallback);
      setDbAlertVisible(true);
      addDbLogEntry({
        type: 'CHECK',
        success: false,
        host: currentLocalHost,
        port: 3306,
        message: `NETWORK ERROR: ${err.message || 'Server backend tidak merespons'}`,
        code: 'NETWORK_ERROR',
      });
      return fallback;
    } finally {
      if (!isSilent) {
        setIsCheckingDb(false);
      }
      setInitialDbCheckDone(true);
    }
  }, []);

  const testCustomDbConnection = async (config: { host?: string; port?: number; user?: string; password?: string; database?: string }) => {
    try {
      const res = await safeFetchJson('/api/db/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      const data = res.data;
      addDbLogEntry({
        type: 'TEST',
        success: Boolean(data?.success),
        host: config.host || 'localhost',
        port: config.port || 3306,
        database: config.database,
        latencyMs: data?.latencyMs,
        message: data?.success
          ? `UJI KONEKSI SUCCESS: Tersambung ke ${config.host}:${config.port || 3306} (${data.latencyMs} ms)`
          : `UJI KONEKSI FAILED: ${data?.error || 'Gagal terhubung'}`,
        code: data?.code,
      });
      return data;
    } catch (err: any) {
      addDbLogEntry({
        type: 'TEST',
        success: false,
        host: config.host || 'localhost',
        port: config.port || 3306,
        database: config.database,
        message: `UJI KONEKSI ERROR: ${err.message}`,
        code: 'TEST_ERROR',
      });
      return { success: false, error: err.message, code: 'FETCH_ERROR' };
    }
  };

  const reconnectDb = async (config?: any) => {
    setIsCheckingDb(true);
    try {
      const res = await safeFetchJson('/api/db/reconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      });
      await checkDbStatus();
      if (res.data?.success) {
        await refreshDataFromMySQL();
      }
      addDbLogEntry({
        type: 'RECONNECT',
        success: Boolean(res.data?.success),
        host: dbStatus?.host || 'localhost',
        message: res.data?.success ? 'Reconnect berhasil!' : `Reconnect gagal: ${res.data?.error || 'Error'}`,
      });
      return res.data;
    } catch (err: any) {
      return { success: false, error: err.message };
    } finally {
      setIsCheckingDb(false);
    }
  };

  const saveDbEnvConfig = async (config: any) => {
    const cleanHost = config.host ? String(config.host).trim() : 'localhost';
    const cleanPort = Number(config.port) || 3306;
    const cleanUser = config.user ? String(config.user).trim() : 'root';
    const cleanDb = config.database ? String(config.database).trim() : 'db_ppdi';

    // 1. Store config in localStorage so user's form entries are preserved
    try {
      localStorage.setItem('ppdi_saved_db_config', JSON.stringify({
        host: cleanHost,
        port: cleanPort,
        user: cleanUser,
        database: cleanDb,
      }));
    } catch (_) {}

    // Immediately update local state representation
    setDbStatus((prev) => ({
      ...(prev || { success: false, status: 'Konfigurasi Tersimpan Lokal' }),
      host: cleanHost,
      port: cleanPort,
      user: cleanUser,
      database: cleanDb,
    }));

    try {
      const res = await safeFetchJson('/api/db/save-env', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });

      if (res.data?.success) {
        addDbLogEntry({
          type: 'SAVE_ENV',
          success: true,
          host: cleanHost,
          port: cleanPort,
          database: cleanDb,
          message: `File .env berhasil diperbarui di server (Host: ${cleanHost}, DB: ${cleanDb})`,
        });
        await checkDbStatus();
        await refreshDataFromMySQL();
        return {
          success: true,
          message: 'Konfigurasi .env berhasil disimpan ke server dan pool koneksi MySQL telah diperbarui!',
          data: res.data,
        };
      } else {
        const errMsg = res.data?.error || res.error || 'Server backend Node.js tidak terjangkau';
        addDbLogEntry({
          type: 'SAVE_ENV',
          success: true, // Local save succeeded
          host: cleanHost,
          port: cleanPort,
          database: cleanDb,
          message: `Konfigurasi tersimpan di penyimpanan browser (Local Storage). Catatan Server: ${errMsg}`,
        });

        return {
          success: true,
          savedLocally: true,
          message: `Konfigurasi (${cleanHost}) berhasil disimpan di penyimpanan browser (Local Storage)!`,
          error: errMsg,
        };
      }
    } catch (err: any) {
      const errMsg = err.message || 'Gagal tersambung ke endpoint server.js';
      addDbLogEntry({
        type: 'SAVE_ENV',
        success: true, // Local save succeeded
        host: cleanHost,
        port: cleanPort,
        database: cleanDb,
        message: `Konfigurasi tersimpan di penyimpanan browser (Local Storage). Server offline: ${errMsg}`,
      });
      return {
        success: true,
        savedLocally: true,
        message: `Konfigurasi (${cleanHost}) berhasil disimpan di penyimpanan browser!`,
        error: errMsg,
      };
    }
  };

  const initDbTables = async () => {
    try {
      const res = await safeFetchJson('/api/db/init-tables', { method: 'POST' });
      if (res.data?.success) {
        addDbLogEntry({
          type: 'INIT_TABLES',
          success: true,
          host: dbStatus?.host || 'localhost',
          message: 'Inisialisasi tabel SQL berhasil dijalankan!',
        });
        await checkDbStatus();
        await refreshDataFromMySQL();
      } else {
        addDbLogEntry({
          type: 'INIT_TABLES',
          success: false,
          host: dbStatus?.host || 'localhost',
          message: `Gagal inisialisasi tabel: ${res.data?.message || 'Error'}`,
        });
      }
      return res.data;
    } catch (err: any) {
      addDbLogEntry({
        type: 'INIT_TABLES',
        success: false,
        host: dbStatus?.host || 'localhost',
        message: `Error inisialisasi tabel: ${err.message}`,
      });
      return { success: false, message: err.message };
    }
  };

  // TRIGGER CEK KONEKSI SAAT PERTAMA MEMBUKA WEBSITE
  useEffect(() => {
    let isMounted = true;

    const loadPublicSettings = async () => {
      try {
        const setRes = await safeFetchJson('/api/settings');
        if (!isMounted) return;

        const incomingSettings =
          setRes.ok && setRes.data?.success && setRes.data?.settings
            ? setRes.data.settings
            : {};

        if (setRes.ok && setRes.data?.success && setRes.data?.settings) {
          lastSettingsFetchAtRef.current = Date.now();
        }

        let incomingChairman: Record<string, any> = {};
        if (
          !incomingSettings.chairman_name &&
          setRes.status !== 429 &&
          !isApiRateLimited()
        ) {
          const chairmanRes = await safeFetchJson('/api/settings/chairman');
          if (!isMounted) return;
          if (
            chairmanRes.ok &&
            chairmanRes.data?.success &&
            (chairmanRes.data?.data || chairmanRes.data?.settings)
          ) {
            incomingChairman = chairmanRes.data.data || chairmanRes.data.settings;
          }
        }

        const incoming = { ...incomingSettings, ...incomingChairman };
        if (Object.keys(incoming).length === 0) return;

        const sanitizedLogo =
          incoming.logoUrl && String(incoming.logoUrl).includes('wikimedia.org')
            ? '/logo_kabupaten_bandung.svg'
            : incoming.logoUrl || DEFAULT_SETTINGS.logoUrl;
        setAppSettings((prev) => {
          const nextSettings: AppSettings = {
            ...DEFAULT_SETTINGS,
            ...prev,
            ...incoming,
            logoUrl: sanitizedLogo,
            nilaiIuranDefault:
              Number.isFinite(Number(incoming.nilaiIuranDefault)) && Number(incoming.nilaiIuranDefault) > 0
                ? Math.round(Number(incoming.nilaiIuranDefault))
                : Number.isFinite(Number(prev.nilaiIuranDefault)) && Number(prev.nilaiIuranDefault) > 0
                ? Math.round(Number(prev.nilaiIuranDefault))
                : DEFAULT_SETTINGS.nilaiIuranDefault,
            rolePermissions:
              incoming.rolePermissions && Object.keys(incoming.rolePermissions).length > 0
                ? incoming.rolePermissions
                : prev.rolePermissions && Object.keys(prev.rolePermissions).length > 0
                ? prev.rolePermissions
                : DEFAULT_ROLE_PERMISSIONS,
            whatsappSettings: {
              ...DEFAULT_SETTINGS.whatsappSettings!,
              ...(prev.whatsappSettings || {}),
              ...(incoming.whatsappSettings || {}),
            },
          };
          if (JSON.stringify(prev) === JSON.stringify(nextSettings)) return prev;
          try {
            localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(nextSettings));
          } catch (_) {}
          return nextSettings;
        });
      } catch (_) {}
    };

    const runStartupCheck = async () => {
      await loadPublicSettings();
      if (!isMounted) return;
      const statusRes = await checkDbStatus();
      if (isMounted) {
        if (statusRes && statusRes.success) {
          setDbAlertVisible(false);
          setIsDbModalOpen(false);
          await refreshDataFromMySQL({ silent: true });
        } else if (statusRes?.code === 'HTTP_429' || statusRes?.code === 'RATE_LIMITED') {
          // Temporary rate limit from proxy — keep cached data visible without popping DB error modal
          setDbAlertVisible(false);
        } else {
          console.warn('[PPDI] MySQL Belum Terkoneksi di Hosting:', statusRes?.error || statusRes?.status);
          setDbAlertVisible(true);
          setIsDbModalOpen(true);
        }
      }
    };

    runStartupCheck();

    return () => {
      isMounted = false;
    };
  }, [checkDbStatus, refreshDataFromMySQL]);

  // Isolated non-disruptive background polling respecting appSettings.syncIntervalSeconds
  useEffect(() => {
    const intervalSeconds = Math.max(30, Number(appSettings.syncIntervalSeconds) || 60);
    const intervalMs = intervalSeconds * 1000;

    const intervalId = setInterval(() => {
      if ((typeof document !== 'undefined' && document.hidden) || isApiRateLimited()) {
        return;
      }
      bgPollCycleRef.current += 1;
      if (bgPollCycleRef.current % 3 === 0) {
        checkDbStatus({ silent: true });
      }
      refreshDataFromMySQL({ silent: true });
    }, intervalMs);

    return () => {
      clearInterval(intervalId);
    };
  }, [appSettings.syncIntervalSeconds, checkDbStatus, refreshDataFromMySQL]);

  const currentUser = useMemo(() => {
    return userList.find((u) => u.id_user === currentUserId) || userList[0] || INITIAL_USERS[0];
  }, [userList, currentUserId]);

  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  // Reset notification baseline when active user changes so account switching never triggers stale alerts
  useEffect(() => {
    if (knownPendingUserIdRef.current !== null && currentUser?.id_user !== knownPendingUserIdRef.current) {
      knownPendingPendaftaranIdsRef.current = null;
    }
  }, [currentUser?.id_user]);

  // Global centralized permission evaluation hook
  const hasPermission = useCallback(
    (moduleId: string, action: PermissionAction = 'view'): boolean => {
      return checkUserPermission(currentUser?.role, moduleId, action, appSettings.rolePermissions);
    },
    [currentUser?.role, appSettings.rolePermissions]
  );

  // Lightweight 15-second registration watcher for real-time Web Notifications
  useEffect(() => {
    if (!isAuthenticated || !currentUser || currentUser.role === 'Anggota') {
      return;
    }
    if (!hasPermission('pendaftaran', 'view')) {
      return;
    }

    const pollPendaftaranWatcher = async () => {
      if ((typeof document !== 'undefined' && document.hidden) || isApiRateLimited()) {
        return;
      }
      try {
        const res = await safeFetchJson<any>('/api/pendaftaran');
        if (res.ok && res.data?.success && Array.isArray(res.data.pendaftaran)) {
          const mappedPend: PendaftaranPerangkatDesa[] = res.data.pendaftaran.map((p: any) => ({
            ...p,
            nama_lengkap: (p.nama_lengkap || '').toUpperCase(),
          }));
          // Trigger browser notification directly without disrupting active form inputs
          detectAndNotifyNewRegistrations(mappedPend);

          if (!isUserActivelyEditingForm() && !isChangePasswordOpenRef.current) {
            const nextSig = JSON.stringify(mappedPend);
            if (lastSignaturesRef.current.pendaftaran !== nextSig) {
              lastSignaturesRef.current.pendaftaran = nextSig;
              setPendaftaranList(mappedPend);
            }
          }
        }
      } catch {
        // Ignore silent watcher errors
      }
    };

    const watcherId = setInterval(pollPendaftaranWatcher, 45000);
    return () => clearInterval(watcherId);
  }, [isAuthenticated, currentUser?.id_user, currentUser?.role, hasPermission, detectAndNotifyNewRegistrations]);

  const requestBrowserNotifications = useCallback(async (): Promise<BrowserNotificationPermissionState> => {
    const result = await requestBrowserNotificationPermission();
    setBrowserNotifPermission(result);
    if (result === 'granted') {
      setBrowserNotifEnabled(true);
    }
    return result;
  }, [setBrowserNotifEnabled]);

  const testBrowserNotification = useCallback((): boolean => {
    const currentPerm = getBrowserNotificationPermission();
    setBrowserNotifPermission(currentPerm);
    if (currentPerm !== 'granted') return false;
    return sendTestBrowserNotification(
      appSettings.appName,
      appSettings.logoUrl,
      () => setActiveTab('pendaftaran')
    );
  }, [appSettings.appName, appSettings.logoUrl]);

  // Sync auth context headers and persist session snapshot (only when matched / loaded from server)
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.id_user !== currentUserId && !hasLoadedUsersFromServer) return;
    try {
      localStorage.setItem('ppdi_current_user_id', String(currentUser.id_user));
      localStorage.setItem('ppdi_current_user_role', currentUser.role);
      localStorage.setItem('ppdi_current_user_name', currentUser.nama || currentUser.username || '');
      if (isAuthenticated && (hasLoadedUsersFromServer || initialDbCheckDone)) {
        persistUserSessionSnapshot(currentUser);
      }
    } catch (_) {}
  }, [
    currentUser?.id_user,
    currentUserId,
    currentUser?.role,
    currentUser?.updated_at,
    currentUser?.update_at,
    currentUser?.is_default_password,
    isAuthenticated,
    hasLoadedUsersFromServer,
    initialDbCheckDone,
  ]);

  // Adjust kecamatan filter ONLY when active user identity or role changes (never on background sync)
  useEffect(() => {
    if (currentUser?.role === 'Admin_Kecamatan' && currentUser.id_kecamatan) {
      setSelectedKecamatanFilter(currentUser.id_kecamatan);
    } else if (currentUser?.role === 'Superadmin_Kabupaten') {
      setSelectedKecamatanFilter('all');
    }
  }, [currentUser?.id_user, currentUser?.role, currentUser?.id_kecamatan]);

  // Validasi konsisten status penggantian password dengan data terbaru DB saat inisialisasi / refresh
  useEffect(() => {
    if (!isAuthenticated || !currentUser) return;
    // Saat DB online atau target user belum ditemukan di daftar lokal, tunggu verifikasi /api/users selesai
    const awaitingLiveUsers =
      !hasLoadedUsersFromServer &&
      (!initialDbCheckDone || dbStatus?.success === true || currentUser.id_user !== currentUserId);
    if (awaitingLiveUsers) return;

    const needsPasswordChange = isDefaultPasswordRequired(currentUser);

    if (needsPasswordChange) {
      setMustChangeDefaultPassword(true);
      setIsChangePasswordModalOpen(true);
      try {
        localStorage.setItem(STORAGE_KEYS.MUST_CHANGE_PASS, 'true');
      } catch (_) {}
    } else {
      setMustChangeDefaultPassword(false);
      try {
        localStorage.removeItem(STORAGE_KEYS.MUST_CHANGE_PASS);
      } catch (_) {}
      // Tutup modal wajib jika sebelumnya terbuka karena kondisi default password sementara saat startup
      if (mustChangeDefaultPassword) {
        setIsChangePasswordModalOpen(false);
      }
    }
  }, [
    isAuthenticated,
    hasLoadedUsersFromServer,
    initialDbCheckDone,
    dbStatus?.success,
    currentUserId,
    currentUser?.id_user,
    currentUser?.password,
    currentUser?.updated_at,
    currentUser?.update_at,
    currentUser?.is_default_password,
    mustChangeDefaultPassword,
  ]);

  // Audit Log Aktivitas Admin State & Persistence
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ACTIVITY_LOGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return INITIAL_ACTIVITY_LOGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ACTIVITY_LOGS, JSON.stringify(activityLogs));
    } catch (_) {}
  }, [activityLogs]);

  const addActivityLog = useCallback(
    (
      entry: Omit<ActivityLogEntry, 'id' | 'timestamp' | 'user_id' | 'user_name' | 'user_role'> & {
        user_id?: number;
        user_name?: string;
        user_role?: UserRole;
      }
    ) => {
      const nowFormatted = new Date().toLocaleString('id-ID', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const newLog: ActivityLogEntry = {
        id: 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        timestamp: nowFormatted,
        user_id: entry.user_id ?? currentUser?.id_user ?? 1,
        user_name: entry.user_name ?? currentUser?.nama ?? 'Administrator',
        user_role: entry.user_role ?? currentUser?.role ?? 'Superadmin_Kabupaten',
        aksi: entry.aksi,
        modul: entry.modul,
        target_id: entry.target_id,
        target_nama: entry.target_nama,
        deskripsi: entry.deskripsi,
        ip_address: entry.ip_address || '127.0.0.1 (Sesi Lokal)',
      };

      setActivityLogs((prev) => [newLog, ...prev].slice(0, 500));
    },
    [currentUser]
  );

  const clearActivityLogs = useCallback(() => {
    setActivityLogs([]);
    localStorage.removeItem(STORAGE_KEYS.ACTIVITY_LOGS);
  }, []);

  // Realtime local date key so age & remaining tenure automatically refresh across midnight
  const [currentDateKey, setCurrentDateKey] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  });

  useEffect(() => {
    const checkDateRollover = () => {
      const now = new Date();
      const nextKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
      setCurrentDateKey((prev) => (prev === nextKey ? prev : nextKey));
    };
    const intervalId = window.setInterval(checkDateRollover, 60000);
    window.addEventListener('focus', checkDateRollover);
    document.addEventListener('visibilitychange', checkDateRollover);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkDateRollover);
      document.removeEventListener('visibilitychange', checkDateRollover);
    };
  }, []);

  // Computed full details for all members
  const fullMembers = useMemo(() => {
    return anggotaList.map((ang) =>
      buildFullMember(
        ang,
        riwayatList,
        keanggotaanList,
        desaList,
        kecamatanList,
        jabatanList,
        iuranList
      )
    );
  }, [anggotaList, riwayatList, keanggotaanList, desaList, kecamatanList, jabatanList, iuranList, currentDateKey]);

  // Filtered members based on role & active kecamatan selector
  const visibleMembers = useMemo(() => {
    if (currentUser.role === 'Anggota') {
      const userNik = currentUser.id_anggota || currentUser.username;
      return fullMembers.filter((m) => m.anggota.id_anggota === currentUser.id_anggota || m.anggota.nik === userNik);
    }
    if (currentUser.role === 'Admin_Desa') {
      const cleanUserDesa = (currentUser.id_desa || '').replace(/\./g, '').trim();
      const cleanUserKec = (currentUser.id_kecamatan || '').replace(/\./g, '').trim();
      return fullMembers.filter((m) => {
        const itemDesa = (m.desa?.id_desa || m.jabatanTerkini?.id_desa || '').replace(/\./g, '').trim();
        if (cleanUserDesa && itemDesa === cleanUserDesa) return true;
        if (!cleanUserDesa && cleanUserKec) {
          const itemKec = (m.kecamatan?.id_kecamatan || m.desa?.id_kecamatan || '').replace(/\./g, '').trim();
          return itemKec === cleanUserKec || (itemDesa.length >= 6 && itemDesa.startsWith(cleanUserKec));
        }
        return false;
      });
    }
    if (currentUser.role === 'Admin_Kecamatan' && currentUser.id_kecamatan) {
      const cleanUserKec = currentUser.id_kecamatan.replace(/\./g, '').trim();
      return fullMembers.filter((m) => {
        const itemKec = (m.kecamatan?.id_kecamatan || m.desa?.id_kecamatan || '').replace(/\./g, '').trim();
        const itemDesa = (m.desa?.id_desa || m.jabatanTerkini?.id_desa || '').replace(/\./g, '').trim();
        return itemKec === cleanUserKec || (itemDesa.length >= 6 && itemDesa.startsWith(cleanUserKec));
      });
    }
    if (selectedKecamatanFilter !== 'all') {
      const cleanFilter = selectedKecamatanFilter.replace(/\./g, '').trim();
      return fullMembers.filter(
        (m) =>
          (m.kecamatan?.id_kecamatan || '').replace(/\./g, '').trim() === cleanFilter ||
          (m.desa?.id_kecamatan || '').replace(/\./g, '').trim() === cleanFilter
      );
    }
    return fullMembers;
  }, [fullMembers, currentUser, selectedKecamatanFilter]);

  // Filtered pendaftaran based on user role & territory
  const visiblePendaftaran = useMemo(() => {
    return filterPendaftaranForUser(pendaftaranList, currentUser);
  }, [pendaftaranList, currentUser]);

  const pendingPendaftaranCount = useMemo(() => {
    return visiblePendaftaran.filter((p) => p.status_approval === 'Menunggu').length;
  }, [visiblePendaftaran]);

  // -----------------------------------------------------------------
  // PENGARSIPAN OTOMATIS ANGGOTA PURNA TUGAS -> MODUL ARSIP
  // -----------------------------------------------------------------
  const [arsipSubTab, setArsipSubTab] = useState<'sk' | 'purna'>('sk');

  const [autoArchivePurnaEnabled, setAutoArchivePurnaEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.AUTO_ARCHIVE_PURNA_ENABLED);
      if (saved === 'false') return false;
      return true; // Default aktif agar anggota purna tugas otomatis masuk ke modul Arsip
    } catch {
      return true;
    }
  });

  const [archivedPurnaMap, setArchivedPurnaMap] = useState<Record<string, ArchivedPurnaRecord>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ARCHIVED_PURNA);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  });

  const [unarchivedOverrideMap, setUnarchivedOverrideMap] = useState<Record<string, true>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.UNARCHIVED_PURNA);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  });

  const autoArchiveRunKeyRef = useRef<string>('');

  const setAutoArchivePurnaEnabled = useCallback((enabled: boolean) => {
    setAutoArchivePurnaEnabledState(enabled);
    try {
      localStorage.setItem(STORAGE_KEYS.AUTO_ARCHIVE_PURNA_ENABLED, String(enabled));
    } catch {}
  }, []);

  const persistArchivedMaps = useCallback(
    (
      nextArchived: Record<string, ArchivedPurnaRecord>,
      nextUnarchived?: Record<string, true>
    ) => {
      try {
        localStorage.setItem(STORAGE_KEYS.ARCHIVED_PURNA, JSON.stringify(nextArchived));
        if (nextUnarchived) {
          localStorage.setItem(STORAGE_KEYS.UNARCHIVED_PURNA, JSON.stringify(nextUnarchived));
        }
      } catch {}
    },
    []
  );

  const computeRetireDateYmd = (birthDateStr?: string): string | undefined => {
    const parts = parseCalendarDateParts(birthDateStr);
    if (!parts) return undefined;
    return `${parts.year + 60}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
  };

  const isMemberArchivedPurna = useCallback(
    (member: AnggotaFullDetail): boolean => {
      const id = String(member.anggota.id_anggota);
      if (archivedPurnaMap[id]) return true;
      if (unarchivedOverrideMap[id]) return false;
      if (isExemptFromPurnaTugas(member.jabatanRef, member.jabatanTerkini?.id_jabatan)) {
        return false;
      }
      if (member.jabatanTerkini?.status_aktif === 'Purna Tugas') {
        return true;
      }
      if (autoArchivePurnaEnabled && member.statusPensiun === 'Sudah Purna Tugas') {
        return true;
      }
      return false;
    },
    [archivedPurnaMap, unarchivedOverrideMap, autoArchivePurnaEnabled]
  );

  const archivedPurnaMembers = useMemo(() => {
    return visibleMembers
      .filter((m) => isMemberArchivedPurna(m))
      .sort((a, b) => {
        const recA = archivedPurnaMap[String(a.anggota.id_anggota)]?.archived_at || '';
        const recB = archivedPurnaMap[String(b.anggota.id_anggota)]?.archived_at || '';
        if (recA !== recB) return recB.localeCompare(recA);
        return a.anggota.nama_lengkap.localeCompare(b.anggota.nama_lengkap, 'id');
      });
  }, [visibleMembers, isMemberArchivedPurna, archivedPurnaMap]);

  const archivePurnaMember = useCallback(
    async (member: AnggotaFullDetail, mode: 'manual' | 'otomatis' = 'manual') => {
      const id = String(member.anggota.id_anggota);
      const nowIso = new Date().toISOString();
      const record: ArchivedPurnaRecord = {
        id_anggota: id,
        archived_at: nowIso,
        mode,
        archived_by:
          mode === 'otomatis'
            ? 'Sistem Pengarsipan Otomatis'
            : currentUser?.nama || 'Administrator PPDI',
        tanggal_purna_tugas: computeRetireDateYmd(member.anggota.tanggal_lahir),
        alasan:
          mode === 'otomatis'
            ? 'Memasuki batas usia purna tugas (60 tahun)'
            : 'Diproses purna tugas oleh pengurus',
      };

      setArchivedPurnaMap((prev) => {
        const next = { ...prev, [id]: record };
        persistArchivedMaps(next);
        return next;
      });

      setUnarchivedOverrideMap((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        try {
          localStorage.setItem(STORAGE_KEYS.UNARCHIVED_PURNA, JSON.stringify(next));
        } catch {}
        return next;
      });

      const needsRiwayatUpdate =
        member.jabatanTerkini && member.jabatanTerkini.status_aktif !== 'Purna Tugas';
      const needsKtaUpdate =
        member.keanggotaan && member.keanggotaan.status_kta !== 'Non-Aktif';

      if (needsRiwayatUpdate && member.jabatanTerkini) {
        const idRiwayat = member.jabatanTerkini.id_riwayat;
        setRiwayatList((prev) =>
          prev.map((r) =>
            String(r.id_riwayat) === String(idRiwayat) ? { ...r, status_aktif: 'Purna Tugas' } : r
          )
        );
        if (isAuthenticated && currentUser.role !== 'Anggota') {
          try {
            await safeFetchJson(`/api/riwayat/${idRiwayat}/status`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status_aktif: 'Purna Tugas' }),
            });
          } catch {}
        }
      }

      if (needsKtaUpdate) {
        setKeanggotaanList((prev) =>
          prev.map((k) =>
            String(k.id_anggota) === id ? { ...k, status_kta: 'Non-Aktif' } : k
          )
        );
        if (isAuthenticated && currentUser.role !== 'Anggota') {
          try {
            await safeFetchJson(`/api/kta/${id}/status`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status_kta: 'Non-Aktif' }),
            });
          } catch {}
        }
      }

      addActivityLog({
        aksi: 'EDIT',
        modul: 'Arsip Purna Tugas',
        target_id: id,
        target_nama: member.anggota.nama_lengkap,
        deskripsi:
          mode === 'otomatis'
            ? `Pengarsipan otomatis: ${member.anggota.nama_lengkap} dipindahkan ke modul Arsip Purna Tugas dan dikeluarkan dari notifikasi harian.`
            : `Mengarsipkan anggota purna tugas ${member.anggota.nama_lengkap} ke modul Arsip.`,
      });
    },
    [currentUser, isAuthenticated, persistArchivedMaps, addActivityLog]
  );

  const unarchivePurnaMember = useCallback(
    (idAnggota: string) => {
      const id = String(idAnggota);
      const memberRec = anggotaList.find((a) => String(a.id_anggota) === id);

      setArchivedPurnaMap((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        try {
          localStorage.setItem(STORAGE_KEYS.ARCHIVED_PURNA, JSON.stringify(next));
        } catch {}
        return next;
      });

      setUnarchivedOverrideMap((prev) => {
        const next: Record<string, true> = { ...prev, [id]: true };
        try {
          localStorage.setItem(STORAGE_KEYS.UNARCHIVED_PURNA, JSON.stringify(next));
        } catch {}
        return next;
      });

      addActivityLog({
        aksi: 'EDIT',
        modul: 'Arsip Purna Tugas',
        target_id: id,
        target_nama: memberRec?.nama_lengkap || id,
        deskripsi: `Mengembalikan ${memberRec?.nama_lengkap || id} dari Arsip Purna Tugas ke daftar pemantauan aktif.`,
      });
    },
    [anggotaList, addActivityLog]
  );

  const runAutoArchivePurnaTugas = useCallback(async (): Promise<number> => {
    const candidates = fullMembers.filter((m) => {
      const id = String(m.anggota.id_anggota);
      if (isExemptFromPurnaTugas(m.jabatanRef, m.jabatanTerkini?.id_jabatan)) return false;
      if (unarchivedOverrideMap[id]) return false;
      const isRetired =
        m.statusPensiun === 'Sudah Purna Tugas' ||
        m.jabatanTerkini?.status_aktif === 'Purna Tugas';
      if (!isRetired) return false;
      return !archivedPurnaMap[id];
    });

    if (candidates.length === 0) return 0;

    const nowIso = new Date().toISOString();
    const newRecords: Record<string, ArchivedPurnaRecord> = {};
    const riwayatIdsToUpdate: Array<string | number> = [];
    const ktaIdsToUpdate: string[] = [];

    candidates.forEach((m) => {
      const id = String(m.anggota.id_anggota);
      newRecords[id] = {
        id_anggota: id,
        archived_at: nowIso,
        mode: 'otomatis',
        archived_by: 'Sistem Pengarsipan Otomatis',
        tanggal_purna_tugas: computeRetireDateYmd(m.anggota.tanggal_lahir),
        alasan: 'Memasuki batas usia purna tugas (60 tahun)',
      };
      if (m.jabatanTerkini && m.jabatanTerkini.status_aktif !== 'Purna Tugas') {
        riwayatIdsToUpdate.push(m.jabatanTerkini.id_riwayat);
      }
      if (m.keanggotaan && m.keanggotaan.status_kta !== 'Non-Aktif') {
        ktaIdsToUpdate.push(id);
      }
    });

    setArchivedPurnaMap((prev) => {
      const next = { ...prev, ...newRecords };
      persistArchivedMaps(next);
      return next;
    });

    if (riwayatIdsToUpdate.length > 0) {
      const rwSet = new Set(riwayatIdsToUpdate.map(String));
      setRiwayatList((prev) =>
        prev.map((r) => (rwSet.has(String(r.id_riwayat)) ? { ...r, status_aktif: 'Purna Tugas' } : r))
      );
    }

    if (ktaIdsToUpdate.length > 0) {
      const ktaSet = new Set(ktaIdsToUpdate);
      setKeanggotaanList((prev) =>
        prev.map((k) => (ktaSet.has(String(k.id_anggota)) ? { ...k, status_kta: 'Non-Aktif' } : k))
      );
    }

    if (isAuthenticated && currentUser.role !== 'Anggota') {
      for (const idRw of riwayatIdsToUpdate) {
        try {
          await safeFetchJson(`/api/riwayat/${idRw}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status_aktif: 'Purna Tugas' }),
          });
        } catch {}
      }
      for (const idAng of ktaIdsToUpdate) {
        try {
          await safeFetchJson(`/api/kta/${idAng}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status_kta: 'Non-Aktif' }),
          });
        } catch {}
      }
    }

    addActivityLog({
      aksi: 'EDIT',
      modul: 'Arsip Purna Tugas',
      target_nama: `${candidates.length} Anggota Purna Tugas`,
      deskripsi: `Pengarsipan otomatis memindahkan ${candidates.length} anggota yang telah masuk masa purna tugas ke modul Arsip dan mengeluarkannya dari notifikasi peringatan harian.`,
    });

    return candidates.length;
  }, [
    fullMembers,
    archivedPurnaMap,
    unarchivedOverrideMap,
    isAuthenticated,
    currentUser.role,
    persistArchivedMaps,
    addActivityLog,
  ]);

  // Jalankan pengarsipan otomatis saat data anggota termuat & fitur aktif
  useEffect(() => {
    if (!isAuthenticated || !autoArchivePurnaEnabled || fullMembers.length === 0) return;

    const pendingIds = fullMembers
      .filter((m) => {
        const id = String(m.anggota.id_anggota);
        if (isExemptFromPurnaTugas(m.jabatanRef, m.jabatanTerkini?.id_jabatan)) return false;
        if (unarchivedOverrideMap[id] || archivedPurnaMap[id]) return false;
        return (
          m.statusPensiun === 'Sudah Purna Tugas' ||
          m.jabatanTerkini?.status_aktif === 'Purna Tugas'
        );
      })
      .map((m) => String(m.anggota.id_anggota))
      .sort()
      .join(',');

    if (!pendingIds || autoArchiveRunKeyRef.current === pendingIds) return;
    autoArchiveRunKeyRef.current = pendingIds;
    runAutoArchivePurnaTugas();
  }, [
    isAuthenticated,
    autoArchivePurnaEnabled,
    fullMembers,
    archivedPurnaMap,
    unarchivedOverrideMap,
    runAutoArchivePurnaTugas,
  ]);

  // Actions fully integrated with MySQL
  const addAnggotaWithJobAndKta = async (
    anggotaData: Omit<Anggota, 'id_anggota' | 'created_at' | 'updated_at'>,
    riwayatData: {
      id_desa: string;
      id_jabatan: number;
      periode?: number | null;
      no_sk_pengangkatan: string;
      tgl_sk_pengangkatan: string;
      tmt_jabatan: string;
      file_sk?: string;
    },
    jabatanPengurus: string = 'Anggota Biasa'
  ) => {
    const existing = anggotaList.find((a) => a.nik === anggotaData.nik);
    if (existing) {
      throw new Error(
        `NIK ${anggotaData.nik} sudah terdaftar atas nama "${existing.nama_lengkap}". NIK perangkat desa bersifat unik dan tidak boleh duplikat!`
      );
    }

    const tempId = String(Math.floor(100000 + (Date.now() % 900000)));
    const nowIso = new Date().toISOString();

    const cleanDesaId = String(riwayatData.id_desa || '').replace(/\./g, '');
    const targetDesa = desaList.find(
      (d) => d.id_desa === riwayatData.id_desa || d.id_desa.replace(/\./g, '') === cleanDesaId
    );
    const targetKecId = targetDesa?.id_kecamatan?.replace(/\./g, '') || (cleanDesaId ? cleanDesaId.slice(0, 6) : '320405');
    const autoKTA = generateNextKTA(targetKecId, cleanDesaId || riwayatData.id_desa, keanggotaanList);

    const newAnggota: Anggota = {
      ...anggotaData,
      nama_lengkap: anggotaData.nama_lengkap.trim().toUpperCase(),
      id_anggota: tempId,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const normalizedPeriode =
      Number(riwayatData.id_jabatan) === 10
        ? (riwayatData.periode ? Number(riwayatData.periode) : null)
        : null;

    const newRiwayat: RiwayatJabatan = {
      id_riwayat: `rw-${Date.now().toString().slice(-6)}`,
      id_anggota: tempId,
      id_desa: targetDesa?.id_desa || cleanDesaId || riwayatData.id_desa,
      id_jabatan: riwayatData.id_jabatan,
      periode: normalizedPeriode,
      no_sk_pengangkatan: riwayatData.no_sk_pengangkatan,
      tgl_sk_pengangkatan: riwayatData.tgl_sk_pengangkatan,
      tmt_jabatan: riwayatData.tmt_jabatan,
      status_aktif: 'Aktif',
      file_sk: riwayatData.file_sk || undefined,
      keterangan: 'Pendaftaran Anggota Baru PPDI',
    };

    // Enforce role rule for Kepala Desa: hanya Anggota Istimewa / Penasehat
    const matchedJab = jabatanList.find(j => Number(j.id_jabatan) === Number(riwayatData.id_jabatan));
    const isKades = matchedJab?.kategori_jabatan === 'Kepala Desa' ||
      matchedJab?.nama_jabatan?.toLowerCase().includes('kepala desa') ||
      matchedJab?.nama_jabatan?.toLowerCase().includes('kades');

    let sanitizedJabatanPengurus = jabatanPengurus;
    if (isKades) {
      if (sanitizedJabatanPengurus !== 'Penasehat' && sanitizedJabatanPengurus !== 'Anggota Istimewa') {
        sanitizedJabatanPengurus = 'Anggota Istimewa';
      }
    }

    const newKeanggotaan: KeanggotaanPPDI = {
      id_ppdi: `ppdi-${Date.now().toString().slice(-6)}`,
      id_anggota: tempId,
      no_kta: autoKTA,
      tgl_bergabung: new Date().toISOString().split('T')[0],
      jabatan_pengurus: sanitizedJabatanPengurus,
      status_kta: 'Aktif',
    };

    setAnggotaList((prev) => [newAnggota, ...prev]);
    setRiwayatList((prev) => [newRiwayat, ...prev]);
    setKeanggotaanList((prev) => [newKeanggotaan, ...prev]);

    addActivityLog({
      aksi: 'TAMBAH',
      modul: 'Data Induk Anggota',
      target_id: tempId,
      target_nama: newAnggota.nama_lengkap,
      deskripsi: `Menambahkan anggota baru "${newAnggota.nama_lengkap}" (NIK: ${newAnggota.nik}, No. KTA: ${autoKTA}).`,
    });

    try {
      const res = await safeFetchJson('/api/anggota', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          anggota: newAnggota,
          riwayat: newRiwayat,
          keanggotaan: newKeanggotaan,
        }),
      });

      const json = res.data;
      if (!res.ok || json.success === false) {
        setAnggotaList((prev) => prev.filter((a) => a.id_anggota !== tempId));
        setRiwayatList((prev) => prev.filter((r) => r.id_anggota !== tempId));
        setKeanggotaanList((prev) => prev.filter((k) => k.id_anggota !== tempId));
        throw new Error(json.message || res.error || 'Gagal menyimpan ke database MySQL');
      }

      await refreshDataFromMySQL();
      return {
        success: true,
        newId: json.id_anggota ? String(json.id_anggota) : tempId,
        noKta: autoKTA,
      };
    } catch (err: any) {
      console.warn('MySQL save error:', err);
      throw err;
    }
  };

  const batchImportAnggota = async (items: any[]) => {
    try {
      const res = await safeFetchJson('/api/anggota/batch-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      const json = res.data;
      if (!res.ok || json.success === false) {
        throw new Error(json.message || json.error || res.error || 'Gagal mengimpor data ke server');
      }

      addActivityLog({
        aksi: 'IMPORT',
        modul: 'Data Induk Anggota',
        target_id: 'IMPORT_EXCEL',
        target_nama: 'Impor Massal Excel',
        deskripsi: `Berhasil mengimpor kolektif ${items.length} data perangkat desa dari berkas Excel spreadsheet.`,
      });

      await refreshDataFromMySQL();
      return json;
    } catch (err: any) {
      console.error('Batch import error:', err);
      throw err;
    }
  };

  const bulkGenerateNipd = async (options: {
    mode?: 'only_empty' | 'non_standard' | 'all';
    memberIds?: Array<string | number>;
    id_kecamatan?: string;
    id_desa?: string;
    id_jabatan?: string | number;
    defaultKadesPeriode?: 1 | 2 | 3 | null;
    dryRun?: boolean;
  }) => {
    try {
      const res = await safeFetchJson('/api/anggota/bulk-generate-nipd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options),
      });
      const json = res.data;
      if (!res.ok || json.success === false) {
        throw new Error(json.message || json.error || res.error || 'Gagal menjalankan Generate Massal NIPD');
      }

      if (!options.dryRun && (json.summary?.updated || 0) > 0) {
        addActivityLog({
          aksi: 'EDIT',
          modul: 'Data Induk Anggota',
          target_id: 'BULK_NIPD',
          target_nama: 'Generate Massal NIPD',
          deskripsi: json.message || `Berhasil memperbarui NIPD massal untuk ${json.summary.updated} anggota.`,
        });
        await refreshDataFromMySQL({ force: true });
      }

      return json;
    } catch (err: any) {
      console.error('Bulk generate NIPD error:', err);
      throw err;
    }
  };

  const updateAnggota = async (id: string | number, updated: Partial<Anggota>, jabatanPengurus?: string) => {
    const formattedUpdated: Partial<Anggota> = { ...updated };
    if (updated.nama_lengkap) {
      formattedUpdated.nama_lengkap = updated.nama_lengkap.trim().toUpperCase();
    }

    const existingMember = anggotaList.find((item) => String(item.id_anggota) === String(id));
    const existingKta = keanggotaanList.find((k) => String(k.id_anggota) === String(id));
    const changedParts: string[] = [];
    const normVal = (v: any) => (v === null || v === undefined ? '' : String(v).trim());

    if (existingMember) {
      const checks: Array<[string, any, any]> = [
        ['Nama', existingMember.nama_lengkap, formattedUpdated.nama_lengkap],
        ['NIK', existingMember.nik, formattedUpdated.nik],
        ['NIAP/NIPD', existingMember.nipd, formattedUpdated.nipd],
        ['Gelar Depan', existingMember.gelar_depan, formattedUpdated.gelar_depan],
        ['Gelar Belakang', existingMember.gelar_belakang, formattedUpdated.gelar_belakang],
        ['Tempat Lahir', existingMember.tempat_lahir, formattedUpdated.tempat_lahir],
        ['Tanggal Lahir', existingMember.tanggal_lahir?.slice(0, 10), formattedUpdated.tanggal_lahir?.slice(0, 10)],
        ['Jenis Kelamin', existingMember.jenis_kelamin, formattedUpdated.jenis_kelamin],
        ['Agama', existingMember.agama, formattedUpdated.agama],
        ['Pendidikan', existingMember.pendidikan_terakhir, formattedUpdated.pendidikan_terakhir],
        ['No. HP/WA', existingMember.no_hp_wa, formattedUpdated.no_hp_wa],
        ['Email', existingMember.email, formattedUpdated.email],
        ['Alamat', existingMember.alamat_rumah, formattedUpdated.alamat_rumah],
        ['Status Pernikahan', existingMember.status_pernikahan, formattedUpdated.status_pernikahan],
        ['Jabatan Pengurus PPDI', existingKta?.jabatan_pengurus, jabatanPengurus],
      ];
      for (const [label, oldVal, newVal] of checks) {
        if (newVal !== undefined && normVal(oldVal) !== normVal(newVal)) {
          changedParts.push(`${label} (${normVal(oldVal) || '-'} → ${normVal(newVal) || '-'})`);
        }
      }
      if (formattedUpdated.foto && normVal(formattedUpdated.foto) !== normVal(existingMember.foto)) {
        changedParts.push('Foto Profil diperbarui');
      }
    }

    setAnggotaList((prev) =>
      prev.map((item) => (String(item.id_anggota) === String(id) ? { ...item, ...formattedUpdated, updated_at: new Date().toISOString() } : item))
    );

    if (jabatanPengurus) {
      setKeanggotaanList((prev) =>
        prev.map((k) =>
          String(k.id_anggota) === String(id) ? { ...k, jabatan_pengurus: jabatanPengurus } : k
        )
      );
    }

    const displayMemberName = String(formattedUpdated.nama_lengkap || existingMember?.nama_lengkap || id);
    addActivityLog({
      aksi: 'EDIT',
      modul: 'Profil Anggota',
      target_id: String(id),
      target_nama: displayMemberName,
      deskripsi:
        changedParts.length > 0
          ? `Perubahan profil anggota "${displayMemberName}": ${changedParts.join('; ')}.`
          : `Memperbarui profil/data anggota "${displayMemberName}".`,
    });

    try {
      const payload: any = { ...formattedUpdated };
      if (jabatanPengurus) {
        payload.jabatan_pengurus = jabatanPengurus;
      }
      const res = await safeFetchJson(`/api/anggota/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = res.data;
      if (!res.ok || json.success === false) {
        throw new Error(json.message || res.error || 'Gagal memperbarui data di MySQL');
      }
      await refreshDataFromMySQL();
    } catch (err: any) {
      console.warn('MySQL update error, keeping state updated:', err);
      throw err;
    }
  };

  const updateKeanggotaanJabatan = async (idAnggota: string | number, jabatanPengurus: string) => {
    // Check if member is Kepala Desa
    const activeRw = riwayatList.find(r => String(r.id_anggota) === String(idAnggota) && r.status_aktif === 'Aktif');
    const matchedJab = jabatanList.find(j => Number(j.id_jabatan) === Number(activeRw?.id_jabatan));
    const isKades = matchedJab?.kategori_jabatan === 'Kepala Desa' ||
      matchedJab?.nama_jabatan?.toLowerCase().includes('kepala desa') ||
      matchedJab?.nama_jabatan?.toLowerCase().includes('kades');

    let sanitized = jabatanPengurus;
    if (isKades && sanitized !== 'Penasehat' && sanitized !== 'Anggota Istimewa') {
      sanitized = 'Anggota Istimewa';
    }

    const memberRec = anggotaList.find((a) => String(a.id_anggota) === String(idAnggota));
    const prevRole = keanggotaanList.find((k) => String(k.id_anggota) === String(idAnggota))?.jabatan_pengurus || 'Anggota Biasa';

    setKeanggotaanList((prev) =>
      prev.map((k) =>
        String(k.id_anggota) === String(idAnggota) ? { ...k, jabatan_pengurus: sanitized } : k
      )
    );

    addActivityLog({
      aksi: 'EDIT',
      modul: 'Keanggotaan & E-KTA',
      target_id: String(idAnggota),
      target_nama: memberRec?.nama_lengkap || String(idAnggota),
      deskripsi: `Mengubah jabatan kepengurusan PPDI: ${prevRole} → ${sanitized}.`,
    });

    try {
      await safeFetchJson(`/api/kta/${idAnggota}/jabatan-pengurus`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jabatan_pengurus: sanitized }),
      });
      await refreshDataFromMySQL();
    } catch (err) {
      console.warn('Error updating jabatan pengurus:', err);
    }
  };

  const deleteAnggota = async (id: string | number) => {
    const target = anggotaList.find((item) => String(item.id_anggota) === String(id));
    const targetNama = target ? target.nama_lengkap.toUpperCase() : 'Perangkat Desa';
    const targetNik = target?.nik;

    setAnggotaList((prev) => prev.filter((item) => String(item.id_anggota) !== String(id) && (!targetNik || item.nik !== targetNik)));
    setRiwayatList((prev) => prev.filter((item) => String(item.id_anggota) !== String(id)));
    setKeanggotaanList((prev) => prev.filter((item) => String(item.id_anggota) !== String(id)));
    setIuranList((prev) => prev.filter((item) => String(item.id_anggota) !== String(id)));

    addActivityLog({
      aksi: 'HAPUS',
      modul: 'Data Induk Anggota',
      target_id: String(id),
      target_nama: targetNama,
      deskripsi: `Menghapus data anggota "${targetNama}" (NIK: ${targetNik || '-'}).`,
    });

    try {
      const res = await safeFetchJson(`/api/anggota/${encodeURIComponent(String(id))}`, { method: 'DELETE' });
      const json = res.data;
      await refreshDataFromMySQL();
      return {
        success: true,
        message: json.message || `Data anggota "${targetNama}" berhasil dihapus dari database.`,
      };
    } catch (err: any) {
      return {
        success: true,
        message: `Data anggota "${targetNama}" berhasil dihapus.`,
      };
    }
  };

  const addRiwayatJabatan = async (data: Omit<RiwayatJabatan, 'id_riwayat'>) => {
    const normalizedPeriode =
      Number(data.id_jabatan) === 10
        ? (data.periode ? Number(data.periode) : null)
        : null;
    const sanitizedData: Omit<RiwayatJabatan, 'id_riwayat'> = {
      ...data,
      periode: normalizedPeriode,
    };

    const newRw: RiwayatJabatan = {
      ...sanitizedData,
      id_riwayat: `rw-${Date.now().toString().slice(-6)}`,
      created_at: new Date().toISOString(),
    };
    setRiwayatList((prev) => [newRw, ...prev]);

    const memberRec = anggotaList.find((a) => String(a.id_anggota) === String(data.id_anggota));
    const jabRec = jabatanList.find((j) => Number(j.id_jabatan) === Number(data.id_jabatan));
    const desaRec = desaList.find((d) => String(d.id_desa) === String(data.id_desa));
    addActivityLog({
      aksi: 'TAMBAH',
      modul: 'Riwayat Jabatan & SK',
      target_id: String(data.id_anggota),
      target_nama: memberRec?.nama_lengkap || String(data.id_anggota),
      deskripsi: `Menambahkan SK/Mutasi jabatan baru: ${jabRec?.nama_jabatan || `Jabatan #${data.id_jabatan}`}${normalizedPeriode ? ` (Periode Ke-${normalizedPeriode})` : ''} di ${desaRec ? `Desa ${desaRec.nama_desa}` : data.id_desa} (No. SK: ${data.no_sk_pengangkatan || '-'}, TMT: ${data.tmt_jabatan || '-'}).`,
    });

    try {
      await safeFetchJson('/api/riwayat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sanitizedData),
      });
      await refreshDataFromMySQL();
    } catch (err) {
      console.warn('MySQL riwayat save error:', err);
    }
  };

  const updateRiwayatJabatan = async (idRiwayat: string | number, updated: Partial<RiwayatJabatan>) => {
    const prevRw = riwayatList.find((r) => String(r.id_riwayat) === String(idRiwayat));
    const effectiveJabId = Number(updated.id_jabatan ?? prevRw?.id_jabatan ?? 0);
    const sanitizedUpdated: Partial<RiwayatJabatan> = {
      ...updated,
      periode:
        effectiveJabId === 10
          ? (updated.periode !== undefined ? (updated.periode ? Number(updated.periode) : null) : (prevRw?.periode ?? null))
          : null,
    };

    setRiwayatList((prev) =>
      prev.map((r) => (String(r.id_riwayat) === String(idRiwayat) ? { ...r, ...sanitizedUpdated } : r))
    );

    if (prevRw) {
      const memberRec = anggotaList.find((a) => String(a.id_anggota) === String(prevRw.id_anggota));
      const jabRec = jabatanList.find((j) => Number(j.id_jabatan) === Number(sanitizedUpdated.id_jabatan ?? prevRw.id_jabatan));
      addActivityLog({
        aksi: 'EDIT',
        modul: 'Riwayat Jabatan & SK',
        target_id: String(prevRw.id_anggota),
        target_nama: memberRec?.nama_lengkap || String(prevRw.id_anggota),
        deskripsi: `Memperbarui data SK/Jabatan ${jabRec?.nama_jabatan || 'Perangkat Desa'}${sanitizedUpdated.periode ? ` (Periode Ke-${sanitizedUpdated.periode})` : ''} (No. SK: ${sanitizedUpdated.no_sk_pengangkatan || prevRw.no_sk_pengangkatan || '-'}).`,
      });
    }

    try {
      await safeFetchJson(`/api/riwayat/${idRiwayat}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sanitizedUpdated),
      });
      await refreshDataFromMySQL();
    } catch (err) {
      console.warn('MySQL riwayat update error:', err);
    }
  };

  const deleteRiwayatJabatan = async (idRiwayat: string | number) => {
    const prevRw = riwayatList.find((r) => String(r.id_riwayat) === String(idRiwayat));
    setRiwayatList((prev) => prev.filter((r) => String(r.id_riwayat) !== String(idRiwayat)));

    if (prevRw) {
      const memberRec = anggotaList.find((a) => String(a.id_anggota) === String(prevRw.id_anggota));
      const jabRec = jabatanList.find((j) => Number(j.id_jabatan) === Number(prevRw.id_jabatan));
      addActivityLog({
        aksi: 'HAPUS',
        modul: 'Riwayat Jabatan & SK',
        target_id: String(prevRw.id_anggota),
        target_nama: memberRec?.nama_lengkap || String(prevRw.id_anggota),
        deskripsi: `Menghapus riwayat jabatan ${jabRec?.nama_jabatan || 'Perangkat Desa'} (No. SK: ${prevRw.no_sk_pengangkatan || '-'}).`,
      });
    }

    try {
      await safeFetchJson(`/api/riwayat/${idRiwayat}`, { method: 'DELETE' });
      await refreshDataFromMySQL();
    } catch (err) {
      console.warn('MySQL riwayat delete error:', err);
    }
  };

  const updateRiwayatStatus = async (idRiwayat: string | number, newStatus: StatusAktifJabatan) => {
    const prevRw = riwayatList.find((r) => String(r.id_riwayat) === String(idRiwayat));
    setRiwayatList((prev) =>
      prev.map((r) => (String(r.id_riwayat) === String(idRiwayat) ? { ...r, status_aktif: newStatus } : r))
    );

    if (prevRw) {
      const memberRec = anggotaList.find((a) => String(a.id_anggota) === String(prevRw.id_anggota));
      const jabRec = jabatanList.find((j) => Number(j.id_jabatan) === Number(prevRw.id_jabatan));
      addActivityLog({
        aksi: 'EDIT',
        modul: 'Status Jabatan',
        target_id: String(prevRw.id_anggota),
        target_nama: memberRec?.nama_lengkap || String(prevRw.id_anggota),
        deskripsi: `Mengubah status jabatan ${jabRec?.nama_jabatan || 'Perangkat Desa'} (SK: ${prevRw.no_sk_pengangkatan || '-'}): ${prevRw.status_aktif} → ${newStatus}.`,
      });
    }

    try {
      await safeFetchJson(`/api/riwayat/${idRiwayat}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status_aktif: newStatus }),
      });
      await refreshDataFromMySQL();
    } catch (err) {
      console.warn('MySQL status update error:', err);
    }
  };

  const updateKTAStatus = async (idAnggota: string | number, newStatus: StatusKTA) => {
    const memberRec = anggotaList.find((a) => String(a.id_anggota) === String(idAnggota));
    const prevStatus = keanggotaanList.find((k) => String(k.id_anggota) === String(idAnggota))?.status_kta || '-';

    setKeanggotaanList((prev) =>
      prev.map((k) => (String(k.id_anggota) === String(idAnggota) ? { ...k, status_kta: newStatus } : k))
    );

    addActivityLog({
      aksi: 'STATUS_KTA',
      modul: 'Keanggotaan & E-KTA',
      target_id: String(idAnggota),
      target_nama: memberRec?.nama_lengkap || String(idAnggota),
      deskripsi: `Mengubah status keabsahan E-KTA: ${prevStatus} → ${newStatus}.`,
    });

    try {
      await safeFetchJson(`/api/kta/${idAnggota}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status_kta: newStatus }),
      });
      await refreshDataFromMySQL();
    } catch (err) {
      console.warn('MySQL KTA status update error:', err);
    }
  };

  const addIuran = async (data: Omit<IuranAnggota, 'id_iuran'>) => {
    const newIuran: IuranAnggota = {
      ...data,
      id_iuran: `iur-${Date.now().toString().slice(-6)}`,
    };
    setIuranList((prev) => [newIuran, ...prev]);

    try {
      await safeFetchJson('/api/iuran', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      await refreshDataFromMySQL();
    } catch (err) {
      console.warn('MySQL iuran error:', err);
    }
  };

  const verifyIuran = async (idIuran: string, newStatus: StatusVerifikasiIuran) => {
    setIuranList((prev) =>
      prev.map((i) => (i.id_iuran === idIuran ? { ...i, status_verifikasi: newStatus } : i))
    );

    try {
      await safeFetchJson(`/api/iuran/${idIuran}/verify`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status_verifikasi: newStatus }),
      });
      await refreshDataFromMySQL();
    } catch (err) {
      console.warn('MySQL iuran verify error:', err);
    }
  };

  // User Management Actions
  const createUser = async (data: Partial<UserAccount> & { password?: string }) => {
    const res = await safeFetchJson('/api/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const json = res.data;
    if (!res.ok || json.success === false) {
      throw new Error(json.message || res.error || 'Gagal menambahkan akun pengguna');
    }
    const newId = json.id_user || Date.now();
    const newUser: UserAccount = {
      id_user: newId,
      username: data.username || '',
      email: data.email || '',
      nama: data.nama || data.username || '',
      password: data.password || 'admin',
      role: data.role || 'Admin_Kecamatan',
      id_kecamatan: data.id_kecamatan,
      id_desa: data.id_desa,
    };
    setUserList((prev) => [...prev, newUser]);
    await refreshDataFromMySQL();
    return json;
  };

  const updateUser = async (id: number, data: Partial<UserAccount> & { password?: string }) => {
    const res = await safeFetchJson(`/api/users/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const json = res.data;
    if (!res.ok || json.success === false) {
      throw new Error(json.message || res.error || 'Gagal memperbarui akun pengguna');
    }
    setUserList((prev) =>
      prev.map((u) => {
        if (u.id_user === id) {
          return {
            ...u,
            ...data,
            password: data.password ? data.password : u.password,
          };
        }
        return u;
      })
    );
    await refreshDataFromMySQL();
    return json;
  };

  const deleteUser = async (id: number) => {
    const res = await safeFetchJson(`/api/users/${id}`, { method: 'DELETE' });
    const json = res.data;
    if (!res.ok || json.success === false) {
      throw new Error(json.message || res.error || 'Gagal menghapus akun pengguna');
    }
    await refreshDataFromMySQL();
    return json;
  };

  const changePassword = async (params: {
    userId?: number;
    username?: string;
    oldPassword?: string;
    newPassword: string;
    requireOldPassword?: boolean;
  }) => {
    const res = await safeFetchJson('/api/users/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id_user: params.userId,
        username: params.username,
        oldPassword: params.oldPassword,
        newPassword: params.newPassword,
        requireOldPassword: params.requireOldPassword,
      }),
    });
    const json = res.data;
    if (!res.ok || json?.success === false) {
      throw new Error(json?.message || res.error || 'Gagal mengubah password');
    }
    const targetUserId = params.userId || currentUser.id_user;
    const nowFormatted = json?.updated_at || json?.update_at || new Date().toISOString().slice(0, 19).replace('T', ' ');
    const nextIsDefault = isKnownDefaultPassword(params.newPassword);

    setUserList((prev) => {
      const updated = prev.map((u) =>
        u.id_user === targetUserId
          ? {
              ...u,
              password: params.newPassword,
              update_at: nowFormatted,
              updated_at: nowFormatted,
              is_default_password: nextIsDefault,
            }
          : u
      );
      const targetObj = updated.find((u) => u.id_user === targetUserId);
      if (targetUserId === currentUser.id_user && targetObj) {
        persistUserSessionSnapshot(targetObj);
      }
      return updated;
    });

    // Apabila pengguna yang sedang login telah mengganti password, maka otomatis popup Changepasswordmodal tidak aktif
    if (targetUserId === currentUser.id_user && !nextIsDefault) {
      setMustChangeDefaultPassword(false);
      setIsChangePasswordModalOpen(false);
      try {
        localStorage.removeItem(STORAGE_KEYS.MUST_CHANGE_PASS);
      } catch (_) {}
    }

    addActivityLog({
      aksi: 'EDIT',
      modul: 'Manajemen Pengguna',
      target_id: `USR-${targetUserId}`,
      target_nama: params.username || currentUser.username,
      deskripsi: `Memperbarui kata sandi akun pengguna (updated_at: ${nowFormatted}). Status password default dinonaktifkan.`,
    });

    await refreshDataFromMySQL({ silent: true });
    return json;
  };

  // Pendaftaran (Formulir Induk) & Approval Actions
  const submitPendaftaran = async (data: any) => {
    const res = await safeFetchJson('/api/pendaftaran', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...data,
        nama_lengkap: (data.nama_lengkap || '').toUpperCase(),
      }),
    });
    const json = res.data;
    if (!res.ok || json.success === false) {
      throw new Error(json.message || res.error || 'Gagal mengirim formulir pendaftaran');
    }
    await refreshDataFromMySQL();
    return json;
  };

  const updatePendaftaran = async (id: number, data: Partial<PendaftaranPerangkatDesa>) => {
    const res = await safeFetchJson(`/api/pendaftaran/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(currentUser?.role ? { 'x-user-role': currentUser.role } : {}),
        ...(currentUser?.id_user ? { 'x-user-id': String(currentUser.id_user) } : {}),
      },
      body: JSON.stringify({
        ...data,
        ...(data.nama_lengkap ? { nama_lengkap: data.nama_lengkap.trim().toUpperCase() } : {}),
      }),
    });
    const json = res.data;
    if (!res.ok || json?.success === false) {
      throw new Error(json?.message || json?.error || res.error || 'Gagal memperbarui data pendaftaran');
    }

    addActivityLog({
      aksi: 'EDIT',
      modul: 'Registrasi & Approval',
      target_id: String(id),
      target_nama: (data.nama_lengkap || json?.pendaftaran?.nama_lengkap || `Registrasi #${id}`).toUpperCase(),
      deskripsi: `Memperbaiki data formulir pendaftaran ID #${id} (NIK: ${data.nik || json?.pendaftaran?.nik || '-'}).`,
    });

    await refreshDataFromMySQL({ silent: true, force: true });
    return json;
  };

  const approvePendaftaran = async (id: number, noKtaCustom?: string) => {
    const res = await safeFetchJson(`/api/pendaftaran/${id}/approve`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        approved_by: currentUser.nama,
        no_kta_custom: noKtaCustom,
      }),
    });
    const json = res.data;
    if (!res.ok || json?.success === false) {
      throw new Error(json?.message || json?.error || res.error || 'Gagal menyetujui pendaftaran');
    }

    addActivityLog({
      aksi: 'APPROVE',
      modul: 'Registrasi & Approval',
      target_id: String(id),
      target_nama: json.nama_lengkap || `Registrasi #${id}`,
      deskripsi: `Menyetujui pendaftaran calon anggota dan menerbitkan E-KTA No. ${json.no_kta || noKtaCustom || '-'}.`,
    });

    await refreshDataFromMySQL();
    return json;
  };

  const rejectPendaftaran = async (id: number, catatan: string) => {
    const res = await safeFetchJson(`/api/pendaftaran/${id}/reject`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        catatan_approval: catatan,
        approved_by: currentUser.nama,
      }),
    });
    const json = res.data;
    if (!res.ok || json.success === false) {
      throw new Error(json.message || res.error || 'Gagal menolak pendaftaran');
    }

    addActivityLog({
      aksi: 'REJECT',
      modul: 'Registrasi & Approval',
      target_id: String(id),
      deskripsi: `Menolak pendaftaran calon anggota ID #${id}. Catatan: ${catatan || '-'}.`,
    });

    await refreshDataFromMySQL();
    return json;
  };

  const deletePendaftaran = async (id: number) => {
    const res = await safeFetchJson(`/api/pendaftaran/${id}`, { method: 'DELETE' });
    await refreshDataFromMySQL();
    return res.data;
  };

  // App Settings Action
  const updateAppSettings = async (newSettings: Partial<AppSettings>) => {
    let sanitizedSettings = { ...newSettings };
    if (newSettings.rolePermissions) {
      sanitizedSettings.rolePermissions = sanitizeRolePermissions(newSettings.rolePermissions);
    }
    const merged = { ...appSettings, ...sanitizedSettings };
    const reqHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
    if (currentUser?.role) {
      reqHeaders['x-user-role'] = currentUser.role;
    }

    try {
      let res = await safeFetchJson('/api/settings', {
        method: 'PUT',
        headers: reqHeaders,
        body: JSON.stringify(merged),
      });

      if (!res.ok && (res.status === 404 || res.status === 405)) {
        res = await safeFetchJson('/api/settings', {
          method: 'POST',
          headers: reqHeaders,
          body: JSON.stringify(merged),
        });
      }

      if (res.ok && res.data?.success) {
        const persistedSettings: AppSettings = res.data.settings
          ? { ...DEFAULT_SETTINGS, ...merged, ...res.data.settings }
          : merged;
        setAppSettings(persistedSettings);
        try {
          localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(persistedSettings));
        } catch (_) {}
        return {
          success: true,
          message: res.data.message || 'Pengaturan aplikasi berhasil disimpan',
          settings: persistedSettings,
        };
      }
      return {
        success: false,
        message: res.data?.message || res.data?.error || 'Gagal menyimpan pengaturan aplikasi',
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Gagal menghubungi server saat menyimpan pengaturan' };
    }
  };

  // Dedicated Chairman Greeting Settings Action (PUT /api/settings/chairman)
  const updateChairmanSettings = async (payload: {
    chairman_name?: string;
    chairman_title?: string;
    chairman_photo?: string;
    chairman_greeting?: string;
    remove_photo?: boolean;
  }) => {
    const reqHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
    if (currentUser?.role) {
      reqHeaders['x-user-role'] = currentUser.role;
    }

    try {
      let res = await safeFetchJson('/api/settings/chairman', {
        method: 'PUT',
        headers: reqHeaders,
        body: JSON.stringify(payload),
      });

      // Fallback if proxy/older backend blocks PUT or has not reloaded /api/settings/chairman yet
      if (!res.ok && (res.status === 404 || res.status === 405)) {
        res = await safeFetchJson('/api/settings/chairman', {
          method: 'POST',
          headers: reqHeaders,
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok && (res.status === 404 || res.status === 405)) {
        const mergedFallback = {
          ...appSettings,
          chairman_name: payload.chairman_name ?? appSettings.chairman_name,
          chairman_title: payload.chairman_title ?? appSettings.chairman_title,
          chairman_photo: payload.remove_photo ? '' : (payload.chairman_photo ?? appSettings.chairman_photo),
          chairman_greeting: payload.chairman_greeting ?? appSettings.chairman_greeting,
        };
        res = await safeFetchJson('/api/settings', {
          method: 'POST',
          headers: reqHeaders,
          body: JSON.stringify(mergedFallback),
        });
      }

      if (res.ok && res.data?.success) {
        const chairmanData = res.data.data || res.data.settings || {};
        setAppSettings((prev) => {
          const nextSettings: AppSettings = {
            ...DEFAULT_SETTINGS,
            ...prev,
            chairman_name: chairmanData.chairman_name ?? prev.chairman_name,
            chairman_title: chairmanData.chairman_title ?? prev.chairman_title,
            chairman_photo: chairmanData.chairman_photo ?? prev.chairman_photo,
            chairman_greeting: chairmanData.chairman_greeting ?? prev.chairman_greeting,
          };
          try {
            localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(nextSettings));
          } catch (_) {}
          return nextSettings;
        });
        return {
          success: true,
          message: res.data.message || 'Sambutan Ketua PPDI Kabupaten Bandung berhasil disimpan',
          data: chairmanData,
        };
      }
      return {
        success: false,
        message: res.data?.message || res.data?.error || 'Gagal menyimpan sambutan Ketua PPDI',
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Gagal menghubungi server saat menyimpan sambutan Ketua PPDI',
      };
    }
  };

  const switchUser = (userId: number) => {
    setCurrentUserId(userId);
  };

  const login = async (username: string, password: string) => {
    const cleanUser = username.trim();
    const cleanPass = password.trim();

    if (!cleanUser || !cleanPass) {
      return { success: false, message: 'Username dan password wajib diisi!' };
    }

    try {
      const res = await safeFetchJson('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUser, password: cleanPass }),
      });
      const data = res.data;

      // 1. Sukses terautentikasi dari server backend
      if (res.ok && data?.success && data.user) {
        const effectiveTs = data.user.updated_at || data.user.update_at || null;
        const loggedUser: UserAccount = {
          ...data.user,
          nama: (data.user.nama || data.user.username || '').toUpperCase(),
          update_at: effectiveTs,
          updated_at: effectiveTs,
          is_default_password: isDefaultPasswordRequired({
            password: cleanPass,
            updated_at: effectiveTs,
            update_at: effectiveTs,
            is_default_password: data.user?.is_default_password ?? data.is_default_password,
          }),
        };

        setUserList((prev) => {
          const idx = prev.findIndex((u) => u.id_user === loggedUser.id_user);
          if (idx >= 0) {
            return prev.map((u) => (u.id_user === loggedUser.id_user ? { ...u, ...loggedUser } : u));
          }
          return [...prev, loggedUser];
        });
        persistUserSessionSnapshot(loggedUser);
        // Sinkronisasi token Bearer (Laravel) & header konteks pengguna sebelum refresh data
        if (typeof data.token === 'string' && data.token.trim()) {
          setAuthToken(data.token);
        }
        try {
          localStorage.setItem('ppdi_current_user_id', String(loggedUser.id_user));
          localStorage.setItem('ppdi_current_user_role', loggedUser.role);
          localStorage.setItem('ppdi_current_user_name', loggedUser.nama || loggedUser.username || '');
        } catch (_) {}
        setHasLoadedUsersFromServer(true);

        setIsAuthenticated(true);
        setSessionExpiredNotice(null);
        const loginNow = Date.now();
        lastActivityAtRef.current = loginNow;
        localStorage.setItem(STORAGE_KEYS.AUTH, 'true');
        localStorage.setItem(STORAGE_KEYS.LAST_ACTIVITY, String(loginNow));
        setCurrentUserId(loggedUser.id_user);
        setActiveTab('dashboard');

        const isDefault = Boolean(loggedUser.is_default_password);

        if (isDefault) {
          setMustChangeDefaultPassword(true);
          setIsChangePasswordModalOpen(true);
          try {
            localStorage.setItem(STORAGE_KEYS.MUST_CHANGE_PASS, 'true');
          } catch (_) {}
        } else {
          setMustChangeDefaultPassword(false);
          setIsChangePasswordModalOpen(false);
          try {
            localStorage.removeItem(STORAGE_KEYS.MUST_CHANGE_PASS);
          } catch (_) {}
        }

        await refreshDataFromMySQL({ silent: true });
        return { success: true };
      }

      // 2. Kredensial ditolak oleh backend (401 atau success: false)
      if (res.status === 401 || (data && data.success === false)) {
        return {
          success: false,
          message: data?.message || 'Password yang Anda masukkan salah. Silakan periksa kembali.',
        };
      }

      // 3. Error respons backend lainnya (400, 403, 500, dll.)
      if (!res.ok) {
        return {
          success: false,
          message: data?.message || res.error || 'Autentikasi gagal. Silakan periksa kembali username dan password.',
        };
      }

      return { success: false, message: 'Autentikasi gagal. Kredensial tidak valid.' };
    } catch (err: any) {
      // 4. Offline Fallback HANYA jika server backend tidak dapat dihubungi sama sekali (network error):
      // Wajib memvalidasi password secara ketat terhadap user yang tersimpan!
      const cleanLower = cleanUser.toLowerCase();
      const matched = userList.find(
        (u) => u.username.toLowerCase() === cleanLower || u.email.toLowerCase() === cleanLower
      );

      if (matched) {
        // Validasi password ketat di mode offline
        const storedPass = matched.password || 'admin';
        const isPassValid = cleanPass === storedPass || cleanPass === PRIMARY_DEFAULT_PASSWORD;
        if (isPassValid) {
          setIsAuthenticated(true);
          setSessionExpiredNotice(null);
          const offlineLoginNow = Date.now();
          lastActivityAtRef.current = offlineLoginNow;
          localStorage.setItem(STORAGE_KEYS.AUTH, 'true');
          localStorage.setItem(STORAGE_KEYS.LAST_ACTIVITY, String(offlineLoginNow));
          setCurrentUserId(matched.id_user);
          setActiveTab('dashboard');
          persistUserSessionSnapshot({ ...matched, password: cleanPass });

          const isDefault = isDefaultPasswordRequired({ ...matched, password: cleanPass });
          if (isDefault) {
            setMustChangeDefaultPassword(true);
            setIsChangePasswordModalOpen(true);
            try {
              localStorage.setItem(STORAGE_KEYS.MUST_CHANGE_PASS, 'true');
            } catch (_) {}
          } else {
            setMustChangeDefaultPassword(false);
            setIsChangePasswordModalOpen(false);
            try {
              localStorage.removeItem(STORAGE_KEYS.MUST_CHANGE_PASS);
            } catch (_) {}
          }

          return { success: true };
        } else {
          return {
            success: false,
            message: 'Password yang Anda masukkan salah. Silakan periksa kembali.',
          };
        }
      }

      return {
        success: false,
        message: 'Pengguna tidak ditemukan atau kredensial tidak valid.',
      };
    }
  };

  const logout = useCallback((options?: { reason?: 'manual' | 'idle' }) => {
    // Informasikan backend (Laravel / Express) secara non-blocking jika token sesi aktif
    if (getAuthToken()) {
      void safeFetchJson('/api/auth/logout', { method: 'POST' });
    }
    setIsAuthenticated(false);
    knownPendingPendaftaranIdsRef.current = null;
    knownPendingUserIdRef.current = null;
    clearAuthSessionStorage();
    try {
      localStorage.removeItem(STORAGE_KEYS.AUTH);
      localStorage.removeItem(STORAGE_KEYS.MUST_CHANGE_PASS);
      localStorage.removeItem(STORAGE_KEYS.USER_SESSION);
      localStorage.removeItem(STORAGE_KEYS.LAST_ACTIVITY);
      if (options?.reason === 'idle') {
        clearAllMemberCaches();
      }
    } catch (_) {}
    setMustChangeDefaultPassword(false);
    setIsChangePasswordModalOpen(false);
    setActiveTab('dashboard');
    if (options?.reason === 'idle') {
      setSessionExpiredNotice(IDLE_LOGOUT_NOTICE);
    } else {
      setSessionExpiredNotice(null);
    }
  }, []);

  // Auto-logout otomatis setelah 30 menit tidak aktif (idle) demi keamanan data anggota
  useEffect(() => {
    if (!isAuthenticated || typeof window === 'undefined') return;

    let idleTimerId: number | null = null;
    let lastPersistedAt = 0;

    const persistActivityTimestamp = (ts: number, force = false) => {
      lastActivityAtRef.current = ts;
      if (force || ts - lastPersistedAt >= 5000) {
        lastPersistedAt = ts;
        try {
          localStorage.setItem(STORAGE_KEYS.LAST_ACTIVITY, String(ts));
        } catch (_) {}
      }
    };

    const scheduleIdleTimer = () => {
      if (idleTimerId !== null) {
        window.clearTimeout(idleTimerId);
      }
      const elapsed = Date.now() - lastActivityAtRef.current;
      const remaining = Math.max(0, IDLE_TIMEOUT_MS - elapsed);
      idleTimerId = window.setTimeout(() => {
        // Re-check against cross-tab localStorage timestamp before logging out
        try {
          const storedRaw = localStorage.getItem(STORAGE_KEYS.LAST_ACTIVITY);
          const storedTs = storedRaw ? Number(storedRaw) : 0;
          if (Number.isFinite(storedTs) && storedTs > lastActivityAtRef.current) {
            lastActivityAtRef.current = storedTs;
          }
        } catch (_) {}

        if (Date.now() - lastActivityAtRef.current >= IDLE_TIMEOUT_MS) {
          logout({ reason: 'idle' });
        } else {
          scheduleIdleTimer();
        }
      }, remaining);
    };

    const checkIdleExpirationNow = (): boolean => {
      try {
        const storedRaw = localStorage.getItem(STORAGE_KEYS.LAST_ACTIVITY);
        const storedTs = storedRaw ? Number(storedRaw) : 0;
        if (Number.isFinite(storedTs) && storedTs > lastActivityAtRef.current) {
          lastActivityAtRef.current = storedTs;
        }
      } catch (_) {}

      if (Date.now() - lastActivityAtRef.current >= IDLE_TIMEOUT_MS) {
        logout({ reason: 'idle' });
        return true;
      }
      return false;
    };

    // Initialize timestamp from storage (or now) when authenticated session mounts
    try {
      const storedRaw = localStorage.getItem(STORAGE_KEYS.LAST_ACTIVITY);
      const storedTs = storedRaw ? Number(storedRaw) : 0;
      if (Number.isFinite(storedTs) && storedTs > 0) {
        if (Date.now() - storedTs >= IDLE_TIMEOUT_MS) {
          logout({ reason: 'idle' });
          return;
        }
        lastActivityAtRef.current = storedTs;
      } else {
        persistActivityTimestamp(Date.now(), true);
      }
    } catch (_) {
      persistActivityTimestamp(Date.now(), true);
    }

    scheduleIdleTimer();

    const handleUserActivity = () => {
      const now = Date.now();
      // Only throttle high-frequency pointer/scroll events to avoid extra work
      if (now - lastActivityAtRef.current < 1000) return;
      persistActivityTimestamp(now, false);
      scheduleIdleTimer();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (!checkIdleExpirationNow()) {
          scheduleIdleTimer();
        }
      }
    };

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === STORAGE_KEYS.LAST_ACTIVITY && e.newValue) {
        const syncedTs = Number(e.newValue);
        if (Number.isFinite(syncedTs) && syncedTs > lastActivityAtRef.current) {
          lastActivityAtRef.current = syncedTs;
          scheduleIdleTimer();
        }
      } else if (e.key === STORAGE_KEYS.AUTH && e.newValue !== 'true') {
        setIsAuthenticated(false);
      }
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
      'click',
      'wheel',
    ];

    activityEvents.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('storage', handleStorageSync);

    // Fallback periodic check every 30s in case browser throttles long timeouts during sleep
    const heartbeatIntervalId = window.setInterval(() => {
      checkIdleExpirationNow();
    }, 30_000);

    return () => {
      if (idleTimerId !== null) window.clearTimeout(idleTimerId);
      window.clearInterval(heartbeatIntervalId);
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('storage', handleStorageSync);
    };
  }, [isAuthenticated, logout]);

  const resetAllData = () => {
    setAnggotaList([]);
    setRiwayatList([]);
    setKeanggotaanList([]);
    setIuranList([]);
    setCurrentUserId(1);
    setSelectedKecamatanFilter('all');
    localStorage.removeItem(STORAGE_KEYS.ANGGOTA);
    localStorage.removeItem(STORAGE_KEYS.RIWAYAT);
    localStorage.removeItem(STORAGE_KEYS.KEANGGOTAAN);
    localStorage.removeItem(STORAGE_KEYS.IURAN);
    localStorage.removeItem(STORAGE_KEYS.CURRENT_USER_ID);
    clearAllMemberCaches();
    setMemberCacheUpdatedAt(null);
    refreshDataFromMySQL({ force: true });
  };

  const findMemberByKtaOrNik = (query: string): AnggotaFullDetail | null => {
    if (!query || !query.trim()) return null;
    const rawTrimmed = query.trim();

    // 1. Try decoding as an encrypted QR token or short URL first
    const decoded = decodeKtaToken(rawTrimmed);
    if (decoded && decoded.valid) {
      const matchByToken = fullMembers.find((m) => {
        if (decoded.no_kta && m.keanggotaan?.no_kta && m.keanggotaan.no_kta.toLowerCase() === decoded.no_kta.toLowerCase()) {
          return true;
        }
        if (decoded.nik && m.anggota.nik.toLowerCase() === decoded.nik.toLowerCase()) {
          return true;
        }
        if (decoded.id_anggota && m.anggota.id_anggota === decoded.id_anggota) {
          return true;
        }
        return false;
      });
      if (matchByToken) return matchByToken;
    }

    // 1b. Try extracting id_anggota / v query param when a full verification URL is scanned or pasted
    if (/^https?:\/\//i.test(rawTrimmed) || rawTrimmed.includes('id_anggota=')) {
      try {
        const parsedUrl = new URL(
          rawTrimmed.startsWith('http') ? rawTrimmed : `https://verify.local/${rawTrimmed.replace(/^\?/, '?')}`
        );
        const paramVal = (
          parsedUrl.searchParams.get('id_anggota') ||
          parsedUrl.searchParams.get('v') ||
          parsedUrl.searchParams.get('token') ||
          ''
        ).trim();
        if (paramVal) {
          const matchByParam = fullMembers.find(
            (m) =>
              String(m.anggota.id_anggota).toLowerCase() === paramVal.toLowerCase() ||
              (m.keanggotaan?.no_kta && m.keanggotaan.no_kta.toLowerCase() === paramVal.toLowerCase()) ||
              m.anggota.nik.toLowerCase() === paramVal.toLowerCase()
          );
          if (matchByParam) return matchByParam;
        }
      } catch (_) {}
    }

    // 2. Standard search query (No KTA, NIK, ID, or Nama)
    const cleanQuery = rawTrimmed.toLowerCase();
    return (
      fullMembers.find(
        (m) =>
          String(m.anggota.id_anggota).toLowerCase() === cleanQuery ||
          m.anggota.nik.toLowerCase() === cleanQuery ||
          (m.keanggotaan?.no_kta && m.keanggotaan.no_kta.toLowerCase() === cleanQuery) ||
          m.anggota.nama_lengkap.toLowerCase().includes(cleanQuery)
      ) || null
    );
  };

  const contextValue = useMemo(
    () => ({
      hasPermission,
      anggotaList,
      riwayatList,
      keanggotaanList,
      iuranList,
      desaList,
      kecamatanList,
      jabatanList,
      users: userList,
      currentUser,
      activeTab,
      setActiveTab,
      arsipSubTab,
      setArsipSubTab,
      selectedKecamatanFilter,
      setSelectedKecamatanFilter,
      fullMembers,
      visibleMembers,
      autoArchivePurnaEnabled,
      setAutoArchivePurnaEnabled,
      archivedPurnaMap,
      archivedPurnaMembers,
      isMemberArchivedPurna,
      archivePurnaMember,
      unarchivePurnaMember,
      runAutoArchivePurnaTugas,
      pendaftaranList,
      visiblePendaftaran,
      pendingPendaftaranCount,
      submitPendaftaran,
      updatePendaftaran,
      approvePendaftaran,
      rejectPendaftaran,
      deletePendaftaran,
      browserNotifPermission,
      browserNotifEnabled,
      setBrowserNotifEnabled,
      requestBrowserNotifications,
      testBrowserNotification,
      createUser,
      updateUser,
      deleteUser,
      changePassword,
      isChangePasswordModalOpen,
      setIsChangePasswordModalOpen,
      mustChangeDefaultPassword,
      setMustChangeDefaultPassword,
      openChangePasswordModal,
      closeChangePasswordModal,
      appSettings,
      updateAppSettings,
      updateChairmanSettings,
      addAnggotaWithJobAndKta,
      batchImportAnggota,
      bulkGenerateNipd,
      updateAnggota,
      updateKeanggotaanJabatan,
      deleteAnggota,
      addRiwayatJabatan,
      updateRiwayatJabatan,
      deleteRiwayatJabatan,
      updateRiwayatStatus,
      updateKTAStatus,
      addIuran,
      verifyIuran,
      switchUser,
      resetAllData,
      refreshDataFromMySQL,
      isSyncing,
      memberCacheUpdatedAt,
      invalidateMemberCache,
      findMemberByKtaOrNik,
      isAuthenticated,
      login,
      logout,
      sessionExpiredNotice,
      clearSessionExpiredNotice,
      dbStatus,
      isCheckingDb,
      initialDbCheckDone,
      dbAlertVisible,
      setDbAlertVisible,
      isDbModalOpen,
      setIsDbModalOpen,
      checkDbStatus,
      testCustomDbConnection,
      reconnectDb,
      saveDbEnvConfig,
      initDbTables,
      dbLogs,
      addDbLogEntry,
      clearDbLogs,
      activityLogs,
      addActivityLog,
      clearActivityLogs,
    }),
    [
      hasPermission,
      anggotaList,
      riwayatList,
      keanggotaanList,
      iuranList,
      desaList,
      kecamatanList,
      jabatanList,
      userList,
      currentUser,
      activeTab,
      arsipSubTab,
      selectedKecamatanFilter,
      fullMembers,
      visibleMembers,
      autoArchivePurnaEnabled,
      setAutoArchivePurnaEnabled,
      archivedPurnaMap,
      archivedPurnaMembers,
      isMemberArchivedPurna,
      archivePurnaMember,
      unarchivePurnaMember,
      runAutoArchivePurnaTugas,
      pendaftaranList,
      visiblePendaftaran,
      pendingPendaftaranCount,
      browserNotifPermission,
      browserNotifEnabled,
      setBrowserNotifEnabled,
      requestBrowserNotifications,
      testBrowserNotification,
      isChangePasswordModalOpen,
      mustChangeDefaultPassword,
      openChangePasswordModal,
      closeChangePasswordModal,
      appSettings,
      refreshDataFromMySQL,
      isSyncing,
      memberCacheUpdatedAt,
      invalidateMemberCache,
      isAuthenticated,
      logout,
      sessionExpiredNotice,
      clearSessionExpiredNotice,
      dbStatus,
      isCheckingDb,
      initialDbCheckDone,
      dbAlertVisible,
      isDbModalOpen,
      checkDbStatus,
      dbLogs,
      activityLogs,
      addActivityLog,
      clearActivityLogs,
    ]
  );

  return (
    <PPDIContext.Provider value={contextValue}>
      {children}
    </PPDIContext.Provider>
  );
};

export const usePPDI = () => {
  const context = useContext(PPDIContext);
  if (!context) {
    throw new Error('usePPDI must be used within a PPDIProvider');
  }
  return context;
};

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { usePPDI } from '../context/PPDIContext';
import { useFeedback } from '../context/FeedbackContext';
import { AnggotaFullDetail } from '../types/ppdi';
import {
  formatDateIndo,
  formatReferenceDateIndo,
  getTodayLocalDate,
  dispatchWhatsAppNotification,
  isFonnteWebhookActive,
  formatPhoneForWhatsApp,
  safeFetchJson,
  isExemptFromPurnaTugas,
} from '../utils/ppdiHelpers';
import {
  ClockAlert,
  AlertTriangle,
  CheckCircle2,
  Send,
  Calendar,
  RefreshCw,
  BellRing,
  Bot,
  Eye,
  StopCircle,
  Settings,
  XCircle,
  Download,
  FileText,
  FileSpreadsheet,
  ChevronDown,
  Filter,
  ExternalLink,
  Archive,
  ArrowRight,
  MessageSquare,
} from 'lucide-react';
import {
  computeRetirementDeadline,
  exportPurnaTugasToExcel,
  exportPurnaTugasToPDF,
} from '../utils/retirementReportExport';
import {
  RetirementDistributionChart,
  RetirementCohortKey,
  getRetirementCohortKey,
} from './RetirementDistributionChart';
import { SendSekdesPurnaModal } from './SendSekdesPurnaModal';

interface RetirementAlertViewProps {
  onOpenDetailModal: (member: AnggotaFullDetail) => void;
}

interface WhatsAppLogRecord {
  id: string;
  timestamp: string;
  direction: string;
  targetOrSender: string;
  idAnggota?: string;
  category?: string;
  status: string;
}

type AutoSendRowStatus = 'sending' | 'sent' | 'failed';

const AUTO_NOTIFY_STORAGE_KEY = 'ppdi_auto_notify_retirement_3m';
function getRetirementDeadlineInfo(birthDateStr?: string): {
  tanggalPurnaTugas: string;
  sisaHari: number;
} {
  return computeRetirementDeadline(birthDateStr);
}

export const RetirementAlertView: React.FC<RetirementAlertViewProps> = ({ onOpenDetailModal }) => {
  const {
    visibleMembers,
    updateRiwayatStatus,
    updateKTAStatus,
    currentUser,
    appSettings,
    updateAppSettings,
    setActiveTab,
    setArsipSubTab,
    hasPermission,
    autoArchivePurnaEnabled,
    setAutoArchivePurnaEnabled,
    isMemberArchivedPurna,
    archivedPurnaMembers,
    archivePurnaMember,
    runAutoArchivePurnaTugas,
  } = usePPDI();
  const { showToast, confirmDialog } = useFeedback();

  const waSettings = appSettings?.whatsappSettings;
  const fonnteActive = isFonnteWebhookActive(waSettings);
  const canOpenWaSettings = hasPermission('settings-whatsapp', 'view');
  const canEditWaSettings = hasPermission('settings-whatsapp', 'edit');

  const [activeCategory, setActiveCategory] = useState<
    'all' | 'h3bulan' | 'kritis' | 'siaga' | 'waspada' | 'sudah'
  >('all');
  const [ageRangeFilter, setAgeRangeFilter] = useState<
    | 'all'
    | '6m'
    | '1y'
    | '2y'
    | '3y'
    | '4y'
    | '5y'
    | 'cohort_y1'
    | 'cohort_y2'
    | 'cohort_y3'
    | 'cohort_y4'
    | 'cohort_y5'
  >('all');
  const [autoNotifyScope, setAutoNotifyScope] = useState<
    'h3bulan' | '6m' | '1y' | '2y' | 'filtered'
  >('h3bulan');
  const [selectedJabatanFilter, setSelectedJabatanFilter] = useState<string>('all');
  const [sendingWaMemberId, setSendingWaMemberId] = useState<string | null>(null);
  const [waFeedback, setWaFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
    waMeUrl?: string;
  } | null>(null);
  const [todayLabel, setTodayLabel] = useState<string>(() => formatReferenceDateIndo());

  useEffect(() => {
    const syncTodayLabel = () => {
      const next = formatReferenceDateIndo(getTodayLocalDate());
      setTodayLabel((prev) => (prev === next ? prev : next));
    };
    const intervalId = window.setInterval(syncTodayLabel, 60000);
    window.addEventListener('focus', syncTodayLabel);
    document.addEventListener('visibilitychange', syncTodayLabel);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncTodayLabel);
      document.removeEventListener('visibilitychange', syncTodayLabel);
    };
  }, []);

  // Auto-notify 3 months before retirement states
  const [autoNotifyEnabled, setAutoNotifyEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(AUTO_NOTIFY_STORAGE_KEY);
      if (saved === 'true') return true;
      if (saved === 'false') return false;
    }
    return Boolean(waSettings?.autoNotifyRetirement3Months);
  });

  useEffect(() => {
    if (typeof waSettings?.autoNotifyRetirement3Months === 'boolean') {
      setAutoNotifyEnabled(waSettings.autoNotifyRetirement3Months);
    }
  }, [waSettings?.autoNotifyRetirement3Months]);

  const [logsLoaded, setLogsLoaded] = useState(false);
  const [notifiedMap, setNotifiedMap] = useState<
    Record<string, { timestamp: string; status: string; category?: string }>
  >({});
  const [rowDeliveryStatus, setRowDeliveryStatus] = useState<
    Record<string, { status: AutoSendRowStatus; detail?: string }>
  >({});
  const [isBatchSending, setIsBatchSending] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    current: number;
    total: number;
    sent: number;
    failed: number;
    mode: 'auto' | 'manual';
  }>({ current: 0, total: 0, sent: 0, failed: 0, mode: 'manual' });
  const [showMessagePreview, setShowMessagePreview] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'excel' | null>(null);
  const [sekdesWaModalOpen, setSekdesWaModalOpen] = useState(false);
  const [sekdesWaTargetDesaId, setSekdesWaTargetDesaId] = useState<string | null>(null);

  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const cancelBatchRef = useRef(false);
  const autoTriggeredForKeyRef = useRef<string>('');

  useEffect(() => {
    if (!isExportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isExportMenuOpen]);

  const isStafPerangkatDesaMember = useCallback((m: AnggotaFullDetail) => {
    const namaJab = (m.jabatanRef?.nama_jabatan || '').toLowerCase().trim();
    const katJab = (m.jabatanRef?.kategori_jabatan || '').toLowerCase().trim();
    const idJab = Number(m.jabatanRef?.id_jabatan ?? m.jabatanTerkini?.id_jabatan ?? 0);
    return (
      idJab === 9 ||
      namaJab === 'staf perangkat desa' ||
      namaJab.includes('staf') ||
      katJab === 'staf desa' ||
      katJab === 'staf perangkat desa'
    );
  }, []);

  const isExcludedFromPurnaTugas = useCallback(
    (m: AnggotaFullDetail) => {
      return (
        isStafPerangkatDesaMember(m) ||
        isExemptFromPurnaTugas(m.jabatanRef, m.jabatanTerkini?.id_jabatan)
      );
    },
    [isStafPerangkatDesaMember]
  );

  const isWithinMonthsWindow = useCallback(
    (m: AnggotaFullDetail, maxMonths: number) => {
      if (isExcludedFromPurnaTugas(m)) return false;
      if (m.statusPensiun === 'Sudah Purna Tugas') return false;
      if (m.sisaMasaPensiunBulan > 0 && m.sisaMasaPensiunBulan <= maxMonths) return true;
      const { sisaHari } = getRetirementDeadlineInfo(m.anggota.tanggal_lahir);
      const maxDays = maxMonths === 3 ? 92 : Math.ceil(maxMonths * 30.5);
      return sisaHari > 0 && sisaHari <= maxDays;
    },
    [isExcludedFromPurnaTugas]
  );

  const isWithin3MonthsWindow = useCallback(
    (m: AnggotaFullDetail) => isWithinMonthsWindow(m, 3),
    [isWithinMonthsWindow]
  );

  // Load WhatsApp outbound logs from server to avoid duplicate automatic alerts
  const fetchWhatsAppLogs = useCallback(async () => {
    try {
      const res = await safeFetchJson<{ success: boolean; logs: WhatsAppLogRecord[] }>('/api/whatsapp/logs');
      if (res.ok && res.data?.success && Array.isArray(res.data.logs)) {
        const nextMap: Record<string, { timestamp: string; status: string; category?: string }> = {};
        for (const log of res.data.logs) {
          if (
            log.direction === 'outbound' &&
            log.status !== 'failed' &&
            (log.category === 'otomatis-pensiun-3-bulan' || log.category === 'peringatan-purna-tugas')
          ) {
            if (log.idAnggota && !nextMap[log.idAnggota]) {
              nextMap[log.idAnggota] = {
                timestamp: log.timestamp,
                status: log.status,
                category: log.category,
              };
            }
          }
        }
        setNotifiedMap(nextMap);
      }
    } catch {
      // ignore fetch error on offline preview
    } finally {
      setLogsLoaded(true);
    }
  }, []);

  useEffect(() => {
    fetchWhatsAppLogs();
  }, [fetchWhatsAppLogs]);

  // Categorize members (Kepala Desa, Staf Perangkat Desa, & anggota yang sudah diarsipkan dikecualikan dari peringatan harian)
  const categorized = useMemo(() => {
    const eligibleRetirementMembers = visibleMembers.filter(
      (m) => !isExcludedFromPurnaTugas(m) && !isMemberArchivedPurna(m)
    );

    const cohortBuckets: Record<RetirementCohortKey, AnggotaFullDetail[]> = {
      y1: [],
      y2: [],
      y3: [],
      y4: [],
      y5: [],
    };
    eligibleRetirementMembers.forEach((m) => {
      const key = getRetirementCohortKey(m.anggota.tanggal_lahir);
      if (key === 'y1' || key === 'y2' || key === 'y3' || key === 'y4' || key === 'y5') {
        cohortBuckets[key].push(m);
      }
    });

    const h3bulan = eligibleRetirementMembers.filter((m) => isWithin3MonthsWindow(m));
    const within6m = eligibleRetirementMembers.filter((m) => isWithinMonthsWindow(m, 6));
    const within1y = cohortBuckets.y1;
    const within2y = [...cohortBuckets.y1, ...cohortBuckets.y2];
    const within3y = [...cohortBuckets.y1, ...cohortBuckets.y2, ...cohortBuckets.y3];
    const within4y = [
      ...cohortBuckets.y1,
      ...cohortBuckets.y2,
      ...cohortBuckets.y3,
      ...cohortBuckets.y4,
    ];
    const within5y = [
      ...cohortBuckets.y1,
      ...cohortBuckets.y2,
      ...cohortBuckets.y3,
      ...cohortBuckets.y4,
      ...cohortBuckets.y5,
    ];
    const kritis = eligibleRetirementMembers.filter((m) => m.statusPensiun === 'Kritis (<6 Bln)');
    const siaga = eligibleRetirementMembers.filter((m) => m.statusPensiun === 'Siaga (<1 Thn)');
    const waspada = eligibleRetirementMembers.filter((m) => m.statusPensiun === 'Waspada (<2 Thn)');
    const sudah = eligibleRetirementMembers.filter((m) => m.statusPensiun === 'Sudah Purna Tugas');

    return {
      eligibleRetirementMembers,
      cohortBuckets,
      h3bulan,
      within6m,
      within1y,
      within2y,
      within3y,
      within4y,
      within5y,
      kritis,
      siaga,
      waspada,
      sudah,
      allAlerts: [...kritis, ...siaga, ...waspada, ...sudah],
    };
  }, [
    visibleMembers,
    isExcludedFromPurnaTugas,
    isMemberArchivedPurna,
    isWithin3MonthsWindow,
    isWithinMonthsWindow,
  ]);

  // Daftar jabatan strategis yang muncul pada tabel purna tugas (otomatis mengecualikan Staf Perangkat Desa)
  const strategicJabatanOptions = useMemo(() => {
    const names = new Set<string>();
    categorized.eligibleRetirementMembers.forEach((m) => {
      if (isExcludedFromPurnaTugas(m)) return;
      const nama = (m.jabatanRef?.nama_jabatan || '').trim();
      if (nama && !nama.toLowerCase().includes('staf')) {
        names.add(nama);
      }
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'id'));
  }, [categorized.eligibleRetirementMembers, isExcludedFromPurnaTugas]);

  const displayList = useMemo(() => {
    let baseList = categorized.allAlerts;

    // Filter Rentang Usia (kumulatif 6 bln - 5 thn atau cohort spesifik dari klik grafik)
    if (ageRangeFilter === '6m') {
      baseList = categorized.within6m;
    } else if (ageRangeFilter === '1y') {
      baseList = categorized.within1y;
    } else if (ageRangeFilter === '2y') {
      baseList = categorized.within2y;
    } else if (ageRangeFilter === '3y') {
      baseList = categorized.within3y;
    } else if (ageRangeFilter === '4y') {
      baseList = categorized.within4y;
    } else if (ageRangeFilter === '5y') {
      baseList = categorized.within5y;
    } else if (ageRangeFilter === 'cohort_y1') {
      baseList = categorized.cohortBuckets.y1;
    } else if (ageRangeFilter === 'cohort_y2') {
      baseList = categorized.cohortBuckets.y2;
    } else if (ageRangeFilter === 'cohort_y3') {
      baseList = categorized.cohortBuckets.y3;
    } else if (ageRangeFilter === 'cohort_y4') {
      baseList = categorized.cohortBuckets.y4;
    } else if (ageRangeFilter === 'cohort_y5') {
      baseList = categorized.cohortBuckets.y5;
    } else if (activeCategory === 'h3bulan') {
      baseList = categorized.h3bulan;
    } else if (activeCategory === 'kritis') {
      baseList = categorized.kritis;
    } else if (activeCategory === 'siaga') {
      baseList = categorized.siaga;
    } else if (activeCategory === 'waspada') {
      baseList = categorized.waspada;
    } else if (activeCategory === 'sudah') {
      baseList = categorized.sudah;
    }

    // Pastikan kolom jabatan selalu mengecualikan Staf Perangkat Desa & jabatan non-eligible
    const filtered = baseList.filter((m) => {
      if (isExcludedFromPurnaTugas(m)) return false;
      if (selectedJabatanFilter !== 'all') {
        return (m.jabatanRef?.nama_jabatan || '').trim() === selectedJabatanFilter;
      }
      return true;
    });

    // Urutkan berdasarkan sisa hari menuju pensiun paling dekat
    return [...filtered].sort((a, b) => {
      const aDays = getRetirementDeadlineInfo(a.anggota.tanggal_lahir).sisaHari;
      const bDays = getRetirementDeadlineInfo(b.anggota.tanggal_lahir).sisaHari;
      return aDays - bDays;
    });
  }, [categorized, ageRangeFilter, activeCategory, selectedJabatanFilter, isExcludedFromPurnaTugas]);

  // Target list untuk panel Notifikasi Otomatis WhatsApp sesuai cakupan yang dipilih
  const autoNotifyScopeMembers = useMemo(() => {
    if (autoNotifyScope === '6m') return categorized.within6m;
    if (autoNotifyScope === '1y') return categorized.within1y;
    if (autoNotifyScope === '2y') return categorized.within2y;
    if (autoNotifyScope === 'filtered') return displayList;
    return categorized.h3bulan;
  }, [autoNotifyScope, categorized, displayList]);

  const autoNotifyScopeLabel = useMemo(() => {
    const labels: Record<typeof autoNotifyScope, string> = {
      h3bulan: 'H-3 Bulan (≤ 3 Bln)',
      '6m': '≤ 6 Bulan ke Depan',
      '1y': '≤ 1 Tahun ke Depan',
      '2y': '≤ 2 Tahun ke Depan',
      filtered: 'Daftar Tabel Purna Tugas Aktif',
    };
    return labels[autoNotifyScope];
  }, [autoNotifyScope]);

  const eligibleAutoNotifyWithPhone = useMemo(() => {
    return autoNotifyScopeMembers.filter((m) => {
      const clean = formatPhoneForWhatsApp(m.anggota.no_hp_wa);
      return Boolean(clean && clean.length >= 8);
    });
  }, [autoNotifyScopeMembers]);

  const pendingAutoNotifyMembers = useMemo(() => {
    return eligibleAutoNotifyWithPhone.filter((m) => !notifiedMap[m.anggota.id_anggota]);
  }, [eligibleAutoNotifyWithPhone, notifiedMap]);

  const notifiedScopeCount = eligibleAutoNotifyWithPhone.length - pendingAutoNotifyMembers.length;
  const missingPhoneScopeCount = autoNotifyScopeMembers.length - eligibleAutoNotifyWithPhone.length;

  // Create WhatsApp message template (khusus penekanan 3 bulan sebelum masa bakti berakhir)
  const buildRetirementWAMessage = useCallback(
    (m: AnggotaFullDetail) => {
      const is3Months = isWithin3MonthsWindow(m);
      const { tanggalPurnaTugas, sisaHari } = getRetirementDeadlineInfo(m.anggota.tanggal_lahir);
      const sisaTahun = m.sisaMasaPensiunTahun;
      const sisaBulanMod = m.sisaMasaPensiunBulan % 12;

      const sisaWaktuEfektifText =
        m.sisaMasaPensiunBulan > 0
          ? `*${m.sisaMasaPensiunBulan} Bulan* (${sisaHari > 0 ? `±${sisaHari} hari` : 'segera'})`
          : sisaHari > 0
          ? `*${sisaHari} Hari*`
          : '*Segera*';

      if (is3Months) {
        return `*NOTIFIKASI OTOMATIS H-3 BULAN MASA PURNA TUGAS*
PPDI KABUPATEN BANDUNG

Kepada Yth:
*${m.anggota.nama_lengkap}*
NIK: ${m.anggota.nik}
Jabatan: ${m.jabatanRef?.nama_jabatan || 'Perangkat Desa'} — Desa ${m.desa?.nama_desa || '-'}, Kec. ${m.kecamatan?.nama_kecamatan || '-'}

Berdasarkan regulasi batas usia pensiun perangkat desa (60 tahun / UU Desa) dan data kepegawaian PPDI Kab. Bandung, masa bakti Anda akan segera berakhir dalam waktu kurang dari 3 bulan:
- Tanggal Lahir: ${formatDateIndo(m.anggota.tanggal_lahir)}
- Estimasi Berakhir Masa Bakti: *${formatDateIndo(tanggalPurnaTugas)}*
- Sisa Waktu Efektif: ${sisaWaktuEfektifText}

Mohon untuk segera menyiapkan berkas administrasi purna tugas, SK Pemberhentian, serta melakukan koordinasi serah terima tugas dengan Kepala Desa, BPD, dan Pengurus PPDI setempat.

Terima kasih atas dedikasi dan pengabdian terbaik Anda bagi kemajuan desa.`;
      }

      const isAlreadyRetired = m.statusPensiun === 'Sudah Purna Tugas';
      const statusDetailText = isAlreadyRetired
        ? 'Sudah Purna Tugas (Genap 60 Tahun)'
        : m.sisaMasaPensiunBulan <= 0 && sisaHari > 0
        ? `${m.statusPensiun} (Sisa ${sisaHari} hari)`
        : `${m.statusPensiun} (Sisa ${sisaTahun} thn ${sisaBulanMod} bln)`;

      return `*PEMBERITAHUAN MASA PURNA TUGAS PERANGKAT DESA*
PPDI KABUPATEN BANDUNG

Kepada Yth:
*${m.anggota.nama_lengkap}*
NIK: ${m.anggota.nik}
Jabatan: ${m.jabatanRef?.nama_jabatan || 'Perangkat Desa'} — Desa ${m.desa?.nama_desa || '-'}, Kec. ${m.kecamatan?.nama_kecamatan || '-'}

Berdasarkan UU Desa (batas usia pensiun 60 tahun) dan basis data kepegawaian PPDI Kab. Bandung:
- Tanggal Lahir: ${formatDateIndo(m.anggota.tanggal_lahir)}
- Estimasi Purna Tugas (60 Tahun): *${formatDateIndo(tanggalPurnaTugas)}*
- Status: *${statusDetailText}*

Mohon untuk segera mempersiapkan berkas administrasi purna tugas dan melakukan koordinasi bersama Kepala Desa, BPD, serta Pengurus PPDI setempat.
Terima kasih atas dedikasi dan pengabdian terbaik Anda bagi kemajuan desa.`;
    },
    [isWithin3MonthsWindow]
  );

  const runBatch3MonthDispatch = useCallback(
    async (targets: AnggotaFullDetail[], mode: 'auto' | 'manual') => {
      if (!fonnteActive || targets.length === 0 || isBatchSending) return;

      cancelBatchRef.current = false;
      setIsBatchSending(true);
      setBatchProgress({
        current: 0,
        total: targets.length,
        sent: 0,
        failed: 0,
        mode,
      });

      const batchId = `pensiun_${autoNotifyScope}_${Date.now()}`;
      let sent = 0;
      let failed = 0;

      for (let i = 0; i < targets.length; i++) {
        if (cancelBatchRef.current) break;
        const member = targets[i];
        const idAnggota = member.anggota.id_anggota;
        const is3Months = isWithin3MonthsWindow(member);
        const category = is3Months ? 'otomatis-pensiun-3-bulan' : 'peringatan-purna-tugas';

        setRowDeliveryStatus((prev) => ({
          ...prev,
          [idAnggota]: { status: 'sending', detail: 'Mengirim...' },
        }));

        const res = await dispatchWhatsAppNotification({
          phone: member.anggota.no_hp_wa,
          message: buildRetirementWAMessage(member),
          recipientName: member.anggota.nama_lengkap,
          idAnggota,
          category,
          batchId,
          whatsappSettings: waSettings,
        });

        if (res.success) {
          sent++;
          const nowIso = new Date().toISOString();
          setRowDeliveryStatus((prev) => ({
            ...prev,
            [idAnggota]: { status: 'sent', detail: 'Terkirim otomatis' },
          }));
          setNotifiedMap((prev) => ({
            ...prev,
            [idAnggota]: {
              timestamp: nowIso,
              status: 'sent',
              category,
            },
          }));
        } else {
          failed++;
          setRowDeliveryStatus((prev) => ({
            ...prev,
            [idAnggota]: { status: 'failed', detail: res.message },
          }));
        }

        setBatchProgress({
          current: i + 1,
          total: targets.length,
          sent,
          failed,
          mode,
        });

        if (i < targets.length - 1 && !cancelBatchRef.current) {
          await new Promise((r) => setTimeout(r, 300));
        }
      }

      setIsBatchSending(false);
      await fetchWhatsAppLogs();
      const summaryText =
        mode === 'auto'
          ? `Pengiriman otomatis WA (${autoNotifyScopeLabel}) selesai: ${sent} terkirim${failed > 0 ? `, ${failed} gagal` : ''}.`
          : `Notifikasi massal WA (${autoNotifyScopeLabel}) selesai: ${sent} berhasil dikirim${failed > 0 ? `, ${failed} gagal` : ''}.`;
      setWaFeedback({
        type: sent > 0 && failed === 0 ? 'success' : sent > 0 ? 'success' : 'error',
        text: summaryText,
      });
      showToast(summaryText, sent > 0 ? 'success' : 'error', { title: 'Notifikasi WhatsApp Massal' });
    },
    [
      fonnteActive,
      isBatchSending,
      autoNotifyScope,
      autoNotifyScopeLabel,
      isWithin3MonthsWindow,
      buildRetirementWAMessage,
      waSettings,
      fetchWhatsAppLogs,
    ]
  );

  // Automatic execution when module opens & auto-notify toggle + Fonnte Gateway are active
  useEffect(() => {
    if (!autoNotifyEnabled || !fonnteActive || !logsLoaded || isBatchSending) return;
    if (pendingAutoNotifyMembers.length === 0) return;

    const batchKey = `${autoNotifyScope}:${pendingAutoNotifyMembers
      .map((m) => m.anggota.id_anggota)
      .sort()
      .join(',')}`;
    if (autoTriggeredForKeyRef.current === batchKey) return;

    autoTriggeredForKeyRef.current = batchKey;
    runBatch3MonthDispatch(pendingAutoNotifyMembers, 'auto');
  }, [
    autoNotifyEnabled,
    autoNotifyScope,
    fonnteActive,
    logsLoaded,
    isBatchSending,
    pendingAutoNotifyMembers,
    runBatch3MonthDispatch,
  ]);

  const handleToggleAutoNotify = async (nextVal: boolean) => {
    setAutoNotifyEnabled(nextVal);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(AUTO_NOTIFY_STORAGE_KEY, String(nextVal));
    }
    if (canEditWaSettings && waSettings) {
      try {
        await updateAppSettings({
          whatsappSettings: {
            ...waSettings,
            autoNotifyRetirement3Months: nextVal,
          },
        });
      } catch {
        // local preference already saved
      }
    }
    if (nextVal && !fonnteActive) {
      const msg =
        'Mode otomatis diaktifkan, namun Gateway WhatsApp belum aktif. Aktifkan token perangkat di menu Pengaturan WhatsApp agar pengiriman otomatis berjalan.';
      setWaFeedback({
        type: 'error',
        text: msg,
      });
      showToast(msg, 'warning', { title: 'Gateway WhatsApp Belum Aktif' });
    }
  };

  const handleSendRetirementWA = async (m: AnggotaFullDetail) => {
    const idAnggota = m.anggota.id_anggota;
    const is3Months = isWithin3MonthsWindow(m);
    setSendingWaMemberId(idAnggota);
    setRowDeliveryStatus((prev) => ({
      ...prev,
      [idAnggota]: { status: 'sending', detail: 'Mengirim...' },
    }));
    try {
      const result = await dispatchWhatsAppNotification({
        phone: m.anggota.no_hp_wa,
        message: buildRetirementWAMessage(m),
        recipientName: m.anggota.nama_lengkap,
        idAnggota,
        category: is3Months ? 'otomatis-pensiun-3-bulan' : 'peringatan-purna-tugas',
        whatsappSettings: waSettings,
      });

      if (result.success) {
        setRowDeliveryStatus((prev) => ({
          ...prev,
          [idAnggota]: {
            status: 'sent',
            detail: result.mode === 'fonnte' ? 'Terkirim otomatis' : 'Via wa.me',
          },
        }));
        setNotifiedMap((prev) => ({
          ...prev,
          [idAnggota]: {
            timestamp: new Date().toISOString(),
            status: result.mode === 'fonnte' ? 'sent' : 'wa_me',
            category: is3Months ? 'otomatis-pensiun-3-bulan' : 'peringatan-purna-tugas',
          },
        }));
      } else {
        setRowDeliveryStatus((prev) => ({
          ...prev,
          [idAnggota]: { status: 'failed', detail: result.message },
        }));
      }

      const waMeUrl = result.mode === 'wa_me' && result.success ? result.waMeUrl : undefined;
      setWaFeedback({
        type: result.success ? 'success' : 'error',
        text: result.message,
        waMeUrl,
      });
      showToast(result.message, result.success ? 'success' : 'error', {
        title: result.mode === 'fonnte' ? 'WhatsApp Otomatis' : 'WhatsApp (wa.me)',
        actionLabel: waMeUrl ? 'Buka Chat WhatsApp' : undefined,
        actionHref: waMeUrl,
      });
    } finally {
      setSendingWaMemberId(null);
    }
  };

  const handleProsesPurnaTugas = async (m: AnggotaFullDetail) => {
    const confirmed = await confirmDialog({
      title: 'Proses & Arsipkan Purna Tugas',
      message: `Konfirmasi memproses purna tugas & mengarsipkan ${m.anggota.nama_lengkap}?\n\nStatus jabatan akan diubah menjadi 'Purna Tugas', KTA menjadi 'Non-Aktif', dan anggota akan dipindahkan ke modul Arsip (tidak lagi muncul di notifikasi peringatan harian).`,
      confirmLabel: 'Ya, Proses & Arsipkan',
      cancelLabel: 'Batal',
      tone: 'warning',
    });
    if (confirmed) {
      await archivePurnaMember(m, 'manual');
      const msg = `${m.anggota.nama_lengkap} telah diproses Purna Tugas dan dipindahkan ke modul Arsip.`;
      setWaFeedback({ type: 'success', text: msg });
      showToast(msg, 'success', { title: 'Arsip Purna Tugas' });
    }
  };

  const handleManualAutoArchive = async () => {
    const count = await runAutoArchivePurnaTugas();
    const msg =
      count > 0
        ? `${count} anggota purna tugas berhasil diarsipkan ke modul Arsip dan dikeluarkan dari notifikasi peringatan harian.`
        : 'Semua anggota yang telah memasuki masa purna tugas sudah tersimpan di modul Arsip.';
    setWaFeedback({ type: 'success', text: msg });
    showToast(msg, 'success', { title: 'Sinkronisasi Arsip' });
  };

  const handleOpenArsipPurna = () => {
    setArsipSubTab('purna');
    setActiveTab('arsip');
  };

  const activeCategoryMeta = useMemo(() => {
    if (ageRangeFilter === '6m') {
      return { label: 'Rentang Usia: ≤ 6 Bulan ke Depan (59,5–60 Thn)', slug: 'rentang_6_bulan' };
    }
    if (ageRangeFilter === '1y') {
      return { label: 'Rentang Usia: ≤ 1 Tahun ke Depan (59–60 Thn)', slug: 'rentang_1_tahun' };
    }
    if (ageRangeFilter === '2y') {
      return { label: 'Rentang Usia: ≤ 2 Tahun ke Depan (58–60 Thn)', slug: 'rentang_2_tahun' };
    }
    if (ageRangeFilter === '3y') {
      return { label: 'Rentang Usia: ≤ 3 Tahun ke Depan (57–60 Thn)', slug: 'rentang_3_tahun' };
    }
    if (ageRangeFilter === '4y') {
      return { label: 'Rentang Usia: ≤ 4 Tahun ke Depan (56–60 Thn)', slug: 'rentang_4_tahun' };
    }
    if (ageRangeFilter === '5y') {
      return { label: 'Rentang Usia: ≤ 5 Tahun ke Depan (55–60 Thn)', slug: 'rentang_5_tahun' };
    }
    if (ageRangeFilter === 'cohort_y1') {
      return { label: 'Proyeksi Grafik: ≤ 1 Tahun (Usia 59–60 Thn)', slug: 'kohort_1_tahun' };
    }
    if (ageRangeFilter === 'cohort_y2') {
      return { label: 'Proyeksi Grafik: 1–2 Tahun (Usia 58–59 Thn)', slug: 'kohort_1_2_tahun' };
    }
    if (ageRangeFilter === 'cohort_y3') {
      return { label: 'Proyeksi Grafik: 2–3 Tahun (Usia 57–58 Thn)', slug: 'kohort_2_3_tahun' };
    }
    if (ageRangeFilter === 'cohort_y4') {
      return { label: 'Proyeksi Grafik: 3–4 Tahun (Usia 56–57 Thn)', slug: 'kohort_3_4_tahun' };
    }
    if (ageRangeFilter === 'cohort_y5') {
      return { label: 'Proyeksi Grafik: 4–5 Tahun (Usia 55–56 Thn)', slug: 'kohort_4_5_tahun' };
    }
    const map: Record<typeof activeCategory, { label: string; slug: string }> = {
      all: { label: 'Semua Peringatan Purna Tugas', slug: 'semua_peringatan' },
      h3bulan: { label: 'Prioritas H-3 Bulan (≤ 3 Bulan)', slug: 'h3_bulan' },
      kritis: { label: 'Kritis (< 6 Bulan)', slug: 'kritis' },
      siaga: { label: 'Siaga (< 1 Tahun)', slug: 'siaga' },
      waspada: { label: 'Waspada (< 2 Tahun)', slug: 'waspada' },
      sudah: { label: 'Sudah Purna Tugas (≥ 60 Tahun)', slug: 'sudah_purna' },
    };
    return map[activeCategory];
  }, [activeCategory, ageRangeFilter]);

  const handleExportReport = async (format: 'pdf' | 'excel', scope: 'filtered' | 'all') => {
    const targetMembers = scope === 'all' ? categorized.allAlerts : displayList;
    const label = scope === 'all' ? 'Semua Peringatan Purna Tugas' : activeCategoryMeta.label;
    const slug = scope === 'all' ? 'semua_peringatan' : activeCategoryMeta.slug;

    setIsExportMenuOpen(false);
    if (targetMembers.length === 0) {
      setWaFeedback({
        type: 'error',
        text: `Tidak ada data perangkat desa pada kategori "${label}" untuk diekspor.`,
      });
      return;
    }

    setExportingFormat(format);
    try {
      const payload = {
        members: targetMembers,
        categoryLabel: label,
        categorySlug: slug,
        summary: {
          h3bulan: categorized.h3bulan.length,
          kritis: categorized.kritis.length,
          siaga: categorized.siaga.length,
          waspada: categorized.waspada.length,
          sudah: categorized.sudah.length,
          total: categorized.allAlerts.length,
        },
        notifiedMap,
        printedBy: currentUser?.nama || 'Administrator PPDI',
        referenceDateLabel: formatReferenceDateIndo(),
      };

      const filename =
        format === 'pdf'
          ? exportPurnaTugasToPDF(payload)
          : await exportPurnaTugasToExcel(payload);

      setWaFeedback({
        type: 'success',
        text: `Laporan ${format === 'pdf' ? 'PDF' : 'Excel'} berhasil dibuat (${targetMembers.length} data): ${filename}`,
      });
    } catch (err: any) {
      setWaFeedback({
        type: 'error',
        text: `Gagal mengekspor laporan ${format === 'pdf' ? 'PDF' : 'Excel'}: ${err?.message || 'Terjadi kesalahan'}`,
      });
    } finally {
      setExportingFormat(null);
    }
  };

  const samplePreviewMember =
    autoNotifyScopeMembers[0] || categorized.h3bulan[0] || categorized.kritis[0] || displayList[0] || null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-neutral-200 gap-3">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 tracking-tight">
            Peringatan Dini Masa Purna Tugas (Usia 60 Tahun)
          </h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            Sistem peringatan &amp; notifikasi WhatsApp otomatis batas usia pensiun aparatur desa berdasarkan UU No. 3 Tahun 2024
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1.5 bg-neutral-100 rounded-lg text-neutral-700 font-medium">
            Regulasi: Batas 60 Tahun (Perangkat Desa)
          </span>
          <span className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg font-medium">
            Kepala Desa &amp; Staf Perangkat Desa Dikecualikan
          </span>
          <span
            className={`px-3 py-1.5 rounded-lg font-mono font-semibold border ${
              fonnteActive
                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                : 'bg-neutral-50 text-neutral-600 border-neutral-200'
            }`}
          >
            {fonnteActive ? 'WA Otomatis Aktif' : 'WA: wa.me'}
          </span>

          {/* Tombol WA ke Sekretaris Desa (Rekap Purna Tugas & Arsip Desa) */}
          <button
            type="button"
            onClick={() => {
              setSekdesWaTargetDesaId(null);
              setSekdesWaModalOpen(true);
            }}
            title="Kirim rekap masa jabatan perangkat desa (Purna Tugas & Arsip) ke WhatsApp Sekretaris Desa"
            className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-[#064E3B] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
          >
            <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
            <span>WA ke Sekdes</span>
          </button>

          {/* Export Data Purna Tugas Dropdown Button */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              disabled={exportingFormat !== null || categorized.allAlerts.length === 0}
              onClick={() => setIsExportMenuOpen((prev) => !prev)}
              className="px-3.5 py-1.5 rounded-lg bg-[#064E3B] hover:bg-emerald-900 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              {exportingFormat !== null ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>
                {exportingFormat === 'pdf'
                  ? 'Membuat PDF...'
                  : exportingFormat === 'excel'
                  ? 'Membuat Excel...'
                  : 'Export Data Purna Tugas'}
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  isExportMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isExportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-72 bg-white rounded-xl border border-neutral-200 shadow-xl z-40 overflow-hidden">
                <div className="px-3.5 py-2.5 bg-neutral-50 border-b border-neutral-200">
                  <div className="text-[11px] font-bold text-neutral-800 uppercase tracking-wider">
                    Export Laporan Purna Tugas
                  </div>
                  <div className="text-[10px] text-neutral-500 mt-0.5 truncate">
                    Filter aktif: {activeCategoryMeta.label} ({displayList.length} orang)
                  </div>
                </div>

                <div className="p-1.5 space-y-1">
                  <button
                    type="button"
                    disabled={displayList.length === 0}
                    onClick={() => handleExportReport('pdf', 'filtered')}
                    className="w-full px-3 py-2 rounded-lg hover:bg-red-50/80 disabled:opacity-40 text-left flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-md bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-neutral-900">
                        Export PDF (.pdf)
                      </div>
                      <div className="text-[10px] text-neutral-500">
                        Laporan resmi A4 Landscape ({displayList.length} data)
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={displayList.length === 0}
                    onClick={() => handleExportReport('excel', 'filtered')}
                    className="w-full px-3 py-2 rounded-lg hover:bg-emerald-50/80 disabled:opacity-40 text-left flex items-center gap-2.5 transition-colors cursor-pointer"
                  >
                    <div className="w-7 h-7 rounded-md bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-neutral-900">
                        Export Excel (.xlsx)
                      </div>
                      <div className="text-[10px] text-neutral-500">
                        Spreadsheet lengkap terformat ({displayList.length} data)
                      </div>
                    </div>
                  </button>

                  {(activeCategory !== 'all' || ageRangeFilter !== 'all') &&
                    categorized.allAlerts.length > displayList.length && (
                    <div className="pt-1.5 mt-1 border-t border-neutral-100 space-y-1">
                      <div className="px-2.5 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
                        Semua Kategori ({categorized.allAlerts.length} orang)
                      </div>
                      <div className="grid grid-cols-2 gap-1 px-1">
                        <button
                          type="button"
                          onClick={() => handleExportReport('pdf', 'all')}
                          className="px-2.5 py-1.5 rounded-md bg-neutral-100 hover:bg-red-50 hover:text-red-800 text-neutral-700 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Semua PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportReport('excel', 'all')}
                          className="px-2.5 py-1.5 rounded-md bg-neutral-100 hover:bg-emerald-50 hover:text-emerald-800 text-neutral-700 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Semua Excel</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Panel Integrasi Notifikasi WhatsApp Otomatis (Daftar Purna Tugas) */}
      <div className="bg-white rounded-xl border border-emerald-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-gradient-to-r from-[#064E3B] to-emerald-900 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-amber-300/40 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold tracking-tight">
                  Notifikasi Otomatis WhatsApp Purna Tugas
                </h2>
                <span className="px-2 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200 font-mono text-[10px] font-bold">
                  {autoNotifyScopeMembers.length} Target ({autoNotifyScopeLabel})
                </span>
              </div>
              <p className="text-[11px] text-emerald-100 mt-0.5 leading-relaxed">
                Kirim pengingat masa purna tugas otomatis melalui Gateway WhatsApp atau per baris via tombol{' '}
                <strong className="text-amber-200">Kirim Notifikasi</strong>. Riwayat dicatat pada log sistem untuk mencegah pengiriman ganda.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Target Rentang Notifikasi Otomatis WhatsApp"
              value={autoNotifyScope}
              onChange={(e) =>
                setAutoNotifyScope(e.target.value as 'h3bulan' | '6m' | '1y' | '2y' | 'filtered')
              }
              className="px-2.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/25 text-white text-xs font-semibold outline-none focus:ring-2 focus:ring-amber-300 cursor-pointer"
            >
              <option value="h3bulan" className="text-neutral-900">
                Target: H-3 Bulan ({categorized.h3bulan.length})
              </option>
              <option value="6m" className="text-neutral-900">
                Target: ≤ 6 Bulan ({categorized.within6m.length})
              </option>
              <option value="1y" className="text-neutral-900">
                Target: ≤ 1 Tahun ({categorized.within1y.length})
              </option>
              <option value="2y" className="text-neutral-900">
                Target: ≤ 2 Tahun ({categorized.within2y.length})
              </option>
              <option value="filtered" className="text-neutral-900">
                Target: Daftar Tabel Aktif ({displayList.length})
              </option>
            </select>

            <label
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/20 cursor-pointer select-none text-xs font-semibold"
              title="Jika aktif dan Gateway WhatsApp terhubung, anggota pada target terpilih yang belum dinotifikasi akan dikirimi pesan WA secara otomatis"
            >
              <input
                type="checkbox"
                checked={autoNotifyEnabled}
                onChange={(e) => handleToggleAutoNotify(e.target.checked)}
                className="w-4 h-4 accent-amber-400 rounded cursor-pointer"
              />
              <Bot className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Kirim Otomatis</span>
            </label>

            {isBatchSending ? (
              <button
                type="button"
                onClick={() => {
                  cancelBatchRef.current = true;
                }}
                className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <StopCircle className="w-4 h-4" />
                <span>Hentikan ({batchProgress.current}/{batchProgress.total})</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!fonnteActive || eligibleAutoNotifyWithPhone.length === 0}
                onClick={() =>
                  runBatch3MonthDispatch(
                    pendingAutoNotifyMembers.length > 0
                      ? pendingAutoNotifyMembers
                      : eligibleAutoNotifyWithPhone,
                    'manual'
                  )
                }
                title={
                  !fonnteActive
                    ? 'Aktifkan Gateway WhatsApp untuk pengiriman massal otomatis, atau klik Kirim Notifikasi pada masing-masing baris tabel'
                    : 'Kirim notifikasi WhatsApp massal ke seluruh target terpilih'
                }
                className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed text-emerald-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {pendingAutoNotifyMembers.length > 0
                    ? `Kirim Otomatis (${pendingAutoNotifyMembers.length})`
                    : eligibleAutoNotifyWithPhone.length > 0
                    ? `Kirim Ulang Semua (${eligibleAutoNotifyWithPhone.length})`
                    : 'Tidak Ada Target'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Summary Metrics & Gateway Status Bar */}
        <div className="p-3.5 bg-emerald-50/40 flex flex-wrap items-center justify-between gap-3 text-xs border-t border-emerald-100">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-neutral-200 text-neutral-700 font-medium">
              Siap Kirim (No. WA Valid): <strong className="text-neutral-900">{eligibleAutoNotifyWithPhone.length}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-100/80 border border-emerald-200 text-emerald-900 font-medium">
              Sudah Terkirim: <strong>{notifiedScopeCount}</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-medium">
              Menunggu Kirim: <strong>{pendingAutoNotifyMembers.length}</strong>
            </span>
            {missingPhoneScopeCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-red-800 font-medium">
                Tanpa No. WA Valid: <strong>{missingPhoneScopeCount}</strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {samplePreviewMember && (
              <button
                type="button"
                onClick={() => setShowMessagePreview((v) => !v)}
                className="px-2.5 py-1 rounded-md bg-white hover:bg-neutral-100 border border-neutral-200 text-neutral-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-[#064E3B]" />
                <span>{showMessagePreview ? 'Tutup Pratinjau Pesan' : 'Pratinjau Template Pesan'}</span>
              </button>
            )}
            {!fonnteActive && canOpenWaSettings && (
              <button
                type="button"
                onClick={() => setActiveTab('settings-whatsapp')}
                className="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Aktifkan Gateway WhatsApp</span>
              </button>
            )}
          </div>
        </div>

        {/* Batch Progress Indicator */}
        {isBatchSending && batchProgress.total > 0 && (
          <div className="px-4 py-3 bg-white border-t border-emerald-100 space-y-1.5 text-xs">
            <div className="flex items-center justify-between font-mono text-[11px]">
              <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                <span>
                  {batchProgress.mode === 'auto'
                    ? `Pengiriman Otomatis WhatsApp (${autoNotifyScopeLabel})...`
                    : `Mengirim Notifikasi WhatsApp (${autoNotifyScopeLabel})...`}
                </span>
              </span>
              <span>
                {batchProgress.current} / {batchProgress.total} (Terkirim: {batchProgress.sent}, Gagal:{' '}
                {batchProgress.failed})
              </span>
            </div>
            <div className="w-full h-2 bg-neutral-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#064E3B] transition-all duration-200"
                style={{ width: `${Math.round((batchProgress.current / batchProgress.total) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Template Message Preview */}
        {showMessagePreview && samplePreviewMember && (
          <div className="p-4 bg-neutral-50 border-t border-neutral-200 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-neutral-700 uppercase tracking-wider text-[11px]">
                Pratinjau Pesan Pengingat Purna Tugas (Contoh: {samplePreviewMember.anggota.nama_lengkap})
              </span>
              <span className="text-[10px] font-mono text-neutral-500">
                Mode: {fonnteActive ? 'WhatsApp Otomatis' : 'WhatsApp Link (wa.me)'}
              </span>
            </div>
            <pre className="p-3 rounded-lg bg-white border border-neutral-200 font-sans text-[11px] text-neutral-800 whitespace-pre-wrap leading-relaxed">
              {buildRetirementWAMessage(samplePreviewMember)}
            </pre>
          </div>
        )}
      </div>

      {waFeedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-3 ${
            waFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-red-50 border-red-300 text-red-900'
          }`}
        >
          <span className="font-medium">{waFeedback.text}</span>
          <div className="flex items-center gap-3 shrink-0">
            {waFeedback.waMeUrl && (
              <a
                href={waFeedback.waMeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Buka Chat WhatsApp</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => setWaFeedback(null)}
              className="text-xs font-bold underline cursor-pointer shrink-0"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Panel Pengarsipan Otomatis Anggota Purna Tugas */}
      <div className="bg-white rounded-xl border border-neutral-200 px-4 py-3 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex items-start sm:items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-[#064E3B] flex items-center justify-center shrink-0">
            <Archive className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-neutral-900">
                Pengarsipan Otomatis Purna Tugas
              </span>
              <span
                className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold border ${
                  autoArchivePurnaEnabled
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-neutral-100 text-neutral-600 border-neutral-200'
                }`}
              >
                {autoArchivePurnaEnabled ? 'OTOMATIS AKTIF' : 'MANUAL'}
              </span>
              <span className="text-[11px] font-mono text-neutral-600">
                Tersimpan di Arsip: <strong className="text-neutral-900">{archivedPurnaMembers.length}</strong> orang
              </span>
            </div>
            <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">
              Anggota yang telah memasuki batas usia pensiun (60 tahun) otomatis dipindahkan ke modul{' '}
              <strong className="text-neutral-700">Arsip</strong> dan tidak lagi muncul di notifikasi peringatan harian.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 cursor-pointer select-none font-semibold text-neutral-700">
            <input
              type="checkbox"
              checked={autoArchivePurnaEnabled}
              onChange={(e) => setAutoArchivePurnaEnabled(e.target.checked)}
              className="w-3.5 h-3.5 accent-[#064E3B] rounded cursor-pointer"
            />
            <span>Arsipkan Otomatis</span>
          </label>

          {categorized.sudah.length > 0 && (
            <button
              type="button"
              onClick={handleManualAutoArchive}
              className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>Arsipkan Sekarang ({categorized.sudah.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenArsipPurna}
            className="px-3 py-1.5 rounded-lg bg-[#064E3B] hover:bg-emerald-900 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
          >
            <span>Buka Modul Arsip ({archivedPurnaMembers.length})</span>
            <ArrowRight className="w-3.5 h-3.5 text-amber-300" />
          </button>
        </div>
      </div>

      {/* Categorized Counters */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <button
          onClick={() => {
            setAgeRangeFilter('all');
            setActiveCategory('h3bulan');
          }}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            ageRangeFilter === 'all' && activeCategory === 'h3bulan'
              ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-400'
              : 'bg-white border-neutral-200 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between text-rose-700 font-semibold mb-1">
            <span>H-3 Bulan (≤ 3 Bln)</span>
            <BellRing className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-rose-900 tabular-nums">
            {categorized.h3bulan.length} <span className="text-xs font-normal text-neutral-500">Orang</span>
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">Prioritas notifikasi WA otomatis</div>
        </button>

        <button
          onClick={() => {
            setAgeRangeFilter('all');
            setActiveCategory('kritis');
          }}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            ageRangeFilter === 'all' && activeCategory === 'kritis'
              ? 'bg-red-50 border-red-300 ring-2 ring-red-400'
              : 'bg-white border-neutral-200 hover:border-red-200'
          }`}
        >
          <div className="flex items-center justify-between text-red-700 font-semibold mb-1">
            <span>Kritis (&lt; 6 Bulan)</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-red-900 tabular-nums">
            {categorized.kritis.length} <span className="text-xs font-normal text-neutral-500">Orang</span>
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">Perlu serah terima &amp; SK Pensiun</div>
        </button>

        <button
          onClick={() => {
            setAgeRangeFilter('all');
            setActiveCategory('siaga');
          }}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            ageRangeFilter === 'all' && activeCategory === 'siaga'
              ? 'bg-amber-50 border-amber-300 ring-2 ring-amber-400'
              : 'bg-white border-neutral-200 hover:border-amber-200'
          }`}
        >
          <div className="flex items-center justify-between text-amber-700 font-semibold mb-1">
            <span>Siaga (&lt; 1 Tahun)</span>
            <ClockAlert className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-amber-900 tabular-nums">
            {categorized.siaga.length} <span className="text-xs font-normal text-neutral-500">Orang</span>
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">Persiapan kaderisasi desa</div>
        </button>

        <button
          onClick={() => {
            setAgeRangeFilter('all');
            setActiveCategory('waspada');
          }}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            ageRangeFilter === 'all' && activeCategory === 'waspada'
              ? 'bg-yellow-50 border-yellow-300 ring-2 ring-yellow-400'
              : 'bg-white border-neutral-200 hover:border-yellow-200'
          }`}
        >
          <div className="flex items-center justify-between text-yellow-800 font-semibold mb-1">
            <span>Waspada (&lt; 2 Tahun)</span>
            <Calendar className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-yellow-950 tabular-nums">
            {categorized.waspada.length} <span className="text-xs font-normal text-neutral-500">Orang</span>
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">Masa kerja usia 58 - 59 tahun</div>
        </button>

        <button
          type="button"
          onClick={handleOpenArsipPurna}
          className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 hover:bg-emerald-50 hover:border-emerald-300 text-left transition-all cursor-pointer col-span-2 lg:col-span-1"
          title="Lihat seluruh anggota purna tugas yang telah diarsipkan di modul Arsip"
        >
          <div className="flex items-center justify-between text-[#064E3B] font-semibold mb-1">
            <span>Diarsipkan (Purna)</span>
            <Archive className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-neutral-900 tabular-nums">
            {archivedPurnaMembers.length}{' '}
            <span className="text-xs font-normal text-neutral-500">Orang</span>
          </div>
          <div className="text-[11px] text-emerald-800 font-medium mt-1 flex items-center gap-1">
            <span>Pindah ke modul Arsip</span>
            <ArrowRight className="w-3 h-3" />
          </div>
        </button>
      </div>

      {/* Visualisasi Grafik Distribusi Rentang Usia Purna Tugas 1–5 Tahun ke Depan */}
      <RetirementDistributionChart
        members={categorized.eligibleRetirementMembers}
        todayLabel={todayLabel}
        selectedCohort={
          ageRangeFilter.startsWith('cohort_')
            ? (ageRangeFilter.replace('cohort_', '') as RetirementCohortKey)
            : null
        }
        onSelectCohort={(cohortKey) => {
          const nextValue = `cohort_${cohortKey}` as typeof ageRangeFilter;
          setAgeRangeFilter((prev) => (prev === nextValue ? 'all' : nextValue));
          setActiveCategory('all');
        }}
      />

      {/* Dynamic Filter Rentang Usia Menuju Pensiun (6 Bulan s.d. 5 Tahun ke Depan) */}
      <div className="bg-white rounded-xl border border-neutral-200 p-3.5 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-800 mr-1">
              <Filter className="w-3.5 h-3.5 text-[#064E3B]" />
              <span>Filter Rentang Usia Pensiun:</span>
            </span>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  {
                    id: 'all',
                    label: 'Semua Rentang',
                    sub: `${categorized.allAlerts.length}`,
                  },
                  {
                    id: '6m',
                    label: '≤ 6 Bln',
                    sub: `${categorized.within6m.length}`,
                  },
                  {
                    id: '1y',
                    label: '≤ 1 Thn',
                    sub: `${categorized.within1y.length}`,
                  },
                  {
                    id: '2y',
                    label: '≤ 2 Thn',
                    sub: `${categorized.within2y.length}`,
                  },
                  {
                    id: '3y',
                    label: '≤ 3 Thn',
                    sub: `${categorized.within3y.length}`,
                  },
                  {
                    id: '4y',
                    label: '≤ 4 Thn',
                    sub: `${categorized.within4y.length}`,
                  },
                  {
                    id: '5y',
                    label: '≤ 5 Thn',
                    sub: `${categorized.within5y.length}`,
                  },
                ] as Array<{
                  id: 'all' | '6m' | '1y' | '2y' | '3y' | '4y' | '5y';
                  label: string;
                  sub: string;
                }>
              ).map((opt) => {
                const isSelected = ageRangeFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setAgeRangeFilter(opt.id);
                      if (opt.id !== 'all') {
                        setActiveCategory('all');
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[#064E3B] text-white border-[#064E3B] shadow-2xs'
                        : 'bg-neutral-50 hover:bg-emerald-50/70 text-neutral-700 border-neutral-200 hover:border-emerald-300'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${
                        isSelected
                          ? 'bg-white/20 text-amber-200'
                          : 'bg-white text-neutral-600 border border-neutral-200'
                      }`}
                    >
                      {opt.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {strategicJabatanOptions.length > 0 && (
              <label className="inline-flex items-center gap-1.5 text-neutral-600">
                <span className="font-medium">Jabatan:</span>
                <select
                  aria-label="Filter Jabatan Strategis Purna Tugas"
                  value={selectedJabatanFilter}
                  onChange={(e) => setSelectedJabatanFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-neutral-800 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                >
                  <option value="all">Semua Jabatan Strategis (Non-Staf)</option>
                  {strategicJabatanOptions.map((jab) => (
                    <option key={jab} value={jab}>
                      {jab}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(ageRangeFilter !== 'all' || activeCategory !== 'all' || selectedJabatanFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setAgeRangeFilter('all');
                  setActiveCategory('all');
                  setSelectedJabatanFilter('all');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold transition-colors cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>
        </div>

        {/* Status Category Sub-tabs & Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-neutral-100">
          <div className="flex flex-wrap items-center gap-1 bg-neutral-100 p-1 rounded-lg text-xs">
            <button
              onClick={() => {
                setAgeRangeFilter('all');
                setActiveCategory('all');
              }}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                ageRangeFilter === 'all' && activeCategory === 'all'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600'
              }`}
            >
              Semua Peringatan ({categorized.allAlerts.length})
            </button>
            <button
              onClick={() => {
                setAgeRangeFilter('all');
                setActiveCategory('h3bulan');
              }}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                ageRangeFilter === 'all' && activeCategory === 'h3bulan'
                  ? 'bg-white text-rose-800 font-bold shadow-xs'
                  : 'text-rose-700'
              }`}
            >
              H-3 Bulan ({categorized.h3bulan.length})
            </button>
            <button
              onClick={() => {
                setAgeRangeFilter('all');
                setActiveCategory('kritis');
              }}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                ageRangeFilter === 'all' && activeCategory === 'kritis'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600'
              }`}
            >
              Kritis ({categorized.kritis.length})
            </button>
            <button
              onClick={() => {
                setAgeRangeFilter('all');
                setActiveCategory('siaga');
              }}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                ageRangeFilter === 'all' && activeCategory === 'siaga'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600'
              }`}
            >
              Siaga ({categorized.siaga.length})
            </button>
            <button
              onClick={() => {
                setAgeRangeFilter('all');
                setActiveCategory('waspada');
              }}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                ageRangeFilter === 'all' && activeCategory === 'waspada'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600'
              }`}
            >
              Waspada ({categorized.waspada.length})
            </button>
            <button
              onClick={() => {
                setAgeRangeFilter('all');
                setActiveCategory('sudah');
              }}
              className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                ageRangeFilter === 'all' && activeCategory === 'sudah'
                  ? 'bg-white text-neutral-900 shadow-xs'
                  : 'text-neutral-600'
              }`}
            >
              Purna ({categorized.sudah.length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 font-mono">
            <span>
              Menampilkan <strong className="text-neutral-900">{displayList.length}</strong> perangkat
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Kalkulasi per: <strong className="text-neutral-700 font-sans">{todayLabel}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Table of Members Approaching Retirement */}
      <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold">
                <th className="py-3 px-4">Nama Perangkat &amp; NIK</th>
                <th className="py-3 px-4">Jabatan Strategis &amp; Wilayah</th>
                <th className="py-3 px-4">Tgl Lahir &amp; Purna</th>
                <th className="py-3 px-4">Usia Saat Ini</th>
                <th className="py-3 px-4">Sisa Masa Jabatan</th>
                <th className="py-3 px-4 text-center">Status &amp; Notif WA</th>
                <th className="py-3 px-4 text-right">Tindakan Organisasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 text-neutral-800">
              {displayList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-neutral-400">
                    Tidak ada perangkat desa dalam kategori peringatan ini.
                  </td>
                </tr>
              ) : (
                displayList.map((m) => {
                  const idAnggota = m.anggota.id_anggota;
                  const is3Months = isWithin3MonthsWindow(m);
                  const { tanggalPurnaTugas } = getRetirementDeadlineInfo(m.anggota.tanggal_lahir);
                  const notifiedInfo = notifiedMap[idAnggota];
                  const liveStatus = rowDeliveryStatus[idAnggota];
                  const isSendingRow =
                    sendingWaMemberId === idAnggota || liveStatus?.status === 'sending';

                  return (
                    <tr
                      key={idAnggota}
                      className={`hover:bg-neutral-50/70 transition-colors ${
                        is3Months ? 'bg-rose-50/30' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <div
                            className="font-semibold text-neutral-900 hover:text-emerald-800 cursor-pointer uppercase tracking-tight"
                            onClick={() => onOpenDetailModal(m)}
                          >
                            {m.anggota.nama_lengkap.toUpperCase()}
                          </div>
                          {is3Months && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[9px] font-bold uppercase">
                              H-3 Bln
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-neutral-500">
                          NIK: {m.anggota.nik}
                        </div>
                        <div className="text-[10px] font-mono text-neutral-500">
                          WA: {m.anggota.no_hp_wa || '-'}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-neutral-900">{m.jabatanRef?.nama_jabatan}</div>
                        <div className="text-[11px] text-neutral-500">
                          Desa {m.desa?.nama_desa}, Kec. {m.kecamatan?.nama_kecamatan}
                        </div>
                      </td>

                      <td className="py-3 px-4 tabular-nums">
                        <div>Lahir: {formatDateIndo(m.anggota.tanggal_lahir)}</div>
                        <div className="text-[10px] text-neutral-500 font-mono">
                          Purna: {formatDateIndo(tanggalPurnaTugas)}
                        </div>
                      </td>

                      <td className="py-3 px-4 font-bold tabular-nums text-neutral-900">
                        {m.usia} Tahun
                      </td>

                      <td className="py-3 px-4">
                        {m.statusPensiun === 'Sudah Purna Tugas' ? (
                          <span className="text-neutral-500 font-medium">Genap 60 Tahun</span>
                        ) : (() => {
                          const { sisaHari } = getRetirementDeadlineInfo(m.anggota.tanggal_lahir);
                          const thn = m.sisaMasaPensiunTahun;
                          const bln = m.sisaMasaPensiunBulan % 12;
                          return (
                            <div className="space-y-0.5">
                              <span className="font-semibold text-amber-900 tabular-nums">
                                {thn <= 0 && bln <= 0
                                  ? sisaHari > 0
                                    ? `${sisaHari} Hari Lagi`
                                    : 'Kurang dari 1 Bulan'
                                  : `${thn} Tahun ${bln} Bulan`}
                              </span>
                              {sisaHari > 0 && (thn > 0 || bln > 0) && (
                                <div className="text-[10px] font-mono text-neutral-500 tabular-nums">
                                  ({sisaHari.toLocaleString('id-ID')} hari lagi)
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      <td className="py-3 px-4 text-center space-y-1">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-sm font-semibold text-[11px] ${
                            m.statusPensiun === 'Kritis (<6 Bln)'
                              ? 'bg-red-50 text-red-800 border border-red-200'
                              : m.statusPensiun === 'Siaga (<1 Thn)'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : m.statusPensiun === 'Waspada (<2 Thn)'
                              ? 'bg-yellow-50 text-yellow-800 border border-yellow-200'
                              : 'bg-neutral-100 text-neutral-700'
                          }`}
                        >
                          {m.statusPensiun}
                        </span>

                        {liveStatus?.status === 'failed' ? (
                          <div
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-semibold"
                            title={liveStatus.detail}
                          >
                            <XCircle className="w-3 h-3 shrink-0" />
                            <span>Gagal Kirim WA</span>
                          </div>
                        ) : notifiedInfo ? (
                          <div
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-200 text-[10px] font-semibold"
                            title={`Terkirim pada ${new Date(notifiedInfo.timestamp).toLocaleString('id-ID')}`}
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-700 shrink-0" />
                            <span>
                              WA Terkirim{' '}
                              {new Date(notifiedInfo.timestamp).toLocaleDateString('id-ID', {
                                day: '2-digit',
                                month: 'short',
                              })}
                            </span>
                          </div>
                        ) : is3Months ? (
                          <div className="text-[10px] text-rose-700 font-semibold">
                            Belum Dinotifikasi WA
                          </div>
                        ) : null}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Tombol Kirim Notifikasi WhatsApp per Baris */}
                          <button
                            type="button"
                            onClick={() => handleSendRetirementWA(m)}
                            disabled={
                              isSendingRow ||
                              isBatchSending ||
                              formatPhoneForWhatsApp(m.anggota.no_hp_wa).length < 8
                            }
                            title={
                              formatPhoneForWhatsApp(m.anggota.no_hp_wa).length < 8
                                ? 'Nomor WhatsApp anggota belum diisi atau tidak valid'
                                : fonnteActive
                                ? 'Kirim Notifikasi Pengingat Purna Tugas via WhatsApp Otomatis'
                                : 'Kirim Notifikasi Pengingat Purna Tugas via WhatsApp (wa.me)'
                            }
                            className="px-2.5 py-1.5 text-[11px] font-bold text-white bg-[#064E3B] hover:bg-emerald-900 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            {isSendingRow ? (
                              <RefreshCw className="w-3 h-3 text-amber-300 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3 text-amber-300" />
                            )}
                            <span>{isSendingRow ? 'Mengirim...' : 'Kirim Notifikasi'}</span>
                          </button>

                          {/* Tombol WA Sekretaris Desa untuk Desa anggota ini */}
                          {currentUser.role !== 'Anggota' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSekdesWaTargetDesaId(
                                  m.desa?.id_desa || m.jabatanTerkini?.id_desa || null
                                );
                                setSekdesWaModalOpen(true);
                              }}
                              title={`Kirim rekap masa jabatan perangkat Desa ${m.desa?.nama_desa || ''} (Purna Tugas & Arsip) ke Sekretaris Desa`}
                              className="px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <MessageSquare className="w-3 h-3 text-emerald-700" />
                              <span>WA Sekdes</span>
                            </button>
                          )}

                          {/* Proses Purna Tugas button */}
                          {currentUser.role !== 'Anggota' && m.statusPensiun !== 'Sudah Purna Tugas' && (
                            <button
                              onClick={() => handleProsesPurnaTugas(m)}
                              className="px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Proses Purna
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal WhatsApp Rekap Purna Tugas & Arsip ke Sekretaris Desa */}
      <SendSekdesPurnaModal
        isOpen={sekdesWaModalOpen}
        onClose={() => setSekdesWaModalOpen(false)}
        initialDesaId={sekdesWaTargetDesaId}
        defaultScope="both"
      />
    </div>
  );
};

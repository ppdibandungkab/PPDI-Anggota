import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Send,
  MessageSquare,
  Copy,
  Check,
  RefreshCw,
  Building2,
  UserCheck,
  AlertCircle,
  ExternalLink,
  Archive,
  ClockAlert,
} from 'lucide-react';
import { usePPDI } from '../context/PPDIContext';
import { useFeedback } from '../context/FeedbackContext';
import { AnggotaFullDetail } from '../types/ppdi';
import {
  dispatchWhatsAppNotification,
  formatDateIndo,
  formatPhoneForWhatsApp,
  formatReferenceDateIndo,
  isExemptFromPurnaTugas,
  isFonnteWebhookActive,
  isSekretarisDesaJabatan,
} from '../utils/ppdiHelpers';
import { computeRetirementDeadline } from '../utils/retirementReportExport';

interface SendSekdesPurnaModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDesaId?: string | null;
  defaultScope?: 'both' | 'purna' | 'arsip';
}

interface VillageSummary {
  idDesa: string;
  namaDesa: string;
  namaKecamatan: string;
  sekdes: AnggotaFullDetail | null;
  purnaList: AnggotaFullDetail[];
  arsipList: AnggotaFullDetail[];
}

const cleanId = (id?: string | null) => (id ? String(id).replace(/\./g, '').trim() : '');

function isExcludedFromPurna(m: AnggotaFullDetail): boolean {
  const namaJab = (m.jabatanRef?.nama_jabatan || '').toLowerCase().trim();
  const katJab = (m.jabatanRef?.kategori_jabatan || '').toLowerCase().trim();
  const idJab = Number(m.jabatanRef?.id_jabatan ?? m.jabatanTerkini?.id_jabatan ?? 0);
  const isStaf =
    idJab === 9 ||
    namaJab === 'staf perangkat desa' ||
    namaJab.includes('staf') ||
    katJab === 'staf desa' ||
    katJab === 'staf perangkat desa';
  return isStaf || isExemptFromPurnaTugas(m.jabatanRef, m.jabatanTerkini?.id_jabatan);
}

function isMonitoredPurnaMember(m: AnggotaFullDetail): boolean {
  return (
    m.statusPensiun === 'Kritis (<6 Bln)' ||
    m.statusPensiun === 'Siaga (<1 Thn)' ||
    m.statusPensiun === 'Waspada (<2 Thn)' ||
    m.statusPensiun === 'Sudah Purna Tugas'
  );
}

export const SendSekdesPurnaModal: React.FC<SendSekdesPurnaModalProps> = ({
  isOpen,
  onClose,
  initialDesaId = null,
  defaultScope = 'both',
}) => {
  const {
    visibleMembers,
    fullMembers,
    archivedPurnaMembers,
    archivedPurnaMap,
    isMemberArchivedPurna,
    appSettings,
  } = usePPDI();
  const { showToast } = useFeedback();

  const waSettings = appSettings?.whatsappSettings;
  const waAutoActive = isFonnteWebhookActive(waSettings);

  const [selectedDesaId, setSelectedDesaId] = useState<string>('');
  const [scope, setScope] = useState<'both' | 'purna' | 'arsip'>(defaultScope);
  const [customPhone, setCustomPhone] = useState<string>('');
  const [recipientName, setRecipientName] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [isMessageEdited, setIsMessageEdited] = useState<boolean>(false);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [lastWaMeUrl, setLastWaMeUrl] = useState<string | null>(null);

  // Build village list containing members in Purna Tugas and/or Arsip Purna Tugas
  const villageSummaries = useMemo<VillageSummary[]>(() => {
    const map = new Map<string, VillageSummary>();

    const ensureVillage = (m: AnggotaFullDetail): VillageSummary | null => {
      const rawId = m.desa?.id_desa || m.jabatanTerkini?.id_desa;
      const key = cleanId(rawId);
      if (!key) return null;
      let existing = map.get(key);
      if (!existing) {
        existing = {
          idDesa: String(rawId),
          namaDesa: m.desa?.nama_desa || 'Desa',
          namaKecamatan: m.kecamatan?.nama_kecamatan || '-',
          sekdes: null,
          purnaList: [],
          arsipList: [],
        };
        map.set(key, existing);
      }
      return existing;
    };

    // 1. Add monitored Purna Tugas members (non-exempt, non-archived)
    visibleMembers.forEach((m) => {
      if (isExcludedFromPurna(m) || isMemberArchivedPurna(m)) return;
      if (!isMonitoredPurnaMember(m)) return;
      const v = ensureVillage(m);
      if (v) v.purnaList.push(m);
    });

    // 2. Add archived Purna Tugas members
    archivedPurnaMembers.forEach((m) => {
      const v = ensureVillage(m);
      if (v) v.arsipList.push(m);
    });

    // 3. Always include initialDesaId even if it currently has 0 monitored entries
    if (initialDesaId) {
      const targetKey = cleanId(initialDesaId);
      if (targetKey && !map.has(targetKey)) {
        const refMember = fullMembers.find(
          (m) => cleanId(m.desa?.id_desa || m.jabatanTerkini?.id_desa) === targetKey
        );
        if (refMember) {
          map.set(targetKey, {
            idDesa: String(refMember.desa?.id_desa || initialDesaId),
            namaDesa: refMember.desa?.nama_desa || 'Desa',
            namaKecamatan: refMember.kecamatan?.nama_kecamatan || '-',
            sekdes: null,
            purnaList: [],
            arsipList: [],
          });
        }
      }
    }

    // 4. Match Sekretaris Desa for each village (prefer active non-archived with valid phone)
    map.forEach((village, key) => {
      const candidates = fullMembers.filter(
        (m) =>
          cleanId(m.desa?.id_desa || m.jabatanTerkini?.id_desa) === key &&
          isSekretarisDesaJabatan(m.jabatanRef?.nama_jabatan)
      );
      candidates.sort((a, b) => {
        const aArchived = isMemberArchivedPurna(a) ? 1 : 0;
        const bArchived = isMemberArchivedPurna(b) ? 1 : 0;
        if (aArchived !== bArchived) return aArchived - bArchived;
        const aHasPhone = formatPhoneForWhatsApp(a.anggota.no_hp_wa).length >= 8 ? 0 : 1;
        const bHasPhone = formatPhoneForWhatsApp(b.anggota.no_hp_wa).length >= 8 ? 0 : 1;
        return aHasPhone - bHasPhone;
      });
      village.sekdes = candidates[0] || null;

      village.purnaList.sort(
        (a, b) =>
          computeRetirementDeadline(a.anggota.tanggal_lahir).sisaHari -
          computeRetirementDeadline(b.anggota.tanggal_lahir).sisaHari
      );
      village.arsipList.sort((a, b) =>
        a.anggota.nama_lengkap.localeCompare(b.anggota.nama_lengkap, 'id')
      );
    });

    return Array.from(map.values()).sort((a, b) => {
      const kecCmp = a.namaKecamatan.localeCompare(b.namaKecamatan, 'id');
      if (kecCmp !== 0) return kecCmp;
      return a.namaDesa.localeCompare(b.namaDesa, 'id');
    });
  }, [
    visibleMembers,
    fullMembers,
    archivedPurnaMembers,
    isMemberArchivedPurna,
  ]);

  // Reset state whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setScope(defaultScope);
    setIsMessageEdited(false);
    setLastWaMeUrl(null);
    setCopied(false);

    if (initialDesaId) {
      const match = villageSummaries.find((v) => cleanId(v.idDesa) === cleanId(initialDesaId));
      setSelectedDesaId(match ? match.idDesa : initialDesaId);
    } else if (villageSummaries.length > 0) {
      setSelectedDesaId(villageSummaries[0].idDesa);
    } else {
      setSelectedDesaId('');
    }
  }, [isOpen, initialDesaId, defaultScope, villageSummaries]);

  const activeVillage = useMemo(
    () => villageSummaries.find((v) => cleanId(v.idDesa) === cleanId(selectedDesaId)) || null,
    [villageSummaries, selectedDesaId]
  );

  // Sync recipient name & phone when active village changes
  useEffect(() => {
    if (!isOpen || !activeVillage) return;
    if (activeVillage.sekdes) {
      setRecipientName(activeVillage.sekdes.anggota.nama_lengkap);
      setCustomPhone(activeVillage.sekdes.anggota.no_hp_wa || '');
    } else {
      setRecipientName(`Sekretaris Desa ${activeVillage.namaDesa}`);
      setCustomPhone('');
    }
    setIsMessageEdited(false);
    setLastWaMeUrl(null);
  }, [isOpen, activeVillage?.idDesa]); // eslint-disable-line react-hooks/exhaustive-deps

  const defaultMessage = useMemo(() => {
    if (!activeVillage) return '';
    const refDate = formatReferenceDateIndo();
    const sekdesLabel = activeVillage.sekdes
      ? `*${activeVillage.sekdes.anggota.nama_lengkap}* (Sekretaris Desa ${activeVillage.namaDesa})`
      : `*Sekretaris Desa ${activeVillage.namaDesa}*`;

    const lines: string[] = [
      '*INFORMASI MASA JABATAN & PURNA TUGAS PERANGKAT DESA*',
      'PPDI KABUPATEN BANDUNG',
      '',
      `Kepada Yth. ${sekdesLabel}`,
      `Desa ${activeVillage.namaDesa}, Kec. ${activeVillage.namaKecamatan}`,
      '',
      `Assalamu'alaikum Wr. Wb. / Salam Sejahtera,`,
      `Berdasarkan data kepegawaian PPDI Kabupaten Bandung per *${refDate}* (batas usia pensiun 60 tahun sesuai UU Desa), berikut kami sampaikan rekapitulasi masa jabatan perangkat desa di *Desa ${activeVillage.namaDesa}*:`,
    ];

    const includePurna = scope === 'both' || scope === 'purna';
    const includeArsip = scope === 'both' || scope === 'arsip';

    if (includePurna) {
      lines.push('');
      lines.push(`*A. TERDAFTAR DI MODUL PURNA TUGAS (${activeVillage.purnaList.length} Orang)*`);
      if (activeVillage.purnaList.length === 0) {
        lines.push('_(Tidak ada perangkat desa aktif dalam pemantauan purna tugas saat ini)_');
      } else {
        activeVillage.purnaList.forEach((m, idx) => {
          const { tanggalPurnaTugas, sisaHari } = computeRetirementDeadline(m.anggota.tanggal_lahir);
          const thn = m.sisaMasaPensiunTahun;
          const bln = m.sisaMasaPensiunBulan % 12;
          const sisaText =
            m.statusPensiun === 'Sudah Purna Tugas'
              ? 'Genap 60 Tahun (Sudah Purna Tugas)'
              : thn <= 0 && bln <= 0
              ? sisaHari > 0
                ? `${sisaHari} hari lagi`
                : 'Kurang dari 1 bulan'
              : `${thn} thn ${bln} bln${sisaHari > 0 ? ` (±${sisaHari} hari)` : ''}`;
          lines.push(
            `${idx + 1}. *${m.anggota.nama_lengkap}* — ${m.jabatanRef?.nama_jabatan || 'Perangkat Desa'}`
          );
          lines.push(
            `   • Usia: ${m.usia} thn | Tgl Purna: ${formatDateIndo(tanggalPurnaTugas)}`
          );
          lines.push(`   • Sisa Masa Jabatan: ${sisaText} (${m.statusPensiun})`);
        });
      }
    }

    if (includeArsip) {
      lines.push('');
      lines.push(`*${includePurna ? 'B' : 'A'}. TERDAFTAR DI ARSIP PURNA TUGAS (${activeVillage.arsipList.length} Orang)*`);
      if (activeVillage.arsipList.length === 0) {
        lines.push('_(Belum ada perangkat desa yang terdaftar di arsip purna tugas)_');
      } else {
        activeVillage.arsipList.forEach((m, idx) => {
          const rec = archivedPurnaMap[String(m.anggota.id_anggota)];
          const { tanggalPurnaTugas } = computeRetirementDeadline(m.anggota.tanggal_lahir);
          const tglPurna = rec?.tanggal_purna_tugas || tanggalPurnaTugas;
          const modeLabel = rec?.mode === 'manual' ? 'Arsip Manual' : 'Arsip Otomatis';
          lines.push(
            `${idx + 1}. *${m.anggota.nama_lengkap}* — ${m.jabatanRef?.nama_jabatan || 'Perangkat Desa'}`
          );
          lines.push(`   • Tgl Purna: ${formatDateIndo(tglPurna)} | Status: ${modeLabel}`);
        });
      }
    }

    lines.push('');
    lines.push(
      'Mohon koordinasi bersama Kepala Desa dan Pengurus PPDI setempat untuk memverifikasi kelengkapan administrasi purna tugas, Pengusulan Rekomendasi Pemberhentian Kepada Bupati melalui Camat, perencanaan penataan formasi perangkat desa, serta *mempersiapkan Anggaran Purna Tugas di tahun berjalan*'
    );
    lines.push('');
    lines.push('Terima kasih atas perhatian dan kerja samanya.');
    lines.push('_Pengurus PPDI Kabupaten Bandung_');

    return lines.join('\n');
  }, [activeVillage, scope, archivedPurnaMap]);

  useEffect(() => {
    if (!isMessageEdited) {
      setMessage(defaultMessage);
    }
  }, [defaultMessage, isMessageEdited]);

  // Escape key close handler
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !isSending) {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, isSending, onClose]);

  if (!isOpen) return null;

  const cleanTargetPhone = formatPhoneForWhatsApp(customPhone);
  const canSend = Boolean(activeVillage && cleanTargetPhone.length >= 8 && message.trim().length > 0);
  const totalSelectedCount =
    (scope === 'both' || scope === 'purna' ? activeVillage?.purnaList.length ?? 0 : 0) +
    (scope === 'both' || scope === 'arsip' ? activeVillage?.arsipList.length ?? 0 : 0);

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      showToast('Isi pesan WhatsApp berhasil disalin ke clipboard.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Gagal menyalin pesan. Silakan salin teks secara manual.', 'error');
    }
  };

  const handleSend = async () => {
    if (!canSend || !activeVillage || isSending) return;
    setIsSending(true);
    setLastWaMeUrl(null);
    try {
      const result = await dispatchWhatsAppNotification({
        phone: customPhone,
        message,
        recipientName: recipientName.trim() || `Sekretaris Desa ${activeVillage.namaDesa}`,
        idAnggota: activeVillage.sekdes?.anggota.id_anggota,
        category: 'rekap-purna-sekdes',
        whatsappSettings: waSettings,
      });

      const waMeUrl = result.mode === 'wa_me' && result.success ? result.waMeUrl : null;
      if (waMeUrl) {
        setLastWaMeUrl(waMeUrl);
      }

      showToast(result.message, result.success ? 'success' : 'error', {
        title: result.mode === 'fonnte' ? 'WhatsApp Otomatis Terkirim' : 'WhatsApp (wa.me)',
        actionLabel: waMeUrl ? 'Buka Chat WhatsApp' : undefined,
        actionHref: waMeUrl || undefined,
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-[90] bg-neutral-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sekdes-purna-wa-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSending) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl border border-neutral-200 max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#064E3B] to-emerald-900 text-white flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-amber-300/40 flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="sekdes-purna-wa-title" className="text-sm sm:text-base font-bold tracking-tight">
                  Kirim WhatsApp ke Sekretaris Desa
                </h2>
                <span className="px-2 py-0.5 rounded bg-white/15 border border-white/20 text-[10px] font-mono font-bold text-amber-200">
                  {waAutoActive ? 'WhatsApp Otomatis' : 'WhatsApp (wa.me)'}
                </span>
              </div>
              <p className="text-[11px] text-emerald-100 mt-0.5">
                Rekapitulasi masa jabatan perangkat desa yang terdaftar di Modul Purna Tugas &amp; Arsip Purna Tugas.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSending}
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-1.5 rounded-lg text-emerald-100 hover:bg-white/10 cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {villageSummaries.length === 0 ? (
            <div className="py-10 text-center text-neutral-500 space-y-1.5">
              <AlertCircle className="w-6 h-6 mx-auto text-neutral-400" />
              <div className="font-semibold text-neutral-700">
                Belum ada desa dengan data Purna Tugas atau Arsip Purna Tugas.
              </div>
              <p className="text-[11px]">
                Data desa akan muncul otomatis apabila terdapat perangkat desa dalam daftar pemantauan atau arsip purna tugas.
              </p>
            </div>
          ) : (
            <>
              {/* Selector Desa & Cakupan Data */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7 space-y-1">
                  <label className="font-semibold text-neutral-700 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#064E3B]" />
                    <span>Pilih Desa Tujuan</span>
                  </label>
                  <select
                    aria-label="Pilih Desa Tujuan WhatsApp Sekretaris Desa"
                    value={selectedDesaId}
                    onChange={(e) => setSelectedDesaId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-neutral-900 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                  >
                    {villageSummaries.map((v) => {
                      const hasWa = Boolean(
                        v.sekdes && formatPhoneForWhatsApp(v.sekdes.anggota.no_hp_wa).length >= 8
                      );
                      return (
                        <option key={v.idDesa} value={v.idDesa}>
                          Desa {v.namaDesa} (Kec. {v.namaKecamatan}) — Purna: {v.purnaList.length}, Arsip: {v.arsipList.length} {hasWa ? '✓ WA' : '(Tanpa WA)'}
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="sm:col-span-5 space-y-1">
                  <label className="font-semibold text-neutral-700 block">
                    Cakupan Daftar di Pesan
                  </label>
                  <select
                    aria-label="Cakupan data perangkat desa dalam pesan WhatsApp"
                    value={scope}
                    onChange={(e) => {
                      setScope(e.target.value as 'both' | 'purna' | 'arsip');
                      setIsMessageEdited(false);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white text-neutral-900 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                  >
                    <option value="both">Purna Tugas &amp; Arsip Purna</option>
                    <option value="purna">Hanya Modul Purna Tugas</option>
                    <option value="arsip">Hanya Arsip Purna Tugas</option>
                  </select>
                </div>
              </div>

              {/* Info Sekretaris Desa + Phone input */}
              {activeVillage && (
                <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-[#064E3B]" />
                      <span className="font-bold text-neutral-900">
                        {activeVillage.sekdes
                          ? activeVillage.sekdes.anggota.nama_lengkap
                          : `Sekretaris Desa ${activeVillage.namaDesa} belum terdata`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-mono">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-semibold">
                        <ClockAlert className="w-3 h-3" />
                        <span>Purna: {activeVillage.purnaList.length}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold">
                        <Archive className="w-3 h-3" />
                        <span>Arsip: {activeVillage.arsipList.length}</span>
                      </span>
                    </div>
                  </div>

                  {!activeVillage.sekdes && (
                    <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      Anggota berjabatan <strong>Sekretaris Desa</strong> belum ditemukan untuk Desa {activeVillage.namaDesa}. Anda tetap dapat memasukkan nomor WhatsApp tujuan secara manual di bawah.
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-neutral-600 block mb-1">
                        Nama Penerima
                      </label>
                      <input
                        type="text"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="Nama Sekretaris Desa"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-neutral-600 block mb-1">
                        Nomor WhatsApp Sekretaris Desa
                      </label>
                      <input
                        type="text"
                        value={customPhone}
                        onChange={(e) => setCustomPhone(e.target.value)}
                        placeholder="Contoh: 081234567890"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                      />
                      {cleanTargetPhone.length > 0 && cleanTargetPhone.length < 8 && (
                        <div className="text-[10px] text-red-600 mt-0.5">
                          Format nomor WhatsApp belum valid (minimal 8 digit).
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Message Preview & Editor */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-semibold text-neutral-800">
                    Isi Pesan WhatsApp ({totalSelectedCount} perangkat desa tercantum)
                  </label>
                  <div className="flex items-center gap-2">
                    {isMessageEdited && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMessageEdited(false);
                          setMessage(defaultMessage);
                        }}
                        className="text-[11px] font-semibold text-[#064E3B] hover:underline cursor-pointer"
                      >
                        Reset Format Otomatis
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyMessage}
                      className="px-2.5 py-1 rounded-md bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 text-neutral-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      {copied ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                      <span>{copied ? 'Disalin' : 'Salin Pesan'}</span>
                    </button>
                  </div>
                </div>

                <textarea
                  rows={11}
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    setIsMessageEdited(true);
                  }}
                  className="w-full p-3 rounded-xl border border-neutral-300 bg-white text-neutral-800 text-[11.5px] leading-relaxed font-sans focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
                />
              </div>

              {lastWaMeUrl && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-emerald-900 font-medium">
                    Tautan WhatsApp siap dibuka untuk mengirim pesan kepada Sekretaris Desa.
                  </span>
                  <a
                    href={lastWaMeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-[#064E3B] hover:bg-[#043d2e] text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka Chat WhatsApp</span>
                  </a>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-neutral-50 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-neutral-500">
            Mode kirim: <strong className="text-neutral-700">{waAutoActive ? 'Otomatis' : 'Tautan wa.me'}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSending}
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-white hover:bg-neutral-100 border border-neutral-300 text-neutral-700 text-xs font-semibold cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={!canSend || isSending}
              onClick={handleSend}
              className="px-4 py-2 rounded-lg bg-[#064E3B] hover:bg-[#043d2e] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              {isSending ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-300" />
              ) : (
                <Send className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>{isSending ? 'Mengirim...' : 'Kirim WA ke Sekretaris Desa'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

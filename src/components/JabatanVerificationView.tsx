import React, { useEffect, useMemo, useState } from 'react';
import { usePPDI } from '../context/PPDIContext';
import { AnggotaFullDetail, StatusAktifJabatan } from '../types/ppdi';
import { formatDateIndo } from '../utils/ppdiHelpers';
import {
  analyzeDesaJabatanOccupancy,
  DesaJabatanAudit,
  exportJabatanAuditToCSV,
  MULTI_OCCUPANCY_JABATAN_DEFS,
  SINGLE_OCCUPANCY_JABATAN_DEFS,
  SingleJabatanKey,
  VERIFIED_DESA_STORAGE_KEY,
  VerifiedDesaStamp,
} from '../utils/jabatanVerification';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileSpreadsheet,
  Filter,
  MapPin,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';

export interface JabatanVerificationViewProps {
  isModal?: boolean;
  onOpenDetailModal?: (member: AnggotaFullDetail) => void;
  onOpenEditModal?: (member: AnggotaFullDetail) => void;
  onNotify?: (message: string) => void;
}

type ActiveSubTab = 'matriks' | 'konflik' | 'analisis';
type DesaStatusFilter = 'all' | 'konflik' | 'sebagian' | 'lengkap' | 'kosong' | 'verified';

const loadVerifiedStamps = (): Record<string, VerifiedDesaStamp> => {
  try {
    const raw = localStorage.getItem(VERIFIED_DESA_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export const JabatanVerificationView: React.FC<JabatanVerificationViewProps> = ({
  isModal = false,
  onOpenDetailModal,
  onOpenEditModal,
  onNotify,
}) => {
  const {
    visibleMembers,
    desaList,
    kecamatanList,
    jabatanList,
    currentUser,
    selectedKecamatanFilter,
    isMemberArchivedPurna,
    updateRiwayatJabatan,
    updateRiwayatStatus,
    hasPermission,
  } = usePPDI();

  const [activeSubTab, setActiveSubTab] = useState<ActiveSubTab>('matriks');
  const [searchQuery, setSearchQuery] = useState('');
  const [localKecFilter, setLocalKecFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<DesaStatusFilter>('all');
  const [slotFilter, setSlotFilter] = useState<'all' | SingleJabatanKey>('all');
  const [expandedDesaId, setExpandedDesaId] = useState<string | null>(null);
  const [busyRiwayatId, setBusyRiwayatId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [verifiedMap, setVerifiedMap] = useState<Record<string, VerifiedDesaStamp>>(() =>
    loadVerifiedStamps()
  );
  const [page, setPage] = useState<number>(1);
  const pageSize = isModal ? 12 : 20;

  const canEditJabatan =
    hasPermission('verifikasi-jabatan', 'edit') || hasPermission('anggota', 'edit');

  const isKabupatenRole =
    currentUser?.role === 'Superadmin_Kabupaten' || currentUser?.role === 'Admin_Kabupaten';

  const effectiveKecFilter = useMemo(() => {
    if (localKecFilter !== 'all') return localKecFilter;
    return selectedKecamatanFilter || 'all';
  }, [localKecFilter, selectedKecamatanFilter]);

  const auditReport = useMemo(
    () =>
      analyzeDesaJabatanOccupancy({
        members: visibleMembers,
        desaList,
        kecamatanList,
        currentUser,
        selectedKecamatanFilter: effectiveKecFilter,
        isMemberArchivedPurna,
      }),
    [
      visibleMembers,
      desaList,
      kecamatanList,
      currentUser,
      effectiveKecFilter,
      isMemberArchivedPurna,
    ]
  );

  // Jika Admin Desa (hanya 1 desa), otomatis buka panel detail desa agar langsung terlihat
  useEffect(() => {
    if (auditReport.desaAudits.length === 1 && !expandedDesaId) {
      setExpandedDesaId(auditReport.desaAudits[0].clean_id_desa);
    }
  }, [auditReport.desaAudits, expandedDesaId]);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, localKecFilter, statusFilter, slotFilter, activeSubTab]);

  const isDesaVerified = (desa: DesaJabatanAudit): boolean => {
    const stamp = verifiedMap[desa.clean_id_desa];
    if (!stamp) return false;
    return stamp.signatureHash === desa.signatureHash && desa.duplicateSlotCount === 0;
  };

  const verifiedDesaCount = useMemo(
    () => auditReport.desaAudits.filter((d) => isDesaVerified(d)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [auditReport.desaAudits, verifiedMap]
  );

  const scopeLabel = useMemo(() => {
    if (currentUser?.role === 'Admin_Desa') {
      const d = auditReport.desaAudits[0];
      return d ? `Desa ${d.nama_desa}, Kec. ${d.nama_kecamatan}` : 'Cakupan Desa';
    }
    if (currentUser?.role === 'Admin_Kecamatan') {
      const kec = kecamatanList.find(
        (k) =>
          k.id_kecamatan.replace(/\./g, '') ===
          String(currentUser.id_kecamatan || '').replace(/\./g, '')
      );
      return `Kecamatan ${kec?.nama_kecamatan || currentUser.id_kecamatan || '-'}`;
    }
    if (effectiveKecFilter !== 'all') {
      const kec = kecamatanList.find(
        (k) =>
          k.id_kecamatan.replace(/\./g, '') === effectiveKecFilter.replace(/\./g, '')
      );
      return `Kecamatan ${kec?.nama_kecamatan || effectiveKecFilter}`;
    }
    return `Seluruh Kab. Bandung (${kecamatanList.length || 31} Kecamatan)`;
  }, [currentUser, auditReport.desaAudits, kecamatanList, effectiveKecFilter]);

  const filteredDesaAudits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auditReport.desaAudits.filter((d) => {
      if (statusFilter === 'verified') {
        if (!isDesaVerified(d)) return false;
      } else if (statusFilter !== 'all' && d.overallStatus !== statusFilter) {
        return false;
      }

      if (slotFilter !== 'all') {
        const slot = d.singleSlots[slotFilter];
        if (!slot || slot.status === 'valid') return false;
      }

      if (q) {
        const matchDesa = d.nama_desa.toLowerCase().includes(q);
        const matchKec = d.nama_kecamatan.toLowerCase().includes(q);
        const matchMember =
          SINGLE_OCCUPANCY_JABATAN_DEFS.some((def) =>
            d.singleSlots[def.key].members.some(
              (m) =>
                m.anggota.nama_lengkap.toLowerCase().includes(q) ||
                m.anggota.nik.toLowerCase().includes(q)
            )
          ) ||
          MULTI_OCCUPANCY_JABATAN_DEFS.some((def) =>
            d.multiSlots[def.key].some(
              (m) =>
                m.anggota.nama_lengkap.toLowerCase().includes(q) ||
                m.anggota.nik.toLowerCase().includes(q)
            )
          );
        if (!matchDesa && !matchKec && !matchMember) return false;
      }

      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auditReport.desaAudits, searchQuery, statusFilter, slotFilter, verifiedMap]);

  const filteredConflictCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auditReport.conflictCases.filter((c) => {
      if (slotFilter !== 'all' && c.slotKey !== slotFilter) return false;
      if (q) {
        const matchDesa = c.nama_desa.toLowerCase().includes(q);
        const matchKec = c.nama_kecamatan.toLowerCase().includes(q);
        const matchJab = c.jabatanLabel.toLowerCase().includes(q);
        const matchMember = c.members.some(
          (m) =>
            m.anggota.nama_lengkap.toLowerCase().includes(q) ||
            m.anggota.nik.toLowerCase().includes(q)
        );
        if (!matchDesa && !matchKec && !matchJab && !matchMember) return false;
      }
      return true;
    });
  }, [auditReport.conflictCases, searchQuery, slotFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredDesaAudits.length / pageSize));
  const paginatedDesaAudits = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    return filteredDesaAudits.slice(start, start + pageSize);
  }, [filteredDesaAudits, page, totalPages, pageSize]);

  const persistVerifiedMap = (next: Record<string, VerifiedDesaStamp>) => {
    setVerifiedMap(next);
    try {
      localStorage.setItem(VERIFIED_DESA_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
  };

  const handleToggleVerifyDesa = (desa: DesaJabatanAudit) => {
    setFeedback(null);
    if (isDesaVerified(desa)) {
      const next = { ...verifiedMap };
      delete next[desa.clean_id_desa];
      persistVerifiedMap(next);
      const msg = `Status verifikasi Desa ${desa.nama_desa} dibatalkan.`;
      setFeedback({ type: 'success', text: msg });
      onNotify?.(msg);
      return;
    }

    if (desa.duplicateSlotCount > 0) {
      setFeedback({
        type: 'error',
        text: `Desa ${desa.nama_desa} masih memiliki ${desa.duplicateSlotCount} jabatan tunggal ganda (>1 orang aktif). Selesaikan konflik terlebih dahulu sebelum menandai terverifikasi.`,
      });
      return;
    }

    const stamp: VerifiedDesaStamp = {
      id_desa: desa.id_desa,
      verifiedAt: new Date().toISOString(),
      verifiedBy: currentUser?.nama || 'Administrator PPDI',
      signatureHash: desa.signatureHash,
    };
    persistVerifiedMap({
      ...verifiedMap,
      [desa.clean_id_desa]: stamp,
    });
    const msg = `Formasi jabatan aktif Desa ${desa.nama_desa} (Kec. ${desa.nama_kecamatan}) ditandai Terverifikasi.`;
    setFeedback({ type: 'success', text: msg });
    onNotify?.(msg);
  };

  const handleQuickChangeJabatan = async (
    member: AnggotaFullDetail,
    nextIdJabatan: number
  ) => {
    const rw = member.jabatanTerkini;
    if (!rw || !canEditJabatan) return;
    if (Number(rw.id_jabatan) === Number(nextIdJabatan)) return;

    const targetJabatan = jabatanList.find((j) => Number(j.id_jabatan) === Number(nextIdJabatan));
    setFeedback(null);
    setBusyRiwayatId(String(rw.id_riwayat));
    try {
      await updateRiwayatJabatan(rw.id_riwayat, { id_jabatan: Number(nextIdJabatan) });
      const msg = `Jabatan ${member.anggota.nama_lengkap} diperbarui menjadi ${
        targetJabatan?.nama_jabatan || `ID ${nextIdJabatan}`
      }.`;
      setFeedback({ type: 'success', text: msg });
      onNotify?.(msg);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal memperbarui jabatan anggota.',
      });
    } finally {
      setBusyRiwayatId(null);
    }
  };

  const handleQuickChangeStatus = async (
    member: AnggotaFullDetail,
    nextStatus: StatusAktifJabatan
  ) => {
    const rw = member.jabatanTerkini;
    if (!rw || !canEditJabatan) return;
    if (rw.status_aktif === nextStatus) return;

    setFeedback(null);
    setBusyRiwayatId(String(rw.id_riwayat));
    try {
      await updateRiwayatStatus(rw.id_riwayat, nextStatus);
      const msg = `Status jabatan ${member.anggota.nama_lengkap} diubah menjadi ${nextStatus}.`;
      setFeedback({ type: 'success', text: msg });
      onNotify?.(msg);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Gagal memperbarui status aktif jabatan.',
      });
    } finally {
      setBusyRiwayatId(null);
    }
  };

  const handleExportCSV = () => {
    const fileName = exportJabatanAuditToCSV(auditReport, {
      scopeLabel,
      exportedBy: currentUser?.nama || 'Administrator PPDI',
      verifiedMap,
    });
    const msg = `Hasil analisis & verifikasi jabatan aktif per desa diekspor (${fileName}).`;
    setFeedback({ type: 'success', text: msg });
    onNotify?.(msg);
  };

  const renderMemberActionRow = (
    member: AnggotaFullDetail,
    opts?: { highlightConflict?: boolean }
  ) => {
    const rw = member.jabatanTerkini;
    const isBusy = rw ? busyRiwayatId === String(rw.id_riwayat) : false;

    return (
      <div
        key={member.anggota.id_anggota}
        className={`p-2.5 rounded-lg border flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs ${
          opts?.highlightConflict
            ? 'bg-red-50/60 border-red-200'
            : 'bg-white border-neutral-200'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="font-semibold text-neutral-900 truncate">
            {member.anggota.nama_lengkap}
          </div>
          <div className="text-[11px] text-neutral-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums">
            <span>NIK {member.anggota.nik}</span>
            <span aria-hidden="true">·</span>
            <span>SK {rw?.no_sk_pengangkatan || '-'}</span>
            <span aria-hidden="true">·</span>
            <span>TMT {formatDateIndo(rw?.tmt_jabatan)}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {canEditJabatan && rw && jabatanList.length > 0 && (
            <select
              aria-label={`Ubah jabatan ${member.anggota.nama_lengkap}`}
              value={rw.id_jabatan}
              disabled={isBusy}
              onChange={(e) => void handleQuickChangeJabatan(member, Number(e.target.value))}
              className="text-[11px] bg-white border border-neutral-300 rounded-md px-2 py-1 text-neutral-800 font-medium focus:outline-hidden focus:ring-1 focus:ring-[#064E3B] cursor-pointer disabled:opacity-60 max-w-[185px]"
              title="Pindahkan jabatan aktif perangkat desa ini"
            >
              {jabatanList.map((j) => (
                <option key={j.id_jabatan} value={j.id_jabatan}>
                  {j.nama_jabatan}
                </option>
              ))}
            </select>
          )}

          {canEditJabatan && rw && (
            <select
              aria-label={`Ubah status aktif ${member.anggota.nama_lengkap}`}
              value={rw.status_aktif}
              disabled={isBusy}
              onChange={(e) =>
                void handleQuickChangeStatus(member, e.target.value as StatusAktifJabatan)
              }
              className="text-[11px] bg-white border border-neutral-300 rounded-md px-2 py-1 text-neutral-800 font-medium focus:outline-hidden focus:ring-1 focus:ring-[#064E3B] cursor-pointer disabled:opacity-60"
              title="Ubah status jabatan untuk menyelesaikan jabatan ganda"
            >
              <option value="Aktif">Status: Aktif</option>
              <option value="Mutasi">Ubah: Mutasi</option>
              <option value="Purna Tugas">Ubah: Purna Tugas</option>
              <option value="Diberhentikan">Ubah: Diberhentikan</option>
              <option value="Meninggal Dunia">Ubah: Meninggal Dunia</option>
            </select>
          )}

          {isBusy && <RefreshCw className="w-3.5 h-3.5 text-[#064E3B] animate-spin" />}

          {onOpenDetailModal && (
            <button
              type="button"
              onClick={() => onOpenDetailModal(member)}
              className="px-2 py-1 text-[11px] font-medium text-neutral-700 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 rounded-md transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0"
              title="Lihat detail profil anggota"
            >
              <Eye className="w-3 h-3" />
              <span>Detail</span>
            </button>
          )}

          {canEditJabatan && onOpenEditModal && (
            <button
              type="button"
              onClick={() => onOpenEditModal(member)}
              className="px-2 py-1 text-[11px] font-medium text-[#064E3B] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0"
              title="Edit data lengkap anggota"
            >
              <Pencil className="w-3 h-3" />
              <span>Edit</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderDesaDetailPanel = (desa: DesaJabatanAudit) => {
    const verified = isDesaVerified(desa);
    const stamp = verifiedMap[desa.clean_id_desa];

    return (
      <div className="bg-neutral-50/90 border-t border-neutral-200 p-4 space-y-4">
        {/* Panel Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-neutral-200">
          <div>
            <div className="text-sm font-bold text-neutral-900">
              Rincian Formasi Jabatan Aktif — Desa {desa.nama_desa}
            </div>
            <div className="text-xs text-neutral-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Kec. {desa.nama_kecamatan}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {desa.validSingleCount}/8 Jabatan Tunggal Valid
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {desa.duplicateSlotCount} Konflik Ganda
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {desa.multiPersonnelCount} Personel Multi-Jabatan
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {verified && stamp && (
              <span className="text-[11px] text-emerald-800 font-medium">
                Terverifikasi oleh {stamp.verifiedBy} ·{' '}
                {new Date(stamp.verifiedAt).toLocaleDateString('id-ID')}
              </span>
            )}
            <button
              type="button"
              onClick={() => handleToggleVerifyDesa(desa)}
              disabled={!verified && desa.duplicateSlotCount > 0}
              title={
                desa.duplicateSlotCount > 0
                  ? 'Selesaikan seluruh jabatan tunggal ganda sebelum verifikasi'
                  : verified
                  ? 'Batalkan tanda verifikasi desa ini'
                  : 'Tandai pengisian jabatan aktif desa ini sudah diverifikasi'
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed ${
                verified
                  ? 'bg-white text-neutral-700 border border-neutral-300 hover:bg-neutral-100'
                  : 'bg-[#064E3B] text-white hover:bg-[#043d2e]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{verified ? 'Batalkan Verifikasi' : 'Tandai Terverifikasi'}</span>
            </button>
          </div>
        </div>

        {/* Bagian 1: 8 Jabatan Tunggal (Wajib Maks. 1 Orang/Desa) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-neutral-800">
              A. 8 Jabatan Struktural Tunggal (Maksimal 1 Orang Aktif per Desa)
            </h4>
            <span className="text-[11px] font-mono tabular-nums text-neutral-500">
              Valid: {desa.validSingleCount} · Duplikat: {desa.duplicateSlotCount} · Kosong:{' '}
              {desa.emptySlotCount}
            </span>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
            {SINGLE_OCCUPANCY_JABATAN_DEFS.map((def) => {
              const slot = desa.singleSlots[def.key];
              const isDup = slot.status === 'duplikat';
              const isValid = slot.status === 'valid';

              return (
                <div
                  key={def.key}
                  className={`rounded-lg border p-3 space-y-2 ${
                    isDup
                      ? 'bg-red-50/40 border-red-300'
                      : isValid
                      ? 'bg-white border-neutral-200'
                      : 'bg-white/70 border-dashed border-neutral-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-neutral-900">{def.label}</div>
                    <div
                      className={`text-[11px] font-mono font-bold tabular-nums flex items-center gap-1 ${
                        isDup
                          ? 'text-red-700'
                          : isValid
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {isDup && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                      {isValid && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                      <span>
                        {isDup
                          ? `Konflik Ganda (${slot.count}/1)`
                          : isValid
                          ? 'Valid (1/1)'
                          : 'Kosong (0/1)'}
                      </span>
                    </div>
                  </div>

                  {slot.members.length === 0 ? (
                    <div className="text-[11px] text-neutral-500 py-1">
                      Belum ada perangkat desa berstatus Aktif tercatat pada jabatan ini.
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {slot.members.map((m) =>
                        renderMemberActionRow(m, { highlightConflict: isDup })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Bagian 2: Jabatan Multi-Personel (Kepala Dusun, Staf Perangkat Desa, Lainnya) */}
        <div className="space-y-2.5 pt-2 border-t border-neutral-200">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-neutral-800">
              B. Jabatan Multi-Personel (Diperbolehkan Lebih dari 1 Orang Aktif per Desa)
            </h4>
            <span className="text-[11px] font-mono tabular-nums text-neutral-500">
              Total: {desa.multiPersonnelCount} Orang Aktif
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
            {MULTI_OCCUPANCY_JABATAN_DEFS.map((mDef) => {
              const list = desa.multiSlots[mDef.key];
              if (mDef.key === 'jabatan_lainnya' && list.length === 0) return null;

              return (
                <div
                  key={mDef.key}
                  className="rounded-lg border border-neutral-200 bg-white p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-neutral-900">{mDef.label}</span>
                    <span className="text-[11px] font-mono font-bold tabular-nums text-emerald-800">
                      {list.length} Aktif · Multi OK
                    </span>
                  </div>

                  {list.length === 0 ? (
                    <div className="text-[11px] text-neutral-500">
                      Belum ada personel aktif tercatat.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                      {list.map((m) => renderMemberActionRow(m))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={isModal ? 'space-y-4' : 'space-y-5'}>
      {/* Page Header (hanya tampil pada mode halaman penuh) */}
      {!isModal && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-neutral-200">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-neutral-900 tracking-tight">
              Analisis &amp; Verifikasi Pengisian Jabatan Aktif
            </h1>
            <div className="text-xs text-neutral-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Cakupan: {scopeLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{auditReport.summary.totalDesa} Desa</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {auditReport.summary.totalActivePersonnel} Perangkat Aktif
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#043d2e] rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-amber-300" />
              <span>Ekspor CSV Analisis</span>
            </button>
          </div>
        </div>
      )}

      {/* Ketentuan Formasi Jabatan Aktif */}
      <div className="bg-white border border-neutral-200 rounded-xl p-3.5 text-xs">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 lg:divide-x lg:divide-neutral-200">
          <div className="space-y-1">
            <div className="font-bold text-neutral-900">
              Ketentuan Jabatan Tunggal (Maksimal 1 Orang Aktif / Desa)
            </div>
            <p className="text-neutral-600 leading-relaxed">
              Kepala Desa · Sekretaris Desa · Kasi Pemerintahan · Kasi Pelayanan · Kasi Kesejahteraan ·
              Kaur Tata Usaha dan Umum · Kaur Keuangan · Kaur Perencanaan. Pengisian lebih dari 1
              orang aktif ditandai otomatis sebagai <strong className="text-red-700">Konflik Ganda</strong>.
            </p>
          </div>
          <div className="lg:pl-4 space-y-1">
            <div className="font-bold text-neutral-900">
              Ketentuan Jabatan Multi-Personel (Diperbolehkan &gt; 1 Orang / Desa)
            </div>
            <p className="text-neutral-600 leading-relaxed">
              Kepala Dusun (Pelaksana Kewilayahan), Staf Perangkat Desa, serta jabatan pelaksana
              lainnya diperbolehkan diisi oleh beberapa orang aktif sesuai kebutuhan wilayah desa dan
              tidak dihitung sebagai konflik ganda.
            </p>
          </div>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-600">
            <span>Desa Dianalisis</span>
            <Building2 className="w-4 h-4 text-neutral-400 shrink-0" />
          </div>
          <div className="text-2xl font-extrabold text-neutral-900 font-mono tabular-nums mt-1.5">
            {auditReport.summary.totalDesa}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1 font-mono tabular-nums">
            {auditReport.summary.totalActivePersonnel} Aktif · {verifiedDesaCount} Terverifikasi
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-600">
            <span>Desa Konflik Ganda</span>
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                auditReport.summary.konflikCount > 0 ? 'text-red-600' : 'text-emerald-600'
              }`}
            />
          </div>
          <div
            className={`text-2xl font-extrabold font-mono tabular-nums mt-1.5 ${
              auditReport.summary.konflikCount > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {auditReport.summary.konflikCount}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1 font-mono tabular-nums">
            {auditReport.summary.totalDuplicateCases} Kasus Ganda · +
            {auditReport.summary.totalExcessPersonnel} Kelebihan
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-600">
            <span>Desa Lengkap (8/8)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-800 font-mono tabular-nums mt-1.5">
            {auditReport.summary.lengkapCount}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1 font-mono tabular-nums">
            {auditReport.summary.compliancePercent}% Keterisian Formasi Valid
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-xs font-semibold text-neutral-600">
            <span>Multi-Personel Aktif</span>
            <Users className="w-4 h-4 text-neutral-400 shrink-0" />
          </div>
          <div className="text-2xl font-extrabold text-neutral-900 font-mono tabular-nums mt-1.5">
            {auditReport.summary.totalMultiPersonnel}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1 font-mono tabular-nums">
            {auditReport.summary.totalKadus} Kadus · {auditReport.summary.totalStaf} Staf ·{' '}
            {auditReport.summary.totalEmptySlots} Slot Kosong
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 text-neutral-500 hover:text-neutral-900 cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Navigation Tabs & Toolbar */}
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        <div className="p-3.5 border-b border-neutral-200 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="inline-flex items-center gap-1 p-1 bg-neutral-100 rounded-lg text-xs font-medium overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setActiveSubTab('matriks')}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeSubTab === 'matriks'
                    ? 'bg-white text-neutral-900 font-semibold shadow-2xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Matriks Per Desa ({auditReport.summary.totalDesa})
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('konflik')}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  activeSubTab === 'konflik'
                    ? 'bg-white text-neutral-900 font-semibold shadow-2xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                <span>Konflik Jabatan Ganda</span>
                <span
                  className={`font-mono tabular-nums font-bold ${
                    auditReport.summary.totalDuplicateCases > 0
                      ? 'text-red-700'
                      : 'text-emerald-700'
                  }`}
                >
                  ({auditReport.summary.totalDuplicateCases})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('analisis')}
                className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeSubTab === 'analisis'
                    ? 'bg-white text-neutral-900 font-semibold shadow-2xs'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                Analisis Formasi &amp; Kecamatan
              </button>
            </div>

            {isModal && (
              <button
                type="button"
                onClick={handleExportCSV}
                className="px-3 py-1.5 text-xs font-semibold text-[#064E3B] bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Ekspor CSV</span>
              </button>
            )}
          </div>

          {/* Search & Filter Bar (for Matriks & Konflik tabs) */}
          {activeSubTab !== 'analisis' && (
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2 text-xs">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama desa, kecamatan, nama pejabat, atau NIK..."
                  className="w-full pl-8 pr-3 py-1.5 bg-white border border-neutral-300 rounded-lg text-xs text-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-[#064E3B]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isKabupatenRole && kecamatanList.length > 0 && (
                  <select
                    aria-label="Filter Kecamatan"
                    value={localKecFilter}
                    onChange={(e) => setLocalKecFilter(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-neutral-300 rounded-lg text-xs text-neutral-800 font-medium focus:outline-hidden focus:ring-1 focus:ring-[#064E3B]"
                  >
                    <option value="all">Semua Kecamatan</option>
                    {kecamatanList.map((k) => (
                      <option key={k.id_kecamatan} value={k.id_kecamatan}>
                        Kec. {k.nama_kecamatan}
                      </option>
                    ))}
                  </select>
                )}

                {activeSubTab === 'matriks' && (
                  <select
                    aria-label="Filter Status Verifikasi Desa"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as DesaStatusFilter)}
                    className="px-2.5 py-1.5 bg-white border border-neutral-300 rounded-lg text-xs text-neutral-800 font-medium focus:outline-hidden focus:ring-1 focus:ring-[#064E3B]"
                  >
                    <option value="all">Semua Status ({auditReport.summary.totalDesa})</option>
                    <option value="konflik">
                      Konflik Ganda ({auditReport.summary.konflikCount})
                    </option>
                    <option value="sebagian">
                      Belum Lengkap ({auditReport.summary.sebagianCount})
                    </option>
                    <option value="lengkap">
                      Lengkap &amp; Valid ({auditReport.summary.lengkapCount})
                    </option>
                    <option value="kosong">
                      Belum Terdata ({auditReport.summary.kosongCount})
                    </option>
                    <option value="verified">Terverifikasi Admin ({verifiedDesaCount})</option>
                  </select>
                )}

                <select
                  aria-label="Filter Jabatan Tunggal Bermasalah"
                  value={slotFilter}
                  onChange={(e) =>
                    setSlotFilter(e.target.value as 'all' | SingleJabatanKey)
                  }
                  className="px-2.5 py-1.5 bg-white border border-neutral-300 rounded-lg text-xs text-neutral-800 font-medium focus:outline-hidden focus:ring-1 focus:ring-[#064E3B]"
                >
                  <option value="all">Semua 8 Jabatan Tunggal</option>
                  {SINGLE_OCCUPANCY_JABATAN_DEFS.map((def) => (
                    <option key={def.key} value={def.key}>
                      Cek: {def.label}
                    </option>
                  ))}
                </select>

                {(searchQuery ||
                  localKecFilter !== 'all' ||
                  statusFilter !== 'all' ||
                  slotFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setLocalKecFilter('all');
                      setStatusFilter('all');
                      setSlotFilter('all');
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* =============================================================== */}
        {/* TAB 1: MATRIKS VERIFIKASI PER DESA                              */}
        {/* =============================================================== */}
        {activeSubTab === 'matriks' && (
          <div>
            {filteredDesaAudits.length === 0 ? (
              <div className="p-10 text-center text-xs text-neutral-500 space-y-1.5">
                <Filter className="w-7 h-7 text-neutral-300 mx-auto" />
                <div className="font-semibold text-neutral-700">
                  Tidak ada desa yang sesuai dengan filter saat ini
                </div>
                <p>Ubah kata kunci pencarian atau pilih status verifikasi lainnya.</p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-neutral-50 border-b border-neutral-200 text-[11px] font-semibold text-neutral-600">
                        <th className="py-2.5 px-3 min-w-[175px]">Desa / Kecamatan</th>
                        {SINGLE_OCCUPANCY_JABATAN_DEFS.map((def) => (
                          <th
                            key={def.key}
                            title={`${def.label} (Wajib maks. 1 orang aktif/desa)`}
                            className="py-2.5 px-1.5 text-center font-mono whitespace-nowrap"
                          >
                            {def.shortLabel}
                          </th>
                        ))}
                        <th
                          title="Kepala Dusun (Multi-personel diperbolehkan >1 orang/desa)"
                          className="py-2.5 px-2 text-center font-mono whitespace-nowrap border-l border-neutral-200"
                        >
                          Kadus
                        </th>
                        <th
                          title="Staf Perangkat Desa (Multi-personel diperbolehkan >1 orang/desa)"
                          className="py-2.5 px-2 text-center font-mono whitespace-nowrap"
                        >
                          Staf
                        </th>
                        <th className="py-2.5 px-3 whitespace-nowrap">Status Audit</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {paginatedDesaAudits.map((desa) => {
                        const isExpanded = expandedDesaId === desa.clean_id_desa;
                        const verified = isDesaVerified(desa);
                        return (
                          <React.Fragment key={desa.clean_id_desa}>
                            <tr
                              className={`transition-colors ${
                                isExpanded
                                  ? 'bg-emerald-50/40'
                                  : desa.overallStatus === 'konflik'
                                  ? 'bg-red-50/25 hover:bg-red-50/50'
                                  : 'hover:bg-neutral-50'
                              }`}
                            >
                              <td className="py-2.5 px-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedDesaId(isExpanded ? null : desa.clean_id_desa)
                                  }
                                  className="text-left group cursor-pointer"
                                >
                                  <div className="font-semibold text-neutral-900 group-hover:text-[#064E3B] flex items-center gap-1.5">
                                    <span>{desa.nama_desa}</span>
                                    {verified && (
                                      <ShieldCheck
                                        className="w-3.5 h-3.5 text-emerald-700 shrink-0"
                                        aria-label="Desa Terverifikasi"
                                      />
                                    )}
                                  </div>
                                  <div className="text-[11px] text-neutral-500">
                                    Kec. {desa.nama_kecamatan} ·{' '}
                                    <span className="font-mono tabular-nums">
                                      {desa.totalAktif} aktif
                                    </span>
                                  </div>
                                </button>
                              </td>

                              {/* 8 Kolom Jabatan Tunggal */}
                              {SINGLE_OCCUPANCY_JABATAN_DEFS.map((def) => {
                                const slot = desa.singleSlots[def.key];
                                const namesTooltip =
                                  slot.members.length > 0
                                    ? `${def.label}: ${slot.members
                                        .map((m) => m.anggota.nama_lengkap)
                                        .join(', ')}`
                                    : `${def.label}: Kosong (0/1)`;

                                return (
                                  <td
                                    key={def.key}
                                    title={namesTooltip}
                                    className="py-2 px-1.5 text-center font-mono tabular-nums"
                                  >
                                    {slot.status === 'valid' ? (
                                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">
                                        1
                                      </span>
                                    ) : slot.status === 'duplikat' ? (
                                      <span className="inline-flex items-center justify-center min-w-[1.5rem] px-1 h-6 rounded-md bg-red-600 text-white font-bold">
                                        {slot.count}
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-neutral-100 text-neutral-400">
                                        0
                                      </span>
                                    )}
                                  </td>
                                );
                              })}

                              {/* Kolom Multi-Personel: Kadus & Staf */}
                              <td
                                title={`Kepala Dusun (${desa.multiSlots.kepala_dusun.length} orang aktif — multi-personel diizinkan)`}
                                className="py-2 px-2 text-center font-mono tabular-nums text-neutral-700 border-l border-neutral-200 font-semibold"
                              >
                                {desa.multiSlots.kepala_dusun.length}
                              </td>
                              <td
                                title={`Staf Perangkat Desa (${desa.multiSlots.staf_desa.length} orang aktif — multi-personel diizinkan)`}
                                className="py-2 px-2 text-center font-mono tabular-nums text-neutral-700 font-semibold"
                              >
                                {desa.multiSlots.staf_desa.length}
                              </td>

                              {/* Status Audit (Clean text + icon, no pill clutter) */}
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {desa.overallStatus === 'konflik' ? (
                                  <div className="text-red-700 font-semibold flex items-center gap-1">
                                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                    <span>Konflik ({desa.duplicateSlotCount} ganda)</span>
                                  </div>
                                ) : desa.overallStatus === 'lengkap' ? (
                                  <div className="text-emerald-700 font-semibold flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                    <span>{verified ? 'Terverifikasi (8/8)' : 'Lengkap (8/8)'}</span>
                                  </div>
                                ) : desa.overallStatus === 'sebagian' ? (
                                  <div className="text-amber-800 font-medium">
                                    {verified ? 'Terverifikasi · ' : ''}
                                    Sebagian ({desa.validSingleCount}/8)
                                  </div>
                                ) : (
                                  <div className="text-neutral-400">Belum terdata (0/8)</div>
                                )}
                              </td>

                              {/* Aksi Periksa / Verifikasi */}
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedDesaId(isExpanded ? null : desa.clean_id_desa)
                                  }
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                                    isExpanded
                                      ? 'bg-[#064E3B] text-white'
                                      : desa.overallStatus === 'konflik'
                                      ? 'bg-red-600 hover:bg-red-700 text-white'
                                      : 'bg-white hover:bg-neutral-100 text-neutral-800 border border-neutral-300'
                                  }`}
                                >
                                  <span>{isExpanded ? 'Tutup' : 'Verifikasi'}</span>
                                  {isExpanded ? (
                                    <ChevronUp className="w-3 h-3" />
                                  ) : (
                                    <ChevronDown className="w-3 h-3" />
                                  )}
                                </button>
                              </td>
                            </tr>

                            {isExpanded && (
                              <tr>
                                <td colSpan={13} className="p-0">
                                  {renderDesaDetailPanel(desa)}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Pagination & Matrix Legend */}
                <div className="px-4 py-3 bg-neutral-50 border-t border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-neutral-600">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono">
                      <strong className="text-emerald-800">1</strong> = Valid (1/1)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      <strong className="text-red-700">2+</strong> = Konflik Ganda (&gt;1/desa)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      <strong className="text-neutral-500">0</strong> = Kosong
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Kadus &amp; Staf = Multi-personel bebas</span>
                  </div>

                  {totalPages > 1 && (
                    <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                      <span>
                        Hal {Math.min(page, totalPages)}/{totalPages} ({filteredDesaAudits.length}{' '}
                        desa)
                      </span>
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="px-2 py-1 bg-white border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        Sebelumnya
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="px-2 py-1 bg-white border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        Berikutnya
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 2: DAFTAR KASUS KONFLIK JABATAN GANDA                       */}
        {/* =============================================================== */}
        {activeSubTab === 'konflik' && (
          <div className="p-4 space-y-3">
            {filteredConflictCases.length === 0 ? (
              <div className="py-12 text-center space-y-2 border border-dashed border-neutral-200 rounded-xl">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <div className="text-sm font-bold text-neutral-900">
                  Tidak Ditemukan Konflik Jabatan Tunggal Ganda
                </div>
                <p className="text-xs text-neutral-500 max-w-md mx-auto">
                  Seluruh 8 jabatan tunggal (Kepala Desa, Sekdes, Kasi, dan Kaur) pada cakupan
                  filter saat ini tidak memiliki lebih dari 1 pejabat aktif per desa.
                </p>
              </div>
            ) : (
              filteredConflictCases.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-red-200 bg-white overflow-hidden"
                >
                  <div className="px-4 py-3 bg-red-50/70 border-b border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-xs sm:text-sm font-bold text-neutral-900 flex flex-wrap items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                        <span>
                          Desa {c.nama_desa} — {c.jabatanLabel}
                        </span>
                      </div>
                      <div className="text-[11px] text-neutral-600 mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span>Kec. {c.nama_kecamatan}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-bold text-red-700 tabular-nums">
                          Terisi {c.count} Orang Aktif (Maksimal 1 · Kelebihan {c.excessCount})
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveSubTab('matriks');
                        setStatusFilter('all');
                        setSlotFilter('all');
                        setSearchQuery(c.nama_desa);
                        setExpandedDesaId(c.id_desa.replace(/\./g, '').trim());
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-semibold text-neutral-800 bg-white hover:bg-neutral-50 border border-neutral-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
                    >
                      Buka Matriks Desa
                    </button>
                  </div>

                  <div className="p-3.5 space-y-2">
                    <div className="text-[11px] text-neutral-600">
                      Koreksi langsung dengan memindahkan jabatan atau mengubah status aktif salah
                      satu pejabat di bawah ini:
                    </div>
                    {c.members.map((m) =>
                      renderMemberActionRow(m, { highlightConflict: true })
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 3: ANALISIS PER FORMASI & REKAP KECAMATAN                   */}
        {/* =============================================================== */}
        {activeSubTab === 'analisis' && (
          <div className="p-4 space-y-6">
            {/* A. Analisis 8 Jabatan Tunggal */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <h3 className="text-sm font-bold text-neutral-900">
                  Analisis Keterisian 8 Jabatan Tunggal (Maks. 1 Orang/Desa)
                </h3>
                <span className="text-xs text-neutral-500 font-mono tabular-nums">
                  Basis: {auditReport.summary.totalDesa} Desa
                </span>
              </div>

              <div className="overflow-x-auto border border-neutral-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 border-b border-neutral-200 text-[11px] font-semibold text-neutral-600">
                      <th className="py-2.5 px-3">Jabatan Struktural Tunggal</th>
                      <th className="py-2.5 px-3 text-right font-mono">Valid (1/Desa)</th>
                      <th className="py-2.5 px-3 text-right font-mono">Konflik (&gt;1)</th>
                      <th className="py-2.5 px-3 text-right font-mono">Kosong (0)</th>
                      <th className="py-2.5 px-3 text-right font-mono">Total Pejabat</th>
                      <th className="py-2.5 px-3 min-w-[180px]">Proporsi Desa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {auditReport.positionStats.map((stat) => {
                      const total = Math.max(1, auditReport.summary.totalDesa);
                      const validPct = (stat.validDesaCount / total) * 100;
                      const dupPct = (stat.duplicateDesaCount / total) * 100;

                      return (
                        <tr key={stat.key} className="hover:bg-neutral-50">
                          <td className="py-2.5 px-3 font-semibold text-neutral-900">
                            {stat.label}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                            {stat.validDesaCount}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                              stat.duplicateDesaCount > 0 ? 'text-red-700' : 'text-neutral-400'
                            }`}
                          >
                            {stat.duplicateDesaCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-800">
                            {stat.emptyDesaCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-neutral-800">
                            {stat.totalPeople} org
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-neutral-100 rounded-full overflow-hidden flex">
                                <div
                                  className="bg-emerald-600 h-full"
                                  style={{ width: `${validPct}%` }}
                                  title={`Valid: ${stat.validDesaCount} desa`}
                                />
                                <div
                                  className="bg-red-600 h-full"
                                  style={{ width: `${dupPct}%` }}
                                  title={`Konflik ganda: ${stat.duplicateDesaCount} desa`}
                                />
                              </div>
                              <span className="font-mono tabular-nums text-[11px] text-neutral-600 w-9 text-right">
                                {stat.fillRatePercent}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* B. Analisis Jabatan Multi-Personel */}
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-bold text-neutral-900">
                  Analisis Jabatan Multi-Personel (Diperbolehkan &gt; 1 Orang/Desa)
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Jabatan kewilayahan dan staf pelaksana yang secara regulasi dapat diisi lebih dari
                  satu orang aktif pada desa yang sama.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {auditReport.multiPositionStats.map((mStat) => (
                  <div
                    key={mStat.key}
                    className="p-3.5 rounded-xl border border-neutral-200 bg-neutral-50/60 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-neutral-900">{mStat.label}</span>
                      <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    </div>
                    <div className="text-xl font-extrabold text-neutral-900 font-mono tabular-nums">
                      {mStat.totalPeople}{' '}
                      <span className="text-xs font-normal text-neutral-500">Orang Aktif</span>
                    </div>
                    <div className="text-[11px] text-neutral-600 font-mono tabular-nums flex flex-wrap gap-x-2">
                      <span>{mStat.desaWithCount} Desa</span>
                      <span aria-hidden="true">·</span>
                      <span>Rata-rata {mStat.avgPerDesa}/desa</span>
                      <span aria-hidden="true">·</span>
                      <span>Maks {mStat.maxPerDesa}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* C. Rekapitulasi Per Kecamatan (jika >1 kecamatan) */}
            {auditReport.kecamatanSummary.length > 1 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#064E3B]" />
                    <span>Rekapitulasi Verifikasi Per Kecamatan</span>
                  </h3>
                  <span className="text-xs text-neutral-500">
                    Klik nama kecamatan untuk memfilter matriks desa
                  </span>
                </div>

                <div className="overflow-x-auto border border-neutral-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-neutral-50 border-b border-neutral-200 text-[11px] font-semibold text-neutral-600">
                        <th className="py-2.5 px-3">Kecamatan</th>
                        <th className="py-2.5 px-3 text-right font-mono">Total Desa</th>
                        <th className="py-2.5 px-3 text-right font-mono">Konflik Ganda</th>
                        <th className="py-2.5 px-3 text-right font-mono">Kasus Ganda</th>
                        <th className="py-2.5 px-3 text-right font-mono">Lengkap 8/8</th>
                        <th className="py-2.5 px-3 text-right font-mono">Sebagian</th>
                        <th className="py-2.5 px-3 text-right font-mono">Belum Terdata</th>
                        <th className="py-2.5 px-3 text-right font-mono">Aktif</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200">
                      {auditReport.kecamatanSummary.map((k) => (
                        <tr key={k.id_kecamatan} className="hover:bg-neutral-50">
                          <td className="py-2 px-3">
                            <button
                              type="button"
                              onClick={() => {
                                setLocalKecFilter(k.id_kecamatan);
                                setStatusFilter(k.konflikCount > 0 ? 'konflik' : 'all');
                                setActiveSubTab('matriks');
                              }}
                              className="font-semibold text-[#064E3B] hover:underline cursor-pointer text-left"
                            >
                              Kec. {k.nama_kecamatan}
                            </button>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-neutral-800">
                            {k.totalDesa}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono tabular-nums font-semibold ${
                              k.konflikCount > 0 ? 'text-red-700' : 'text-neutral-400'
                            }`}
                          >
                            {k.konflikCount}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono tabular-nums ${
                              k.duplicateCases > 0 ? 'text-red-700 font-semibold' : 'text-neutral-400'
                            }`}
                          >
                            {k.duplicateCases}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                            {k.lengkapCount}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-800">
                            {k.sebagianCount}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-neutral-500">
                            {k.kosongCount}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-neutral-800">
                            {k.totalAktif}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

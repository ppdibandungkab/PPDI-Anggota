import {
  AnggotaFullDetail,
  RefDesa,
  RefJabatan,
  RefKecamatan,
  UserAccount,
} from '../types/ppdi';
import {
  ID_JABATAN_KEPALA_DESA,
  ID_JABATAN_STAF_PERANGKAT_DESA,
} from './ppdiHelpers';

export type SingleJabatanKey =
  | 'kepala_desa'
  | 'sekretaris_desa'
  | 'kasi_pemerintahan'
  | 'kasi_pelayanan'
  | 'kasi_kesejahteraan'
  | 'kaur_tu_umum'
  | 'kaur_keuangan'
  | 'kaur_perencanaan';

export type MultiJabatanKey = 'kepala_dusun' | 'staf_desa' | 'jabatan_lainnya';

export interface SingleJabatanDefinition {
  key: SingleJabatanKey;
  label: string;
  shortLabel: string;
  kategori: string;
  maxAllowed: 1;
}

export interface MultiJabatanDefinition {
  key: MultiJabatanKey;
  label: string;
  shortLabel: string;
  kategori: string;
}

/**
 * 8 Jabatan Struktural Tunggal yang WAJIB hanya diisi oleh 1 orang aktif per Desa
 */
export const SINGLE_OCCUPANCY_JABATAN_DEFS: SingleJabatanDefinition[] = [
  {
    key: 'kepala_desa',
    label: 'Kepala Desa',
    shortLabel: 'Kades',
    kategori: 'Kepala Desa',
    maxAllowed: 1,
  },
  {
    key: 'sekretaris_desa',
    label: 'Sekretaris Desa',
    shortLabel: 'Sekdes',
    kategori: 'Sekretariat',
    maxAllowed: 1,
  },
  {
    key: 'kasi_pemerintahan',
    label: 'Kasi Pemerintahan',
    shortLabel: 'Kasi Pem.',
    kategori: 'Pelaksana Teknis',
    maxAllowed: 1,
  },
  {
    key: 'kasi_pelayanan',
    label: 'Kasi Pelayanan',
    shortLabel: 'Kasi Pel.',
    kategori: 'Pelaksana Teknis',
    maxAllowed: 1,
  },
  {
    key: 'kasi_kesejahteraan',
    label: 'Kasi Kesejahteraan',
    shortLabel: 'Kasi Kesra',
    kategori: 'Pelaksana Teknis',
    maxAllowed: 1,
  },
  {
    key: 'kaur_tu_umum',
    label: 'Kaur Tata Usaha dan Umum',
    shortLabel: 'Kaur TU',
    kategori: 'Sekretariat',
    maxAllowed: 1,
  },
  {
    key: 'kaur_keuangan',
    label: 'Kaur Keuangan',
    shortLabel: 'Kaur Keu.',
    kategori: 'Sekretariat',
    maxAllowed: 1,
  },
  {
    key: 'kaur_perencanaan',
    label: 'Kaur Perencanaan',
    shortLabel: 'Kaur Perenc.',
    kategori: 'Sekretariat',
    maxAllowed: 1,
  },
];

/**
 * Jabatan Multi-Personel yang DIPERBOLEHKAN diisi oleh lebih dari 1 orang aktif per Desa
 */
export const MULTI_OCCUPANCY_JABATAN_DEFS: MultiJabatanDefinition[] = [
  {
    key: 'kepala_dusun',
    label: 'Kepala Dusun',
    shortLabel: 'Kadus',
    kategori: 'Pelaksana Kewilayahan',
  },
  {
    key: 'staf_desa',
    label: 'Staf Perangkat Desa',
    shortLabel: 'Staf',
    kategori: 'Staf Desa',
  },
  {
    key: 'jabatan_lainnya',
    label: 'Jabatan Lainnya',
    shortLabel: 'Lainnya',
    kategori: 'Lainnya',
  },
];

export type SlotVerificationStatus = 'valid' | 'duplikat' | 'kosong';
export type DesaVerificationStatus = 'konflik' | 'lengkap' | 'sebagian' | 'kosong';

export interface SingleSlotAudit {
  def: SingleJabatanDefinition;
  members: AnggotaFullDetail[];
  count: number;
  status: SlotVerificationStatus;
}

export interface DesaJabatanAudit {
  id_desa: string;
  clean_id_desa: string;
  nama_desa: string;
  id_kecamatan: string;
  nama_kecamatan: string;
  totalAktif: number;
  singleSlots: Record<SingleJabatanKey, SingleSlotAudit>;
  multiSlots: Record<MultiJabatanKey, AnggotaFullDetail[]>;
  filledSingleCount: number;
  validSingleCount: number;
  duplicateSlotCount: number;
  excessPersonCount: number;
  emptySlotCount: number;
  multiPersonnelCount: number;
  completenessPercent: number;
  overallStatus: DesaVerificationStatus;
  signatureHash: string;
}

export interface DuplicateConflictCase {
  id: string;
  id_desa: string;
  nama_desa: string;
  id_kecamatan: string;
  nama_kecamatan: string;
  slotKey: SingleJabatanKey;
  jabatanLabel: string;
  members: AnggotaFullDetail[];
  count: number;
  excessCount: number;
}

export interface PositionAggregateStat {
  key: SingleJabatanKey;
  label: string;
  shortLabel: string;
  validDesaCount: number;
  duplicateDesaCount: number;
  emptyDesaCount: number;
  totalPeople: number;
  fillRatePercent: number;
}

export interface MultiPositionAggregateStat {
  key: MultiJabatanKey;
  label: string;
  shortLabel: string;
  totalPeople: number;
  desaWithCount: number;
  maxPerDesa: number;
  avgPerDesa: number;
}

export interface KecamatanAuditSummary {
  id_kecamatan: string;
  nama_kecamatan: string;
  totalDesa: number;
  lengkapCount: number;
  konflikCount: number;
  sebagianCount: number;
  kosongCount: number;
  duplicateCases: number;
  totalAktif: number;
  compliancePercent: number;
}

export interface JabatanAuditReport {
  desaAudits: DesaJabatanAudit[];
  conflictCases: DuplicateConflictCase[];
  positionStats: PositionAggregateStat[];
  multiPositionStats: MultiPositionAggregateStat[];
  kecamatanSummary: KecamatanAuditSummary[];
  summary: {
    totalDesa: number;
    lengkapCount: number;
    konflikCount: number;
    sebagianCount: number;
    kosongCount: number;
    totalDuplicateCases: number;
    totalExcessPersonnel: number;
    totalEmptySlots: number;
    totalSingleSlotsPossible: number;
    totalValidSingleSlots: number;
    totalActivePersonnel: number;
    totalMultiPersonnel: number;
    totalKadus: number;
    totalStaf: number;
    totalLainnya: number;
    compliancePercent: number;
  };
}

export interface VerifiedDesaStamp {
  id_desa: string;
  verifiedAt: string;
  verifiedBy: string;
  signatureHash: string;
  note?: string;
}

export const VERIFIED_DESA_STORAGE_KEY = 'ppdi_verified_jabatan_desa_v1';

const cleanCode = (val?: string | number | null): string =>
  val === undefined || val === null ? '' : String(val).replace(/\./g, '').trim();

/**
 * Mengklasifikasikan jabatan perangkat desa ke dalam 8 Jabatan Tunggal (maks 1/desa)
 * atau Jabatan Multi-Personel (boleh >1/desa: Kepala Dusun, Staf Perangkat Desa, Lainnya).
 */
export function classifyJabatanOccupancy(
  jabatanRef?: Partial<RefJabatan> | null,
  idJabatanFallback?: number | string | null
): { type: 'single'; key: SingleJabatanKey } | { type: 'multi'; key: MultiJabatanKey } {
  const jId = Number(jabatanRef?.id_jabatan ?? idJabatanFallback ?? 0);
  const nama = (jabatanRef?.nama_jabatan || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const kategori = (jabatanRef?.kategori_jabatan || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

  // 1. Cek Staf Perangkat Desa terlebih dahulu agar "Staf Kasi/Kaur" tidak salah masuk jabatan tunggal
  if (
    jId === ID_JABATAN_STAF_PERANGKAT_DESA ||
    kategori === 'staf desa' ||
    kategori === 'staf perangkat desa' ||
    nama.includes('staf')
  ) {
    return { type: 'multi', key: 'staf_desa' };
  }

  // 2. Cek Kepala Dusun / Pelaksana Kewilayahan terlebih dahulu sebelum cek kata "kepala"
  if (
    kategori === 'pelaksana kewilayahan' ||
    nama.includes('kepala dusun') ||
    nama.includes('kadus') ||
    nama.includes('kewilayahan')
  ) {
    return { type: 'multi', key: 'kepala_dusun' };
  }

  // 3. Kepala Desa
  if (
    jId === ID_JABATAN_KEPALA_DESA ||
    kategori === 'kepala desa' ||
    nama.includes('kepala desa') ||
    nama === 'kades' ||
    nama.startsWith('kades ')
  ) {
    return { type: 'single', key: 'kepala_desa' };
  }

  // 4. Sekretaris Desa
  if (nama.includes('sekretaris desa') || nama === 'sekdes' || nama.includes('sekdes')) {
    return { type: 'single', key: 'sekretaris_desa' };
  }

  // 5. Kasi Pemerintahan
  if (
    nama.includes('kasi pemerintahan') ||
    nama.includes('seksi pemerintahan') ||
    (nama.includes('pemerintahan') && (nama.includes('kasi') || nama.includes('seksi') || kategori === 'pelaksana teknis'))
  ) {
    return { type: 'single', key: 'kasi_pemerintahan' };
  }

  // 6. Kasi Pelayanan
  if (
    nama.includes('kasi pelayanan') ||
    nama.includes('seksi pelayanan') ||
    (nama.includes('pelayanan') && (nama.includes('kasi') || nama.includes('seksi') || kategori === 'pelaksana teknis'))
  ) {
    return { type: 'single', key: 'kasi_pelayanan' };
  }

  // 7. Kasi Kesejahteraan
  if (
    nama.includes('kasi kesejahteraan') ||
    nama.includes('seksi kesejahteraan') ||
    nama.includes('kesra') ||
    (nama.includes('kesejahteraan') && (nama.includes('kasi') || nama.includes('seksi') || kategori === 'pelaksana teknis'))
  ) {
    return { type: 'single', key: 'kasi_kesejahteraan' };
  }

  // 8. Kaur Tata Usaha dan Umum
  if (
    nama.includes('tata usaha') ||
    nama.includes('tu dan umum') ||
    nama.includes('tu & umum') ||
    nama.includes('kaur umum') ||
    nama.includes('kaur tu') ||
    nama.includes('urusan umum')
  ) {
    return { type: 'single', key: 'kaur_tu_umum' };
  }

  // 9. Kaur Keuangan
  if (
    nama.includes('kaur keuangan') ||
    nama.includes('urusan keuangan') ||
    (nama.includes('keuangan') && (nama.includes('kaur') || nama.includes('urusan') || kategori === 'sekretariat'))
  ) {
    return { type: 'single', key: 'kaur_keuangan' };
  }

  // 10. Kaur Perencanaan
  if (
    nama.includes('kaur perencanaan') ||
    nama.includes('urusan perencanaan') ||
    (nama.includes('perencanaan') && (nama.includes('kaur') || nama.includes('urusan') || kategori === 'sekretariat'))
  ) {
    return { type: 'single', key: 'kaur_perencanaan' };
  }

  // Default fallback untuk jabatan lain (diperbolehkan >1 orang per desa)
  return { type: 'multi', key: 'jabatan_lainnya' };
}

/**
 * Menganalisis pengisian jabatan aktif untuk seluruh desa dalam cakupan wilayah pengguna.
 */
export function analyzeDesaJabatanOccupancy(params: {
  members: AnggotaFullDetail[];
  desaList: RefDesa[];
  kecamatanList: RefKecamatan[];
  currentUser?: UserAccount | null;
  selectedKecamatanFilter?: string;
  isMemberArchivedPurna?: (member: AnggotaFullDetail) => boolean;
}): JabatanAuditReport {
  const {
    members,
    desaList,
    kecamatanList,
    currentUser,
    selectedKecamatanFilter = 'all',
    isMemberArchivedPurna,
  } = params;

  const kecMapByClean = new Map<string, RefKecamatan>();
  (kecamatanList || []).forEach((k) => {
    kecMapByClean.set(cleanCode(k.id_kecamatan), k);
  });

  // 1. Tentukan daftar desa sesuai cakupan hak akses wilayah (RBAC)
  const role = currentUser?.role;
  const userKecClean = cleanCode(currentUser?.id_kecamatan || currentUser?.id_kecamatan_scope);
  const userDesaClean = cleanCode(currentUser?.id_desa);
  const filterKecClean =
    selectedKecamatanFilter && selectedKecamatanFilter !== 'all'
      ? cleanCode(selectedKecamatanFilter)
      : '';

  const scopedDesaMap = new Map<
    string,
    { id_desa: string; clean_id_desa: string; nama_desa: string; id_kecamatan: string; nama_kecamatan: string }
  >();

  (desaList || []).forEach((d) => {
    const dClean = cleanCode(d.id_desa);
    const kClean = cleanCode(d.id_kecamatan);
    if (!dClean) return;

    if (role === 'Admin_Desa' && userDesaClean && dClean !== userDesaClean) return;
    if (role === 'Admin_Kecamatan' && userKecClean && kClean !== userKecClean) return;
    if (
      (role === 'Superadmin_Kabupaten' || role === 'Admin_Kabupaten' || !role) &&
      filterKecClean &&
      kClean !== filterKecClean
    ) {
      return;
    }

    const kec = kecMapByClean.get(kClean);
    scopedDesaMap.set(dClean, {
      id_desa: d.id_desa,
      clean_id_desa: dClean,
      nama_desa: d.nama_desa,
      id_kecamatan: kec?.id_kecamatan || d.id_kecamatan,
      nama_kecamatan: kec?.nama_kecamatan || d.id_kecamatan || '-',
    });
  });

  // 2. Kumpulkan anggota dengan jabatan berstatus Aktif (tidak termasuk yang sudah diarsipkan purna)
  const activeMembers = (members || []).filter((m) => {
    if (m.jabatanTerkini?.status_aktif !== 'Aktif') return false;
    if (isMemberArchivedPurna && isMemberArchivedPurna(m)) return false;
    return true;
  });

  // Kelompokkan anggota aktif berdasarkan desa
  const membersByDesaClean = new Map<string, AnggotaFullDetail[]>();
  activeMembers.forEach((m) => {
    const rawDesaId = m.desa?.id_desa || m.jabatanTerkini?.id_desa || '';
    const dClean = cleanCode(rawDesaId);
    if (!dClean) return;

    if (!scopedDesaMap.has(dClean)) {
      // Tambahkan jika desa ada di anggota aktif namun belum masuk daftar ref_desa
      const rawKecId = m.kecamatan?.id_kecamatan || m.desa?.id_kecamatan || dClean.slice(0, 6);
      const kClean = cleanCode(rawKecId);
      const kec = kecMapByClean.get(kClean);
      scopedDesaMap.set(dClean, {
        id_desa: rawDesaId,
        clean_id_desa: dClean,
        nama_desa: m.desa?.nama_desa || `Desa ${dClean.slice(-4)}`,
        id_kecamatan: kec?.id_kecamatan || rawKecId,
        nama_kecamatan: m.kecamatan?.nama_kecamatan || kec?.nama_kecamatan || '-',
      });
    }

    const arr = membersByDesaClean.get(dClean) || [];
    arr.push(m);
    membersByDesaClean.set(dClean, arr);
  });

  // 3. Evaluasi setiap desa
  const desaAudits: DesaJabatanAudit[] = [];
  const conflictCases: DuplicateConflictCase[] = [];

  const positionTracker: Record<
    SingleJabatanKey,
    { valid: number; duplicate: number; empty: number; totalPeople: number }
  > = {
    kepala_desa: { valid: 0, duplicate: 0, empty: 0, totalPeople: 0 },
    sekretaris_desa: { valid: 0, duplicate: 0, empty: 0, totalPeople: 0 },
    kasi_pemerintahan: { valid: 0, duplicate: 0, empty: 0, totalPeople: 0 },
    kasi_pelayanan: { valid: 0, duplicate: 0, empty: 0, totalPeople: 0 },
    kasi_kesejahteraan: { valid: 0, duplicate: 0, empty: 0, totalPeople: 0 },
    kaur_tu_umum: { valid: 0, duplicate: 0, empty: 0, totalPeople: 0 },
    kaur_keuangan: { valid: 0, duplicate: 0, empty: 0, totalPeople: 0 },
    kaur_perencanaan: { valid: 0, duplicate: 0, empty: 0, totalPeople: 0 },
  };

  const multiTracker: Record<
    MultiJabatanKey,
    { totalPeople: number; desaWithCount: number; maxPerDesa: number }
  > = {
    kepala_dusun: { totalPeople: 0, desaWithCount: 0, maxPerDesa: 0 },
    staf_desa: { totalPeople: 0, desaWithCount: 0, maxPerDesa: 0 },
    jabatan_lainnya: { totalPeople: 0, desaWithCount: 0, maxPerDesa: 0 },
  };

  const kecSummaryMap = new Map<string, KecamatanAuditSummary>();

  scopedDesaMap.forEach((desaInfo) => {
    const desaMembers = membersByDesaClean.get(desaInfo.clean_id_desa) || [];

    const singleBuckets: Record<SingleJabatanKey, AnggotaFullDetail[]> = {
      kepala_desa: [],
      sekretaris_desa: [],
      kasi_pemerintahan: [],
      kasi_pelayanan: [],
      kasi_kesejahteraan: [],
      kaur_tu_umum: [],
      kaur_keuangan: [],
      kaur_perencanaan: [],
    };

    const multiSlots: Record<MultiJabatanKey, AnggotaFullDetail[]> = {
      kepala_dusun: [],
      staf_desa: [],
      jabatan_lainnya: [],
    };

    desaMembers.forEach((m) => {
      const classified = classifyJabatanOccupancy(m.jabatanRef, m.jabatanTerkini?.id_jabatan);
      if (classified.type === 'single') {
        singleBuckets[classified.key].push(m);
      } else {
        multiSlots[classified.key].push(m);
      }
    });

    let filledSingleCount = 0;
    let validSingleCount = 0;
    let duplicateSlotCount = 0;
    let excessPersonCount = 0;
    let emptySlotCount = 0;

    const singleSlots = {} as Record<SingleJabatanKey, SingleSlotAudit>;

    SINGLE_OCCUPANCY_JABATAN_DEFS.forEach((def) => {
      const list = singleBuckets[def.key].sort((a, b) =>
        (a.jabatanTerkini?.tmt_jabatan || '').localeCompare(b.jabatanTerkini?.tmt_jabatan || '')
      );
      const count = list.length;
      let status: SlotVerificationStatus = 'kosong';

      if (count === 1) {
        status = 'valid';
        filledSingleCount++;
        validSingleCount++;
        positionTracker[def.key].valid++;
      } else if (count > 1) {
        status = 'duplikat';
        filledSingleCount++;
        duplicateSlotCount++;
        excessPersonCount += count - 1;
        positionTracker[def.key].duplicate++;
        conflictCases.push({
          id: `${desaInfo.clean_id_desa}__${def.key}`,
          id_desa: desaInfo.id_desa,
          nama_desa: desaInfo.nama_desa,
          id_kecamatan: desaInfo.id_kecamatan,
          nama_kecamatan: desaInfo.nama_kecamatan,
          slotKey: def.key,
          jabatanLabel: def.label,
          members: list,
          count,
          excessCount: count - 1,
        });
      } else {
        status = 'kosong';
        emptySlotCount++;
        positionTracker[def.key].empty++;
      }

      positionTracker[def.key].totalPeople += count;
      singleSlots[def.key] = {
        def,
        members: list,
        count,
        status,
      };
    });

    MULTI_OCCUPANCY_JABATAN_DEFS.forEach((mDef) => {
      const count = multiSlots[mDef.key].length;
      multiTracker[mDef.key].totalPeople += count;
      if (count > 0) {
        multiTracker[mDef.key].desaWithCount++;
      }
      if (count > multiTracker[mDef.key].maxPerDesa) {
        multiTracker[mDef.key].maxPerDesa = count;
      }
    });

    const multiPersonnelCount =
      multiSlots.kepala_dusun.length +
      multiSlots.staf_desa.length +
      multiSlots.jabatan_lainnya.length;

    let overallStatus: DesaVerificationStatus = 'kosong';
    if (duplicateSlotCount > 0) {
      overallStatus = 'konflik';
    } else if (validSingleCount === SINGLE_OCCUPANCY_JABATAN_DEFS.length) {
      overallStatus = 'lengkap';
    } else if (filledSingleCount > 0 || multiPersonnelCount > 0) {
      overallStatus = 'sebagian';
    } else {
      overallStatus = 'kosong';
    }

    const signatureHash = [
      ...SINGLE_OCCUPANCY_JABATAN_DEFS.map(
        (d) =>
          `${d.key}:${singleSlots[d.key].members
            .map((m) => m.anggota.id_anggota)
            .sort()
            .join(',')}`
      ),
      `multi:${multiPersonnelCount}`,
    ].join('|');

    desaAudits.push({
      id_desa: desaInfo.id_desa,
      clean_id_desa: desaInfo.clean_id_desa,
      nama_desa: desaInfo.nama_desa,
      id_kecamatan: desaInfo.id_kecamatan,
      nama_kecamatan: desaInfo.nama_kecamatan,
      totalAktif: desaMembers.length,
      singleSlots,
      multiSlots,
      filledSingleCount,
      validSingleCount,
      duplicateSlotCount,
      excessPersonCount,
      emptySlotCount,
      multiPersonnelCount,
      completenessPercent: Math.round(
        (validSingleCount / SINGLE_OCCUPANCY_JABATAN_DEFS.length) * 100
      ),
      overallStatus,
      signatureHash,
    });

    // Kecamatan rollup
    const kKey = cleanCode(desaInfo.id_kecamatan) || desaInfo.nama_kecamatan;
    const existingKec = kecSummaryMap.get(kKey) || {
      id_kecamatan: desaInfo.id_kecamatan,
      nama_kecamatan: desaInfo.nama_kecamatan,
      totalDesa: 0,
      lengkapCount: 0,
      konflikCount: 0,
      sebagianCount: 0,
      kosongCount: 0,
      duplicateCases: 0,
      totalAktif: 0,
      compliancePercent: 0,
    };

    existingKec.totalDesa += 1;
    existingKec.totalAktif += desaMembers.length;
    existingKec.duplicateCases += duplicateSlotCount;
    if (overallStatus === 'konflik') existingKec.konflikCount += 1;
    else if (overallStatus === 'lengkap') existingKec.lengkapCount += 1;
    else if (overallStatus === 'sebagian') existingKec.sebagianCount += 1;
    else existingKec.kosongCount += 1;

    kecSummaryMap.set(kKey, existingKec);
  });

  // Urutkan desa: konflik terbanyak dulu, lalu sebagian, lalu lengkap, lalu kosong
  const statusPriority: Record<DesaVerificationStatus, number> = {
    konflik: 0,
    sebagian: 1,
    lengkap: 2,
    kosong: 3,
  };

  desaAudits.sort((a, b) => {
    const pDiff = statusPriority[a.overallStatus] - statusPriority[b.overallStatus];
    if (pDiff !== 0) return pDiff;
    if (a.overallStatus === 'konflik' && b.overallStatus === 'konflik') {
      if (b.duplicateSlotCount !== a.duplicateSlotCount) {
        return b.duplicateSlotCount - a.duplicateSlotCount;
      }
      if (b.excessPersonCount !== a.excessPersonCount) {
        return b.excessPersonCount - a.excessPersonCount;
      }
    }
    if (a.overallStatus === 'sebagian' && b.overallStatus === 'sebagian') {
      if (b.validSingleCount !== a.validSingleCount) {
        return b.validSingleCount - a.validSingleCount;
      }
    }
    const kecCmp = a.nama_kecamatan.localeCompare(b.nama_kecamatan, 'id');
    if (kecCmp !== 0) return kecCmp;
    return a.nama_desa.localeCompare(b.nama_desa, 'id');
  });

  conflictCases.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    const kecCmp = a.nama_kecamatan.localeCompare(b.nama_kecamatan, 'id');
    if (kecCmp !== 0) return kecCmp;
    return a.nama_desa.localeCompare(b.nama_desa, 'id');
  });

  const totalDesa = desaAudits.length;
  const lengkapCount = desaAudits.filter((d) => d.overallStatus === 'lengkap').length;
  const konflikCount = desaAudits.filter((d) => d.overallStatus === 'konflik').length;
  const sebagianCount = desaAudits.filter((d) => d.overallStatus === 'sebagian').length;
  const kosongCount = desaAudits.filter((d) => d.overallStatus === 'kosong').length;
  const totalSingleSlotsPossible = totalDesa * SINGLE_OCCUPANCY_JABATAN_DEFS.length;
  const totalValidSingleSlots = desaAudits.reduce((sum, d) => sum + d.validSingleCount, 0);
  const totalEmptySlots = desaAudits.reduce((sum, d) => sum + d.emptySlotCount, 0);
  const totalDuplicateCases = conflictCases.length;
  const totalExcessPersonnel = conflictCases.reduce((sum, c) => sum + c.excessCount, 0);

  const positionStats: PositionAggregateStat[] = SINGLE_OCCUPANCY_JABATAN_DEFS.map((def) => {
    const tr = positionTracker[def.key];
    return {
      key: def.key,
      label: def.label,
      shortLabel: def.shortLabel,
      validDesaCount: tr.valid,
      duplicateDesaCount: tr.duplicate,
      emptyDesaCount: tr.empty,
      totalPeople: tr.totalPeople,
      fillRatePercent: totalDesa > 0 ? Math.round(((tr.valid + tr.duplicate) / totalDesa) * 100) : 0,
    };
  });

  const multiPositionStats: MultiPositionAggregateStat[] = MULTI_OCCUPANCY_JABATAN_DEFS.map(
    (def) => {
      const tr = multiTracker[def.key];
      return {
        key: def.key,
        label: def.label,
        shortLabel: def.shortLabel,
        totalPeople: tr.totalPeople,
        desaWithCount: tr.desaWithCount,
        maxPerDesa: tr.maxPerDesa,
        avgPerDesa:
          tr.desaWithCount > 0 ? Number((tr.totalPeople / tr.desaWithCount).toFixed(1)) : 0,
      };
    }
  );

  const kecamatanSummary: KecamatanAuditSummary[] = Array.from(kecSummaryMap.values())
    .map((k) => ({
      ...k,
      compliancePercent:
        k.totalDesa > 0 ? Math.round((k.lengkapCount / k.totalDesa) * 100) : 0,
    }))
    .sort((a, b) => {
      if (b.konflikCount !== a.konflikCount) return b.konflikCount - a.konflikCount;
      if (b.duplicateCases !== a.duplicateCases) return b.duplicateCases - a.duplicateCases;
      return a.nama_kecamatan.localeCompare(b.nama_kecamatan, 'id');
    });

  const totalKadus = multiTracker.kepala_dusun.totalPeople;
  const totalStaf = multiTracker.staf_desa.totalPeople;
  const totalLainnya = multiTracker.jabatan_lainnya.totalPeople;
  const totalMultiPersonnel = totalKadus + totalStaf + totalLainnya;

  return {
    desaAudits,
    conflictCases,
    positionStats,
    multiPositionStats,
    kecamatanSummary,
    summary: {
      totalDesa,
      lengkapCount,
      konflikCount,
      sebagianCount,
      kosongCount,
      totalDuplicateCases,
      totalExcessPersonnel,
      totalEmptySlots,
      totalSingleSlotsPossible,
      totalValidSingleSlots,
      totalActivePersonnel: activeMembers.length,
      totalMultiPersonnel,
      totalKadus,
      totalStaf,
      totalLainnya,
      compliancePercent:
        totalSingleSlotsPossible > 0
          ? Math.round((totalValidSingleSlots / totalSingleSlotsPossible) * 100)
          : 0,
    },
  };
}

const escapeCsv = (value: unknown): string => {
  const str = String(value ?? '');
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

/**
 * Ekspor hasil Analisis & Verifikasi Pengisian Jabatan Aktif per Desa ke file CSV (UTF-8 BOM, siap buka di Excel).
 */
export function exportJabatanAuditToCSV(
  report: JabatanAuditReport,
  meta: {
    scopeLabel: string;
    exportedBy: string;
    verifiedMap?: Record<string, VerifiedDesaStamp>;
  }
): string {
  const lines: string[] = [];
  const now = new Date();
  const dateTag = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  lines.push(['ANALISIS & VERIFIKASI PENGISIAN JABATAN AKTIF PER DESA — PPDI KABUPATEN BANDUNG'].map(escapeCsv).join(','));
  lines.push(['Cakupan Wilayah', meta.scopeLabel, 'Diekspor Oleh', meta.exportedBy, 'Tanggal', now.toLocaleString('id-ID')].map(escapeCsv).join(','));
  lines.push(['Ketentuan Jabatan Tunggal (Maks. 1/Desa)', 'Kepala Desa, Sekretaris Desa, Kasi Pemerintahan, Kasi Pelayanan, Kasi Kesejahteraan, Kaur TU & Umum, Kaur Keuangan, Kaur Perencanaan'].map(escapeCsv).join(','));
  lines.push(['Ketentuan Multi-Personel (Boleh >1/Desa)', 'Kepala Dusun, Staf Perangkat Desa, dan Jabatan Lainnya'].map(escapeCsv).join(','));
  lines.push('');

  lines.push(['RINGKASAN EKSEKUTIF'].map(escapeCsv).join(','));
  lines.push(['Indikator', 'Nilai'].map(escapeCsv).join(','));
  lines.push(['Total Desa Dianalisis', report.summary.totalDesa].map(escapeCsv).join(','));
  lines.push(['Desa Lengkap & Valid (8/8 Jabatan Tunggal)', report.summary.lengkapCount].map(escapeCsv).join(','));
  lines.push(['Desa Konflik (Jabatan Tunggal Ganda >1 Orang)', report.summary.konflikCount].map(escapeCsv).join(','));
  lines.push(['Desa Belum Lengkap (Sebagian Terisi)', report.summary.sebagianCount].map(escapeCsv).join(','));
  lines.push(['Desa Belum Terdata (0 Jabatan Aktif)', report.summary.kosongCount].map(escapeCsv).join(','));
  lines.push(['Total Kasus Formasi Tunggal Ganda', report.summary.totalDuplicateCases].map(escapeCsv).join(','));
  lines.push(['Total Slot Formasi Tunggal Kosong', report.summary.totalEmptySlots].map(escapeCsv).join(','));
  lines.push(['Total Kepala Dusun Aktif (Multi-Personel)', report.summary.totalKadus].map(escapeCsv).join(','));
  lines.push(['Total Staf Perangkat Desa Aktif (Multi-Personel)', report.summary.totalStaf].map(escapeCsv).join(','));
  lines.push('');

  lines.push(['MATRIKS VERIFIKASI JABATAN AKTIF PER DESA'].map(escapeCsv).join(','));
  lines.push(
    [
      'No',
      'Kecamatan',
      'Desa',
      'Status Audit',
      'Verifikasi Admin',
      'Valid (dari 8)',
      'Konflik Ganda',
      'Kosong',
      ...SINGLE_OCCUPANCY_JABATAN_DEFS.map((d) => `${d.label} (Maks 1)`),
      'Kepala Dusun (Multi)',
      'Staf Perangkat Desa (Multi)',
      'Lainnya (Multi)',
      'Total Aktif',
      'Catatan Konflik',
    ]
      .map(escapeCsv)
      .join(',')
  );

  report.desaAudits.forEach((d, idx) => {
    const stamp = meta.verifiedMap?.[d.clean_id_desa];
    const isStampValid =
      Boolean(stamp) && stamp?.signatureHash === d.signatureHash && d.duplicateSlotCount === 0;
    const statusLabel =
      d.overallStatus === 'konflik'
        ? 'KONFLIK GANDA'
        : d.overallStatus === 'lengkap'
        ? 'LENGKAP & VALID'
        : d.overallStatus === 'sebagian'
        ? 'BELUM LENGKAP'
        : 'BELUM TERDATA';

    const conflictDetail = SINGLE_OCCUPANCY_JABATAN_DEFS.filter(
      (def) => d.singleSlots[def.key].status === 'duplikat'
    )
      .map(
        (def) =>
          `${def.label}: ${d.singleSlots[def.key].count} org (${d.singleSlots[def.key].members
            .map((m) => m.anggota.nama_lengkap)
            .join('; ')})`
      )
      .join(' | ');

    lines.push(
      [
        idx + 1,
        d.nama_kecamatan,
        d.nama_desa,
        statusLabel,
        isStampValid ? `Terverifikasi (${stamp?.verifiedBy})` : 'Belum Diverifikasi',
        d.validSingleCount,
        d.duplicateSlotCount,
        d.emptySlotCount,
        ...SINGLE_OCCUPANCY_JABATAN_DEFS.map((def) => {
          const slot = d.singleSlots[def.key];
          if (slot.count === 0) return '0 (Kosong)';
          if (slot.count === 1) return `1 (${slot.members[0].anggota.nama_lengkap})`;
          return `${slot.count} GANDA (${slot.members.map((m) => m.anggota.nama_lengkap).join('; ')})`;
        }),
        d.multiSlots.kepala_dusun.length,
        d.multiSlots.staf_desa.length,
        d.multiSlots.jabatan_lainnya.length,
        d.totalAktif,
        conflictDetail || '-',
      ]
        .map(escapeCsv)
        .join(',')
    );
  });

  if (report.conflictCases.length > 0) {
    lines.push('');
    lines.push(['DAFTAR RINCI KASUS KONFLIK JABATAN TUNGGAL GANDA (>1 ORANG AKTIF)'].map(escapeCsv).join(','));
    lines.push(
      ['No', 'Kecamatan', 'Desa', 'Jabatan Tunggal', 'Jumlah Aktif', 'Daftar Pejabat Aktif (Nama / NIK / No. SK)'].map(
        escapeCsv
      ).join(',')
    );
    report.conflictCases.forEach((c, idx) => {
      const detail = c.members
        .map(
          (m) =>
            `${m.anggota.nama_lengkap} (NIK: ${m.anggota.nik}, SK: ${
              m.jabatanTerkini?.no_sk_pengangkatan || '-'
            })`
        )
        .join(' | ');
      lines.push(
        [idx + 1, c.nama_kecamatan, c.nama_desa, c.jabatanLabel, c.count, detail]
          .map(escapeCsv)
          .join(',')
      );
    });
  }

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const fileName = `Verifikasi_Jabatan_Aktif_Desa_PPDI_${dateTag}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return fileName;
}

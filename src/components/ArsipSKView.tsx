import React, { useState, useMemo, useEffect, useRef } from 'react';
import { usePPDI } from '../context/PPDIContext';
import { RiwayatJabatan, AnggotaFullDetail } from '../types/ppdi';
import { formatDateIndo, safeFetchJson } from '../utils/ppdiHelpers';
import { isValidPdfFile, isPdfDataUrl } from '../utils/fileHelpers';
import {
  FileText,
  Search,
  Upload,
  Eye,
  Download,
  CheckCircle,
  X,
  FileCheck,
  FolderArchive,
  HardDrive,
  ExternalLink,
  RefreshCw,
  AlertCircle,
  History,
  Clock,
  PenTool,
  Archive,
  RotateCcw,
  Bot,
  UserCheck,
  FileSpreadsheet,
  ChevronDown,
  Printer,
  EyeOff,
  MessageSquare,
} from 'lucide-react';
import { computeRetirementDeadline } from '../utils/retirementReportExport';
import {
  exportArchivedPurnaToCSV,
  exportArchivedPurnaToExcel,
  exportArchivedPurnaToPDF,
} from '../utils/archivedPurnaExport';
import { ArsipPrintReport, ArsipPrintSections } from './ArsipPrintReport';
import { SendSekdesPurnaModal } from './SendSekdesPurnaModal';
import { PermissionGate } from './PermissionGate';
import { MemberCombobox } from './MemberCombobox';
import { SignatureCanvas } from './SignatureCanvas';

interface ArsipSKViewProps {
  onOpenDetailModal?: (member: AnggotaFullDetail) => void;
}

export const ArsipSKView: React.FC<ArsipSKViewProps> = ({ onOpenDetailModal }) => {
  const {
    fullMembers,
    riwayatList,
    kecamatanList,
    desaList,
    jabatanList,
    addRiwayatJabatan,
    hasPermission,
    currentUser,
    arsipSubTab,
    setArsipSubTab,
    archivedPurnaMembers,
    archivedPurnaMap,
    autoArchivePurnaEnabled,
    setAutoArchivePurnaEnabled,
    unarchivePurnaMember,
    runAutoArchivePurnaTugas,
    appSettings,
  } = usePPDI();

  const userKecId = currentUser?.id_kecamatan_scope || currentUser?.id_kecamatan;
  const userDesaId = currentUser?.id_desa;
  const userMemberId = currentUser?.id_anggota;
  const userRole = currentUser?.role || 'Anggota';

  const [searchQuery, setSearchQuery] = useState('');
  const [filterKec, setFilterKec] = useState(
    userRole === 'Admin_Kecamatan' && userKecId ? userKecId : 'all'
  );
  const [selectedSkDoc, setSelectedSkDoc] = useState<{
    riwayat: RiwayatJabatan;
    member?: AnggotaFullDetail;
  } | null>(null);
  const [historyModalMemberKey, setHistoryModalMemberKey] = useState<string | null>(null);
  const [archiveNotice, setArchiveNotice] = useState<string | null>(null);
  const [archiveNoticeType, setArchiveNoticeType] = useState<'success' | 'error'>('success');
  const [isPurnaExportOpen, setIsPurnaExportOpen] = useState(false);
  const [isExportingPurna, setIsExportingPurna] = useState(false);
  const [purnaExportFormat, setPurnaExportFormat] = useState<'xlsx' | 'pdf' | 'csv' | null>(null);
  const purnaExportRef = useRef<HTMLDivElement | null>(null);
  const [isArsipPrintPreview, setIsArsipPrintPreview] = useState(false);
  const [arsipPrintSections, setArsipPrintSections] = useState<ArsipPrintSections>({
    sk: true,
    purna: true,
  });
  const [sekdesWaModalOpen, setSekdesWaModalOpen] = useState(false);
  const [sekdesWaTargetDesaId, setSekdesWaTargetDesaId] = useState<string | null>(null);

  useEffect(() => {
    if (!isArsipPrintPreview) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        setIsArsipPrintPreview(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isArsipPrintPreview]);

  useEffect(() => {
    if (!isPurnaExportOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (purnaExportRef.current && !purnaExportRef.current.contains(event.target as Node)) {
        setIsPurnaExportOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        setIsPurnaExportOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPurnaExportOpen]);

  // Scoped members for upload modal
  const uploadMemberOptions = useMemo(() => {
    return fullMembers.filter((m) => {
      if (userRole === 'Admin_Kecamatan' && userKecId) {
        return m.kecamatan?.id_kecamatan === userKecId || m.desa?.id_kecamatan === userKecId;
      }
      if (userRole === 'Admin_Desa' && userDesaId) {
        return m.desa?.id_desa === userDesaId;
      }
      if (userRole === 'Anggota' && userMemberId) {
        return m.anggota.id_anggota === userMemberId;
      }
      return true;
    });
  }, [fullMembers, userRole, userKecId, userDesaId, userMemberId]);

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadMemberId, setUploadMemberId] = useState('');
  const [uploadDesaId, setUploadDesaId] = useState('');
  const [uploadJabatanId, setUploadJabatanId] = useState(jabatanList[0]?.id_jabatan || 2);
  const [uploadNoSk, setUploadNoSk] = useState('');
  const [uploadTglSk, setUploadTglSk] = useState(new Date().toISOString().split('T')[0]);
  const [uploadTmt, setUploadTmt] = useState(new Date().toISOString().split('T')[0]);
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadFileData, setUploadFileData] = useState('');
  const [uploadSignature, setUploadSignature] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  // Sync default member/desa selection when options load or modal opens
  useEffect(() => {
    if (uploadMemberOptions.length > 0 && !uploadMemberOptions.some((m) => m.anggota.id_anggota === uploadMemberId)) {
      const firstMember = uploadMemberOptions[0];
      setUploadMemberId(firstMember.anggota.id_anggota);
      if (firstMember.desa?.id_desa) {
        setUploadDesaId(firstMember.desa.id_desa);
      }
    } else if (!uploadDesaId && desaList.length > 0) {
      setUploadDesaId(desaList[0].id_desa);
    }
  }, [uploadMemberOptions, desaList, uploadMemberId, uploadDesaId]);

  // Folder server status
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [folderData, setFolderData] = useState<{
    success: boolean;
    folders: { fotoDir: string; skDir: string; ttdDir?: string };
    foto: { count: number; files: Array<{ name: string; url: string; sizeBytes: number; mtime: string }> };
    sk: { count: number; files: Array<{ name: string; url: string; sizeBytes: number; mtime: string }> };
    ttd?: { count: number; files: Array<{ name: string; url: string; sizeBytes: number; mtime: string }> };
  } | null>(null);
  const [loadingFolderData, setLoadingFolderData] = useState(false);

  const fetchFolderData = async () => {
    try {
      setLoadingFolderData(true);
      const res = await safeFetchJson('/api/uploads/list');
      if (res.ok && res.data?.success) {
        setFolderData(res.data);
      }
    } catch (err) {
      console.warn('Gagal membaca daftar uploads folder:', err);
    } finally {
      setLoadingFolderData(false);
    }
  };

  // Load server /uploads/sk inventory on mount and whenever folder modal opens
  useEffect(() => {
    fetchFolderData();
  }, []);

  useEffect(() => {
    if (showFolderModal) {
      fetchFolderData();
    }
  }, [showFolderModal]);

  const serverSkMetaMap = useMemo(() => {
    const urls = new Set<string>();
    const names = new Set<string>();
    const mtimeByUrl = new Map<string, number>();
    const mtimeByName = new Map<string, number>();
    (folderData?.sk.files || []).forEach((f) => {
      const mtimeMs = f.mtime ? new Date(f.mtime).getTime() : 0;
      urls.add(f.url);
      names.add(f.name);
      if (mtimeMs > 0) {
        mtimeByUrl.set(f.url, mtimeMs);
        mtimeByName.set(f.name, mtimeMs);
      }
    });
    return {
      urls,
      names,
      mtimeByUrl,
      mtimeByName,
      loaded: Boolean(folderData?.success),
    };
  }, [folderData]);

  // Helper: hanya menganggap SK sudah terupload jika memiliki file nyata (bukan placeholder dummy)
  const isUploadedSkFile = (fileSk?: string | null): boolean => {
    const raw = (fileSk || '').trim();
    if (!raw) return false;

    // 1. Base64 Data URL atau URL HTTP(S) eksternal
    if (raw.startsWith('data:') || /^https?:\/\//i.test(raw)) {
      return true;
    }

    // 2. Path upload lokal server (/uploads/sk/...)
    if (raw.startsWith('/uploads/')) {
      if (serverSkMetaMap.loaded) {
        return serverSkMetaMap.urls.has(raw) || serverSkMetaMap.names.has(raw.split('/').pop() || '');
      }
      return true;
    }

    // 3. Nama file polos hanya dianggap valid jika benar-benar ada secara fisik di /uploads/sk/
    if (serverSkMetaMap.loaded) {
      return serverSkMetaMap.names.has(raw) || serverSkMetaMap.urls.has(`/uploads/sk/${raw}`);
    }

    return false;
  };

  // Resolusi waktu unggah: (1) mtime file fisik server, (2) created_at DB, (3) tgl SK, (4) TMT
  const resolveUploadTimestampInfo = (
    rw: RiwayatJabatan
  ): { uploadTs: number; hasExactTime: boolean } => {
    const raw = (rw.file_sk || '').trim();
    const fileName = raw.split('/').pop() || '';
    const diskMtime =
      serverSkMetaMap.mtimeByUrl.get(raw) ?? serverSkMetaMap.mtimeByName.get(fileName);
    if (typeof diskMtime === 'number' && diskMtime > 0) {
      return { uploadTs: diskMtime, hasExactTime: true };
    }

    if (rw.created_at) {
      const createdMs = new Date(rw.created_at).getTime();
      if (!Number.isNaN(createdMs) && createdMs > 0) {
        return { uploadTs: createdMs, hasExactTime: true };
      }
    }

    const tglSkMs = rw.tgl_sk_pengangkatan ? new Date(rw.tgl_sk_pengangkatan).getTime() : 0;
    if (!Number.isNaN(tglSkMs) && tglSkMs > 0) {
      return { uploadTs: tglSkMs, hasExactTime: false };
    }

    const tmtMs = rw.tmt_jabatan ? new Date(rw.tmt_jabatan).getTime() : 0;
    return { uploadTs: Number.isNaN(tmtMs) ? 0 : tmtMs, hasExactTime: false };
  };

  const formatUploadTimestampLabel = (
    uploadTs: number,
    hasExactTime: boolean,
    rw: RiwayatJabatan
  ): string => {
    if (uploadTs > 0 && hasExactTime) {
      return (
        new Date(uploadTs).toLocaleString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }) + ' WIB'
      );
    }
    if (rw.tgl_sk_pengangkatan) {
      return `Tgl SK ${formatDateIndo(rw.tgl_sk_pengangkatan)}`;
    }
    if (rw.tmt_jabatan) {
      return `TMT ${formatDateIndo(rw.tmt_jabatan)}`;
    }
    return 'Waktu unggah tidak tercatat';
  };

  // Combined documents list — menampilkan file SK terbaru di tabel utama & menyimpan seluruh riwayat versi per anggota
  const skDocuments = useMemo(() => {
    const uploadedEntries = riwayatList
      .map((rw, idx) => {
        const { uploadTs, hasExactTime } = resolveUploadTimestampInfo(rw);
        return { rw, idx, uploadTs, hasExactTime };
      })
      .filter(({ rw }) => isUploadedSkFile(rw.file_sk))
      .sort((a, b) => {
        if (b.uploadTs !== a.uploadTs) return b.uploadTs - a.uploadTs;
        return a.idx - b.idx;
      });

    const versionsByMember = new Map<
      string,
      Array<{
        riwayat: RiwayatJabatan;
        uploadTs: number;
        hasExactTime: boolean;
        fileLabel: string;
        desa: (typeof desaList)[number] | undefined;
        kecamatan: (typeof kecamatanList)[number] | undefined;
        jabatan: (typeof jabatanList)[number] | undefined;
      }>
    >();

    for (const { rw, uploadTs, hasExactTime } of uploadedEntries) {
      const memberKey = String(rw.id_anggota || rw.id_riwayat);
      const desa = desaList.find((d) => d.id_desa === rw.id_desa);
      const kec = desa ? kecamatanList.find((k) => k.id_kecamatan === desa.id_kecamatan) : undefined;
      const jabatan = jabatanList.find((j) => j.id_jabatan === rw.id_jabatan);
      const fileLabel = rw.file_sk?.startsWith('data:')
        ? 'Dokumen SK Terunggah (Data Lokal)'
        : rw.file_sk?.split('/').pop() || '-';

      const entry = {
        riwayat: rw,
        uploadTs,
        hasExactTime,
        fileLabel,
        desa,
        kecamatan: kec,
        jabatan,
      };

      const existing = versionsByMember.get(memberKey);
      if (existing) {
        existing.push(entry);
      } else {
        versionsByMember.set(memberKey, [entry]);
      }
    }

    return Array.from(versionsByMember.entries()).map(([memberKey, versions]) => {
      const latest = versions[0];
      const member = fullMembers.find((m) => m.anggota.id_anggota === latest.riwayat.id_anggota);

      return {
        memberKey,
        riwayat: latest.riwayat,
        uploadTs: latest.uploadTs,
        hasExactTime: latest.hasExactTime,
        member,
        desa: latest.desa,
        kecamatan: latest.kecamatan,
        jabatan: latest.jabatan,
        versions,
      };
    });
  }, [riwayatList, fullMembers, desaList, kecamatanList, jabatanList, serverSkMetaMap]);

  const historyModalDoc = useMemo(
    () => skDocuments.find((d) => d.memberKey === historyModalMemberKey) || null,
    [skDocuments, historyModalMemberKey]
  );

  // Scope documents by role before search/kecamatan UI filters (for accurate empty state & counts)
  const scopedUploadedDocs = useMemo(() => {
    return skDocuments.filter((doc) => {
      if (userRole === 'Admin_Kecamatan' && userKecId) {
        return doc.kecamatan?.id_kecamatan === userKecId || doc.desa?.id_kecamatan === userKecId;
      }
      if (userRole === 'Admin_Desa' && userDesaId) {
        return doc.desa?.id_desa === userDesaId || doc.riwayat.id_desa === userDesaId;
      }
      if (userRole === 'Anggota' && userMemberId) {
        return doc.riwayat.id_anggota === userMemberId || doc.member?.anggota.id_anggota === userMemberId;
      }
      return true;
    });
  }, [skDocuments, userRole, userKecId, userDesaId, userMemberId]);

  const filteredDocs = useMemo(() => {
    return scopedUploadedDocs.filter((doc) => {
      if (
        userRole !== 'Admin_Kecamatan' &&
        userRole !== 'Admin_Desa' &&
        userRole !== 'Anggota' &&
        filterKec !== 'all'
      ) {
        if (doc.kecamatan?.id_kecamatan !== filterKec) {
          return false;
        }
      }

      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const matchName = doc.member?.anggota.nama_lengkap.toLowerCase().includes(q);
        const matchDesa = doc.desa?.nama_desa.toLowerCase().includes(q);
        const matchVersions = doc.versions.some(
          (v) =>
            v.riwayat.no_sk_pengangkatan.toLowerCase().includes(q) ||
            (v.riwayat.file_sk || '').toLowerCase().includes(q)
        );
        if (!matchName && !matchDesa && !matchVersions) return false;
      }
      return true;
    });
  }, [scopedUploadedDocs, filterKec, searchQuery, userRole]);

  // Filter daftar Anggota Purna Tugas yang sudah diarsipkan berdasarkan Kecamatan & kata kunci pencarian
  const filteredArchivedPurna = useMemo(() => {
    const cleanId = (id?: string | null) => (id ? String(id).replace(/\./g, '').trim() : '');
    return archivedPurnaMembers.filter((m) => {
      if (
        userRole !== 'Admin_Kecamatan' &&
        userRole !== 'Admin_Desa' &&
        userRole !== 'Anggota' &&
        filterKec !== 'all'
      ) {
        const mKec = cleanId(m.kecamatan?.id_kecamatan || m.desa?.id_kecamatan);
        if (mKec !== cleanId(filterKec)) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = m.anggota.nama_lengkap.toLowerCase().includes(q);
        const matchNik = m.anggota.nik.toLowerCase().includes(q);
        const matchDesa = (m.desa?.nama_desa || '').toLowerCase().includes(q);
        const matchKec = (m.kecamatan?.nama_kecamatan || '').toLowerCase().includes(q);
        const matchJab = (m.jabatanRef?.nama_jabatan || '').toLowerCase().includes(q);
        if (!matchName && !matchNik && !matchDesa && !matchKec && !matchJab) return false;
      }
      return true;
    });
  }, [archivedPurnaMembers, filterKec, searchQuery, userRole]);

  const handleSyncAutoArchive = async () => {
    const count = await runAutoArchivePurnaTugas();
    setArchiveNoticeType('success');
    setArchiveNotice(
      count > 0
        ? `Berhasil mengarsipkan ${count} anggota purna tugas baru ke modul Arsip.`
        : 'Semua anggota yang telah memasuki masa purna tugas sudah tersinkronisasi di Arsip.'
    );
  };

  const handleDownloadArchivedPurna = async (format: 'xlsx' | 'pdf' | 'csv') => {
    if (filteredArchivedPurna.length === 0 || isExportingPurna) return;
    setIsPurnaExportOpen(false);
    setIsExportingPurna(true);
    setPurnaExportFormat(format);

    const cleanId = (id?: string | null) => (id ? String(id).replace(/\./g, '').trim() : '');
    let scopeLabel = 'Semua Kecamatan';
    if (userRole === 'Admin_Desa' && userDesaId) {
      const desaObj = desaList.find((d) => cleanId(d.id_desa) === cleanId(userDesaId));
      scopeLabel = desaObj ? `Desa ${desaObj.nama_desa}` : 'Desa Binaan';
    } else if (userRole === 'Admin_Kecamatan' && userKecId) {
      const kecObj = kecamatanList.find((k) => cleanId(k.id_kecamatan) === cleanId(userKecId));
      scopeLabel = kecObj ? `Kec. ${kecObj.nama_kecamatan}` : 'Kecamatan Binaan';
    } else if (filterKec !== 'all') {
      const kecObj = kecamatanList.find((k) => cleanId(k.id_kecamatan) === cleanId(filterKec));
      scopeLabel = kecObj ? `Kec. ${kecObj.nama_kecamatan}` : `Kecamatan ${filterKec}`;
    }

    const filterParts = [scopeLabel];
    if (searchQuery.trim()) {
      filterParts.push(`Pencarian: "${searchQuery.trim()}"`);
    }

    const exportParams = {
      members: filteredArchivedPurna,
      archivedPurnaMap,
      filterLabel: filterParts.join(' • '),
      exportedBy: currentUser?.nama || 'Administrator PPDI',
    };

    try {
      let filename = '';
      if (format === 'xlsx') {
        filename = await exportArchivedPurnaToExcel(exportParams);
      } else if (format === 'pdf') {
        filename = exportArchivedPurnaToPDF(exportParams);
      } else {
        filename = exportArchivedPurnaToCSV(exportParams);
      }
      setArchiveNoticeType('success');
      setArchiveNotice(
        `Berhasil mengunduh ${filteredArchivedPurna.length} data arsip anggota purna tugas (${filename}).`
      );
    } catch (err) {
      console.error('Gagal mengunduh arsip anggota purna tugas:', err);
      setArchiveNoticeType('error');
      setArchiveNotice('Gagal mengunduh data arsip anggota purna tugas. Silakan coba kembali.');
    } finally {
      setIsExportingPurna(false);
      setPurnaExportFormat(null);
    }
  };

  const activeArchiveFilterLabel = useMemo(() => {
    const cleanId = (id?: string | null) => (id ? String(id).replace(/\./g, '').trim() : '');
    let scopeLabel = 'Semua Kecamatan';
    if (userRole === 'Admin_Desa' && userDesaId) {
      const desaObj = desaList.find((d) => cleanId(d.id_desa) === cleanId(userDesaId));
      scopeLabel = desaObj ? `Desa ${desaObj.nama_desa}` : 'Desa Binaan';
    } else if (userRole === 'Admin_Kecamatan' && userKecId) {
      const kecObj = kecamatanList.find((k) => cleanId(k.id_kecamatan) === cleanId(userKecId));
      scopeLabel = kecObj ? `Kec. ${kecObj.nama_kecamatan}` : 'Kecamatan Binaan';
    } else if (filterKec !== 'all') {
      const kecObj = kecamatanList.find((k) => cleanId(k.id_kecamatan) === cleanId(filterKec));
      scopeLabel = kecObj ? `Kec. ${kecObj.nama_kecamatan}` : `Kecamatan ${filterKec}`;
    }

    const filterParts = [scopeLabel];
    if (searchQuery.trim()) {
      filterParts.push(`Pencarian: "${searchQuery.trim()}"`);
    }
    return filterParts.join(' • ');
  }, [userRole, userDesaId, userKecId, filterKec, searchQuery, desaList, kecamatanList]);

  const handleTriggerArsipPrint = () => {
    const prevTitle = document.title;
    const now = new Date();
    const dateTag = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    document.title = `Laporan_Arsip_SK_dan_Purna_Tugas_PPDI_${dateTag}`;

    let restored = false;
    const restoreTitle = () => {
      if (restored) return;
      restored = true;
      document.title = prevTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.print();
    window.setTimeout(restoreTitle, 1500);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError('');

    if (!uploadNoSk.trim()) {
      setUploadError('Nomor Surat Keputusan (SK) wajib diisi.');
      return;
    }
    if (!uploadFileData || !uploadFileName) {
      setUploadError('Silakan pilih berkas SK berformat PDF (.pdf) terlebih dahulu.');
      return;
    }
    if (!uploadFileName.toLowerCase().endsWith('.pdf') || !isPdfDataUrl(uploadFileData)) {
      setUploadError('Hanya berkas berformat PDF (.pdf) yang diperbolehkan untuk dokumen SK.');
      return;
    }

    let targetFileUrl = '';
    let targetSignatureUrl = '';

    try {
      setIsUploading(true);
      const selectedMember = uploadMemberOptions.find((m) => m.anggota.id_anggota === uploadMemberId);
      const res = await safeFetchJson('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'sk',
          fileName: uploadFileName,
          fileData: uploadFileData,
          nik: selectedMember?.anggota.nik,
        }),
      });
      const json = res.data;
      if (res.ok && json?.success && json.url) {
        targetFileUrl = json.url;
      } else if (res.status >= 400 && res.status < 500) {
        setUploadError(json?.message || 'Hanya berkas berformat PDF (.pdf) yang diperbolehkan untuk dokumen SK.');
        setIsUploading(false);
        return;
      } else {
        // Fallback offline jika server tidak terjangkau
        targetFileUrl = uploadFileData;
      }

      if (uploadSignature) {
        try {
          const sigRes = await safeFetchJson('/api/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'ttd',
              fileName: `ttd_sk_${selectedMember?.anggota.nik || 'anggota'}.png`,
              fileData: uploadSignature,
              nik: selectedMember?.anggota.nik,
            }),
          });
          if (sigRes.ok && sigRes.data?.success && sigRes.data.url) {
            targetSignatureUrl = sigRes.data.url;
          } else {
            targetSignatureUrl = uploadSignature;
          }
        } catch {
          targetSignatureUrl = uploadSignature;
        }
      }
    } catch (err) {
      console.warn('Gagal upload fisik ke server, simpan data URL lokal:', err);
      targetFileUrl = uploadFileData;
      if (uploadSignature) {
        targetSignatureUrl = uploadSignature;
      }
    }

    try {
      await addRiwayatJabatan({
        id_anggota: uploadMemberId,
        id_desa: uploadDesaId,
        id_jabatan: Number(uploadJabatanId),
        no_sk_pengangkatan: uploadNoSk.trim(),
        tgl_sk_pengangkatan: uploadTglSk,
        tmt_jabatan: uploadTmt,
        status_aktif: 'Aktif',
        file_sk: targetFileUrl,
        tanda_tangan: targetSignatureUrl || undefined,
        keterangan: 'Arsip Surat Keputusan digital terunggah',
      });

      await fetchFolderData();
      setShowUploadModal(false);
      setUploadNoSk('');
      setUploadFileName('');
      setUploadFileData('');
      setUploadSignature('');
      setUploadError('');
    } catch (err: any) {
      setUploadError(err?.message || 'Gagal menyimpan data SK ke database.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className={`arsip-print-root ${isArsipPrintPreview ? 'arsip-print-preview-mode' : ''}`}>
      {/* Sticky Print Preview Control Bar (hanya tampil saat mode Print Preview aktif, disembunyikan saat cetak) */}
      {isArsipPrintPreview && (
        <div className="no-print sticky top-2 z-30 max-w-[297mm] mx-auto bg-[#064E3B] text-white rounded-xl shadow-lg border border-emerald-800 overflow-hidden">
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-300 text-neutral-950 flex items-center justify-center shrink-0">
                <Eye className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-bold leading-tight">
                  Mode Print Preview Laporan Arsip (A4 Lanskap)
                </div>
                <div className="text-[11px] text-emerald-100/90">
                  Menampilkan rekapitulasi berkas SK ({filteredDocs.length}) dan anggota purna tugas ({filteredArchivedPurna.length}) siap cetak/PDF.
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!arsipPrintSections.sk && !arsipPrintSections.purna}
                onClick={handleTriggerArsipPrint}
                className="px-3.5 py-1.5 rounded-lg bg-amber-300 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed text-neutral-950 text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak / Simpan PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setIsArsipPrintPreview(false)}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>Tutup Print Preview</span>
              </button>
            </div>
          </div>

          <div className="bg-white text-neutral-800 px-4 py-2 border-t border-emerald-800/20 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                Bagian Laporan:
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-[11px] font-medium">
                <input
                  type="checkbox"
                  checked={arsipPrintSections.sk}
                  onChange={() =>
                    setArsipPrintSections((prev) => ({ ...prev, sk: !prev.sk }))
                  }
                  className="w-3.5 h-3.5 accent-[#064E3B] rounded cursor-pointer"
                />
                <span>Rekapitulasi Arsip SK ({filteredDocs.length})</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-[11px] font-medium">
                <input
                  type="checkbox"
                  checked={arsipPrintSections.purna}
                  onChange={() =>
                    setArsipPrintSections((prev) => ({ ...prev, purna: !prev.purna }))
                  }
                  className="w-3.5 h-3.5 accent-[#064E3B] rounded cursor-pointer"
                />
                <span>Rekapitulasi Anggota Purna Tugas ({filteredArchivedPurna.length})</span>
              </label>
            </div>
            <span className="text-[10px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
              Tekan ESC untuk kembali
            </span>
          </div>
        </div>
      )}

      {/* Tampilan Layar Interaktif (Disembunyikan saat Print / Preview) */}
      <div className="no-print arsip-screen-content space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-neutral-200 gap-3">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 tracking-tight">
            e-Arsip Berkas SK &amp; Anggota Purna Tugas
          </h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            Penyimpanan digital SK Pengangkatan serta arsip otomatis perangkat desa yang telah memasuki masa purna tugas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Cetak Laporan Arsip (Print-friendly PDF) */}
          <button
            type="button"
            onClick={handleTriggerArsipPrint}
            title="Cetak laporan rekapitulasi arsip SK dan anggota purna tugas ke PDF (A4 Lanskap)"
            className="px-3 py-1.5 text-xs font-bold text-neutral-950 bg-amber-300 hover:bg-amber-400 border border-amber-400 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Laporan Arsip</span>
          </button>

          <button
            type="button"
            aria-pressed={isArsipPrintPreview}
            onClick={() => setIsArsipPrintPreview((prev) => !prev)}
            title="Lihat pratinjau format cetak laporan arsip sebelum mencetak"
            className="px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white hover:bg-neutral-50 border border-neutral-300 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
          >
            <Eye className="w-4 h-4 text-[#064E3B]" />
            <span>Pratinjau Cetak</span>
          </button>

          {/* Server Folder Inspector Button */}
          <button
            onClick={() => setShowFolderModal(true)}
            className="px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs"
            title="Periksa folder upload foto dan SK fisik di server"
          >
            <FolderArchive className="w-4 h-4 text-emerald-700" />
            <span>Folder Server (/uploads)</span>
          </button>

          <PermissionGate module="arsip" action="create">
            <button
              onClick={() => setShowUploadModal(true)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#043d2e] rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <Upload className="w-4 h-4" />
              <span>Upload SK Baru</span>
            </button>
          </PermissionGate>
        </div>
      </div>

      {/* Sub-Tab Switcher: Arsip Berkas SK vs Arsip Anggota Purna Tugas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 bg-neutral-100 rounded-xl border border-neutral-200 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setArsipSubTab('sk')}
            className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer inline-flex items-center gap-2 ${
              arsipSubTab === 'sk'
                ? 'bg-white text-emerald-950 shadow-2xs'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-[#064E3B]" />
            <span>Arsip Berkas SK</span>
            <span className="px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-700 font-mono text-[10px] font-bold">
              {scopedUploadedDocs.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setArsipSubTab('purna')}
            className={`px-3.5 py-1.5 rounded-lg transition-all cursor-pointer inline-flex items-center gap-2 ${
              arsipSubTab === 'purna'
                ? 'bg-white text-emerald-950 shadow-2xs'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            <Archive className="w-3.5 h-3.5 text-amber-700" />
            <span>Arsip Anggota Purna Tugas</span>
            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-mono text-[10px] font-bold">
              {archivedPurnaMembers.length}
            </span>
          </button>
        </div>

        {arsipSubTab === 'purna' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-neutral-200 text-neutral-700 font-semibold cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoArchivePurnaEnabled}
                onChange={(e) => setAutoArchivePurnaEnabled(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#064E3B] rounded cursor-pointer"
              />
              <Bot className="w-3.5 h-3.5 text-[#064E3B]" />
              <span>Pengarsipan Otomatis Purna Tugas</span>
            </label>
            <button
              type="button"
              onClick={handleSyncAutoArchive}
              className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sinkronkan Arsip</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSekdesWaTargetDesaId(null);
                setSekdesWaModalOpen(true);
              }}
              title="Kirim rekap masa jabatan perangkat desa (Purna Tugas & Arsip) ke WhatsApp Sekretaris Desa"
              className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-[#064E3B] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
            >
              <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
              <span>WA ke Sekdes</span>
            </button>
            <div className="relative" ref={purnaExportRef}>
              <button
                type="button"
                disabled={filteredArchivedPurna.length === 0 || isExportingPurna}
                onClick={() => setIsPurnaExportOpen((prev) => !prev)}
                aria-expanded={isPurnaExportOpen}
                aria-haspopup="menu"
                title={
                  filteredArchivedPurna.length === 0
                    ? 'Tidak ada data arsip purna tugas untuk diunduh'
                    : 'Unduh data arsip anggota purna tugas sesuai filter aktif'
                }
                className="px-3 py-1.5 rounded-lg bg-[#064E3B] hover:bg-[#053D2E] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
              >
                {isExportingPurna ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>
                  {isExportingPurna
                    ? `Menyiapkan ${purnaExportFormat?.toUpperCase() || 'File'}...`
                    : 'Download Data'}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${isPurnaExportOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {isPurnaExportOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-60 rounded-xl bg-white border border-neutral-200 shadow-lg py-1.5 z-30"
                >
                  <div className="px-3 py-1.5 border-b border-neutral-100 text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
                    Unduh {filteredArchivedPurna.length} Data Arsip
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleDownloadArchivedPurna('xlsx')}
                    className="w-full px-3 py-2 text-left text-xs text-neutral-800 hover:bg-emerald-50 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
                    <div>
                      <div className="font-semibold text-neutral-900">Excel (.xlsx)</div>
                      <div className="text-[10px] text-neutral-500">Lengkap 17 kolom &amp; siap olah</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleDownloadArchivedPurna('pdf')}
                    className="w-full px-3 py-2 text-left text-xs text-neutral-800 hover:bg-emerald-50 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <FileText className="w-4 h-4 text-red-600 shrink-0" />
                    <div>
                      <div className="font-semibold text-neutral-900">PDF (.pdf)</div>
                      <div className="text-[10px] text-neutral-500">Format A4 lanskap siap cetak</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleDownloadArchivedPurna('csv')}
                    className="w-full px-3 py-2 text-left text-xs text-neutral-800 hover:bg-emerald-50 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <Download className="w-4 h-4 text-amber-700 shrink-0" />
                    <div>
                      <div className="font-semibold text-neutral-900">CSV (.csv)</div>
                      <div className="text-[10px] text-neutral-500">Ringan &amp; kompatibel spreadsheet</div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {archiveNotice && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            archiveNoticeType === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          <span className="font-medium">{archiveNotice}</span>
          <button
            type="button"
            onClick={() => setArchiveNotice(null)}
            className="text-xs font-bold underline cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Filter and Search */}
      <div className="bg-white p-3 rounded-xl border border-neutral-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={
              arsipSubTab === 'purna'
                ? 'Cari Nama, NIK, Jabatan, Desa, atau Kecamatan anggota purna tugas...'
                : 'Cari Nomor SK, Nama Perangkat Desa, Desa, atau File...'
            }
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-900 focus:outline-hidden focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          {arsipSubTab === 'sk' ? (
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold text-[11px]"
              title="Hanya menampilkan file SK yang diupload terakhir untuk masing-masing perangkat desa"
            >
              <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>SK Terakhir Diunggah: {filteredDocs.length} berkas</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-900 font-semibold text-[11px]">
              <Archive className="w-3.5 h-3.5 text-amber-700" />
              <span>Diarsipkan: {filteredArchivedPurna.length} anggota purna tugas</span>
            </span>
          )}

          <div className="flex items-center gap-2">
            <label className="text-neutral-500 font-medium whitespace-nowrap">Filter Kecamatan:</label>
            <select
              aria-label="Filter Kecamatan untuk e-Arsip"
              value={filterKec}
              disabled={userRole === 'Admin_Kecamatan' || userRole === 'Admin_Desa' || userRole === 'Anggota'}
              onChange={(e) => setFilterKec(e.target.value)}
              className="bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 focus:outline-hidden disabled:opacity-75 disabled:bg-neutral-100"
            >
              <option value="all">Semua Kecamatan ({kecamatanList.length})</option>
              {kecamatanList.map((k) => (
                <option key={k.id_kecamatan} value={k.id_kecamatan}>
                  Kec. {k.nama_kecamatan}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Arsip Anggota Purna Tugas View */}
      {arsipSubTab === 'purna' && (
        <div className="space-y-3">
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#064E3B] shrink-0" />
              <span>
                Anggota pada daftar ini telah memasuki masa purna tugas (usia ≥ 60 tahun atau berstatus Purna Tugas), sehingga{' '}
                <strong>otomatis diarsipkan</strong> dan <strong>tidak lagi muncul di notifikasi peringatan harian</strong>.
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold">
                    <th className="py-3 px-4">Nama Perangkat &amp; NIK</th>
                    <th className="py-3 px-4">Jabatan Terakhir &amp; Wilayah</th>
                    <th className="py-3 px-4">Tgl Lahir &amp; Purna Tugas</th>
                    <th className="py-3 px-4">Usia</th>
                    <th className="py-3 px-4 text-center">Status &amp; Pengarsipan</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 text-neutral-800">
                  {filteredArchivedPurna.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 px-4 text-center text-neutral-500">
                        <div className="space-y-1.5 max-w-md mx-auto">
                          <Archive className="w-8 h-8 text-neutral-300 mx-auto" />
                          <div className="font-semibold text-neutral-700">
                            {archivedPurnaMembers.length === 0
                              ? 'Belum ada anggota purna tugas di arsip'
                              : 'Tidak ada data arsip purna tugas yang cocok dengan pencarian'}
                          </div>
                          <p className="text-[11px] text-neutral-400">
                            Perangkat desa yang genap berusia 60 tahun akan otomatis dipindahkan ke halaman ini saat pengarsipan otomatis aktif.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredArchivedPurna.map((m) => {
                      const id = String(m.anggota.id_anggota);
                      const rec = archivedPurnaMap[id];
                      const { tanggalPurnaTugas } = computeRetirementDeadline(m.anggota.tanggal_lahir);
                      const archivedDateLabel = rec?.archived_at
                        ? new Date(rec.archived_at).toLocaleDateString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })
                        : 'Otomatis (Status Purna)';

                      return (
                        <tr key={id} className="hover:bg-neutral-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <div
                              onClick={() => onOpenDetailModal?.(m)}
                              className={`font-semibold text-neutral-900 uppercase tracking-tight ${
                                onOpenDetailModal ? 'hover:text-emerald-800 cursor-pointer' : ''
                              }`}
                            >
                              {m.anggota.nama_lengkap.toUpperCase()}
                            </div>
                            <div className="text-[11px] font-mono text-neutral-500">
                              NIK: {m.anggota.nik}
                            </div>
                            {m.keanggotaan?.no_kta && (
                              <div className="text-[10px] font-mono text-neutral-400">
                                KTA: {m.keanggotaan.no_kta} ({m.keanggotaan.status_kta})
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4">
                            <div className="font-medium text-neutral-900">
                              {m.jabatanRef?.nama_jabatan || 'Perangkat Desa'}
                            </div>
                            <div className="text-[11px] text-neutral-500">
                              Desa {m.desa?.nama_desa || '-'}, Kec. {m.kecamatan?.nama_kecamatan || '-'}
                            </div>
                          </td>

                          <td className="py-3 px-4 tabular-nums">
                            <div>Lahir: {formatDateIndo(m.anggota.tanggal_lahir)}</div>
                            <div className="text-[10px] font-mono text-neutral-500">
                              Purna: {formatDateIndo(rec?.tanggal_purna_tugas || tanggalPurnaTugas)}
                            </div>
                          </td>

                          <td className="py-3 px-4 font-bold tabular-nums text-neutral-900">
                            {m.usia} Tahun
                          </td>

                          <td className="py-3 px-4 text-center space-y-1">
                            <div>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-neutral-100 border border-neutral-200 text-neutral-700 font-semibold text-[10px]">
                                <Archive className="w-3 h-3 text-neutral-500" />
                                <span>{rec?.mode === 'manual' ? 'Arsip Manual' : 'Arsip Otomatis'}</span>
                              </span>
                            </div>
                            <div className="text-[10px] font-mono text-neutral-500">
                              {archivedDateLabel}
                            </div>
                          </td>

                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {userRole !== 'Anggota' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSekdesWaTargetDesaId(
                                      m.desa?.id_desa || m.jabatanTerkini?.id_desa || null
                                    );
                                    setSekdesWaModalOpen(true);
                                  }}
                                  title={`Kirim rekap masa jabatan perangkat Desa ${m.desa?.nama_desa || ''} (Purna Tugas & Arsip) ke Sekretaris Desa`}
                                  className="px-2.5 py-1 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <MessageSquare className="w-3 h-3 text-emerald-700" />
                                  <span>WA Sekdes</span>
                                </button>
                              )}
                              {onOpenDetailModal && (
                                <button
                                  type="button"
                                  onClick={() => onOpenDetailModal(m)}
                                  className="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Detail</span>
                                </button>
                              )}
                              {userRole !== 'Anggota' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    unarchivePurnaMember(id);
                                    setArchiveNoticeType('success');
                                    setArchiveNotice(
                                      `${m.anggota.nama_lengkap} dikembalikan dari Arsip Purna Tugas ke daftar pemantauan.`
                                    );
                                  }}
                                  title="Kembalikan dari Arsip ke daftar pemantauan Purna Tugas"
                                  className="px-2.5 py-1 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Pulihkan</span>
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
        </div>
      )}

      {/* Documents Table (Tab: Arsip Berkas SK) */}
      {arsipSubTab === 'sk' && (
      <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold">
                <th className="py-3 px-4">Nomor SK Pengangkatan</th>
                <th className="py-3 px-4">Nama Perangkat Desa</th>
                <th className="py-3 px-4">Jabatan Formasi</th>
                <th className="py-3 px-4">Wilayah Kerja</th>
                <th className="py-3 px-4">Tanggal SK & TMT</th>
                <th className="py-3 px-4 text-center">Status SK</th>
                <th className="py-3 px-4 text-right">Aksi Pratinjau</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 text-neutral-800">
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center text-neutral-500">
                    {scopedUploadedDocs.length === 0 ? (
                      <div className="space-y-1.5 max-w-md mx-auto">
                        <FileText className="w-8 h-8 text-neutral-300 mx-auto" />
                        <div className="font-semibold text-neutral-700">
                          Belum ada berkas SK yang sudah diunggah
                        </div>
                        <p className="text-[11px] text-neutral-400">
                          Halaman e-Arsip hanya menampilkan SK yang dokumen PDF-nya sudah benar-benar diunggah. Gunakan tombol <strong>Upload SK Baru</strong> atau unggah SK pada formulir data anggota.
                        </p>
                      </div>
                    ) : (
                      <span>Tidak ada berkas SK terunggah yang cocok dengan filter atau kata kunci pencarian.</span>
                    )}
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => {
                  const fileLabel = doc.riwayat.file_sk?.startsWith('data:')
                    ? 'Dokumen SK Terunggah (Data Lokal)'
                    : doc.riwayat.file_sk?.split('/').pop() || '-';
                  return (
                  <tr key={doc.riwayat.id_riwayat} className="hover:bg-neutral-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-neutral-900">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>{doc.riwayat.no_sk_pengangkatan}</span>
                        {doc.versions.length > 1 && (
                          <span
                            className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 font-mono text-[10px] font-bold tabular-nums"
                            title={`${doc.versions.length} versi berkas SK tersimpan`}
                          >
                            v{doc.versions.length}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-emerald-700 font-sans mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-emerald-50 border border-emerald-200 font-semibold">
                          <CheckCircle className="w-2.5 h-2.5" />
                          Terunggah
                        </span>
                        <span className="text-neutral-500 font-mono truncate max-w-[200px]" title={doc.riwayat.file_sk}>
                          {fileLabel}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4 font-semibold text-neutral-900 uppercase tracking-tight">
                      {doc.member?.anggota.nama_lengkap ? doc.member.anggota.nama_lengkap.toUpperCase() : '-'}
                      <div className="text-[11px] font-mono font-normal text-neutral-500">
                        NIK: {doc.member?.anggota.nik}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-medium text-neutral-900">{doc.jabatan?.nama_jabatan}</div>
                      <div className="text-[11px] text-neutral-500">
                        Kategori: {doc.jabatan?.kategori_jabatan}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div>Desa {doc.desa?.nama_desa}</div>
                      <div className="text-[11px] text-neutral-500">
                        Kec. {doc.kecamatan?.nama_kecamatan}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div>SK: {formatDateIndo(doc.riwayat.tgl_sk_pengangkatan)}</div>
                      <div className="text-[11px] text-neutral-500">
                        TMT: {formatDateIndo(doc.riwayat.tmt_jabatan)}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-sm font-semibold text-[10px] ${
                          doc.riwayat.status_aktif === 'Aktif'
                            ? 'bg-emerald-50 text-emerald-800'
                            : doc.riwayat.status_aktif === 'Purna Tugas'
                            ? 'bg-neutral-100 text-neutral-600'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {doc.riwayat.status_aktif}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setHistoryModalMemberKey(doc.memberKey)}
                          className="px-2.5 py-1 text-xs font-medium text-neutral-700 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                          title={`Riwayat Versi Upload SK (${doc.versions.length} versi)`}
                        >
                          <History className="w-3.5 h-3.5 text-neutral-600" />
                          <span>History</span>
                          <span className="text-[10px] font-mono font-semibold text-neutral-500 tabular-nums">
                            ({doc.versions.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedSkDoc({ riwayat: doc.riwayat, member: doc.member })}
                          className="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Buka Berkas</span>
                        </button>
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
      )}

      {/* Version History Modal */}
      {historyModalDoc && (
        <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col my-4 border border-neutral-200 text-xs">
            <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50 rounded-t-xl">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <History className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-neutral-900 text-sm truncate">
                    Riwayat Versi Berkas SK
                  </h3>
                  <div className="text-[11px] text-neutral-600 truncate">
                    <span className="font-semibold uppercase text-neutral-800">
                      {historyModalDoc.member?.anggota.nama_lengkap || '-'}
                    </span>{' '}
                    · Desa {historyModalDoc.desa?.nama_desa || '-'}, Kec.{' '}
                    {historyModalDoc.kecamatan?.nama_kecamatan || '-'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalMemberKey(null)}
                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg cursor-pointer shrink-0"
                aria-label="Tutup Riwayat Versi"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 py-2.5 bg-emerald-50/60 border-b border-emerald-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-900">
              <span>
                Total <strong className="tabular-nums">{historyModalDoc.versions.length}</strong> versi berkas SK tersimpan di arsip
              </span>
              <span className="text-neutral-500 font-mono text-[10px]">
                Diurutkan dari unggahan paling baru
              </span>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 flex-1 bg-neutral-50/40">
              {historyModalDoc.versions.map((ver, idx) => {
                const versionNumber = historyModalDoc.versions.length - idx;
                const isLatest = idx === 0;
                const rawSk = (ver.riwayat.file_sk || '').trim();
                const resolvedUrl =
                  rawSk.startsWith('/') || rawSk.startsWith('http') || rawSk.startsWith('data:')
                    ? rawSk
                    : `/uploads/sk/${rawSk}`;
                const tsLabel = formatUploadTimestampLabel(ver.uploadTs, ver.hasExactTime, ver.riwayat);

                return (
                  <div
                    key={ver.riwayat.id_riwayat || `${versionNumber}-${rawSk}`}
                    className={`p-3.5 rounded-xl border transition-colors ${
                      isLatest
                        ? 'bg-white border-emerald-300 shadow-2xs'
                        : 'bg-white border-neutral-200'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-neutral-900 text-white font-mono text-[10px] font-bold tabular-nums">
                            Versi #{versionNumber}
                          </span>
                          {isLatest ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold">
                              <CheckCircle className="w-3 h-3 text-emerald-600" />
                              Terbaru (Aktif Ditampilkan)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-neutral-100 border border-neutral-200 text-neutral-600 text-[10px] font-medium">
                              Versi Sebelumnya
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-neutral-600">
                            <Clock className="w-3 h-3 text-neutral-400 shrink-0" />
                            <span>{tsLabel}</span>
                          </span>
                        </div>

                        <div className="font-mono font-bold text-neutral-900 text-xs flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="truncate">{ver.riwayat.no_sk_pengangkatan || '-'}</span>
                        </div>

                        <div className="text-[11px] text-neutral-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-mono text-neutral-500 truncate max-w-[260px]" title={rawSk}>
                            File: {ver.fileLabel}
                          </span>
                          <span>
                            Jabatan: <strong className="text-neutral-800">{ver.jabatan?.nama_jabatan || '-'}</strong>
                          </span>
                          <span>
                            Tgl SK: {formatDateIndo(ver.riwayat.tgl_sk_pengangkatan)} · TMT {formatDateIndo(ver.riwayat.tmt_jabatan)}
                          </span>
                          {ver.riwayat.tanda_tangan && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold">
                              <PenTool className="w-2.5 h-2.5" />
                              Bertanda Tangan Digital
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSkDoc({
                              riwayat: ver.riwayat,
                              member: historyModalDoc.member,
                            })
                          }
                          className="px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Pratinjau</span>
                        </button>
                        {rawSk && (
                          <a
                            href={resolvedUrl}
                            target="_blank"
                            rel="noreferrer"
                            download={
                              rawSk.startsWith('data:')
                                ? `SK_${ver.riwayat.no_sk_pengangkatan.replace(/\W+/g, '_')}_v${versionNumber}`
                                : undefined
                            }
                            className="px-2.5 py-1.5 text-[11px] font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 rounded-lg transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Unduh</span>
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-3.5 border-t border-neutral-200 flex justify-end bg-white rounded-b-xl">
              <button
                type="button"
                onClick={() => setHistoryModalMemberKey(null)}
                className="px-4 py-1.5 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-lg cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document Viewer Modal */}
      {selectedSkDoc && (() => {
        const rawSk = (selectedSkDoc.riwayat.file_sk || '').trim();
        const resolvedUrl =
          rawSk.startsWith('/') || rawSk.startsWith('http') || rawSk.startsWith('data:')
            ? rawSk
            : `/uploads/sk/${rawSk}`;
        const lowerUrl = resolvedUrl.toLowerCase();
        const isPdf = lowerUrl.endsWith('.pdf') || lowerUrl.startsWith('data:application/pdf');
        const isImage =
          /\.(jpg|jpeg|png|webp|gif)$/i.test(lowerUrl) || lowerUrl.startsWith('data:image/');

        return (
        <div className="fixed inset-0 z-[60] bg-neutral-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col my-4 border border-neutral-200">
            <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50 rounded-t-xl">
              <div className="flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-emerald-700" />
                <div>
                  <h3 className="font-bold text-neutral-900 text-xs">
                    Pratinjau Berkas SK Terunggah
                  </h3>
                  <div className="text-[10px] font-mono text-neutral-500">
                    {selectedSkDoc.riwayat.no_sk_pengangkatan} · {rawSk.startsWith('data:') ? 'Berkas Terlampir' : rawSk.split('/').pop()}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedSkDoc(null)}
                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Metadata + File Preview Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 bg-neutral-50/50 flex-1">
              <div className="bg-white p-3.5 rounded-lg border border-neutral-200 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-[10px] text-neutral-400 block">Nama Perangkat Desa</span>
                  <span className="font-bold text-neutral-900 uppercase">
                    {selectedSkDoc.member?.anggota.nama_lengkap || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-neutral-400 block">Jabatan & Wilayah</span>
                  <span className="font-semibold text-neutral-800">
                    {selectedSkDoc.member?.jabatanRef?.nama_jabatan || 'Perangkat Desa'} · Desa{' '}
                    {selectedSkDoc.member?.desa?.nama_desa || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-neutral-400 block">Nomor SK</span>
                  <span className="font-mono font-semibold text-neutral-900">
                    {selectedSkDoc.riwayat.no_sk_pengangkatan}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-neutral-400 block">Tanggal SK & TMT Jabatan</span>
                  <span className="text-neutral-800">
                    {formatDateIndo(selectedSkDoc.riwayat.tgl_sk_pengangkatan)} · TMT{' '}
                    {formatDateIndo(selectedSkDoc.riwayat.tmt_jabatan)}
                  </span>
                </div>
              </div>

              {selectedSkDoc.riwayat.tanda_tangan && (
                <div className="bg-white p-3 rounded-lg border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="text-[10px] text-neutral-400 block uppercase tracking-wider font-semibold">
                      Tanda Tangan Digital Pengaju / Perangkat Desa
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-800 inline-flex items-center gap-1 mt-0.5">
                      <PenTool className="w-3 h-3 text-emerald-600" />
                      <span>Terverifikasi secara digital saat pengajuan SK</span>
                    </span>
                  </div>
                  <div className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-neutral-50 flex items-center justify-center shrink-0">
                    <img
                      src={selectedSkDoc.riwayat.tanda_tangan}
                      alt="Tanda Tangan Digital"
                      className="h-12 w-auto max-w-[180px] object-contain"
                    />
                  </div>
                </div>
              )}

              {isPdf ? (
                <iframe
                  src={resolvedUrl}
                  title={`Pratinjau SK ${selectedSkDoc.riwayat.no_sk_pengangkatan}`}
                  className="w-full h-[54vh] rounded-lg border border-neutral-300 bg-white shadow-inner"
                />
              ) : isImage ? (
                <div className="bg-white p-3 rounded-lg border border-neutral-300 flex items-center justify-center">
                  <img
                    src={resolvedUrl}
                    alt={`Berkas SK ${selectedSkDoc.riwayat.no_sk_pengangkatan}`}
                    className="max-h-[54vh] w-auto object-contain rounded"
                  />
                </div>
              ) : (
                <div className="bg-white p-8 rounded-lg border border-dashed border-neutral-300 text-center space-y-2 text-xs">
                  <FileText className="w-10 h-10 text-emerald-700 mx-auto" />
                  <div className="font-semibold text-neutral-800">
                    Pratinjau langsung tidak tersedia untuk format berkas ini
                  </div>
                  <p className="text-[11px] text-neutral-500 font-mono">
                    {rawSk.split('/').pop()}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    Klik tombol <strong>Buka / Unduh File Asli</strong> di bawah untuk membuka atau mengunduh berkas SK.
                  </p>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-neutral-200 flex flex-wrap justify-between items-center gap-3 bg-white rounded-b-xl">
              <span className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-emerald-600" />
                <span>Berkas SK Asli Terunggah</span>
              </span>

              <div className="flex items-center gap-2">
                {selectedSkDoc.riwayat.file_sk && (
                  <a
                    href={resolvedUrl}
                    target="_blank"
                    rel="noreferrer"
                    download={rawSk.startsWith('data:') ? `SK_${selectedSkDoc.riwayat.no_sk_pengangkatan.replace(/\W+/g, '_')}` : undefined}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#064E3B] hover:bg-[#043d2e] rounded-lg flex items-center gap-1.5 transition-colors shadow-2xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Buka / Unduh File Asli</span>
                  </a>
                )}
                <button
                  onClick={() => setSelectedSkDoc(null)}
                  className="px-4 py-1.5 text-xs font-semibold text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded-lg cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Upload New SK Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 my-4 border border-neutral-200 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200">
              <div>
                <h3 className="font-bold text-neutral-900 text-sm">Upload Berkas SK Baru</h3>
                <p className="text-[11px] text-neutral-500">
                  Berkas fisik akan otomatis disimpan ke folder server <code className="text-emerald-700 font-mono font-bold">/uploads/sk/</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-3">
              {uploadError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px] flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div>
                <label className="block text-neutral-700 font-medium mb-1">Pilih Perangkat Desa</label>
                <MemberCombobox
                  options={uploadMemberOptions}
                  value={uploadMemberId}
                  onChange={(nextId, matchedMember) => {
                    setUploadMemberId(nextId);
                    if (matchedMember?.desa?.id_desa) {
                      setUploadDesaId(matchedMember.desa.id_desa);
                    }
                  }}
                  ariaLabel="Pilih Perangkat Desa untuk Upload SK"
                  placeholder="Ketik Nama, Desa, Kecamatan, atau NIK..."
                  showNoKta={false}
                  className="w-full"
                />
              </div>

              <div>
                <label className="block text-neutral-700 font-medium mb-1">Desa Tugas</label>
                <select
                  value={uploadDesaId}
                  onChange={(e) => setUploadDesaId(e.target.value)}
                  className="w-full p-2 border border-neutral-300 rounded-lg bg-white"
                >
                  {desaList.map((d) => (
                    <option key={d.id_desa} value={d.id_desa}>
                      Desa {d.nama_desa}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-neutral-700 font-medium mb-1">Jabatan Formasi</label>
                <select
                  value={uploadJabatanId}
                  onChange={(e) => setUploadJabatanId(Number(e.target.value))}
                  className="w-full p-2 border border-neutral-300 rounded-lg bg-white"
                >
                  {jabatanList.map((j) => (
                    <option key={j.id_jabatan} value={j.id_jabatan}>
                      {j.nama_jabatan}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-neutral-700 font-medium mb-1">Nomor Surat Keputusan (SK)</label>
                <input
                  type="text"
                  placeholder="141.1/Kep.45-Desa/2026"
                  value={uploadNoSk}
                  onChange={(e) => {
                    setUploadNoSk(e.target.value);
                    if (uploadError) setUploadError('');
                  }}
                  className="w-full p-2 border border-neutral-300 rounded-lg font-mono"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-neutral-700 font-medium mb-1">Tanggal SK</label>
                  <input
                    type="date"
                    value={uploadTglSk}
                    onChange={(e) => setUploadTglSk(e.target.value)}
                    className="w-full p-2 border border-neutral-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-neutral-700 font-medium mb-1">TMT Jabatan</label>
                  <input
                    type="date"
                    value={uploadTmt}
                    onChange={(e) => setUploadTmt(e.target.value)}
                    className="w-full p-2 border border-neutral-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-neutral-700 font-medium mb-1">
                  Pilih File SK (Hanya PDF .pdf) <span className="text-red-500">*</span>
                </label>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  required
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      if (!isValidPdfFile(f)) {
                        setUploadError('Hanya berkas berformat PDF (.pdf) yang diperbolehkan untuk dokumen SK.');
                        setUploadFileName('');
                        setUploadFileData('');
                        e.target.value = '';
                        return;
                      }
                      if (f.size > 10 * 1024 * 1024) {
                        setUploadError('Ukuran berkas SK maksimal 10 MB.');
                        setUploadFileName('');
                        setUploadFileData('');
                        e.target.value = '';
                        return;
                      }
                      if (uploadError) setUploadError('');
                      const reader = new FileReader();
                      reader.onload = () => {
                        const result = reader.result as string;
                        if (!isPdfDataUrl(result)) {
                          setUploadError('File yang dipilih bukan dokumen PDF (.pdf) yang valid.');
                          setUploadFileName('');
                          setUploadFileData('');
                          e.target.value = '';
                          return;
                        }
                        setUploadFileName(f.name);
                        setUploadFileData(result);
                      };
                      reader.readAsDataURL(f);
                    } else {
                      setUploadFileName('');
                      setUploadFileData('');
                    }
                  }}
                  className="w-full p-2 border border-dashed border-neutral-300 rounded-lg bg-neutral-50 text-xs"
                />
                {uploadFileName && (
                  <div className="mt-1 text-[11px] font-mono text-emerald-800 flex items-center gap-1">
                    <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>File siap diunggah ke: <strong className="text-emerald-700">/uploads/sk/{uploadFileName}</strong></span>
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200">
                <SignatureCanvas
                  value={uploadSignature}
                  onChange={setUploadSignature}
                  label="Tanda Tangan Digital Pengaju / Perangkat Desa"
                  height={130}
                  signerName={
                    uploadMemberOptions.find((m) => m.anggota.id_anggota === uploadMemberId)?.anggota
                      .nama_lengkap
                  }
                  helperText="Tanda tangani langsung di layar perangkat sebagai bukti sah pengajuan arsip SK."
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-3 py-1.5 bg-neutral-100 text-neutral-700 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="px-4 py-1.5 bg-[#064E3B] hover:bg-[#043d2e] disabled:opacity-50 text-white font-semibold rounded-lg cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  {isUploading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan ke Server...</span>
                    </>
                  ) : (
                    <span>Simpan ke /uploads/sk/ & Database</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Server Folder Inspector Modal */}
      {showFolderModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col my-6 border border-neutral-200 text-xs">
            {/* Header */}
            <div className="p-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50 rounded-t-xl">
              <div className="flex items-center gap-2.5">
                <HardDrive className="w-5 h-5 text-emerald-800" />
                <div>
                  <h3 className="font-bold text-neutral-900 text-sm">
                    Manajemen Folder Unggahan Server (/uploads)
                  </h3>
                  <p className="text-[11px] text-neutral-500 font-mono">
                    Lokasi Fisik: public/uploads/foto & public/uploads/sk
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={fetchFolderData}
                  disabled={loadingFolderData}
                  className="p-1.5 text-neutral-600 hover:text-emerald-800 hover:bg-neutral-200/50 rounded-lg transition-colors cursor-pointer"
                  title="Segarkan daftar file"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingFolderData ? 'animate-spin' : ''}`} />
                </button>
                <button
                  onClick={() => setShowFolderModal(false)}
                  className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Content Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {/* Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-800 block">
                      Folder Pasfoto
                    </span>
                    <span className="text-sm font-mono font-bold text-neutral-900 block mt-0.5">
                      /uploads/foto/
                    </span>
                    <span className="text-xs text-neutral-600 mt-1 block">
                      Total: <strong>{folderData?.foto.count ?? 0} file</strong>
                    </span>
                  </div>
                  <div className="w-9 h-9 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-800 font-bold font-mono text-[11px]">
                    IMG
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/50 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-blue-800 block">
                      Folder Berkas SK
                    </span>
                    <span className="text-sm font-mono font-bold text-neutral-900 block mt-0.5">
                      /uploads/sk/
                    </span>
                    <span className="text-xs text-neutral-600 mt-1 block">
                      Total: <strong>{folderData?.sk.count ?? 0} file</strong>
                    </span>
                  </div>
                  <div className="w-9 h-9 rounded-lg bg-blue-100 flex items-center justify-center text-blue-800 font-bold font-mono text-[11px]">
                    PDF
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-amber-800 block">
                      Folder Tanda Tangan
                    </span>
                    <span className="text-sm font-mono font-bold text-neutral-900 block mt-0.5">
                      /uploads/ttd/
                    </span>
                    <span className="text-xs text-neutral-600 mt-1 block">
                      Total: <strong>{folderData?.ttd?.count ?? 0} file</strong>
                    </span>
                  </div>
                  <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center text-amber-800 font-bold font-mono text-[11px]">
                    TTD
                  </div>
                </div>
              </div>

              {/* Files in /uploads/sk */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-neutral-900 text-xs flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-emerald-700" />
                    <span>Daftar Berkas Dokumen SK (/uploads/sk/)</span>
                  </h4>
                  <span className="text-[11px] font-mono text-neutral-400">
                    {folderData?.sk.count ?? 0} berkas
                  </span>
                </div>

                {folderData?.sk.files.length === 0 ? (
                  <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-lg text-center text-neutral-500">
                    Belum ada berkas SK fisik di folder server. Silakan upload melalui tombol di atas atau Form Anggota.
                  </div>
                ) : (
                  <div className="border border-neutral-200 rounded-lg divide-y divide-neutral-200 overflow-hidden max-h-48 overflow-y-auto">
                    {folderData?.sk.files.map((file) => (
                      <div key={file.name} className="p-2.5 flex items-center justify-between hover:bg-neutral-50 transition-colors">
                        <div className="truncate pr-3">
                          <span className="font-mono text-neutral-900 font-medium block truncate">
                            {file.name}
                          </span>
                          <span className="text-[10px] font-mono text-neutral-400">
                            Ukuran: {(file.sizeBytes / 1024).toFixed(1)} KB · URL: {file.url}
                          </span>
                        </div>
                        <a
                          href={file.url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md shrink-0 flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Buka</span>
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Files in /uploads/foto */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-neutral-900 text-xs flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-emerald-700" />
                    <span>Daftar Pasfoto Anggota (/uploads/foto/)</span>
                  </h4>
                  <span className="text-[11px] font-mono text-neutral-400">
                    {folderData?.foto.count ?? 0} berkas
                  </span>
                </div>

                {folderData?.foto.files.length === 0 ? (
                  <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-lg text-center text-neutral-500">
                    Belum ada pasfoto di folder server. Pasfoto baru yang diunggah akan otomatis tersimpan di sini.
                  </div>
                ) : (
                  <div className="border border-neutral-200 rounded-lg divide-y divide-neutral-200 overflow-hidden max-h-48 overflow-y-auto">
                    {folderData?.foto.files.map((file) => (
                      <div key={file.name} className="p-2.5 flex items-center justify-between hover:bg-neutral-50 transition-colors">
                        <div className="flex items-center gap-3 truncate pr-3">
                          <img src={file.url} alt={file.name} className="w-8 h-8 rounded-full object-cover border border-neutral-200 shrink-0" />
                          <div className="truncate">
                            <span className="font-mono text-neutral-900 font-medium block truncate">
                              {file.name}
                            </span>
                            <span className="text-[10px] font-mono text-neutral-400">
                              Ukuran: {(file.sizeBytes / 1024).toFixed(1)} KB · URL: {file.url}
                            </span>
                          </div>
                        </div>
                        <a
                          href={file.url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md shrink-0 flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Lihat</span>
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-neutral-200 flex justify-end bg-neutral-50 rounded-b-xl">
              <button
                onClick={() => setShowFolderModal(false)}
                className="px-4 py-2 bg-neutral-800 hover:bg-neutral-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                Tutup Manajemen Folder
              </button>
            </div>
          </div>
        </div>
      )}
      </div>

      {/* Dokumen Laporan Print-Friendly / PDF (Hanya tampil saat Print / Print Preview) */}
      <article className="hidden print:block arsip-print-report">
        <ArsipPrintReport
          appName={appSettings?.appName || 'PPDI KABUPATEN BANDUNG'}
          logoUrl={appSettings?.logoUrl || '/logo_kabupaten_bandung.svg'}
          filterLabel={activeArchiveFilterLabel}
          printedBy={currentUser?.nama || 'Administrator PPDI'}
          skDocs={filteredDocs}
          archivedPurnaMembers={filteredArchivedPurna}
          archivedPurnaMap={archivedPurnaMap}
          sections={arsipPrintSections}
        />
      </article>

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

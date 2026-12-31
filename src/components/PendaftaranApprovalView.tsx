import React, { useState, useMemo, useRef, useEffect } from 'react';
import { usePPDI } from '../context/PPDIContext';
import {
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Filter,
  Eye,
  Trash2,
  UserPlus,
  RefreshCw,
  Building2,
  Calendar,
  Phone,
  Mail,
  MapPin,
  FileText,
  AlertCircle,
  X,
  Shield,
  Lock,
  MessageSquare,
  Send,
  ExternalLink,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  Layers,
  ChevronDown,
  MoreVertical,
  CheckSquare,
  Image as ImageIcon,
  Download,
  ZoomIn,
  FileCheck,
  PenTool,
  Bell,
  BellOff,
  BellRing,
  Pencil,
  GraduationCap,
  Save,
  Upload,
} from 'lucide-react';
import { PendaftaranPerangkatDesa } from '../types/ppdi';
import {
  getWhatsAppApprovalUrl,
  buildWhatsAppApprovalMessage,
  dispatchWhatsAppNotification,
  isFonnteWebhookActive,
  formatPhoneForWhatsApp,
  isStafPerangkatDesaJabatan,
} from '../utils/ppdiHelpers';
import { getPhotoUrl, getSkFileUrl, getFileNameDisplay, handleImageError } from '../utils/fileHelpers';

interface PendaftaranApprovalViewProps {
  onOpenPublicForm?: () => void;
}

export const PendaftaranApprovalView: React.FC<PendaftaranApprovalViewProps> = ({ onOpenPublicForm }) => {
  const {
    pendaftaranList,
    updatePendaftaran,
    approvePendaftaran,
    rejectPendaftaran,
    deletePendaftaran,
    browserNotifPermission,
    browserNotifEnabled,
    setBrowserNotifEnabled,
    requestBrowserNotifications,
    testBrowserNotification,
    refreshDataFromMySQL,
    kecamatanList,
    desaList,
    jabatanList,
    currentUser,
    setActiveTab,
    hasPermission,
    fullMembers,
    appSettings,
  } = usePPDI();

  // Role detection
  const userRole = currentUser?.role || 'Superadmin_Kabupaten';
  const isSuperadmin = userRole === 'Superadmin_Kabupaten';
  const isAdminKabupaten = userRole === 'Admin_Kabupaten';
  const isKabupatenLevel = isSuperadmin || isAdminKabupaten;
  const isAdminKecamatan = userRole === 'Admin_Kecamatan';
  const isAdminDesa = userRole === 'Admin_Desa';
  const isAnggota = userRole === 'Anggota';

  // Permission rights strictly bound to centralized Role Permissions
  const canApprove = hasPermission('pendaftaran', 'edit') && (isKabupatenLevel || isAdminKecamatan);
  const canReject = hasPermission('pendaftaran', 'edit') && (isKabupatenLevel || isAdminKecamatan);
  const canEditData = !isAnggota && (isKabupatenLevel || isAdminKecamatan || isAdminDesa);
  const canDelete = hasPermission('pendaftaran', 'delete');
  const canInput = hasPermission('pendaftaran', 'add');

  // Territorial assignment
  const userKecClean = (currentUser?.id_kecamatan || '').replace(/\./g, '').trim();
  const userDesaClean = (currentUser?.id_desa || '').replace(/\./g, '').trim();

  const assignedKec = useMemo(() => {
    if (!userKecClean) return null;
    return kecamatanList.find((k) => k.id_kecamatan.replace(/\./g, '').trim() === userKecClean) || null;
  }, [kecamatanList, userKecClean]);

  const assignedDesa = useMemo(() => {
    if (!userDesaClean) return null;
    return desaList.find((d) => d.id_desa.replace(/\./g, '').trim() === userDesaClean) || null;
  }, [desaList, userDesaClean]);

  // Role-Scoped baseline list: ONLY data belonging to user's territorial jurisdiction
  const roleScopedList = useMemo(() => {
    if (!currentUser) return pendaftaranList;

    // 1. Superadmin & Admin Kabupaten: Melihat semua data pendaftaran se-Kabupaten Bandung
    if (isKabupatenLevel) {
      return pendaftaranList;
    }

    // 2. Admin Kecamatan: Terkunci HANYA formulir yang masuk di wilayah Kecamatannya
    if (isAdminKecamatan) {
      if (!userKecClean) return pendaftaranList;
      return pendaftaranList.filter((item) => {
        const itemKec = (item.id_kecamatan || '').replace(/\./g, '').trim();
        const itemDesa = (item.id_desa || '').replace(/\./g, '').trim();
        const matchKec = itemKec === userKecClean;
        const matchDesaPrefix = itemDesa.length >= 6 && itemDesa.startsWith(userKecClean);
        const matchName = assignedKec?.nama_kecamatan && item.nama_kecamatan
          ? item.nama_kecamatan.toUpperCase().trim() === assignedKec.nama_kecamatan.toUpperCase().trim()
          : false;
        return matchKec || matchDesaPrefix || matchName;
      });
    }

    // 3. Admin Desa: Terkunci HANYA formulir yang masuk di wilayah Desanya
    if (isAdminDesa) {
      return pendaftaranList.filter((item) => {
        const itemDesa = (item.id_desa || '').replace(/\./g, '').trim();
        if (userDesaClean && itemDesa === userDesaClean) return true;
        if (assignedDesa?.nama_desa && item.nama_desa) {
          if (item.nama_desa.toUpperCase().trim() === assignedDesa.nama_desa.toUpperCase().trim()) return true;
        }
        // Fallback jika id_desa belum diset spesifik tapi ada id_kecamatan
        if (!userDesaClean && userKecClean) {
          const itemKec = (item.id_kecamatan || '').replace(/\./g, '').trim();
          return itemKec === userKecClean || (itemDesa.length >= 6 && itemDesa.startsWith(userKecClean));
        }
        return false;
      });
    }

    // 4. Anggota: Hanya melihat pengajuan mandirinya (berdasarkan NIK / ID Anggota)
    if (isAnggota) {
      const userNik = currentUser.id_anggota || currentUser.username;
      return pendaftaranList.filter((item) => {
        if (userNik && item.nik === userNik) return true;
        if (currentUser.email && item.email && item.email.toLowerCase() === currentUser.email.toLowerCase()) return true;
        return false;
      });
    }

    return pendaftaranList;
  }, [pendaftaranList, isKabupatenLevel, isAdminKecamatan, isAdminDesa, isAnggota, userKecClean, userDesaClean, assignedKec, assignedDesa, currentUser]);

  const [activeFilterTab, setActiveFilterTab] = useState<'Semua' | 'Menunggu' | 'Disetujui' | 'Ditolak'>('Menunggu');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterKecamatan, setFilterKecamatan] = useState<string>('all');
  const [filterDesa, setFilterDesa] = useState<string>('all');
  const [selectedItem, setSelectedItem] = useState<PendaftaranPerangkatDesa | null>(null);

  // Sorting state for table columns
  const [sortBy, setSortBy] = useState<'tgl' | 'nama' | 'kecamatan' | 'status'>('tgl');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Count pendaftar per kecamatan for badge counters
  const kecamatanCounts = useMemo(() => {
    const map: Record<string, number> = {};
    roleScopedList.forEach((item) => {
      if (activeFilterTab !== 'Semua' && item.status_approval !== activeFilterTab) return;
      const cleanKec = (item.id_kecamatan || '').replace(/\./g, '').trim();
      if (cleanKec) {
        map[cleanKec] = (map[cleanKec] || 0) + 1;
      }
    });
    return map;
  }, [roleScopedList, activeFilterTab]);

  // List of kecamatan with active registrations in current status tab
  const activeKecamatanList = useMemo(() => {
    return kecamatanList.filter((k) => {
      const cleanKec = k.id_kecamatan.replace(/\./g, '').trim();
      return (kecamatanCounts[cleanKec] || 0) > 0;
    });
  }, [kecamatanList, kecamatanCounts]);

  // Available desa options based on active kecamatan
  const availableDesaList = useMemo(() => {
    let targetKec = '';
    if (isKabupatenLevel) {
      if (filterKecamatan === 'all') return [];
      targetKec = filterKecamatan.replace(/\./g, '').trim();
    } else if (isAdminKecamatan) {
      targetKec = userKecClean;
    }
    if (!targetKec) return [];
    return desaList.filter((d) => d.id_kecamatan.replace(/\./g, '').trim() === targetKec);
  }, [desaList, isKabupatenLevel, filterKecamatan, isAdminKecamatan, userKecClean]);

  // Modal Approve confirmation
  const [approvingItem, setApprovingItem] = useState<PendaftaranPerangkatDesa | null>(null);
  const [customKta, setCustomKta] = useState('');
  const [isApproving, setIsApproving] = useState(false);

  // Modal Reject confirmation
  const [rejectingItem, setRejectingItem] = useState<PendaftaranPerangkatDesa | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isRejecting, setIsRejecting] = useState(false);

  // Modal Edit Data Pendaftaran (perbaikan salah input untuk semua tingkatan admin)
  const [editingItem, setEditingItem] = useState<PendaftaranPerangkatDesa | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editFotoFileName, setEditFotoFileName] = useState('');
  const [editSkFileName, setEditSkFileName] = useState('');
  const [editForm, setEditForm] = useState({
    nik: '',
    nama_lengkap: '',
    gelar_depan: '',
    gelar_belakang: '',
    tempat_lahir: '',
    tanggal_lahir: '',
    jenis_kelamin: 'L' as 'L' | 'P',
    agama: 'Islam',
    pendidikan_terakhir: 'SMA/SMK',
    no_hp_wa: '',
    email: '',
    alamat_rumah: '',
    status_pernikahan: 'Kawin',
    id_kecamatan: '',
    id_desa: '',
    id_jabatan: 1,
    periode: '' as string,
    no_sk_pengangkatan: '',
    tgl_sk_pengangkatan: '',
    tmt_jabatan: '',
    foto: '',
    file_sk: '',
  });

  const openEditModal = (item: PendaftaranPerangkatDesa) => {
    const cleanItemKec = (item.id_kecamatan || '').replace(/\./g, '').trim();
    const cleanItemDesa = (item.id_desa || '').replace(/\./g, '').trim();
    const matchedKec = kecamatanList.find(
      (k) => k.id_kecamatan.replace(/\./g, '').trim() === cleanItemKec
    );
    const matchedDesa = desaList.find(
      (d) => d.id_desa.replace(/\./g, '').trim() === cleanItemDesa
    );
    const toDateInput = (val?: string) => (val ? String(val).slice(0, 10) : '');

    setEditForm({
      nik: item.nik || '',
      nama_lengkap: (item.nama_lengkap || '').toUpperCase(),
      gelar_depan: item.gelar_depan || '',
      gelar_belakang: item.gelar_belakang || '',
      tempat_lahir: item.tempat_lahir || '',
      tanggal_lahir: toDateInput(item.tanggal_lahir),
      jenis_kelamin: item.jenis_kelamin === 'P' ? 'P' : 'L',
      agama: item.agama || 'Islam',
      pendidikan_terakhir: item.pendidikan_terakhir || 'SMA/SMK',
      no_hp_wa: item.no_hp_wa || '',
      email: item.email || '',
      alamat_rumah: item.alamat_rumah || '',
      status_pernikahan: item.status_pernikahan || 'Kawin',
      id_kecamatan: matchedKec?.id_kecamatan || item.id_kecamatan || '',
      id_desa: matchedDesa?.id_desa || item.id_desa || '',
      id_jabatan: Number(item.id_jabatan) || 1,
      periode: item.periode !== undefined && item.periode !== null ? String(item.periode) : '',
      no_sk_pengangkatan: item.no_sk_pengangkatan || '',
      tgl_sk_pengangkatan: toDateInput(item.tgl_sk_pengangkatan),
      tmt_jabatan: toDateInput(item.tmt_jabatan),
      foto: item.foto || '',
      file_sk: item.file_sk || '',
    });
    setEditFotoFileName('');
    setEditSkFileName('');
    setEditError(null);
    setEditingItem(item);
  };

  const editAvailableDesaList = useMemo(() => {
    const targetKecClean = (editForm.id_kecamatan || '').replace(/\./g, '').trim();
    if (!targetKecClean) return desaList;
    return desaList.filter(
      (d) => d.id_kecamatan.replace(/\./g, '').trim() === targetKecClean
    );
  }, [desaList, editForm.id_kecamatan]);

  const handleEditFotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setEditError('Format foto harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setEditError('Ukuran foto maksimal 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setEditForm((prev) => ({ ...prev, foto: String(reader.result || '') }));
      setEditFotoFileName(file.name);
      setEditError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleEditSkUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setEditError('Berkas SK wajib berformat PDF (.pdf).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setEditError('Ukuran berkas SK maksimal 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setEditForm((prev) => ({ ...prev, file_sk: String(reader.result || '') }));
      setEditSkFileName(file.name);
      setEditError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    const cleanNik = editForm.nik.replace(/\D/g, '').trim();
    if (!/^\d{16}$/.test(cleanNik)) {
      setEditError('NIK harus terdiri dari 16 digit angka.');
      return;
    }
    if (!editForm.nama_lengkap.trim()) {
      setEditError('Nama lengkap wajib diisi.');
      return;
    }
    if (!editForm.id_desa) {
      setEditError('Desa penempatan wajib dipilih.');
      return;
    }
    const isKades = Number(editForm.id_jabatan) === 10;
    if (isKades && !['1', '2', '3'].includes(String(editForm.periode))) {
      setEditError('Periode jabatan (Ke-1 / Ke-2 / Ke-3) wajib dipilih untuk Kepala Desa.');
      return;
    }

    setIsSavingEdit(true);
    setEditError(null);
    try {
      const payload: Partial<PendaftaranPerangkatDesa> = {
        nik: cleanNik,
        nama_lengkap: editForm.nama_lengkap.trim().toUpperCase(),
        gelar_depan: editForm.gelar_depan.trim() || undefined,
        gelar_belakang: editForm.gelar_belakang.trim() || undefined,
        tempat_lahir: editForm.tempat_lahir.trim(),
        tanggal_lahir: editForm.tanggal_lahir,
        jenis_kelamin: editForm.jenis_kelamin,
        agama: editForm.agama,
        pendidikan_terakhir: editForm.pendidikan_terakhir,
        no_hp_wa: editForm.no_hp_wa.trim(),
        email: editForm.email.trim() || undefined,
        alamat_rumah: editForm.alamat_rumah.trim(),
        status_pernikahan: editForm.status_pernikahan,
        id_kecamatan: editForm.id_kecamatan,
        id_desa: editForm.id_desa,
        id_jabatan: Number(editForm.id_jabatan),
        periode: isKades ? Number(editForm.periode) : null,
        no_sk_pengangkatan: editForm.no_sk_pengangkatan.trim() || undefined,
        tgl_sk_pengangkatan: editForm.tgl_sk_pengangkatan || undefined,
        tmt_jabatan: editForm.tmt_jabatan || undefined,
        foto: editForm.foto || undefined,
        file_sk: editForm.file_sk || undefined,
      };

      const res = await updatePendaftaran(editingItem.id_pendaftaran, payload);
      if (selectedItem && selectedItem.id_pendaftaran === editingItem.id_pendaftaran) {
        if (res?.pendaftaran) {
          setSelectedItem(res.pendaftaran);
        } else {
          const matchedKec = kecamatanList.find((k) => k.id_kecamatan === editForm.id_kecamatan);
          const matchedDesa = desaList.find((d) => d.id_desa === editForm.id_desa);
          const matchedJab = jabatanList.find((j) => Number(j.id_jabatan) === Number(editForm.id_jabatan));
          setSelectedItem({
            ...selectedItem,
            ...payload,
            nama_kecamatan: matchedKec?.nama_kecamatan || selectedItem.nama_kecamatan,
            nama_desa: matchedDesa?.nama_desa || selectedItem.nama_desa,
            nama_jabatan: matchedJab?.nama_jabatan || selectedItem.nama_jabatan,
          });
        }
      }

      pushToast({
        type: 'success',
        title: 'Data Pendaftaran Diperbarui',
        message: `Perubahan data formulir atas nama ${editForm.nama_lengkap.trim().toUpperCase()} berhasil disimpan.`,
      });
      setEditingItem(null);
    } catch (err: any) {
      setEditError(err?.message || 'Gagal menyimpan perubahan data pendaftaran.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Corner floating toast notifications state
  const [toasts, setToasts] = useState<
    Array<{
      id: string;
      type: 'success' | 'error' | 'info';
      title: string;
      message: string;
      showDataIndukLink?: boolean;
    }>
  >([]);

  const pushToast = (toast: {
    type: 'success' | 'error' | 'info';
    title: string;
    message: string;
    showDataIndukLink?: boolean;
  }) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const [isSendingWaNotif, setIsSendingWaNotif] = useState(false);

  const handleSendApprovalWhatsApp = async (params: {
    phone: string;
    name: string;
    noKta: string;
    nik?: string;
    idAnggota?: string;
    desa?: string;
    kecamatan?: string;
  }) => {
    setIsSendingWaNotif(true);
    try {
      const message = buildWhatsAppApprovalMessage(params);
      const result = await dispatchWhatsAppNotification({
        phone: params.phone,
        message,
        recipientName: params.name,
        category: 'approval-pendaftaran',
        whatsappSettings: appSettings?.whatsappSettings,
      });
      pushToast({
        type: result.success ? 'success' : 'error',
        title: result.mode === 'fonnte' ? 'WhatsApp Otomatis' : 'WhatsApp (wa.me)',
        message: result.message,
      });
      return result;
    } finally {
      setIsSendingWaNotif(false);
    }
  };

  // Batch selection & condensed dropdown state
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const selectAllCheckboxRef = useRef<HTMLInputElement>(null);
  const [openDropdown, setOpenDropdown] = useState<{
    item: PendaftaranPerangkatDesa;
    top: number;
    left: number;
    openUp: boolean;
  } | null>(null);
  const dropdownMenuRef = useRef<HTMLDivElement>(null);

  // Batch action modal states
  const [isBatchApproveModalOpen, setIsBatchApproveModalOpen] = useState(false);
  const [isBatchRejectModalOpen, setIsBatchRejectModalOpen] = useState(false);
  const [batchRejectReason, setBatchRejectReason] = useState('');
  const [deletingItems, setDeletingItems] = useState<PendaftaranPerangkatDesa[] | null>(null);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);

  // Preview lightbox state for Foto & SK in Modal Detail Pendaftaran
  const [previewAttachment, setPreviewAttachment] = useState<{
    title: string;
    subtitle?: string;
    url: string;
    kind: 'image' | 'pdf' | 'other';
    fileName: string;
  } | null>(null);

  const detectAttachmentKind = (url: string): 'image' | 'pdf' | 'other' => {
    const clean = url.trim().toLowerCase();
    if (clean.startsWith('data:image/') || /\.(png|jpe?g|webp|gif|bmp|svg)(\?.*)?$/.test(clean)) {
      return 'image';
    }
    if (clean.startsWith('data:application/pdf') || /\.pdf(\?.*)?$/.test(clean)) {
      return 'pdf';
    }
    return 'other';
  };

  // Modal Notifikasi WA setelah approval berhasil
  const [approvedSuccessData, setApprovedSuccessData] = useState<{
    nama: string;
    phone: string;
    noKta: string;
    nik?: string;
    desa?: string;
    kecamatan?: string;
  } | null>(null);

  // Statistik ringkasan scoped to current user's role
  const stats = useMemo(() => {
    const total = roleScopedList.length;
    const pending = roleScopedList.filter((p) => p.status_approval === 'Menunggu').length;
    const approved = roleScopedList.filter((p) => p.status_approval === 'Disetujui').length;
    const rejected = roleScopedList.filter((p) => p.status_approval === 'Ditolak').length;
    return { total, pending, approved, rejected };
  }, [roleScopedList]);

  // Handle Sort header toggle
  const handleSortToggle = (field: 'tgl' | 'nama' | 'kecamatan' | 'status') => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  // Filter & Sort list
  const filteredList = useMemo(() => {
    const list = roleScopedList.filter((item) => {
      // Status filter
      if (activeFilterTab !== 'Semua' && item.status_approval !== activeFilterTab) {
        return false;
      }
      // Kecamatan filter (only for Kabupaten level since other roles are already pre-scoped)
      if (isKabupatenLevel && filterKecamatan !== 'all') {
        const cleanFilter = filterKecamatan.replace(/\./g, '').trim();
        const cleanItemKec = (item.id_kecamatan || '').replace(/\./g, '').trim();
        const cleanItemDesa = (item.id_desa || '').replace(/\./g, '').trim();
        if (cleanItemKec !== cleanFilter && !cleanItemDesa.startsWith(cleanFilter)) return false;
      }
      // Desa filter
      if (filterDesa !== 'all') {
        const cleanFilterDesa = filterDesa.replace(/\./g, '').trim();
        const cleanItemDesa = (item.id_desa || '').replace(/\./g, '').trim();
        if (cleanItemDesa !== cleanFilterDesa) return false;
      }
      // Search term (Nama, NIK, No HP, Desa, Kecamatan, Jabatan)
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const nama = (item.nama_lengkap || '').toLowerCase();
        const nik = (item.nik || '').toLowerCase();
        const noHp = (item.no_hp_wa || '').toLowerCase();
        const desa = (item.nama_desa || '').toLowerCase();
        const kec = (item.nama_kecamatan || '').toLowerCase();
        const jab = (item.nama_jabatan || '').toLowerCase();
        return nama.includes(q) || nik.includes(q) || noHp.includes(q) || desa.includes(q) || kec.includes(q) || jab.includes(q);
      }
      return true;
    });

    // Sort list
    return [...list].sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'nama') {
        comparison = (a.nama_lengkap || '').localeCompare(b.nama_lengkap || '');
      } else if (sortBy === 'kecamatan') {
        const kecA = (a.nama_kecamatan || a.id_kecamatan || '').toLowerCase();
        const kecB = (b.nama_kecamatan || b.id_kecamatan || '').toLowerCase();
        const desaA = (a.nama_desa || a.id_desa || '').toLowerCase();
        const desaB = (b.nama_desa || b.id_desa || '').toLowerCase();
        comparison = kecA.localeCompare(kecB) || desaA.localeCompare(desaB);
      } else if (sortBy === 'status') {
        comparison = (a.status_approval || '').localeCompare(b.status_approval || '');
      } else {
        // 'tgl' - default by registration date or ID
        const tglA = a.tgl_pendaftaran || String(a.id_pendaftaran);
        const tglB = b.tgl_pendaftaran || String(b.id_pendaftaran);
        comparison = tglA.localeCompare(tglB);
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });
  }, [roleScopedList, activeFilterTab, isKabupatenLevel, filterKecamatan, filterDesa, searchTerm, sortBy, sortOrder]);

  // Batch selection derived helpers
  const visibleSelectedItems = useMemo(() => {
    const idSet = new Set(selectedIds);
    return filteredList.filter((item) => idSet.has(item.id_pendaftaran));
  }, [filteredList, selectedIds]);

  const pendingSelectedItems = useMemo(
    () => visibleSelectedItems.filter((item) => item.status_approval === 'Menunggu'),
    [visibleSelectedItems]
  );

  const allVisibleSelected = filteredList.length > 0 && visibleSelectedItems.length === filteredList.length;
  const someVisibleSelected = visibleSelectedItems.length > 0 && visibleSelectedItems.length < filteredList.length;

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  // Clean up selected IDs that no longer exist in pendaftaranList
  useEffect(() => {
    const existingIds = new Set(pendaftaranList.map((p) => p.id_pendaftaran));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => existingIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [pendaftaranList]);

  // Close row dropdown on outside click, Escape, or scroll/resize
  useEffect(() => {
    if (!openDropdown) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownMenuRef.current && !dropdownMenuRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenDropdown(null);
    };
    const handleScrollOrResize = () => {
      setOpenDropdown(null);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [openDropdown]);

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(filteredList.map((i) => i.id_pendaftaran));
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const merged = new Set(selectedIds);
      filteredList.forEach((i) => merged.add(i.id_pendaftaran));
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleSelectRow = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleToggleRowDropdown = (e: React.MouseEvent<HTMLButtonElement>, item: PendaftaranPerangkatDesa) => {
    e.stopPropagation();
    if (openDropdown?.item.id_pendaftaran === item.id_pendaftaran) {
      setOpenDropdown(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 230 && rect.top > 230;
    const left = Math.min(rect.left, window.innerWidth - 230);
    setOpenDropdown({
      item,
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left: Math.max(8, left),
      openUp,
    });
  };

  // Handle Approve
  const handleConfirmApprove = async () => {
    if (!approvingItem) return;
    if (!canApprove) {
      const msg = 'Akses Ditolak: Anda tidak memiliki wewenang menyetujui pendaftaran.';
      setActionMessage({ type: 'error', text: msg });
      pushToast({ type: 'error', title: 'Akses Ditolak', message: msg });
      return;
    }
    setIsApproving(true);
    try {
      const result = await approvePendaftaran(approvingItem.id_pendaftaran, customKta.trim() || undefined);
      const assignedNoKta = result.no_kta || customKta.trim() || 'KTA PPDI REGISTERED';
      const successText = result.message || `Pendaftaran atas nama ${approvingItem.nama_lengkap.toUpperCase()} berhasil disetujui!`;

      setActionMessage({
        type: 'success',
        text: successText,
      });
      pushToast({
        type: 'success',
        title: 'Pendaftaran Disetujui',
        message: `${approvingItem.nama_lengkap.toUpperCase()} disetujui (${assignedNoKta}).`,
        showDataIndukLink: true,
      });

      // Pemicu modal notifikasi WhatsApp
      setApprovedSuccessData({
        nama: approvingItem.nama_lengkap,
        phone: approvingItem.no_hp_wa,
        noKta: assignedNoKta,
        nik: approvingItem.nik,
        desa: approvingItem.nama_desa || approvingItem.id_desa || '',
        kecamatan: approvingItem.nama_kecamatan || approvingItem.id_kecamatan || '',
      });

      setApprovingItem(null);
      setCustomKta('');
      if (selectedItem?.id_pendaftaran === approvingItem.id_pendaftaran) {
        setSelectedItem(null);
      }
    } catch (err: any) {
      const errMsg = err.message || 'Gagal menyetujui pendaftaran';
      setActionMessage({ type: 'error', text: errMsg });
      pushToast({ type: 'error', title: 'Gagal Menyetujui', message: errMsg });
    } finally {
      setIsApproving(false);
      setTimeout(() => setActionMessage(null), 5000);
    }
  };

  // Handle Reject
  const handleConfirmReject = async () => {
    if (!rejectingItem) return;
    if (!canReject) {
      const msg = 'Akses Ditolak: Anda tidak memiliki wewenang menolak pendaftaran.';
      setActionMessage({ type: 'error', text: msg });
      pushToast({ type: 'error', title: 'Akses Ditolak', message: msg });
      return;
    }
    setIsRejecting(true);
    try {
      await rejectPendaftaran(rejectingItem.id_pendaftaran, rejectReason.trim() || 'Berkas belum memenuhi persyaratan');
      const rejectText = `Pendaftaran atas nama ${rejectingItem.nama_lengkap.toUpperCase()} telah ditolak.`;
      setActionMessage({
        type: 'success',
        text: rejectText,
      });
      pushToast({
        type: 'info',
        title: 'Permohonan Ditolak',
        message: rejectText,
      });
      setRejectingItem(null);
      setRejectReason('');
      if (selectedItem?.id_pendaftaran === rejectingItem.id_pendaftaran) {
        setSelectedItem(null);
      }
    } catch (err: any) {
      const errMsg = err.message || 'Gagal menolak pendaftaran';
      setActionMessage({ type: 'error', text: errMsg });
      pushToast({ type: 'error', title: 'Gagal Menolak', message: errMsg });
    } finally {
      setIsRejecting(false);
      setTimeout(() => setActionMessage(null), 5000);
    }
  };

  // Handle Delete (single or batch via modal)
  const requestDelete = (items: PendaftaranPerangkatDesa[]) => {
    if (!canDelete) {
      const msg = 'Akses Ditolak: Hanya Akun Tingkat Kabupaten yang diizinkan menghapus formulir pendaftaran.';
      setActionMessage({
        type: 'error',
        text: msg,
      });
      pushToast({ type: 'error', title: 'Akses Ditolak', message: msg });
      return;
    }
    setDeletingItems(items);
  };

  const handleConfirmDelete = async () => {
    if (!deletingItems || deletingItems.length === 0) return;
    setIsBatchProcessing(true);
    setBatchProgress({ current: 0, total: deletingItems.length });
    let successCount = 0;
    let failCount = 0;
    try {
      for (let idx = 0; idx < deletingItems.length; idx++) {
        const item = deletingItems[idx];
        setBatchProgress({ current: idx + 1, total: deletingItems.length });
        try {
          await deletePendaftaran(item.id_pendaftaran);
          successCount++;
          if (selectedItem?.id_pendaftaran === item.id_pendaftaran) {
            setSelectedItem(null);
          }
        } catch {
          failCount++;
        }
      }
      const deletedSet = new Set(deletingItems.map((i) => i.id_pendaftaran));
      setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      const deleteMsg =
        failCount === 0
          ? `${successCount} data formulir registrasi berhasil dihapus.`
          : `${successCount} data berhasil dihapus, ${failCount} gagal dihapus.`;
      setActionMessage({
        type: failCount === 0 ? 'success' : 'error',
        text: deleteMsg,
      });
      pushToast({
        type: failCount === 0 ? 'success' : 'error',
        title: failCount === 0 ? 'Formulir Dihapus' : 'Penghapusan Sebagian Gagal',
        message: deleteMsg,
      });
      setDeletingItems(null);
    } finally {
      setIsBatchProcessing(false);
      setBatchProgress(null);
      setTimeout(() => setActionMessage(null), 5000);
    }
  };

  // Handle Batch Approve
  const handleConfirmBatchApprove = async () => {
    if (!canApprove || pendingSelectedItems.length === 0) return;
    setIsBatchProcessing(true);
    setBatchProgress({ current: 0, total: pendingSelectedItems.length });
    let successCount = 0;
    let failCount = 0;
    const processedIds = new Set<number>();
    try {
      for (let idx = 0; idx < pendingSelectedItems.length; idx++) {
        const item = pendingSelectedItems[idx];
        setBatchProgress({ current: idx + 1, total: pendingSelectedItems.length });
        try {
          await approvePendaftaran(item.id_pendaftaran);
          successCount++;
          processedIds.add(item.id_pendaftaran);
        } catch {
          failCount++;
        }
      }
      setSelectedIds((prev) => prev.filter((id) => !processedIds.has(id)));
      const batchApproveMsg =
        failCount === 0
          ? `Batch Approval berhasil: ${successCount} formulir disetujui dan diterbitkan ke Data Induk Anggota.`
          : `Batch Approval selesai: ${successCount} disetujui, ${failCount} gagal diproses.`;
      setActionMessage({
        type: failCount === 0 ? 'success' : 'error',
        text: batchApproveMsg,
      });
      pushToast({
        type: failCount === 0 ? 'success' : 'error',
        title: failCount === 0 ? 'Batch Approval Berhasil' : 'Batch Approval Sebagian Gagal',
        message: batchApproveMsg,
        showDataIndukLink: successCount > 0,
      });
      setIsBatchApproveModalOpen(false);
    } finally {
      setIsBatchProcessing(false);
      setBatchProgress(null);
      setTimeout(() => setActionMessage(null), 6000);
    }
  };

  // Handle Batch Reject
  const handleConfirmBatchReject = async () => {
    if (!canReject || pendingSelectedItems.length === 0) return;
    setIsBatchProcessing(true);
    setBatchProgress({ current: 0, total: pendingSelectedItems.length });
    const reason = batchRejectReason.trim() || 'Berkas belum memenuhi persyaratan';
    let successCount = 0;
    let failCount = 0;
    const processedIds = new Set<number>();
    try {
      for (let idx = 0; idx < pendingSelectedItems.length; idx++) {
        const item = pendingSelectedItems[idx];
        setBatchProgress({ current: idx + 1, total: pendingSelectedItems.length });
        try {
          await rejectPendaftaran(item.id_pendaftaran, reason);
          successCount++;
          processedIds.add(item.id_pendaftaran);
        } catch {
          failCount++;
        }
      }
      setSelectedIds((prev) => prev.filter((id) => !processedIds.has(id)));
      const batchRejectMsg =
        failCount === 0
          ? `Batch Penolakan selesai: ${successCount} formulir ditolak.`
          : `Batch Penolakan selesai: ${successCount} ditolak, ${failCount} gagal diproses.`;
      setActionMessage({
        type: failCount === 0 ? 'success' : 'error',
        text: batchRejectMsg,
      });
      pushToast({
        type: failCount === 0 ? 'info' : 'error',
        title: failCount === 0 ? 'Batch Penolakan Selesai' : 'Batch Penolakan Sebagian Gagal',
        message: batchRejectMsg,
      });
      setIsBatchRejectModalOpen(false);
      setBatchRejectReason('');
    } finally {
      setIsBatchProcessing(false);
      setBatchProgress(null);
      setTimeout(() => setActionMessage(null), 6000);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16 text-neutral-900">
      {/* Top Banner */}
      <div className="bg-[#064E3B] text-white p-6 rounded-xl shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="w-6 h-6 text-amber-300" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight uppercase">
              Registrasi & Approval Formulir Induk Perangkat Desa
            </h1>
          </div>
          <p className="text-emerald-100 text-xs sm:text-sm mt-1 max-w-3xl">
            Tabel verifikasi formulir registrasi mandiri perangkat desa. Setelah disetujui (Approval),
            data langsung otomatis diterbitkan ke Data Induk Anggota serta dibuatkan Nomor E-KTA resmi.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenPublicForm && canInput && (
            <button
              onClick={onOpenPublicForm}
              className="flex items-center gap-2 px-4 py-2 bg-white text-[#064E3B] hover:bg-emerald-50 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer uppercase"
            >
              <UserPlus className="w-4 h-4 text-[#064E3B]" />
              <span>Input Formulir Baru</span>
            </button>
          )}
          <button
            onClick={() => refreshDataFromMySQL()}
            className="p-2.5 bg-emerald-800/80 hover:bg-emerald-700 text-white rounded-lg transition-colors cursor-pointer"
            title="Segarkan Data dari MySQL"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Role & Territorial Scope Indicator Banner */}
      <div className="bg-white border border-neutral-200 rounded-xl p-4 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs font-mono">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-neutral-500 font-semibold text-[11px] uppercase">Tingkatan Role Pengguna:</span>
          <span
            className={`px-2.5 py-0.5 rounded-md font-bold text-xs uppercase border ${
              isSuperadmin
                ? 'bg-purple-100 text-purple-900 border-purple-300'
                : isAdminKabupaten
                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                : isAdminKecamatan
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : isAdminDesa
                ? 'bg-blue-100 text-blue-900 border-blue-300'
                : 'bg-neutral-100 text-neutral-800 border-neutral-300'
            }`}
          >
            {userRole.replace(/_/g, ' ')}
          </span>
          <span className="text-neutral-300">|</span>
          <div className="flex items-center gap-1.5 text-neutral-800">
            {isKabupatenLevel ? (
              <Shield className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            )}
            <span className="font-semibold">
              {isKabupatenLevel
                ? 'Cakupan: Seluruh Kabupaten Bandung (31 Kecamatan & 270+ Desa)'
                : isAdminKecamatan
                ? `Wilayah Teritorial: Kecamatan ${assignedKec?.nama_kecamatan || userKecClean} (Terkunci Auto-Filter)`
                : isAdminDesa
                ? `Wilayah Teritorial: Desa ${assignedDesa?.nama_desa || userDesaClean}, Kec. ${assignedKec?.nama_kecamatan || userKecClean} (Terkunci)`
                : 'Akses Mandiri: Hanya melihat berkas pengajuan pribadi'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-neutral-600 shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>
            Data Terbaca: <b>{roleScopedList.length} Formulir</b> dalam wewenang Anda
          </span>
        </div>
      </div>

      {/* Browser Push Notification Opt-In / Status Bar (Admin only) */}
      {userRole !== 'Anggota' && browserNotifPermission !== 'unsupported' && (
        <div className="bg-white border border-neutral-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                browserNotifPermission === 'granted' && browserNotifEnabled
                  ? 'bg-emerald-100 text-[#064E3B]'
                  : browserNotifPermission === 'denied'
                  ? 'bg-red-100 text-red-700'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {browserNotifPermission === 'granted' && browserNotifEnabled ? (
                <BellRing className="w-4 h-4" />
              ) : browserNotifPermission === 'denied' || !browserNotifEnabled ? (
                <BellOff className="w-4 h-4" />
              ) : (
                <Bell className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-neutral-900">
                Notifikasi Langsung Perangkat (Web Notifications API)
              </div>
              <div className="text-[11px] text-neutral-600 truncate">
                {browserNotifPermission === 'granted'
                  ? browserNotifEnabled
                    ? 'Aktif: Anda akan menerima pemberitahuan pop-up perangkat saat ada pengajuan pendaftaran baru.'
                    : 'Dijeda: Pemberitahuan perangkat dimatikan sementara untuk sesi browser ini.'
                  : browserNotifPermission === 'denied'
                  ? 'Diblokir browser: Izinkan Notifikasi melalui pengaturan ikon gembok di bilah alamat browser.'
                  : 'Aktifkan agar admin langsung mendapat notifikasi saat pendaftar baru mengajukan formulir.'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {browserNotifPermission === 'default' && (
              <button
                type="button"
                onClick={async () => {
                  const res = await requestBrowserNotifications();
                  if (res === 'granted') {
                    testBrowserNotification();
                    setActionMessage({
                      type: 'success',
                      text: 'Notifikasi browser berhasil diaktifkan! Perangkat Anda kini siap menerima pemberitahuan pendaftaran baru.',
                    });
                  } else if (res === 'denied') {
                    setActionMessage({
                      type: 'error',
                      text: 'Izin notifikasi ditolak oleh browser. Aktifkan izin Notifikasi di pengaturan situs browser Anda.',
                    });
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-[#064E3B] hover:bg-[#053d2e] text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Aktifkan Notifikasi Browser</span>
              </button>
            )}

            {browserNotifPermission === 'granted' && (
              <>
                <button
                  type="button"
                  onClick={() => setBrowserNotifEnabled(!browserNotifEnabled)}
                  className={`px-3 py-1.5 rounded-lg font-semibold text-xs border cursor-pointer transition-colors ${
                    browserNotifEnabled
                      ? 'bg-emerald-50 text-[#064E3B] border-emerald-300 hover:bg-emerald-100'
                      : 'bg-neutral-100 text-neutral-700 border-neutral-300 hover:bg-neutral-200'
                  }`}
                >
                  {browserNotifEnabled ? 'Jeda Notifikasi' : 'Aktifkan Kembali'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ok = testBrowserNotification();
                    setActionMessage({
                      type: ok ? 'success' : 'error',
                      text: ok
                        ? 'Notifikasi uji coba berhasil dikirim ke perangkat Anda!'
                        : 'Tidak dapat menampilkan notifikasi uji coba. Periksa izin notifikasi OS/browser.',
                    });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-neutral-50 text-neutral-800 border border-neutral-300 font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Bell className="w-3.5 h-3.5 text-[#064E3B]" />
                  <span>Uji Notifikasi</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Notification Banner */}
      {actionMessage && (
        <div
          className={`p-4 rounded-lg flex items-center justify-between gap-3 text-xs sm:text-sm font-medium border shadow-xs ${
            actionMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
              : 'bg-red-50 text-red-900 border-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span>{actionMessage.text}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {actionMessage.type === 'success' && (
              <button
                onClick={() => setActiveTab('anggota')}
                className="px-3 py-1 bg-[#064E3B] hover:bg-[#043d2e] text-white rounded-md text-xs font-bold cursor-pointer transition-colors shadow-xs flex items-center gap-1"
              >
                <span>Lihat di Data Induk</span>
                <span>&rarr;</span>
              </button>
            )}
            <button onClick={() => setActionMessage(null)} className="text-neutral-500 hover:text-neutral-900 p-1 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Summary KPI Cards - Scoped to User's Role Jurisdiction (Klik untuk filter status) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setActiveFilterTab('Semua')}
          className={`text-left bg-white p-4 rounded-xl border shadow-2xs transition-all cursor-pointer ${
            activeFilterTab === 'Semua'
              ? 'border-[#064E3B] ring-2 ring-[#064E3B]/20'
              : 'border-neutral-200 hover:border-neutral-300'
          }`}
        >
          <div className="flex items-center justify-between text-neutral-500 mb-2">
            <span className="text-xs font-medium uppercase font-mono">Total Registrasi</span>
            <FileText className="w-4 h-4 text-neutral-400" />
          </div>
          <div className="text-2xl font-extrabold text-neutral-900 font-mono">{stats.total}</div>
          <div className="text-[11px] text-neutral-500 mt-1">
            {isKabupatenLevel ? 'Seluruh formulir pendaftaran masuk se-Kabupaten' : `Formulir di wilayah ${assignedKec?.nama_kecamatan || 'tugas Anda'}`}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveFilterTab('Menunggu')}
          className={`text-left bg-amber-50/60 p-4 rounded-xl border shadow-2xs transition-all cursor-pointer ${
            activeFilterTab === 'Menunggu'
              ? 'border-amber-600 ring-2 ring-amber-500/25'
              : 'border-amber-300 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between text-amber-800 mb-2">
            <span className="text-xs font-bold uppercase font-mono">Pending (Menunggu)</span>
            <Clock className="w-4 h-4 text-amber-600 animate-spin" style={{ animationDuration: '6s' }} />
          </div>
          <div className="text-2xl font-extrabold text-amber-900 font-mono">{stats.pending}</div>
          <div className="text-[11px] text-amber-700 font-medium mt-1">Perlu ditinjau dan diverifikasi</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveFilterTab('Disetujui')}
          className={`text-left bg-emerald-50/60 p-4 rounded-xl border shadow-2xs transition-all cursor-pointer ${
            activeFilterTab === 'Disetujui'
              ? 'border-emerald-600 ring-2 ring-emerald-500/25'
              : 'border-emerald-300 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between text-emerald-800 mb-2">
            <span className="text-xs font-bold uppercase font-mono">Disetujui</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-900 font-mono">{stats.approved}</div>
          <div className="text-[11px] text-emerald-700 font-medium mt-1">Tercatat aktif di Data Induk Anggota</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveFilterTab('Ditolak')}
          className={`text-left bg-red-50/60 p-4 rounded-xl border shadow-2xs transition-all cursor-pointer ${
            activeFilterTab === 'Ditolak'
              ? 'border-red-600 ring-2 ring-red-500/25'
              : 'border-red-200 hover:border-red-300'
          }`}
        >
          <div className="flex items-center justify-between text-red-800 mb-2">
            <span className="text-xs font-medium uppercase font-mono">Ditolak</span>
            <XCircle className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-2xl font-extrabold text-red-900 font-mono">{stats.rejected}</div>
          <div className="text-[11px] text-red-700 font-medium mt-1">Berkas belum lengkap / tidak sah</div>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-2xs space-y-4">
        {/* Status Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            {(['Menunggu', 'Disetujui', 'Ditolak', 'Semua'] as const).map((tab) => {
              const isActive = activeFilterTab === tab;
              const count =
                tab === 'Semua'
                  ? stats.total
                  : tab === 'Menunggu'
                  ? stats.pending
                  : tab === 'Disetujui'
                  ? stats.approved
                  : stats.rejected;
              const label =
                tab === 'Menunggu'
                  ? 'Pending (Menunggu)'
                  : tab === 'Semua'
                  ? 'Semua Status'
                  : tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveFilterTab(tab)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-2 ${
                    isActive
                      ? 'bg-[#064E3B] text-white shadow-xs'
                      : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                      isActive ? 'bg-emerald-900 text-emerald-200' : 'bg-neutral-200 text-neutral-800'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-mono text-neutral-500">
            Menampilkan <b>{filteredList.length}</b> permohonan
          </span>
        </div>

        {/* Inputs Filter & Search & Sort */}
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari berdasarkan NIK, Nama Lengkap, Desa, atau No. HP..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-neutral-200 rounded-lg text-xs font-mono focus:ring-2 focus:ring-[#064E3B] focus:border-transparent outline-none bg-neutral-50/50"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Filter className="w-4 h-4 text-neutral-400" />

            {/* Filter Status Pendaftaran Dropdown */}
            <select
              aria-label="Filter Status Pendaftaran"
              value={activeFilterTab}
              onChange={(e) => setActiveFilterTab(e.target.value as 'Semua' | 'Menunggu' | 'Disetujui' | 'Ditolak')}
              className="border border-neutral-200 rounded-lg text-xs font-mono py-2 px-3 focus:ring-2 focus:ring-[#064E3B] outline-none bg-white font-semibold text-neutral-800 cursor-pointer"
            >
              <option value="Menunggu">Status: Pending ({stats.pending})</option>
              <option value="Disetujui">Status: Disetujui ({stats.approved})</option>
              <option value="Ditolak">Status: Ditolak ({stats.rejected})</option>
              <option value="Semua">Status: Semua ({stats.total})</option>
            </select>

            {/* Filter Kecamatan: Dropdown untuk Kabupaten dengan Hitung Pendaftar */}
            {isKabupatenLevel ? (
              <select
                value={filterKecamatan}
                onChange={(e) => {
                  setFilterKecamatan(e.target.value);
                  setFilterDesa('all');
                }}
                className="border border-neutral-200 rounded-lg text-xs font-mono py-2 px-3 focus:ring-2 focus:ring-[#064E3B] outline-none bg-white font-semibold"
              >
                <option value="all">Semua Kecamatan ({kecamatanList.length} Kec)</option>
                {kecamatanList.map((k) => {
                  const cleanKec = k.id_kecamatan.replace(/\./g, '').trim();
                  const count = kecamatanCounts[cleanKec] || 0;
                  return (
                    <option key={k.id_kecamatan} value={k.id_kecamatan}>
                      Kec. {k.nama_kecamatan} {count > 0 ? `(${count})` : ''}
                    </option>
                  );
                })}
              </select>
            ) : (
              <div className="flex items-center gap-1.5 px-3 py-2 bg-amber-50 border border-amber-300 rounded-lg text-xs font-mono font-bold text-amber-900 shadow-2xs">
                <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>Kec. {assignedKec?.nama_kecamatan || userKecClean || 'Penugasan'}</span>
              </div>
            )}

            {/* Filter Desa: Tersedia jika Kecamatan terpilih atau untuk Admin_Kecamatan */}
            {(isKabupatenLevel ? filterKecamatan !== 'all' : isAdminKecamatan) && availableDesaList.length > 0 && (
              <select
                value={filterDesa}
                onChange={(e) => setFilterDesa(e.target.value)}
                className="border border-emerald-300 bg-emerald-50/50 text-emerald-950 font-semibold rounded-lg text-xs font-mono py-2 px-3 focus:ring-2 focus:ring-[#064E3B] outline-none"
              >
                <option value="all">Semua Desa ({availableDesaList.length} Desa)</option>
                {availableDesaList.map((d) => (
                  <option key={d.id_desa} value={d.id_desa}>
                    Desa {d.nama_desa}
                  </option>
                ))}
              </select>
            )}

            {/* Sort Controls */}
            <div className="flex items-center gap-1 bg-neutral-100 p-1 rounded-lg border border-neutral-200 text-xs font-mono">
              <SlidersHorizontal className="w-3.5 h-3.5 text-neutral-500 ml-1" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-transparent border-none text-xs font-mono font-semibold text-neutral-800 focus:outline-none cursor-pointer py-1"
              >
                <option value="tgl">Tgl Pendaftaran</option>
                <option value="nama">Nama Lengkap (A-Z)</option>
                <option value="kecamatan">Kecamatan & Desa</option>
                <option value="status">Status Verifikasi</option>
              </select>
              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                className="p-1 hover:bg-neutral-200 rounded text-neutral-700 cursor-pointer flex items-center justify-center transition-colors"
                title={sortOrder === 'asc' ? 'Urutan Naik (Ascending)' : 'Urutan Turun (Descending)'}
              >
                {sortOrder === 'asc' ? (
                  <ArrowUp className="w-3.5 h-3.5 text-emerald-700 font-bold" />
                ) : (
                  <ArrowDown className="w-3.5 h-3.5 text-emerald-700 font-bold" />
                )}
              </button>
            </div>

            {/* Lock Indicator untuk Admin Desa */}
            {isAdminDesa && assignedDesa && (
              <div className="flex items-center gap-1.5 px-3 py-2 bg-blue-50 border border-blue-300 rounded-lg text-xs font-mono font-bold text-blue-900 shadow-2xs">
                <Lock className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                <span>Desa {assignedDesa.nama_desa}</span>
              </div>
            )}
          </div>
        </div>

        {/* Quick Kecamatan Filter Chips Bar */}
        {isKabupatenLevel && activeKecamatanList.length > 0 && (
          <div className="pt-2 border-t border-neutral-100 flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-mono text-neutral-500 font-semibold mr-1 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-emerald-600" />
              <span>Quick Filter Kecamatan:</span>
            </span>
            <button
              onClick={() => {
                setFilterKecamatan('all');
                setFilterDesa('all');
              }}
              className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors cursor-pointer font-semibold ${
                filterKecamatan === 'all'
                  ? 'bg-[#064E3B] text-white shadow-2xs'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
            >
              Semua ({roleScopedList.filter((p) => activeFilterTab === 'Semua' || p.status_approval === activeFilterTab).length})
            </button>
            {activeKecamatanList.map((k) => {
              const cleanKec = k.id_kecamatan.replace(/\./g, '').trim();
              const count = kecamatanCounts[cleanKec] || 0;
              const isSelected = filterKecamatan === k.id_kecamatan;
              return (
                <button
                  key={k.id_kecamatan}
                  onClick={() => {
                    setFilterKecamatan(isSelected ? 'all' : k.id_kecamatan);
                    setFilterDesa('all');
                  }}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono transition-all cursor-pointer flex items-center gap-1 font-semibold ${
                    isSelected
                      ? 'bg-[#064E3B] text-white shadow-2xs'
                      : 'bg-emerald-50 text-emerald-900 border border-emerald-200/60 hover:bg-emerald-100'
                  }`}
                >
                  <span>Kec. {k.nama_kecamatan}</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[9.5px] ${isSelected ? 'bg-emerald-900 text-emerald-100' : 'bg-emerald-200 text-emerald-950 font-bold'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Table of Registrations */}
      <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs overflow-hidden">
        {/* Batch Action Bar - Muncul di Bagian Atas saat ada Checkbox Terpilih */}
        {visibleSelectedItems.length > 0 && (
          <div className="sticky top-16 z-20 px-4 py-3 bg-[#064E3B] text-white border-b border-emerald-700 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-900/90 border border-emerald-500/40 text-xs font-mono font-bold">
                <CheckSquare className="w-4 h-4 text-amber-300" />
                <span>{visibleSelectedItems.length} Formulir Dipilih</span>
              </div>
              {pendingSelectedItems.length > 0 && pendingSelectedItems.length !== visibleSelectedItems.length && (
                <span className="text-[11px] font-mono text-emerald-100 bg-emerald-800/70 px-2 py-0.5 rounded">
                  {pendingSelectedItems.length} berstatus Menunggu
                </span>
              )}
              {pendingSelectedItems.length === 0 && (canApprove || canReject) && (
                <span className="text-[11px] font-mono text-amber-200">
                  Tidak ada item berstatus Menunggu pada pilihan ini
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {canApprove && (
                <button
                  type="button"
                  disabled={pendingSelectedItems.length === 0 || isBatchProcessing}
                  onClick={() => setIsBatchApproveModalOpen(true)}
                  className="px-3 py-1.5 bg-white text-[#064E3B] hover:bg-emerald-50 disabled:opacity-45 disabled:cursor-not-allowed rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  title="Setujui semua formulir terpilih yang masih menunggu"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Setujui Terpilih ({pendingSelectedItems.length})</span>
                </button>
              )}

              {canReject && (
                <button
                  type="button"
                  disabled={pendingSelectedItems.length === 0 || isBatchProcessing}
                  onClick={() => {
                    setBatchRejectReason('');
                    setIsBatchRejectModalOpen(true);
                  }}
                  className="px-3 py-1.5 bg-red-600 hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                  title="Tolak semua formulir terpilih yang masih menunggu"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Tolak Terpilih ({pendingSelectedItems.length})</span>
                </button>
              )}

              {canDelete && (
                <button
                  type="button"
                  disabled={isBatchProcessing}
                  onClick={() => requestDelete(visibleSelectedItems)}
                  className="px-3 py-1.5 bg-red-950/60 hover:bg-red-800 text-red-100 border border-red-400/40 disabled:opacity-45 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Hapus semua formulir yang dipilih"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus ({visibleSelectedItems.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2.5 py-1.5 bg-emerald-800/80 hover:bg-emerald-700 text-emerald-100 rounded-lg text-xs font-mono font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                title="Batalkan semua pilihan"
              >
                <X className="w-3.5 h-3.5" />
                <span>Batal</span>
              </button>
            </div>
          </div>
        )}

        <div className="p-4 bg-neutral-50/80 border-b border-neutral-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold text-neutral-800 uppercase tracking-wider font-mono">
              Daftar Formulir Induk Perangkat Desa ({filteredList.length} Data)
            </h2>
            <span className="text-[11px] px-2 py-0.5 bg-neutral-200/80 rounded font-mono font-semibold text-neutral-700">
              Role: {userRole}
            </span>
          </div>
          <span className="text-[11px] text-neutral-500 font-mono">
            Tersimpan di tabel: <code className="bg-neutral-200/60 px-1 py-0.5 rounded text-neutral-800 font-semibold">pendaftaran_perangkat_desa</code>
          </span>
        </div>

        {filteredList.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-neutral-100 flex items-center justify-center mx-auto text-neutral-400">
              <ClipboardCheck className="w-7 h-7" />
            </div>
            <h3 className="text-sm font-bold text-neutral-800">Tidak ada data formulir pendaftaran</h3>
            <p className="text-xs text-neutral-500 max-w-md mx-auto">
              {isAdminKecamatan
                ? `Tidak ada pengajuan pendaftaran untuk wilayah Kecamatan ${assignedKec?.nama_kecamatan || ''} dengan kriteria yang dipilih.`
                : isAdminDesa
                ? `Tidak ada pengajuan pendaftaran untuk Desa ${assignedDesa?.nama_desa || ''}.`
                : activeFilterTab === 'Menunggu'
                ? 'Semua pengajuan pendaftaran telah diproses atau belum ada formulir baru yang masuk.'
                : 'Tidak ada data registrasi dengan kriteria pencarian yang dipilih.'}
            </p>
            {onOpenPublicForm && canInput && (
              <button
                onClick={onOpenPublicForm}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#064E3B] text-white rounded-lg text-xs font-bold hover:bg-emerald-900 transition-colors cursor-pointer mt-2"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Buka Formulir Pendaftaran</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-neutral-100 text-neutral-700 border-b border-neutral-200 uppercase tracking-wider font-bold">
                <tr>
                  <th className="p-3 w-10 text-center">
                    <input
                      ref={selectAllCheckboxRef}
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      aria-label="Pilih semua formulir"
                      title={allVisibleSelected ? 'Batalkan pilih semua' : 'Pilih semua formulir yang tampil'}
                      className="w-4 h-4 rounded border-neutral-300 text-[#064E3B] focus:ring-[#064E3B] cursor-pointer accent-[#064E3B]"
                    />
                  </th>
                  <th className="p-3 w-12 text-center">No</th>
                  <th className="p-3 w-28 text-center">Aksi Verifikasi</th>
                  <th
                    onClick={() => handleSortToggle('tgl')}
                    className="p-3 cursor-pointer hover:bg-neutral-200/80 transition-colors group select-none"
                    title="Klik untuk menyortir berdasarkan Tanggal Pendaftaran"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>NIK & Tgl Daftar</span>
                      {sortBy === 'tgl' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-[#064E3B]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#064E3B]" />
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSortToggle('nama')}
                    className="p-3 cursor-pointer hover:bg-neutral-200/80 transition-colors group select-none"
                    title="Klik untuk menyortir berdasarkan Nama Lengkap"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Nama Lengkap</span>
                      {sortBy === 'nama' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-[#064E3B]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#064E3B]" />
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSortToggle('kecamatan')}
                    className="p-3 cursor-pointer hover:bg-neutral-200/80 transition-colors group select-none"
                    title="Klik untuk menyortir berdasarkan Wilayah Kecamatan & Desa"
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Wilayah Tugas</span>
                      {sortBy === 'kecamatan' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-[#064E3B]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#064E3B]" />
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </div>
                  </th>
                  <th className="p-3">Jabatan</th>
                  <th className="p-3">Kontak</th>
                  <th
                    onClick={() => handleSortToggle('status')}
                    className="p-3 text-center cursor-pointer hover:bg-neutral-200/80 transition-colors group select-none"
                    title="Klik untuk menyortir berdasarkan Status Approval"
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <span>Status</span>
                      {sortBy === 'status' ? (
                        sortOrder === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-[#064E3B]" /> : <ArrowDown className="w-3.5 h-3.5 text-[#064E3B]" />
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {filteredList.map((item, index) => {
                  const isPending = item.status_approval === 'Menunggu';
                  const isApproved = item.status_approval === 'Disetujui';
                  const isRejected = item.status_approval === 'Ditolak';
                  const isChecked = selectedIds.includes(item.id_pendaftaran);
                  const isDropdownOpen = openDropdown?.item.id_pendaftaran === item.id_pendaftaran;

                  return (
                    <tr
                      key={item.id_pendaftaran}
                      className={`hover:bg-neutral-50 transition-colors ${
                        isChecked ? 'bg-emerald-50/60' : isPending ? 'bg-amber-50/20' : ''
                      }`}
                    >
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectRow(item.id_pendaftaran)}
                          aria-label={`Pilih ${item.nama_lengkap}`}
                          className="w-4 h-4 rounded border-neutral-300 text-[#064E3B] focus:ring-[#064E3B] cursor-pointer accent-[#064E3B]"
                        />
                      </td>
                      <td className="p-3 text-center text-neutral-400 font-bold">{index + 1}</td>
                      <td className="p-3 text-center">
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => handleToggleRowDropdown(e, item)}
                            aria-haspopup="menu"
                            aria-expanded={isDropdownOpen}
                            className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-all cursor-pointer shadow-2xs ${
                              isDropdownOpen
                                ? 'bg-[#064E3B] text-white border-[#064E3B]'
                                : 'bg-white text-neutral-800 border-neutral-300 hover:bg-neutral-100 hover:border-[#064E3B]/50'
                            }`}
                            title="Buka menu Aksi Verifikasi"
                          >
                            <MoreVertical className={`w-3.5 h-3.5 ${isDropdownOpen ? 'text-amber-300' : 'text-[#064E3B]'}`} />
                            <span>Aksi</span>
                            <ChevronDown
                              className={`w-3 h-3 transition-transform ${isDropdownOpen ? 'rotate-180 text-white' : 'text-neutral-500'}`}
                            />
                          </button>
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-neutral-900">{item.nik}</div>
                        <div className="text-[10px] text-neutral-500 flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3 text-neutral-400" />
                          <span>{item.tgl_pendaftaran ? item.tgl_pendaftaran.split(' ')[0] : '-'}</span>
                        </div>
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => setSelectedItem(item)}
                          title="Klik untuk membuka Detail Formulir Pendaftaran"
                          className="font-bold text-[#064E3B] hover:text-[#043d2e] hover:underline tracking-wide text-left cursor-pointer transition-colors"
                        >
                          {item.gelar_depan ? `${item.gelar_depan} ` : ''}
                          <span className="uppercase">{item.nama_lengkap}</span>
                          {item.gelar_belakang ? `, ${item.gelar_belakang}` : ''}
                        </button>
                        <div className="text-[10px] text-neutral-500">
                          {item.tempat_lahir}, {item.tanggal_lahir} ({item.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'})
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-neutral-900 flex items-center gap-1">
                          <Building2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>Desa {item.nama_desa || item.id_desa}</span>
                        </div>
                        <div className="text-[10px] text-neutral-500 ml-4">
                          Kec. {item.nama_kecamatan || item.id_kecamatan}
                        </div>
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 bg-neutral-100 text-neutral-800 rounded font-semibold text-[11px]">
                          {item.nama_jabatan || `Jabatan ID: ${item.id_jabatan}`}
                        </span>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1 text-neutral-700">
                          <Phone className="w-3 h-3 text-neutral-400" />
                          <span>{item.no_hp_wa}</span>
                        </div>
                        {item.email && (
                          <div className="flex items-center gap-1 text-[10px] text-neutral-500 mt-0.5 truncate max-w-[150px]">
                            <Mail className="w-3 h-3 text-neutral-400 shrink-0" />
                            <span className="truncate">{item.email}</span>
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        {isPending && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-100 text-amber-900 rounded-full font-bold text-[10px]">
                            <Clock className="w-3 h-3 animate-spin" style={{ animationDuration: '4s' }} />
                            <span>Menunggu</span>
                          </span>
                        )}
                        {isApproved && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-100 text-emerald-900 rounded-full font-bold text-[10px]">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            <span>Disetujui</span>
                          </span>
                        )}
                        {isRejected && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-red-100 text-red-900 rounded-full font-bold text-[10px]">
                            <XCircle className="w-3 h-3 text-red-600" />
                            <span>Ditolak</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Floating Condensed Dropdown Menu for Row Aksi Verifikasi */}
      {openDropdown && (
        <div
          ref={dropdownMenuRef}
          role="menu"
          style={{
            position: 'fixed',
            top: openDropdown.openUp ? undefined : openDropdown.top,
            bottom: openDropdown.openUp ? window.innerHeight - openDropdown.top : undefined,
            left: openDropdown.left,
          }}
          className="z-50 w-56 bg-white rounded-xl shadow-2xl border border-neutral-200 py-1.5 text-xs font-mono animate-in fade-in zoom-in-95"
        >
          <div className="px-3 py-2 border-b border-neutral-100 bg-neutral-50/70">
            <div className="font-bold text-neutral-900 truncate uppercase text-[11px]">
              {openDropdown.item.nama_lengkap}
            </div>
            <div className="text-[10px] text-neutral-500 flex items-center justify-between mt-0.5">
              <span>{openDropdown.item.nik}</span>
              <span
                className={`font-bold ${
                  openDropdown.item.status_approval === 'Menunggu'
                    ? 'text-amber-700'
                    : openDropdown.item.status_approval === 'Disetujui'
                    ? 'text-emerald-700'
                    : 'text-red-700'
                }`}
              >
                {openDropdown.item.status_approval}
              </span>
            </div>
          </div>

          <div className="p-1 space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setSelectedItem(openDropdown.item);
                setOpenDropdown(null);
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 rounded-lg transition-colors cursor-pointer font-semibold"
            >
              <Eye className="w-4 h-4 text-neutral-500 shrink-0" />
              <span>Lihat Detail Formulir</span>
            </button>

            {canEditData && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const target = openDropdown.item;
                  setOpenDropdown(null);
                  openEditModal(target);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left text-amber-800 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer font-bold"
              >
                <Pencil className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Edit Data Pendaftaran</span>
              </button>
            )}

            {openDropdown.item.status_approval === 'Menunggu' && canApprove && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setApprovingItem(openDropdown.item);
                    setCustomKta('');
                    setOpenDropdown(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left text-[#064E3B] hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer font-bold"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#064E3B] shrink-0" />
                  <span>Setujui & Terbitkan KTA</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setRejectingItem(openDropdown.item);
                    setRejectReason('');
                    setOpenDropdown(null);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer font-bold"
                >
                  <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>Tolak Pendaftaran</span>
                </button>
              </>
            )}

            {openDropdown.item.status_approval === 'Menunggu' && !canApprove && (
              <div className="px-2.5 py-1.5 text-[10px] text-neutral-400 italic flex items-center gap-1.5">
                <Lock className="w-3 h-3 shrink-0" />
                <span>Verifikasi PK / Kabupaten</span>
              </div>
            )}

            {openDropdown.item.status_approval === 'Disetujui' && openDropdown.item.no_hp_wa && (
              <button
                type="button"
                role="menuitem"
                disabled={isSendingWaNotif}
                onClick={async () => {
                  const target = openDropdown.item;
                  const member = fullMembers.find((m) => m.anggota.nik === target.nik);
                  const ktaStr = member?.keanggotaan?.no_kta || 'KTA PPDI REGISTERED';
                  setOpenDropdown(null);
                  await handleSendApprovalWhatsApp({
                    phone: target.no_hp_wa,
                    name: target.nama_lengkap,
                    noKta: ktaStr,
                    nik: target.nik,
                    idAnggota: member?.anggota.id_anggota,
                    desa: target.nama_desa || target.id_desa,
                    kecamatan: target.nama_kecamatan || target.id_kecamatan,
                  });
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left text-emerald-800 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer font-bold disabled:opacity-50"
              >
                <MessageSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {isFonnteWebhookActive(appSettings?.whatsappSettings)
                    ? 'Kirim Notif WA Otomatis'
                    : 'Kirim Notifikasi WA'}
                </span>
              </button>
            )}

            {canDelete && (
              <>
                <div className="my-1 border-t border-neutral-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const target = openDropdown.item;
                    setOpenDropdown(null);
                    requestDelete([target]);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer font-semibold"
                >
                  <Trash2 className="w-4 h-4 text-red-500 shrink-0" />
                  <span>Hapus Formulir</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal Detail Pendaftaran */}
      {selectedItem && (() => {
        const linkedMember = fullMembers.find((m) => m.anggota.nik === selectedItem.nik);
        const effectiveFoto = selectedItem.foto || linkedMember?.anggota.foto || '';
        const effectiveFileSk = selectedItem.file_sk || linkedMember?.jabatanTerkini?.file_sk || '';
        const effectiveTandaTangan =
          selectedItem.tanda_tangan || linkedMember?.jabatanTerkini?.tanda_tangan || '';
        const effectiveNoSk = selectedItem.no_sk_pengangkatan || linkedMember?.jabatanTerkini?.no_sk_pengangkatan || '-';
        const effectiveTglSk = selectedItem.tgl_sk_pengangkatan || linkedMember?.jabatanTerkini?.tgl_sk_pengangkatan || '-';
        const effectiveTmt = selectedItem.tmt_jabatan || linkedMember?.jabatanTerkini?.tmt_jabatan || '-';
        const photoSrc = getPhotoUrl(effectiveFoto, selectedItem.jenis_kelamin);
        const skUrl = getSkFileUrl(effectiveFileSk);
        const skKind = skUrl ? detectAttachmentKind(skUrl) : 'other';
        const ttdUrl = effectiveTandaTangan
          ? effectiveTandaTangan.startsWith('/') ||
            effectiveTandaTangan.startsWith('http') ||
            effectiveTandaTangan.startsWith('data:')
            ? effectiveTandaTangan
            : `/uploads/ttd/${effectiveTandaTangan}`
          : '';

        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden text-neutral-900">
              <div className="px-6 py-4 bg-[#064E3B] text-white flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold uppercase">Detail Formulir Induk Pendaftaran</h3>
                  <p className="text-xs text-emerald-200">ID Registrasi #{selectedItem.id_pendaftaran}</p>
                </div>
                <button
                  onClick={() => setSelectedItem(null)}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto font-mono text-xs">
                {/* Status Header */}
                <div className="p-3 rounded-lg border flex items-center justify-between bg-neutral-50">
                  <span className="font-semibold text-neutral-600">Status Pengajuan:</span>
                  <span
                    className={`font-bold px-2.5 py-1 rounded-full ${
                      selectedItem.status_approval === 'Menunggu'
                        ? 'bg-amber-100 text-amber-900'
                        : selectedItem.status_approval === 'Disetujui'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-red-100 text-red-900'
                    }`}
                  >
                    {selectedItem.status_approval}
                  </span>
                </div>

                {/* Biodata Section */}
                <div className="space-y-2 border-t pt-3">
                  <h4 className="font-bold text-neutral-700 uppercase tracking-wider text-[11px]">Biodata Perangkat Desa</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-2.5 bg-neutral-50 rounded border border-neutral-100">
                      <span className="text-neutral-500 block text-[10px]">Nama Lengkap (Tanpa Gelar)</span>
                      <span className="font-bold text-neutral-900 text-sm uppercase">
                        {selectedItem.nama_lengkap.toUpperCase()}
                      </span>
                      <div className="flex gap-2 mt-1 text-[10px] text-neutral-600">
                        <span>Gelar Depan: <b>{selectedItem.gelar_depan || '-'}</b></span>
                        <span>•</span>
                        <span>Gelar Belakang: <b>{selectedItem.gelar_belakang || '-'}</b></span>
                      </div>
                      {(selectedItem.gelar_depan || selectedItem.gelar_belakang) && (
                        <div className="text-[11px] text-emerald-800 font-semibold mt-1 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          {selectedItem.gelar_depan ? `${selectedItem.gelar_depan} ` : ''}
                          {selectedItem.nama_lengkap.toUpperCase()}
                          {selectedItem.gelar_belakang ? `, ${selectedItem.gelar_belakang}` : ''}
                        </div>
                      )}
                    </div>
                    <div className="p-2.5 bg-neutral-50 rounded border border-neutral-100">
                      <span className="text-neutral-500 block text-[10px]">NIK KTP (16 Digit)</span>
                      <span className="font-bold text-neutral-900 text-sm">{selectedItem.nik}</span>
                    </div>
                    <div className="p-2.5 bg-neutral-50 rounded border border-neutral-100">
                      <span className="text-neutral-500 block text-[10px]">Tempat, Tanggal Lahir</span>
                      <span className="font-semibold text-neutral-800">
                        {selectedItem.tempat_lahir}, {selectedItem.tanggal_lahir}
                      </span>
                    </div>
                    <div className="p-2.5 bg-neutral-50 rounded border border-neutral-100">
                      <span className="text-neutral-500 block text-[10px]">Jenis Kelamin</span>
                      <span className="font-semibold text-neutral-800">
                        {selectedItem.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'}
                      </span>
                    </div>
                    <div className="p-2.5 bg-neutral-50 rounded border border-neutral-100">
                      <span className="text-neutral-500 flex items-center gap-1 text-[10px]">
                        <GraduationCap className="w-3 h-3 text-[#064E3B]" />
                        <span>Pendidikan Terakhir</span>
                      </span>
                      <span className="font-bold text-neutral-900 flex items-center gap-1.5 flex-wrap">
                        <span>{selectedItem.pendidikan_terakhir || linkedMember?.anggota.pendidikan_terakhir || '-'}</span>
                        {(() => {
                          const pddkVal = (selectedItem.pendidikan_terakhir || linkedMember?.anggota.pendidikan_terakhir || '').toUpperCase();
                          const matchedJab = jabatanList.find((j) => Number(j.id_jabatan) === Number(selectedItem.id_jabatan));
                          const isStaf = isStafPerangkatDesaJabatan(
                            matchedJab || { id_jabatan: selectedItem.id_jabatan, nama_jabatan: selectedItem.nama_jabatan },
                            selectedItem.id_jabatan
                          );
                          if (isStaf && (pddkVal === 'SD' || pddkVal === 'SMP')) {
                            return (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-semibold">
                                Pengecualian Staf
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </span>
                    </div>
                    <div className="p-2.5 bg-neutral-50 rounded border border-neutral-100">
                      <span className="text-neutral-500 block text-[10px]">Agama / Status Pernikahan</span>
                      <span className="font-semibold text-neutral-800">
                        {selectedItem.agama || 'Islam'} • {selectedItem.status_pernikahan || 'Kawin'}
                      </span>
                    </div>
                    <div className="p-2.5 bg-neutral-50 rounded border border-neutral-100">
                      <span className="text-neutral-500 block text-[10px]">No. HP / WhatsApp</span>
                      <span className="font-semibold text-neutral-800">{selectedItem.no_hp_wa}</span>
                    </div>
                    <div className="p-2.5 bg-neutral-50 rounded border border-neutral-100">
                      <span className="text-neutral-500 block text-[10px]">Email</span>
                      <span className="font-semibold text-neutral-800">{selectedItem.email || '-'}</span>
                    </div>
                    {selectedItem.alamat_rumah && (
                      <div className="sm:col-span-2 p-2.5 bg-neutral-50 rounded border border-neutral-100">
                        <span className="text-neutral-500 block text-[10px]">Alamat Rumah</span>
                        <span className="font-semibold text-neutral-800">{selectedItem.alamat_rumah}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Penempatan Wilayah & Jabatan */}
                <div className="space-y-2 border-t pt-3">
                  <h4 className="font-bold text-neutral-700 uppercase tracking-wider text-[11px]">Penempatan & Formasi</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-2.5 bg-emerald-50/50 rounded border border-emerald-200">
                      <span className="text-emerald-800 block text-[10px]">Kecamatan</span>
                      <span className="font-bold text-emerald-950">
                        Kec. {selectedItem.nama_kecamatan || selectedItem.id_kecamatan}
                      </span>
                    </div>
                    <div className="p-2.5 bg-emerald-50/50 rounded border border-emerald-200">
                      <span className="text-emerald-800 block text-[10px]">Desa</span>
                      <span className="font-bold text-emerald-950">
                        Desa {selectedItem.nama_desa || selectedItem.id_desa}
                      </span>
                    </div>
                    <div className="sm:col-span-2 p-2.5 bg-neutral-50 rounded border border-neutral-100">
                      <span className="text-neutral-500 block text-[10px]">Jabatan Formasi</span>
                      <div className="flex items-center gap-2 flex-wrap mt-0.5">
                        <span className="font-bold text-neutral-900 text-sm">
                          {selectedItem.nama_jabatan || `Jabatan ID: ${selectedItem.id_jabatan}`}
                        </span>
                        {Number(selectedItem.id_jabatan) === 10 && selectedItem.periode && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-semibold">
                            Periode Ke-{selectedItem.periode}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* View Foto & Berkas SK Lampiran */}
                <div className="space-y-2 border-t pt-3">
                  <h4 className="font-bold text-neutral-700 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <FileCheck className="w-3.5 h-3.5 text-[#064E3B]" />
                    <span>Lampiran Foto & Berkas SK Pengangkatan</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Foto Resmi Preview Card */}
                    <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 flex gap-3 items-start">
                      <div className="relative group shrink-0">
                        <img
                          src={photoSrc}
                          alt={`Foto ${selectedItem.nama_lengkap}`}
                          onError={(e) => handleImageError(e, selectedItem.jenis_kelamin)}
                          onClick={() => {
                            if (effectiveFoto) {
                              setPreviewAttachment({
                                title: `Foto Resmi — ${selectedItem.nama_lengkap.toUpperCase()}`,
                                subtitle: `NIK: ${selectedItem.nik}`,
                                url: photoSrc,
                                kind: 'image',
                                fileName: getFileNameDisplay(effectiveFoto, `Foto_${selectedItem.nik}.jpg`),
                              });
                            }
                          }}
                          className={`w-20 h-24 object-cover rounded-lg border border-neutral-300 bg-white shadow-2xs ${
                            effectiveFoto ? 'cursor-pointer hover:opacity-90 transition-opacity' : ''
                          }`}
                        />
                        {effectiveFoto && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewAttachment({
                                title: `Foto Resmi — ${selectedItem.nama_lengkap.toUpperCase()}`,
                                subtitle: `NIK: ${selectedItem.nik}`,
                                url: photoSrc,
                                kind: 'image',
                                fileName: getFileNameDisplay(effectiveFoto, `Foto_${selectedItem.nik}.jpg`),
                              })
                            }
                            title="Perbesar Foto"
                            className="absolute bottom-1 right-1 p-1 rounded bg-black/65 text-white hover:bg-black/85 cursor-pointer"
                          >
                            <ZoomIn className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center gap-1 text-[11px] font-bold text-neutral-800">
                          <ImageIcon className="w-3.5 h-3.5 text-[#064E3B] shrink-0" />
                          <span>Foto Resmi</span>
                        </div>
                        {effectiveFoto ? (
                          <>
                            <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              Terlampir
                            </span>
                            <div className="text-[10px] text-neutral-500 truncate" title={effectiveFoto}>
                              {getFileNameDisplay(effectiveFoto, `Foto_${selectedItem.nik}.jpg`)}
                            </div>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewAttachment({
                                    title: `Foto Resmi — ${selectedItem.nama_lengkap.toUpperCase()}`,
                                    subtitle: `NIK: ${selectedItem.nik}`,
                                    url: photoSrc,
                                    kind: 'image',
                                    fileName: getFileNameDisplay(effectiveFoto, `Foto_${selectedItem.nik}.jpg`),
                                  })
                                }
                                className="px-2 py-1 bg-[#064E3B] hover:bg-[#043d2e] text-white rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Lihat Foto</span>
                              </button>
                              <a
                                href={photoSrc}
                                download={getFileNameDisplay(effectiveFoto, `Foto_${selectedItem.nik}.jpg`)}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2 py-1 bg-white hover:bg-neutral-100 text-neutral-700 border border-neutral-300 rounded text-[10px] font-bold flex items-center gap-1"
                              >
                                <Download className="w-3 h-3" />
                                <span>Unduh</span>
                              </a>
                            </div>
                          </>
                        ) : (
                          <>
                            <span className="inline-block px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                              Belum Diunggah
                            </span>
                            <p className="text-[10px] text-neutral-500 leading-relaxed">
                              Menampilkan avatar default. Foto dapat dilengkapi setelah disetujui.
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Berkas SK Pengangkatan Preview Card */}
                    <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 flex flex-col justify-between space-y-2">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1 text-[11px] font-bold text-neutral-800">
                            <FileText className="w-3.5 h-3.5 text-[#064E3B] shrink-0" />
                            <span>Berkas SK Pengangkatan</span>
                          </div>
                          {skUrl ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              Terlampir
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-neutral-200 text-neutral-600 text-[10px] font-semibold">
                              Kosong
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-1 text-[10px] bg-white p-2 rounded border border-neutral-200/80">
                          <div className="flex justify-between gap-2">
                            <span className="text-neutral-500">No. SK:</span>
                            <span className="font-bold text-neutral-900 truncate">{effectiveNoSk}</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-neutral-500">Tgl SK / TMT:</span>
                            <span className="font-semibold text-neutral-800">
                              {effectiveTglSk} / {effectiveTmt}
                            </span>
                          </div>
                        </div>

                        {skUrl ? (
                          <div className="flex items-center gap-2 pt-0.5">
                            {skKind === 'image' && (
                              <img
                                src={skUrl}
                                alt="Thumbnail SK"
                                onClick={() =>
                                  setPreviewAttachment({
                                    title: `Berkas SK — ${selectedItem.nama_lengkap.toUpperCase()}`,
                                    subtitle: `No. SK: ${effectiveNoSk}`,
                                    url: skUrl,
                                    kind: skKind,
                                    fileName: getFileNameDisplay(effectiveFileSk, `SK_${selectedItem.nik}.pdf`),
                                  })
                                }
                                className="w-10 h-10 object-cover rounded border border-neutral-300 cursor-pointer shrink-0 bg-white"
                              />
                            )}
                            <div className="text-[10px] text-neutral-600 truncate flex-1" title={effectiveFileSk}>
                              {getFileNameDisplay(effectiveFileSk, `SK_${selectedItem.nik}.pdf`)}
                            </div>
                          </div>
                        ) : (
                          <p className="text-[10px] text-neutral-500 italic">
                            File scan SK (PDF/Gambar) belum dilampirkan oleh pendaftar.
                          </p>
                        )}
                      </div>

                      {skUrl && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewAttachment({
                                title: `Berkas SK — ${selectedItem.nama_lengkap.toUpperCase()}`,
                                subtitle: `No. SK: ${effectiveNoSk}`,
                                url: skUrl,
                                kind: skKind,
                                fileName: getFileNameDisplay(effectiveFileSk, `SK_${selectedItem.nik}.pdf`),
                              })
                            }
                            className="px-2.5 py-1 bg-[#064E3B] hover:bg-[#043d2e] text-white rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Lihat Berkas SK</span>
                          </button>
                          <a
                            href={skUrl}
                            download={getFileNameDisplay(effectiveFileSk, `SK_${selectedItem.nik}.pdf`)}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 bg-white hover:bg-neutral-100 text-neutral-700 border border-neutral-300 rounded text-[10px] font-bold flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>Unduh / Tab Baru</span>
                          </a>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Tanda Tangan Digital Pemohon Card */}
                  <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-neutral-800">
                        <PenTool className="w-3.5 h-3.5 text-[#064E3B] shrink-0" />
                        <span>Tanda Tangan Digital Pemohon</span>
                        {ttdUrl ? (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            Terlampir
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-neutral-200 text-neutral-600 text-[10px] font-semibold">
                            Kosong
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-neutral-500">
                        {ttdUrl
                          ? 'Dibubuhkan langsung secara digital saat pengiriman formulir pendaftaran.'
                          : 'Pemohon belum menyertakan tanda tangan digital.'}
                      </p>
                      {ttdUrl && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewAttachment({
                                title: `Tanda Tangan Digital — ${selectedItem.nama_lengkap.toUpperCase()}`,
                                subtitle: `NIK: ${selectedItem.nik}`,
                                url: ttdUrl,
                                kind: 'image',
                                fileName: getFileNameDisplay(effectiveTandaTangan, `TTD_${selectedItem.nik}.png`),
                              })
                            }
                            className="px-2.5 py-1 bg-[#064E3B] hover:bg-[#043d2e] text-white rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Perbesar TTD</span>
                          </button>
                          <a
                            href={ttdUrl}
                            download={getFileNameDisplay(effectiveTandaTangan, `TTD_${selectedItem.nik}.png`)}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 bg-white hover:bg-neutral-100 text-neutral-700 border border-neutral-300 rounded text-[10px] font-bold flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>Unduh</span>
                          </a>
                        </div>
                      )}
                    </div>

                    {ttdUrl && (
                      <div
                        onClick={() =>
                          setPreviewAttachment({
                            title: `Tanda Tangan Digital — ${selectedItem.nama_lengkap.toUpperCase()}`,
                            subtitle: `NIK: ${selectedItem.nik}`,
                            url: ttdUrl,
                            kind: 'image',
                            fileName: getFileNameDisplay(effectiveTandaTangan, `TTD_${selectedItem.nik}.png`),
                          })
                        }
                        className="px-3 py-2 bg-white rounded-lg border border-neutral-300 flex items-center justify-center shrink-0 cursor-pointer hover:border-emerald-500 transition-colors"
                      >
                        <img
                          src={ttdUrl}
                          alt={`Tanda Tangan ${selectedItem.nama_lengkap}`}
                          className="h-14 w-auto max-w-[180px] object-contain"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Approval Log */}
                {selectedItem.tgl_approval && (
                  <div className="p-3 bg-neutral-100 rounded border border-neutral-200 space-y-1">
                    <span className="text-[10px] text-neutral-500 block">Riwayat Verifikasi:</span>
                    <div className="text-neutral-800">
                      Diproses pada: <b>{selectedItem.tgl_approval}</b> oleh <b>{selectedItem.approved_by || 'Admin'}</b>
                    </div>
                    {selectedItem.catatan_approval && (
                      <div className="text-neutral-600 mt-1 italic">
                        Catatan: "{selectedItem.catatan_approval}"
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="px-6 py-4 bg-neutral-50 border-t flex flex-wrap justify-end gap-2">
                <button
                  onClick={() => setSelectedItem(null)}
                  className="px-4 py-2 bg-neutral-200 hover:bg-neutral-300 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Tutup
                </button>
                {canEditData && (
                  <button
                    type="button"
                    onClick={() => openEditModal(selectedItem)}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <Pencil className="w-4 h-4" />
                    <span>Edit Data</span>
                  </button>
                )}
                {selectedItem.status_approval === 'Disetujui' && selectedItem.no_hp_wa && (
                  <button
                    type="button"
                    disabled={isSendingWaNotif}
                    onClick={async () => {
                      const member = fullMembers.find((m) => m.anggota.nik === selectedItem.nik);
                      const ktaStr = member?.keanggotaan?.no_kta || 'KTA PPDI REGISTERED';
                      await handleSendApprovalWhatsApp({
                        phone: selectedItem.no_hp_wa,
                        name: selectedItem.nama_lengkap,
                        noKta: ktaStr,
                        nik: selectedItem.nik,
                        idAnggota: member?.anggota.id_anggota,
                        desa: selectedItem.nama_desa || selectedItem.id_desa,
                        kecamatan: selectedItem.nama_kecamatan || selectedItem.id_kecamatan,
                      });
                    }}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                  >
                    <MessageSquare className="w-4 h-4 text-emerald-100" />
                    <span>
                      {isSendingWaNotif
                        ? 'Mengirim...'
                        : isFonnteWebhookActive(appSettings?.whatsappSettings)
                        ? 'Kirim Notif WA Otomatis'
                        : 'Kirim Notifikasi WA'}
                    </span>
                  </button>
                )}
                {selectedItem.status_approval === 'Menunggu' && canReject && (
                  <button
                    type="button"
                    onClick={() => {
                      setRejectingItem(selectedItem);
                      setRejectReason('');
                    }}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Tolak Permohonan</span>
                  </button>
                )}
                {selectedItem.status_approval === 'Menunggu' && canApprove && (
                  <button
                    type="button"
                    onClick={() => {
                      setApprovingItem(selectedItem);
                      setCustomKta('');
                    }}
                    className="px-4 py-2 bg-[#064E3B] hover:bg-[#043d2e] text-white rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Proses Approval</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Modal Edit Data Pendaftaran (Semua Tingkatan Admin Sesuai Wilayah) */}
      {editingItem && (
        <div className="fixed inset-0 z-[55] bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full overflow-hidden text-neutral-900 my-auto">
            <div className="px-6 py-4 bg-[#064E3B] text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold uppercase flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-amber-300" />
                  <span>Edit Data Formulir Pendaftaran</span>
                </h3>
                <p className="text-xs text-emerald-200 font-mono">
                  ID Registrasi #{editingItem.id_pendaftaran} • Perbaikan Data Salah Input ({userRole.replace(/_/g, ' ')})
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isSavingEdit && setEditingItem(null)}
                className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex flex-col max-h-[82vh]">
              <div className="p-6 space-y-5 overflow-y-auto font-mono text-xs">
                {editingItem.status_approval === 'Disetujui' && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      Pengajuan ini berstatus <b>Disetujui</b>. Perubahan di sini memperbarui arsip formulir pendaftaran.
                      Jika diperlukan, perbarui juga profil anggota aktif pada menu Data Induk Anggota.
                    </span>
                  </div>
                )}

                {editError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-800 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{editError}</span>
                  </div>
                )}

                {/* Bagian 1: Biodata & Identitas */}
                <div className="space-y-3">
                  <h4 className="font-bold text-neutral-700 uppercase tracking-wider text-[11px] border-b pb-1.5">
                    1. Biodata & Identitas Kependudukan
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">
                        NIK KTP (16 Digit) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        maxLength={16}
                        required
                        value={editForm.nik}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, nik: e.target.value.replace(/\D/g, '').slice(0, 16) }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">
                        Nama Lengkap (Tanpa Gelar) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.nama_lengkap}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, nama_lengkap: e.target.value.toUpperCase() }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white uppercase"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">Gelar Depan</label>
                      <input
                        type="text"
                        placeholder="Contoh: H., Drs., Ir."
                        value={editForm.gelar_depan}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, gelar_depan: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">Gelar Belakang</label>
                      <input
                        type="text"
                        placeholder="Contoh: S.IP., S.Pd., M.Si."
                        value={editForm.gelar_belakang}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, gelar_belakang: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">
                        Tempat Lahir <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.tempat_lahir}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, tempat_lahir: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">
                        Tanggal Lahir <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        required
                        value={editForm.tanggal_lahir}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, tanggal_lahir: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">
                        Jenis Kelamin <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={editForm.jenis_kelamin}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, jenis_kelamin: e.target.value === 'P' ? 'P' : 'L' }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      >
                        <option value="L">Laki-laki</option>
                        <option value="P">Perempuan</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">
                        Pendidikan Terakhir <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={editForm.pendidikan_terakhir}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, pendidikan_terakhir: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      >
                        <option value="SD">SD / Sederajat</option>
                        <option value="SMP">SMP / Sederajat</option>
                        <option value="SMA/SMK">SMA / SMK / Sederajat</option>
                        <option value="D1">D1 (Diploma)</option>
                        <option value="D2">D2 (Diploma)</option>
                        <option value="D3">D3 (Diploma)</option>
                        <option value="S1">D4/S1 (Sarjana)</option>
                        <option value="S2">S2 (Magister)</option>
                        <option value="S3">S3 (Doktor)</option>
                      </select>
                      {(() => {
                        const matchedJab = jabatanList.find((j) => Number(j.id_jabatan) === Number(editForm.id_jabatan));
                        const isStaf = isStafPerangkatDesaJabatan(matchedJab, editForm.id_jabatan);
                        return isStaf ? (
                          <p className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2 py-1">
                            Khusus <strong>Staf Perangkat Desa</strong>, tidak dibatasi minimal SMA/Sederajat (SD/SMP diperbolehkan).
                          </p>
                        ) : (
                          <p className="text-[10px] text-neutral-500">
                            Umumnya minimal SMA/Sederajat (dikecualikan untuk Staf Perangkat Desa).
                          </p>
                        );
                      })()}
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">Agama</label>
                      <select
                        value={editForm.agama}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, agama: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      >
                        <option value="Islam">Islam</option>
                        <option value="Kristen">Kristen</option>
                        <option value="Katolik">Katolik</option>
                        <option value="Hindu">Hindu</option>
                        <option value="Buddha">Buddha</option>
                        <option value="Konghucu">Konghucu</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">Status Pernikahan</label>
                      <select
                        value={editForm.status_pernikahan}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, status_pernikahan: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      >
                        <option value="Kawin">Kawin</option>
                        <option value="Belum Kawin">Belum Kawin</option>
                        <option value="Cerai Hidup">Cerai Hidup</option>
                        <option value="Cerai Mati">Cerai Mati</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">
                        No. HP / WhatsApp <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.no_hp_wa}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, no_hp_wa: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">Email</label>
                      <input
                        type="email"
                        value={editForm.email}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, email: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      />
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">Alamat Rumah</label>
                      <input
                        type="text"
                        value={editForm.alamat_rumah}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, alamat_rumah: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Bagian 2: Wilayah, Jabatan & SK */}
                <div className="space-y-3">
                  <h4 className="font-bold text-neutral-700 uppercase tracking-wider text-[11px] border-b pb-1.5">
                    2. Penempatan Wilayah, Jabatan & SK Pengangkatan
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">
                        Kecamatan <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={editForm.id_kecamatan}
                        disabled={isAdminKecamatan || isAdminDesa}
                        onChange={(e) => {
                          const nextKec = e.target.value;
                          const nextClean = nextKec.replace(/\./g, '').trim();
                          const firstDesa = desaList.find(
                            (d) => d.id_kecamatan.replace(/\./g, '').trim() === nextClean
                          );
                          setEditForm((prev) => ({
                            ...prev,
                            id_kecamatan: nextKec,
                            id_desa: firstDesa?.id_desa || '',
                          }));
                        }}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white disabled:bg-neutral-100 disabled:text-neutral-600"
                      >
                        <option value="">-- Pilih Kecamatan --</option>
                        {kecamatanList.map((k) => (
                          <option key={k.id_kecamatan} value={k.id_kecamatan}>
                            Kec. {k.nama_kecamatan}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">
                        Desa <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        value={editForm.id_desa}
                        disabled={isAdminDesa}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, id_desa: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white disabled:bg-neutral-100 disabled:text-neutral-600"
                      >
                        <option value="">-- Pilih Desa --</option>
                        {editAvailableDesaList.map((d) => (
                          <option key={d.id_desa} value={d.id_desa}>
                            Desa {d.nama_desa}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">
                        Jabatan Formasi <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={editForm.id_jabatan}
                        onChange={(e) => {
                          const nextJab = Number(e.target.value);
                          setEditForm((prev) => ({
                            ...prev,
                            id_jabatan: nextJab,
                            periode: nextJab === 10 ? (prev.periode || '1') : '',
                          }));
                        }}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      >
                        {jabatanList.map((j) => (
                          <option key={j.id_jabatan} value={j.id_jabatan}>
                            {j.nama_jabatan}
                          </option>
                        ))}
                      </select>
                    </div>
                    {Number(editForm.id_jabatan) === 10 && (
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-amber-800">
                          Periode Kepala Desa <span className="text-red-500">*</span>
                        </label>
                        <select
                          required
                          value={editForm.periode}
                          onChange={(e) => setEditForm((prev) => ({ ...prev, periode: e.target.value }))}
                          className="w-full px-3 py-2 border border-amber-400 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none bg-amber-50/40"
                        >
                          <option value="">-- Pilih Periode --</option>
                          <option value="1">Periode Ke-1</option>
                          <option value="2">Periode Ke-2</option>
                          <option value="3">Periode Ke-3</option>
                        </select>
                      </div>
                    )}
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">No. SK Pengangkatan</label>
                      <input
                        type="text"
                        value={editForm.no_sk_pengangkatan}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, no_sk_pengangkatan: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">Tanggal SK Pengangkatan</label>
                      <input
                        type="date"
                        value={editForm.tgl_sk_pengangkatan}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, tgl_sk_pengangkatan: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-neutral-700">TMT Jabatan</label>
                      <input
                        type="date"
                        value={editForm.tmt_jabatan}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, tmt_jabatan: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-[#064E3B] outline-none bg-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Bagian 3: Perbarui Lampiran (Opsional) */}
                <div className="space-y-3">
                  <h4 className="font-bold text-neutral-700 uppercase tracking-wider text-[11px] border-b pb-1.5">
                    3. Ganti Lampiran Foto / Berkas SK (Opsional)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 space-y-2">
                      <label className="text-[11px] font-bold text-neutral-700 block">Foto Resmi (JPG/PNG/WebP, maks 2MB)</label>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-neutral-100 border border-neutral-300 rounded-lg text-[11px] font-semibold cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#064E3B]" />
                        <span>Pilih Foto Baru</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleEditFotoUpload}
                          className="hidden"
                        />
                      </label>
                      <div className="text-[10px] text-neutral-500 truncate">
                        {editFotoFileName
                          ? `File baru: ${editFotoFileName}`
                          : editForm.foto
                          ? `Saat ini: ${getFileNameDisplay(editForm.foto, 'Foto terlampir')}`
                          : 'Belum ada foto'}
                      </div>
                    </div>

                    <div className="p-3 bg-neutral-50 rounded-lg border border-neutral-200 space-y-2">
                      <label className="text-[11px] font-bold text-neutral-700 block">Berkas SK Pengangkatan (PDF, maks 5MB)</label>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-neutral-100 border border-neutral-300 rounded-lg text-[11px] font-semibold cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#064E3B]" />
                        <span>Pilih Berkas SK (PDF)</span>
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={handleEditSkUpload}
                          className="hidden"
                        />
                      </label>
                      <div className="text-[10px] text-neutral-500 truncate">
                        {editSkFileName
                          ? `File baru: ${editSkFileName}`
                          : editForm.file_sk
                          ? `Saat ini: ${getFileNameDisplay(editForm.file_sk, 'SK terlampir')}`
                          : 'Belum ada berkas SK'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 bg-neutral-50 border-t flex justify-end gap-2">
                <button
                  type="button"
                  disabled={isSavingEdit}
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 bg-neutral-200 hover:bg-neutral-300 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-4 py-2 bg-[#064E3B] hover:bg-[#043d2e] text-white rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5 shadow-xs disabled:opacity-60"
                >
                  {isSavingEdit ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Simpan Perubahan</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Modal Pratinjau Foto & Berkas SK */}
      {previewAttachment && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewAttachment(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden text-neutral-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-[#064E3B] text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate">{previewAttachment.title}</h3>
                {previewAttachment.subtitle && (
                  <p className="text-[11px] text-emerald-200 font-mono truncate">{previewAttachment.subtitle}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewAttachment.url}
                  download={previewAttachment.fileName}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 bg-white text-[#064E3B] hover:bg-emerald-50 rounded-lg text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh / Buka</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(null)}
                  className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-neutral-900/5 p-4 overflow-auto flex items-center justify-center min-h-[360px]">
              {previewAttachment.kind === 'image' ? (
                <img
                  src={previewAttachment.url}
                  alt={previewAttachment.title}
                  className="max-w-full max-h-[72vh] object-contain rounded-lg shadow-md border border-neutral-200 bg-white"
                />
              ) : previewAttachment.kind === 'pdf' ? (
                <iframe
                  src={previewAttachment.url}
                  title={previewAttachment.title}
                  className="w-full h-[72vh] rounded-lg border border-neutral-300 bg-white"
                />
              ) : (
                <div className="text-center space-y-3 p-8 bg-white rounded-xl border border-neutral-200 max-w-md">
                  <FileText className="w-12 h-12 text-[#064E3B] mx-auto" />
                  <div className="text-sm font-bold text-neutral-900 break-all">{previewAttachment.fileName}</div>
                  <p className="text-xs text-neutral-500">
                    Format berkas ini tidak dapat dipratinjau langsung di browser. Silakan unduh atau buka di tab baru.
                  </p>
                  <a
                    href={previewAttachment.url}
                    download={previewAttachment.fileName}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#064E3B] hover:bg-[#043d2e] text-white rounded-lg text-xs font-bold"
                  >
                    <Download className="w-4 h-4" />
                    <span>Unduh Berkas</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Approval */}
      {approvingItem && (
        <div className="fixed inset-0 z-[55] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden text-neutral-900 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6 text-emerald-700" />
              </div>
              <div>
                <h3 className="text-base font-bold text-neutral-900">Setujui Pendaftaran Anggota?</h3>
                <p className="text-xs text-neutral-500">
                  Data akan diterbitkan ke Data Induk Anggota dan dibuatkan E-KTA resmi.
                </p>
              </div>
            </div>

            <div className="p-3 bg-neutral-50 rounded-lg border text-xs font-mono space-y-1">
              <div>
                Nama: <span className="font-bold text-neutral-900">{approvingItem.nama_lengkap.toUpperCase()}</span>
              </div>
              <div>
                NIK: <span className="font-bold text-neutral-900">{approvingItem.nik}</span>
              </div>
              <div>
                Wilayah: Desa {approvingItem.nama_desa || approvingItem.id_desa}, Kec. {approvingItem.nama_kecamatan}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-neutral-700 block">
                Nomor KTA PPDI (Opsional / Otomatis jika dikosongkan):
              </label>
              <input
                type="text"
                placeholder="Contoh: 32.04.05.2001.0008 (atau kosongkan)"
                value={customKta}
                onChange={(e) => setCustomKta(e.target.value)}
                className="w-full p-2.5 border border-neutral-300 rounded-lg font-mono text-xs focus:ring-2 focus:ring-[#064E3B] outline-none"
              />
              <span className="text-[10px] text-neutral-500">
                Sistem akan membuatkan nomor KTA otomatis sesuai kode wilayah jika kolom ini dibiarkan kosong.
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApprovingItem(null)}
                disabled={isApproving}
                className="px-4 py-2 bg-neutral-200 hover:bg-neutral-300 text-neutral-700 rounded-lg text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmApprove}
                disabled={isApproving}
                className="px-5 py-2 bg-[#064E3B] hover:bg-[#043d2e] text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-md disabled:opacity-50"
              >
                {isApproving ? 'Menyetujui...' : 'Ya, Setujui & Simpan ke Anggota'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Penolakan */}
      {rejectingItem && (
        <div className="fixed inset-0 z-[55] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden text-neutral-900 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <XCircle className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-neutral-900">Tolak Pengajuan Pendaftaran?</h3>
                <p className="text-xs text-neutral-500">
                  Pengajuan atas nama <b className="uppercase">{rejectingItem.nama_lengkap}</b> akan ditolak.
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-neutral-700 block">Alasan Penolakan / Catatan:</label>
              <textarea
                rows={3}
                placeholder="Contoh: NIK tidak valid atau SK Pengangkatan Kepala Desa belum dilampirkan..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full p-2.5 border border-neutral-300 rounded-lg text-xs focus:ring-2 focus:ring-red-500 outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectingItem(null)}
                disabled={isRejecting}
                className="px-4 py-2 bg-neutral-200 hover:bg-neutral-300 text-neutral-700 rounded-lg text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={isRejecting}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-md disabled:opacity-50"
              >
                {isRejecting ? 'Menolak...' : 'Konfirmasi Tolak'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Notifikasi WhatsApp Pasca Approval */}
      {approvedSuccessData && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden text-neutral-900 p-6 space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-emerald-100 flex items-center justify-center shrink-0 border border-emerald-300">
                <MessageSquare className="w-6 h-6 text-emerald-700" />
              </div>
              <div>
                <h3 className="text-base font-bold text-neutral-900">Pendaftaran Berhasil Disetujui!</h3>
                <p className="text-xs text-neutral-500">
                  Data telah diterbitkan ke Data Induk Anggota dan E-KTA resmi telah aktif.
                </p>
              </div>
            </div>

            <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-lg text-xs font-mono space-y-1.5">
              <div className="flex justify-between">
                <span className="text-neutral-500">Nama Anggota:</span>
                <span className="font-bold text-emerald-950 uppercase">{approvedSuccessData.nama}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Nomor KTA Digital:</span>
                <span className="font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">{approvedSuccessData.noKta}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">No. WhatsApp:</span>
                <span className="font-bold text-neutral-900">{approvedSuccessData.phone}</span>
              </div>
            </div>

            <p className="text-xs text-neutral-600 leading-relaxed">
              Kirimkan pesan konfirmasi resmi pengesahan keanggotaan dan nomor E-KTA langsung ke nomor WhatsApp anggota ini.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApprovedSuccessData(null)}
                className="px-4 py-2 bg-neutral-200 hover:bg-neutral-300 text-neutral-700 rounded-lg text-xs font-bold cursor-pointer"
              >
                Nanti Saja
              </button>
              <button
                type="button"
                disabled={isSendingWaNotif}
                onClick={async () => {
                  const res = await handleSendApprovalWhatsApp({
                    phone: approvedSuccessData.phone,
                    name: approvedSuccessData.nama,
                    noKta: approvedSuccessData.noKta,
                    nik: approvedSuccessData.nik,
                    desa: approvedSuccessData.desa,
                    kecamatan: approvedSuccessData.kecamatan,
                  });
                  if (res.success) {
                    setApprovedSuccessData(null);
                  }
                }}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow-md flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-4 h-4 text-emerald-100" />
                <span>
                  {isSendingWaNotif
                    ? 'Mengirim...'
                    : isFonnteWebhookActive(appSettings?.whatsappSettings)
                    ? 'Kirim Notif WA Otomatis'
                    : 'Kirim Notifikasi WA'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Batch Approval */}
      {isBatchApproveModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden text-neutral-900 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6 text-emerald-700" />
              </div>
              <div>
                <h3 className="text-base font-bold text-neutral-900">
                  Setujui {pendingSelectedItems.length} Pendaftaran Sekaligus?
                </h3>
                <p className="text-xs text-neutral-500">
                  Semua data terpilih berstatus Menunggu akan diterbitkan ke Data Induk Anggota dengan nomor E-KTA otomatis.
                </p>
              </div>
            </div>

            <div className="max-h-40 overflow-y-auto bg-neutral-50 rounded-lg border border-neutral-200 p-2.5 space-y-1.5 text-xs font-mono">
              {pendingSelectedItems.map((item, idx) => (
                <div key={item.id_pendaftaran} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-neutral-800 truncate uppercase">
                    {idx + 1}. {item.nama_lengkap}
                  </span>
                  <span className="text-neutral-500 shrink-0">{item.nik}</span>
                </div>
              ))}
            </div>

            {isBatchProcessing && batchProgress && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-mono text-emerald-900">
                Memproses persetujuan: <b>{batchProgress.current}</b> dari <b>{batchProgress.total}</b>...
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBatchApproveModalOpen(false)}
                disabled={isBatchProcessing}
                className="px-4 py-2 bg-neutral-200 hover:bg-neutral-300 text-neutral-700 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmBatchApprove}
                disabled={isBatchProcessing}
                className="px-5 py-2 bg-[#064E3B] hover:bg-[#043d2e] text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-md disabled:opacity-50"
              >
                {isBatchProcessing ? 'Memproses...' : `Ya, Setujui ${pendingSelectedItems.length} Data`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Batch Reject */}
      {isBatchRejectModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden text-neutral-900 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <XCircle className="w-6 h-6 text-red-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-neutral-900">
                  Tolak {pendingSelectedItems.length} Pendaftaran Sekaligus?
                </h3>
                <p className="text-xs text-neutral-500">
                  Masukkan catatan/alasan penolakan yang akan diterapkan pada data terpilih.
                </p>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-neutral-700 block">Alasan Penolakan Batch:</label>
              <textarea
                rows={3}
                placeholder="Contoh: Berkas SK Pengangkatan belum dilampirkan / NIK tidak sesuai..."
                value={batchRejectReason}
                onChange={(e) => setBatchRejectReason(e.target.value)}
                className="w-full p-2.5 border border-neutral-300 rounded-lg text-xs focus:ring-2 focus:ring-red-500 outline-none"
              />
            </div>

            {isBatchProcessing && batchProgress && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs font-mono text-red-900">
                Memproses penolakan: <b>{batchProgress.current}</b> dari <b>{batchProgress.total}</b>...
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsBatchRejectModalOpen(false)}
                disabled={isBatchProcessing}
                className="px-4 py-2 bg-neutral-200 hover:bg-neutral-300 text-neutral-700 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmBatchReject}
                disabled={isBatchProcessing}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-md disabled:opacity-50"
              >
                {isBatchProcessing ? 'Menolak...' : `Tolak ${pendingSelectedItems.length} Data`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus (Single & Batch) */}
      {deletingItems && deletingItems.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden text-neutral-900 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-red-600" />
              </div>
              <div>
                <h3 className="text-base font-bold text-neutral-900">
                  {deletingItems.length === 1
                    ? 'Hapus Formulir Pendaftaran?'
                    : `Hapus ${deletingItems.length} Formulir Terpilih?`}
                </h3>
                <p className="text-xs text-neutral-500">
                  Tindakan ini akan menghapus data formulir registrasi secara permanen dari database.
                </p>
              </div>
            </div>

            <div className="max-h-40 overflow-y-auto bg-neutral-50 rounded-lg border border-neutral-200 p-2.5 space-y-1 text-xs font-mono">
              {deletingItems.map((item, idx) => (
                <div key={item.id_pendaftaran} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-neutral-800 truncate uppercase">
                    {deletingItems.length > 1 ? `${idx + 1}. ` : ''}
                    {item.nama_lengkap}
                  </span>
                  <span className="text-neutral-500 shrink-0">{item.nik}</span>
                </div>
              ))}
            </div>

            {isBatchProcessing && batchProgress && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs font-mono text-red-900">
                Menghapus: <b>{batchProgress.current}</b> dari <b>{batchProgress.total}</b>...
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingItems(null)}
                disabled={isBatchProcessing}
                className="px-4 py-2 bg-neutral-200 hover:bg-neutral-300 text-neutral-700 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isBatchProcessing}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer shadow-md disabled:opacity-50"
              >
                {isBatchProcessing ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Corner Toast Notification Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[70] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
        >
          {toasts.map((toast) => {
            const isSuccess = toast.type === 'success';
            const isError = toast.type === 'error';
            return (
              <div
                key={toast.id}
                className={`pointer-events-auto rounded-xl shadow-2xl border bg-white p-3.5 flex items-start gap-3 transition-all animate-in fade-in slide-in-from-bottom-4 ${
                  isSuccess
                    ? 'border-emerald-300 ring-1 ring-emerald-500/15'
                    : isError
                    ? 'border-red-300 ring-1 ring-red-500/15'
                    : 'border-amber-300 ring-1 ring-amber-500/15'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                    isSuccess
                      ? 'bg-emerald-100 text-emerald-700'
                      : isError
                      ? 'bg-red-100 text-red-600'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {isSuccess ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : isError ? (
                    <AlertCircle className="w-4 h-4" />
                  ) : (
                    <XCircle className="w-4 h-4" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-neutral-900">{toast.title}</div>
                  <p className="text-[11px] text-neutral-600 mt-0.5 leading-relaxed">{toast.message}</p>
                  {toast.showDataIndukLink && (
                    <button
                      type="button"
                      onClick={() => {
                        dismissToast(toast.id);
                        setActiveTab('anggota');
                      }}
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#064E3B] hover:text-emerald-700 cursor-pointer"
                    >
                      <span>Lihat di Data Induk</span>
                      <span>&rarr;</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Tutup notifikasi"
                  className="p-1 text-neutral-400 hover:text-neutral-700 rounded-md hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

import React, { useState, useMemo, useEffect } from 'react';
import { usePPDI } from '../context/PPDIContext';
import { formatRupiah, formatDateIndo, resolveNilaiIuran } from '../utils/ppdiHelpers';
import {
  Wallet,
  CheckCircle,
  XCircle,
  Clock,
  Plus,
  Search,
  Filter,
  Phone,
  ArrowUpRight,
  X,
  CreditCard,
  Sliders,
  Calendar,
  RotateCcw,
  ArrowLeftRight,
} from 'lucide-react';
import { PermissionGate } from './PermissionGate';

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const toPeriodKey = (tahun: number, bulan: number) => tahun * 12 + (bulan - 1);

export const IuranView: React.FC = () => {
  const {
    fullMembers,
    iuranList,
    addIuran,
    verifyIuran,
    currentUser,
    hasPermission,
    appSettings,
    setActiveTab,
  } = usePPDI();
  const nilaiIuranDefault = resolveNilaiIuran(appSettings);
  const canOpenAppSettings = hasPermission('settings-app', 'view');

  const userKecId = currentUser?.id_kecamatan_scope || currentUser?.id_kecamatan;
  const userDesaId = currentUser?.id_desa;
  const userMemberId = currentUser?.id_anggota;
  const userRole = currentUser?.role || 'Anggota';

  // Scoped members for record payment modal
  const scopedMembers = useMemo(() => {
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

  // Scoped iuran list based on user role level
  const scopedIuranList = useMemo(() => {
    return iuranList.filter((i) => {
      const member = fullMembers.find((m) => m.anggota.id_anggota === i.id_anggota);
      if (userRole === 'Admin_Kecamatan' && userKecId) {
        return member?.kecamatan?.id_kecamatan === userKecId || member?.desa?.id_kecamatan === userKecId;
      }
      if (userRole === 'Admin_Desa' && userDesaId) {
        return member?.desa?.id_desa === userDesaId;
      }
      if (userRole === 'Anggota' && userMemberId) {
        return i.id_anggota === userMemberId;
      }
      return true;
    });
  }, [iuranList, fullMembers, userRole, userKecId, userDesaId, userMemberId]);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const [startTahun, setStartTahun] = useState<number>(currentYear);
  const [startBulan, setStartBulan] = useState<number>(1);
  const [endTahun, setEndTahun] = useState<number>(currentYear);
  const [endBulan, setEndBulan] = useState<number>(12);
  const [filterAllPeriods, setFilterAllPeriods] = useState<boolean>(false);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchMember, setSearchMember] = useState<string>('');

  // Dynamic available years from transactions + sensible window around current year
  const availableYears = useMemo(() => {
    const years = new Set<number>([
      currentYear - 2,
      currentYear - 1,
      currentYear,
      currentYear + 1,
      startTahun,
      endTahun,
    ]);
    scopedIuranList.forEach((item) => {
      if (Number.isFinite(item.tahun) && item.tahun > 1990) {
        years.add(item.tahun);
      }
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [scopedIuranList, currentYear, startTahun, endTahun]);

  // Range bounds normalized so filtering never breaks on inverted selection
  const rangeInfo = useMemo(() => {
    const startKey = toPeriodKey(startTahun, startBulan);
    const endKey = toPeriodKey(endTahun, endBulan);
    const isInverted = !filterAllPeriods && startKey > endKey;
    const minKey = Math.min(startKey, endKey);
    const maxKey = Math.max(startKey, endKey);

    let monthCount = maxKey - minKey + 1;
    let label = `${SHORT_MONTH_NAMES[startBulan - 1]} ${startTahun} – ${SHORT_MONTH_NAMES[endBulan - 1]} ${endTahun}`;

    if (filterAllPeriods) {
      if (scopedIuranList.length > 0) {
        const keys = scopedIuranList.map((i) => toPeriodKey(i.tahun, i.bulan));
        const txMin = Math.min(...keys);
        const txMax = Math.max(...keys);
        monthCount = Math.max(1, txMax - txMin + 1);
      } else {
        monthCount = 12;
      }
      label = 'Semua Periode';
    } else if (startTahun === endTahun && startBulan === endBulan) {
      label = `${MONTH_NAMES[startBulan - 1]} ${startTahun}`;
    } else if (isInverted) {
      const sY = Math.floor(minKey / 12);
      const sM = (minKey % 12) + 1;
      const eY = Math.floor(maxKey / 12);
      const eM = (maxKey % 12) + 1;
      label = `${SHORT_MONTH_NAMES[sM - 1]} ${sY} – ${SHORT_MONTH_NAMES[eM - 1]} ${eY}`;
    }

    return {
      isInverted,
      minKey,
      maxKey,
      monthCount,
      label,
    };
  }, [startTahun, startBulan, endTahun, endBulan, filterAllPeriods, scopedIuranList]);

  const applyPresetThisMonth = () => {
    setFilterAllPeriods(false);
    setStartTahun(currentYear);
    setStartBulan(currentMonth);
    setEndTahun(currentYear);
    setEndBulan(currentMonth);
  };

  const applyPresetLast3Months = () => {
    setFilterAllPeriods(false);
    const endK = toPeriodKey(currentYear, currentMonth);
    const startK = endK - 2;
    setStartTahun(Math.floor(startK / 12));
    setStartBulan((startK % 12) + 1);
    setEndTahun(currentYear);
    setEndBulan(currentMonth);
  };

  const applyPresetThisYear = () => {
    setFilterAllPeriods(false);
    setStartTahun(currentYear);
    setStartBulan(1);
    setEndTahun(currentYear);
    setEndBulan(12);
  };

  const handleSwapRange = () => {
    setStartTahun(endTahun);
    setStartBulan(endBulan);
    setEndTahun(startTahun);
    setEndBulan(startBulan);
  };

  const handleResetFilters = () => {
    setFilterAllPeriods(false);
    setStartTahun(currentYear);
    setStartBulan(1);
    setEndTahun(currentYear);
    setEndBulan(12);
    setFilterStatus('all');
    setSearchMember('');
  };

  const hasCustomFilter =
    filterAllPeriods ||
    startTahun !== currentYear ||
    startBulan !== 1 ||
    endTahun !== currentYear ||
    endBulan !== 12 ||
    filterStatus !== 'all' ||
    searchMember.trim() !== '';

  // Modal Record Payment
  const [showAddModal, setShowAddModal] = useState(false);
  const [inputMemberId, setInputMemberId] = useState(
    scopedMembers[0]?.anggota.id_anggota || fullMembers[0]?.anggota.id_anggota || ''
  );
  const [inputTahun, setInputTahun] = useState(currentYear);
  const [inputBulan, setInputBulan] = useState(currentMonth);
  const [inputJumlah, setInputJumlah] = useState(nilaiIuranDefault);
  const [inputBukti, setInputBukti] = useState('TRF_BJB_STRUK.png');
  const [inputCatatan, setInputCatatan] = useState('Iuran bulanan via transfer bank');

  useEffect(() => {
    setInputJumlah(nilaiIuranDefault);
  }, [nilaiIuranDefault]);

  // Transactions matching selected year-month range
  const rangedIuranList = useMemo(() => {
    if (filterAllPeriods) return scopedIuranList;
    return scopedIuranList.filter((i) => {
      const key = toPeriodKey(i.tahun, i.bulan);
      return key >= rangeInfo.minKey && key <= rangeInfo.maxKey;
    });
  }, [scopedIuranList, filterAllPeriods, rangeInfo.minKey, rangeInfo.maxKey]);

  // Computed summary for active period range
  const summary = useMemo(() => {
    const lunas = rangedIuranList.filter((i) => i.status_verifikasi === 'Lunas');
    const pending = rangedIuranList.filter((i) => i.status_verifikasi === 'Pending');
    const ditolak = rangedIuranList.filter((i) => i.status_verifikasi === 'Ditolak');

    const totalNominalLunas = lunas.reduce((acc, curr) => acc + Number(curr.jumlah || 0), 0);
    const totalNominalPending = pending.reduce((acc, curr) => acc + Number(curr.jumlah || 0), 0);

    const expectedTransactions = scopedMembers.length * rangeInfo.monthCount;
    const complianceRate =
      expectedTransactions > 0 ? Math.min(100, Math.round((lunas.length / expectedTransactions) * 100)) : 0;

    return {
      totalTransaksi: rangedIuranList.length,
      lunasCount: lunas.length,
      pendingCount: pending.length,
      ditolakCount: ditolak.length,
      totalNominalLunas,
      totalNominalPending,
      complianceRate,
    };
  }, [rangedIuranList, scopedMembers.length, rangeInfo.monthCount]);

  // Combined iuran rows
  const displayRows = useMemo(() => {
    const q = searchMember.trim().toLowerCase();
    return rangedIuranList
      .filter((i) => (filterStatus === 'all' ? true : i.status_verifikasi === filterStatus))
      .map((i) => {
        const member = fullMembers.find((m) => m.anggota.id_anggota === i.id_anggota);
        return {
          ...i,
          member,
        };
      })
      .filter((item) => {
        if (!q) return true;
        return (
          item.member?.anggota.nama_lengkap.toLowerCase().includes(q) ||
          item.member?.anggota.nik.toLowerCase().includes(q) ||
          (item.member?.keanggotaan?.no_kta || '').toLowerCase().includes(q) ||
          (item.member?.desa?.nama_desa || '').toLowerCase().includes(q) ||
          (item.member?.kecamatan?.nama_kecamatan || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const periodDiff = toPeriodKey(b.tahun, b.bulan) - toPeriodKey(a.tahun, a.bulan);
        if (periodDiff !== 0) return periodDiff;
        return (b.tgl_bayar || '').localeCompare(a.tgl_bayar || '');
      });
  }, [rangedIuranList, filterStatus, searchMember, fullMembers]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addIuran({
      id_anggota: inputMemberId,
      tahun: inputTahun,
      bulan: inputBulan,
      jumlah: inputJumlah,
      tgl_bayar: new Date().toISOString().replace('T', ' ').slice(0, 19),
      bukti_trf: inputBukti,
      status_verifikasi: currentUser?.role !== 'Anggota' ? 'Lunas' : 'Pending',
      catatan: inputCatatan,
    });
    setShowAddModal(false);
  };

  const monthNames = MONTH_NAMES;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-neutral-200 gap-3">
        <div>
          <h1 className="text-xl font-bold text-neutral-900 tracking-tight">
            Kas & Iuran Anggota PPDI Kab. Bandung
          </h1>
          <p className="text-xs text-neutral-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Pengelolaan iuran wajib organisasi <strong className="text-neutral-800">{formatRupiah(nilaiIuranDefault)} / bulan</strong> untuk dana advokasi dan operasional
            </span>
            {canOpenAppSettings && (
              <button
                type="button"
                onClick={() => setActiveTab('settings-app')}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 hover:text-emerald-950 underline underline-offset-2 cursor-pointer"
              >
                <Sliders className="w-3 h-3" />
                <span>Ubah di Setting Aplikasi</span>
              </button>
            )}
          </p>
        </div>

        <PermissionGate module="iuran" action="create">
          <button
            onClick={() => {
              setInputJumlah(nilaiIuranDefault);
              setShowAddModal(true);
            }}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Setoran Iuran</span>
          </button>
        </PermissionGate>
      </div>

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-white rounded-xl border border-neutral-200">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span className="truncate">Kas Masuk Terverifikasi</span>
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="text-2xl font-bold text-neutral-900 tabular-nums">
            {formatRupiah(summary.totalNominalLunas)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-2">
            {summary.lunasCount} transaksi · {rangeInfo.label}
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-neutral-200">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Menunggu Verifikasi Bendahara</span>
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="text-2xl font-bold text-amber-900 tabular-nums">
            {formatRupiah(summary.totalNominalPending)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-2">
            {summary.pendingCount} bukti transfer perlu validasi
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-neutral-200">
          <div className="flex items-center justify-between text-neutral-500 text-xs mb-1">
            <span>Rata-rata Kepatuhan Bulanan</span>
            <Wallet className="w-4 h-4 text-neutral-600 shrink-0" />
          </div>
          <div className="text-2xl font-bold text-neutral-900 tabular-nums">
            {summary.complianceRate}%
          </div>
          <div className="text-[11px] text-neutral-500 mt-2">
            {rangeInfo.monthCount} bln · {formatRupiah(nilaiIuranDefault)} / Anggota / Bln
          </div>
        </div>
      </div>

      {/* Filter Rentang Periode (Tahun & Bulan), Status, dan Pencarian */}
      <div className="bg-white p-4 rounded-xl border border-neutral-200 space-y-3 text-xs">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          {/* Range Inputs */}
          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className="flex items-center gap-1 text-[11px] font-semibold text-neutral-600 mb-1">
                <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                <span>Dari Periode</span>
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Bulan Awal"
                  value={startBulan}
                  onChange={(e) => {
                    setFilterAllPeriods(false);
                    setStartBulan(Number(e.target.value));
                  }}
                  className="bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 font-medium focus:outline-hidden focus:ring-1 focus:ring-emerald-700"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={idx} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Tahun Awal"
                  value={startTahun}
                  onChange={(e) => {
                    setFilterAllPeriods(false);
                    setStartTahun(Number(e.target.value));
                  }}
                  className="bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 font-medium font-mono focus:outline-hidden focus:ring-1 focus:ring-emerald-700"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <span className="pb-2 text-neutral-400 font-semibold select-none">s/d</span>

            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                Sampai Periode
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Bulan Akhir"
                  value={endBulan}
                  onChange={(e) => {
                    setFilterAllPeriods(false);
                    setEndBulan(Number(e.target.value));
                  }}
                  className="bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 font-medium focus:outline-hidden focus:ring-1 focus:ring-emerald-700"
                >
                  {MONTH_NAMES.map((m, idx) => (
                    <option key={idx} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Tahun Akhir"
                  value={endTahun}
                  onChange={(e) => {
                    setFilterAllPeriods(false);
                    setEndTahun(Number(e.target.value));
                  }}
                  className="bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 font-medium font-mono focus:outline-hidden focus:ring-1 focus:ring-emerald-700"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                Status
              </label>
              <select
                aria-label="Pilih Status Verifikasi"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs text-neutral-800 focus:outline-hidden focus:ring-1 focus:ring-emerald-700"
              >
                <option value="all">Semua Status</option>
                <option value="Lunas">Lunas</option>
                <option value="Pending">Pending</option>
                <option value="Ditolak">Ditolak</option>
              </select>
            </div>
          </div>

          {/* Search input */}
          <div className="w-full lg:w-72">
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Cari Anggota / Wilayah
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Nama, NIK, No. KTA, Desa, Kec..."
                value={searchMember}
                onChange={(e) => setSearchMember(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-900 focus:outline-hidden focus:ring-1 focus:ring-emerald-700"
              />
            </div>
          </div>
        </div>

        {/* Inverted range alert */}
        {rangeInfo.isInverted && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
            <span>
              Periode awal melebihi periode akhir. Rentang sementara disesuaikan otomatis ke <strong>{rangeInfo.label}</strong>.
            </span>
            <button
              type="button"
              onClick={handleSwapRange}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-950 font-semibold cursor-pointer"
            >
              <ArrowLeftRight className="w-3 h-3" />
              <span>Tukar Rentang</span>
            </button>
          </div>
        )}

        {/* Quick presets + result count */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-neutral-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-neutral-500 mr-1">Pintasan:</span>
            <button
              type="button"
              onClick={applyPresetThisMonth}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                !filterAllPeriods &&
                startTahun === currentYear &&
                endTahun === currentYear &&
                startBulan === currentMonth &&
                endBulan === currentMonth
                  ? 'bg-emerald-800 text-white border-emerald-800'
                  : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-emerald-50 hover:border-emerald-300'
              }`}
            >
              Bulan Ini
            </button>
            <button
              type="button"
              onClick={applyPresetLast3Months}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium border bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-emerald-50 hover:border-emerald-300 transition-colors cursor-pointer"
            >
              3 Bln Terakhir
            </button>
            <button
              type="button"
              onClick={applyPresetThisYear}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                !filterAllPeriods &&
                startTahun === currentYear &&
                endTahun === currentYear &&
                startBulan === 1 &&
                endBulan === 12
                  ? 'bg-emerald-800 text-white border-emerald-800'
                  : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-emerald-50 hover:border-emerald-300'
              }`}
            >
              Tahun {currentYear}
            </button>
            <button
              type="button"
              onClick={() => setFilterAllPeriods(true)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                filterAllPeriods
                  ? 'bg-emerald-800 text-white border-emerald-800'
                  : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-emerald-50 hover:border-emerald-300'
              }`}
            >
              Semua Periode
            </button>
            {hasCustomFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer ml-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div className="text-[11px] text-neutral-500">
            Menampilkan <strong className="text-neutral-800">{displayRows.length}</strong> transaksi ({rangeInfo.label})
          </div>
        </div>
      </div>

      {/* Transaction Table */}
      <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 font-semibold">
                <th className="py-3 px-4">Nama Perangkat Desa</th>
                <th className="py-3 px-4">Wilayah Desa</th>
                <th className="py-3 px-4">Periode Iuran</th>
                <th className="py-3 px-4">Nominal</th>
                <th className="py-3 px-4">Tanggal Setor</th>
                <th className="py-3 px-4">Bukti Transfer</th>
                <th className="py-3 px-4 text-center">Status Verifikasi</th>
                <th className="py-3 px-4 text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 text-neutral-800">
              {displayRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center text-neutral-500">
                    <div className="space-y-2">
                      <p className="font-medium text-neutral-600">
                        Tidak ada transaksi iuran pada periode <strong>{rangeInfo.label}</strong>
                        {filterStatus !== 'all' ? ` dengan status ${filterStatus}` : ''}
                        {searchMember.trim() ? ` untuk pencarian "${searchMember.trim()}"` : ''}.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {!filterAllPeriods && (
                          <button
                            type="button"
                            onClick={() => setFilterAllPeriods(true)}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer"
                          >
                            Tampilkan Semua Periode
                          </button>
                        )}
                        {hasCustomFilter && (
                          <button
                            type="button"
                            onClick={handleResetFilters}
                            className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-neutral-100 text-neutral-700 border border-neutral-200 hover:bg-neutral-200 cursor-pointer"
                          >
                            Reset Filter
                          </button>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                displayRows.map((row) => (
                  <tr key={row.id_iuran} className="hover:bg-neutral-50/70 transition-colors">
                    <td className="py-3 px-4 font-semibold text-neutral-900 uppercase tracking-tight">
                      {row.member?.anggota.nama_lengkap.toUpperCase() || 'ANGGOTA'}
                      <div className="text-[11px] font-mono font-normal text-neutral-500">
                        {row.member?.keanggotaan?.no_kta || 'KTA -'}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div>Desa {row.member?.desa?.nama_desa}</div>
                      <div className="text-[11px] text-neutral-500">
                        Kec. {row.member?.kecamatan?.nama_kecamatan}
                      </div>
                    </td>

                    <td className="py-3 px-4 font-medium">
                      {monthNames[row.bulan - 1]} {row.tahun}
                    </td>

                    <td className="py-3 px-4 font-mono font-semibold tabular-nums text-neutral-900">
                      {formatRupiah(row.jumlah)}
                    </td>

                    <td className="py-3 px-4 text-neutral-600">
                      {row.tgl_bayar}
                    </td>

                    <td className="py-3 px-4">
                      <span className="font-mono text-[11px] text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {row.bukti_trf || 'TRF_BANK.png'}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-sm font-semibold text-[11px] ${
                          row.status_verifikasi === 'Lunas'
                            ? 'bg-emerald-50 text-emerald-800'
                            : row.status_verifikasi === 'Pending'
                            ? 'bg-amber-50 text-amber-800'
                            : 'bg-red-50 text-red-800'
                        }`}
                      >
                        {row.status_verifikasi}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right">
                      {row.status_verifikasi === 'Pending' ? (
                        <PermissionGate module="iuran" action="update" fallback={<span className="text-neutral-400 text-[11px]">-</span>}>
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => verifyIuran(row.id_iuran, 'Lunas')}
                              className="px-2 py-1 bg-emerald-800 text-white rounded text-[11px] font-semibold hover:bg-emerald-900 cursor-pointer"
                            >
                              Setujui
                            </button>
                            <button
                              onClick={() => verifyIuran(row.id_iuran, 'Ditolak')}
                              className="px-2 py-1 bg-neutral-200 text-neutral-700 rounded text-[11px] hover:bg-neutral-300 cursor-pointer"
                            >
                              Tolak
                            </button>
                          </div>
                        </PermissionGate>
                      ) : (
                        <span className="text-neutral-400 text-[11px]">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6 border border-neutral-200 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-200">
              <h3 className="font-bold text-neutral-900 text-sm">Catat Pembayaran Iuran</h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 text-neutral-400 hover:text-neutral-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3">
              <div>
                <label className="block text-neutral-700 font-medium mb-1">Perangkat Desa</label>
                <select
                  value={inputMemberId}
                  onChange={(e) => setInputMemberId(e.target.value)}
                  className="w-full p-2 border border-neutral-300 rounded-lg"
                >
                  {scopedMembers.map((m) => (
                    <option key={m.anggota.id_anggota} value={m.anggota.id_anggota}>
                      {m.anggota.nama_lengkap.toUpperCase()} (Desa {m.desa?.nama_desa})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-neutral-700 font-medium mb-1">Tahun</label>
                  <input
                    type="number"
                    value={inputTahun}
                    onChange={(e) => setInputTahun(Number(e.target.value))}
                    className="w-full p-2 border border-neutral-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-neutral-700 font-medium mb-1">Bulan</label>
                  <select
                    value={inputBulan}
                    onChange={(e) => setInputBulan(Number(e.target.value))}
                    className="w-full p-2 border border-neutral-300 rounded-lg"
                  >
                    {monthNames.map((m, idx) => (
                      <option key={idx} value={idx + 1}>
                        {m} ({idx + 1})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-neutral-700 font-medium">Nominal Iuran (Rp)</label>
                  <button
                    type="button"
                    onClick={() => setInputJumlah(nilaiIuranDefault)}
                    className="text-[10px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                  >
                    Sesuai Setting: {formatRupiah(nilaiIuranDefault)}
                  </button>
                </div>
                <input
                  type="number"
                  min={1}
                  value={inputJumlah}
                  onChange={(e) => setInputJumlah(Number(e.target.value))}
                  className="w-full p-2 border border-neutral-300 rounded-lg font-mono"
                  required
                />
              </div>

              <div>
                <label className="block text-neutral-700 font-medium mb-1">Nama Bukti Transfer</label>
                <input
                  type="text"
                  value={inputBukti}
                  onChange={(e) => setInputBukti(e.target.value)}
                  placeholder="TRF_BJB_STRUK.png"
                  className="w-full p-2 border border-neutral-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block text-neutral-700 font-medium mb-1">Catatan</label>
                <input
                  type="text"
                  value={inputCatatan}
                  onChange={(e) => setInputCatatan(e.target.value)}
                  className="w-full p-2 border border-neutral-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3 py-1.5 bg-neutral-100 text-neutral-700 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-emerald-800 text-white font-semibold rounded-lg hover:bg-emerald-900 cursor-pointer"
                >
                  Simpan Pembayaran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

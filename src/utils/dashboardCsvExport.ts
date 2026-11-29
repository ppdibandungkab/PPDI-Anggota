import { AnggotaFullDetail } from '../types/ppdi';
import { WilayahStatRow } from './pdfWilayahExport';
import { parseCalendarDateParts } from './ppdiHelpers';

export interface DashboardCsvExportParams {
  appName: string;
  roleScopeLabel: string;
  printedBy: string;
  totalAnggota: number;
  anggotaAktifCount: number;
  purnaTugasCount: number;
  archivedPurnaCount: number;
  ktaAktifCount: number;
  ktaPendingCount: number;
  ktaPercentage: number;
  totalIuranTerkumpul: number;
  pendingIuranCount: number;
  retirement18MonthsCount: number;
  retirementKritisCount: number;
  retirementSiagaCount: number;
  retirementWaspadaCount: number;
  totalRegistrasi: number;
  pendingApprovalCount: number;
  approvedPendaftaranCount: number;
  rejectedPendaftaranCount: number;
  lakiLakiCount: number;
  perempuanCount: number;
  pendidikanSummary: Array<{ label: string; count: number }>;
  wilayahStatRows: WilayahStatRow[];
  jabatanChartData: Array<{ nama: string; jumlah: number }>;
  masaKerjaChartData: Array<{ kategori: string; jumlah: number }>;
  members: AnggotaFullDetail[];
}

const BULAN_LENGKAP = [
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

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvRow(cells: Array<string | number | null | undefined>): string {
  return cells.map(escapeCsvCell).join(',');
}

function computeMonthlyGrowthRows(
  members: AnggotaFullDetail[]
): Array<{ periode: string; baru: number; kumulatif: number }> {
  const countsByMonth: Record<string, number> = {};
  const now = new Date();
  const currentYear = now.getFullYear();

  members.forEach((m) => {
    const rawDate = m.keanggotaan?.tgl_bergabung || m.anggota.created_at;
    const parts = parseCalendarDateParts(rawDate);
    if (!parts || parts.year < 1990 || parts.year > currentYear + 1) return;
    const key = `${parts.year}-${String(parts.month).padStart(2, '0')}`;
    countsByMonth[key] = (countsByMonth[key] || 0) + 1;
  });

  const months: Array<{ year: number; month: number }> = [];
  for (let offset = 11; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    months.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }

  const firstKey = `${months[0].year}-${String(months[0].month).padStart(2, '0')}`;
  let runningCumulative = 0;
  Object.entries(countsByMonth).forEach(([k, val]) => {
    if (k < firstKey) runningCumulative += val;
  });

  return months.map(({ year, month }) => {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    const baru = countsByMonth[key] || 0;
    runningCumulative += baru;
    return {
      periode: `${BULAN_LENGKAP[month - 1]} ${year}`,
      baru,
      kumulatif: runningCumulative,
    };
  });
}

/**
 * Mengekspor seluruh ringkasan statistik Dashboard ke file CSV berformat UTF-8 BOM
 * agar kompatibel langsung dengan Microsoft Excel, Google Sheets, dan LibreOffice Calc.
 */
export function exportDashboardDataToCSV(params: DashboardCsvExportParams): string {
  const now = new Date();
  const dateTag = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const timestampIndo = now.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const lines: string[] = [];

  // Header metadata
  lines.push(toCsvRow(['LAPORAN DATA STATISTIK DASHBOARD', params.appName]));
  lines.push(toCsvRow(['Cakupan Wilayah', params.roleScopeLabel]));
  lines.push(toCsvRow(['Diekspor Oleh', params.printedBy]));
  lines.push(toCsvRow(['Tanggal Ekspor', `${timestampIndo} WIB`]));
  lines.push('');

  // Bagian 1: Ringkasan KPI Keanggotaan & Registrasi
  lines.push(toCsvRow(['BAGIAN 1: RINGKASAN KPI KEANGGOTAAN & REGISTRASI']));
  lines.push(toCsvRow(['Indikator', 'Nilai', 'Satuan / Keterangan']));
  lines.push(toCsvRow(['Total Perangkat Terdata', params.totalAnggota, 'Orang']));
  lines.push(toCsvRow(['Anggota Berstatus Aktif', params.anggotaAktifCount, 'Orang']));
  lines.push(toCsvRow(['Anggota Purna Tugas (Total)', params.purnaTugasCount, 'Orang']));
  lines.push(toCsvRow(['Anggota Purna Tugas Diarsipkan', params.archivedPurnaCount, 'Orang']));
  lines.push(toCsvRow(['E-KTA Aktif Diterbitkan', params.ktaAktifCount, `${params.ktaPercentage}% dari total`]));
  lines.push(toCsvRow(['E-KTA Menunggu Validasi', params.ktaPendingCount, 'Orang']));
  lines.push(toCsvRow(['Kas Iuran Terkumpul (Lunas)', params.totalIuranTerkumpul, 'Rupiah (IDR)']));
  lines.push(toCsvRow(['Verifikasi Iuran Pending', params.pendingIuranCount, 'Transaksi']));
  lines.push(toCsvRow(['Peringatan Purna Tugas (< 18 Bln)', params.retirement18MonthsCount, 'Orang']));
  lines.push(toCsvRow(['Purna Tugas Kritis (< 6 Bln)', params.retirementKritisCount, 'Orang']));
  lines.push(toCsvRow(['Purna Tugas Siaga (6-12 Bln)', params.retirementSiagaCount, 'Orang']));
  lines.push(toCsvRow(['Purna Tugas Waspada (12-18 Bln)', params.retirementWaspadaCount, 'Orang']));
  lines.push(toCsvRow(['Total Formulir Registrasi', params.totalRegistrasi, 'Berkas']));
  lines.push(toCsvRow(['Registrasi Menunggu Approval', params.pendingApprovalCount, 'Berkas']));
  lines.push(toCsvRow(['Registrasi Disetujui', params.approvedPendaftaranCount, 'Berkas']));
  lines.push(toCsvRow(['Registrasi Ditolak', params.rejectedPendaftaranCount, 'Berkas']));
  lines.push(toCsvRow(['Demografi Laki-laki', params.lakiLakiCount, 'Orang']));
  lines.push(toCsvRow(['Demografi Perempuan', params.perempuanCount, 'Orang']));
  lines.push('');

  // Bagian 2: Rekapitulasi Statistik per Kecamatan
  lines.push(toCsvRow(['BAGIAN 2: REKAPITULASI STATISTIK PER KECAMATAN']));
  lines.push(
    toCsvRow([
      'No',
      'Kode Kecamatan',
      'Nama Kecamatan',
      'Total Anggota',
      'E-KTA Aktif',
      'E-KTA Pending',
      'Laki-laki',
      'Perempuan',
      'Desa Terdata',
      'Total Desa',
      'Persentase (%)',
    ])
  );
  params.wilayahStatRows.forEach((row, idx) => {
    lines.push(
      toCsvRow([
        idx + 1,
        row.id_kecamatan,
        row.nama_kecamatan,
        row.totalAnggota,
        row.ktaAktif,
        row.ktaPending,
        row.lakiLaki,
        row.perempuan,
        row.desaWithMembers,
        row.totalDesa,
        row.persentaseTotal,
      ])
    );
  });
  lines.push('');

  // Bagian 3: Tren Pertumbuhan Anggota Baru (12 Bulan Terakhir)
  const monthlyGrowth = computeMonthlyGrowthRows(params.members);
  lines.push(toCsvRow(['BAGIAN 3: TREN PERTUMBUHAN ANGGOTA BARU (12 BULAN TERAKHIR)']));
  lines.push(toCsvRow(['Periode Bulan', 'Anggota Baru', 'Total Kumulatif']));
  monthlyGrowth.forEach((row) => {
    lines.push(toCsvRow([row.periode, row.baru, row.kumulatif]));
  });
  lines.push('');

  // Bagian 4: Distribusi Berdasarkan Jabatan
  lines.push(toCsvRow(['BAGIAN 4: DISTRIBUSI BERDASARKAN JABATAN']));
  lines.push(toCsvRow(['No', 'Nama Jabatan', 'Jumlah Anggota']));
  params.jabatanChartData.forEach((item, idx) => {
    lines.push(toCsvRow([idx + 1, item.nama, item.jumlah]));
  });
  lines.push('');

  // Bagian 5: Distribusi Berdasarkan Masa Kerja
  lines.push(toCsvRow(['BAGIAN 5: DISTRIBUSI BERDASARKAN MASA KERJA (TMT)']));
  lines.push(toCsvRow(['Rentang Masa Kerja', 'Jumlah Anggota']));
  params.masaKerjaChartData.forEach((item) => {
    lines.push(toCsvRow([item.kategori, item.jumlah]));
  });
  lines.push('');

  // Bagian 6: Distribusi Pendidikan Terakhir
  lines.push(toCsvRow(['BAGIAN 6: DISTRIBUSI PENDIDIKAN TERAKHIR']));
  lines.push(toCsvRow(['Jenjang Pendidikan', 'Jumlah Anggota']));
  params.pendidikanSummary.forEach((item) => {
    lines.push(toCsvRow([item.label, item.count]));
  });

  // UTF-8 BOM ensures Microsoft Excel renders Indonesian characters properly
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const fileName = `Data_Dashboard_PPDI_Kab_Bandung_${dateTag}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return fileName;
}

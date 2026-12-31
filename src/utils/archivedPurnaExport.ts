import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import { AnggotaFullDetail, ArchivedPurnaRecord } from '../types/ppdi';
import { formatDateIndo, formatReferenceDateIndo } from './ppdiHelpers';
import { computeRetirementDeadline } from './retirementReportExport';

export interface ExportArchivedPurnaParams {
  members: AnggotaFullDetail[];
  archivedPurnaMap: Record<string, ArchivedPurnaRecord>;
  filterLabel?: string;
  exportedBy?: string;
}

function getLocalDateTag(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatFullName(m: AnggotaFullDetail): string {
  const front = m.anggota.gelar_depan ? `${m.anggota.gelar_depan} ` : '';
  const name = (m.anggota.nama_lengkap || '').toUpperCase();
  const back = m.anggota.gelar_belakang ? `, ${m.anggota.gelar_belakang}` : '';
  return `${front}${name}${back}`.trim();
}

function getArchiveRow(
  m: AnggotaFullDetail,
  archivedPurnaMap: Record<string, ArchivedPurnaRecord>,
  index: number
) {
  const id = String(m.anggota.id_anggota);
  const rec = archivedPurnaMap[id];
  const { tanggalPurnaTugas } = computeRetirementDeadline(m.anggota.tanggal_lahir);
  const tglPurnaRaw = rec?.tanggal_purna_tugas || tanggalPurnaTugas;
  const archivedAtLabel = rec?.archived_at
    ? new Date(rec.archived_at).toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '-';

  return {
    no: index + 1,
    nama: formatFullName(m),
    nik: m.anggota.nik || '-',
    nipd: m.anggota.nipd || '-',
    noKta: m.keanggotaan?.no_kta || '-',
    statusKta: m.keanggotaan?.status_kta || '-',
    noWa: m.anggota.no_hp_wa || '-',
    jabatan: m.jabatanRef?.nama_jabatan || 'Perangkat Desa',
    desa: m.desa?.nama_desa || '-',
    kecamatan: m.kecamatan?.nama_kecamatan || '-',
    tglLahir: formatDateIndo(m.anggota.tanggal_lahir),
    usia: m.usia,
    tglPurna: formatDateIndo(tglPurnaRaw),
    noSk: m.jabatanTerkini?.no_sk_pengangkatan || '-',
    modeArsip: rec?.mode === 'manual' ? 'Arsip Manual' : 'Arsip Otomatis',
    tglArsip: archivedAtLabel,
    archivedBy: rec?.archived_by || 'Sistem Otomatis',
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function truncateText(text: string, maxChars: number): string {
  if (!text) return '-';
  return text.length > maxChars ? `${text.slice(0, maxChars - 1)}…` : text;
}

/**
 * Ekspor Data Arsip Anggota Purna Tugas ke CSV (UTF-8 BOM, siap buka di Microsoft Excel).
 */
export function exportArchivedPurnaToCSV(params: ExportArchivedPurnaParams): string {
  const {
    members,
    archivedPurnaMap,
    filterLabel = 'Semua Kecamatan',
    exportedBy = 'Administrator PPDI',
  } = params;

  const todayStr = formatReferenceDateIndo();
  const rows = members.map((m, idx) => getArchiveRow(m, archivedPurnaMap, idx));

  const lines: string[] = [];
  lines.push(['DATA ARSIP ANGGOTA PURNA TUGAS — PPDI KABUPATEN BANDUNG'].map(escapeCsvCell).join(','));
  lines.push(
    ['Filter Wilayah', filterLabel, 'Total Data', members.length, 'Tanggal Unduh', todayStr, 'Oleh', exportedBy]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push('');
  lines.push(
    [
      'No',
      'Nama Lengkap',
      'NIK',
      'NIPD',
      'No. KTA',
      'Status KTA',
      'No. HP / WhatsApp',
      'Jabatan Terakhir',
      'Desa',
      'Kecamatan',
      'Tanggal Lahir',
      'Usia (Thn)',
      'Tanggal Purna Tugas',
      'No. SK Terakhir',
      'Mode Pengarsipan',
      'Tanggal Diarsipkan',
      'Diarsipkan Oleh',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  rows.forEach((r) => {
    lines.push(
      [
        r.no,
        r.nama,
        `'${r.nik}`,
        r.nipd !== '-' ? `'${r.nipd}` : '-',
        r.noKta,
        r.statusKta,
        r.noWa,
        r.jabatan,
        r.desa,
        r.kecamatan,
        r.tglLahir,
        r.usia,
        r.tglPurna,
        r.noSk,
        r.modeArsip,
        r.tglArsip,
        r.archivedBy,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  });

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const filename = `Arsip_Anggota_Purna_Tugas_PPDI_${getLocalDateTag()}.csv`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.setAttribute('download', filename);
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}

/**
 * Ekspor Data Arsip Anggota Purna Tugas ke Excel (.xlsx) berformat resmi siap cetak.
 */
export async function exportArchivedPurnaToExcel(params: ExportArchivedPurnaParams): Promise<string> {
  const {
    members,
    archivedPurnaMap,
    filterLabel = 'Semua Kecamatan',
    exportedBy = 'Administrator PPDI',
  } = params;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'PPDI Kabupaten Bandung';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Arsip Purna Tugas', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const totalCols = 17;
  sheet.mergeCells(1, 1, 1, totalCols);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = 'ARSIP DATA ANGGOTA PURNA TUGAS — PPDI KABUPATEN BANDUNG';
  titleCell.font = { name: 'Arial', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF064E3B' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(1).height = 28;

  sheet.mergeCells(2, 1, 2, totalCols);
  const subCell = sheet.getCell(2, 1);
  const todayStr = formatReferenceDateIndo();
  subCell.value = `Cakupan: ${filterLabel}  |  Total Arsip: ${members.length} Anggota  |  Diunduh: ${todayStr} oleh ${exportedBy}`;
  subCell.font = { name: 'Arial', size: 9.5, italic: true, color: { argb: 'FF064E3B' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(2).height = 20;

  const rows = members.map((m, idx) => getArchiveRow(m, archivedPurnaMap, idx));
  const autoCount = rows.filter((r) => r.modeArsip === 'Arsip Otomatis').length;
  const manualCount = rows.length - autoCount;

  sheet.mergeCells(3, 1, 3, totalCols);
  const summaryCell = sheet.getCell(3, 1);
  summaryCell.value = `Ringkasan — Arsip Otomatis: ${autoCount} Anggota  |  Arsip Manual: ${manualCount} Anggota  |  Batas Usia Pensiun: 60 Tahun (UU Desa)`;
  summaryCell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF78350F' } };
  summaryCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
  summaryCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(3).height = 20;

  sheet.addRow([]);

  const headers = [
    'No',
    'Nama Lengkap',
    'NIK',
    'NIPD',
    'No. KTA',
    'Status KTA',
    'No. HP / WA',
    'Jabatan Terakhir',
    'Desa',
    'Kecamatan',
    'Tgl Lahir',
    'Usia',
    'Tgl Purna Tugas',
    'No. SK Terakhir',
    'Mode Arsip',
    'Tgl Diarsipkan',
    'Diarsipkan Oleh',
  ];

  const headerRow = sheet.addRow(headers);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF064E3B' } },
      bottom: { style: 'thin', color: { argb: 'FF064E3B' } },
      left: { style: 'thin', color: { argb: 'FF064E3B' } },
      right: { style: 'thin', color: { argb: 'FF064E3B' } },
    };
  });

  rows.forEach((r, idx) => {
    const dataRow = sheet.addRow([
      r.no,
      r.nama,
      r.nik,
      r.nipd,
      r.noKta,
      r.statusKta,
      r.noWa,
      r.jabatan,
      r.desa,
      r.kecamatan,
      r.tglLahir,
      `${r.usia} Thn`,
      r.tglPurna,
      r.noSk,
      r.modeArsip,
      r.tglArsip,
      r.archivedBy,
    ]);
    dataRow.height = 20;
    const isZebra = idx % 2 === 1;
    dataRow.eachCell((cell, colNumber) => {
      cell.font = { name: 'Arial', size: 9, color: { argb: 'FF1F2937' } };
      if (isZebra) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } };
      }
      cell.alignment = {
        vertical: 'middle',
        horizontal: [1, 6, 11, 12, 13, 15, 16].includes(colNumber) ? 'center' : 'left',
        wrapText: false,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      };
      // Format NIK & NIPD as text so Excel keeps leading digits intact
      if (colNumber === 3 || colNumber === 4) {
        cell.numFmt = '@';
      }
    });
  });

  const colWidths = [5, 28, 20, 22, 19, 12, 16, 22, 18, 18, 13, 9, 14, 22, 15, 15, 22];
  colWidths.forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  sheet.views = [{ state: 'frozen', ySplit: 5 }];

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const filename = `Arsip_Anggota_Purna_Tugas_PPDI_${getLocalDateTag()}.xlsx`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.setAttribute('download', filename);
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}

/**
 * Ekspor Data Arsip Anggota Purna Tugas ke PDF (A4 Landscape) siap cetak.
 */
export function exportArchivedPurnaToPDF(params: ExportArchivedPurnaParams): string {
  const {
    members,
    archivedPurnaMap,
    filterLabel = 'Semua Kecamatan',
    exportedBy = 'Administrator PPDI',
  } = params;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const primaryGreen: [number, number, number] = [6, 78, 59];
  const gold: [number, number, number] = [217, 119, 6];
  const textDark: [number, number, number] = [17, 24, 39];
  const textMuted: [number, number, number] = [100, 116, 139];
  const borderGray: [number, number, number] = [209, 213, 219];
  const zebraGray: [number, number, number] = [249, 250, 251];

  const pageWidth = 297;
  const pageHeight = 210;
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2; // 273mm

  // Columns summing to 273mm
  const cols = {
    no: { x: marginX, w: 9 },
    nama: { x: marginX + 9, w: 54 },
    jabatan: { x: marginX + 63, w: 36 },
    wilayah: { x: marginX + 99, w: 46 },
    kta: { x: marginX + 145, w: 30 },
    lahir: { x: marginX + 175, w: 20 },
    purna: { x: marginX + 195, w: 21 },
    usia: { x: marginX + 216, w: 12 },
    mode: { x: marginX + 228, w: 23 },
    tglArsip: { x: marginX + 251, w: 22 },
  };

  const todayStr = formatReferenceDateIndo();
  const rows = members.map((m, idx) => getArchiveRow(m, archivedPurnaMap, idx));
  const autoCount = rows.filter((r) => r.modeArsip === 'Arsip Otomatis').length;
  const manualCount = rows.length - autoCount;

  let pageNumber = 1;
  const drawHeader = (isFirstPage: boolean): number => {
    doc.setFillColor(...primaryGreen);
    doc.rect(0, 0, pageWidth, 18, 'F');
    doc.setFillColor(...gold);
    doc.rect(0, 18, pageWidth, 1.3, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(255, 255, 255);
    doc.text('ARSIP DATA ANGGOTA PURNA TUGAS', marginX, 8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(209, 250, 229);
    doc.text('Persatuan Perangkat Desa Indonesia (PPDI) — Kabupaten Bandung', marginX, 13.5);

    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text(`Dicetak: ${todayStr} | Hal. ${pageNumber}`, pageWidth - marginX, 8, { align: 'right' });
    doc.setTextColor(253, 230, 138);
    doc.text(`Oleh: ${exportedBy}`, pageWidth - marginX, 13.5, { align: 'right' });

    if (isFirstPage) {
      doc.setFillColor(240, 253, 244);
      doc.setDrawColor(167, 243, 208);
      doc.roundedRect(marginX, 22.5, contentWidth, 11, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...primaryGreen);
      doc.text(
        `Cakupan: ${filterLabel}   |   Total Arsip: ${rows.length} Anggota   |   Otomatis: ${autoCount}   |   Manual: ${manualCount}`,
        marginX + 3.5,
        29.2
      );
      return 37;
    }
    return 24;
  };

  const drawTableHeader = (yPos: number): number => {
    doc.setFillColor(...primaryGreen);
    doc.rect(marginX, yPos, contentWidth, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    const ty = yPos + 4.9;
    doc.text('No', cols.no.x + cols.no.w / 2, ty, { align: 'center' });
    doc.text('Nama Lengkap / NIK', cols.nama.x + 1.5, ty);
    doc.text('Jabatan Terakhir', cols.jabatan.x + 1.5, ty);
    doc.text('Desa / Kecamatan', cols.wilayah.x + 1.5, ty);
    doc.text('No. KTA / Status', cols.kta.x + 1.5, ty);
    doc.text('Tgl Lahir', cols.lahir.x + cols.lahir.w / 2, ty, { align: 'center' });
    doc.text('Tgl Purna', cols.purna.x + cols.purna.w / 2, ty, { align: 'center' });
    doc.text('Usia', cols.usia.x + cols.usia.w / 2, ty, { align: 'center' });
    doc.text('Mode Arsip', cols.mode.x + cols.mode.w / 2, ty, { align: 'center' });
    doc.text('Tgl Arsip', cols.tglArsip.x + cols.tglArsip.w / 2, ty, { align: 'center' });
    return yPos + 7.5;
  };

  let y = drawHeader(true);
  y = drawTableHeader(y);

  const rowHeight = 9;
  const maxY = pageHeight - 16;

  rows.forEach((r, idx) => {
    if (y + rowHeight > maxY) {
      doc.addPage();
      pageNumber += 1;
      y = drawHeader(false);
      y = drawTableHeader(y);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(...zebraGray);
      doc.rect(marginX, y, contentWidth, rowHeight, 'F');
    }
    doc.setDrawColor(...borderGray);
    doc.setLineWidth(0.15);
    doc.line(marginX, y + rowHeight, marginX + contentWidth, y + rowHeight);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...textDark);
    doc.text(String(r.no), cols.no.x + cols.no.w / 2, y + 5.2, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.text(truncateText(r.nama, 30), cols.nama.x + 1.5, y + 3.8);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...textMuted);
    doc.text(`NIK: ${r.nik}`, cols.nama.x + 1.5, y + 7.1);

    doc.setFontSize(6.9);
    doc.setTextColor(...textDark);
    doc.text(truncateText(r.jabatan, 21), cols.jabatan.x + 1.5, y + 5.2);

    doc.text(truncateText(`Desa ${r.desa}`, 26), cols.wilayah.x + 1.5, y + 3.8);
    doc.setFontSize(6.2);
    doc.setTextColor(...textMuted);
    doc.text(truncateText(`Kec. ${r.kecamatan}`, 26), cols.wilayah.x + 1.5, y + 7.1);

    doc.setFontSize(6.5);
    doc.setTextColor(...textDark);
    doc.text(truncateText(r.noKta, 20), cols.kta.x + 1.5, y + 3.8);
    doc.setFontSize(6);
    doc.setTextColor(...textMuted);
    doc.text(`Status: ${r.statusKta}`, cols.kta.x + 1.5, y + 7.1);

    doc.setFontSize(6.7);
    doc.setTextColor(...textDark);
    doc.text(r.tglLahir, cols.lahir.x + cols.lahir.w / 2, y + 5.2, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.text(r.tglPurna, cols.purna.x + cols.purna.w / 2, y + 5.2, { align: 'center' });
    doc.text(`${r.usia} Th`, cols.usia.x + cols.usia.w / 2, y + 5.2, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.3);
    doc.text(r.modeArsip === 'Arsip Manual' ? 'Manual' : 'Otomatis', cols.mode.x + cols.mode.w / 2, y + 5.2, {
      align: 'center',
    });
    doc.text(truncateText(r.tglArsip, 13), cols.tglArsip.x + cols.tglArsip.w / 2, y + 5.2, {
      align: 'center',
    });

    y += rowHeight;
  });

  // Footer note on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...borderGray);
    doc.setLineWidth(0.2);
    doc.line(marginX, pageHeight - 10, pageWidth - marginX, pageHeight - 10);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.8);
    doc.setTextColor(...textMuted);
    doc.text(
      'Dokumen Arsip Resmi PPDI Kabupaten Bandung — Data dihasilkan otomatis dari sistem e-Arsip Purna Tugas.',
      marginX,
      pageHeight - 6
    );
    doc.setFont('helvetica', 'normal');
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 6, { align: 'right' });
  }

  const filename = `Arsip_Anggota_Purna_Tugas_PPDI_${getLocalDateTag()}.pdf`;
  doc.save(filename);
  return filename;
}

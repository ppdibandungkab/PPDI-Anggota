import React from 'react';
import { AnggotaFullDetail, ArchivedPurnaRecord, RiwayatJabatan } from '../types/ppdi';
import { formatDateIndo } from '../utils/ppdiHelpers';
import { computeRetirementDeadline } from '../utils/retirementReportExport';

export interface ArsipPrintSkDoc {
  memberKey: string;
  riwayat: RiwayatJabatan;
  member?: AnggotaFullDetail;
  desa?: { id_desa: string; nama_desa: string; id_kecamatan: string };
  kecamatan?: { id_kecamatan: string; nama_kecamatan: string };
  jabatan?: { id_jabatan: number; nama_jabatan: string };
  versions: Array<{
    riwayat: RiwayatJabatan;
    fileLabel: string;
  }>;
}

export interface ArsipPrintSections {
  sk: boolean;
  purna: boolean;
}

export interface ArsipPrintReportProps {
  appName: string;
  logoUrl: string;
  filterLabel: string;
  printedBy: string;
  skDocs: ArsipPrintSkDoc[];
  archivedPurnaMembers: AnggotaFullDetail[];
  archivedPurnaMap: Record<string, ArchivedPurnaRecord>;
  sections: ArsipPrintSections;
}

function getLocalDateIndoLong(): string {
  return new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function getLocalDateTimeIndo(): string {
  return new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatFullName(m?: AnggotaFullDetail): string {
  if (!m) return '-';
  const front = m.anggota.gelar_depan ? `${m.anggota.gelar_depan} ` : '';
  const name = (m.anggota.nama_lengkap || '').toUpperCase();
  const back = m.anggota.gelar_belakang ? `, ${m.anggota.gelar_belakang}` : '';
  return `${front}${name}${back}`.trim();
}

export const ArsipPrintReport: React.FC<ArsipPrintReportProps> = ({
  appName,
  logoUrl,
  filterLabel,
  printedBy,
  skDocs,
  archivedPurnaMembers,
  archivedPurnaMap,
  sections,
}) => {
  const todayLong = getLocalDateIndoLong();
  const todayDateTime = getLocalDateTimeIndo();

  const totalSkVersions = skDocs.reduce((sum, doc) => sum + doc.versions.length, 0);
  const autoArchiveCount = archivedPurnaMembers.filter((m) => {
    const rec = archivedPurnaMap[String(m.anggota.id_anggota)];
    return !rec || rec.mode !== 'manual';
  }).length;
  const manualArchiveCount = archivedPurnaMembers.length - autoArchiveCount;
  const hasAnySection = sections.sk || sections.purna;

  return (
    <div className="text-[#111113] font-sans">
      {/* Kop Surat Resmi */}
      <header className="arsip-print-section border-b-2 border-[#064E3B] pb-3 mb-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src={logoUrl}
            alt="Logo PPDI"
            className="w-14 h-14 object-contain shrink-0"
          />
          <div>
            <div className="text-[8.5pt] font-bold uppercase tracking-[0.14em] text-[#064E3B]">
              Persatuan Perangkat Desa Indonesia (PPDI)
            </div>
            <h1 className="text-[14pt] font-extrabold tracking-tight text-[#111113] leading-tight mt-0.5">
              LAPORAN REKAPITULASI e-ARSIP SK &amp; PURNA TUGAS
            </h1>
            <div className="text-[8.5pt] text-neutral-600 mt-0.5">
              {appName} &bull; Cakupan Data: <strong className="text-neutral-900">{filterLabel}</strong>
            </div>
          </div>
        </div>
        <div className="text-right text-[7.8pt] text-neutral-600 shrink-0 leading-relaxed">
          <div>
            Dicetak: <strong className="text-neutral-900">{todayDateTime}</strong>
          </div>
          <div>
            Oleh: <strong className="text-neutral-900">{printedBy}</strong>
          </div>
          <div className="font-mono text-[7pt] text-[#064E3B] font-bold uppercase mt-0.5">
            Dokumen Arsip Resmi &bull; A4 Lanskap
          </div>
        </div>
      </header>

      {/* Ringkasan Eksekutif */}
      <section className="arsip-print-section grid grid-cols-4 gap-2.5 mb-4">
        <div className="arsip-print-card rounded-lg bg-emerald-50/70 p-2.5">
          <div className="text-[7pt] uppercase tracking-wider font-bold text-[#064E3B]">
            Arsip Berkas SK Aktif
          </div>
          <div className="text-[16pt] font-extrabold font-mono text-[#064E3B] leading-tight mt-0.5 tabular-nums">
            {skDocs.length}
          </div>
          <div className="text-[7pt] text-neutral-600">Anggota dengan berkas SK terakhir</div>
        </div>

        <div className="arsip-print-card rounded-lg bg-neutral-50 p-2.5">
          <div className="text-[7pt] uppercase tracking-wider font-bold text-neutral-600">
            Total Riwayat / Versi SK
          </div>
          <div className="text-[16pt] font-extrabold font-mono text-neutral-900 leading-tight mt-0.5 tabular-nums">
            {totalSkVersions}
          </div>
          <div className="text-[7pt] text-neutral-600">Akumulasi unggahan dokumen SK</div>
        </div>

        <div className="arsip-print-card rounded-lg bg-amber-50/80 p-2.5">
          <div className="text-[7pt] uppercase tracking-wider font-bold text-amber-900">
            Arsip Anggota Purna Tugas
          </div>
          <div className="text-[16pt] font-extrabold font-mono text-amber-900 leading-tight mt-0.5 tabular-nums">
            {archivedPurnaMembers.length}
          </div>
          <div className="text-[7pt] text-neutral-600">Batas usia pensiun 60 tahun (UU Desa)</div>
        </div>

        <div className="arsip-print-card rounded-lg bg-neutral-50 p-2.5">
          <div className="text-[7pt] uppercase tracking-wider font-bold text-neutral-600">
            Rincian Mode Purna Tugas
          </div>
          <div className="text-[10.5pt] font-bold font-mono text-neutral-900 leading-tight mt-1 tabular-nums">
            Otomatis: {autoArchiveCount} &nbsp;|&nbsp; Manual: {manualArchiveCount}
          </div>
          <div className="text-[7pt] text-neutral-600 mt-0.5">Klasifikasi pengarsipan sistem</div>
        </div>
      </section>

      {!hasAnySection && (
        <div className="arsip-print-card p-6 rounded-lg text-center text-neutral-500 text-[9pt] mb-4">
          Pilih minimal satu bagian laporan (Rekapitulasi Arsip SK atau Rekapitulasi Anggota Purna Tugas) pada bilah pratinjau cetak.
        </div>
      )}

      {/* Bagian A: Rekapitulasi Arsip Berkas SK */}
      {sections.sk && (
        <section className="arsip-print-section mb-5">
          <div className="flex items-center justify-between border-b border-[#064E3B] pb-1 mb-2">
            <h2 className="text-[9.5pt] font-extrabold uppercase tracking-wide text-[#064E3B]">
              A. Rekapitulasi Arsip Berkas SK Pengangkatan
            </h2>
            <span className="text-[7.5pt] font-mono font-bold text-neutral-700">
              {skDocs.length} berkas terakhir ({totalSkVersions} total versi)
            </span>
          </div>

          <table className="arsip-print-table">
            <thead>
              <tr>
                <th className="text-center w-[28px]">No</th>
                <th>Nama Perangkat Desa / NIK</th>
                <th>Jabatan</th>
                <th>Desa / Kecamatan</th>
                <th>No. SK Terakhir</th>
                <th className="text-center">Tgl SK / TMT</th>
                <th className="text-center w-[48px]">Versi</th>
                <th className="text-center w-[62px]">Status</th>
                <th>Berkas Arsip</th>
              </tr>
            </thead>
            <tbody>
              {skDocs.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-4 text-neutral-500 italic">
                    Tidak ada arsip berkas SK yang sesuai dengan filter aktif.
                  </td>
                </tr>
              ) : (
                skDocs.map((doc, idx) => {
                  const latestFile = doc.versions[0]?.fileLabel || '-';
                  return (
                    <tr key={doc.memberKey} className={idx % 2 === 1 ? 'bg-neutral-50/70' : ''}>
                      <td className="text-center font-mono">{idx + 1}</td>
                      <td>
                        <div className="font-bold text-neutral-900">
                          {formatFullName(doc.member)}
                        </div>
                        <div className="text-[7pt] font-mono text-neutral-600">
                          NIK: {doc.member?.anggota.nik || '-'}
                        </div>
                      </td>
                      <td>{doc.jabatan?.nama_jabatan || doc.member?.jabatanRef?.nama_jabatan || '-'}</td>
                      <td>
                        <div>Desa {doc.desa?.nama_desa || '-'}</div>
                        <div className="text-[7pt] text-neutral-600">
                          Kec. {doc.kecamatan?.nama_kecamatan || '-'}
                        </div>
                      </td>
                      <td className="font-mono font-semibold">{doc.riwayat.no_sk_pengangkatan || '-'}</td>
                      <td className="text-center font-mono whitespace-nowrap">
                        <div>SK: {formatDateIndo(doc.riwayat.tgl_sk_pengangkatan)}</div>
                        <div className="text-[7pt] text-neutral-600">
                          TMT: {formatDateIndo(doc.riwayat.tmt_jabatan)}
                        </div>
                      </td>
                      <td className="text-center font-mono font-bold">{doc.versions.length}x</td>
                      <td className="text-center font-semibold">{doc.riwayat.status_aktif || '-'}</td>
                      <td className="font-mono text-[7pt] break-all max-w-[150px]">{latestFile}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* Bagian B: Rekapitulasi Arsip Anggota Purna Tugas */}
      {sections.purna && (
        <section className="arsip-print-section mb-5">
          <div className="flex items-center justify-between border-b border-[#064E3B] pb-1 mb-2">
            <h2 className="text-[9.5pt] font-extrabold uppercase tracking-wide text-[#064E3B]">
              B. Rekapitulasi Arsip Anggota Purna Tugas
            </h2>
            <span className="text-[7.5pt] font-mono font-bold text-neutral-700">
              {archivedPurnaMembers.length} anggota terarsip
            </span>
          </div>

          <table className="arsip-print-table">
            <thead>
              <tr>
                <th className="text-center w-[28px]">No</th>
                <th>Nama Lengkap / NIK</th>
                <th>Jabatan Terakhir</th>
                <th>Desa / Kecamatan</th>
                <th>No. KTA / Status</th>
                <th className="text-center">Tgl Lahir / Usia</th>
                <th className="text-center">Tgl Purna Tugas</th>
                <th>No. SK Terakhir</th>
                <th className="text-center">Mode &amp; Tgl Arsip</th>
              </tr>
            </thead>
            <tbody>
              {archivedPurnaMembers.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-4 text-neutral-500 italic">
                    Tidak ada arsip anggota purna tugas yang sesuai dengan filter aktif.
                  </td>
                </tr>
              ) : (
                archivedPurnaMembers.map((m, idx) => {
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
                  const isManual = rec?.mode === 'manual';

                  return (
                    <tr key={id} className={idx % 2 === 1 ? 'bg-neutral-50/70' : ''}>
                      <td className="text-center font-mono">{idx + 1}</td>
                      <td>
                        <div className="font-bold text-neutral-900">{formatFullName(m)}</div>
                        <div className="text-[7pt] font-mono text-neutral-600">
                          NIK: {m.anggota.nik || '-'}
                        </div>
                      </td>
                      <td>{m.jabatanRef?.nama_jabatan || 'Perangkat Desa'}</td>
                      <td>
                        <div>Desa {m.desa?.nama_desa || '-'}</div>
                        <div className="text-[7pt] text-neutral-600">
                          Kec. {m.kecamatan?.nama_kecamatan || '-'}
                        </div>
                      </td>
                      <td>
                        <div className="font-mono font-semibold">{m.keanggotaan?.no_kta || '-'}</div>
                        <div className="text-[7pt] text-neutral-600">
                          Status: {m.keanggotaan?.status_kta || '-'}
                        </div>
                      </td>
                      <td className="text-center font-mono whitespace-nowrap">
                        <div>{formatDateIndo(m.anggota.tanggal_lahir)}</div>
                        <div className="text-[7pt] text-neutral-600 font-semibold">{m.usia} Tahun</div>
                      </td>
                      <td className="text-center font-mono font-bold whitespace-nowrap">
                        {formatDateIndo(tglPurnaRaw)}
                      </td>
                      <td className="font-mono text-[7.3pt]">
                        {m.jabatanTerkini?.no_sk_pengangkatan || '-'}
                      </td>
                      <td className="text-center whitespace-nowrap">
                        <div className="font-semibold text-[7.3pt]">
                          {isManual ? 'Manual' : 'Otomatis'}
                        </div>
                        <div className="text-[6.8pt] font-mono text-neutral-600">
                          {archivedAtLabel}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* Blok Pengesahan / Tanda Tangan */}
      <footer className="arsip-print-section mt-6 pt-3 border-t border-neutral-300 grid grid-cols-2 gap-8 text-[8.2pt]">
        <div className="text-neutral-600 leading-relaxed">
          <div className="font-bold text-[#064E3B] uppercase text-[7.5pt] tracking-wider mb-1">
            Catatan Dokumen Resmi
          </div>
          <p>
            Laporan rekapitulasi ini dicetak secara otomatis melalui sistem e-Arsip PPDI berdasarkan filter wilayah dan kata kunci yang aktif saat pencetakan.
          </p>
          <p className="font-mono text-[7pt] mt-1 text-neutral-500">
            Referensi waktu cetak: {todayDateTime}
          </p>
        </div>

        <div className="text-center ml-auto w-64">
          <div>Kabupaten Bandung, {todayLong}</div>
          <div className="font-bold text-neutral-900 mt-0.5">Pengurus / Administrator Arsip</div>
          <div className="h-12" />
          <div className="font-bold underline text-neutral-900">{printedBy}</div>
          <div className="text-[7.2pt] text-neutral-600">PPDI Kabupaten Bandung</div>
        </div>
      </footer>
    </div>
  );
};

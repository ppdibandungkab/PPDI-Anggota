import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
} from 'recharts';
import { BarChart3, PieChart as PieChartIcon, CalendarClock } from 'lucide-react';
import { AnggotaFullDetail } from '../types/ppdi';
import { getTodayLocalDate, parseCalendarDateParts } from '../utils/ppdiHelpers';

export type RetirementCohortKey = 'y1' | 'y2' | 'y3' | 'y4' | 'y5';

interface RetirementDistributionChartProps {
  members: AnggotaFullDetail[];
  todayLabel: string;
  selectedCohort?: RetirementCohortKey | null;
  onSelectCohort?: (cohort: RetirementCohortKey) => void;
}

interface CohortDatum {
  key: RetirementCohortKey;
  label: string;
  shortLabel: string;
  ageRange: string;
  yearRange: string;
  color: string;
  count: number;
  percent: number;
  topJabatan: Array<{ nama: string; count: number }>;
}

const COHORT_DEFS: ReadonlyArray<{
  key: RetirementCohortKey;
  label: string;
  shortLabel: string;
  ageRange: string;
  color: string;
}> = [
  {
    key: 'y1',
    label: '≤ 1 Tahun',
    shortLabel: 'Thn 1',
    ageRange: 'Usia 59–60 Thn',
    color: '#E11D48', // rose-600
  },
  {
    key: 'y2',
    label: '1–2 Tahun',
    shortLabel: 'Thn 2',
    ageRange: 'Usia 58–59 Thn',
    color: '#F59E0B', // amber-500
  },
  {
    key: 'y3',
    label: '2–3 Tahun',
    shortLabel: 'Thn 3',
    ageRange: 'Usia 57–58 Thn',
    color: '#CA8A04', // yellow-600
  },
  {
    key: 'y4',
    label: '3–4 Tahun',
    shortLabel: 'Thn 4',
    ageRange: 'Usia 56–57 Thn',
    color: '#0D9488', // teal-600
  },
  {
    key: 'y5',
    label: '4–5 Tahun',
    shortLabel: 'Thn 5',
    ageRange: 'Usia 55–56 Thn',
    color: '#064E3B', // deep emerald
  },
];

function addYearsSafe(base: Date, years: number): Date {
  const targetYear = base.getFullYear() + years;
  const month = base.getMonth();
  const day = base.getDate();
  const candidate = new Date(targetYear, month, day);
  // Handle Feb 29 -> Feb 28 on non-leap years
  if (candidate.getMonth() !== month) {
    return new Date(targetYear, month + 1, 0);
  }
  return candidate;
}

export function getRetirementCohortKey(
  birthDateStr?: string,
  refDate: Date = getTodayLocalDate()
): RetirementCohortKey | 'already' | 'later' | null {
  const parts = parseCalendarDateParts(birthDateStr);
  if (!parts) return null;

  const retireYear = parts.year + 60;
  let retireDate = new Date(retireYear, parts.month - 1, parts.day);
  if (retireDate.getMonth() !== parts.month - 1) {
    retireDate = new Date(retireYear, parts.month, 0);
  }

  if (retireDate.getTime() <= refDate.getTime()) {
    return 'already';
  }

  for (let i = 0; i < 5; i++) {
    const start = i === 0 ? refDate : addYearsSafe(refDate, i);
    const end = addYearsSafe(refDate, i + 1);
    if (retireDate.getTime() > start.getTime() && retireDate.getTime() <= end.getTime()) {
      return COHORT_DEFS[i].key;
    }
  }
  return 'later';
}

const DistributionTooltip = ({ active, payload }: any) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload as CohortDatum | undefined;
  if (!item) return null;

  return (
    <div className="bg-neutral-900/95 text-white p-3 rounded-xl shadow-2xl border border-neutral-700/80 text-xs min-w-[215px]">
      <div className="flex items-center gap-2 pb-1.5 mb-1.5 border-b border-neutral-800">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <div>
          <div className="font-bold text-amber-300 leading-tight">{item.label} ke Depan</div>
          <div className="text-[10px] text-neutral-400">
            {item.ageRange} &bull; {item.yearRange}
          </div>
        </div>
      </div>

      <div className="space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-neutral-300 font-sans">Jumlah Anggota</span>
          <span className="font-bold text-white">{item.count} orang</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-neutral-300 font-sans">Proporsi (1–5 Thn)</span>
          <span className="font-semibold text-emerald-400">{item.percent.toFixed(1)}%</span>
        </div>
      </div>

      {item.topJabatan.length > 0 && (
        <div className="mt-2 pt-1.5 border-t border-neutral-800 space-y-0.5">
          <div className="text-[10px] uppercase tracking-wider text-neutral-400 font-semibold">
            Jabatan Terbanyak
          </div>
          {item.topJabatan.map((jab) => (
            <div key={jab.nama} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-neutral-200 truncate">{jab.nama}</span>
              <span className="font-mono font-semibold text-amber-200 shrink-0">{jab.count}</span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-2 pt-1.5 border-t border-neutral-800 text-[10px] text-emerald-300 font-sans">
        Klik untuk memfilter tabel berdasarkan rentang ini
      </div>
    </div>
  );
};

export const RetirementDistributionChart: React.FC<RetirementDistributionChartProps> = ({
  members,
  todayLabel,
  selectedCohort = null,
  onSelectCohort,
}) => {
  const [chartType, setChartType] = useState<'bar' | 'pie'>('bar');

  const { cohorts, totalIn5Years, alreadyRetiredCount, peakCohort } = useMemo(() => {
    const today = getTodayLocalDate();
    const boundaries = [
      today,
      addYearsSafe(today, 1),
      addYearsSafe(today, 2),
      addYearsSafe(today, 3),
      addYearsSafe(today, 4),
      addYearsSafe(today, 5),
    ];

    const buckets: AnggotaFullDetail[][] = [[], [], [], [], []];
    let alreadyRetired = 0;

    for (const m of members) {
      const parts = parseCalendarDateParts(m.anggota.tanggal_lahir);
      if (!parts) continue;

      const retireYear = parts.year + 60;
      let retireDate = new Date(retireYear, parts.month - 1, parts.day);
      if (retireDate.getMonth() !== parts.month - 1) {
        retireDate = new Date(retireYear, parts.month, 0);
      }

      if (retireDate.getTime() <= today.getTime()) {
        alreadyRetired += 1;
        continue;
      }

      for (let i = 0; i < 5; i++) {
        if (
          retireDate.getTime() > boundaries[i].getTime() &&
          retireDate.getTime() <= boundaries[i + 1].getTime()
        ) {
          buckets[i].push(m);
          break;
        }
      }
    }

    const total = buckets.reduce((sum, list) => sum + list.length, 0);

    const built: CohortDatum[] = COHORT_DEFS.map((def, i) => {
      const list = buckets[i];
      const jabCounts = new Map<string, number>();
      list.forEach((m) => {
        const nama = (m.jabatanRef?.nama_jabatan || 'Perangkat Desa').trim();
        jabCounts.set(nama, (jabCounts.get(nama) || 0) + 1);
      });
      const topJabatan = Array.from(jabCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([nama, count]) => ({ nama, count }));

      const startYear = boundaries[i].getFullYear();
      const endYear = boundaries[i + 1].getFullYear();
      const yearRange = startYear === endYear ? `${startYear}` : `${startYear}–${endYear}`;

      return {
        ...def,
        yearRange,
        count: list.length,
        percent: total > 0 ? (list.length / total) * 100 : 0,
        topJabatan,
      };
    });

    const peak =
      total > 0
        ? built.reduce((best, cur) => (cur.count > best.count ? cur : best), built[0])
        : null;

    return {
      cohorts: built,
      totalIn5Years: total,
      alreadyRetiredCount: alreadyRetired,
      peakCohort: peak,
    };
  }, [members]);

  const pieData = useMemo(() => cohorts.filter((c) => c.count > 0), [cohorts]);

  return (
    <section className="bg-white rounded-xl border border-neutral-200 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-[#064E3B] flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
            <CalendarClock className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-neutral-900 tracking-tight">
                Distribusi Purna Tugas 1–5 Tahun ke Depan
              </h2>
              <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[#064E3B] font-mono text-[10px] font-bold">
                {totalIn5Years} Perangkat
              </span>
            </div>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Proyeksi rentang usia perangkat desa strategis menuju batas pensiun 60 tahun (per {todayLabel})
              {onSelectCohort ? ' · Klik grafik atau rincian untuk memfilter tabel.' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <div
            role="tablist"
            aria-label="Pilih tipe grafik distribusi purna tugas"
            className="inline-flex items-center p-0.5 bg-neutral-100 border border-neutral-200 rounded-lg text-xs font-semibold"
          >
            <button
              type="button"
              role="tab"
              aria-selected={chartType === 'bar'}
              onClick={() => setChartType('bar')}
              className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                chartType === 'bar'
                  ? 'bg-white text-[#064E3B] shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Bar Chart</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={chartType === 'pie'}
              onClick={() => setChartType('pie')}
              className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                chartType === 'pie'
                  ? 'bg-white text-[#064E3B] shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <PieChartIcon className="w-3.5 h-3.5" />
              <span>Pie Chart</span>
            </button>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="p-4">
        {totalIn5Years === 0 ? (
          <div className="py-10 text-center text-xs text-neutral-500">
            Belum ada perangkat desa yang dijadwalkan memasuki masa purna tugas dalam rentang 1 hingga 5 tahun ke depan.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
              {/* Chart Canvas */}
              <div className={chartType === 'pie' ? 'lg:col-span-6 h-[240px] relative' : 'lg:col-span-8 h-[240px]'}>
                <ResponsiveContainer width="100%" height="100%">
                  {chartType === 'bar' ? (
                    <BarChart
                      data={cohorts}
                      margin={{ top: 22, right: 12, left: -14, bottom: 4 }}
                      barCategoryGap="24%"
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#374151', fontWeight: 600 }}
                        axisLine={{ stroke: '#D1D5DB' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        content={<DistributionTooltip />}
                        cursor={{ fill: 'rgba(6, 78, 59, 0.05)' }}
                      />
                      <Bar
                        dataKey="count"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={64}
                        className={onSelectCohort ? 'cursor-pointer' : undefined}
                        onClick={(data: any) => {
                          const key = (data?.key || data?.payload?.key) as RetirementCohortKey | undefined;
                          if (key && onSelectCohort) onSelectCohort(key);
                        }}
                      >
                        {cohorts.map((entry) => {
                          const isDimmed = Boolean(selectedCohort && selectedCohort !== entry.key);
                          const isActive = selectedCohort === entry.key;
                          return (
                            <Cell
                              key={entry.key}
                              fill={entry.color}
                              fillOpacity={isDimmed ? 0.28 : 1}
                              stroke={isActive ? '#111827' : 'none'}
                              strokeWidth={isActive ? 2 : 0}
                              className={onSelectCohort ? 'cursor-pointer' : undefined}
                            />
                          );
                        })}
                        <LabelList
                          dataKey="count"
                          position="top"
                          formatter={(val: any) => `${val}`}
                          style={{ fontSize: 11, fontWeight: 700, fill: '#111827' }}
                        />
                      </Bar>
                    </BarChart>
                  ) : (
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="count"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        innerRadius={62}
                        outerRadius={94}
                        paddingAngle={2.5}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                        className={onSelectCohort ? 'cursor-pointer' : undefined}
                        onClick={(data: any) => {
                          const key = (data?.key || data?.payload?.key) as RetirementCohortKey | undefined;
                          if (key && onSelectCohort) onSelectCohort(key);
                        }}
                      >
                        {pieData.map((entry) => {
                          const isDimmed = Boolean(selectedCohort && selectedCohort !== entry.key);
                          const isActive = selectedCohort === entry.key;
                          return (
                            <Cell
                              key={entry.key}
                              fill={entry.color}
                              fillOpacity={isDimmed ? 0.28 : 1}
                              stroke={isActive ? '#111827' : '#FFFFFF'}
                              strokeWidth={isActive ? 2.5 : 2}
                              className={onSelectCohort ? 'cursor-pointer' : undefined}
                            />
                          );
                        })}
                      </Pie>
                      <Tooltip content={<DistributionTooltip />} />
                    </PieChart>
                  )}
                </ResponsiveContainer>

                {chartType === 'pie' && (() => {
                  const activeItem = selectedCohort
                    ? cohorts.find((c) => c.key === selectedCohort)
                    : null;
                  return (
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-[10px] uppercase tracking-wider font-semibold text-neutral-500">
                        {activeItem ? activeItem.label : 'Total 1–5 Thn'}
                      </span>
                      <span className="text-2xl font-extrabold font-mono text-neutral-900 tabular-nums leading-tight">
                        {activeItem ? activeItem.count : totalIn5Years}
                      </span>
                      <span className="text-[10px] text-neutral-500">Orang</span>
                    </div>
                  );
                })()}
              </div>

              {/* Side Summary / Legend */}
              <div className={chartType === 'pie' ? 'lg:col-span-6 space-y-2' : 'lg:col-span-4 space-y-2'}>
                <div className="flex items-center justify-between">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    Rincian Rentang Usia
                  </div>
                  {selectedCohort && onSelectCohort && (
                    <button
                      type="button"
                      onClick={() => onSelectCohort(selectedCohort)}
                      className="text-[10px] font-semibold text-[#064E3B] hover:underline cursor-pointer"
                    >
                      Tampilkan Semua
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {cohorts.map((item) => {
                    const isActive = selectedCohort === item.key;
                    const isDimmed = Boolean(selectedCohort && !isActive);
                    return (
                      <button
                        type="button"
                        key={item.key}
                        aria-pressed={isActive}
                        onClick={() => onSelectCohort?.(item.key)}
                        className={`w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs transition-all ${
                          onSelectCohort ? 'cursor-pointer' : 'cursor-default'
                        } ${
                          isActive
                            ? 'bg-emerald-50 border-[#064E3B] ring-1 ring-[#064E3B] shadow-2xs'
                            : isDimmed
                            ? 'bg-neutral-50/60 border-neutral-100 opacity-65 hover:opacity-100'
                            : 'bg-neutral-50 border-neutral-100 hover:bg-emerald-50/60 hover:border-emerald-200'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-neutral-900 leading-tight flex items-center gap-1.5">
                              <span>{item.label}</span>
                              {isActive && (
                                <span className="px-1.5 py-0.2 rounded bg-[#064E3B] text-white text-[9px] font-bold uppercase">
                                  Aktif
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-neutral-500 truncate">
                              {item.ageRange} &bull; {item.yearRange}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono tabular-nums">
                          <div className="font-bold text-neutral-900">{item.count} org</div>
                          <div className="text-[10px] text-neutral-500">
                            {item.percent.toFixed(1)}%
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer insight line */}
            <div className="pt-2.5 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600">
              <span>
                {peakCohort && peakCohort.count > 0 ? (
                  <>
                    Puncak pensiun tertinggi pada rentang{' '}
                    <strong className="text-neutral-900">{peakCohort.label} ke depan</strong> ({peakCohort.ageRange}:{' '}
                    <strong className="font-mono text-neutral-900">{peakCohort.count} orang</strong>).
                  </>
                ) : (
                  'Data distribusi dihitung secara otomatis dari tanggal lahir perangkat aktif.'
                )}
              </span>
              {alreadyRetiredCount > 0 && (
                <span className="font-mono text-[10px] text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                  +{alreadyRetiredCount} sudah purna (di luar proyeksi 1–5 thn)
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

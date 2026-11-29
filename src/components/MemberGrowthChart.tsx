import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { TrendingUp, ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';
import { AnggotaFullDetail } from '../types/ppdi';
import { parseCalendarDateParts } from '../utils/ppdiHelpers';

interface MemberGrowthChartProps {
  members: AnggotaFullDetail[];
}

interface MonthlyGrowthDatum {
  key: string; // YYYY-MM
  label: string; // e.g. "Jan 26" or "Jan"
  fullLabel: string; // e.g. "Januari 2026"
  baru: number;
  kumulatif: number;
  delta: number | null;
}

const BULAN_PENDEK = [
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

type RangeMode = '6m' | '12m' | 'year';

const MemberGrowthTooltip = ({ active, payload }: any) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload as MonthlyGrowthDatum | undefined;
  if (!item) return null;

  const deltaLabel =
    item.delta === null
      ? '-'
      : item.delta > 0
      ? `+${item.delta} vs bln lalu`
      : item.delta < 0
      ? `${item.delta} vs bln lalu`
      : 'Sama dgn bln lalu';

  const deltaColor =
    item.delta === null
      ? 'text-neutral-400'
      : item.delta > 0
      ? 'text-emerald-400'
      : item.delta < 0
      ? 'text-rose-400'
      : 'text-neutral-300';

  return (
    <div className="bg-neutral-900/95 text-white p-3 rounded-xl shadow-2xl border border-neutral-700/80 text-xs min-w-[205px]">
      <div className="font-bold text-amber-300 pb-1.5 mb-1.5 border-b border-neutral-800">
        {item.fullLabel}
      </div>
      <div className="space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-neutral-300 font-sans">Anggota Baru</span>
          <span className="font-bold text-emerald-400">+{item.baru} orang</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-neutral-300 font-sans">Perubahan</span>
          <span className={`font-semibold ${deltaColor}`}>{deltaLabel}</span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1 border-t border-neutral-800">
          <span className="text-neutral-300 font-sans">Total Kumulatif</span>
          <span className="text-white font-semibold">{item.kumulatif} orang</span>
        </div>
      </div>
    </div>
  );
};

export const MemberGrowthChart: React.FC<MemberGrowthChartProps> = ({ members }) => {
  const currentYear = new Date().getFullYear();
  const [rangeMode, setRangeMode] = useState<RangeMode>('12m');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);

  // Extract parsed join dates per member (prioritize tgl_bergabung, fallback created_at)
  const parsedJoinDates = useMemo<{
    countsByMonth: Record<string, number>;
    availableYears: number[];
    latestYearWithData: number | null;
  }>(() => {
    const countsByMonth: Record<string, number> = {};
    const yearsSet = new Set<number>([currentYear]);
    let latestYearWithData: number | null = null;

    members.forEach((m) => {
      const rawDate = m.keanggotaan?.tgl_bergabung || m.anggota.created_at;
      const parts = parseCalendarDateParts(rawDate);
      if (!parts || parts.year < 1990 || parts.year > currentYear + 1) return;

      const key = `${parts.year}-${String(parts.month).padStart(2, '0')}`;
      countsByMonth[key] = (countsByMonth[key] || 0) + 1;
      yearsSet.add(parts.year);
      if (latestYearWithData === null || parts.year > latestYearWithData) {
        latestYearWithData = parts.year;
      }
    });

    const availableYears = Array.from(yearsSet).sort((a, b) => b - a);
    return { countsByMonth, availableYears, latestYearWithData };
  }, [members, currentYear]);

  // Build ordered monthly series for the selected period
  const chartData = useMemo<MonthlyGrowthDatum[]>(() => {
    const { countsByMonth } = parsedJoinDates;
    const months: Array<{ year: number; month: number }> = [];

    if (rangeMode === 'year') {
      for (let m = 1; m <= 12; m++) {
        months.push({ year: selectedYear, month: m });
      }
    } else {
      const count = rangeMode === '6m' ? 6 : 12;
      const now = new Date();
      for (let offset = count - 1; offset >= 0; offset--) {
        const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
        months.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
      }
    }

    if (months.length === 0) return [];

    // Compute baseline cumulative count before the start of the selected window
    const firstKey = `${months[0].year}-${String(months[0].month).padStart(2, '0')}`;
    let runningCumulative = 0;
    Object.entries(countsByMonth).forEach(([k, val]) => {
      if (k < firstKey) {
        runningCumulative += val;
      }
    });

    // Previous month value right before the window for accurate first-point delta
    const prevDate = new Date(months[0].year, months[0].month - 2, 1);
    const prevStartKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
    let prevMonthCount: number | null = countsByMonth[prevStartKey] ?? null;

    return months.map(({ year, month }) => {
      const key = `${year}-${String(month).padStart(2, '0')}`;
      const baru = countsByMonth[key] || 0;
      runningCumulative += baru;
      const delta = prevMonthCount === null ? null : baru - prevMonthCount;
      prevMonthCount = baru;

      const shortYear = String(year).slice(-2);
      const label =
        rangeMode === 'year'
          ? BULAN_PENDEK[month - 1]
          : `${BULAN_PENDEK[month - 1]} ${shortYear}`;

      return {
        key,
        label,
        fullLabel: `${BULAN_LENGKAP[month - 1]} ${year}`,
        baru,
        kumulatif: runningCumulative,
        delta,
      };
    });
  }, [parsedJoinDates, rangeMode, selectedYear]);

  // Period summary stats
  const summary = useMemo(() => {
    const totalBaruPeriode = chartData.reduce((acc, d) => acc + d.baru, 0);
    const rataRataBulanan =
      chartData.length > 0 ? Number((totalBaruPeriode / chartData.length).toFixed(1)) : 0;

    const latestMonth = chartData[chartData.length - 1] || null;
    const prevMonth = chartData.length >= 2 ? chartData[chartData.length - 2] : null;
    const latestDelta =
      latestMonth && prevMonth ? latestMonth.baru - prevMonth.baru : null;

    const peakMonth = chartData.reduce<MonthlyGrowthDatum | null>(
      (best, cur) => (!best || cur.baru > best.baru ? cur : best),
      null
    );

    return {
      totalBaruPeriode,
      rataRataBulanan,
      latestMonth,
      latestDelta,
      peakMonth,
    };
  }, [chartData]);

  const showOlderYearHint =
    summary.totalBaruPeriode === 0 &&
    members.length > 0 &&
    parsedJoinDates.latestYearWithData !== null &&
    (rangeMode !== 'year' || selectedYear !== parsedJoinDates.latestYearWithData);

  return (
    <section
      id="tren-pertumbuhan-anggota"
      aria-label="Tren Pertumbuhan Anggota Baru per Bulan"
      className="bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 pb-3.5 border-b border-neutral-200">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[#064E3B] shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-neutral-900 tracking-tight">
              Tren Pertumbuhan Anggota Baru per Bulan
            </h2>
          </div>
          <p className="text-xs text-neutral-500 leading-relaxed">
            Pantau laju penambahan anggota baru setiap bulan berdasarkan tanggal bergabung keanggotaan PPDI.
          </p>

          {/* Quiet summary metadata line */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-1 text-xs text-neutral-600 font-mono tabular-nums">
            <span>
              Total periode:{' '}
              <strong className="text-neutral-900">+{summary.totalBaruPeriode}</strong> anggota
            </span>
            <span aria-hidden="true" className="text-neutral-300">·</span>
            <span>
              Rata-rata:{' '}
              <strong className="text-emerald-800">{summary.rataRataBulanan}</strong> / bln
            </span>
            {summary.latestMonth && (
              <>
                <span aria-hidden="true" className="text-neutral-300">·</span>
                <span className="inline-flex items-center gap-1">
                  <span>{summary.latestMonth.label}:</span>
                  <strong className="text-neutral-900">+{summary.latestMonth.baru}</strong>
                  {summary.latestDelta !== null && summary.latestDelta > 0 && (
                    <span className="inline-flex items-center text-emerald-700 font-semibold">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      +{summary.latestDelta}
                    </span>
                  )}
                  {summary.latestDelta !== null && summary.latestDelta < 0 && (
                    <span className="inline-flex items-center text-rose-600 font-semibold">
                      <ArrowDownRight className="w-3.5 h-3.5" />
                      {summary.latestDelta}
                    </span>
                  )}
                  {summary.latestDelta === 0 && (
                    <span className="inline-flex items-center text-neutral-400">
                      <Minus className="w-3 h-3" />
                    </span>
                  )}
                </span>
              </>
            )}
            {summary.peakMonth && summary.peakMonth.baru > 0 && (
              <>
                <span aria-hidden="true" className="text-neutral-300">·</span>
                <span>
                  Tertinggi:{' '}
                  <strong className="text-[#064E3B]">{summary.peakMonth.label}</strong> (
                  {summary.peakMonth.baru})
                </span>
              </>
            )}
          </div>
        </div>

        {/* Period Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-0.5 bg-neutral-100 rounded-lg border border-neutral-200 text-xs font-medium">
            <button
              type="button"
              onClick={() => setRangeMode('6m')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                rangeMode === '6m'
                  ? 'bg-white text-neutral-900 font-semibold shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              6 Bulan
            </button>
            <button
              type="button"
              onClick={() => setRangeMode('12m')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                rangeMode === '12m'
                  ? 'bg-white text-neutral-900 font-semibold shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              12 Bulan
            </button>
            <button
              type="button"
              onClick={() => setRangeMode('year')}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                rangeMode === 'year'
                  ? 'bg-white text-neutral-900 font-semibold shadow-2xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              Per Tahun
            </button>
          </div>

          {rangeMode === 'year' && (
            <select
              aria-label="Pilih tahun tren pertumbuhan anggota"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="text-xs bg-white border border-neutral-300 rounded-lg px-2.5 py-1.5 text-neutral-800 font-mono font-semibold focus:ring-2 focus:ring-[#064E3B] outline-none cursor-pointer"
            >
              {parsedJoinDates.availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Tahun {yr}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Helpful hint when selected rolling window has no joins yet, but older year has records */}
      {showOlderYearHint && parsedJoinDates.latestYearWithData !== null && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          <span>
            Belum ada anggota baru tercatat pada periode ini. Data bergabung terakhir tercatat di tahun{' '}
            <strong className="font-mono">{parsedJoinDates.latestYearWithData}</strong>.
          </span>
          <button
            type="button"
            onClick={() => {
              const targetYear = parsedJoinDates.latestYearWithData;
              if (targetYear !== null) {
                setSelectedYear(targetYear);
                setRangeMode('year');
              }
            }}
            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
          >
            Lihat Tahun {parsedJoinDates.latestYearWithData}
          </button>
        </div>
      )}

      {/* Recharts AreaChart */}
      <div className="h-64 sm:h-72 w-full pt-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={chartData}
            margin={{ top: 14, right: 16, left: -16, bottom: 8 }}
          >
            <defs>
              <linearGradient id="memberGrowthFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#059669" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#059669" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#4B5563', fontWeight: 500 }}
              tickLine={false}
              axisLine={{ stroke: '#D1D5DB' }}
              dy={6}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#4B5563' }}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              content={<MemberGrowthTooltip />}
              cursor={{ stroke: '#064E3B', strokeWidth: 1, strokeDasharray: '4 4' }}
            />
            {summary.rataRataBulanan > 0 && (
              <ReferenceLine
                y={summary.rataRataBulanan}
                stroke="#D97706"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: `Rata-rata: ${summary.rataRataBulanan}/bln`,
                  position: 'insideTopRight',
                  fill: '#B45309',
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
            )}
            <Area
              type="monotone"
              dataKey="baru"
              name="Anggota Baru"
              stroke="#064E3B"
              strokeWidth={2.5}
              fill="url(#memberGrowthFill)"
              dot={{ r: 3.5, fill: '#064E3B', stroke: '#ffffff', strokeWidth: 1.5 }}
              activeDot={{ r: 5.5, fill: '#D97706', stroke: '#ffffff', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Subtle Chart Legend Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100 text-[11px] text-neutral-500">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#064E3B] rounded-full shrink-0" />
            <span>Jumlah anggota baru per bulan</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-dashed border-amber-600 shrink-0" />
            <span>Garis rata-rata bulanan</span>
          </span>
        </div>
        <span className="text-neutral-400">
          Arahkan kursor ke titik grafik untuk melihat rincian &amp; total kumulatif
        </span>
      </div>
    </section>
  );
};

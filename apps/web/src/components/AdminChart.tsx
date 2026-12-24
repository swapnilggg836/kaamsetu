'use client';

import { useI18n } from './I18nProvider';

export interface DailyActivityPoint {
  date: string;
  jobs: number;
  applications: number;
}

export function Admin30DayChart({ data }: { data: DailyActivityPoint[] }) {
  const { t } = useI18n();

  if (data.length === 0) {
    return null;
  }

  const width = 680;
  const height = 220;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(4, ...data.map((d) => Math.max(d.jobs, d.applications)));
  const stepX = data.length > 1 ? plotW / (data.length - 1) : plotW;

  const pt = (idx: number, val: number) => {
    const x = padLeft + idx * stepX;
    const y = padTop + plotH - (val / maxVal) * plotH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };

  const appsLine = data.map((d, i) => pt(i, d.applications)).join(' ');
  const jobsLine = data.map((d, i) => pt(i, d.jobs)).join(' ');
  const appsArea = `${padLeft},${padTop + plotH} ${appsLine} ${padLeft + (data.length - 1) * stepX},${padTop + plotH}`;

  const yTicks = [0, Math.ceil(maxVal / 2), maxVal];
  const labelIndices = [0, Math.floor((data.length - 1) / 2), data.length - 1];

  return (
    <div style={{ display: 'grid', gap: '10px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <strong style={{ color: 'var(--ks-navy)', fontSize: '16px' }}>{t.admin.trend30Days}</strong>
        <div style={{ display: 'flex', gap: '14px', fontSize: '12.5px', fontWeight: 700 }}>
          <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#2563EB' }}
          >
            <span
              style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#2563EB' }}
            />
            {t.admin.appsSeriesLabel}
          </span>
          <span
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#B45309' }}
          >
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '50%',
                background: 'var(--ks-yellow)',
              }}
            />
            {t.admin.jobsSeriesLabel}
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
        role="img"
        aria-label={t.admin.trend30Days}
      >
        <defs>
          <linearGradient id="ksAppsFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const y = padTop + plotH - (tick / maxVal) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray="3 3"
              />
              <text x={padLeft - 6} y={y + 4} textAnchor="end" fontSize="11" fill="#64748B">
                {tick}
              </text>
            </g>
          );
        })}

        <polygon points={appsArea} fill="url(#ksAppsFill)" />
        <polyline fill="none" stroke="#2563EB" strokeWidth="2.6" points={appsLine} />
        <polyline fill="none" stroke="#E4B84F" strokeWidth="2.6" points={jobsLine} />

        {labelIndices.map((idx) => {
          const d = data[idx];
          if (!d) return null;
          const x = padLeft + idx * stepX;
          return (
            <text
              key={d.date}
              x={x}
              y={height - 8}
              textAnchor={idx === 0 ? 'start' : idx === data.length - 1 ? 'end' : 'middle'}
              fontSize="11"
              fill="#64748B"
            >
              {d.date.slice(5)}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

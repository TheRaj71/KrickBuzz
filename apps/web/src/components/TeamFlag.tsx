import * as React from 'react';
import { cn } from '@/lib/utils';

export interface TeamMeta {
  code: string;
  shortName: string;
  color: string;
}

const TEAM_CATALOG: Record<string, TeamMeta> = {
  // International
  india: { code: 'IND', shortName: 'India', color: '#1d4ed8' },
  ind: { code: 'IND', shortName: 'India', color: '#1d4ed8' },
  'india legends': { code: 'IND', shortName: 'India Legends', color: '#1d4ed8' },
  'india women': { code: 'INDW', shortName: 'India W', color: '#2563eb' },
  indw: { code: 'INDW', shortName: 'India W', color: '#2563eb' },
  'ind-w': { code: 'INDW', shortName: 'India W', color: '#2563eb' },

  australia: { code: 'AUS', shortName: 'Australia', color: '#ca8a04' },
  aus: { code: 'AUS', shortName: 'Australia', color: '#ca8a04' },
  'australia legends': { code: 'AUS', shortName: 'Aus Legends', color: '#ca8a04' },
  'australia women': { code: 'AUSW', shortName: 'Australia W', color: '#eab308' },
  ausw: { code: 'AUSW', shortName: 'Australia W', color: '#eab308' },
  'aus-w': { code: 'AUSW', shortName: 'Australia W', color: '#eab308' },

  'sri lanka': { code: 'SL', shortName: 'Sri Lanka', color: '#1e3a8a' },
  sl: { code: 'SL', shortName: 'Sri Lanka', color: '#1e3a8a' },

  'south africa': { code: 'RSA', shortName: 'South Africa', color: '#15803d' },
  rsa: { code: 'RSA', shortName: 'South Africa', color: '#15803d' },
  sa: { code: 'RSA', shortName: 'South Africa', color: '#15803d' },
  'south africa women': { code: 'RSAW', shortName: 'South Africa W', color: '#16a34a' },
  rsaw: { code: 'RSAW', shortName: 'South Africa W', color: '#16a34a' },
  'sa-w': { code: 'RSAW', shortName: 'South Africa W', color: '#16a34a' },

  england: { code: 'ENG', shortName: 'England', color: '#b91c1c' },
  eng: { code: 'ENG', shortName: 'England', color: '#b91c1c' },

  'new zealand': { code: 'NZ', shortName: 'New Zealand', color: '#1e293b' },
  nz: { code: 'NZ', shortName: 'New Zealand', color: '#1e293b' },

  pakistan: { code: 'PAK', shortName: 'Pakistan', color: '#166534' },
  pak: { code: 'PAK', shortName: 'Pakistan', color: '#166534' },

  'west indies': { code: 'WI', shortName: 'West Indies', color: '#7f1d1d' },
  wi: { code: 'WI', shortName: 'West Indies', color: '#7f1d1d' },

  bangladesh: { code: 'BAN', shortName: 'Bangladesh', color: '#047857' },
  ban: { code: 'BAN', shortName: 'Bangladesh', color: '#047857' },

  afghanistan: { code: 'AFG', shortName: 'Afghanistan', color: '#1d4ed8' },
  afg: { code: 'AFG', shortName: 'Afghanistan', color: '#1d4ed8' },

  // Leagues & Domestic
  'melbourne renegades': { code: 'MLR', shortName: 'Renegades', color: '#dc2626' },
  renegades: { code: 'MLR', shortName: 'Renegades', color: '#dc2626' },
  mlr: { code: 'MLR', shortName: 'Renegades', color: '#dc2626' },

  'hobart hurricanes': { code: 'HBH', shortName: 'Hurricanes', color: '#7c3aed' },
  hurricanes: { code: 'HBH', shortName: 'Hurricanes', color: '#7c3aed' },
  hbh: { code: 'HBH', shortName: 'Hurricanes', color: '#7c3aed' },

  'sydney thunder': { code: 'SYT', shortName: 'Thunder', color: '#65a30d' },
  thunder: { code: 'SYT', shortName: 'Thunder', color: '#65a30d' },
  syt: { code: 'SYT', shortName: 'Thunder', color: '#65a30d' },

  'adelaide strikers': { code: 'ADS', shortName: 'Strikers', color: '#0284c7' },
  strikers: { code: 'ADS', shortName: 'Strikers', color: '#0284c7' },
  ads: { code: 'ADS', shortName: 'Strikers', color: '#0284c7' },

  mumbai: { code: 'MUM', shortName: 'Mumbai', color: '#1d4ed8' },
  mum: { code: 'MUM', shortName: 'Mumbai', color: '#1d4ed8' },

  hyderabad: { code: 'HYD', shortName: 'Hyderabad', color: '#ea580c' },
  hyd: { code: 'HYD', shortName: 'Hyderabad', color: '#ea580c' },

  delhi: { code: 'DEL', shortName: 'Delhi', color: '#2563eb' },
  del: { code: 'DEL', shortName: 'Delhi', color: '#2563eb' },

  chhattisgarh: { code: 'CG', shortName: 'Chhattisgarh', color: '#0f766e' },
  cg: { code: 'CG', shortName: 'Chhattisgarh', color: '#0f766e' },
};

const FALLBACK_COLORS = ['#334155', '#0f766e', '#1d4ed8', '#b45309', '#be123c', '#4338ca', '#15803d'];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function buildCodeFromName(teamName: string): string {
  const cleaned = teamName.replace(/[^a-zA-Z0-9\s]/g, '').trim();
  if (!cleaned) return 'TM';
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => w.charAt(0).toUpperCase())
      .join('');
  }
  return cleaned.slice(0, 3).toUpperCase();
}

export function getTeamMeta(teamName: string): TeamMeta {
  const key = teamName.trim().toLowerCase();
  const direct = TEAM_CATALOG[key];
  if (direct) return direct;

  // Match by prefix for variations like "India U19" or "India A"
  for (const [entryKey, meta] of Object.entries(TEAM_CATALOG)) {
    if (entryKey.length >= 4 && key.includes(entryKey)) {
      return { ...meta, shortName: teamName.trim() };
    }
  }

  const color = FALLBACK_COLORS[hashString(key) % FALLBACK_COLORS.length] ?? '#334155';
  const code = buildCodeFromName(teamName);
  return {
    code,
    shortName: teamName.trim() || code,
    color,
  };
}

export type TeamFlagSize = 'xs' | 'sm' | 'md' | 'lg';

export interface TeamFlagProps {
  team: string;
  code?: string;
  size?: TeamFlagSize;
  className?: string;
}

const SIZE_CLASSES: Record<TeamFlagSize, { box: string; w: number; h: number }> = {
  xs: { box: 'h-3.5 w-5 rounded-[3px]', w: 20, h: 14 },
  sm: { box: 'h-4 w-6 rounded-[4px]', w: 24, h: 16 },
  md: { box: 'h-5 w-7 rounded-[4px]', w: 28, h: 20 },
  lg: { box: 'h-7 w-10 rounded-[5px]', w: 40, h: 28 },
};

function renderFlagArtwork(resolvedCode: string, fallbackColor: string): React.ReactNode {
  switch (resolvedCode) {
    case 'IND':
    case 'INDW':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="6.67" y="0" fill="#f97316" />
          <rect width="30" height="6.67" y="6.67" fill="#f8fafc" />
          <rect width="30" height="6.67" y="13.33" fill="#16a34a" />
          <circle cx="15" cy="10" r="2.2" fill="none" stroke="#1e3a8a" strokeWidth="0.7" />
          <circle cx="15" cy="10" r="0.6" fill="#1e3a8a" />
        </svg>
      );

    case 'AUS':
    case 'AUSW':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#1e3a8a" />
          <rect width="14" height="10" fill="#1e3a8a" />
          <path d="M0 0L14 10M14 0L0 10" stroke="#f8fafc" strokeWidth="2.1" />
          <path d="M0 0L14 10M14 0L0 10" stroke="#dc2626" strokeWidth="0.9" />
          <path d="M7 0V10M0 5H14" stroke="#f8fafc" strokeWidth="3" />
          <path d="M7 0V10M0 5H14" stroke="#dc2626" strokeWidth="1.6" />
          <circle cx="7" cy="15" r="1.6" fill="#f8fafc" />
          <circle cx="22.5" cy="4.5" r="1" fill="#f8fafc" />
          <circle cx="25.8" cy="8.5" r="0.9" fill="#f8fafc" />
          <circle cx="20" cy="9.5" r="0.9" fill="#f8fafc" />
          <circle cx="22.5" cy="15.5" r="1.1" fill="#f8fafc" />
          <circle cx="24.2" cy="11.8" r="0.6" fill="#f8fafc" />
        </svg>
      );

    case 'SL':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#eab308" />
          <rect x="1.8" y="1.8" width="4.4" height="16.4" fill="#15803d" />
          <rect x="6.2" y="1.8" width="4.4" height="16.4" fill="#ea580c" />
          <rect x="12.2" y="1.8" width="16" height="16.4" fill="#7f1d1d" />
          <circle cx="20.2" cy="10" r="3.4" fill="#eab308" />
          <circle cx="20.2" cy="10" r="1.9" fill="#7f1d1d" />
        </svg>
      );

    case 'RSA':
    case 'RSAW':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="10" y="0" fill="#dc2626" />
          <rect width="30" height="10" y="10" fill="#1d4ed8" />
          <path d="M0 0L12 10L0 20Z" fill="#0f172a" />
          <path d="M0 0L13 10L0 20" fill="none" stroke="#eab308" strokeWidth="1.8" />
          <path d="M0 0L13.5 10L30 10M0 20L13.5 10" fill="none" stroke="#f8fafc" strokeWidth="4.6" />
          <path d="M0 0L13.5 10L30 10M0 20L13.5 10" fill="none" stroke="#15803d" strokeWidth="3" />
          <path d="M0 0L10.2 10L0 20Z" fill="#0f172a" />
        </svg>
      );

    case 'ENG':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#f8fafc" />
          <rect x="12.8" y="0" width="4.4" height="20" fill="#dc2626" />
          <rect x="0" y="7.8" width="30" height="4.4" fill="#dc2626" />
        </svg>
      );

    case 'NZ':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#0f172a" />
          <path d="M0 0L14 10M14 0L0 10" stroke="#f8fafc" strokeWidth="2.1" />
          <path d="M0 0L14 10M14 0L0 10" stroke="#dc2626" strokeWidth="0.9" />
          <path d="M7 0V10M0 5H14" stroke="#f8fafc" strokeWidth="3" />
          <path d="M7 0V10M0 5H14" stroke="#dc2626" strokeWidth="1.6" />
          <circle cx="22.5" cy="4.8" r="1.2" fill="#dc2626" stroke="#f8fafc" strokeWidth="0.5" />
          <circle cx="26" cy="9" r="1.1" fill="#dc2626" stroke="#f8fafc" strokeWidth="0.5" />
          <circle cx="19.8" cy="9.8" r="1.1" fill="#dc2626" stroke="#f8fafc" strokeWidth="0.5" />
          <circle cx="22.8" cy="15.5" r="1.3" fill="#dc2626" stroke="#f8fafc" strokeWidth="0.5" />
        </svg>
      );

    case 'PAK':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#14532d" />
          <rect width="7.5" height="20" fill="#f8fafc" />
          <circle cx="19.2" cy="10" r="4.6" fill="#f8fafc" />
          <circle cx="20.6" cy="9.2" r="4" fill="#14532d" />
          <circle cx="22" cy="7.6" r="1.2" fill="#f8fafc" />
        </svg>
      );

    case 'WI':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#7f1d1d" />
          <rect x="0" y="15.5" width="30" height="4.5" fill="#0369a1" />
          <rect x="12" y="5" width="1.8" height="10" rx="0.6" fill="#eab308" />
          <rect x="14.9" y="5" width="1.8" height="10" rx="0.6" fill="#eab308" />
          <rect x="17.8" y="5" width="1.8" height="10" rx="0.6" fill="#eab308" />
          <rect x="11.6" y="4.2" width="8.4" height="1.2" rx="0.5" fill="#f8fafc" />
        </svg>
      );

    case 'BAN':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#065f46" />
          <circle cx="13.5" cy="10" r="5.2" fill="#dc2626" />
        </svg>
      );

    case 'AFG':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="10" height="20" x="0" fill="#111827" />
          <rect width="10" height="20" x="10" fill="#dc2626" />
          <rect width="10" height="20" x="20" fill="#15803d" />
          <circle cx="15" cy="10" r="2.8" fill="none" stroke="#f8fafc" strokeWidth="1" />
        </svg>
      );

    // Leagues & Domestic crests (flat geometric SVG, no gradients)
    case 'MLR':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#111827" />
          <path d="M0 20L18 0H30L12 20Z" fill="#dc2626" />
          <circle cx="15" cy="10" r="3.4" fill="#111827" stroke="#f8fafc" strokeWidth="1.2" />
          <path d="M12.5 10H17.5" stroke="#dc2626" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case 'HBH':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#4c1d95" />
          <rect x="0" y="14" width="30" height="6" fill="#0f172a" />
          <path d="M8 10C10.5 6 19.5 6 22 10C19.5 14 10.5 14 8 10Z" fill="#a78bfa" />
          <circle cx="15" cy="10" r="2" fill="#f8fafc" />
        </svg>
      );

    case 'SYT':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#111827" />
          <rect x="0" y="0" width="8" height="20" fill="#65a30d" />
          <path d="M19.5 3L13 11H17.2L14.5 17L22.5 9H18L19.5 3Z" fill="#84cc16" />
        </svg>
      );

    case 'ADS':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#0369a1" />
          <rect x="0" y="14" width="30" height="6" fill="#0c4a6e" />
          <path d="M6 13L15 4L24 13H19.5L15 8.5L10.5 13H6Z" fill="#38bdf8" />
        </svg>
      );

    case 'MUM':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#1e3a8a" />
          <rect x="0" y="8" width="30" height="4" fill="#f59e0b" />
          <path d="M9 14V6L15 11L21 6V14" fill="none" stroke="#f8fafc" strokeWidth="2.1" strokeLinejoin="round" />
        </svg>
      );

    case 'HYD':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#ea580c" />
          <path d="M0 13H30V20H0Z" fill="#18181b" />
          <circle cx="15" cy="9.5" r="4" fill="#facc15" />
        </svg>
      );

    case 'DEL':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#1d4ed8" />
          <path d="M0 0H12L30 20H18Z" fill="#dc2626" />
          <circle cx="15" cy="10" r="2.8" fill="#f8fafc" />
        </svg>
      );

    case 'CG':
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill="#0f766e" />
          <rect x="0" y="13" width="30" height="7" fill="#134e4a" />
          <polygon points="15,4 21,10 15,16 9,10" fill="#f8fafc" />
          <polygon points="15,7 18,10 15,13 12,10" fill="#0f766e" />
        </svg>
      );

    default: {
      const label = resolvedCode.slice(0, 3);
      return (
        <svg viewBox="0 0 30 20" className="h-full w-full" aria-hidden="true">
          <rect width="30" height="20" fill={fallbackColor} />
          <circle cx="15" cy="10" r="7.5" fill="rgba(9,11,15,0.28)" />
          <text
            x="15"
            y="12.6"
            textAnchor="middle"
            fill="#f8fafc"
            fontSize="7.4"
            fontWeight="700"
            fontFamily="Inter, system-ui, sans-serif"
            letterSpacing="0.4"
          >
            {label}
          </text>
        </svg>
      );
    }
  }
}

export function TeamFlag({ team, code, size = 'sm', className }: TeamFlagProps) {
  const meta = getTeamMeta(team);
  const resolvedCode = (code?.trim() || meta.code).toUpperCase();
  const dims = SIZE_CLASSES[size];

  return (
    <span
      title={team}
      aria-label={team}
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden border border-white/15 bg-neutral-900',
        dims.box,
        className
      )}
    >
      {renderFlagArtwork(resolvedCode, meta.color)}
    </span>
  );
}

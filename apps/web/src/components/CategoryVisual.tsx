'use client';

const VISUAL_MAP: Record<
  string,
  {
    bg: string;
    accent: string;
    fg: string;
    badge: 'textile' | 'shop' | 'packing' | 'tools' | 'clean';
    photo: string;
  }
> = {
  shirt: {
    bg: '#FCE7F3',
    accent: '#DB2777',
    fg: '#831843',
    badge: 'textile',
    photo: '/images/cat-saree-textile.jpg',
  },
  sparkles: {
    bg: '#FFF4C7',
    accent: '#D97706',
    fg: '#17324D',
    badge: 'textile',
    photo: '/images/cat-saree-textile.jpg',
  },
  layers: {
    bg: '#FEF3C7',
    accent: '#B45309',
    fg: '#17324D',
    badge: 'packing',
    photo: '/images/cat-packing.jpg',
  },
  package: {
    bg: '#E0F2FE',
    accent: '#0284C7',
    fg: '#17324D',
    badge: 'packing',
    photo: '/images/cat-packing.jpg',
  },
  'check-circle': {
    bg: '#DCFCE7',
    accent: '#16A34A',
    fg: '#14532D',
    badge: 'textile',
    photo: '/images/cat-saree-textile.jpg',
  },
  store: {
    bg: '#FEF3C7',
    accent: '#E4B84F',
    fg: '#17324D',
    badge: 'shop',
    photo: '/images/cat-shop-helper.jpg',
  },
  'shopping-bag': {
    bg: '#FFEDD5',
    accent: '#EA580C',
    fg: '#7C2D12',
    badge: 'shop',
    photo: '/images/cat-shop-helper.jpg',
  },
  box: {
    bg: '#DBEAFE',
    accent: '#2563EB',
    fg: '#1E3A8A',
    badge: 'packing',
    photo: '/images/cat-packing.jpg',
  },
  wrench: {
    bg: '#E2E8F0',
    accent: '#475569',
    fg: '#1E293B',
    badge: 'tools',
    photo: '/images/cat-hardware.jpg',
  },
  truck: {
    bg: '#DCFCE7',
    accent: '#16A34A',
    fg: '#14532D',
    badge: 'clean',
    photo: '/images/cat-hardware.jpg',
  },
};

export function getCategoryPhoto(iconKey?: string | null): string {
  return (iconKey && VISUAL_MAP[iconKey]?.photo) || '/images/cat-shop-helper.jpg';
}

export function CategoryVisual({
  iconKey,
  size = 56,
  variant = 'icon',
  alt = '',
}: {
  iconKey?: string | null;
  size?: number;
  variant?: 'icon' | 'photo';
  alt?: string;
}) {
  const cfg = (iconKey && VISUAL_MAP[iconKey]) || {
    bg: '#E2E8F0',
    accent: '#17324D',
    fg: '#17324D',
    badge: 'shop' as const,
    photo: '/images/cat-shop-helper.jpg',
  };

  if (variant === 'photo') {
    return (
      <div
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: '14px',
          overflow: 'hidden',
          flexShrink: 0,
          border: '1px solid rgba(23, 50, 77, 0.12)',
          background: cfg.bg,
        }}
      >
        <img
          src={cfg.photo}
          alt={alt}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '14px',
        background: cfg.bg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        border: '1px solid rgba(23, 50, 77, 0.08)',
      }}
      aria-hidden="true"
    >
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 32 32" fill="none">
        {cfg.badge === 'textile' && (
          <>
            <path d="M6 10C10 7 22 7 26 10L24 25H8L6 10Z" fill={cfg.accent} opacity="0.9" />
            <path d="M9 14H23M9 19H23" stroke="#FFF4C7" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="16" cy="10" r="2.5" fill="#FFF4C7" />
          </>
        )}
        {cfg.badge === 'shop' && (
          <>
            <rect x="6" y="13" width="20" height="13" rx="2" fill={cfg.fg} />
            <path d="M4 13L7 7H25L28 13H4Z" fill={cfg.accent} />
            <rect x="13" y="18" width="6" height="8" rx="1" fill="#FFF4C7" />
          </>
        )}
        {cfg.badge === 'packing' && (
          <>
            <rect x="6" y="9" width="20" height="17" rx="3" fill={cfg.accent} />
            <path d="M6 15H26" stroke="#FFFFFF" strokeWidth="2" />
            <path d="M16 9V26" stroke="#FFF4C7" strokeWidth="2.5" />
          </>
        )}
        {cfg.badge === 'tools' && (
          <>
            <path
              d="M9 23L21 11M18 8C20 6 24 7 25 9L22 12L20 10L23 7"
              stroke={cfg.fg}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="10" cy="22" r="3" fill={cfg.accent} />
          </>
        )}
        {cfg.badge === 'clean' && (
          <>
            <rect x="5" y="11" width="14" height="12" rx="2" fill={cfg.accent} />
            <path d="M19 14H25L27 18V23H19V14Z" fill={cfg.fg} />
            <circle cx="10" cy="24" r="2.5" fill={cfg.fg} />
            <circle cx="23" cy="24" r="2.5" fill={cfg.accent} />
          </>
        )}
      </svg>
    </div>
  );
}

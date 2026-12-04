/**
 * Tailwind theme mapped on the CSS variables of src/styles/tokens.css.
 * Components never hard-code a colour: use these names (bg-surface, text-ink-2,
 * bg-primary-700, text-tension-ink, shadow-2, rounded-lg, duration-base, ease-standard…).
 *
 * Lives at the project root (not under src/) because the Angular 17 builder only
 * detects a Tailwind config at the workspace/project root.
 *
 * @type {import('tailwindcss').Config}
 */
const v = (name) => `var(--${name})`;
const scale = (prefix) => ({ DEFAULT: v(prefix), soft: v(`${prefix}-soft`), ink: v(`${prefix}-ink`) });

module.exports = {
  content: ['./src/**/*.{html,ts}'],
  corePlugins: {
    // base.css owns the reset (tokens + focus ring); Tailwind's preflight would override it.
    preflight: false,
  },
  theme: {
    screens: {
      sm: '480px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
    },
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      inherit: 'inherit',
      bg: v('c-bg'),
      surface: { DEFAULT: v('c-surface'), 2: v('c-surface-2') },
      border: v('c-border'),
      ink: { DEFAULT: v('c-ink'), 2: v('c-ink-2'), 3: v('c-ink-3') },
      primary: {
        50: v('c-primary-50'),
        100: v('c-primary-100'),
        300: v('c-primary-300'),
        500: v('c-primary-500'),
        600: v('c-primary-600'),
        700: v('c-primary-700'),
        900: v('c-primary-900'),
        DEFAULT: v('c-primary-700'),
      },
      accent: scale('c-accent'),
      calm: scale('c-calm'),
      watch: scale('c-watch'),
      tension: scale('c-tension'),
      danger: scale('c-danger'),
      zone: { calm: v('c-zone-calm'), stress: v('c-zone-stress') },
      focus: v('c-focus'),
      // Derived in base.css: text on solid primary / solid tones, correct in both themes.
      'on-primary': v('c-on-primary'),
      'on-solid': v('c-on-solid'),
      // Dark ink on bright fills (watch, accent) in both themes; primary hover (darker in light, lighter in calm-dark).
      'on-bright': v('c-on-bright'),
      'primary-hover': v('c-primary-hover'),
    },
    fontFamily: {
      sans: v('font-sans'),
      legible: v('font-legible'),
    },
    fontSize: {
      caption: [v('fs-caption'), { lineHeight: v('lh-caption') }],
      body: [v('fs-body'), { lineHeight: v('lh-body') }],
      'body-lg': [v('fs-body-lg'), { lineHeight: v('lh-body-lg') }],
      h2: [v('fs-h2'), { lineHeight: v('lh-h2'), fontWeight: v('fw-h2') }],
      h1: [v('fs-h1'), { lineHeight: v('lh-h1'), fontWeight: v('fw-h1') }],
      display: [v('fs-display'), { lineHeight: v('lh-display'), fontWeight: v('fw-display') }],
    },
    borderRadius: {
      none: '0',
      sm: v('r-sm'),
      DEFAULT: v('r-md'),
      md: v('r-md'),
      lg: v('r-lg'),
      xl: v('r-xl'),
      full: v('r-full'),
    },
    boxShadow: {
      none: 'none',
      1: v('sh-1'),
      2: v('sh-2'),
      3: v('sh-3'),
    },
    extend: {
      spacing: {
        touch: v('touch'),
        'touch-lg': v('touch-lg'),
        header: v('header-h'),
        nav: v('nav-h'),
        rail: v('rail-w'),
      },
      minHeight: { touch: v('touch'), 'touch-lg': v('touch-lg') },
      minWidth: { touch: v('touch'), 'touch-lg': v('touch-lg') },
      maxWidth: { content: v('content-max') },
      transitionDuration: {
        instant: v('d-instant'),
        fast: v('d-fast'),
        base: v('d-base'),
        slow: v('d-slow'),
        hero: v('d-hero'),
      },
      transitionTimingFunction: {
        standard: v('e-standard'),
        exit: v('e-exit'),
        spring: v('e-spring'),
      },
      zIndex: {
        banner: v('z-banner'),
        nav: v('z-nav'),
        sheet: v('z-sheet'),
        toast: v('z-toast'),
      },
    },
  },
  plugins: [],
};

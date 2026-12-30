/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,html}'],
  theme: {
    extend: {
      colors: {
        // Backgrounds
        'bg-primary': '#0d0f0d',
        'bg-secondary': '#131713',
        // A modal surface with no border (#986): a lighter shade than the dimmed table behind
        // it, so the edge of the modal shows where a tap closes it.
        'bg-raised': '#262b26',

        // Text. Every text colour but `text-disabled` (placeholders and decorative glyphs) reaches
        // the WCAG 4.5:1 contrast on each background; muted text does not go on `bg-raised`, where
        // it reaches only 4.07:1 (#3133). `src/tests/themeContrast.test.ts` checks both.
        'text-primary': '#e8e6e3',
        'text-secondary': '#999999',
        'text-muted': '#888888',
        'text-disabled': '#555555',

        // Primary Accent (Sage Green)
        accent: {
          DEFAULT: '#7a9e7a',
          light: '#9cb89c',
          dark: '#4a6a4a',
          darker: '#3a5a3a',
        },

        // Danger (#3130): `DEFAULT` fills the `danger` Button, an action that overwrites or discards, under
        // `text-primary` (5.5:1); `light` is the text of an error or a failure on `bg-secondary` (5.6:1).
        danger: {
          DEFAULT: '#8e4444',
          light: '#c87a7a',
        },

        // Category Colors
        cat: {
          missions: '#7a9e7a',
          dilemmas: '#9e7a7a',
          personnel: '#7a7a9e',
          events: '#9e9a7a',
          equipment: '#7a9a9e',
          ships: '#9a7a9e',
        },

        // Stats
        stat: {
          integrity: '#7a9e7a',
          cunning: '#9e9a7a',
          strength: '#9e7a7a',
        },

        // Icon badges
        'icon-badge': '#a9a9c8',

        // Skill tags
        'skill-tag': '#c8a8a8',
      },

      fontFamily: {
        // Tailwind 3's default sans stack. Under @config, Tailwind 4 falls back to an
        // older stack with no ui-sans-serif or system-ui, which changes the page's
        // default font and font-sans on Linux and Android (#375).
        sans: [
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          '"Noto Sans"',
          'sans-serif',
          '"Apple Color Emoji"',
          '"Segoe UI Emoji"',
          '"Segoe UI Symbol"',
          '"Noto Color Emoji"',
        ],
        display: ['Oswald', 'sans-serif'],
        body: ['IBM Plex Sans', 'system-ui', 'sans-serif'],
        mono: ['IBM Plex Mono', 'monospace'],
      },

      fontSize: {
        xxs: ['9px', { lineHeight: '1' }],
        xs: ['10px', { lineHeight: '1.2' }],
        sm: ['11px', { lineHeight: '1.5' }],
        base: ['12px', { lineHeight: '1.5' }],
        md: ['13px', { lineHeight: '1.5' }],
        lg: ['14px', { lineHeight: '1.4' }],
        xl: ['15px', { lineHeight: '1.4' }],
        '2xl': ['22px', { lineHeight: '1.2' }],
        '3xl': ['28px', { lineHeight: '1.1' }],
      },

      letterSpacing: {
        tight: '0.02em',
        normal: '0.05em',
        wide: '0.08em',
        wider: '0.1em',
        widest: '0.15em',
      },

      borderRadius: {
        sm: '3px',
        md: '4px',
        lg: '6px',
        xl: '8px',
      },

      backgroundImage: {
        'gradient-page': 'linear-gradient(180deg, #0d0f0d 0%, #131713 100%)',
        'gradient-button': 'linear-gradient(135deg, #4a6a4a 0%, #3a5a3a 100%)',
        'gradient-bar-green': 'linear-gradient(180deg, #7a9e7a 0%, #4a6a4a 100%)',
        'gradient-bar-amber': 'linear-gradient(180deg, #8a7a5a 0%, #5a4a3a 100%)',
      },

      transitionDuration: {
        fast: '100ms',
        default: '150ms',
        slow: '200ms',
        expand: '300ms',
      },

      // The large card preview fades in when it opens (#763). A face-down pile riffles when
      // its Shuffle button runs, or shows a still ring under `prefers-reduced-motion` (#786).
      // A zone of the practice table that receives a dropped card rings, and its count bumps
      // (#778); both last `LANDED_CUE_MS` (`LandedZoneContext.tsx`). Every one of these uses
      // only box-shadow, opacity and transform, so nothing reflows.
      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'landed-ring': {
          '0%': { boxShadow: '0 0 0 2px rgba(122, 158, 122, 1)', opacity: '1' },
          '100%': { boxShadow: '0 0 0 8px rgba(122, 158, 122, 0)', opacity: '0' },
        },
        'landed-bump': {
          '0%': { transform: 'scale(1)' },
          '35%': { transform: 'scale(1.4)' },
          '100%': { transform: 'scale(1)' },
        },
        'pile-shuffle': {
          '0%, 100%': { transform: 'translateX(0) rotate(0deg)' },
          '20%': { transform: 'translateX(-4px) rotate(-6deg)' },
          '45%': { transform: 'translateX(4px) rotate(6deg)' },
          '70%': { transform: 'translateX(-2px) rotate(-3deg)' },
        },
        'pile-shuffle-ring': {
          '0%, 99%': { boxShadow: '0 0 0 2px #9cb89c' },
          '100%': { boxShadow: '0 0 0 0 transparent' },
        },
      },
      animation: {
        'fade-in': 'fade-in 100ms ease-out',
        'landed-ring': 'landed-ring 450ms ease-out forwards',
        'landed-bump': 'landed-bump 450ms ease-out',
        'pile-shuffle': 'pile-shuffle 400ms ease-in-out',
        'pile-shuffle-ring': 'pile-shuffle-ring 400ms step-end',
      },
    },
  },
  plugins: [],
};

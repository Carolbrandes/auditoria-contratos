import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        night: '#050B16',
        deep: '#0A1628',
        panel: '#0E2038',
        panel2: '#122A47',
        ice: '#E8F1FF',
        mute: '#8FA8C6',
        card: '#C3D6EE',
        cyan: '#22B8F0',
        volt: '#7DE23E',
        violet: '#7B6BD6',
        ink: '#E8F1FF',
        paper: '#050B16',
        rule: 'rgba(120, 180, 255, 0.18)',
        rust: '#FF8B8B',
        pine: '#7DE23E',
        gold: '#22B8F0',
      },
      fontFamily: {
        display: ['var(--font-display)', '"Chakra Petch"', 'sans-serif'],
        serif: ['var(--font-display)', '"Chakra Petch"', 'sans-serif'],
        sans: ['var(--font-sans)', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', '"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;

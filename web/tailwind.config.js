/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: '#E4E3DD',
        surface: '#FBFAF7',
        ledger: '#12574A',
        'ledger-weak': '#DBE7E1',
        stamp: '#9A2A24',
        'stamp-weak': '#F2E2DF',
        ink: '#11181A',
        'ink-soft': '#2F3B3F',
        muted: '#576266'
      },
      fontFamily: {
        mono: ['"IBM Plex Mono"', 'monospace', 'ui-monospace'],
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
      }
    },
  },
  plugins: [],
}

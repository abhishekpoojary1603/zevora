/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        wine: {
          DEFAULT: '#541320',
          50: '#FBF3F4',
          100: '#F5E1E4',
          200: '#E8BFC6',
          300: '#D48E9A',
          400: '#B55365',
          500: '#8E2A3D',
          600: '#6F1B2B',
          700: '#541320',
          800: '#3D0D17',
          900: '#2A080F',
        },
        roseaccent: {
          DEFAULT: '#C84B65',
          soft: '#FCECE8',
          deep: '#A5354E',
        },
        blush: {
          DEFAULT: '#FCECE8',
          deep: '#F7D7CF',
          light: '#FFF5F2',
        },
        gold: {
          DEFAULT: '#C9A45C',
          light: '#E3C98D',
          dark: '#9C7A35',
          shimmer: '#F5E5BC',
        },
        ivory: {
          DEFAULT: '#FFF8F1',
          warm: '#FFF3E7',
          card: '#FFFCF8',
        },
        ink: {
          DEFAULT: '#2B171B',
          muted: '#6A4E54',
          soft: '#8F7177',
        },
        midnight: {
          DEFAULT: '#0E1B33',
          deep: '#070E1C',
          soft: '#1B2D4E',
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 8px 30px -10px rgba(84, 19, 32, 0.12)',
        luxury: '0 20px 50px -18px rgba(84, 19, 32, 0.22)',
        gold: '0 10px 30px -10px rgba(201, 164, 92, 0.35)',
        glass: '0 8px 32px rgba(84, 19, 32, 0.08)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
      backgroundImage: {
        'gold-gradient': 'linear-gradient(120deg, #9C7A35 0%, #E3C98D 45%, #C9A45C 65%, #F5E5BC 100%)',
        'wine-gradient': 'linear-gradient(135deg, #541320 0%, #7C1E33 60%, #9E2E48 100%)',
      },
    },
  },
  plugins: [],
};

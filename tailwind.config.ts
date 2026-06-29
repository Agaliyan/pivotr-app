import { type Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/app/**/*.{ts,tsx,js,jsx}',
    './src/components/**/*.{ts,tsx,js,jsx}',
    './src/pages/**/*.{ts,tsx,js,jsx}',
    './src/**/*.{ts,tsx,js,jsx}',
  ],
  theme: {
    extend: {
      colors: {
        background: '#1A1614',
        foreground: '#F5F5F0',
        card: '#292524',
        'card-foreground': '#F5F5F0',
        border: '#27211D',
        accent: '#D97706',
        'accent-foreground': '#F5F5F0',
        muted: '#292524',
        'muted-foreground': '#A8A29E',
        secondary: '#292524',
        'secondary-foreground': '#F5F5F0',
        destructive: '#7C2D12',
        ring: '#D97706',
        sidebar: '#1A1614',
        'sidebar-foreground': '#F5F5F0',
        'sidebar-primary': '#292524',
        'sidebar-primary-foreground': '#F5F5F0',
        'sidebar-accent': '#D97706',
        'sidebar-accent-foreground': '#F5F5F0',
        'sidebar-border': '#27211D',
        'sidebar-ring': '#D97706',
        'chart-1': '#D97706',
        'chart-2': '#A16207',
        'chart-3': '#F59E42',
        'chart-4': '#F5F5F0',
        'chart-5': '#292524',
      },
      borderRadius: {
        lg: '1rem',
        xl: '1.25rem',
      },
      fontFamily: {
        serif: ['Merriweather', 'serif'],
        sans: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;

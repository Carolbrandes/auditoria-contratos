import type { Metadata } from 'next';
import { Chakra_Petch, IBM_Plex_Mono, Inter } from 'next/font/google';
import { QueryProvider } from '@/components/QueryProvider';
import './globals.css';

const sans = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
});

const display = Chakra_Petch({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
});

const mono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: {
    default: 'Cockpit de Auditoria Contratual',
    template: '%s · Cockpit de Auditoria',
  },
  description:
    'Cockpit de auditoria contratual por regional: fila de exceções, cálculo determinístico, timeline jurídica e aprovação.',
  themeColor: '#050B16',
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className={`${sans.variable} ${display.variable} ${mono.variable} font-sans antialiased`}>
        <a href="#conteudo" className="skip-link">
          Ir para o conteúdo
        </a>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}

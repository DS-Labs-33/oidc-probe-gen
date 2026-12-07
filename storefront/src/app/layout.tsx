import React from 'react';
import { Fraunces, Hanken_Grotesk, Cinzel } from 'next/font/google';
import '../styles/theme.css';
import '../styles/globals.css';
import { appConfig } from '../config';
import { PublicLayout } from '../layouts';
import { AppProviders, QueryProvider } from '../providers';

export const metadata = {
  title: appConfig.seo.titleDefault,
  description: appConfig.seo.descriptionDefault,
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

const fraunces = Fraunces({
  subsets: ['latin'],
  display: 'swap',
  weight: ['300', '400', '500', '600'],
  variable: '--font-fraunces',
});

const hankenGrotesk = Hanken_Grotesk({
  subsets: ['latin'],
  display: 'swap',
  weight: ['400', '500', '600', '700'],
  variable: '--font-hanken',
});

const cinzel = Cinzel({
  subsets: ['latin'],
  display: 'swap',
  weight: ['400', '500', '600', '700'],
  variable: '--font-cinzel',
});

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${fraunces.variable} ${hankenGrotesk.variable} ${cinzel.variable}`}>
      <body>
        <QueryProvider>
          <AppProviders>
            <PublicLayout>{children}</PublicLayout>
          </AppProviders>
        </QueryProvider>
      </body>
    </html>
  );
}

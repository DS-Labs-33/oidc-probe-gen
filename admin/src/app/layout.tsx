import React from 'react';
import './globals.css';
import { DialogProvider } from '../components/ui/DialogContext';
import { AuthProvider } from '../components/AuthProvider';
import { AdminShell } from '../components/AdminShell';

import { FormSafetyProvider } from '../components/ui/FormSafetyContext';

export const metadata = {
  title: 'DClub Admin | Merchant Control Center',
  description: 'Management portal for DClub Couture orders, inventory, and operations.',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-dark.png', type: 'image/png', media: '(prefers-color-scheme: dark)' },
      { url: '/favicon-light.png', type: 'image/png', media: '(prefers-color-scheme: light)' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <DialogProvider>
          <FormSafetyProvider>
            <AuthProvider>
              <AdminShell>
                {children}
              </AdminShell>
            </AuthProvider>
          </FormSafetyProvider>
        </DialogProvider>
      </body>
    </html>
  );
}

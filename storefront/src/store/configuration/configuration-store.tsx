'use client';

import React, { createContext, useContext, useMemo } from 'react';
import type { AppConfig } from '../../config';
import { appConfig } from '../../config';

interface ConfigurationState {
  config: AppConfig;
}

const ConfigurationContext = createContext<ConfigurationState | undefined>(undefined);

export function ConfigurationProvider({
  children,
  config = appConfig,
}: {
  children: React.ReactNode;
  config?: AppConfig;
}) {
  const value = useMemo(() => ({ config }), [config]);

  return <ConfigurationContext.Provider value={value}>{children}</ConfigurationContext.Provider>;
}

export function useConfigurationStore() {
  const context = useContext(ConfigurationContext);

  if (!context) {
    throw new Error('useConfigurationStore must be used within ConfigurationProvider');
  }

  return context;
}

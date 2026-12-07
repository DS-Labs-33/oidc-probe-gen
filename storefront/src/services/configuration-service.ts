import { appConfig, type AppConfig } from '../config';

export interface ConfigurationService {
  getAppConfig(): AppConfig;
}

export const configurationService: ConfigurationService = {
  getAppConfig() {
    return appConfig;
  },
};

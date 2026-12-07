export const getHealth = async () => {
  return { status: 'ok', timestamp: new Date().toISOString() };
};

export const getReadiness = async () => {
  // In the future, check DB connection here
  return { status: 'ready', timestamp: new Date().toISOString() };
};

export const getLiveness = async () => {
  return { status: 'alive', timestamp: new Date().toISOString() };
};

export const getVersion = async () => {
  return {
    name: '@dclub/api',
    version: '1.0.0', // This could be dynamically loaded from package.json
  };
};

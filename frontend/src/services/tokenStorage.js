export const getStoredTokens = (storage = globalThis.localStorage) => {
  try {
    const tokens = JSON.parse(storage.getItem("token"));
    return tokens && typeof tokens === "object" ? tokens : null;
  } catch {
    return null;
  }
};

export const saveStoredTokens = (tokens, storage = globalThis.localStorage, session = globalThis.sessionStorage) => {
  const value = JSON.stringify(tokens);
  storage.setItem("token", value);
  session?.setItem("token", value);
};

export const clearStoredSession = (storage = globalThis.localStorage, session = globalThis.sessionStorage) => {
  storage.removeItem("token");
  storage.removeItem("data");
  session?.removeItem("token");
};

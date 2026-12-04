import AsyncStorage from "@react-native-async-storage/async-storage";

type Primitive = string | number | boolean | null;

// Wrapper key-value unico per lo storage locale. Non lancia mai eccezioni.
export const storage = {
  async getItem<T>(key: string, fallback: T): Promise<T | null> {
    try {
      const raw = await AsyncStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw) as T;
    } catch (e) {
      console.warn("[storage] getItem fallito", key, e);
      return fallback;
    }
  },
  async setItem(key: string, value: Primitive): Promise<boolean> {
    try {
      await AsyncStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn("[storage] setItem fallito", key, e);
      return false;
    }
  },
};

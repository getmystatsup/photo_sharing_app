import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const memoryStore = new Map<string, string>();

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    memoryStore.set(key, value);
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, value);
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    if (memoryStore.has(key)) {
      return memoryStore.get(key) ?? null;
    }
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem(key);
    }
    return null;
  }
  return SecureStore.getItemAsync(key);
}

async function deleteItem(key: string): Promise<void> {
  if (Platform.OS === "web") {
    memoryStore.delete(key);
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(key);
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

const PRIVATE_KEY = "e2ee_private_key";
const PASSPHRASE_SET = "e2ee_passphrase_set";

export const keyStore = {
  savePrivateKey: (value: string) => setItem(PRIVATE_KEY, value),
  getPrivateKey: () => getItem(PRIVATE_KEY),
  clearPrivateKey: () => deleteItem(PRIVATE_KEY),
  markPassphraseSet: () => setItem(PASSPHRASE_SET, "1"),
  hasPassphraseSet: async () => (await getItem(PASSPHRASE_SET)) === "1",
  clearAll: async () => {
    await deleteItem(PRIVATE_KEY);
    await deleteItem(PASSPHRASE_SET);
  },
};

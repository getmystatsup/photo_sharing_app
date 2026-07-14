import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import {
  generateIdentityKeyPair,
  generateRecoveryPhrase,
  unwrapPrivateKeyWithPassphrase,
  unwrapPrivateKeyWithRecoveryPhrase,
  wrapPrivateKeyWithPassphrase,
  wrapPrivateKeyWithRecoveryPhrase,
} from "@photo-sharing/shared";
import { apiFetch, ApiError } from "./api";
import { keyStore } from "./keyStore";

type CryptoContextValue = {
  ready: boolean;
  hasLocalPrivateKey: boolean;
  publicKey: string | null;
  privateKey: string | null;
  refresh: (token: string) => Promise<void>;
  setupKeys: (token: string, passphrase: string) => Promise<{ recoveryPhrase: string }>;
  unlockWithPassphrase: (token: string, passphrase: string) => Promise<void>;
  enrollRecoveryBackup: (token: string, privateKey: string) => Promise<string>;
  recoverWithPhrase: (
    token: string,
    phrase: string,
    newPassphrase: string,
  ) => Promise<void>;
  clearLocalKeys: () => Promise<void>;
};

const CryptoContext = createContext<CryptoContextValue | null>(null);

export function CryptoProvider({ children }: { children: ReactNode }) {
  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [privateKey, setPrivateKey] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async (token: string) => {
    const local = await keyStore.getPrivateKey();
    setPrivateKey(local);
    try {
      const keys = await apiFetch<{ publicKey: string; encryptedPrivateKey: string }>(
        "/me/keys",
        { token },
      );
      setPublicKey(keys.publicKey);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setPublicKey(null);
      } else {
        throw error;
      }
    } finally {
      setReady(true);
    }
  }, []);

  const setupKeys = useCallback(async (token: string, passphrase: string) => {
    const pair = await generateIdentityKeyPair();
    const encryptedPrivateKey = await wrapPrivateKeyWithPassphrase(
      pair.privateKey,
      passphrase,
    );
    await apiFetch("/me/keys", {
      method: "PUT",
      token,
      body: {
        publicKey: pair.publicKey,
        encryptedPrivateKey,
      },
    });
    await keyStore.savePrivateKey(pair.privateKey);
    await keyStore.markPassphraseSet();
    setPublicKey(pair.publicKey);
    setPrivateKey(pair.privateKey);

    const recoveryPhrase = await generateRecoveryPhrase();
    const backup = await wrapPrivateKeyWithRecoveryPhrase(pair.privateKey, recoveryPhrase);
    await apiFetch("/me/key-backup", {
      token,
      body: backup,
    });
    return { recoveryPhrase };
  }, []);

  const unlockWithPassphrase = useCallback(async (token: string, passphrase: string) => {
    const keys = await apiFetch<{ publicKey: string; encryptedPrivateKey: string }>(
      "/me/keys",
      { token },
    );
    const unlocked = await unwrapPrivateKeyWithPassphrase(
      keys.encryptedPrivateKey,
      passphrase,
    );
    await keyStore.savePrivateKey(unlocked);
    await keyStore.markPassphraseSet();
    setPublicKey(keys.publicKey);
    setPrivateKey(unlocked);
  }, []);

  const enrollRecoveryBackup = useCallback(async (token: string, key: string) => {
    const recoveryPhrase = await generateRecoveryPhrase();
    const backup = await wrapPrivateKeyWithRecoveryPhrase(key, recoveryPhrase);
    await apiFetch("/me/key-backup", { token, body: backup });
    return recoveryPhrase;
  }, []);

  const recoverWithPhrase = useCallback(
    async (token: string, phrase: string, newPassphrase: string) => {
      const backup = await apiFetch<{
        encryptedPrivateKeyBackup: string;
        recoverySalt: string;
      }>("/me/key-backup", { token });
      const recovered = await unwrapPrivateKeyWithRecoveryPhrase(
        backup.encryptedPrivateKeyBackup,
        phrase,
      );
      const pair = await apiFetch<{ publicKey: string }>("/me/keys", { token }).catch(async () => {
        // If keys row missing somehow, regenerating is unsafe; require public from pairing.
        throw new Error("Could not load public key during recovery");
      });
      const encryptedPrivateKey = await wrapPrivateKeyWithPassphrase(recovered, newPassphrase);
      await apiFetch("/me/keys", {
        method: "PUT",
        token,
        body: {
          publicKey: pair.publicKey,
          encryptedPrivateKey,
        },
      });
      await keyStore.savePrivateKey(recovered);
      await keyStore.markPassphraseSet();
      setPublicKey(pair.publicKey);
      setPrivateKey(recovered);
    },
    [],
  );

  const clearLocalKeys = useCallback(async () => {
    await keyStore.clearAll();
    setPrivateKey(null);
  }, []);

  const value = useMemo<CryptoContextValue>(
    () => ({
      ready,
      hasLocalPrivateKey: Boolean(privateKey),
      publicKey,
      privateKey,
      refresh,
      setupKeys,
      unlockWithPassphrase,
      enrollRecoveryBackup,
      recoverWithPhrase,
      clearLocalKeys,
    }),
    [
      ready,
      privateKey,
      publicKey,
      refresh,
      setupKeys,
      unlockWithPassphrase,
      enrollRecoveryBackup,
      recoverWithPhrase,
      clearLocalKeys,
    ],
  );

  return <CryptoContext.Provider value={value}>{children}</CryptoContext.Provider>;
}

export function useCrypto(): CryptoContextValue {
  const ctx = useContext(CryptoContext);
  if (!ctx) {
    throw new Error("useCrypto must be used within CryptoProvider");
  }
  return ctx;
}

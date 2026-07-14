import { scrypt } from "@noble/hashes/scrypt";
import { utf8ToBytes } from "@noble/hashes/utils";
import nacl from "tweetnacl";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return globalThis.btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = globalThis.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function randomBytes(length: number): Uint8Array {
  return nacl.randomBytes(length);
}

export type IdentityKeyPair = {
  publicKey: string;
  privateKey: string;
};

export type EncryptedPrivateKeyPayload = {
  ciphertext: string;
  salt: string;
  nonce: string;
};

export type EncryptedBlob = {
  ciphertext: string;
  nonce: string;
};

async function deriveKeyFromSecret(
  secret: string,
  salt: Uint8Array,
): Promise<Uint8Array> {
  // scrypt is portable across Node, web, and React Native without WASM glue issues.
  return scrypt(utf8ToBytes(secret), salt, {
    N: 2 ** 15,
    r: 8,
    p: 1,
    dkLen: nacl.secretbox.keyLength,
  });
}

/** Generate a Curve25519 identity keypair for wrapping photo keys. */
export async function generateIdentityKeyPair(): Promise<IdentityKeyPair> {
  const pair = nacl.box.keyPair();
  return {
    publicKey: toBase64(pair.publicKey),
    privateKey: toBase64(pair.secretKey),
  };
}

/** Encrypt private key with a passphrase (scrypt + secretbox). */
export async function wrapPrivateKeyWithPassphrase(
  privateKeyBase64: string,
  passphrase: string,
): Promise<string> {
  const salt = randomBytes(16);
  const key = await deriveKeyFromSecret(passphrase, salt);
  const nonce = randomBytes(nacl.secretbox.nonceLength);
  const ciphertext = nacl.secretbox(fromBase64(privateKeyBase64), nonce, key);
  if (!ciphertext) {
    throw new Error("Failed to wrap private key");
  }
  const payload: EncryptedPrivateKeyPayload = {
    ciphertext: toBase64(ciphertext),
    salt: toBase64(salt),
    nonce: toBase64(nonce),
  };
  return JSON.stringify(payload);
}

export async function unwrapPrivateKeyWithPassphrase(
  encryptedPayload: string,
  passphrase: string,
): Promise<string> {
  const payload = JSON.parse(encryptedPayload) as EncryptedPrivateKeyPayload;
  const key = await deriveKeyFromSecret(passphrase, fromBase64(payload.salt));
  const plaintext = nacl.secretbox.open(
    fromBase64(payload.ciphertext),
    fromBase64(payload.nonce),
    key,
  );
  if (!plaintext) {
    throw new Error("Invalid passphrase");
  }
  return toBase64(plaintext);
}

const RECOVERY_WORDLIST = [
  "able", "acid", "aged", "also", "area", "army", "away", "baby", "back", "ball",
  "band", "bank", "base", "bath", "bear", "beat", "been", "bell", "belt", "best",
  "bill", "bird", "blow", "blue", "boat", "body", "bomb", "bond", "bone", "book",
  "boom", "born", "boss", "both", "bowl", "bulk", "burn", "bush", "busy", "cake",
  "call", "calm", "came", "camp", "card", "care", "case", "cash", "cast", "cave",
  "cell", "chat", "chip", "city", "clam", "clan", "clay", "clip", "club", "coal",
  "coat", "code", "coil", "coin", "cold", "come", "cook", "cool", "cope", "copy",
  "cord", "core", "corn", "cost", "cove", "crab", "crew", "crop", "crow", "cube",
  "cult", "curb", "cure", "cute", "dark", "data", "date", "dawn", "days", "dead",
  "deal", "dean", "dear", "debt", "deck", "deep", "deer", "desk", "dial", "dice",
  "diet", "dirt", "dish", "disk", "dock", "does", "dome", "done", "door", "dose",
  "down", "draw", "drew", "drop", "drug", "dual", "duck", "dude", "duke", "dull",
  "dump", "dune", "dust", "duty", "each", "earn", "ease", "east", "easy", "edge",
  "else", "even", "ever", "evil", "exit", "face", "fact", "fail", "fair", "fall",
  "farm", "fast", "fate", "fear", "feed", "feel", "feet", "fell", "felt", "file",
  "fill", "film", "find", "fine", "fire", "firm", "fish", "five", "flag", "flat",
  "fled", "flew", "flex", "flip", "flow", "foam", "fold", "folk", "food", "foot",
  "ford", "fork", "form", "fort", "four", "free", "frog", "from", "fuel", "full",
  "fund", "fuse", "fuss", "gain", "game", "gang", "gate", "gave", "gear", "gene",
  "gift", "girl", "give", "glad", "glow", "glue", "goal", "goat", "goes", "gold",
  "golf", "gone", "good", "gore", "gown", "grab", "gray", "grew", "grid", "grim",
  "grin", "grip", "grit", "grow", "gulf", "guru", "gust", "hair", "half", "hall",
  "hand", "hang", "hard", "harm", "hate", "have", "hawk", "head", "heal", "hear",
  "heat", "heel", "held", "hell", "helm", "help", "herb", "herd", "here", "hero",
  "high", "hill", "hire", "hold", "hole", "holy", "home", "hood", "hook", "hope",
  "horn", "hose", "host", "hour", "huge", "hull", "hung", "hunt", "hype", "icon",
  "idea", "idle", "iron", "item", "jack", "jade", "jail", "jazz", "join", "joke",
  "jump", "june", "jury", "just", "keen", "keep", "kept", "kick", "kill", "kind",
  "king", "kiss", "kite", "knee", "knew", "knit", "knob", "know", "lack", "lady",
  "laid", "lake", "land", "lane", "last", "late", "lawn", "laws", "lazy", "lead",
  "leaf", "lean", "left", "less", "life", "lift", "like", "limb", "lime", "line",
  "link", "lion", "list", "live", "load", "loan", "lock", "loft", "logo", "long",
  "look", "loop", "lord", "lose", "loss", "lost", "loud", "love", "luck", "lump",
  "lung", "lure", "lurk", "made", "mail", "main", "make", "male", "mall", "many",
  "mark", "mask", "mass", "mate", "math", "meal", "mean", "meat", "meet", "melt",
  "memo", "menu", "mere", "mesh", "mess", "mild", "mile", "milk", "mill", "mind",
  "mine", "mint", "miss", "mist", "moat", "mode", "mood", "moon", "more", "most",
  "move", "much", "must", "myth", "nail", "name", "navy", "near", "neat", "neck",
  "need", "nest", "news", "next", "nice", "nine", "node", "none", "noon", "norm",
  "nose", "note", "noun", "oaks", "oath", "obey", "odds", "odor", "okay", "once",
  "only", "onto", "open", "oral", "ours", "oval", "oven", "over", "owed", "owls",
  "pace", "pack", "page", "paid", "pain", "pair", "pale", "palm", "park", "part",
  "pass", "past", "path", "peak", "pear", "peas", "peel", "peer", "pint", "pipe",
  "plan", "play", "plot", "plug", "plus", "poem", "poet", "pole", "pond", "pool",
  "poor", "port", "post", "pull", "pump", "pure", "push", "quit", "race", "rack",
  "raft", "rage", "raid", "rail", "rain", "rake", "ramp", "rank", "rare", "rate",
  "read", "real", "reed", "reef", "rest", "rice", "rich", "ride", "ring", "riot",
  "rise", "risk", "road", "roar", "rock", "role", "roll", "roof", "room", "root",
  "rope", "rose", "ruin", "rule", "rush", "rust", "safe", "sage", "said", "sail",
  "sake", "sale", "salt", "same", "sand", "sane", "save", "seal", "seat", "seed",
  "seek", "seem", "self", "sell", "send", "shed", "ship", "shop", "shot", "show",
  "shut", "sick", "side", "sign", "silk", "sing", "sink", "site", "size", "skin",
  "skip", "slim", "slip", "slot", "slow", "snap", "snow", "soak", "soap", "soft",
  "soil", "sold", "sole", "some", "song", "soon", "sort", "soul", "soup", "span",
  "spin", "spot", "star", "stay", "stem", "step", "stir", "stop", "such", "suit",
  "sure", "swan", "swim", "tail", "take", "tale", "talk", "tall", "tank", "tape",
  "task", "team", "tear", "tell", "tend", "term", "test", "text", "than", "that",
  "them", "then", "they", "thin", "this", "thus", "tide", "tile", "time", "tiny",
  "tire", "toad", "tone", "took", "tool", "tops", "torn", "town", "trap", "tray",
  "tree", "trim", "trip", "true", "tube", "tuna", "turn", "type", "ugly", "undo",
  "unit", "upon", "urge", "used", "user", "vain", "vast", "very", "view", "vine",
  "visa", "void", "vote", "wade", "wage", "wait", "wake", "walk", "wall", "want",
  "ward", "warm", "warn", "wash", "wave", "ways", "weak", "wear", "week", "well",
  "went", "were", "west", "what", "when", "whip", "whom", "wide", "wife", "wild",
  "will", "wind", "wine", "wing", "wire", "wise", "wish", "with", "wood", "wool",
  "word", "wore", "work", "worm", "worn", "wrap", "yard", "yarn", "year", "yoga",
  "your", "zero", "zeta", "zone", "zoom", "arch", "atom", "axis", "bead", "bean",
];

/** Generate a 12-word recovery phrase. */
export async function generateRecoveryPhrase(): Promise<string> {
  const words: string[] = [];
  for (let i = 0; i < 12; i += 1) {
    const bytes = randomBytes(2);
    const idx = (bytes[0]! << 8 | bytes[1]!) % RECOVERY_WORDLIST.length;
    words.push(RECOVERY_WORDLIST[idx]!);
  }
  return words.join(" ");
}

export async function wrapPrivateKeyWithRecoveryPhrase(
  privateKeyBase64: string,
  recoveryPhrase: string,
): Promise<{ encryptedPrivateKeyBackup: string; recoverySalt: string }> {
  const salt = randomBytes(16);
  const key = await deriveKeyFromSecret(normalizePhrase(recoveryPhrase), salt);
  const nonce = randomBytes(nacl.secretbox.nonceLength);
  const ciphertext = nacl.secretbox(fromBase64(privateKeyBase64), nonce, key);
  if (!ciphertext) {
    throw new Error("Failed to create recovery backup");
  }
  const payload: EncryptedPrivateKeyPayload = {
    ciphertext: toBase64(ciphertext),
    salt: toBase64(salt),
    nonce: toBase64(nonce),
  };
  return {
    encryptedPrivateKeyBackup: JSON.stringify(payload),
    recoverySalt: toBase64(salt),
  };
}

export async function unwrapPrivateKeyWithRecoveryPhrase(
  encryptedPrivateKeyBackup: string,
  recoveryPhrase: string,
): Promise<string> {
  const payload = JSON.parse(encryptedPrivateKeyBackup) as EncryptedPrivateKeyPayload;
  const key = await deriveKeyFromSecret(
    normalizePhrase(recoveryPhrase),
    fromBase64(payload.salt),
  );
  const plaintext = nacl.secretbox.open(
    fromBase64(payload.ciphertext),
    fromBase64(payload.nonce),
    key,
  );
  if (!plaintext) {
    throw new Error("Invalid recovery phrase");
  }
  return toBase64(plaintext);
}

function normalizePhrase(phrase: string): string {
  return phrase.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Generate a random symmetric key for one photo (secretbox key). */
export async function generatePhotoKey(): Promise<string> {
  return toBase64(randomBytes(nacl.secretbox.keyLength));
}

export async function encryptBytes(
  plaintext: Uint8Array,
  photoKeyBase64: string,
): Promise<EncryptedBlob> {
  const nonce = randomBytes(nacl.secretbox.nonceLength);
  const ciphertext = nacl.secretbox(plaintext, nonce, fromBase64(photoKeyBase64));
  if (!ciphertext) {
    throw new Error("Encryption failed");
  }
  return {
    ciphertext: toBase64(ciphertext),
    nonce: toBase64(nonce),
  };
}

export async function decryptBytes(
  blob: EncryptedBlob,
  photoKeyBase64: string,
): Promise<Uint8Array> {
  const plaintext = nacl.secretbox.open(
    fromBase64(blob.ciphertext),
    fromBase64(blob.nonce),
    fromBase64(photoKeyBase64),
  );
  if (!plaintext) {
    throw new Error("Decryption failed");
  }
  return plaintext;
}

/** Pack nonce + ciphertext for storage as a single binary blob. */
export async function encryptToStorageBlob(
  plaintext: Uint8Array,
  photoKeyBase64: string,
): Promise<Uint8Array> {
  const { ciphertext, nonce } = await encryptBytes(plaintext, photoKeyBase64);
  const nonceBytes = fromBase64(nonce);
  const cipherBytes = fromBase64(ciphertext);
  const out = new Uint8Array(nonceBytes.length + cipherBytes.length);
  out.set(nonceBytes, 0);
  out.set(cipherBytes, nonceBytes.length);
  return out;
}

export async function decryptFromStorageBlob(
  packed: Uint8Array,
  photoKeyBase64: string,
): Promise<Uint8Array> {
  const nonceLen = nacl.secretbox.nonceLength;
  const nonce = packed.slice(0, nonceLen);
  const ciphertext = packed.slice(nonceLen);
  const plaintext = nacl.secretbox.open(ciphertext, nonce, fromBase64(photoKeyBase64));
  if (!plaintext) {
    throw new Error("Decryption failed");
  }
  return plaintext;
}

/** Wrap a photo symmetric key for a recipient using their public key. */
export async function wrapPhotoKeyForRecipient(
  photoKeyBase64: string,
  recipientPublicKeyBase64: string,
  senderPrivateKeyBase64: string,
): Promise<string> {
  const nonce = randomBytes(nacl.box.nonceLength);
  const cipher = nacl.box(
    fromBase64(photoKeyBase64),
    nonce,
    fromBase64(recipientPublicKeyBase64),
    fromBase64(senderPrivateKeyBase64),
  );
  if (!cipher) {
    throw new Error("Key wrap failed");
  }
  const senderPublicKey = nacl.box.keyPair.fromSecretKey(
    fromBase64(senderPrivateKeyBase64),
  ).publicKey;
  return JSON.stringify({
    ciphertext: toBase64(cipher),
    nonce: toBase64(nonce),
    senderPublicKey: toBase64(senderPublicKey),
  });
}

export async function unwrapPhotoKey(
  wrappedKeyJson: string,
  recipientPrivateKeyBase64: string,
): Promise<string> {
  const wrapped = JSON.parse(wrappedKeyJson) as {
    ciphertext: string;
    nonce: string;
    senderPublicKey: string;
  };
  const plaintext = nacl.box.open(
    fromBase64(wrapped.ciphertext),
    fromBase64(wrapped.nonce),
    fromBase64(wrapped.senderPublicKey),
    fromBase64(recipientPrivateKeyBase64),
  );
  if (!plaintext) {
    throw new Error("Key unwrap failed");
  }
  return toBase64(plaintext);
}

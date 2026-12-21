import { intellect } from "./api.js";
export const decode = value => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4)), char => char.charCodeAt(0));
export const encode = value => btoa(String.fromCharCode(...new Uint8Array(value))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export async function performCeremony(challenge) {
  if (!window.isSecureContext || !navigator.credentials || !window.PublicKeyCredential) throw new Error("WebAuthn uchun HTTPS yoki localhost va mos autentifikator kerak.");
  const options = structuredClone(challenge.options);
  options.challenge = decode(options.challenge);
  if (options.user) options.user.id = decode(options.user.id);
  for (const key of ["allowCredentials", "excludeCredentials"]) {
    if (options[key]) options[key] = options[key].map(item => ({ ...item, id: decode(item.id) }));
  }
  const credential = challenge.purpose === "register" ? await navigator.credentials.create({ publicKey: options }) : await navigator.credentials.get({ publicKey: options });
  const response = {};
  for (const field of ["clientDataJSON", "attestationObject", "authenticatorData", "signature", "userHandle"]) {
    if (credential.response[field]) response[field] = encode(credential.response[field]);
  }
  return intellect("auth/complete/", "post", { challenge_id: challenge.challenge_id,
    credential: { id: credential.id, rawId: encode(credential.rawId), type: credential.type, response,
      authenticatorAttachment: credential.authenticatorAttachment, clientExtensionResults: credential.getClientExtensionResults() } });
}

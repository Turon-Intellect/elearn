import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import CameraCaptureDialog from "../App/Companents/FaceId/CameraCaptureDialog.jsx";
import { ensureApiBase } from "../services/apiBase.js";
import { getStoredAccessToken } from "../services/Users.service.js";
import { apiErrorText } from "../utils/apiErrors.js";

export default function useTestFaceEntry() {
  const [challenge, setChallenge] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(null);

  const verify = useCallback(resource => new Promise((resolve, reject) => {
    pending.current = { resolve, reject, resource };
    setError("");
    setChallenge(resource);
  }), []);

  const cancel = useCallback(() => {
    const failure = new Error("FaceID tasdiqlash bekor qilindi. Test ochilmadi.");
    failure.code = "FACE_ID_CANCELLED";
    pending.current?.reject(failure);
    pending.current = null;
    setChallenge(null);
  }, []);

  useEffect(() => () => {
    if (pending.current) {
      const failure = new Error("FaceID oynasi yopildi.");
      failure.code = "FACE_ID_CANCELLED";
      pending.current.reject(failure);
      pending.current = null;
    }
  }, []);

  const run = useCallback(async action => {
    try { return await action(); }
    catch (failure) {
      const payload = failure.response?.data;
      if (!payload?.requires_face_verification) throw failure;
      await verify(payload);
      return action();
    }
  }, [verify]);

  const capture = async selfie => {
    const current = pending.current;
    if (!current || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await axios.post(`${ensureApiBase()}/api/face-verification/verify/`, {
        resource_type: current.resource.resource_type,
        resource_id: Number(current.resource.resource_id),
        selfie_base64: selfie,
      }, { headers: { Authorization: `Bearer ${getStoredAccessToken()}` } });
      if (!response.data?.verified) throw new Error(response.data?.detail || "FaceID tasdiqlanmadi.");
      if (pending.current !== current) return;
      pending.current = null;
      setChallenge(null);
      current.resolve(response.data);
    } catch (failure) {
      if (pending.current === current) setError(apiErrorText(failure));
    } finally { setBusy(false); }
  };

  const dialog = challenge?.face_enrollment_required ? (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="face-enrollment-title" className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-xl dark:bg-slate-900 dark:text-white">
        <h2 id="face-enrollment-title" className="text-xl font-bold">FaceID namuna rasmi kerak</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">Testga kirishdan oldin profilingizda yuzingiz aniq ko‘ringan namuna rasmini saqlang.</p>
        <div className="flex justify-end gap-3"><button type="button" onClick={cancel} className="rounded-lg border px-4 py-2">Yopish</button><Link to="/profile" onClick={cancel} className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white">Profilga o‘tish</Link></div>
      </div>
    </div>
  ) : challenge ? (
    <CameraCaptureDialog title="Testga kirish uchun FaceID" busy={busy} error={error} onCapture={capture} onClose={cancel} />
  ) : null;

  return { verify, run, dialog };
}

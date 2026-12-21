import { useState } from "react";
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  EyeIcon,
  EyeSlashIcon,
  LockClosedIcon,
} from "@heroicons/react/24/outline";

export default function PasswordChangeForm({
  disabled = false,
  isSubmitting = false,
  onSubmit,
  successMessage = "",
  errorMessage = "",
}) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [localError, setLocalError] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLocalError("");

    if (disabled || isSubmitting) return;

    if (!newPassword || !confirmPassword) {
      setLocalError("Ikkala parol maydonini ham to'ldiring.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setLocalError("Parollar bir xil emas.");
      return;
    }

    const result = await onSubmit?.({
      newPassword,
      confirmPassword,
      reset: () => {
        setNewPassword("");
        setConfirmPassword("");
      },
    });

    if (result?.error) {
      setLocalError(result.error);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-[1.5rem] border border-slate-200 bg-slate-50/90 p-4 dark:border-slate-800 dark:bg-slate-900/60"
    >
      <div className="mb-3">
        <h4 className="text-lg font-extrabold text-slate-900 dark:text-white">
          Parolni yangilash
        </h4>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-[10px] font-extrabold  text-slate-600 dark:text-slate-400">
            Yangi parol
          </span>
          <div className="relative">
            <LockClosedIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              type={showNewPassword ? "text" : "password"}
              disabled={disabled || isSubmitting}
              placeholder="Yangi parol"
              className="w-full rounded-2xl border border-slate-200 bg-white py-3 pl-12 pr-12 text-sm font-semibold text-slate-900 outline-none transition-colors focus:border-black disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-white"
            />
            <button
              type="button"
              onClick={() => setShowNewPassword((current) => !current)}
              disabled={disabled || isSubmitting}
              className="absolute right-4 top-1/2 -translate-y-1/2 cursor-pointer text-slate-500 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-300"
            >
              {showNewPassword ? (
                <EyeSlashIcon className="h-5 w-5" />
              ) : (
                <EyeIcon className="h-5 w-5" />
              )}
            </button>
          </div>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-[10px] font-extrabold text-slate-600 dark:text-slate-400">
            Parolni tasdiqlang
          </span>
          <div className="relative">
            <LockClosedIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              type={showConfirmPassword ? "text" : "password"}
              disabled={disabled || isSubmitting}
              placeholder="Yangi parol"
              className="w-full rounded-2xl border border-slate-200 bg-white py-3 pl-12 pr-12 text-sm font-semibold text-slate-900 outline-none transition-colors focus:border-black disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-white"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((current) => !current)}
              disabled={disabled || isSubmitting}
              className="absolute right-4 top-1/2 -translate-y-1/2 cursor-pointer text-slate-500 disabled:cursor-not-allowed disabled:opacity-60 dark:text-slate-300"
            >
              {showConfirmPassword ? (
                <EyeSlashIcon className="h-5 w-5" />
              ) : (
                <EyeIcon className="h-5 w-5" />
              )}
            </button>
          </div>
        </label>
      </div>

      {localError || errorMessage ? (
        <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
          <div className="flex items-start gap-2">
            <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{localError || errorMessage}</span>
          </div>
        </div>
      ) : null}

      {successMessage ? (
        <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          <div className="flex items-start gap-2">
            <CheckCircleIcon className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{successMessage}</span>
          </div>
        </div>
      ) : null}

      <button
        type="submit"
        disabled={disabled || isSubmitting}
        className="mt-3 inline-flex w-full cursor-pointer items-center justify-center rounded-2xl bg-slate-900 px-5 py-3 text-sm font-extrabold text-white transition-all hover:bg-slate-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
      >
        {isSubmitting ? "Saqlanmoqda..." : "Parolni saqlash"}
      </button>
    </form>
  );
}

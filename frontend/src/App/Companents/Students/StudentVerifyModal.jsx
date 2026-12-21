import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ArrowPathIcon,
  CheckCircleIcon,
  ClipboardDocumentIcon,
  ExclamationTriangleIcon,
  IdentificationIcon,
  LockClosedIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import StudentsService, {
  normalizeStudentApiError,
} from "../../../services/Students.service";
import CountdownBlockMessage from "./CountdownBlockMessage";
import PasswordChangeForm from "./PasswordChangeForm";
import {
  extractBirthDay,
  getStudentDisplayName,
  getStudentFullName,
  getStudentInitials,
  getStudentVerifyId,
  resolveImageUrl,
} from "./studentShared";

export default function StudentVerifyModal({
  isOpen,
  student,
  onClose,
  revealedHemisId = "",
  verificationKey,
  onVerified,
  onApplyHemis,
  showApplyButton = false,
  allowPasswordChange = true,
  applyButtonLabel = "Hemis id ni qo'yish",
}) {
  const [birthDayInput, setBirthDayInput] = useState("");
  const [verifyError, setVerifyError] = useState("");
  const [verifySuccessMessage, setVerifySuccessMessage] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [blockedState, setBlockedState] = useState(null);
  const [revealedValue, setRevealedValue] = useState(() => revealedHemisId || "");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [passwordBlockedState, setPasswordBlockedState] = useState(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [imageError, setImageError] = useState(false);

  const resolvedStudentId = getStudentVerifyId(student, verificationKey);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (event) => {
      if (event.key === "Escape") onClose?.();
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !student) return null;

  const displayName = getStudentDisplayName(student);
  const titleName = getStudentFullName(student);
  const studentImage = resolveImageUrl(student?.image);
  const initials = getStudentInitials(student);
  const normalizedBirthDay = extractBirthDay(birthDayInput);
  const canSubmitVerify = Boolean(normalizedBirthDay) && !isVerifying;

  const handleCopy = async (valueToCopy = revealedValue) => {
    if (!valueToCopy) {
      toast.error("Hemis id hali ochilmadi.");
      return;
    }

    try {
      await navigator.clipboard.writeText(String(valueToCopy));
      toast.success("Hemis id nusxalandi.");
    } catch {
      toast.error("Nusxalab bo'lmadi.");
    }
  };

  const handleVerify = async (event) => {
    event.preventDefault();

    setVerifyError("");
    setVerifySuccessMessage("");
    setPasswordError("");
    setPasswordSuccess("");
    setBlockedState(null);

    if (!resolvedStudentId) {
      setVerifyError(
        "Talaba uchun student ID topilmadi.",
      );
      return;
    }

    if (!normalizedBirthDay) {
      setVerifyError("Tug'ilgan kunning faqat KUN qismini kiriting. Masalan: 17.");
      return;
    }

    setIsVerifying(true);

    try {
      const responseData = await StudentsService.verifyStudentBirthDay({
        studentId: resolvedStudentId,
        dateOfBirth: normalizedBirthDay,
      });

      const verifiedStudent = responseData?.student ?? null;
      const verifiedHemisId = verifiedStudent?.hemis_id
        ? String(verifiedStudent.hemis_id)
        : revealedValue;

      setRevealedValue(verifiedHemisId);
      setVerifySuccessMessage("Talaba muvaffaqiyatli tasdiqlandi.");
      onVerified?.({
        studentId: student.id,
        hemisId: verifiedHemisId,
        student: verifiedStudent ?? { ...student, hemis_id: verifiedHemisId },
      });
    } catch (error) {
      const normalizedError = normalizeStudentApiError(
        error,
        "Tasdiqlashni bajarib bo'lmadi.",
      );

      if (normalizedError.remainingSeconds || normalizedError.blockedUntil) {
        setBlockedState(normalizedError);
      } else {
        setVerifyError(normalizedError.detail);
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const handlePasswordChange = async ({
    newPassword,
    confirmPassword,
    reset,
  }) => {
    setPasswordError("");
    setPasswordSuccess("");
    setPasswordBlockedState(null);

    const passwordStudentId = resolvedStudentId;

    if (!passwordStudentId) {
      return {
        error: "Parolni o'zgartirish uchun student ID topilmadi.",
      };
    }

    if (!normalizedBirthDay) {
      return {
        error: "Parolni almashtirishdan oldin tug'ilgan kun KUN qismini kiriting.",
      };
    }

    setIsChangingPassword(true);

    try {
      const responseData = await StudentsService.changeStudentPassword({
        studentId: passwordStudentId,
        dateOfBirth: normalizedBirthDay,
        newPassword,
        confirmPassword,
      });

      setPasswordSuccess(
        responseData?.detail || "Parol muvaffaqiyatli yangilandi.",
      );
      reset?.();
      return {};
    } catch (error) {
      const normalizedError = normalizeStudentApiError(
        error,
        "Parolni yangilab bo'lmadi.",
      );

      if (normalizedError.remainingSeconds || normalizedError.blockedUntil) {
        setPasswordBlockedState(normalizedError);
        return { error: normalizedError.detail };
      }

      setPasswordError(normalizedError.detail);
      return { error: normalizedError.detail };
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[150] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close student verify modal"
        onClick={onClose}
        className="absolute inset-0 cursor-pointer bg-slate-950/80 backdrop-blur-sm"
      />

      <div className="relative z-10 flex h-[100dvh] w-full flex-col overflow-hidden rounded-t-[2rem] border border-white/10 bg-white shadow-2xl dark:bg-slate-950 sm:h-auto sm:max-h-[820px] sm:max-w-4xl sm:rounded-[2rem] sm:border-slate-200 dark:sm:border-slate-800">
        <div className="border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/95 sm:px-5">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                {titleName}
              </h2>
              <p className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">
                Faqat kun raqamini kiriting
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-2.5 text-slate-500 transition-all hover:bg-slate-100 hover:text-slate-900 active:scale-[0.97] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <XMarkIcon className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-50 px-4 py-4 dark:bg-[#020617] sm:px-5 sm:py-5">
          <div className="grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)]">
            <aside className="space-y-3 rounded-[1.5rem] border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-950">
              <div className="overflow-hidden rounded-[1.25rem] border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900">
                <div className="aspect-[3/4] w-full">
                  {studentImage && !imageError ? (
                    <img
                      src={studentImage}
                      alt={displayName}
                      className="h-full w-full object-cover"
                      onError={() => setImageError(true)}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-linear-to-br from-amber-100 to-orange-50 dark:from-slate-800 dark:to-slate-900">
                      <span className="text-6xl font-extrabold text-amber-600 dark:text-amber-300">
                        {initials}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {titleName}
                </h3>
                <p className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">
                  {student?.third_name || "Sharif ko'rsatilmagan"}
                </p>
              </div>

              <div className="rounded-[1.25rem] border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex items-center gap-2">
                  <IdentificationIcon className="h-5 w-5 text-amber-600 dark:text-amber-300" />
                  <p className="text-[10px] font-extrabold text-slate-500 dark:text-slate-500">
                    Hemis id
                  </p>
                </div>
                <p className="mt-2 break-all text-lg font-extrabold text-slate-900 dark:text-white">
                  {revealedValue || "Yashirin"}
                </p>
                <div className="mt-3 grid gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(revealedValue)}
                    disabled={!revealedValue}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-extrabold text-slate-700 transition-all hover:bg-slate-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ClipboardDocumentIcon className="h-4 w-4" />
                    Nusxalash
                  </button>

                  {showApplyButton && revealedValue ? (
                    <button
                      type="button"
                      onClick={() =>
                        onApplyHemis?.({
                          studentId: student.id,
                          hemisId: revealedValue,
                          student: { ...student, hemis_id: revealedValue },
                        })
                      }
                      className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white transition-all hover:bg-slate-800 active:scale-[0.98] dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                    >
                      <LockClosedIcon className="h-4 w-4" />
                      {applyButtonLabel}
                    </button>
                  ) : null}
                </div>
              </div>
            </aside>

            <div className="space-y-4">
              <form
                onSubmit={handleVerify}
                className="rounded-[1.5rem] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="mb-3">
                  <h4 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    Tug'ilgan kun bilan tasdiqlash
                  </h4>
                </div>

                <label className="block">
                  <span className="mb-1.5 block text-[10px] font-extrabold text-slate-600 dark:text-slate-400">
                    Tug'ilgan kun
                  </span>
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <input
                      value={birthDayInput}
                      onChange={(event) => setBirthDayInput(event.target.value)}
                      inputMode="numeric"
                      placeholder="17"
                      className="w-full rounded-2xl border border-slate-200 bg-white px-5 py-3 text-center text-2xl font-extrabold text-slate-900 outline-none transition-colors focus:border-black dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-white sm:max-w-36"
                    />
                    <button
                      type="submit"
                      disabled={!canSubmitVerify}
                      className="inline-flex h-[54px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 text-sm font-extrabold text-white transition-all hover:bg-slate-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 sm:min-w-[180px]"
                    >
                      {isVerifying ? (
                        <>
                          <ArrowPathIcon className="h-5 w-5 animate-spin" />
                          Kuting
                        </>
                      ) : (
                        <>
                          <CheckCircleIcon className="h-5 w-5" />
                          Tasdiqlash
                        </>
                      )}
                    </button>
                  </div>
                </label>

                {verifyError ? (
                  <div className="mt-3 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
                    <div className="flex items-start gap-2">
                      <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0" />
                      <span>{verifyError}</span>
                    </div>
                  </div>
                ) : null}

                {verifySuccessMessage ? (
                  <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
                    <div className="flex items-start gap-2">
                      <CheckCircleIcon className="mt-0.5 h-5 w-5 shrink-0" />
                      <span>{verifySuccessMessage}</span>
                    </div>
                  </div>
                ) : null}

                {blockedState ? (
                  <CountdownBlockMessage
                    key={`${blockedState.blockedUntil ?? ""}:${blockedState.remainingSeconds ?? ""}`}
                    className="mt-4"
                    detail={blockedState.detail}
                    blockedUntil={blockedState.blockedUntil}
                    remainingSeconds={blockedState.remainingSeconds}
                  />
                ) : null}
              </form>

              {allowPasswordChange ? (
                <PasswordChangeForm
                  disabled={!resolvedStudentId || isVerifying}
                  isSubmitting={isChangingPassword}
                  onSubmit={handlePasswordChange}
                  successMessage={passwordSuccess}
                  errorMessage={passwordError}
                />
              ) : (
                <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  Parolni tiklash uchun administratorga murojaat qiling.
                </p>
              )}

              {allowPasswordChange && passwordBlockedState ? (
                <CountdownBlockMessage
                  key={`${passwordBlockedState.blockedUntil ?? ""}:${passwordBlockedState.remainingSeconds ?? ""}`}
                  detail={passwordBlockedState.detail}
                  blockedUntil={passwordBlockedState.blockedUntil}
                  remainingSeconds={passwordBlockedState.remainingSeconds}
                />
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}


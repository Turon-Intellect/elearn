import { useEffect, useState } from "react";
import { ClockIcon } from "@heroicons/react/24/outline";
import { formatCountdown } from "./studentShared";

const getRemainingSeconds = (remainingSeconds, blockedUntil) => {
  if (Number.isFinite(Number(remainingSeconds))) {
    return Math.max(0, Math.floor(Number(remainingSeconds)));
  }

  if (!blockedUntil) return 0;

  const blockedTime = Date.parse(blockedUntil);
  if (Number.isNaN(blockedTime)) return 0;

  return Math.max(0, Math.ceil((blockedTime - Date.now()) / 1000));
};

export default function CountdownBlockMessage({
  remainingSeconds,
  blockedUntil,
  detail,
  className = "",
}) {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    getRemainingSeconds(remainingSeconds, blockedUntil),
  );

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;

    const intervalId = window.setInterval(() => {
      setSecondsLeft((current) => Math.max(0, current - 1));
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [secondsLeft]);

  if (secondsLeft <= 0 && !detail) return null;

  return (
    <div
      className={`rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100 ${className}`}
    >
      <div className="flex items-start gap-3">
        <ClockIcon className="mt-0.5 h-5 w-5 shrink-0" />
        <div className="space-y-1">
          <p className="text-sm font-extrabold">
            Vaqtinchalik blok
          </p>
          {detail ? <p className="text-sm font-semibold">{detail}</p> : null}
          {secondsLeft > 0 ? (
            <p className="text-sm font-semibold">
              Qayta urinish mumkin: {formatCountdown(secondsLeft)} dan keyin
            </p>
          ) : (
            <p className="text-sm font-semibold">Qayta urinib ko'rishingiz mumkin.</p>
          )}
        </div>
      </div>
    </div>
  );
}

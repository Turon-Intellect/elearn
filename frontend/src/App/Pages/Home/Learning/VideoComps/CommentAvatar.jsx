import { useEffect, useState } from "react";

export default function CommentAvatar({
  src,
  name,
  className = "h-9 w-9",
  fallbackClassName = "text-xs",
}) {
  const [hasError, setHasError] = useState(false);
  const initials = String(name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("") || "u";

  useEffect(() => {
    setHasError(false);
  }, [src]);

  return (
    <div
      className={`${className} shrink-0 overflow-hidden rounded-full border border-sky-100 bg-sky-50 text-sky-600 shadow-sm dark:border-sky-500/20 dark:bg-sky-500/10 dark:text-sky-300`}
    >
      {src && !hasError ? (
        <img
          src={src}
          alt={name}
          className="h-full w-full object-cover"
          onError={() => setHasError(true)}
        />
      ) : (
        <div className={`flex h-full w-full items-center justify-center font-semibold ${fallbackClassName}`}>
          {initials}
        </div>
      )}
    </div>
  );
}

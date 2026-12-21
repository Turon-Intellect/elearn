import React from "react";

export const createItems = (count) => Array.from({ length: count }, (_, index) => index);

export const cn = (...classes) => classes.filter(Boolean).join(" ");

export function Skeleton({ as = "div", className = "" }) {
  return React.createElement(as, {
    "aria-hidden": "true",
    className: cn("skeleton", className),
  });
}

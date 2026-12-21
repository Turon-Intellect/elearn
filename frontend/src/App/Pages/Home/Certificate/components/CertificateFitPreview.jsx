import { useEffect, useRef, useState } from "react";
import { CERT_H, CERT_W, CertificateDesign } from "../certificateShared.jsx";

export default function CertificateFitPreview({
  cert,
  fallbackStudentName,
  heightRatio = 0.68,
}) {
  const wrapRef = useRef(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return undefined;

    const recalc = () => {
      const width = element.clientWidth || CERT_W;
      const height = window.innerHeight ? window.innerHeight * heightRatio : CERT_H;
      setScale(Math.min(width / CERT_W, height / CERT_H, 1));
    };

    recalc();

    let observer = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(recalc);
      observer.observe(element);
    }

    window.addEventListener("resize", recalc);
    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener("resize", recalc);
    };
  }, [heightRatio]);

  return (
    <div ref={wrapRef} style={{ width: "100%" }}>
      <div
        style={{
          width: CERT_W * scale,
          height: CERT_H * scale,
          margin: "0 auto",
          position: "relative",
        }}
      >
        <div
          style={{
            width: CERT_W,
            height: CERT_H,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          <CertificateDesign cert={cert} fallbackStudentName={fallbackStudentName} preview />
        </div>
      </div>
    </div>
  );
}

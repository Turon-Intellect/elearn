import React from "react";
import iivLogo from "../../../../../public/iivak.png";
import gateFrame from "../../../../../public/ak-black.png";
import {
  CERT_H,
  CERT_W,
  cleanText,
  formatDateOnly,
  getNameFontSize,
  resolveAttachmentUrl,
  resolveEarnedAt,
  resolveStudentName,
} from "./certificateUtils.js";

export const CertificateDesign = React.forwardRef(function CertificateDesign(
  { cert, fallbackStudentName, preview = false },
  ref,
) {
  const studentName = resolveStudentName(cert, fallbackStudentName);
  const courseTitle = cleanText(cert?.course_title);
  const categoryTitle = cleanText(cert?.category_title);
  const issueDate = formatDateOnly(resolveEarnedAt(cert));
  const qrCodeUrl = resolveAttachmentUrl(cert?.qr_code_url);
  const nameFontSize = getNameFontSize(studentName);
  const nameLineHeight = 1.2;
  const nameBlockMinHeight = Math.ceil(nameFontSize * 1.62);

  const colors = {
    bg: "#fcf8ef",
    paper: "#fffdf8",
    paperSoft: "#f7f1e2",
    ink: "#13233f",
    muted: "#5b6477",
    muted2: "#7b8598",
    primary: "#18367c",
    primarySoft: "#3f6fc1",
    gold: "#c4932f",
    goldSoft: "#e4c76f",
    border: "#d9ccb0",
    accentBlue: "rgba(63,111,193,0.16)",
    accentGold: "rgba(196,147,47,0.14)",
  };

  const serial =
    cert?.id != null ? `CERT-${String(cert.id).padStart(6, "0")}` : "CERT-000000";
  const topClusterOffset = 120;
  const topClusterReservedHeight = 540;
  const logoFrameSize = 196;
  const logoImageWidth = 369;
  const logoImageHeight = 208;
  const logoImageLeft = -87;
  const logoImageTop = -4;
  const cornerOrnaments = [
    { key: "tl", top: 52, left: 58, transform: "none" },
    { key: "tr", top: 52, right: 58, transform: "scaleX(-1)" },
    { key: "bl", bottom: 52, left: 58, transform: "scaleY(-1)" },
    { key: "br", bottom: 52, right: 58, transform: "scale(-1)" },
  ];

  return (
    <div
      ref={ref}
      data-pdf-root="1"
      style={{
        position: "relative",
        overflow: "hidden",
        width: `${CERT_W}px`,
        height: `${CERT_H}px`,
        backgroundColor: colors.bg,
        color: colors.ink,
        fontFamily: `"Times New Roman", Georgia, serif`,
        borderRadius: preview ? 16 : 0,
        border: preview ? `1px solid ${colors.border}` : "none",
        boxShadow: preview ? "0 22px 50px rgba(24,54,124,0.16)" : "none",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(255,255,255,0.52) 0%, rgba(255,250,241,0.28) 22%, rgba(228,199,111,0.10) 56%, rgba(63,111,193,0.08) 100%)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle at top left, rgba(196,147,47,0.18), transparent 21%), radial-gradient(circle at top right, rgba(63,111,193,0.14), transparent 18%), radial-gradient(circle at bottom right, rgba(24,54,124,0.12), transparent 24%), radial-gradient(circle at bottom left, rgba(228,199,111,0.09), transparent 18%)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 22,
          borderRadius: 10,
          background:
            "linear-gradient(135deg, rgba(255,255,255,0.34), transparent 18%, transparent 82%, rgba(255,255,255,0.22))",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: 172,
          width: 760,
          height: 760,
          transform: "translateX(-50%)",
          borderRadius: "50%",
          border: "1px solid rgba(196,147,47,0.12)",
          boxShadow:
            "inset 0 0 0 18px rgba(255,255,255,0.28), 0 0 120px rgba(63,111,193,0.06)",
          opacity: 0.78,
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(15,23,42,0.012) 0px, rgba(15,23,42,0.012) 1px, transparent 1px, transparent 3px)",
          pointerEvents: "none",
        }}
      />
      <img
        src={gateFrame}
        alt="Gate watermark"
        crossOrigin="anonymous"
        draggable={false}
        style={{
          position: "absolute",
          inset: 0,
          margin: "auto",
          width: "80%",
          objectFit: "contain",
          opacity: 0.11,
          top: "300px",
          pointerEvents: "none",
          userSelect: "none",
          filter: "sepia(12%) saturate(92%)",
        }}
      />
      <div style={{ position: "absolute", inset: 0, border: `16px solid ${colors.primary}` }} />
      <div style={{ position: "absolute", inset: 12, border: `2px solid ${colors.gold}` }} />
      <div style={{ position: "absolute", left: 86, right: 86, top: 34, height: 2, backgroundColor: colors.goldSoft, opacity: 0.9 }} />
      <div style={{ position: "absolute", left: 86, right: 86, bottom: 34, height: 2, backgroundColor: colors.goldSoft, opacity: 0.9 }} />
      {cornerOrnaments.map((item) => (
        <div
          key={item.key}
          style={{
            position: "absolute",
            width: 74,
            height: 74,
            borderTop: `2px solid ${colors.goldSoft}`,
            borderLeft: `2px solid ${colors.goldSoft}`,
            borderRadius: 8,
            opacity: 0.92,
            transform: item.transform,
            transformOrigin: "center",
            pointerEvents: "none",
            ...item,
          }}
        />
      ))}

      {qrCodeUrl ? (
        <div
          style={{
            position: "absolute",
            top: 88,
            left: 96,
            zIndex: 4,
            width: 189,
            height: 189,
            padding: 15,
            borderRadius: 18,
            border: "1px solid rgba(196,147,47,0.28)",
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.97) 0%, rgba(249,243,229,0.92) 100%)",
            boxShadow:
              "0 16px 30px rgba(24,54,124,0.10), inset 0 0 0 1px rgba(255,255,255,0.55)",
            boxSizing: "border-box",
          }}
        >
          <img
            src={qrCodeUrl}
            alt="QR code"
            crossOrigin="anonymous"
            draggable={false}
            style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
          />
        </div>
      ) : null}

      <div
        style={{
          position: "absolute",
          top: topClusterOffset,
          left: 280,
          right: 280,
          zIndex: 3,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            width: logoFrameSize,
            height: logoFrameSize,
            borderRadius: "50%",
            border: `2px solid ${colors.gold}`,
            display: "grid",
            placeItems: "center",
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.98) 0%, rgba(246,238,219,0.96) 100%)",
            boxShadow:
              "0 8px 22px rgba(24,54,124,0.10), inset 0 0 0 4px rgba(255,255,255,0.74)",
            overflow: "hidden",
          }}
        >
          <img
            src={iivLogo}
            alt="IIV logo"
            crossOrigin="anonymous"
            draggable={false}
            style={{
              display: "block",
              position: "relative",
              width: logoImageWidth,
              height: logoImageHeight,
              maxWidth: "none",
              left: logoImageLeft,
              top: logoImageTop,
            }}
          />
        </div>
        <h2
          style={{
            marginTop: 16,
            marginBottom: 0,
            fontSize: 47,
            lineHeight: 1.12,
            fontWeight: 600,
            textTransform: "none",
            color: colors.ink,
          }}
        >
          O'zbekiston Respublikasi <br />
          Ichki ishlar vazirligi akademiyasi
        </h2>
        <h1
          style={{
            marginTop: 24,
            marginBottom: 0,
            fontSize: 122,
            lineHeight: 0.95,
            fontWeight: 600,
            color: "#daa852",
            textTransform: "none",
          }}
        >
          SERTIFIKAT
        </h1>
        <div
          style={{
            marginTop: 24,
            width: "62%",
            maxWidth: 760,
            display: "flex",
            alignItems: "center",
            gap: 18,
          }}
        >
          <div
            style={{
              flex: 1,
              height: 1,
              background: `linear-gradient(90deg, transparent, ${colors.goldSoft})`,
            }}
          />
          <div
            style={{
              width: 12,
              height: 12,
              transform: "rotate(45deg)",
              border: `1px solid ${colors.gold}`,
              backgroundColor: "rgba(255,255,255,0.8)",
            }}
          />
          <div
            style={{
              flex: 1,
              height: 1,
              background: `linear-gradient(90deg, ${colors.goldSoft}, transparent)`,
            }}
          />
        </div>
      </div>

      <div
        style={{
          position: "relative",
          zIndex: 2,
          height: "100%",
          padding: "84px 100px 170px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
        }}
      >
        <div style={{ height: topClusterReservedHeight, width: "100%", flexShrink: 0 }} />
        <div
          style={{
            marginTop: 36,
            width: "90%",
            maxWidth: 1450,
            padding: "6px 18px 20px",
            minHeight: nameBlockMinHeight,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <h3
            title={studentName}
            style={{
              margin: 0,
              fontSize: nameFontSize,
              lineHeight: nameLineHeight,
              textTransform: "none",
              fontWeight: 600,
              color: colors.ink,
              whiteSpace: "nowrap",
              maxWidth: "100%",
            }}
          >
            {studentName}
          </h3>
        </div>
        <div
          style={{
            marginTop: 62,
            width: "88%",
            padding: "22px 30px 24px",
            border: "1px solid rgba(196,147,47,0.28)",
            borderRadius: 14,
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(247,241,226,0.92) 100%)",
            boxShadow:
              "0 12px 26px rgba(24,54,124,0.08), inset 0 0 0 1px rgba(255,255,255,0.52)",
          }}
        >
          <p style={{ margin: 0, fontSize: 25, lineHeight: 1.55, color: "#111827" }}>
            Mazkur sertifikat bilan <span style={{ fontWeight: 600 }}>{studentName}</span> ning{" "}
            <span style={{ fontWeight: 600 }}>"{categoryTitle}"</span> kafedrasining{" "}
            <span style={{ fontWeight: 600 }}>"{courseTitle}"</span> kursini to'liq va
            muvaffaqiyatli yakunlagani, nazariy bilimlarni puxta egallagani hamda amaliy
            ko'nikmalarni yuqori darajada namoyon etgani rasman tasdiqlanadi.
          </p>
          <p style={{ margin: "14px 0 0", fontSize: 20, lineHeight: 1.45, color: colors.muted, fontStyle: "italic" }}>
            Ushbu hujjat sertifikat egasining malakasi va professional salohiyatini
            tasdiqlovchi rasmiy hujjat hisoblanadi.
          </p>
        </div>
      </div>
      <div style={{ position: "absolute", right: 98, bottom: 64, zIndex: 3, textAlign: "right" }}>
        <p style={{ margin: 0, fontSize: 40, fontWeight: 600, color: colors.ink, lineHeight: 1.05 }}>
          {issueDate}
        </p>
        <p style={{ margin: "6px 0 0", fontSize: 24, color: colors.muted }}>Sana</p>
      </div>
      <div style={{ position: "absolute", left: 98, bottom: 70, zIndex: 3, textAlign: "left" }}>
        <p style={{ margin: 0, fontSize: 14, color: colors.muted2, textTransform: "none" }}>
          Serial
        </p>
        <p style={{ margin: "5px 0 0", fontSize: 20, fontWeight: 600, color: colors.primary }}>
          {serial}
        </p>
      </div>
    </div>
  );
});

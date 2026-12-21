export default function CertificateAttachmentPreview({
  attachmentKind,
  attachmentUrl,
  pdfPreviewUrl,
  isPdfPreviewLoading,
  title,
  missingMessage = "Ushbu sertifikat uchun preview fayli mavjud emas.",
  previewHeightClassName = "h-[75vh]",
  unsupportedClassName = "flex min-h-[50vh] items-center justify-center rounded-[1.5rem] border border-dashed border-slate-300 bg-slate-50 px-6 text-center text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300",
  missingClassName = "flex min-h-[40vh] items-center justify-center rounded-[1.5rem] border border-dashed border-slate-300 bg-slate-50 px-6 text-center text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300",
  imageClassName = "mx-auto max-h-[75vh] w-full rounded-[1.5rem] object-contain",
}) {
  if (!attachmentUrl) {
    return <div className={missingClassName}>{missingMessage}</div>;
  }

  if (attachmentKind === "image") {
    return <img src={attachmentUrl} alt={title} className={imageClassName} />;
  }

  if (attachmentKind === "pdf") {
    if (isPdfPreviewLoading) {
      return (
        <div className={`flex items-center justify-center rounded-[1.5rem] bg-slate-50 text-center text-slate-600 dark:bg-slate-800/50 dark:text-slate-300 ${previewHeightClassName}`}>
          PDF preview yuklanmoqda...
        </div>
      );
    }

    return (
      <object
        data={pdfPreviewUrl || attachmentUrl}
        type="application/pdf"
        className={`w-full rounded-[1.5rem] bg-white ${previewHeightClassName}`}
      >
        <iframe
          src={pdfPreviewUrl || attachmentUrl}
          title={title}
          className={`w-full rounded-[1.5rem] bg-white ${previewHeightClassName}`}
        />
      </object>
    );
  }

  return (
    <div className={unsupportedClassName}>
      Bu fayl turi brauzer ichida preview bo'lmaydi.
    </div>
  );
}

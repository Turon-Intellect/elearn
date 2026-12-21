export function materialPreviewKind(resource) {
  if (!resource || resource.kind === "software" || !resource.download_url) return null;
  const extension = (resource.file_name || "").split(".").pop().toLowerCase();
  return { pdf: "pdf", pptx: "slides", odp: "slides", docx: "document", odt: "document", txt: "document", epub: "document" }[extension] || null;
}

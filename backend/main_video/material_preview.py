"""Read local document content without executing Office or contacting a viewer service."""
import base64
import io
import json
import posixpath
import re
import zipfile
from pathlib import Path
from lxml import etree as ET
from PIL import Image, UnidentifiedImageError
from rest_framework.exceptions import ValidationError

FORMATS = {".pdf": "pdf", ".pptx": "slides", ".odp": "slides", ".docx": "document",
           ".odt": "document", ".epub": "document", ".txt": "document"}
NS = {"p": "http://schemas.openxmlformats.org/presentationml/2006/main",
      "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
      "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
      "w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
      "draw": "urn:oasis:names:tc:opendocument:xmlns:drawing:1.0",
      "text": "urn:oasis:names:tc:opendocument:xmlns:text:1.0",
      "svg": "urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0",
      "xlink": "http://www.w3.org/1999/xlink"}
DEFAULT_COLORS = {"dk1": "000000", "lt1": "FFFFFF", "dk2": "1F2937", "lt2": "F8FAFC",
    "accent1": "2563EB", "accent2": "059669", "accent3": "D97706", "accent4": "7C3AED",
    "accent5": "0891B2", "accent6": "DC2626", "tx1": "000000", "bg1": "FFFFFF", "tx2": "1F2937", "bg2": "F8FAFC"}


def preview_format(obj):
    return FORMATS.get(Path(obj.file.name).suffix.lower()) if obj.file and obj.kind != "software" else None


class DocumentArchive:
    def __init__(self, file):
        self.archive = zipfile.ZipFile(file)
        entries = self.archive.infolist()
        if len(entries) > 3000 or sum(item.file_size for item in entries) > 200 * 1024**2:
            raise ValueError("Document expansion limit")
        self.names = {item.filename for item in entries}
        if len(self.names) != len(entries) or any(name.startswith(("/", "\\")) or ".." in name.split("/") or ":" in name or "\\" in name for name in self.names):
            raise ValueError("Unsafe document paths")
        self.image_bytes = 0

    def close(self):
        self.archive.close()

    def read(self, name, limit=4 * 1024**2):
        if name not in self.names:
            return None
        if self.archive.getinfo(name).file_size > limit:
            raise ValueError("Document part is too large")
        return self.archive.read(name)

    def xml(self, name):
        data = self.read(name)
        if data is None:
            return None
        root = ET.fromstring(data, ET.XMLParser(resolve_entities=False, no_network=True, load_dtd=False, huge_tree=False))
        if root.getroottree().docinfo.doctype:
            raise ValueError("DTD is not permitted")
        return root

    def relationships(self, part):
        folder, filename = posixpath.split(part)
        root = self.xml(f"{folder}/_rels/{filename}.rels")
        if root is None:
            return {}
        result = {}
        for item in root:
            if item.get("TargetMode") == "External":
                continue
            target = item.get("Target", "")
            name = posixpath.normpath(posixpath.join(folder, target))
            if name in self.names and not name.startswith(("../", "/")):
                result[item.get("Id")] = name
        return result

    def image(self, name):
        data = self.read(name, 16 * 1024**2)
        if not data:
            return None
        try:
            image = Image.open(io.BytesIO(data))
            if image.width * image.height > 24_000_000:
                return None
            image.thumbnail((1440, 1440))
            image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
            output = io.BytesIO()
            image.save(output, "PNG" if image.mode == "RGBA" else "JPEG")
            content = output.getvalue()
            self.image_bytes += len(content)
            if self.image_bytes > 6 * 1024**2:
                return None
            mime = "image/png" if image.mode == "RGBA" else "image/jpeg"
            return f"data:{mime};base64," + base64.b64encode(content).decode("ascii")
        except (OSError, ValueError, UnidentifiedImageError, Image.DecompressionBombError):
            return None


def color(node, palette, fallback=None):
    if node is None:
        return fallback
    for item in node:
        kind = ET.QName(item).localname
        if kind in ("srgbClr", "sysClr", "schemeClr"):
            value = item.get("lastClr") if kind == "sysClr" else item.get("val")
            value = palette.get(value, value)
            if value and re.fullmatch(r"[0-9a-fA-F]{6}", value):
                rgb = [int(value[index:index+2], 16) for index in (0, 2, 4)]
                for change in item:
                    ratio = min(1, max(0, float(change.get("val", "0")) / 100000))
                    if ET.QName(change).localname == "lumMod": rgb = [round(c * ratio) for c in rgb]
                    if ET.QName(change).localname == "lumOff": rgb = [min(255, round(c + 255 * ratio)) for c in rgb]
                return "#" + "".join(f"{c:02x}" for c in rgb)
    return fallback


def pptx_page(archive, page):
    presentation = archive.xml("ppt/presentation.xml")
    relations = archive.relationships("ppt/presentation.xml")
    slide_ids = presentation.findall("p:sldIdLst/p:sldId", NS)
    if not slide_ids or len(slide_ids) > 500 or page < 1 or page > len(slide_ids):
        raise ValueError("Invalid slide number or slide limit")
    part = relations[slide_ids[page-1].get(f"{{{NS['r']}}}id")]
    slide = archive.xml(part)
    relationships = archive.relationships(part)
    layout_part = next((name for name in relationships.values() if "/slideLayouts/" in name), None)
    layout = archive.xml(layout_part) if layout_part else None
    master_part = next((name for name in archive.relationships(layout_part).values() if "/slideMasters/" in name), None) if layout_part else None
    master = archive.xml(master_part) if master_part else None
    palette = dict(DEFAULT_COLORS)
    theme_part = next((name for name in archive.relationships(master_part).values() if "/theme/" in name), None) if master_part else None
    theme = archive.xml(theme_part) if theme_part else None
    if theme is not None:
        scheme = theme.find("a:themeElements/a:clrScheme", NS)
        if scheme is not None:
            for item in scheme:
                value = color(item, palette)
                if value: palette[ET.QName(item).localname] = value[1:]
        palette.update(tx1=palette["dk1"], tx2=palette["dk2"], bg1=palette["lt1"], bg2=palette["lt2"])
    size = presentation.find("p:sldSz", NS)
    width, height = (int(size.get("cx")), int(size.get("cy"))) if size is not None else (9144000, 6858000)
    if width <= 0 or height <= 0:
        raise ValueError("Invalid slide size")
    elements, warnings = [], set()

    def inherited_transform(shape):
        transform = shape.find("p:spPr/a:xfrm", NS)
        placeholder = shape.find(".//p:ph", NS)
        if transform is None and placeholder is not None and layout is not None:
            for candidate in layout.findall(".//p:sp", NS):
                other = candidate.find(".//p:ph", NS)
                if other is not None and other.get("idx", "0") == placeholder.get("idx", "0"):
                    transform = candidate.find("p:spPr/a:xfrm", NS)
                    if transform is not None: break
        return transform

    def shapes(tree, affine=(0, 0, 1, 1), depth=0):
        if tree is None or depth > 8:
            return
        ox, oy, sx, sy = affine
        for shape in tree:
            if len(elements) >= 250: raise ValueError("Slide element limit")
            kind = ET.QName(shape).localname
            if kind == "grpSp":
                transform = shape.find("p:grpSpPr/a:xfrm", NS)
                if transform is not None:
                    off, ext, child, child_ext = [transform.find("a:" + name, NS) for name in ("off", "ext", "chOff", "chExt")]
                    if all(item is not None for item in (off, ext, child, child_ext)):
                        gx = float(ext.get("cx")) / max(1, float(child_ext.get("cx")))
                        gy = float(ext.get("cy")) / max(1, float(child_ext.get("cy")))
                        shapes(shape, (ox + sx * (float(off.get("x")) - float(child.get("x")) * gx), oy + sy * (float(off.get("y")) - float(child.get("y")) * gy), sx * gx, sy * gy), depth+1)
                        continue
                shapes(shape, affine, depth+1); continue
            if kind not in ("sp", "pic", "graphicFrame"):
                continue
            transform = inherited_transform(shape)
            if transform is None: transform = shape.find("p:xfrm", NS)
            off = transform.find("a:off", NS) if transform is not None else None
            ext = transform.find("a:ext", NS) if transform is not None else None
            x, y = (float(off.get("x")), float(off.get("y"))) if off is not None else (width*.05, height*.05)
            w, h = (float(ext.get("cx")), float(ext.get("cy"))) if ext is not None else (width*.9, height*.85)
            item = {"x": 100*(ox+sx*x)/width, "y": 100*(oy+sy*y)/height, "width": 100*sx*w/width, "height": 100*sy*h/height,
                    "rotation": float(transform.get("rot", 0))/60000 if transform is not None else 0}
            if kind == "pic":
                blip = shape.find(".//a:blip", NS)
                name = relationships.get(blip.get(f"{{{NS['r']}}}embed")) if blip is not None else None
                image = archive.image(name) if name else None
                if image: elements.append({**item, "type": "image", "src": image})
                else: warnings.add("Ayrim vektor yoki tashqi rasmlar ko‘rsatilmaydi.")
                continue
            paragraphs = []
            for paragraph in shape.findall(".//a:p", NS):
                properties = paragraph.find("a:pPr", NS)
                default = properties.find("a:defRPr", NS) if properties is not None else None
                runs = []
                for run in paragraph:
                    if ET.QName(run).localname not in ("r", "fld", "br"): continue
                    style = run.find("a:rPr", NS)
                    if style is None: style = default
                    text = "\n" if ET.QName(run).localname == "br" else "".join(run.itertext()) if run.find("a:t", NS) is None else run.find("a:t", NS).text or ""
                    runs.append({"text": text[:50000], "size": min(200, max(5, float(style.get("sz", 1800))/100)) if style is not None else 18,
                        "bold": style is not None and style.get("b") == "1", "italic": style is not None and style.get("i") == "1",
                        "color": color(style.find("a:solidFill", NS) if style is not None else None, palette,
                            color(shape.find("p:style/a:fontRef", NS), palette))})
                if runs: paragraphs.append({"align": {"ctr": "center", "r": "right", "just": "justify"}.get(properties.get("algn") if properties is not None else None, "left"), "runs": runs})
            fill = color(shape.find("p:spPr/a:solidFill", NS), palette)
            body = shape.find("p:txBody/a:bodyPr", NS)
            if paragraphs or fill:
                elements.append({**item, "type": "text", "fill": fill, "vertical": body.get("anchor", "t") if body is not None else "t", "paragraphs": paragraphs})
            elif kind == "graphicFrame": warnings.add("Diagramma yoki boshqa murakkab obyekt uchun asl faylni yuklab oching.")
    background = "#FFFFFF"
    for parent in (master, layout, slide):
        if parent is not None: background = color(parent.find("p:cSld/p:bg/p:bgPr/a:solidFill", NS), palette, background)
    shapes(slide.find("p:cSld/p:spTree", NS))
    return {"format": "slides", "page": page, "pages": len(slide_ids), "width": width, "height": height,
            "background": background, "elements": elements, "warnings": sorted(warnings),
            "notice": "Slayddagi matn va rasmlar lokal ko‘rsatiladi. Animatsiya va ayrim murakkab Office effektlari qo‘llanmaydi."}


def document_content(obj, page=1):
    suffix = Path(obj.file.name).suffix.lower()
    with obj.file.open("rb") as file:
        if suffix == ".txt":
            if obj.file.size > 10 * 1024**2: raise ValueError("Text limit")
            text = file.read().decode("utf-8-sig")
            return {"format": "document", "text": text, "pages": 1, "page": 1}
        archive = DocumentArchive(file)
        try:
            if suffix == ".pptx": return pptx_page(archive, page)
            if suffix == ".docx":
                document = archive.xml("word/document.xml")
                paragraphs = ["".join(node.itertext()) for node in document.findall(".//w:p", NS)]
            elif suffix in (".odt", ".odp"):
                document = archive.xml("content.xml")
                pages = document.findall(".//draw:page", NS) if suffix == ".odp" else []
                if suffix == ".odp" and not 1 <= page <= len(pages): raise ValueError("Invalid slide")
                body = pages[page-1] if pages else document
                paragraphs = ["".join(node.itertext()) for node in body.findall(".//text:p", NS)]
                if suffix == ".odp":
                    images = [archive.image(node.get(f"{{{NS['xlink']}}}href", "")) for node in body.findall(".//draw:image", NS)]
                    return {"format": "document", "text": "\n\n".join(paragraphs)[:500000], "images": [item for item in images if item], "pages": len(pages), "page": page}
            elif suffix == ".epub":
                container = archive.xml("META-INF/container.xml")
                rootfile = next(node.get("full-path") for node in container.iter() if ET.QName(node).localname == "rootfile")
                package = archive.xml(rootfile)
                manifest = {node.get("id"): node.get("href") for node in package.iter() if ET.QName(node).localname == "item"}
                chapters = [manifest[node.get("idref")] for node in package.iter() if ET.QName(node).localname == "itemref"]
                if not 1 <= page <= len(chapters): raise ValueError("Invalid chapter")
                name = posixpath.normpath(posixpath.join(posixpath.dirname(rootfile), chapters[page-1]))
                chapter = archive.xml(name)
                paragraphs = ["".join(node.itertext()) for node in chapter.iter() if ET.QName(node).localname in ("p", "h1", "h2", "h3", "li")]
                return {"format": "document", "text": "\n\n".join(paragraphs)[:500000], "pages": len(chapters), "page": page}
            else: raise ValueError("Unsupported document")
            return {"format": "document", "text": "\n\n".join(paragraphs)[:500000], "pages": 1, "page": 1}
        finally:
            archive.close()


def build_document_preview(obj, page):
    try:
        data = document_content(obj, page)
        json.dumps(data, allow_nan=False)
        return data
    except (ValueError, KeyError, StopIteration, TypeError, OSError, UnicodeError, zipfile.BadZipFile, ET.XMLSyntaxError, RuntimeError) as error:
        raise ValidationError("Hujjatni ko‘rsatib bo‘lmadi: fayl formati, slayd raqami yoki kontentini tekshiring. Asl faylni yuklab ochishingiz mumkin.") from error

#!/usr/bin/env python3
"""
Zero v3.2 — Hybrid Pixel-Exact Screen Target Locator.
Stage 1: Local Turkish+English OCR (tesseract --psm 11 -l tur+eng tsv) -> +-2px exact button/text center!
Stage 2: If OCR has no strong match (icon/logo/non-text button), draws a crisp 10x10 labeled
         0..1000 coordinate grid onto the screenshot and returns it for Gemini Vision JSON lookup!
Reads JSON payload from stdin: { "imageB64": "...", "target": "İlk Bölümü İzle" }
"""
import base64
import difflib
import io
import json
import re
import shutil
import subprocess
import sys
from PIL import Image, ImageDraw, ImageFont, ImageOps

TR_MAP = str.maketrans({
    "İ": "i", "I": "i", "ı": "i",
    "Ş": "s", "ş": "s",
    "Ğ": "g", "ğ": "g",
    "Ü": "u", "ü": "u",
    "Ö": "o", "ö": "o",
    "Ç": "c", "ç": "c",
})


def norm_tr(s):
    s = str(s or "").translate(TR_MAP).lower()
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def run_ocr_tsv(img, invert=False):
    if not shutil.which("tesseract"):
        return []
    work = img.convert("L")
    if invert:
        work = ImageOps.invert(work)
    work = ImageOps.autocontrast(work)
    buf = io.BytesIO()
    work.save(buf, format="PNG")
    try:
        proc = subprocess.run(
            ["tesseract", "-", "stdout", "-l", "tur+eng", "--psm", "11", "tsv"],
            input=buf.getvalue(),
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=6,
        )
        if proc.returncode != 0:
            return []
        lines = proc.stdout.decode("utf-8", errors="ignore").splitlines()
    except Exception:
        return []

    words = []
    for row in lines[1:]:
        cols = row.split("\t")
        if len(cols) < 12:
            continue
        text = cols[11].strip()
        if not text:
            continue
        try:
            conf = float(cols[10])
            if conf < 20:
                continue
            words.append({
                "block": int(cols[2]),
                "par": int(cols[3]),
                "line": int(cols[4]),
                "left": int(cols[6]),
                "top": int(cols[7]),
                "width": int(cols[8]),
                "height": int(cols[9]),
                "conf": conf,
                "text": text,
                "norm": norm_tr(text),
            })
        except ValueError:
            continue
    return [w for w in words if w["norm"]]


def find_ocr_target(words, target_text, img_w, img_h):
    # Strip trailing Turkish helper words like "butonuna", "yazısına", "tuşuna", "linkine"
    cleaned = re.sub(
        r"\b(butonuna|butonu|butona|tuşuna|tusuna|tuşu|tusu|yazısına|yazisina|yazısı|yazisi|linkine|seçeneğine|secenegine|sekmesine|ikonuna|simgesine|tıkla|tikla|bas)\b",
        " ",
        str(target_text or ""),
        flags=re.IGNORECASE,
    )
    nt = norm_tr(cleaned) or norm_tr(target_text)
    if not nt or len(nt) < 2 or not words:
        return None

    target_tokens = nt.split()
    n_tok = len(target_tokens)

    # Group words into visual lines (by y-overlap & horizontal order) so phrases split across boxes match!
    sorted_words = sorted(words, key=lambda w: (w["top"] // 18, w["left"]))
    lines = []
    for w in sorted_words:
        cy = w["top"] + w["height"] / 2.0
        placed = False
        for ln in lines:
            ref = ln[0]
            ref_cy = ref["top"] + ref["height"] / 2.0
            if abs(cy - ref_cy) <= max(16, max(ref["height"], w["height"]) * 0.85):
                ln.append(w)
                placed = True
                break
        if not placed:
            lines.append([w])

    for ln in lines:
        ln.sort(key=lambda w: w["left"])

    best = None  # (score, box, matched_text)

    for ln in lines:
        ln_len = len(ln)
        for start in range(ln_len):
            max_span = min(ln_len, start + max(n_tok + 2, 5))
            for end in range(start + 1, max_span + 1):
                span = ln[start:end]
                # Reject spans with huge horizontal gaps (> 260px) between adjacent words
                gap_ok = True
                for i in range(len(span) - 1):
                    gap = span[i + 1]["left"] - (span[i]["left"] + span[i]["width"])
                    if gap > max(180, img_w * 0.14):
                        gap_ok = False
                        break
                if not gap_ok:
                    break

                phrase_norm = " ".join(w["norm"] for w in span)
                if phrase_norm == nt:
                    score = 1.0
                else:
                    span_toks = phrase_norm.split()
                    if len(span_toks) == 1 and n_tok == 1:
                        # Single-word target must closely match whole word (avoid "baslat" matching "baslatiyorum")
                        score = difflib.SequenceMatcher(None, nt, phrase_norm).ratio()
                    else:
                        ratio = difflib.SequenceMatcher(None, nt, phrase_norm).ratio()
                        tok_hits = sum(
                            1 for tt in target_tokens
                            if any(difflib.SequenceMatcher(None, tt, st).ratio() >= 0.84 for st in span_toks)
                        )
                        tok_cov = tok_hits / max(1, n_tok)
                        score = 0.55 * ratio + 0.45 * tok_cov
                        if len(span_toks) > n_tok + 1:
                            score -= 0.1 * (len(span_toks) - n_tok)

                if score >= 0.84:
                    x1 = min(w["left"] for w in span)
                    y1 = min(w["top"] for w in span)
                    x2 = max(w["left"] + w["width"] for w in span)
                    y2 = max(w["top"] + w["height"] for w in span)
                    raw_txt = " ".join(w["text"] for w in span)
                    if best is None or score > best[0]:
                        best = (score, (x1, y1, x2, y2), raw_txt)

    if not best:
        return None

    score, (x1, y1, x2, y2), matched_text = best
    cx = (x1 + x2) / 2.0
    cy = (y1 + y2) / 2.0
    return {
        "found": True,
        "method": "ocr",
        "confidence": round(score, 3),
        "matchedText": matched_text,
        "nx": round((cx / img_w) * 1000.0, 1),
        "ny": round((cy / img_h) * 1000.0, 1),
        "px": round(cx),
        "py": round(cy),
        "width": img_w,
        "height": img_h,
    }


def make_gridded_jpeg_b64(img):
    """Draw a clear 10x10 0..1000 coordinate grid onto a crisp 1280px copy for Gemini Vision."""
    w, h = img.size
    scale = min(1280.0 / w, 720.0 / h, 1.0)
    nw, nh = max(2, int(round(w * scale))), max(2, int(round(h * scale)))
    base = img.convert("RGBA").resize((nw, nh), Image.Resampling.LANCZOS)
    overlay = Image.new("RGBA", (nw, nh), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 13)
    except Exception:
        font = ImageFont.load_default()

    # Draw 10x10 major lines (every 100 units) + faint 50-unit midlines
    for val in range(50, 1000, 50):
        x = int(round((val / 1000.0) * nw))
        y = int(round((val / 1000.0) * nh))
        is_major = (val % 100 == 0)
        col = (0, 240, 210, 125) if is_major else (0, 240, 210, 48)
        draw.line([(x, 0), (x, nh)], fill=col, width=1)
        draw.line([(0, y), (nw, y)], fill=col, width=1)
        if is_major:
            # Top & bottom X labels
            draw.rectangle([(x - 16, 2), (x + 18, 18)], fill=(0, 0, 0, 185))
            draw.text((x - 14, 3), str(val), fill=(52, 245, 210, 255), font=font)
            # Left Y labels
            draw.rectangle([(2, y - 9), (34, y + 8)], fill=(0, 0, 0, 185))
            draw.text((4, y - 8), str(val), fill=(255, 220, 90, 255), font=font)

    merged = Image.alpha_composite(base, overlay).convert("RGB")
    out = io.BytesIO()
    merged.save(out, format="JPEG", quality=82)
    return base64.b64encode(out.getvalue()).decode("ascii")


def main():
    payload = json.loads(sys.stdin.read())
    raw_b64 = payload.get("imageB64", "")
    if "," in raw_b64:
        raw_b64 = raw_b64.split(",", 1)[1]
    target = str(payload.get("target", "")).strip()
    skip_ocr = bool(payload.get("skipOcr", False))

    img = Image.open(io.BytesIO(base64.b64decode(raw_b64))).convert("RGB")
    w, h = img.size

    if target and not skip_ocr:
        words = run_ocr_tsv(img, invert=False)
        hit = find_ocr_target(words, target, w, h)
        if hit:
            print(json.dumps(hit, ensure_ascii=False))
            return
        # Dark-mode / white-on-colored button pass (DiziPal, YouTube Dark, GNOME Dark!)
        inv_words = run_ocr_tsv(img, invert=True)
        hit2 = find_ocr_target(inv_words, target, w, h)
        if hit2:
            print(json.dumps(hit2, ensure_ascii=False))
            return
        all_words = words + inv_words
        ocr_sample = " ".join(ww["text"] for ww in all_words[:60])
    else:
        ocr_sample = ""

    print(json.dumps({
        "found": False,
        "griddedJpegB64": make_gridded_jpeg_b64(img),
        "width": w,
        "height": h,
        "ocrSample": ocr_sample[:400],
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()

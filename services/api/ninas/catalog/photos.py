"""Dish photos uploaded on the desk: checked, turned upright, resized and re-encoded.

Re-encoding drops every bit of metadata a phone adds (GPS position, camera, owner), and a
decompression-bomb limit keeps a hostile file from exhausting memory.
"""

import hashlib
from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_SIDE = 1200
ACCEPTED_FORMATS = {"JPEG", "PNG", "WEBP"}
Image.MAX_IMAGE_PIXELS = 50_000_000


class PhotoError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def process_photo(upload) -> tuple[bytes, int, int, str]:
    """Return (jpeg_bytes, width, height, digest) or raise PhotoError."""
    if upload.size > MAX_UPLOAD_BYTES:
        raise PhotoError("photo_too_large", "The photo is larger than 10 MB.")
    try:
        with Image.open(upload) as probe:
            fmt = probe.format
            probe.verify()
        upload.seek(0)
        with Image.open(upload) as img:
            if fmt not in ACCEPTED_FORMATS:
                raise PhotoError("photo_format", "Use a JPEG, PNG or WebP photo.")
            img = ImageOps.exif_transpose(img)
            if img.mode in ("RGBA", "LA", "P"):
                img = img.convert("RGBA")
                background = Image.new("RGB", img.size, (250, 246, 238))  # the app's cream
                background.paste(img, mask=img.getchannel("A"))
                img = background
            else:
                img = img.convert("RGB")
            img.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
            out = BytesIO()
            img.save(out, "JPEG", quality=84, optimize=True, progressive=True)
    except PhotoError:
        raise
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, SyntaxError) as exc:
        raise PhotoError("photo_unreadable", "This file is not a photo the desk can read.") from exc
    data = out.getvalue()
    return data, img.width, img.height, hashlib.sha256(data).hexdigest()[:16]

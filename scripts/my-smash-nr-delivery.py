"""Build-only encoder for verified public N/R artwork. Never reads business data."""
import base64
import io
import json
import sys

from PIL import Image, __version__

if __version__ != '12.3.0':
    raise RuntimeError('Pinned Pillow version required')


def encode(images):
    result = {}
    for name, encoded in images.items():
        raw = base64.b64decode(encoded, validate=True)
        with Image.open(io.BytesIO(raw)) as original:
            if original.format != 'WEBP' or original.size != (320, 320) or original.mode != 'RGB' or getattr(original, 'n_frames', 1) != 1:
                raise ValueError('Invalid source image: ' + name)
            out = io.BytesIO()
            original.resize((240, 240), Image.Resampling.LANCZOS).save(out, 'WEBP', quality=80, method=6)
        payload = out.getvalue()
        with Image.open(io.BytesIO(payload)) as check:
            if check.format != 'WEBP' or check.size != (240, 240) or check.mode != 'RGB' or getattr(check, 'n_frames', 1) != 1:
                raise ValueError('Invalid delivery image: ' + name)
            check.load()
        result[name] = base64.b64encode(payload).decode('ascii')
    return result


if __name__ == '__main__':
    json.dump(encode(json.load(sys.stdin)), sys.stdout, separators=(',', ':'))

from __future__ import annotations

import base64
import binascii
from functools import lru_cache
from threading import Lock
from typing import TypedDict

import cv2
import numpy as np

from app.services.vision import MAX_IMAGE_BYTES, MAX_IMAGE_PIXELS


class OCRLine(TypedDict):
    text: str
    confidence: float


class OCRResult(TypedDict):
    text: str
    confidence: float
    lines: list[OCRLine]


class OCRModelUnavailableError(RuntimeError):
    pass


_inference_lock = Lock()


@lru_cache(maxsize=1)
def _load_ocr():
    try:
        from rapidocr_onnxruntime import RapidOCR
    except ImportError as error:
        raise OCRModelUnavailableError("The local OCR engine is not installed") from error

    try:
        return RapidOCR()
    except (OSError, RuntimeError, ValueError) as error:
        raise OCRModelUnavailableError("The local OCR model could not be loaded") from error


def recognize_package_text(image_base64: str) -> OCRResult:
    try:
        image_bytes = base64.b64decode(image_base64, validate=True)
    except (binascii.Error, ValueError) as error:
        raise ValueError("Image must be valid base64-encoded JPEG or PNG data") from error

    if not image_bytes or len(image_bytes) > MAX_IMAGE_BYTES:
        raise ValueError(f"Image must be between 1 byte and {MAX_IMAGE_BYTES} bytes")

    image = cv2.imdecode(np.frombuffer(image_bytes, dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("OpenCV could not decode this image")

    if image.shape[0] * image.shape[1] > MAX_IMAGE_PIXELS:
        raise ValueError(f"Image dimensions must not exceed {MAX_IMAGE_PIXELS} pixels")

    try:
        with _inference_lock:
            detections, _ = _load_ocr()(image)
    except OCRModelUnavailableError:
        raise
    except (OSError, RuntimeError, ValueError) as error:
        raise OCRModelUnavailableError("The local OCR model failed to read this image") from error

    lines: list[OCRLine] = []
    for detection in detections or []:
        text = str(detection[1]).strip()
        confidence = float(detection[2])
        if text and np.isfinite(confidence):
            lines.append({"text": text, "confidence": round(confidence, 4)})

    return {
        "text": "\n".join(line["text"] for line in lines),
        "confidence": round(sum(line["confidence"] for line in lines) / len(lines), 4) if lines else 0,
        "lines": lines,
    }

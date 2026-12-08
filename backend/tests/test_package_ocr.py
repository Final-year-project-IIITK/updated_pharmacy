from __future__ import annotations

import base64

import cv2
import numpy as np
import pytest

from app.services import package_ocr


class FakeOCR:
    def __call__(self, _: np.ndarray):
        return [
            ([], "BATCH NO.PFT6160S", 0.96),
            ([], "MFG DATE.AUG.2016", 0.97),
            ([], "EXPIRY DATEJUL.2019", 0.90),
        ], [0.0, 0.0, 0.0]


def encoded_image() -> str:
    success, encoded = cv2.imencode(".jpg", np.full((100, 160, 3), 255, dtype=np.uint8))
    assert success
    return base64.b64encode(encoded.tobytes()).decode("ascii")


def test_recognize_package_text_returns_lines_and_confidence(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(package_ocr, "_load_ocr", lambda: FakeOCR())

    result = package_ocr.recognize_package_text(encoded_image())

    assert result["text"] == "BATCH NO.PFT6160S\nMFG DATE.AUG.2016\nEXPIRY DATEJUL.2019"
    assert result["lines"][-1] == {"text": "EXPIRY DATEJUL.2019", "confidence": 0.9}
    assert result["confidence"] == 0.9433


def test_recognize_package_text_rejects_invalid_base64() -> None:
    with pytest.raises(ValueError, match="valid base64"):
        package_ocr.recognize_package_text("not-base64")

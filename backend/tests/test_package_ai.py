from __future__ import annotations

import json
from types import SimpleNamespace

import pytest

from app.services import package_ai


class FakeResponse:
    def __init__(self, value: dict[str, object]):
        self.value = value

    def __enter__(self) -> FakeResponse:
        return self

    def __exit__(self, *_: object) -> None:
        return None

    def read(self) -> bytes:
        return json.dumps(self.value).encode("utf-8")


def valid_ai_fields() -> dict[str, object]:
    return {
        "medicine_name": {"value": "Paracetamol", "evidence": "Paracetamol Tablets IP 500mg"},
        "strength": {"value": "500 mg", "evidence": "Paracetamol Tablets IP 500mg"},
        "batch_number": {"value": "PFT6160S", "evidence": "BATCH NO.PFT6160S"},
        "manufactured_on": {"value": "2016-08-01", "evidence": "MFGDATE.AUG.2016"},
        "expiry": {"value": "2019-07-31", "evidence": "EXPIRY DATEJUL.2019"},
        "package_size": {"value": None, "evidence": None},
    }


def setup_fake_ollama(monkeypatch: pytest.MonkeyPatch, result: dict[str, object]) -> None:
    monkeypatch.setattr(
        package_ai,
        "get_settings",
        lambda: SimpleNamespace(
            package_ai_model="qwen2.5:3b",
            package_ai_url="http://127.0.0.1:11434",
            package_ai_timeout_seconds=20,
        ),
    )
    def fake_urlopen(request: object, timeout: float) -> FakeResponse:
        del request, timeout
        return FakeResponse({"response": json.dumps(result)})

    monkeypatch.setattr(package_ai, "urlopen", fake_urlopen)


def test_structure_package_text_returns_fields_with_ocr_evidence(monkeypatch: pytest.MonkeyPatch) -> None:
    fields = valid_ai_fields()
    fields["package_size"] = None
    setup_fake_ollama(monkeypatch, fields)

    result = package_ai.structure_package_text(
        "Paracetamol Tablets IP 500mg\nBATCH NO.PFT6160S\n"
        "MFGDATE.AUG.2016\nEXPIRY DATEJUL.2019"
    )

    assert result["medicine_name"]["value"] == "Paracetamol"
    assert result["batch_number"]["value"] == "PFT6160S"
    assert result["manufactured_on"]["value"] == "2016-08-01"
    assert result["expiry"]["value"] == "2019-07-31"
    assert result["package_size"] == {"value": None, "evidence": None}


def test_structure_package_text_reports_timeout_clearly(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        package_ai,
        "get_settings",
        lambda: SimpleNamespace(
            package_ai_model="qwen2.5:3b",
            package_ai_url="http://127.0.0.1:11434",
            package_ai_timeout_seconds=90,
        ),
    )

    def timeout(*_args: object, **_kwargs: object) -> None:
        del _args, _kwargs
        raise TimeoutError

    monkeypatch.setattr(package_ai, "urlopen", timeout)

    with pytest.raises(package_ai.PackageAIError, match="timed out"):
        package_ai.structure_package_text("EXP: JUL 2027")


def test_structure_package_text_preserves_supported_fields_when_evidence_mismatches(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    fields = valid_ai_fields()
    fields["medicine_name"] = {"value": "Paracetamol", "evidence": "NOT IN OCR"}
    setup_fake_ollama(monkeypatch, fields)

    result = package_ai.structure_package_text(
        "Paracetamol Tablets IP 500mg\nBATCH NO.PFT6160S\n"
        "MFGDATE.AUG.2016\nEXPIRY DATEJUL.2019"
    )

    assert result["medicine_name"] == {"value": "Paracetamol", "evidence": None}
    assert result["batch_number"]["value"] == "PFT6160S"
    assert result["expiry"]["value"] == "2019-07-31"
    assert result["warnings"] == [
        "AI medicine name shown as unverified; its evidence did not match the OCR text."
    ]


def test_structure_package_text_omits_only_invalid_date(monkeypatch: pytest.MonkeyPatch) -> None:
    fields = valid_ai_fields()
    fields["expiry"] = {"value": "not-a-date", "evidence": "EXPIRY DATEJUL.2019"}
    setup_fake_ollama(monkeypatch, fields)

    result = package_ai.structure_package_text(
        "Paracetamol Tablets IP 500mg\nBATCH NO.PFT6160S\n"
        "MFGDATE.AUG.2016\nEXPIRY DATEJUL.2019"
    )

    assert result["expiry"] == {"value": None, "evidence": None}
    assert result["batch_number"]["value"] == "PFT6160S"
    assert result["warnings"] == [
        "AI expiry suggestion omitted: it returned an invalid date."
    ]


def test_structure_package_text_requires_batch_or_lot_evidence(monkeypatch: pytest.MonkeyPatch) -> None:
    fields = {
        "medicine_name": None,
        "strength": None,
        "batch_number": {"value": "Nmc737132,k", "evidence": "Nmc737132,k ORogd.Trade Mark"},
        "manufactured_on": None,
        "expiry": None,
        "package_size": None,
    }
    setup_fake_ollama(monkeypatch, fields)

    result = package_ai.structure_package_text("Nmc737132,k ORogd.Trade Mark")

    assert result["batch_number"] == {"value": None, "evidence": None}
    assert "no BATCH, B. NO, or LOT label" in result["warnings"][0]


def test_structure_package_text_accepts_b_no_batch_evidence(monkeypatch: pytest.MonkeyPatch) -> None:
    fields = {
        "medicine_name": None,
        "strength": None,
        "batch_number": {"value": "GROS3118", "evidence": "B.NO: GROS3118"},
        "manufactured_on": None,
        "expiry": None,
        "package_size": None,
    }
    setup_fake_ollama(monkeypatch, fields)

    result = package_ai.structure_package_text("B.NO: GROS3118")

    assert result["batch_number"] == {"value": "GROS3118", "evidence": "B.NO: GROS3118"}


def test_structure_package_text_rejects_empty_or_oversized_input() -> None:
    with pytest.raises(ValueError, match="must not be empty"):
        package_ai.structure_package_text(" \n ")
    with pytest.raises(ValueError, match="must not exceed"):
        package_ai.structure_package_text("x" * (package_ai.MAX_OCR_TEXT_LENGTH + 1))

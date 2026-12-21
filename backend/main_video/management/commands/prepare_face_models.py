"""Explicit one-time setup; normal application startup never downloads models."""
import hashlib
import re
from pathlib import Path

import requests
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Download and verify local OpenCV YuNet/SFace models and their licenses."

    def handle(self, *args, **options):
        destination = Path(__file__).resolve().parents[2] / "face_models"
        destination.mkdir(exist_ok=True)
        specs = (
            ("face_detection_yunet", "face_detection_yunet_2023mar.onnx"),
            ("face_recognition_sface", "face_recognition_sface_2021dec.onnx"),
        )
        for folder, filename in specs:
            source_path = f"models/{folder}/{filename}"
            pointer = requests.get(f"https://raw.githubusercontent.com/opencv/opencv_zoo/main/{source_path}", timeout=60)
            pointer.raise_for_status()
            match = re.search(r"oid sha256:([a-f0-9]{64})", pointer.text)
            if not match:
                raise CommandError(f"Model checksum not found: {filename}")
            expected = match[1]
            output = destination / filename
            if not output.exists() or hashlib.sha256(output.read_bytes()).hexdigest() != expected:
                temporary = output.with_suffix(".download")
                digest = hashlib.sha256()
                try:
                    with requests.get(f"https://media.githubusercontent.com/media/opencv/opencv_zoo/main/{source_path}", stream=True, timeout=(20, 45)) as response:
                        response.raise_for_status()
                        with temporary.open("wb") as stream:
                            for chunk in response.iter_content(64 * 1024):
                                digest.update(chunk)
                                stream.write(chunk)
                    if digest.hexdigest() != expected:
                        raise CommandError(f"Model checksum mismatch: {filename}")
                    temporary.replace(output)
                finally:
                    temporary.unlink(missing_ok=True)
            license_response = requests.get(f"https://raw.githubusercontent.com/opencv/opencv_zoo/main/models/{folder}/LICENSE", timeout=60)
            license_response.raise_for_status()
            (destination / f"{folder}.LICENSE").write_text(license_response.text, encoding="utf-8")
            self.stdout.write(f"Verified {filename}: {output.stat().st_size} bytes; SHA256 {expected}")

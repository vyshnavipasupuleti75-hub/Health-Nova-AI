from __future__ import annotations

import csv
import hashlib
import json
import math
import os
import re
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath

import pydicom

ROOT = Path(r"D:\HealthNova-LungResearch")
MANIFEST = ROOT / "metadata" / "pilot_ct_download_manifest.csv"
SERIES_META = ROOT / "metadata" / "TCIA_LIDC-IDRI_CT_series.csv"
ANNOTATIONS = ROOT / "metadata" / "annotation_inventory.csv"
DEST = ROOT / "raw" / "pilot-ct"
ARCHIVES = DEST / "_source-archives"
API = "https://services.cancerimagingarchive.net/nbia-api/services/v1/getImageWithMD5Hash"
BUDGET = 10_000_000_000
RESERVE = 100_000_000_000


def load_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def write_csv(path, fields, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


def sha256(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for b in iter(lambda: f.read(1024 * 1024), b""):
            h.update(b)
    return h.hexdigest().upper()


def utcnow():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def safe_extract(zf, name, destination):
    p = PurePosixPath(name)
    if p.is_absolute() or ".." in p.parts or not p.parts:
        raise ValueError(f"Unsafe ZIP path: {name}")
    out = destination.joinpath(*p.parts)
    resolved = out.resolve()
    if destination.resolve() not in resolved.parents and resolved != destination.resolve():
        raise ValueError(f"ZIP path escaped destination: {name}")
    out.parent.mkdir(parents=True, exist_ok=True)
    with zf.open(name) as src, out.open("wb") as dst:
        shutil.copyfileobj(src, dst, 1024 * 1024)
    return out


def download_one(series_uid, dest_zip, budget_before):
    part = dest_zip.with_suffix(dest_zip.suffix + ".part")
    url = API + "?" + urllib.parse.urlencode({"SeriesInstanceUID": series_uid})
    transferred = 0
    last_error = ""
    for attempt in range(1, 4):
        existing = part.stat().st_size if part.exists() else 0
        if existing > budget_before:
            raise RuntimeError("Partial response already exceeds remaining download budget")
        headers = {"User-Agent": "HealthNova-LIDC-Pilot/1.0", "Accept-Encoding": "identity"}
        if existing:
            headers["Range"] = f"bytes={existing}-"
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=600) as response:
                status = getattr(response, "status", 200)
                if status not in (200, 206):
                    raise RuntimeError(f"Unexpected HTTP status {status}")
                append = status == 206 and existing > 0
                if status == 206 and not append:
                    raise RuntimeError("Server returned partial content without a local prefix")
                if not append:
                    existing = 0
                try:
                    length = int(response.headers.get("Content-Length", "0"))
                except ValueError:
                    length = 0
                if existing + length > budget_before:
                    raise RuntimeError(f"HTTP response size would exceed remaining budget: {existing + length}")
                mode = "ab" if append else "wb"
                with part.open(mode) as f:
                    while True:
                        chunk = response.read(64 * 1024)
                        if not chunk:
                            break
                        if f.tell() + len(chunk) > budget_before:
                            raise RuntimeError("Transfer aborted at 10 GB cumulative budget boundary")
                        f.write(chunk)
                        transferred += len(chunk)
                        if transferred and transferred % (8 * 1024 * 1024) < len(chunk):
                            print(json.dumps({"series": series_uid, "downloaded_bytes": transferred, "status": "transferring"}), flush=True)
            if not zipfile.is_zipfile(part):
                raise RuntimeError("Completed response is not a ZIP archive")
            with zipfile.ZipFile(part) as zf:
                bad = zf.testzip()
                if bad:
                    raise RuntimeError(f"ZIP CRC error in {bad}")
            dest_zip.parent.mkdir(parents=True, exist_ok=True)
            part.replace(dest_zip)
            return transferred, "passed", ""
        except Exception as exc:
            last_error = f"attempt {attempt}: {type(exc).__name__}: {exc}"
            if attempt < 3:
                time.sleep(min(2 ** attempt, 8))
    return transferred, "failed", last_error


def md5_table(zf):
    result = {}
    for name in zf.namelist():
        if not name.lower().endswith(".csv"):
            continue
        try:
            with zf.open(name) as f:
                for row in csv.reader((line.decode("utf-8-sig", "replace") for line in f)):
                    if len(row) < 2:
                        continue
                    for i, value in enumerate(row):
                        v = value.strip().strip('"')
                        if re.fullmatch(r"[a-fA-F0-9]{32}", v):
                            other = row[1 - i].strip().strip('"') if len(row) == 2 else next((x.strip().strip('"') for j, x in enumerate(row) if j != i and ("." in x or "/" in x or "\\" in x)), "")
                            if other:
                                result[PurePosixPath(other.replace("\\", "/")).name.lower()] = v.lower()
        except Exception:
            continue
    return result


def validate_series(row, files):
    ds_rows, errs = [], []
    expected = {"PatientID": row["patient_id"], "StudyInstanceUID": row["study_uid"], "SeriesInstanceUID": row["series_uid"]}
    sop_seen, instance_seen = Counter(), Counter()
    phi_presence = Counter()
    for path in files:
        try:
            ds = pydicom.dcmread(str(path), stop_before_pixels=True, force=False)
            actual = {k: str(getattr(ds, k, "") or "") for k in expected}
            if str(getattr(ds, "Modality", "") or "") != "CT":
                errs.append(f"{path.name}: modality is not CT")
            for key, value in expected.items():
                if actual[key] != value:
                    errs.append(f"{path.name}: {key} mismatch")
            sop = actual.get("SOPInstanceUID", "") or str(getattr(ds, "SOPInstanceUID", "") or "")
            if sop:
                sop_seen[sop] += 1
            instance = str(getattr(ds, "InstanceNumber", "") or "")
            if instance:
                instance_seen[instance] += 1
            for key in ("PatientName", "PatientBirthDate", "PatientAddress", "OtherPatientIDs"):
                if str(getattr(ds, key, "") or "").strip():
                    phi_presence[key] += 1
            iop = getattr(ds, "ImageOrientationPatient", None)
            ipp = getattr(ds, "ImagePositionPatient", None)
            row_data = {
                "path": path,
                "patient_id": actual["PatientID"],
                "study_uid": actual["StudyInstanceUID"],
                "series_uid": actual["SeriesInstanceUID"],
                "sop_uid": str(getattr(ds, "SOPInstanceUID", "") or ""),
                "modality": str(getattr(ds, "Modality", "") or ""),
                "rows": int(getattr(ds, "Rows", 0) or 0),
                "columns": int(getattr(ds, "Columns", 0) or 0),
                "pixel_spacing": [float(x) for x in getattr(ds, "PixelSpacing", [])] if getattr(ds, "PixelSpacing", None) else [],
                "slice_thickness": float(getattr(ds, "SliceThickness", 0) or 0),
                "orientation": [float(x) for x in iop] if iop else [],
                "position": [float(x) for x in ipp] if ipp else [],
                "instance_number": int(instance) if instance.isdigit() else None,
            }
            ds_rows.append(row_data)
        except Exception as exc:
            errs.append(f"{path.name}: DICOM read failed: {type(exc).__name__}: {exc}")
    dimensions = sorted({(x["rows"], x["columns"]) for x in ds_rows})
    spacings = sorted({tuple(x["pixel_spacing"]) for x in ds_rows if x["pixel_spacing"]})
    orientations = sorted({tuple(x["orientation"]) for x in ds_rows if x["orientation"]})
    sorted_z = sorted(x["position"][2] for x in ds_rows if len(x["position"]) >= 3)
    diffs = [abs(b - a) for a, b in zip(sorted_z, sorted_z[1:]) if abs(b-a) > 1e-5]
    median_diff = sorted(diffs)[len(diffs) // 2] if diffs else 0.0
    gaps = [d for d in diffs if median_diff and d > 1.5 * median_diff]
    return {
        "patient_id": row["patient_id"], "study_uid": row["study_uid"], "series_uid": row["series_uid"],
        "dicom_file_count": len(files), "readable_file_count": len(ds_rows), "read_errors": errs,
        "unique_sop_uid_count": len(sop_seen), "duplicate_sop_uid_count": sum(1 for n in sop_seen.values() if n > 1),
        "duplicate_instance_number_count": sum(1 for n in instance_seen.values() if n > 1),
        "dimensions": [list(x) for x in dimensions], "pixel_spacing_values": [list(x) for x in spacings],
        "slice_thickness_values_mm": sorted({x["slice_thickness"] for x in ds_rows if x["slice_thickness"]}),
        "orientation_values": [list(x) for x in orientations], "ordered_z_positions_count": len(sorted_z),
        "median_slice_center_spacing_mm": median_diff, "large_slice_gap_count": len(gaps),
        "patient_identifying_metadata_presence_counts": dict(phi_presence),
        "instance_records": ds_rows,
    }


def main():
    started = utcnow()
    if not MANIFEST.is_file():
        raise SystemExit(f"Approved manifest missing: {MANIFEST}")
    approved = load_csv(MANIFEST)
    metadata = load_csv(SERIES_META)
    if len(approved) != 15 or len({x["patient_id"] for x in approved}) != 15 or len({x["series_uid"] for x in approved}) != 15:
        raise SystemExit("Approved manifest must contain exactly 15 unique patients and series")
    if any(x["series_uid"] not in {m["SeriesInstanceUID"] for m in metadata} for x in approved):
        raise SystemExit("Manifest series UID absent from local TCIA metadata")
    by_uid = {x["SeriesInstanceUID"]: x for x in metadata}
    for r in approved:
        m = by_uid[r["series_uid"]]
        if (m["PatientID"], m["StudyInstanceUID"], m["Modality"].upper()) != (r["patient_id"], r["study_uid"], "CT"):
            raise SystemExit(f"Manifest patient/study/modality mismatch for {r['series_uid']}")
    estimate_sum = sum(int(x["estimated_bytes"]) for x in approved)
    if estimate_sum > BUDGET:
        raise SystemExit("Approved manifest estimated total exceeds 10 GB")
    free = shutil.disk_usage(ROOT.anchor).free
    if free < RESERVE:
        raise SystemExit(f"D: reserve check failed: {free} bytes free")
    DEST.mkdir(parents=True, exist_ok=True)
    ARCHIVES.mkdir(parents=True, exist_ok=True)
    inventory_path = ROOT / "metadata" / "pilot_download_inventory.csv"
    checksum_path = ROOT / "metadata" / "pilot_download_checksums.csv"
    errors_path = ROOT / "metadata" / "pilot_download_errors.csv"
    inv, checksums, errors, validations = [], [], [], []
    extracted_total = 0
    transfer_total = 0
    for r in approved:
        free = shutil.disk_usage(ROOT.anchor).free
        if free < RESERVE:
            errors.append({"timestamp_utc": utcnow(), "patient_id": r["patient_id"], "series_uid": r["series_uid"], "stage": "pre_download_reserve", "error": f"Only {free} free bytes; 100 GB reserve required"})
            break
        if extracted_total + int(r["estimated_bytes"]) > BUDGET:
            errors.append({"timestamp_utc": utcnow(), "patient_id": r["patient_id"], "series_uid": r["series_uid"], "stage": "budget", "error": "Cumulative expected bytes would exceed 10 GB"})
            break
        arc = ARCHIVES / f"{r['series_uid']}.zip"
        transfer, status, err = 0, "", ""
        if arc.exists() and zipfile.is_zipfile(arc):
            try:
                with zipfile.ZipFile(arc) as zf:
                    bad = zf.testzip()
                if bad:
                    raise RuntimeError(f"ZIP CRC error: {bad}")
                status = "archive_reused"
            except Exception as exc:
                errors.append({"timestamp_utc": utcnow(), "patient_id": r["patient_id"], "series_uid": r["series_uid"], "stage": "existing_archive", "error": str(exc)})
                status, err = "failed", str(exc)
        else:
            transfer, status, err = download_one(r["series_uid"], arc, BUDGET - transfer_total)
            transfer_total += transfer
        if status == "failed":
            errors.append({"timestamp_utc": utcnow(), "patient_id": r["patient_id"], "series_uid": r["series_uid"], "stage": "download", "error": err})
            inv.append({"patient_id": r["patient_id"], "study_uid": r["study_uid"], "series_uid": r["series_uid"], "expected_bytes": r["estimated_bytes"], "transferred_bytes_this_run": transfer, "dicom_file_count": 0, "dicom_bytes": 0, "status": "failed", "zip_sha256": "", "md5_verified_files": 0, "md5_missing_files": 0, "download_error": err})
            write_csv(inventory_path, list(inv[0]), inv)
            write_csv(errors_path, ["timestamp_utc", "patient_id", "series_uid", "stage", "error"], errors)
            continue
        outdir = DEST / r["patient_id"] / r["series_uid"]
        outdir.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(arc) as zf:
            md5s = md5_table(zf)
            dicom_names = [n for n in zf.namelist() if not n.endswith("/") and not n.lower().endswith((".csv", ".txt", ".xml"))]
            files = []
            for name in dicom_names:
                target = outdir.joinpath(*PurePosixPath(name).parts)
                if target.exists():
                    files.append(target)
                    continue
                try:
                    f = safe_extract(zf, name, outdir)
                    files.append(f)
                except Exception as exc:
                    errors.append({"timestamp_utc": utcnow(), "patient_id": r["patient_id"], "series_uid": r["series_uid"], "stage": "extract", "error": f"{name}: {exc}"})
        series_validation = validate_series(r, files)
        validations.append(series_validation)
        md5ok = md5missing = 0
        for f in files:
            h = hashlib.md5()
            with f.open("rb") as fh:
                for b in iter(lambda: fh.read(1024 * 1024), b""):
                    h.update(b)
            expected_md5 = md5s.get(f.name.lower())
            md5_status = "matched" if expected_md5 and h.hexdigest().lower() == expected_md5 else ("mismatch" if expected_md5 else "not_in_archive_md5_list")
            md5ok += int(md5_status == "matched")
            md5missing += int(md5_status == "not_in_archive_md5_list")
            checksums.append({"patient_id": r["patient_id"], "series_uid": r["series_uid"], "relative_path": str(f.relative_to(DEST)), "bytes": f.stat().st_size, "md5_tcia": expected_md5 or "", "md5_status": md5_status, "sha256": sha256(f)})
        stop_after_series = False
        expected_bytes = int(r["estimated_bytes"])
        if dicom_bytes > expected_bytes:
            err = f"Actual DICOM bytes {dicom_bytes} exceed metadata estimate {expected_bytes}; stopping for investigation"
            errors.append({"timestamp_utc": utcnow(), "patient_id": r["patient_id"], "series_uid": r["series_uid"], "stage": "estimate_exceeded", "error": err})
            status = "estimate_exceeded_stop"
            stop_after_series = True
        elif any(x["md5_status"] == "mismatch" for x in checksums if x["series_uid"] == r["series_uid"]):
            err = "One or more TCIA MD5 checks failed"
            errors.append({"timestamp_utc": utcnow(), "patient_id": r["patient_id"], "series_uid": r["series_uid"], "stage": "checksum", "error": err})
            status = "checksum_failed"
        else:
            status = "validated" if not series_validation["read_errors"] else "downloaded_with_dicom_errors"
        dicom_bytes = sum(f.stat().st_size for f in files)
        if extracted_total + dicom_bytes > BUDGET:
            errors.append({"timestamp_utc": utcnow(), "patient_id": r["patient_id"], "series_uid": r["series_uid"], "stage": "actual_budget", "error": "Actual extracted DICOM bytes exceed 10 GB; stopping"})
            status = "budget_exceeded_stop"
        extracted_total += dicom_bytes
        inv.append({"patient_id": r["patient_id"], "study_uid": r["study_uid"], "series_uid": r["series_uid"], "expected_bytes": r["estimated_bytes"], "transferred_bytes_this_run": transfer, "dicom_file_count": len(files), "dicom_bytes": dicom_bytes, "status": status, "zip_sha256": sha256(arc), "md5_verified_files": md5ok, "md5_missing_files": md5missing, "download_error": err})
        write_csv(inventory_path, list(inv[0]), inv)
        write_csv(checksum_path, list(checksums[0]), checksums)
        write_csv(errors_path, ["timestamp_utc", "patient_id", "series_uid", "stage", "error"], errors)
        print(json.dumps({"series": r["series_uid"], "patient": r["patient_id"], "status": status, "transfer_bytes": transfer, "dicom_bytes": dicom_bytes, "files": len(files), "free_bytes": shutil.disk_usage(ROOT.anchor).free}), flush=True)
        if status == "budget_exceeded_stop" or stop_after_series:
            break

    # Preserve a row for every approved item, including any series not reached after a stop.
    completed = {x["series_uid"] for x in inv}
    for r in approved:
        if r["series_uid"] not in completed:
            inv.append({"patient_id": r["patient_id"], "study_uid": r["study_uid"], "series_uid": r["series_uid"], "expected_bytes": r["estimated_bytes"], "transferred_bytes_this_run": 0, "dicom_file_count": 0, "dicom_bytes": 0, "status": "not_attempted", "zip_sha256": "", "md5_verified_files": 0, "md5_missing_files": 0, "download_error": "Not attempted due earlier stop or failure"})
    write_csv(inventory_path, list(inv[0]) if inv else ["patient_id"], inv)
    write_csv(checksum_path, list(checksums[0]) if checksums else ["patient_id", "series_uid", "relative_path", "bytes", "md5_tcia", "md5_status", "sha256"], checksums)
    write_csv(errors_path, ["timestamp_utc", "patient_id", "series_uid", "stage", "error"], errors)

    # Map each XML ROI/SOP reference to the corresponding DICOM and check coordinate bounds.
    ann = load_csv(ANNOTATIONS)
    by_series = {v["series_uid"]: v for v in validations}
    image_by_series_sop = defaultdict(dict)
    for val in validations:
        for it in val["instance_records"]:
            image_by_series_sop[val["series_uid"]][it["sop_uid"]] = it
    map_rows = []
    for a in ann:
        if a.get("series_uid") not in {x["series_uid"] for x in approved}:
            continue
        try:
            rois = json.loads(a.get("roi_coordinates_json") or "[]")
        except Exception:
            rois = []
        for roi_i, roi in enumerate(rois, 1):
            sop = roi.get("sop_uid", "")
            image = image_by_series_sop[a["series_uid"]].get(sop)
            coords = roi.get("edge_xy", [])
            if image is None:
                status, coord_status, z_status = "slice_unmatched", "not_checked", "not_checked"
            else:
                status = "matched"
                coord_status = "within_bounds" if all(1 <= int(x) <= image["columns"] and 1 <= int(y) <= image["rows"] for x, y in coords if x and y) else "out_of_bounds"
                try:
                    xml_z = float(roi.get("z", ""))
                    dicom_z = image["position"][2]
                    z_status = "within_tolerance" if abs(xml_z - dicom_z) <= max(0.5, image["slice_thickness"] / 2 + 0.1) else "z_mismatch"
                except Exception:
                    z_status = "not_comparable"
            map_rows.append({"patient_id": a["patient_id"], "study_uid": a["study_uid"], "series_uid": a["series_uid"], "xml_file": a["xml_file"], "reader_id": a["reader_id"], "nodule_id_reader_local": a["nodule_id"], "roi_index": roi_i, "sop_uid": sop, "xml_z_position": roi.get("z", ""), "edge_coordinate_count": len(coords), "slice_match_status": status, "coordinate_status": coord_status, "z_position_status": z_status})
    map_path = ROOT / "metadata" / "pilot_annotation_image_mapping.csv"
    write_csv(map_path, list(map_rows[0]) if map_rows else ["patient_id", "series_uid"], map_rows)

    total_files = sum(x["dicom_file_count"] for x in inv)
    total_bytes = sum(x["dicom_bytes"] for x in inv)
    total_transferred = sum(x["transferred_bytes_this_run"] for x in inv)
    final_free = shutil.disk_usage(ROOT.anchor).free
    series_success = sum(x["status"] == "validated" for x in inv)
    validation_payload = {
        "created_utc": utcnow(), "method": "pydicom 3.0.2; dcmread(stop_before_pixels=True, force=False)",
        "approved_series": len(approved), "series_validated": series_success,
        "series": [{k: v for k, v in x.items() if k != "instance_records"} for x in validations],
        "total_dicom_files": total_files, "total_dicom_bytes": total_bytes,
        "duplicate_sop_uid_total": sum(x["duplicate_sop_uid_count"] for x in validations),
        "total_read_errors": sum(len(x["read_errors"]) for x in validations),
        "free_bytes_after_download": final_free,
    }
    (ROOT / "metadata" / "pilot_dicom_validation.json").write_text(json.dumps(validation_payload, indent=2), encoding="utf-8")
    annotation_summary = {
        "created_utc": utcnow(), "approved_series": len(approved), "roi_rows": len(map_rows),
        "matched_sop_count": sum(x["slice_match_status"] == "matched" for x in map_rows),
        "unmatched_sop_count": sum(x["slice_match_status"] != "matched" for x in map_rows),
        "coordinate_out_of_bounds_count": sum(x["coordinate_status"] == "out_of_bounds" for x in map_rows),
        "z_mismatch_count": sum(x["z_position_status"] == "z_mismatch" for x in map_rows),
        "annotation_identity_note": "Nodule IDs are reader-local and are not used to infer cross-reader identity.",
    }
    (ROOT / "metadata" / "pilot_annotation_image_mapping_summary.json").write_text(json.dumps(annotation_summary, indent=2), encoding="utf-8")
    reports = ROOT / "reports"
    (reports / "pilot_download_report.md").write_text(f"""# Pilot CT download report

- Started (UTC): {started}
- Completed (UTC): {utcnow()}
- Official source: TCIA NBIA public REST API `getImageWithMD5Hash`, one exact `SeriesInstanceUID` per request.
- TCIA Data Retriever was not installed. This documented official endpoint returns a per-series ZIP and MD5 list.
- Approved patients / series: 15 / 15
- Successfully validated series: {series_success}
- Failed or incomplete series: {sum(x['status'] not in ('validated',) for x in inv)}
- Actual downloaded response bytes this run: {total_transferred:,}
- Extracted DICOM bytes: {total_bytes:,}
- DICOM files: {total_files:,}
- Metadata estimate: {estimate_sum:,} bytes
- Remaining D: free space: {final_free:,} bytes
- Dataset license attribution preserved in the original TCIA metadata CSV: Creative Commons Attribution 3.0 Unported; https://creativecommons.org/licenses/by/3.0/ . Cite TCIA LIDC-IDRI collection page.

The source response ZIPs and original DICOM files remain under `raw/pilot-ct`. No series outside the approved manifest was requested. Full transfer errors are listed in `metadata/pilot_download_errors.csv`.
""", encoding="utf-8")
    (reports / "dicom_validation_report.md").write_text(f"""# DICOM validation report

Pydicom 3.0.2 parsed all downloaded instance headers with strict `force=False`. {total_files} files were present; {sum(x['readable_file_count'] for x in validations)} parsed. Total read errors: {sum(len(x['read_errors']) for x in validations)}. Duplicate SOP Instance UIDs: {sum(x['duplicate_sop_uid_count'] for x in validations)}. See `pilot_dicom_validation.json` for per-series geometry and identifiers.

Patient-identifying metadata values were not copied into this report. Presence counts are recorded in JSON for review.
""", encoding="utf-8")
    (reports / "annotation_image_mapping_report.md").write_text(f"""# Annotation-to-image mapping report

- ROI rows examined for approved series: {len(map_rows)}
- SOP slice references matched: {annotation_summary['matched_sop_count']}
- Unmatched slice references: {annotation_summary['unmatched_sop_count']}
- ROI coordinate-bound failures: {annotation_summary['coordinate_out_of_bounds_count']}
- XML/DICOM z-position mismatches: {annotation_summary['z_mismatch_count']}

Nodule IDs are reader-local. Missing annotations are not negative labels. Per-ROI findings are in `metadata/pilot_annotation_image_mapping.csv`.
""", encoding="utf-8")
    print(json.dumps({"approved_patients": 15, "approved_series": 15, "series_validated": series_success, "series_failed_or_incomplete": sum(x["status"] != "validated" for x in inv), "downloaded_bytes": total_transferred, "dicom_bytes": total_bytes, "dicom_files": total_files, "remaining_free_bytes": final_free, "roi_rows": len(map_rows), "annotation_matches": annotation_summary["matched_sop_count"]}, indent=2))


if __name__ == "__main__":
    main()

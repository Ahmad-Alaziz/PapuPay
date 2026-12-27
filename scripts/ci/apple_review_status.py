"""Read PapuPay iOS reviews, builds and the Sweeto App Clip mapping. No uploads or edits."""

import os
import re
from pathlib import Path

from app_store_connect import APP, AppleError, request

TABLE = "https://papupay.com/go/sweeto/table"


def read(path, **params):
    try:
        response = request("GET", path, {"limit": 200, **params})
    except AppleError as error:
        # Keep provider error bodies out of Actions logs.
        raise SystemExit(f"Apple returned HTTP {error.status} for {path}") from None
    if response.get("links", {}).get("next"):
        raise ValueError(f"Incomplete App Store Connect results for {path}")
    return response


def field(value):
    # Only emit dates, versions and enum values in public logs and GitHub summaries.
    return (
        value if isinstance(value, str) and re.fullmatch(r"[a-zA-Z0-9._:+-]+", value) else "unknown"
    )


def related(row, name):
    return row.get("relationships", {}).get(name, {}).get("data") or {}


def review_status():
    reviews = read(
        f"/apps/{APP}/reviewSubmissions",
        **{
            "filter[platform]": "IOS",
            "include": "appStoreVersionForReview",
            "fields[reviewSubmissions]": "state,submittedDate,appStoreVersionForReview",
            "fields[appStoreVersions]": "versionString",
        },
    )
    versions = read(
        f"/apps/{APP}/appStoreVersions",
        **{
            "filter[platform]": "IOS",
            "include": "build,appClipDefaultExperience",
            "fields[appStoreVersions]": (
                "versionString,appVersionState,appStoreState,releaseType,build,appClipDefaultExperience"
            ),
            "fields[builds]": "version",
        },
    )
    builds = {
        row["id"]: row["attributes"]["version"]
        for row in versions.get("included", [])
        if row["type"] == "builds"
    }
    by_id = {row["id"]: row for row in versions["data"]}
    submissions = sorted(
        (row for row in reviews["data"] if row["attributes"].get("submittedDate")),
        key=lambda row: row["attributes"]["submittedDate"],
        reverse=True,
    )
    yield "## PapuPay iOS · recent submissions\n"
    if not submissions:
        yield "No dated iOS submissions found."
    for row in submissions[:5]:
        attrs = row["attributes"]
        version = by_id.get(related(row, "appStoreVersionForReview").get("id"))
        yield f"- {field(attrs['submittedDate'])} · review `{field(attrs.get('state'))}`"
        if not version:
            yield "  - No iOS version linked to this review."
            continue
        info = version["attributes"]
        build = builds.get(related(version, "build").get("id"))
        state = info.get("appVersionState") or info.get("appStoreState")
        clip = "linked" if related(version, "appClipDefaultExperience") else "none reported"
        yield (
            f"  - iOS {field(info.get('versionString'))} ({field(build)}) · `{field(state)}`"
            f" · release `{field(info.get('releaseType'))}` · default App Clip {clip}"
        )


def clip_status():
    yield f"\n## Advanced App Clip experiences for [Sweeto]({TABLE})\n"
    matched = False
    for clip in read(f"/apps/{APP}/appClips", **{"fields[appClips]": "bundleId"})["data"]:
        if clip["attributes"]["bundleId"] != "com.papupay.app.Clip":
            continue
        experiences = read(
            f"/appClips/{clip['id']}/appClipAdvancedExperiences",
            **{"fields[appClipAdvancedExperiences]": "link,status"},
        )
        for row in experiences["data"]:
            attrs = row["attributes"]
            url = attrs.get("link")
            if url and (url == TABLE or TABLE.startswith(url.rstrip("/") + "/")):
                kind = "Exact URL" if url == TABLE else "Possible prefix"
                yield f"- {kind} · `{field(attrs.get('status'))}`"
                matched = True
    if not matched:
        yield "No matching advanced experience reported."
    yield "\nCheck the printed link on an iPhone and confirm EU trader verification separately."


if __name__ == "__main__":
    for status in (review_status, clip_status):
        summary = "\n".join(status()) + "\n"
        print(summary, flush=True)
        if os.environ.get("GITHUB_STEP_SUMMARY"):
            with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as output:
                output.write(summary)

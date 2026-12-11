"""Warm a public inventory from an operator machine with direct Steam access.

Set INVENTORY_SNAPSHOT_KEY and run python3 scripts/refresh-public-inventory.py STEAMID64.
Only complete, anonymous responses from Steam are eligible for the shared cache.
"""
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def main():
    key = os.environ.get("INVENTORY_SNAPSHOT_KEY")
    if len(sys.argv) != 2 or not re.fullmatch(r"7656119\d{10}", sys.argv[1]) or not key:
        raise SystemExit("Set INVENTORY_SNAPSHOT_KEY and supply a SteamID64.")
    steam_id = sys.argv[1]
    client = build_opener(NoRedirect)
    checked_at = datetime.now(timezone.utc).isoformat()
    query = {"l": "english", "count": "2000"}
    pages = []
    limit = 12 * 1024 * 1024
    for _ in range(5):
        url = f"https://steamcommunity.com/inventory/{steam_id}/730/2?{urlencode(query)}"
        with client.open(url, timeout=15) as response:
            page = json.loads(response.read(limit + 1))
        if page.get("success") != 1 or not page.get("assets") or not page.get("descriptions"):
            raise SystemExit("Steam returned no readable inventory.")
        pages.append(page)
        if not page.get("more_items"):
            break
        cursor = str(page.get("last_assetid", ""))
        if not cursor.isdigit() or cursor == query.get("start_assetid"):
            raise SystemExit("Incomplete Steam pagination.")
        query["start_assetid"] = cursor
        time.sleep(1)
    else:
        raise SystemExit("Inventory exceeds the snapshot page limit.")
    assets = [asset["assetid"] for page in pages for asset in page["assets"]]
    if len(set(assets)) != len(assets) or len(assets) != pages[0].get("total_inventory_count"):
        raise SystemExit("Inventory changed during the read.")
    payload = json.dumps(pages, separators=(",", ":")).encode()
    if len(payload) > limit:
        raise SystemExit("Inventory exceeds the snapshot size limit.")
    request = Request("https://cs2police.com/api/internal/inventory-snapshot", data=payload,
                      headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json",
                               "X-SteamID": steam_id, "X-Checked-At": checked_at})
    with client.open(request, timeout=30) as response:
        print(response.read().decode())


if __name__ == "__main__":
    main()

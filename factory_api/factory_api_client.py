#!/usr/bin/env python3
"""
factory_api_client.py - ทดสอบและดึงข้อมูลจาก factory_api

ใช้ได้ทั้งบนเครื่องตัวเอง (local) และผ่าน Tailscale โดยเปลี่ยนแค่ที่อยู่ (--url)
ใช้เฉพาะไลบรารีมาตรฐานของ Python (ไม่ต้อง pip install อะไร) ต้องการ Python 3.8 ขึ้นไป

ตัวอย่าง
  python factory_api_client.py                                  # ตรวจระบบ + ดึงรายการเครื่อง (local)
  python factory_api_client.py --url 100.101.102.103            # ผ่าน Tailscale IP (ใส่พอร์ต 3000 ให้อัตโนมัติ)
  python factory_api_client.py --url https://pi.tailnet.ts.net  # ผ่าน tailscale serve (HTTPS)
  python factory_api_client.py list --status running
  python factory_api_client.py get 1
  python factory_api_client.py create --name CNC-03 --location "Line A" --status running
  python factory_api_client.py update 3 --status stopped

ที่อยู่ API และ key ตั้งได้ 3 ทาง (เรียงตามความสำคัญ)
  1) ตัวเลือก --url / --key
  2) ตัวแปรสภาพแวดล้อม FACTORY_API_URL / FACTORY_API_KEY   (แนะนำสำหรับ key)
  3) ไม่ได้ตั้ง: URL ใช้ http://127.0.0.1:3000 และถามให้พิมพ์ key (พิมพ์แล้วไม่แสดงบนจอ)

ห้ามเขียน key ลงในไฟล์นี้หรือเอาเข้า git
"""

import argparse
import getpass
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from collections import namedtuple

DEFAULT_URL = "http://127.0.0.1:3000"
DEFAULT_PORT = 3000

Response = namedtuple("Response", ["status", "data"])


def normalize_url(raw: str) -> str:
    """รับ '100.64.0.5', '100.64.0.5:3000', 'http://...' หรือ 'https://...' แล้วจัดให้เป็น URL เต็ม"""
    raw = raw.strip().rstrip("/")
    if "://" not in raw:
        raw = "http://" + raw
    parsed = urllib.parse.urlparse(raw)
    if parsed.scheme == "http" and parsed.port is None:
        raw = f"{raw}:{DEFAULT_PORT}"
    return raw


class FactoryApi:
    """ตัวเรียก API (คืนค่า Response(status, data) เสมอ แม้ได้ 4xx/5xx เพื่อให้ตรวจ status ได้)"""

    def __init__(self, base_url: str, api_key: str = None, timeout: float = 10):
        self.base_url = normalize_url(base_url)
        self.api_key = api_key
        self.timeout = timeout

    def _request(self, method, path, body=None, use_key=True, key_override=None):
        url = self.base_url + path
        headers = {"Accept": "application/json"}
        key = key_override if key_override is not None else (self.api_key if use_key else None)
        if key:
            headers["Authorization"] = f"Bearer {key}"
        payload = None
        if body is not None:
            payload = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"

        req = urllib.request.Request(url, data=payload, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return Response(resp.status, self._parse(resp.read()))
        except urllib.error.HTTPError as e:  # 4xx / 5xx ยังถือว่าได้คำตอบจากเซิร์ฟเวอร์
            return Response(e.code, self._parse(e.read()))
        except urllib.error.URLError as e:
            raise ConnectionError(
                f"ต่อ {self.base_url} ไม่ได้: {e.reason}\n"
                "  - API เปิดอยู่ไหม (npm start / systemctl status factory-api)\n"
                "  - ที่อยู่ถูกไหม ถ้าใช้ Tailscale ตรวจว่าเปิดแอปและเห็น Pi ใน 'tailscale status'"
            ) from e

    @staticmethod
    def _parse(raw: bytes):
        text = raw.decode("utf-8", errors="replace")
        try:
            return json.loads(text)
        except ValueError:
            return text

    # ---- endpoints ----
    def health(self):
        return self._request("GET", "/health", use_key=False)

    def ready(self):
        return self._request("GET", "/health/ready", use_key=False)

    def list_machines(self, limit=50, offset=0, status=None, key=None):
        query = {"limit": limit, "offset": offset}
        if status:
            query["status"] = status
        return self._request("GET", "/api/v1/machines?" + urllib.parse.urlencode(query), key_override=key)

    def get_machine(self, machine_id):
        return self._request("GET", f"/api/v1/machines/{int(machine_id)}")

    def create_machine(self, name, location=None, status="stopped"):
        body = {"name": name, "status": status}
        if location is not None:
            body["location"] = location
        return self._request("POST", "/api/v1/machines", body)

    def update_machine(self, machine_id, **fields):
        return self._request("PATCH", f"/api/v1/machines/{int(machine_id)}", fields)


# ---------------------------------------------------------------- แสดงผล
def show_json(resp: Response):
    print(f"HTTP {resp.status}")
    print(json.dumps(resp.data, ensure_ascii=False, indent=2) if not isinstance(resp.data, str) else resp.data)


def show_table(machines):
    if not machines:
        print("  (ไม่มีข้อมูล)")
        return
    cols = ["id", "name", "location", "status", "updated_at"]
    rows = [[str(m.get(c) if m.get(c) is not None else "-") for c in cols] for m in machines]
    widths = [max(len(c), *(len(r[i]) for r in rows)) for i, c in enumerate(cols)]
    line = "  " + "  ".join(c.ljust(w) for c, w in zip(cols, widths))
    print(line)
    print("  " + "  ".join("-" * w for w in widths))
    for r in rows:
        print("  " + "  ".join(v.ljust(w) for v, w in zip(r, widths)))


def mark(ok: bool) -> str:
    return "ผ่าน" if ok else "ไม่ผ่าน"


# ---------------------------------------------------------------- คำสั่ง
def cmd_check(api: FactoryApi, args) -> int:
    """ตรวจว่าระบบทำงาน แล้วดึงรายการเครื่องจักรด้วย key"""
    failed = 0
    print(f"API: {api.base_url}\n")

    r = api.health()
    ok = r.status == 200
    failed += not ok
    print(f"[{mark(ok)}] GET /health                  -> {r.status}")

    r = api.ready()
    ok = r.status == 200
    failed += not ok
    print(f"[{mark(ok)}] GET /health/ready            -> {r.status}  (ต่อฐานข้อมูลได้)")

    # ไม่ส่ง key ต้องถูกปฏิเสธ (หมายเหตุ: จะถูกนับเป็น auth_fail 1 ครั้งใน audit log)
    r = api.list_machines(key="")
    ok = r.status == 401
    failed += not ok
    print(f"[{mark(ok)}] GET /api/v1/machines (ไม่มี key) -> {r.status}  (ควรเป็น 401)")

    r = api.list_machines()
    ok = r.status == 200
    failed += not ok
    print(f"[{mark(ok)}] GET /api/v1/machines (มี key)    -> {r.status}")
    if ok:
        machines = r.data.get("data", [])
        print(f"\nพบเครื่องจักร {len(machines)} รายการ:")
        show_table(machines)
    elif r.status == 401:
        print("  key ไม่ถูกต้อง/หมดอายุ/ถูกยกเลิก ดูเหตุผลใน audit_logs ของฐานข้อมูล")
    elif r.status == 429:
        print("  ถูกจำกัดเพราะส่ง key ผิดซ้ำ รอ 15 นาทีหรือ restart API")

    print("\nสรุป:", "ทุกข้อผ่าน" if failed == 0 else f"ไม่ผ่าน {failed} ข้อ")
    return 1 if failed else 0


def cmd_list(api, args) -> int:
    r = api.list_machines(limit=args.limit, offset=args.offset, status=args.status)
    if r.status != 200:
        show_json(r)
        return 1
    show_table(r.data.get("data", []))
    return 0


def cmd_get(api, args) -> int:
    r = api.get_machine(args.id)
    show_json(r)
    return 0 if r.status == 200 else 1


def cmd_create(api, args) -> int:
    r = api.create_machine(args.name, args.location, args.status)
    show_json(r)
    return 0 if r.status == 201 else 1


def cmd_update(api, args) -> int:
    fields = {k: v for k, v in (("name", args.name), ("location", args.location), ("status", args.status)) if v is not None}
    if not fields:
        print("ต้องระบุอย่างน้อย 1 อย่าง: --name, --location หรือ --status")
        return 2
    r = api.update_machine(args.id, **fields)
    show_json(r)
    return 0 if r.status == 200 else 1


def build_parser():
    p = argparse.ArgumentParser(description="ทดสอบและดึงข้อมูลจาก factory_api (local หรือ Tailscale)")
    p.add_argument("--url", default=os.environ.get("FACTORY_API_URL", DEFAULT_URL),
                   help=f"ที่อยู่ API (ค่าเริ่มต้น {DEFAULT_URL}) ใส่แค่ IP ก็ได้ เช่น 100.101.102.103")
    p.add_argument("--key", default=os.environ.get("FACTORY_API_KEY"),
                   help="API key (แนะนำให้ตั้งผ่าน FACTORY_API_KEY แทน เพื่อไม่ให้ค้างใน history)")
    p.add_argument("--timeout", type=float, default=10, help="วินาทีรอคำตอบ (ค่าเริ่มต้น 10)")

    sub = p.add_subparsers(dest="command")
    sub.add_parser("check", help="ตรวจระบบและดึงรายการเครื่อง (ค่าเริ่มต้นถ้าไม่ระบุคำสั่ง)")

    sp = sub.add_parser("list", help="แสดงรายการเครื่องจักร")
    sp.add_argument("--limit", type=int, default=50)
    sp.add_argument("--offset", type=int, default=0)
    sp.add_argument("--status", choices=["running", "stopped", "maintenance", "error"])

    sp = sub.add_parser("get", help="ดูเครื่องจักรตาม id")
    sp.add_argument("id", type=int)

    sp = sub.add_parser("create", help="สร้างเครื่องจักร (ต้องใช้ key ที่มีสิทธิ์ machines:write)")
    sp.add_argument("--name", required=True)
    sp.add_argument("--location")
    sp.add_argument("--status", default="stopped", choices=["running", "stopped", "maintenance", "error"])

    sp = sub.add_parser("update", help="แก้ข้อมูลเครื่องจักร (ต้องใช้ key ที่มีสิทธิ์ machines:write)")
    sp.add_argument("id", type=int)
    sp.add_argument("--name")
    sp.add_argument("--location")
    sp.add_argument("--status", choices=["running", "stopped", "maintenance", "error"])
    return p


COMMANDS = {"check": cmd_check, "list": cmd_list, "get": cmd_get, "create": cmd_create, "update": cmd_update}


def main() -> int:
    # ให้แสดงภาษาไทยได้บนคอนโซล Windows
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

    args = build_parser().parse_args()
    command = args.command or "check"

    key = args.key
    if not key:
        key = getpass.getpass("API key (พิมพ์แล้วไม่แสดงบนจอ): ").strip()
    key = (key or "").strip()
    # รูปแบบ key: fk_<ro|rw|admin>_<hex 64 ตัว> ตรวจก่อนส่ง เพราะอักขระแปลกปลอมใน header ทำให้เซิร์ฟเวอร์ตอบ 400
    if not re.fullmatch(r"fk_[a-z]+_[0-9a-f]{64}", key):
        print("key ไม่อยู่ในรูปแบบที่ถูกต้อง (ควรเป็น fk_ro_... / fk_rw_... ตามด้วยตัวอักษร 64 ตัว)")
        print(f"ความยาวที่ได้รับ: {len(key)} ตัวอักษร (key ปกติยาว 70 สำหรับ ro/rw)")
        print("ถ้าวางไม่ติดในช่องที่ซ่อนตัวอักษร ให้ตั้งตัวแปรแทน:")
        print('  PowerShell:  $env:FACTORY_API_KEY = "fk_ro_..."')
        print('  Linux:       export FACTORY_API_KEY="fk_ro_..."')
        return 2

    api = FactoryApi(args.url, key, args.timeout)
    try:
        return COMMANDS[command](api, args)
    except ConnectionError as e:
        print(e)
        return 3


if __name__ == "__main__":
    sys.exit(main())

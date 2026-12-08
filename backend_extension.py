"""DawnDesk optional backend extension. Read-only inventory tooltip extraction."""
import re, tempfile, subprocess, time, sys
from pathlib import Path

VERSION = "0.8"
PATH = re.compile(r"^\s*(inventory-sacks|transfer-stashes|stash-sacks)/(\d+)/inventory-items/(\d+)\s*$")
LOC = {"inventory-sacks":"Inventory bag","transfer-stashes":"Shared stash tab","stash-sacks":"Personal stash tab"}
def parse_details(raw):
    found={}; key=None; lines=[]
    def finish():
        if key is not None and lines:
            text="\n".join(lines).strip()
            if text and "No matches found" not in text and re.search(r"(?im)(Required Player Level|Bonus to All Pets|Damage|Resistance|Armor|Armour|to Summon|to Raise Skeletons|Granted Skills)",text):
                found[key]=text
    for line in raw.splitlines():
        m=PATH.fullmatch(line)
        if m:
            finish(); key=(LOC[m[1]]+" "+str(int(m[2])+1),int(m[3])); lines=[]
        elif line.startswith("Character:") or line.strip()==">":
            finish(); key=None; lines=[]
        elif key is not None:
            lines.append(line)
    finish()
    return found

def requests(items):
    result=[]
    for item in items:
        p=item.get("fields",{}).get("basename","").lower()
        if not any(x in p for x in ("/gearhead/","/geartorso/","/gearlegs/","/gearfeet/","/gearhands/","/gearshoulders/","/gearaccessories/","/gearweapons/","/gearrelic/")):continue
        for key,label in LOC.items():
            m=re.fullmatch(re.escape(label)+r" (\d+)",item["location"])
            if m:
                result.append(f"show {key}/{int(m[1])-1}/inventory-items/{int(item['index'])}")
                break
    return result

def install(app):
    original=app.run_export
    def run(c):
        save=Path(c["save"]); tool=Path(c["tool"])
        def sig():
            files=[save]+sorted(save.parent.parent.parent.glob("transfer.*"))
            return [(str(f),f.stat().st_mtime_ns,f.stat().st_size) for f in files if f.is_file()]
        before=sig()
        data,items,raw=original(c)
        commands=requests(items)
        if not commands:return data,items,raw
        try:
            if before!=sig():raise RuntimeError("Save changed during inventory extraction; retry on next sync.")
            with tempfile.TemporaryDirectory(prefix="DawnDesk-detail-") as d:
                p=Path(d)/"commands.txt"
                p.write_text(f'load "{save.as_posix()}"\n'+"\n".join(commands)+"\nexit\n",encoding="utf-8")
                r=subprocess.run([app.java_path(),"-Xms128m","-Djna.nosys=true","-jar",str(tool/"gd-edit-standalone.jar"),"-b",str(p)],cwd=tool,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=240,encoding="utf-8",errors="replace")
                detail=app.clean(r.stdout)
            (app.ROOT/"last-details.txt").write_text(detail,encoding="utf-8")
            if before!=sig():raise RuntimeError("Save changed during tooltip extraction; retry on next sync.")
            parsed=parse_details(detail)
            for item in items:
                t=parsed.get((item["location"],item["index"]))
                # Require the item name to be present to avoid mismatched records.
                if t and item["name"].casefold() in t.casefold():
                    item["tooltip"]=t
            data["detailStatus"]={"requested":len(commands),"matched":sum(bool(i.get("tooltip")) for i in items),"note":"Unmatched items are not scored."}
        except Exception as exc:
            data["detailStatus"]={"requested":len(commands),"matched":0,"note":str(exc)}
        return data,items,raw
    app.run_export=run


def live_update_handler(app):
    import threading, update_ui
    from urllib.parse import urlparse
    update_lock = threading.Lock()
    class LiveHandler(app.Handler):
        def do_POST(self):
            if urlparse(self.path).path != "/api/update-ui":
                return super().do_POST()
            if (self.headers.get("Host") not in ("127.0.0.1:8765","localhost:8765")
                or self.headers.get("Origin") not in ("http://127.0.0.1:8765","http://localhost:8765")
                or self.headers.get("Content-Type") != "application/json"):
                return self.send_error(403)
            if self.headers.get("Content-Length") != "2" or self.rfile.read(2) != b"{}":
                return self.send_error(400)
            if not update_lock.acquire(blocking=False):
                return self.send({"ok":False,"message":"An update is already running."})
            try:
                target=app.ROOT/"index.html"
                before=target.read_bytes()
                update_ui.update()
                changed=before!=target.read_bytes()
                return self.send({"ok":True,"changed":changed,"message":"Interface updated." if changed else "Interface is already up to date."})
            except Exception:
                return self.send({"ok":False,"message":"Update failed. Your existing interface has been retained. Check your connection and try again."})
            finally:
                update_lock.release()
    return LiveHandler

def main():
    import app
    install(app)
    server=app.ThreadingHTTPServer(("127.0.0.1",8765),live_update_handler(app))
    app.threading.Thread(target=app.worker,daemon=True).start()
    app.webbrowser.open("http://127.0.0.1:8765")
    print("DawnDesk backend "+VERSION+" running. Ctrl+C to stop.")
    server.serve_forever()

if __name__=="__main__":
    if "--self-test" in sys.argv:
        sample="inventory-sacks/0/inventory-items/3\nTest Ring\n  +10% Damage\nCharacter: Haai\n"
        assert ("Inventory bag 1",3) in parse_details(sample)
        assert requests([{"fields":{"basename":"records/items/gearaccessories/rings/a.dbr"},"location":"Inventory bag 1","index":3}])==["show inventory-sacks/0/inventory-items/3"]
        print("Backend self-test passed")
    else:main()

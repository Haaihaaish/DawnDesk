"""DawnDesk optional backend extension. Read-only inventory tooltip extraction."""
import re, tempfile, subprocess, time, sys
from pathlib import Path

VERSION = "0.16"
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


def parse_weapons(raw):
    flag=re.search(r"(?m)^\s*use-alt-weaponset\s*:\s*(true|false)\s*$",raw)
    result={"activeSet":int(flag.group(1)=="true") if flag else None,"items":[]}
    for m in re.finditer(r"(?m)^weapon-sets/([01])/items/([01])\s*\n([^\r\n]+)\n([\s\S]*?)(?=^Character:|\Z)",raw):
        name=m.group(3).strip()
        if "not a valid item" in name or "isn't a valid item" in name:continue
        body=m.group(4)
        marker=re.search(r"(?m)^"+re.escape(name)+r"\s*$",body)
        if not marker:continue
        tip=body[marker.end():].strip("\r\n")
        if not re.search(r"Required Player Level|Item Level",tip):continue
        fields=dict(re.findall(r"(?m)^\s*(basename|seed|prefix-name|suffix-name|relic-name|relic-seed|augment-name|augment-seed|transmute-name)\s*:\s*([^\r\n]+)",body[:marker.start()]))
        base=fields.get("basename","").strip()
        record=re.search(r"(?m)^"+re.escape(base)+r"\s*\n([\s\S]*?)(?=^records/|^"+re.escape(name)+r"$|\Z)",body)
        bitmap=re.search(r"(?m)^\s*bitmap:\s*([^\r\n]+)",record.group(1)) if record else None
        result["items"].append({"set":int(m.group(1)),"hand":int(m.group(2)),"name":name,"tooltip":tip,"fields":fields,"bitmap":bitmap.group(1).strip() if bitmap else None})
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
        commands=['show']+[f'show weapon-sets/{a}/items/{b}' for a in range(2) for b in range(2)]+requests(items)
        try:
            if before!=sig():raise RuntimeError("Save changed during inventory extraction; retry on next sync.")
            with tempfile.TemporaryDirectory(prefix="DawnDesk-detail-") as d:
                p=Path(d)/"commands.txt"
                p.write_text(f'load "{save.as_posix()}"\n'+"\n".join(commands)+"\nexit\n",encoding="utf-8")
                r=subprocess.run([app.java_path(),"-Xms128m","-Djna.nosys=true","-jar",str(tool/"gd-edit-standalone.jar"),"-b",str(p)],cwd=tool,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=240,encoding="utf-8",errors="replace")
                detail=app.clean(r.stdout)
            (app.ROOT/"last-details.txt").write_text(detail,encoding="utf-8")
            if before!=sig():raise RuntimeError("Save changed during tooltip extraction; retry on next sync.")
            data['weaponSets']=parse_weapons(detail)
            parsed=parse_details(detail)
            for item in items:
                t=parsed.get((item["location"],item["index"]))
                # Require the item name to be present to avoid mismatched records.
                if t and item["name"].casefold() in t.casefold():
                    item["tooltip"]=t
                    marker=re.search(r"(?m)^"+re.escape(item["name"])+r"\s*$",t)
                    if marker:
                        tail=t[marker.end():].strip("\r\n")
                        if re.search(r"Required Player Level|Item Level",tail):item["rolledTooltip"]=tail
            data["detailStatus"]={"requested":len(commands),"matched":sum(bool(i.get("tooltip")) for i in items),"note":"Unmatched items are not scored."}
        except Exception as exc:
            data["detailStatus"]={"requested":len(commands),"matched":0,"note":str(exc)}
        return data,items,raw
    app.run_export=run



def character_sheet(app, c, data):
    """Generate the native gd-edit report on demand; never write game saves."""
    import base64
    tool=Path(c["tool"])
    save=Path(c["save"])
    with tempfile.TemporaryDirectory(prefix="DawnDesk-sheet-") as d:
        root=Path(d)
        report=root/"character.html"
        batch=root/"commands.txt"
        batch.write_text(f'load "{save.as_posix()}"\ndiag\nwrite character-sheet "{report.as_posix()}"\nexit\n',encoding="utf-8")
        before=save.stat().st_mtime_ns
        result=subprocess.run([app.java_path(),"-Xms128m","-Djna.nosys=true","-jar",str(tool/"gd-edit-standalone.jar"),"-b",str(batch)],cwd=tool,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=240,encoding="utf-8",errors="replace")
        log=app.clean(result.stdout)
        (app.ROOT/"sheet-diagnostic.txt").write_text(log,encoding="utf-8")
        if save.stat().st_mtime_ns!=before:raise RuntimeError("Save changed during report generation. Save and retry.")
        if not report.is_file():raise RuntimeError("gd-edit did not create a character sheet. See sheet-diagnostic.txt.")
        if report.stat().st_size>64*1024*1024:raise RuntimeError("Report exceeds 64 MB limit.")
        html=report.read_text(encoding="utf-8",errors="replace")
        if "<html" not in html.lower() and "<!doctype" not in html.lower():raise RuntimeError("Unexpected report format.")
        return {"html":html,"embeddedImages":len(re.findall(r'data:image/[^;]+;base64,',html,re.I)),"wardenPresent":"warden" in html.casefold()}


def weapon_diagnostic(app,c):
    """Read both saved weapon sets without changing any character fields."""
    tool=Path(c["tool"]); save=Path(c["save"])
    with tempfile.TemporaryDirectory(prefix="DawnDesk-weapons-") as d:
        p=Path(d)/"commands.txt"
        commands=["show","show weapon-sets","show weapon-sets/0/items/0","show weapon-sets/0/items/1","show weapon-sets/1/items/0","show weapon-sets/1/items/1"]
        p.write_text(f'load "{save.as_posix()}"\n'+"\n".join(commands)+"\nexit\n",encoding="utf-8")
        before=save.stat().st_mtime_ns
        r=subprocess.run([app.java_path(),"-Xms128m","-Djna.nosys=true","-jar",str(tool/"gd-edit-standalone.jar"),"-b",str(p)],cwd=tool,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=240,encoding="utf-8",errors="replace")
        raw=app.clean(r.stdout)
        if before!=save.stat().st_mtime_ns:raise RuntimeError("Save changed. Retry after saving.")
        (app.ROOT/"weapon-diagnostic.txt").write_text(raw,encoding="utf-8")
        return {"log":raw,"wardenMentioned":"warden" in raw.casefold(),"grimoireMentioned":"og'napesh" in raw.casefold()}

def texture_diagnostic(app):
    """Locate game archives; do not run extractors or modify installation."""
    log=app.ROOT/"sheet-diagnostic.txt"
    if not log.is_file():raise RuntimeError("Generate a native character report first.")
    m=re.search(r"(?im)^game directory:\s*\n\s*([^\r\n]+)",log.read_text(encoding="utf-8",errors="replace"))
    if not m:raise RuntimeError("Game directory not found in sheet diagnostic.")
    root=Path(m[1].strip())
    archives=[]
    for folder in [root,*sorted(root.glob("gdx*"))]:
        for p in sorted((folder/"resources").glob("*.arc")):
            if "item" in p.name.lower():archives.append({"path":str(p.relative_to(root)),"bytes":p.stat().st_size})
    return {"gameFound":root.is_dir(),"archiveTool":(root/"ArchiveTool.exe").is_file(),"archives":archives}

def live_update_handler(app):
    import threading, update_ui
    from urllib.parse import urlparse
    update_lock = threading.Lock()
    sheet_lock = threading.Lock()
    config = {}
    original_export = app.run_export
    def remember_config(c):
        config.update({"tool":c["tool"],"save":c["save"]})
        return original_export(c)
    app.run_export = remember_config
    class LiveHandler(app.Handler):
        def do_POST(self):
            if urlparse(self.path).path not in ("/api/update-ui","/api/character-sheet","/api/weapon-diagnostic","/api/texture-diagnostic"):
                return super().do_POST()
            if (self.headers.get("Host") not in ("127.0.0.1:8765","localhost:8765")
                or self.headers.get("Origin") not in ("http://127.0.0.1:8765","http://localhost:8765")
                or self.headers.get("Content-Type") != "application/json"):
                return self.send_error(403)
            if self.headers.get("Content-Length") != "2" or self.rfile.read(2) != b"{}":
                return self.send_error(400)
            if urlparse(self.path).path == "/api/texture-diagnostic":
                try:return self.send({"ok":True,**texture_diagnostic(app)})
                except Exception as exc:return self.send({"ok":False,"message":str(exc)})
            if urlparse(self.path).path == "/api/weapon-diagnostic":
                if not sheet_lock.acquire(blocking=False):return self.send({"ok":False,"message":"Report already running."})
                try:
                    if not config:raise RuntimeError("Sync the character first.")
                    return self.send({"ok":True,**weapon_diagnostic(app,dict(config))})
                except Exception as exc:return self.send({"ok":False,"message":str(exc)})
                finally:sheet_lock.release()
            if urlparse(self.path).path == "/api/character-sheet":
                if not sheet_lock.acquire(blocking=False):
                    return self.send({"ok":False,"message":"Report already running."})
                try:
                    if not config:raise RuntimeError("Sync the character first.")
                    report=character_sheet(app,dict(config),None)
                    return self.send({"ok":True,**report})
                except Exception as exc:
                    return self.send({"ok":False,"message":str(exc)})
                finally:
                    sheet_lock.release()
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

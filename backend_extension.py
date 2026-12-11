"""DawnDesk optional backend extension. Read-only inventory tooltip extraction."""
import re, tempfile, subprocess, time, sys
from pathlib import Path

VERSION = "1.00"

def configure_workspace(app):
    import os
    root=(app.ROOT/"work-temp").resolve()
    root.mkdir(parents=True,exist_ok=True)
    # Process-local only: do not alter Windows account or system settings.
    for key in ("TEMP","TMP","TMPDIR"):os.environ[key]=str(root)
    tempfile.tempdir=str(root)
    return root

def check_storage(path,minimum=2*1024**3):
    import shutil
    free=shutil.disk_usage(path).free
    if free<minimum:
        raise RuntimeError("DawnDesk workspace needs at least %.1f GiB free; %.2f GiB available. Existing indexes retained."%(minimum/1024**3,free/1024**3))

def storage_status(app):
    import os,shutil
    root=app.ROOT
    def size(folder):
        total=0
        for base,dirs,files in os.walk(folder,followlinks=False):
            for name in files:
                try:total+=(Path(base)/name).stat().st_size
                except OSError:pass
        return total
    system=Path(os.environ.get("SystemDrive","C:")+"/") if os.name=="nt" else root
    disk=shutil.disk_usage(root)
    try:system_free=shutil.disk_usage(system).free
    except OSError:system_free=None
    return {"workspaceFree":disk.free,"workspaceTotal":disk.total,"systemFree":system_free,"artworkBytes":size(root/"artwork-cache"),"temporaryBytes":size(root/"work-temp"),"backendVersion":VERSION}

def checked_run(*args,**kwargs):
    import os
    root=Path(tempfile.gettempdir())
    check_storage(root)
    if os.name=="nt":
        system=Path(os.environ.get("SystemDrive","C:")+"/")
        check_storage(system,1024**3)
    return subprocess.run(*args,**kwargs)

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
        if not p.startswith("records/items/"):continue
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


def update_item_index(app, items, detail):
    """Persist observed base records, never character names, rolls or locations."""
    import json
    path=app.ROOT/"item-index.json"
    try: index=json.loads(path.read_text(encoding="utf-8"))
    except (OSError,ValueError): index={}
    if not isinstance(index,dict):index={}
    records={}
    for m in re.finditer(r"(?m)^(records/[^\r\n]+\.dbr)[ \t]*\r?\n((?:[ \t]+[A-Za-z][A-Za-z0-9_]*:[^\r\n]*\r?\n?)+)",detail):
        fields=dict(re.findall(r"(?m)^[ \t]+([A-Za-z][A-Za-z0-9_]*):[ \t]*([^\r\n]*)",m.group(2)))
        records[m.group(1).lower()]=fields
    for key,b in records.items():
        if not key.startswith("records/items/") or "/lootaffixes/" in key:continue
        title=b.get("itemNameTag") or b.get("description")
        bitmap=b.get("bitmap") or b.get("relicBitmap") or b.get("shardBitmap")
        if not title or not bitmap:continue
        level=b.get("levelRequirement","")
        index[key]={"stats":{k:v for k,v in b.items() if re.match(r"^(character|defensive|offensive|skill|augmentSkill|augmentMastery|modifiedSkill|modifierSkill|petBonus|itemSkill|conversion|levelRequirement|itemLevel|strengthRequirement|dexterityRequirement|intelligenceRequirement|itemText|itemSet|setName)",k) and len(v)<2000},"record":key,"name":title,"bitmap":bitmap.replace("\\","/").lower(),"rarity":b.get("itemClassification","Unknown"),"level":int(float(level)) if re.fullmatch(r"\d+(?:\.\d+)?",level) else None,"kind":b.get("Class","")}
    temp=path.with_suffix(".tmp")
    temp.write_text(json.dumps(index,ensure_ascii=False),encoding="utf-8")
    temp.replace(path)
    return len(index)

def read_item_index(app):
    import json
    index={}
    for name in ("bulk-item-index.json","item-index.json","direct-item-index.json"):
        try:
            data=json.loads((app.ROOT/name).read_text(encoding="utf-8"))
            if isinstance(data,dict):
                for key,value in data.items():
                    if not isinstance(value,dict):continue
                    prior=index.get(key,{})
                    index[key]={**prior,**value,"stats":{**(prior.get("stats") or {}),**(value.get("stats") or {})}}
        except (OSError,ValueError):pass
    return enrich_item_links(index,skill_index(app))

def raw_difficulty_evidence(detail):
    """Preserve an explicit gd-edit field; no mapping to session difficulty."""
    values={int(x) for x in re.findall(r"(?im)^\s*last-difficulty\s*:\s*(\d{1,3})\s*$",detail or "")}
    value=next(iter(values)) if len(values)==1 else None
    return {"rawLastDifficulty":value,"source":"gd-edit show","ambiguous":len(values)>1,"sessionVerified":False}

def campaign_saved_list(detail,path,kind):
    """Read only the exact resolved gd-edit show path, not substring or quest-name matches."""
    lines=(detail or "").splitlines()
    hits=[i for i,line in enumerate(lines) if line.strip()==path]
    unknown={"available":False,"values":[],"unresolved":0,"count":None}
    if len(hits)!=1:return unknown
    start=hits[0]+1
    values=[];unresolved=0;count=0
    for line in lines[start:start+4098]:
        line=line.strip()
        if not line:
            if count:break
            continue
        if line=="Empty" and count==0:return {"available":True,"values":[],"unresolved":0,"count":0}
        match=re.fullmatch(r"(\d+):\s*(.+)",line)
        if not match:
            if count and (line.startswith(">") or line.startswith("show ") or re.fullmatch(r"(?:teleporter-points|tokens-per-difficulty)/[012]|weapon-sets/\d/items/\d",line)):break
            return unknown
        if int(match[1])!=count or count>=4096:return unknown
        value=match[2].strip()
        count+=1
        if kind=="gate" and (re.match(r"byte array\[",value,re.I) or value=="???" or re.fullmatch(r"(?:[0-9A-Fa-f]{2}\s+){15}[0-9A-Fa-f]{2}",value)):
            unresolved+=1
        elif kind=="gate" and 0<len(value)<=160 and re.fullmatch(r"[\w '’().,&-]+",value) and not value.startswith("collection of "):
            values.append(value)
        elif kind=="token" and re.fullmatch(r"[A-Za-z0-9_./:-]{1,200}",value):
            values.append(value)
        else:unresolved+=1
    if not count:return unknown
    return {"available":True,"values":sorted(set(values),key=str.casefold),"unresolved":unresolved,"count":count}

def saved_campaign_evidence(detail):
    """Player.gdc lists only; quests.gdd completion and live session remain unverified."""
    difficulties={}
    for index,name in enumerate(("Normal","Elite","Ultimate")):
        gates=campaign_saved_list(detail,"teleporter-points/"+str(index),"gate")
        tokens=campaign_saved_list(detail,"tokens-per-difficulty/"+str(index),"token")
        difficulties[name]={"gates":gates,"tokens":tokens}
    return {"schema":1,"source":"gd-edit exact show paths","difficulties":difficulties,"questCompletionVerified":False,"sessionVerified":False}


# Read the bundled gd-edit decoder through its Clojure runtime, on private copies.
# Only raw numeric quest/task fields and tokens are exported; never save GUIDs.
QUEST_READ_SCRIPT = r"""
(require '[gd-edit.io.gdd :as gdd])
(require '[clojure.string :as str])
(defn emit [mode & xs]
  (println (str/join "\t" (concat ["DDG1" mode] xs))))
(defn enc-token [s]
  (.encodeToString (java.util.Base64/getEncoder) (.getBytes ^String s "UTF-8")))
(doseq [[mode path] (partition 2 *command-line-args*)]
  (try
    (let [d (gdd/load-quest-file path) qs (:quests d) ts (:tokens d)]
      (when-not (and (sequential? qs) (sequential? ts) (<= (count qs) 4096)
                     (<= (count ts) 4096) (<= (reduce + 0 (map #(count (:tasks %)) qs)) 32768))
        (throw (Exception. "Unsupported quest shape")))
      (emit mode "BEGIN" (count qs) (count ts))
      (doseq [token ts] (emit mode "TOKEN" (enc-token token)))
      (doseq [q qs]
        (emit mode "Q" (:id1 q) (count (:tasks q)))
        (doseq [t (:tasks q)]
          (emit mode "T" (:id1 t) (:state t) (:was-in-progress t) (:point-reward-complete t))))
      (emit mode "END"))
    (catch Throwable e (emit mode "ERROR"))))
(shutdown-agents)
"""
# Three exact definition identities from the independent 22.7 audit; not a
# complete quest-definition map and not a snapshot of any particular character.
QUEST_IDENTITIES = {
    -701378048: ("The Warden", "mq_warden.qst", {1156289536:"Access the Wardens Cellar", -1366268672:"Find the Wardens Laboratory", -1982819840:"Kill the Warden", -603631872:"Report to Bourbon", 1706469376:"Already Killed Warden"}),
    437479872: ("Reaping What You Sow", "gdareac/mq_reapingwhatyousow.qst", {-260034048:"Kill Cultist Leader", -1523272704:"Return to Captain"}),
    2073167232: ("A Stranger in Need", "gdareac/sq_maninneed.qst", {-1348626688:"Get dynamite", -1825931520:"Speak to Myla", 1441401472:"Kill Myla"}),
}
QUEST_MODES = ("Normal","Elite","Ultimate")
def quest_paths(save):
    return {mode:save.parent/"levels_world001.map"/mode/"quests.gdd" for mode in QUEST_MODES}

def quest_signature(save):
    """Include missing-file states, so creation/deletion also triggers a refresh."""
    result=[]
    for mode,path in quest_paths(Path(save)).items():
        try:
            st=path.stat()
            result.append((mode,st.st_mtime_ns,st.st_size,st.st_ino))
        except FileNotFoundError:result.append((mode,"missing"))
        except OSError:result.append((mode,"unreadable"))
    return tuple(result)

class QuestSyncMonitor:
    """Ask the existing serial worker to refresh; never run an export here."""
    def __init__(self):
        import threading
        self.lock=threading.Lock()
        self.save=None
        self.baseline=None
        self.active=0
        self.generation=0
        self.last_request=None
    def begin(self,save):
        save=Path(save)
        signature=quest_signature(save)
        with self.lock:
            self.generation+=1
            self.save=save
            self.baseline=signature
            self.active+=1
            self.last_request=None
    def finish(self):
        with self.lock:self.active=max(0,self.active-1)
    def poll(self,request,now=None):
        now=time.monotonic() if now is None else now
        with self.lock:
            if self.active or self.save is None:return False
            save,baseline,generation=self.save,self.baseline,self.generation
            if self.last_request is not None and now-self.last_request<15:return False
        if quest_signature(save)==baseline:return False
        with self.lock:
            if self.active or self.generation!=generation:return False
            if self.last_request is not None and now-self.last_request<15:return False
            self.last_request=now
        # Only the existing refresh endpoint queues work. A simultaneous normal
        # save/config switch can at worst queue one extra refresh of current config.
        try:return bool(request())
        except OSError:return False
    def loop(self,request):
        while True:
            time.sleep(2)
            self.poll(request)

def request_local_refresh():
    from urllib.request import Request,build_opener,ProxyHandler
    try:
        req=Request("http://127.0.0.1:8765/api/refresh",data=b"{}",headers={"Content-Type":"application/json"},method="POST")
        with build_opener(ProxyHandler({})).open(req,timeout=3) as response:
            return 200<=response.status<300
    except (OSError,ValueError):return False

def attach_quest_monitor(app):
    monitor=QuestSyncMonitor()
    original=app.run_export
    def wrapped(c):
        monitor.begin(c["save"])
        try:return original(c)
        finally:monitor.finish()
    app.run_export=wrapped
    return monitor

def quest_unavailable(status):
    return {"status":status,"questCount":None,"taskCount":None,"tokenCount":None,"tokens":[],"curated":[]}

def parse_quest_wire(raw,mode):
    import base64
    bad=quest_unavailable("Malformed decoder output")
    lines=[line.split("\t")[2:] for line in (raw or "").splitlines() if line.startswith("DDG1\t"+mode+"\t")]
    if lines==[["ERROR"]]:return quest_unavailable("Decoder unsupported or failed")
    if len(lines)<2 or lines[-1]!=["END"] or len(lines[0])!=3 or lines[0][0]!="BEGIN":return bad
    def integer(v,lo,hi):
        if not re.fullmatch(r"-?\d{1,11}",v):raise ValueError("Invalid integer")
        n=int(v)
        if not lo<=n<=hi:raise ValueError("Out of range")
        return n
    try:
        qcount=integer(lines[0][1],0,4096);tcount=integer(lines[0][2],0,4096)
        if len(lines)>4096+4096+32768+2:return bad
        tokens=[];quests={};current=None;expected=0;total=0
        for line in lines[1:-1]:
            kind=line[0]
            if kind=="TOKEN" and len(line)==2 and current is None:
                if len(line[1])>2048 or len(tokens)>=tcount:return bad
                value=base64.b64decode(line[1],validate=True).decode("utf-8",errors="strict")
                if len(value)>512 or any(ord(ch)<32 or ord(ch)==127 for ch in value):return bad
                tokens.append(value)
            elif kind=="Q" and len(line)==3:
                if current is not None and len(quests[current])!=expected:return bad
                current=integer(line[1],-2147483648,2147483647)
                expected=integer(line[2],0,4096)
                if current in quests or len(quests)>=qcount:return bad
                quests[current]={}
            elif kind=="T" and len(line)==5 and current is not None:
                uid=integer(line[1],-2147483648,2147483647)
                if uid in quests[current] or len(quests[current])>=expected or total>=32768:return bad
                quests[current][uid]={"uid":uid,"rawState":integer(line[2],-2147483648,2147483647),"rawWasInProgress":integer(line[3],-128,255),"rawPointRewardComplete":integer(line[4],-128,255)}
                total+=1
            else:return bad
        if len(quests)!=qcount or len(tokens)!=tcount or (current is not None and len(quests[current])!=expected):return bad
        curated=[]
        for uid,(name,record,task_map) in QUEST_IDENTITIES.items():
            if uid not in quests:continue
            matched=[dict(task,title=task_map[tid]) for tid,task in quests[uid].items() if tid in task_map]
            curated.append({"uid":uid,"title":name,"record":record,"tasks":matched,"unmappedTaskCount":len(quests[uid])-len(matched)})
        return {"status":"Read","questCount":qcount,"taskCount":total,"tokenCount":tcount,"tokens":sorted(set(tokens)),"curated":curated}
    except (ValueError,TypeError,UnicodeError,IndexError):return bad

def read_saved_quests(app,save,tool):
    result={"schema":1,"source":"gd-edit GDD decoder","identityScope":"Three audited base-game quest identities","completionVerified":False,"difficulties":{}}
    slots=result["difficulties"]
    try:
        with tempfile.TemporaryDirectory(prefix="DawnDesk-quests-") as folder:
            root=Path(folder);args=[]
            for mode,path in quest_paths(save).items():
                try:
                    if not path.is_file():
                        slots[mode]=quest_unavailable("Quest file absent");continue
                    if not 0<path.stat().st_size<=16*1024*1024:
                        slots[mode]=quest_unavailable("Unsupported file size");continue
                    copied=root/(mode+".gdd")
                    with path.open("rb") as src:payload=src.read(16*1024*1024+1)
                    if not 0<len(payload)<=16*1024*1024:
                        slots[mode]=quest_unavailable("Unsupported file size");continue
                    copied.write_bytes(payload)
                    slots[mode]=quest_unavailable("Decoder unavailable")
                    args.extend([mode,str(copied)])
                except OSError:slots[mode]=quest_unavailable("Quest file unreadable")
            if args:
                script=root/"read-quests.clj";script.write_text(QUEST_READ_SCRIPT,encoding="utf-8")
                proc=checked_run([app.java_path(),"-Xms32m","-Xmx384m","-Djava.io.tmpdir="+folder,"-Djna.nosys=true","-cp",str((tool/"gd-edit-standalone.jar").resolve()),"clojure.main",str(script),*args],cwd=tool,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=45,encoding="utf-8",errors="replace")
                if proc.returncode==0 and len(proc.stdout)<=16*1024*1024:
                    for mode in args[::2]:slots[mode]=parse_quest_wire(proc.stdout,mode)
    except (OSError,RuntimeError,subprocess.SubprocessError):
        pass
    for mode in QUEST_MODES:slots.setdefault(mode,quest_unavailable("Decoder unavailable"))
    return result

def install(app):
    original=app.run_export
    def run(c):
        save=Path(c["save"]); tool=Path(c["tool"])
        def sig():
            files=[save]+sorted(save.parent.parent.parent.glob("transfer.*"))+list(quest_paths(save).values())
            return [(str(f),f.stat().st_mtime_ns,f.stat().st_size) for f in files if f.is_file()]
        before=sig()
        data,items,raw=original(c)
        commands=['show']+[f'show {field}/{i}' for field in ('teleporter-points','tokens-per-difficulty') for i in range(3)]+[f'show weapon-sets/{a}/items/{b}' for a in range(2) for b in range(2)]+requests(items)
        try:
            if before!=sig():raise RuntimeError("Save changed during inventory extraction; retry on next sync.")
            with tempfile.TemporaryDirectory(prefix="DawnDesk-detail-") as d:
                p=Path(d)/"commands.txt"
                p.write_text(f'load "{save.as_posix()}"\n'+"\n".join(commands)+"\nexit\n",encoding="utf-8")
                r=checked_run([app.java_path(),"-Xms128m","-Djava.io.tmpdir="+tempfile.gettempdir(),"-Djna.nosys=true","-jar",str(tool/"gd-edit-standalone.jar"),"-b",str(p)],cwd=tool,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=240,encoding="utf-8",errors="replace")
                detail=app.clean(r.stdout)
            (app.ROOT/"last-details.txt").write_text(detail,encoding="utf-8")
            if before!=sig():raise RuntimeError("Save changed during tooltip extraction; retry on next sync.")
            data['weaponSets']=parse_weapons(detail)
            data['difficultyEvidence']=raw_difficulty_evidence(detail)
            data['campaignEvidence']=saved_campaign_evidence(detail)
            quest_evidence=read_saved_quests(app,save,tool)
            if before==sig():data['questEvidence']=quest_evidence
            else:
                data.pop('campaignEvidence',None)
                data['questEvidence']={"schema":1,"source":"gd-edit GDD decoder","completionVerified":False,"difficulties":{mode:quest_unavailable("Save changed during extraction") for mode in QUEST_MODES}}
                raise RuntimeError("Save changed during quest extraction; retry on next sync.")
            try:data["indexedItemCount"]=update_item_index(app,items,detail)
            except Exception as exc:data["itemIndexError"]=str(exc)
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
        if before!=sig():
            for key in ('campaignEvidence','questEvidence','difficultyEvidence','weaponSets'):
                data.pop(key,None)
            data['detailStatus']={"requested":len(commands),"matched":0,"note":"Save changed during extraction; campaign evidence withheld pending refresh."}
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
        result=checked_run([app.java_path(),"-Xms128m","-Djava.io.tmpdir="+tempfile.gettempdir(),"-Djna.nosys=true","-jar",str(tool/"gd-edit-standalone.jar"),"-b",str(batch)],cwd=tool,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=240,encoding="utf-8",errors="replace")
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
        r=checked_run([app.java_path(),"-Xms128m","-Djava.io.tmpdir="+tempfile.gettempdir(),"-Djna.nosys=true","-jar",str(tool/"gd-edit-standalone.jar"),"-b",str(p)],cwd=tool,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=240,encoding="utf-8",errors="replace")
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



def decode_texture(raw, texconv=None):
    import struct, io
    from PIL import Image
    offset=next((n for n in (0,12) if raw[n:n+4] in (b"DDS ",b"DDSR")),None)
    if offset is None:raise ValueError("Unsupported texture header")
    dds=b"DDS "+raw[offset+4:]
    h,w=struct.unpack_from("<II",dds,12)
    if not (0<w<=16384 and 0<h<=16384 and w*h<=16777216):raise ValueError("Invalid dimensions")
    fourcc=dds[84:88]
    bits=struct.unpack_from("<I",dds,88)[0]
    masks=struct.unpack_from("<IIII",dds,92)
    if fourcc==b"\0"*4 and bits==32 and not any(masks) and len(dds)>=128+w*h*4:
        im=Image.frombytes("RGBA",(w,h),dds[128:128+w*h*4],"raw","BGRA")
    else:
        with Image.open(io.BytesIO(dds)) as src:im=src.convert("RGBA")
    if usable_art(im):return im
    if texconv:
        with tempfile.TemporaryDirectory(prefix="DawnDesk-dds-") as d:
            p=Path(d)/"item.dds";p.write_bytes(dds)
            r=checked_run([str(texconv),"-ft","png","-y","-o",d,str(p)],stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=60)
            if r.returncode==0 and p.with_suffix(".png").is_file():
                with Image.open(p.with_suffix(".png")) as src:im=src.convert("RGBA")
                if usable_art(im):return im
    raise ValueError("Blank or black texture after decoding")

def usable_art(im):
    from PIL import Image
    rgba=im.convert("RGBA")
    extrema=rgba.getextrema()
    # Reject opaque uniform rectangles from broken texture conversion. Preserve
    # transparent silhouettes and all existing nonuniform, visible images.
    return extrema[3][1]>0 and max(x[1] for x in extrema[:3])>0 and not (extrema[3]==(255,255) and all(lo==hi for lo,hi in extrema[:3]))

def cached_art_ok(path):
    from PIL import Image
    try:
        with Image.open(path) as im:return usable_art(im)
    except Exception:return False

def extract_artwork(app):
    import io, json, shutil
    try:from PIL import Image
    except ImportError:raise RuntimeError("Pillow is required. Run python -m pip install Pillow using DawnDesk's Python, then retry.")
    log=(app.ROOT/"sheet-diagnostic.txt").read_text(encoding="utf-8",errors="replace")
    m=re.search(r"(?im)^game directory:\s*\n\s*([^\r\n]+)",log)
    if not m:raise RuntimeError("Generate a native report first.")
    root=Path(m[1].strip()); exe=root/"ArchiveTool.exe"
    if not exe.is_file():raise RuntimeError("ArchiveTool not found.")
    cache=app.ROOT/"artwork-cache";cache.mkdir(exist_ok=True)
    check_storage(cache,5*1024**3)
    texconv=shutil.which('texconv')
    local_converter=app.ROOT/'texconv.exe'
    if local_converter.is_file():texconv=str(local_converter)
    results=[]
    for folder in [root,*sorted(root.glob("gdx*"))]:
        arc=folder/"resources"/"Items.arc"
        if not arc.is_file():continue
        check_storage(cache,max(5*1024**3,arc.stat().st_size*3))
        label="base" if folder==root else folder.name
        dest=cache/label;dest.mkdir(exist_ok=True)
        stamp=[arc.stat().st_size,arc.stat().st_mtime_ns]
        manifest=dest/"manifest.json"
        if manifest.is_file():
            try:
                old=json.loads(manifest.read_text())
                if old.get("decoder")==2 and old["stamp"]==stamp and old["failed"]==0 and old["converted"]>0:
                    results.append(old);continue
            except Exception:pass
        converted=failed=reused=0
        errors=[]
        same_archive=False
        try:same_archive=json.loads(manifest.read_text()).get('stamp')==stamp
        except Exception:pass
        with tempfile.TemporaryDirectory(prefix="extract-",dir=cache) as d:
            out=Path(d)
            r=checked_run([str(exe),str(arc),"-extract",str(out)],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=900)
            if r.returncode:raise RuntimeError("ArchiveTool failed for "+label+": "+r.stdout[-1000:].decode(errors="replace"))
            for p in out.rglob("*"):
                if not p.is_file() or p.suffix.lower()!=".tex":continue
                try:
                    target=dest/p.relative_to(out).with_suffix(".png")
                    if same_archive and target.is_file() and cached_art_ok(target):
                        reused+=1;continue
                    im=decode_texture(p.read_bytes(),texconv)
                    im.thumbnail((256,256))
                    target.parent.mkdir(parents=True,exist_ok=True)
                    temp=target.with_suffix(".repair.png")
                    im.save(temp);temp.replace(target)
                    converted+=1
                except Exception as exc:
                    failed+=1
                    if len(errors)<20:errors.append({"file":str(p.relative_to(out)),"reason":str(exc)})
        record={"archive":label,"stamp":stamp,"decoder":2,"converted":converted+reused,"repaired":converted,"reused":reused,"failed":failed,"examples":errors}
        manifest.write_text(json.dumps(record),encoding="utf-8");results.append(record)
    return {"archives":results,"folder":str(cache),"texconvAvailable":bool(texconv)}

def artwork_index(app):
    from urllib.parse import quote
    cache=app.ROOT/"artwork-cache"; entries={}
    for p in cache.glob("*/**/*.png"):
        parts=p.relative_to(cache).parts
        if len(parts)<2 or not re.fullmatch(r"base|gdx[123]",parts[0]):continue
        key="/".join(parts[1:]).lower()
        if not key.startswith("items/"):key="items/"+key
        priority=0 if parts[0]=="base" else int(parts[0][3:])
        key=key[:-4]+".tex"
        url="/api/artwork/"+"/".join(quote(part,safe="") for part in parts)
        current=entries.get(key)
        if current is None or priority>current[0]:entries[key]=(priority,{url})
        elif priority==current[0]:current[1].add(url)
    # Deterministic expansion override; conflicting same-layer exact paths
    # stay unresolved instead of using filesystem enumeration order.
    return {key:next(iter(urls)) for key,(_,urls) in entries.items() if len(urls)==1}


def query_record_fields(app,c,key):
    if not re.fullmatch(r"records/[a-zA-Z0-9_./@%-]+\.dbr",key) or ".." in key:
        raise ValueError("Invalid item record path")
    tool=Path(c["tool"]);save=Path(c["save"])
    with tempfile.TemporaryDirectory(prefix="DawnDesk-db-") as d:
        p=Path(d)/"commands.txt"
        p.write_text(f'load "{save.as_posix()}"\ndb {key}\nexit\n',encoding="utf-8")
        r=checked_run([app.java_path(),"-Xms128m","-Djava.io.tmpdir="+tempfile.gettempdir(),"-Djna.nosys=true","-jar",str(tool/"gd-edit-standalone.jar"),"-b",str(p)],cwd=tool,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=120,encoding="utf-8",errors="replace")
        raw=app.clean(r.stdout)
    # Accept only fields beneath the requested record header.
    m=re.search(r"(?im)^\s*"+re.escape(key)+r"[ \t]*\r?\n((?:[ \t]*[A-Za-z][A-Za-z0-9_]*:[^\r\n]*\r?\n?)+)",raw)
    if not m:raise RuntimeError("Database output format not recognised; no record was imported.")
    fields=dict(re.findall(r"(?m)^[ \t]*([A-Za-z][A-Za-z0-9_]*):[ \t]*([^\r\n]*)",m.group(1)))
    return fields

def lookup_game_record(app,c,key):
    if not key.startswith("records/items/"):raise ValueError("Expected an item record")
    fields=query_record_fields(app,c,key)
    title=fields.get("itemNameTag") or fields.get("description")
    bitmap=fields.get("bitmap") or fields.get("relicBitmap") or fields.get("shardBitmap")
    if not title or not bitmap:raise RuntimeError("Record lacks an item name or texture.")
    level=fields.get("levelRequirement","")
    item={"record":key.lower(),"name":title,"bitmap":bitmap.replace("\\","/").lower(),"rarity":fields.get("itemClassification","Unknown"),"kind":fields.get("Class",""),"level":int(float(level)) if re.fullmatch(r"\d+(?:\.\d+)?",level) else None,"stats":{k:v for k,v in fields.items() if re.match(r"^(character|defensive|offensive|skill|augmentSkill|augmentMastery|modifiedSkill|modifierSkill|petBonus|itemSkill|conversion|levelRequirement|itemLevel|strengthRequirement|dexterityRequirement|intelligenceRequirement|itemText)",k) and len(v)<2000}}
    links=[]
    for field,value in fields.items():
        if not re.fullmatch(r"(?:petBonusName|modifierSkillName\d*|itemSkillName\d*|augmentSkillName\d*|modifiedSkillName\d*|augmentMasteryName\d*)",field):continue
        if not re.fullmatch(r"records/skills/[a-zA-Z0-9_./@%-]+\.dbr",value) or ".." in value:continue
        links.append({"field":field,"record":value})
    # Bound work per inspection; resolve references independently and retain errors.
    resolved={}
    for link in links[:12]:
        try:
            key=link["record"].lower()
            if key not in resolved:resolved[key]=query_record_fields(app,c,link["record"])
            data=resolved[key]
            title=data.get("skillDisplayName") or data.get("skillNameTag") or data.get("skillName")
            if title:link["name"]=title
            link["stats"]={k:v for k,v in data.items() if re.match(r"^(character|defensive|offensive|skill|conversion|pet|spawn|summon)",k) and len(v)<2000}
        except Exception as exc:link["error"]=str(exc)
    item["linkedEffects"]=links
    item["linksAttempted"]=True
    import json
    # Separate cache avoids racing the sync worker's learned index writes.
    path=app.ROOT/"direct-item-index.json"
    try:index=json.loads(path.read_text(encoding="utf-8"))
    except (OSError,ValueError):index={}
    if not isinstance(index,dict):index={}
    index[item["record"]]=item
    temp=path.with_suffix(".tmp");temp.write_text(json.dumps(index,ensure_ascii=False),encoding="utf-8");temp.replace(path)
    return item


def discover_items(app,c):
    """Bounded database discovery, not a claim of exhaustive coverage."""
    import json
    tool=Path(c["tool"]);save=Path(c["save"])
    # The native character-text export forces the database to be available
    # in the same JVM before querying. No save-writing command is issued.
    with tempfile.TemporaryDirectory(prefix="DawnDesk-discovery-") as d:
        p=Path(d)/"commands.txt"
        report=Path(d)/"warmup.html"
        p.write_text(f'load "{save.as_posix()}"\nwrite character-sheet "{report.as_posix()}"\nq recordname~"records/items/"\n'+"qn\n"*799+"exit\n",encoding="utf-8")
        r=checked_run([app.java_path(),"-Xms128m","-Djava.io.tmpdir="+tempfile.gettempdir(),"-Djna.nosys=true","-jar",str(tool/"gd-edit-standalone.jar"),"-b",str(p)],cwd=tool,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=600,encoding="utf-8",errors="replace")
        raw=app.clean(r.stdout)
    (app.ROOT/"discovery-diagnostic.txt").write_text(raw,encoding="utf-8")
    if "db not yet loaded" in raw.lower():raise RuntimeError("Database still loading after warmup; see discovery-diagnostic.txt. Existing index retained.")
    paths=sorted(set(re.findall(r"(?i)records[\\/]items[\\/][a-z0-9_./@%\\-]+\.dbr",raw)))
    paths=[p.replace("\\","/") for p in paths]
    paths=[x.lower() for x in paths if ".." not in x and "/lootaffixes/" not in x.lower()]
    if not paths:raise RuntimeError("No item paths recognised. See discovery-diagnostic.txt in the DawnDesk folder. Existing index retained.")
    path=app.ROOT/"discovered-records.json"
    try:old=json.loads(path.read_text(encoding="utf-8"))
    except (OSError,ValueError):old=[]
    paths=sorted(set(paths+old))
    temp=path.with_suffix(".tmp");temp.write_text(json.dumps(paths),encoding="utf-8");temp.replace(path)
    return {"paths":paths,"count":len(paths),"note":"Up to 800 query pages; paths are not yet validated item metadata. Existing checkpoints retained."}

def discovered_records(app):
    import json
    try:return json.loads((app.ROOT/"discovered-records.json").read_text(encoding="utf-8"))
    except (OSError,ValueError):return []


def read_json_file(path,default):
    import json
    try:return json.loads(path.read_text(encoding="utf-8"))
    except (OSError,ValueError):return default

def save_json_file(path,data):
    import json
    tmp=path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data,ensure_ascii=False),encoding="utf-8")
    tmp.replace(path)

def base_item_from_fields(key,fields):
    title=fields.get("itemNameTag") or fields.get("description")
    bitmap=fields.get("bitmap") or fields.get("relicBitmap") or fields.get("shardBitmap")
    if not title or not bitmap:raise RuntimeError("Record lacks an item name or texture.")
    level=fields.get("levelRequirement","")
    return {"record":key.lower(),"name":title,"bitmap":bitmap.replace("\\","/").lower(),"rarity":fields.get("itemClassification","Unknown"),"kind":fields.get("Class",""),"level":int(float(level)) if re.fullmatch(r"\d+(?:\.\d+)?",level) else None,"stats":{k:v for k,v in fields.items() if re.match(r"^(character|defensive|offensive|skill|augmentSkill|augmentMastery|modifiedSkill|modifierSkill|petBonus|itemSkill|conversion|levelRequirement|itemLevel|strengthRequirement|dexterityRequirement|intelligenceRequirement|itemText)",k) and len(v)<2000}}


def parse_batch_records(raw,keys):
    allowed=set(keys)
    records={}
    for m in re.finditer(r"(?im)^[ \t]*(records/[a-z0-9_./@%&-]+\.dbr)[ \t]*\r?\n((?:[ \t]*[A-Za-z][A-Za-z0-9_]*:[^\r\n]*\r?\n?)+)",raw):
        key=m.group(1).lower()
        if key in allowed:
            records[key]=dict(re.findall(r"(?m)^[ \t]*([A-Za-z][A-Za-z0-9_]*):[ \t]*([^\r\n]*)",m.group(2)))
    return records

def deferred_blueprint(k):
    return "/crafting/blueprints/" in k.lower()



def blueprint_evidence(app):
    """Optional local evidence files; do not read original save files or mutate indexes."""
    import json
    def read(name,limit):
        path=app.ROOT/"complete-index"/name
        try:
            if not path.is_file() or path.stat().st_size>limit:return None
            with path.open(encoding="utf-8-sig") as f:return json.load(f)
        except (OSError,ValueError):return None
    graph=read("recipe-dependency-graph.json",20*1024*1024)
    learned=read("learned-blueprint-evidence.json",1024*1024)
    raw=read("blueprint-index.json",20*1024*1024)
    recipes=graph.get("recipes") if isinstance(graph,dict) and graph.get("schema")==1 else None
    pools=learned.get("pools",{}) if isinstance(learned,dict) and learned.get("schema")==1 else {}
    known={}
    for mode in ("softcore","hardcore"):
        pool=pools.get(mode) if isinstance(pools,dict) else None
        rows=pool.get("learnedExactRecords") if isinstance(pool,dict) and pool.get("status")=="read-only parsed copy" else None
        if isinstance(rows,list):
            known[mode]=sorted({r["record"] for r in rows if isinstance(r,dict) and pet_record_key(r.get("record"))==r.get("record") and isinstance(r.get("record"),str)})
    return {"schema":1,"available":isinstance(recipes,dict),"recipes":recipes if isinstance(recipes,dict) else {},"known":known,"rawIndexAvailable":isinstance(raw,dict),"note":"Local archived evidence only; missing formulas are unknown, not unlearned. No live save or crafting eligibility verification."}

def complete_blueprint_index(app):
    import json
    path=app.ROOT/"complete-index"/"blueprint-index.json"
    try:
        if path.is_file() and path.stat().st_size<=20*1024*1024:
            with path.open(encoding="utf-8-sig") as f:raw=json.load(f)
            if isinstance(raw,dict) and raw and all(isinstance(v,dict) and v.get("record")==k and pet_record_key(k)==k and isinstance(v.get("fields"),dict) for k,v in raw.items()):return raw
    except (OSError,ValueError):pass
    return read_json_file(app.ROOT/"blueprint-index.json",{})

def blueprint_status(app):
    paths={k for k in discovered_records(app) if deferred_blueprint(k)}
    records=read_json_file(app.ROOT/"blueprint-index.json",{})
    failures=read_json_file(app.ROOT/"blueprint-failures.json",{})
    resolved=paths.intersection(records)
    failed=paths.intersection(failures)-resolved
    return {"total":len(paths),"resolved":len(resolved),"failed":len(failed),"remaining":len(paths-resolved-failed),"examples":[{"record":k,"error":failures[k]} for k in sorted(failed)[:5]]}

def resolve_blueprints(app,c):
    path=app.ROOT/"blueprint-index.json"
    failpath=app.ROOT/"blueprint-failures.json"
    records=read_json_file(path,{})
    failures=read_json_file(failpath,{})
    keys=sorted(k for k in set(discovered_records(app)) if deferred_blueprint(k) and k not in records and k not in failures and re.fullmatch(r"records/items/[a-z0-9_./@%-]+\.dbr",k) and ".." not in k)[:50]
    if not keys:return blueprint_status(app)
    raw=skill_batch_command(app,c,"\n".join("db "+k for k in keys),360)
    (app.ROOT/"blueprint-diagnostic.txt").write_text(raw,encoding="utf-8")
    parsed=parse_batch_records(raw,keys)
    classified=classify_skill_responses(raw,keys)
    ambiguous=[k for k in keys if classified.get(k)=="ambiguous"]
    if ambiguous:
        try:parsed.update(recover_skill_records(app,c,ambiguous))
        except Exception:pass
    for k in keys:
        fields=parsed.get(k)
        if fields and fields.get("Class"):
            records[k]={"record":k,"kind":"blueprint","class":fields["Class"],"fields":fields}
        elif classified.get(k) in ("ambiguous","not found"):
            failures[k]="No unique blueprint fields: "+classified[k]
        elif fields:
            failures[k]="Record class unavailable"
    save_json_file(path,records)
    save_json_file(failpath,failures)
    if not any(k in records or k in failures for k in keys):
        raise RuntimeError("Blueprint response not recognised; checkpoint retained. See blueprint-diagnostic.txt.")
    return blueprint_status(app)

def auxiliary_kind(key):
    if "/loottables/" in key:return "loot table"
    if "/lootsets/" in key:return "set"
    if "/gearrelic/" in key:return "relic"
    return None

def auxiliary_record(key,fields):
    kind=auxiliary_kind(key)
    if not kind or not fields.get("Class"):raise RuntimeError("Auxiliary record type not verified")
    return {"record":key,"kind":kind,"class":fields["Class"],"fields":fields}

def auxiliary_status(app):
    a=read_json_file(app.ROOT/"auxiliary-item-index.json",{})
    counts={}
    for x in a.values():
        k=x.get("kind","other");counts[k]=counts.get(k,0)+1
    return counts

def bulk_status(app):
    paths=set(discovered_records(app))
    index=read_json_file(app.ROOT/"bulk-item-index.json",{})
    failures=read_json_file(app.ROOT/"bulk-item-failures.json",{})
    auxiliary=paths.intersection(read_json_file(app.ROOT/"auxiliary-item-index.json",{}))-paths.intersection(index)
    resolved=paths.intersection(index)
    deferred={k for k in paths-resolved if deferred_blueprint(k)}
    failed=paths.intersection(failures)-resolved-deferred-auxiliary
    return {"total":len(paths),"resolved":len(resolved),"failed":len(failed),"deferred":len(deferred),"auxiliary":len(auxiliary),"auxiliaryKinds":auxiliary_status(app),"remaining":len(paths-resolved-failed-deferred-auxiliary),"examples":[{"record":k,"error":failures[k]} for k in sorted(failed)[:5]]}

def bulk_resolve(app,c):
    paths=sorted(set(discovered_records(app)))
    path=app.ROOT/"bulk-item-index.json"
    failpath=app.ROOT/"bulk-item-failures.json"
    index=read_json_file(path,{})
    failures=read_json_file(failpath,{})
    auxpath=app.ROOT/"auxiliary-item-index.json"
    auxiliary=read_json_file(auxpath,{})
    keys=[k for k in paths if k not in index and k not in auxiliary and k not in failures and isinstance(k,str) and not deferred_blueprint(k) and re.fullmatch(r"records/items/[a-z0-9_./@%-]+\.dbr",k) and ".." not in k][:100]
    if not keys:return bulk_status(app)
    tool=Path(c["tool"]);save=Path(c["save"])
    with tempfile.TemporaryDirectory(prefix="DawnDesk-bulk-") as d:
        p=Path(d)/"commands.txt";report=Path(d)/"warmup.html"
        p.write_text(f'load "{save.as_posix()}"\nwrite character-sheet "{report.as_posix()}"\n'+"\n".join("db "+k for k in keys)+"\nexit\n",encoding="utf-8")
        r=checked_run([app.java_path(),"-Xms128m","-Djava.io.tmpdir="+tempfile.gettempdir(),"-Djna.nosys=true","-jar",str(tool/"gd-edit-standalone.jar"),"-b",str(p)],cwd=tool,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=360,encoding="utf-8",errors="replace")
        raw=app.clean(r.stdout)
    (app.ROOT/"bulk-diagnostic.txt").write_text(raw,encoding="utf-8")
    records=parse_batch_records(raw,keys)
    if r.returncode or "db not yet loaded" in raw.lower():raise RuntimeError("Database was not ready; batch not committed. Resume to retry.")
    if not records:
        # Only advance when output explicitly identifies every requested path.
        # An unknown output or failed startup must not mark records as processed.
        listed=set(re.findall(r"(?im)^[ \t]*(records/[a-z0-9_./@%-]+\.dbr)[ \t]*$",raw.lower()))
        if not set(keys).issubset(listed) or not re.search(r"(?m)^\s*\d+\s+matches\s*$",raw):
            raise RuntimeError("No requested record headers parsed. Existing cache retained; see bulk-diagnostic.txt.")
    for k in keys:
        if k not in records:
            failures[k]="No unique record fields returned; retry or inspect exact record"
            continue
        try:
            if auxiliary_kind(k):auxiliary[k]=auxiliary_record(k,records[k])
            else:index[k]=base_item_from_fields(k,records[k])
        except ValueError as exc:failures[k]=str(exc)
        except RuntimeError as exc:failures[k]=str(exc)
    save_json_file(path,index);save_json_file(auxpath,auxiliary);save_json_file(failpath,failures)
    return bulk_status(app)


def skill_paths(app):
    return read_json_file(app.ROOT/"skill-paths.json",[])

MASTERY_DISCOVERY_SHA = "8545c3e6f66d9ae5ae2ea8f5d36facbd3f5fe9a603cc8b59e6b1af83b2a7b136"
def mastery_discovery(app):
    """Serve the exact audited handoff only, without writing it or the game index."""
    import hashlib,json
    path=app.ROOT/"complete-index"/"mastery-discovery.json"
    try:
        with path.open("rb") as f:raw=f.read(669542)
        if len(raw)!=669541 or hashlib.sha256(raw).hexdigest()!=MASTERY_DISCOVERY_SHA:
            return {"available":False,"note":"Discovery file does not match the audited Batch 23 manifest."}
        data=json.loads(raw)
        if data.get("schema")!=1 or data.get("candidate")!="c80f022864b2eca65d6fef81bedb7c8e6b839522":
            return {"available":False,"note":"Unsupported discovery schema or audit identity."}
        return {"available":True,"sha256":MASTERY_DISCOVERY_SHA,"discovery":data}
    except (OSError,ValueError,TypeError):
        return {"available":False,"note":"Optional audited discovery missing or unreadable. Choose the original file on desktop or place it at complete-index/mastery-discovery.json."}

# Raw array inspection only. A matching length is a candidate rank axis, not
# proof that all fields, linked buffs, or pet bodies use the player's skill rank.
SKILL_CURVE_FIELD = re.compile(r"^(?:petLimit|skill(?:CooldownTime|ManaCost(?:Reduction)?|ActiveDuration|TargetRadius|MaxLevel|UltimateLevel|MasteryLevelRequired|Tier)|spawnObjectWeights\d*|(?:pet|character|offensive|defensive|retaliation)[A-Za-z0-9_]{1,90})$")

def skill_curve_fields(blob):
    import zlib,json,math
    if not isinstance(blob,bytes) or len(blob)>512*1024:raise ValueError("Unsupported compressed record")
    decoder=zlib.decompressobj()
    raw=decoder.decompress(blob,2*1024*1024+1)
    if len(raw)>2*1024*1024 or not decoder.eof or decoder.unused_data or decoder.unconsumed_tail:raise ValueError("Unsupported compressed record")
    rows=json.loads(raw)
    if not isinstance(rows,list) or len(rows)>4096:raise ValueError("Unsupported raw field shape")
    found={};duplicates=set()
    for row in rows:
        if not isinstance(row,list) or len(row)!=3 or not isinstance(row[0],str):raise ValueError("Unsupported raw field row")
        field,code,value=row
        if not SKILL_CURVE_FIELD.fullmatch(field):continue
        if field in found or field in duplicates:
            found.pop(field,None);duplicates.add(field);continue
        # Store presence before validating the value so an invalid duplicate
        # cannot disappear and leave the other occurrence falsely unique.
        found[field]=None
        scalar=not isinstance(value,list);values=[value] if scalar else value
        if not values or len(values)>256 or any(type(x) not in (int,float) or not math.isfinite(x) or abs(x)>1e12 for x in values):continue
        found[field]={"field":field,"shape":"scalar" if scalar else "array","values":values}
    fields=[x for _,x in sorted(found.items()) if x is not None]
    return {"fields":fields[:160],"duplicateFields":sorted(duplicates),"truncated":len(fields)>160}

def skill_curve_read(db,expected):
    key=expected["id"]
    rows=db.execute("""SELECT s.layer,s.rawHash,s.rawFieldsZ FROM effective e JOIN source s
        ON s.key=e.key AND s.layer=e.layer WHERE e.key=? AND s.layer IN ('base','gdx1','gdx2','gdx3') LIMIT 2""",(key,)).fetchall()
    if len(rows)!=1:return {"id":key,"status":"Ambiguous identity" if rows else "Record missing"}
    layer,rawhash,blob=rows[0]
    if layer!=expected["layer"] or rawhash!=expected["rawRecordHash"]:return {"id":key,"status":"Audit identity changed"}
    try:parsed=skill_curve_fields(blob)
    except (ValueError,TypeError,OverflowError,UnicodeError):return {"id":key,"status":"Unsupported raw record"}
    except Exception:return {"id":key,"status":"Unreadable compressed record"}
    return {"id":key,"layer":layer,"hash":rawhash,"status":"Read",**parsed}

def mastery_skill_curves(app,key):
    import sqlite3
    from contextlib import closing
    unavailable=lambda note:{"available":False,"record":key,"note":note}
    if not isinstance(key,str) or len(key)>250 or not re.fullmatch(r"records/skills/playerclass\d{2}/[a-z0-9_./@%&() -]+\.dbr",key) or any(x in ("",".","..") for x in key.split("/")):return unavailable("Invalid exact mastery skill identity.")
    evidence=mastery_discovery(app)
    if not evidence.get("available"):return unavailable("Place Friday's exact discovery file at complete-index/mastery-discovery.json for local curve verification.")
    matches=[row for group in evidence["discovery"]["masteries"] for row in group["rows"] if row["skillId"]==key]
    if not matches:return unavailable("Skill is not in the audited mastery tree.")
    first=matches[0]
    if any({k:v for k,v in x.items() if k!="listSlot"}!={k:v for k,v in first.items() if k!="listSlot"} for x in matches):return unavailable("Conflicting tree evidence.")
    expected=first["linkedFieldEvidence"]
    if not 1<=len(expected)<=16:return unavailable("Unsupported linked record count.")
    path=app.ROOT/"complete-index"/"grimdawn-index.sqlite"
    if not path.is_file():return unavailable("Optional complete index is missing.")
    try:
        with closing(sqlite3.connect(path.resolve().as_uri()+"?mode=ro",uri=True,timeout=2)) as db:
            db.execute("PRAGMA query_only=ON")
            db.execute("PRAGMA trusted_schema=OFF")
            deadline=time.monotonic()+2
            db.set_progress_handler(lambda:int(time.monotonic()>deadline),1000)
            db.execute("BEGIN")
            records=[skill_curve_read(db,x) for x in expected]
        return {"available":True,"schema":1,"record":key,"audit":MASTERY_DISCOVERY_SHA,"records":records,"verifiedRankAxis":False,"verifiedPrerequisites":False}
    except (sqlite3.Error,OSError,ValueError):return unavailable("Local curve query unavailable or index schema unsupported.")

def skill_index(app):
    return read_json_file(app.ROOT/"skill-index.json",{})

def skill_status(app):
    paths=set(skill_paths(app))
    index=skill_index(app)
    failed=read_json_file(app.ROOT/"skill-failures.json",{})
    return {"total":len(paths),"resolved":len(paths.intersection(index)),"failed":len(paths.intersection(failed)-set(index)),"remaining":len(paths-set(index)-set(failed))}

def skill_batch_command(app,c,commands,timeout):
    tool=Path(c["tool"]);save=Path(c["save"])
    with tempfile.TemporaryDirectory(prefix="DawnDesk-skills-") as d:
        p=Path(d)/"commands.txt";report=Path(d)/"warmup.html"
        p.write_text(f'load "{save.as_posix()}"\nwrite character-sheet "{report.as_posix()}"\n'+commands+"\nexit\n",encoding="utf-8")
        r=checked_run([app.java_path(),"-Xms128m","-Djava.io.tmpdir="+tempfile.gettempdir(),"-Djna.nosys=true","-jar",str(tool/"gd-edit-standalone.jar"),"-b",str(p)],cwd=tool,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=timeout,encoding="utf-8",errors="replace")
        raw=app.clean(r.stdout)
    (app.ROOT/"skill-diagnostic.txt").write_text(raw,encoding="utf-8")
    if r.returncode or "db not yet loaded" in raw.lower():raise RuntimeError("Skill query failed; existing checkpoints retained. See skill-diagnostic.txt.")
    return raw

def discover_skills(app,c):
    raw=skill_batch_command(app,c,'q recordname~"records/skills/"\n'+"qn\n"*799,600)
    paths={k.lower().replace("\\","/") for k in re.findall(r"(?i)records[\\/]skills[\\/][a-z0-9_./@%\\-]+\.dbr",raw)}
    paths={k for k in paths if ".." not in k and re.fullmatch(r"records/skills/[a-z0-9_./@%-]+\.dbr",k)}
    if not paths:raise RuntimeError("No skill paths recognised. See skill-diagnostic.txt.")
    save_json_file(app.ROOT/"skill-paths.json",sorted(paths|set(skill_paths(app))))
    return skill_status(app)


def ambiguous_skill_paths(raw,keys):
    allowed=set(keys)
    out=set()
    # Consecutive paths followed by an explicit match count are not records.
    for m in re.finditer(r"(?im)((?:^[ \t]*records/[a-z0-9_./@%-]+\.dbr[ \t]*\r?\n)+)[ \t]*\r?\n?[ \t]*(\d+)[ \t]+matches[ \t]*$",raw):
        paths=[p.strip().lower() for p in m.group(1).splitlines()]
        if int(m.group(2))>1 and len(paths)==int(m.group(2)):
            # The requested path is first in the observed gd-edit format.
            # Other paths may be unrelated fuzzy matches.
            if paths[0] in allowed:out.add(paths[0])
    return out


def skill_priority(k):
    if re.search(r"/(?:playerclass[^/]*|mastery[^/]*|devotion[^/]*)/",k):return 0
    if re.search(r"skeleton|hellhound|familiar|blightfiend|petbonus|summon|conjure",k):return 1
    if "/itemskills" in k:return 3
    return 2

def recover_skill_records(app,c,keys):
    # Probe exact query output. A name-only match is not a resolved record.
    raw=skill_batch_command(app,c,"\n".join('q recordname="'+k+'"' for k in keys),360)
    records=parse_batch_records(raw,keys)
    return records


def classify_skill_responses(raw,keys):
    """Map responses by command order only if every prompt-delimited reply validates."""
    blocks=re.split(r"(?m)^>[ \t]*\r?\n",raw)[1:]
    replies=[]
    warmed=False
    for block in blocks:
        body=re.split(r"(?m)^Character:\s+",block,maxsplit=1)[0].strip()
        if not warmed:
            if "Written " in body and "warmup.html" in body:warmed=True
            continue
        if not body:continue
        replies.append(body)
    if not warmed:return {}
    if len(replies)!=len(keys):return {}
    result={}
    for key,body in zip(keys,replies):
        fields=parse_batch_records(body,[key])
        if key in fields:
            result[key]="resolved"
            continue
        m=re.fullmatch(r"(?is)(.*?)\s*(\d+)\s+matches\s*",body)
        if not m:return {}
        paths=[x.strip().lower() for x in m.group(1).splitlines() if x.strip()]
        n=int(m.group(2))
        if n==0 and not paths:
            result[key]="not found"
        elif n>1 and len(paths)==n and key in paths and all(re.fullmatch(r"records/[a-z0-9_./@%() -]+\.dbr",p) and ".." not in p for p in paths):
            result[key]="ambiguous"
        else:return {}
    return result

def resolve_skill_batch(app,c):
    index=skill_index(app);failed=read_json_file(app.ROOT/"skill-failures.json",{})
    keys=sorted([k for k in skill_paths(app) if k not in index and k not in failed and re.fullmatch(r"records/skills/[a-z0-9_./@%-]+\.dbr",k) and ".." not in k],key=lambda k:(skill_priority(k),k))[:100]
    if not keys:return skill_status(app)
    raw=skill_batch_command(app,c,"\n".join("db "+k for k in keys),360)
    records=parse_batch_records(raw,keys)
    # gd-edit fuzzy matching can return unrelated expansion records for every
    # request in a batch. Advance only if every missing requested path occurs
    # in an explicitly ambiguous response. Never import fields from a match list.
    classified=classify_skill_responses(raw,keys)
    ambiguous={k for k,v in classified.items() if v=="ambiguous"}
    absent={k for k,v in classified.items() if v=="not found"}
    missing=set(keys)-set(records)
    if missing-ambiguous-absent:
        # Do not discard exact records merely because another reply is malformed.
        if not records:raise RuntimeError("Unrecognised skill response; checkpoint retained. See skill-diagnostic.txt.")
    # Test exact query once per installation; enable only on actual parsed fields.
    modefile=app.ROOT/"skill-exact-query.json"
    mode=read_json_file(modefile,{})
    if ambiguous and mode.get("supported") is not False:
        probe=sorted(ambiguous)[:100 if mode.get("supported") else 3]
        try:
            recovered=recover_skill_records(app,c,probe)
            records.update(recovered)
            save_json_file(modefile,{"supported":bool(recovered),"tested":len(probe),"resolved":len(recovered)})
        except Exception:
            # Preserve original batch evidence; a failed probe does not prove unsupported.
            pass
    for k in keys:
        if k not in records:
            if k in ambiguous:failed[k]="Ambiguous gd-edit match; exact record statistics unavailable"
            elif k in absent:failed[k]="gd-edit returned zero matches for this requested record"
            # Unknown replies remain pending, not failed or resolved.
            continue
        fields=records[k]
        title=fields.get("skillDisplayName") or fields.get("skillNameTag") or fields.get("skillName") or fields.get("description")
        index[k]={"record":k,"name":title or k.rsplit("/",1)[-1],"named":bool(title),"kind":fields.get("Class",""),"fields":{a:b for a,b in fields.items() if re.match(r"^(skill|character|defensive|offensive|conversion|pet|spawn|summon|bitmap|description|Class)",a) and len(b)<2000}}
    save_json_file(app.ROOT/"skill-index.json",index)
    save_json_file(app.ROOT/"skill-failures.json",failed)
    return skill_status(app)


def extract_skill_artwork(app):
    import json, shutil
    log=(app.ROOT/"sheet-diagnostic.txt").read_text(encoding="utf-8",errors="replace")
    m=re.search(r"(?im)^game directory:\s*\n\s*([^\r\n]+)",log)
    if not m:raise RuntimeError("Generate a native report first.")
    root=Path(m[1].strip());exe=root/"ArchiveTool.exe"
    if not exe.is_file():raise RuntimeError("ArchiveTool not found.")
    cache=app.ROOT/"artwork-cache";cache.mkdir(exist_ok=True)
    if shutil.disk_usage(cache).free<5*1024**3:raise RuntimeError("At least 5 GB free disk space required.")
    converter=shutil.which("texconv")
    if (app.ROOT/"texconv.exe").is_file():converter=str(app.ROOT/"texconv.exe")
    results=[]
    for folder in [root,*sorted(root.glob("gdx*"))]:
        for arc in sorted((folder/"resources").glob("*.arc")):
            if arc.stem.lower() not in ("skills","skill","ui","devotion","devotions"):continue
            check_storage(cache,max(5*1024**3,arc.stat().st_size*3))
            label=("base" if folder==root else folder.name)+"-"+arc.stem.lower()
            dest=cache/label;dest.mkdir(exist_ok=True)
            manifest=dest/"manifest.json"
            stamp=[arc.stat().st_size,arc.stat().st_mtime_ns]
            old=read_json_file(manifest,{})
            if old.get("stamp")==stamp and old.get("failed")==0 and old.get("converted",0)>0:
                results.append(old);continue
            converted=failed=0;examples=[]
            with tempfile.TemporaryDirectory(prefix="skill-art-",dir=cache) as d:
                out=Path(d)
                r=checked_run([str(exe),str(arc),"-extract",str(out)],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=900)
                if r.returncode:raise RuntimeError("ArchiveTool failed for "+label)
                for p in out.rglob("*"):
                    if not p.is_file() or p.suffix.lower()!=".tex":continue
                    try:
                        target=dest/p.relative_to(out).with_suffix(".png")
                        if old.get("stamp")!=stamp or not target.is_file() or not cached_art_ok(target):
                            im=decode_texture(p.read_bytes(),converter);im.thumbnail((256,256))
                            target.parent.mkdir(parents=True,exist_ok=True)
                            temp=target.with_suffix(".repair.png");im.save(temp);temp.replace(target)
                        converted+=1
                    except Exception as exc:
                        failed+=1
                        if len(examples)<10:examples.append({"file":str(p.relative_to(out)),"reason":str(exc)})
            record={"archive":label,"stamp":stamp,"converted":converted,"failed":failed,"examples":examples}
            save_json_file(manifest,record);results.append(record)
    if not results:raise RuntimeError("No supported skill/UI/devotion archives located.")
    return {"archives":results,"indexed":len(skill_art_index(app))}

def skill_art_index(app):
    cache=app.ROOT/"artwork-cache";index={}
    for folder in sorted(cache.glob("*-*")):
        prefix=folder.name.rsplit("-",1)[-1]
        if prefix not in ("skills","skill","ui","devotion","devotions"):continue
        for p in folder.rglob("*.png"):
            key="/".join(p.relative_to(folder).parts).lower()[:-4]+".tex"
            url="/api/artwork/"+"/".join(p.relative_to(cache).parts)
            for k in {key,prefix+"/"+key}:
                index[k]=url
    return index


def enrich_item_links(index,skills):
    for item in index.values():
        stats=item.get("stats") or {}
        links={ (l.get("field"),str(l.get("record","")).lower()):dict(l) for l in item.get("linkedEffects",[]) if isinstance(l,dict)}
        for field,value in stats.items():
            if not re.fullmatch(r"(?:petBonusName|modifierSkillName\d*|itemSkillName\d*|augmentSkillName\d*|modifiedSkillName\d*|augmentMasteryName\d*)",field):continue
            if not isinstance(value,str):continue
            key=value.replace("\\","/").lower()
            if not re.fullmatch(r"records/skills/[a-z0-9_./@%-]+\.dbr",key) or ".." in key:continue
            skill=skills.get(key)
            if not isinstance(skill,dict):continue
            link=links.get((field,key),{"field":field,"record":key})
            if skill.get("named") and not link.get("name"):link["name"]=skill.get("name")
            fields=skill.get("fields") or {}
            if fields:
                link["stats"]={**fields,**(link.get("stats") or {})}
                link.pop("error",None)
                link["source"]="Local skill index"
            links[(field,key)]=link
        if links:item["linkedEffects"]=list(links.values())
    return index


def pet_record_key(value):
    if not isinstance(value,str):return None
    key=value.replace("\\","/").lower()
    return key if re.fullmatch(r"records/[a-z0-9_./@%&-]+\.dbr",key) and ".." not in key and "//" not in key else None

def pet_record_links(fields):
    """Preserve field identity; references are candidates, never inferred attacks."""
    out=[]
    for field,value in fields.items():
        if not isinstance(value,str) or not re.search(r"skill|pet|spawn|summon|creature|character|monster|weapon|anim|attack",field,re.I):continue
        for raw in re.findall(r"(?i)records[\\/][a-z0-9_./@%\\-]+\.dbr",value):
            key=pet_record_key(raw)
            if key and not key.startswith("records/items/"):out.append({"field":field,"record":key})
    return [{"field":a,"record":b} for a,b in sorted({(x["field"],x["record"]) for x in out})]

def pet_seed_records(index):
    """Start with known Cabalist summon candidates and indexed summon classes."""
    seeds=set()
    for key,entry in index.items():
        key=pet_record_key(key)
        if not key or not isinstance(entry,dict):continue
        fields=entry.get("fields") or {}
        if not isinstance(fields,dict):continue
        identity=" ".join(str(x) for x in (key,entry.get("name",""),entry.get("kind",""),fields.get("Class","")))
        if re.search(r"skeleton|hellhound|familiar|blight.?fiend|og.?napesh|revenant|skill.*summon|summon.*skill",identity,re.I):
            seeds.add(key)
    return seeds

def pet_valid_fields(fields):
    if not isinstance(fields,dict):return False
    if fields.get("Class"):return True
    template=fields.get("templateName","")
    return isinstance(template,str) and bool(re.fullmatch(r"database/templates/[a-z0-9_./-]+\.tpl",template.replace("\\","/"),re.I)) and len(fields)>1 and ".." not in template

def pet_pending_priority(key,seeds):
    core=bool(re.search(r"skeleton|hellhound|familiar|raven|blight.?fiend|og.?napesh|revenant",key,re.I)) and "/nonplayerskills/" not in key and "/enemies/" not in key
    return (not core,key not in seeds,key)

def pet_numeric_array(raw):
    if not isinstance(raw,str):return None
    v=raw.strip()
    if v.startswith("[") and v.endswith("]"):v=v[1:-1]
    parts=v.split()
    if not parts or not all(re.fullmatch(r"[+-]?\d+(?:\.\d+)?",p) for p in parts):return None
    values=[float(p) for p in parts]
    return values if all(0<=x<=1e12 for x in values) else None

def pet_spawn_groups(fields):
    groups=[]
    for field in sorted(fields,key=lambda k:int(k[12:] or "1") if re.fullmatch(r"spawnObjects\d*",k) else 999999):
        if not re.fullmatch(r"spawnObjects\d*",field):continue
        suffix=field[len("spawnObjects"):]
        paths=[pet_record_key(raw) for raw in re.findall(r"(?i)records[\\/][a-z0-9_./@%\\-]+\.dbr",fields[field])]
        if not paths:continue
        weights=pet_numeric_array(fields.get("spawnObjectWeights"+suffix))
        groups.append({"field":field,"records":paths,"weights":weights})
    return groups

def pet_rank_preview(groups,rank):
    if type(rank) is not int or rank<1 or not groups:return None
    rows=[]
    for g in groups:
        paths=g["records"];weights=g["weights"]
        if rank>len(paths):return None
        if weights is None:
            if len(groups)!=1:return None
            weight=1.0
        elif len(weights)==len(paths):weight=weights[rank-1]
        else:return None
        rows.append({"group":g["field"],"record":paths[rank-1],"weight":weight})
    total=sum(row["weight"] for row in rows)
    if total<=0:return None
    for row in rows:row["probability"]=row["weight"]/total
    return rows

def pet_effect_evidence(records, creature):
    """Keep ownership, rank and linked buff payloads explicit; never activate by class alone."""
    rows=[]
    for slot,value in creature.items():
        if not re.fullmatch(r"skillName\d+|initialSkillName|buffSelfSkillName|buffOtherSkillName|healSkillName",slot):continue
        key=pet_record_key(value)
        if not key:continue
        fields=records.get(key,{}).get("fields",{})
        cls=fields.get("Class","")
        if not (cls.startswith(("Skill_Passive","Skill_Modifier","Skill_Buff","SkillBuff_")) or not slot.startswith("skillName")):continue
        rank=creature.get("skillLevel"+slot[9:]) if slot.startswith("skillName") else None
        payload=pet_record_key(fields.get("buffSkillName",""))
        linked=records.get(payload,{}).get("fields",{}) if payload else {}
        def stats(source):
            return {k:v for k,v in source.items() if re.match(r"^(offensive|defensive|character|retaliation|conversion|skillActiveDuration|skillCooldown|skillRecharge|skillTargetRadius|weaponDamagePct)",k) and isinstance(v,str)}
        rows.append({"slot":slot,"record":key,"rankExpression":rank,"class":cls,"resolved":bool(fields),"fields":stats(fields),"payloadRecord":payload,"payloadResolved":bool(linked),"payloadClass":linked.get("Class"),"payloadFields":stats(linked)})
    return rows

def boss_candidate_paths(raw):
    paths=set()
    for line in raw.splitlines():
        key=pet_record_key(line.strip())
        if key and re.fullmatch(r"records/(?:xpack[0-9]+/)?creatures/enemies/[a-z0-9_./@%&-]+\.dbr",key):
            if not any(part in key.split("/") for part in ("anm","bio","animations","bios")):
                paths.add(key)
    return sorted(paths)

def boss_record_evidence(key,fields):
    if fields.get("Class")!="Monster":return None
    return {"record":key,"name":fields.get("description") or fields.get("monsterName") or key,"class":"Monster","fields":{k:v for k,v in fields.items() if isinstance(v,str) and len(v)<=16000 and re.match(r"^(character|defensive|monster|difficulty|skillName|skillLevel|controller|charLevel|offensive|racial|templateName)",k)},"effectiveStatsVerified":False}

# Derived metadata only: the original database is always opened read-only.
SEARCH_PROJECTION_SCHEMA=1

def search_source_stamp(path):
    import json
    try:
        if path.with_name(path.name+"-wal").exists():return None
        s=path.stat()
        return json.dumps([SEARCH_PROJECTION_SCHEMA,s.st_size,s.st_mtime_ns,s.st_ctime_ns,s.st_ino])
    except OSError:return None

def search_projection_path(path):
    return path.with_name("dawndesk-search-v1.sqlite")

def projection_valid(path,stamp):
    import sqlite3
    from contextlib import closing
    if stamp is None or not path.is_file():return False
    try:
        with closing(sqlite3.connect(path.resolve().as_uri()+"?mode=ro",uri=True,timeout=.2)) as db:
            row=db.execute("SELECT stamp FROM metadata").fetchone()
            db.execute("SELECT key,layer,name,class FROM records LIMIT 0")
            return row==(stamp,)
    except (sqlite3.Error,OSError):return False

def build_search_projection(source):
    import sqlite3,os
    from contextlib import closing
    stamp=search_source_stamp(source)
    if stamp is None:return False
    dest=search_projection_path(source)
    if projection_valid(dest,stamp):return True
    if sqlite3.sqlite_version_info<(3,35,0):return False
    temp=None
    try:
        fd,name=tempfile.mkstemp(prefix=".dawndesk-search-",suffix=".sqlite",dir=source.parent)
        os.close(fd);temp=Path(name)
        with closing(sqlite3.connect(source.resolve().as_uri()+"?mode=ro",uri=True,timeout=2)) as src, closing(sqlite3.connect(temp)) as db, db:
            src.execute("PRAGMA query_only=ON")
            src.execute("PRAGMA trusted_schema=OFF")
            deadline=time.monotonic()+120
            src.set_progress_handler(lambda:int(time.monotonic()>deadline),1000)
            src.execute("BEGIN")
            db.execute("CREATE TABLE metadata(stamp TEXT NOT NULL)")
            db.execute("CREATE TABLE records(key TEXT PRIMARY KEY, layer TEXT NOT NULL, name TEXT, class TEXT)")
            rows=src.execute("""WITH unique_effective AS MATERIALIZED (
                SELECT key,min(layer) AS layer FROM effective GROUP BY key HAVING count(*)=1
            ) SELECT s.key,s.layer,min(s.name),min(s.class) FROM unique_effective e
              CROSS JOIN source s ON s.key=e.key AND s.layer=e.layer
              WHERE e.layer IN ('base','gdx1','gdx2','gdx3')
              GROUP BY s.key,s.layer HAVING count(*)=1""")
            count=0
            while True:
                batch=rows.fetchmany(2048)
                if not batch:break
                count+=len(batch)
                if count>500000 or time.monotonic()>deadline:raise RuntimeError("Projection limit")
                db.executemany("INSERT INTO records VALUES(?,?,?,?)",batch)
            db.execute("INSERT INTO metadata VALUES(?)",(stamp,))
        if search_source_stamp(source)!=stamp:return False
        os.replace(temp,dest)
        return True
    except (sqlite3.Error,OSError,RuntimeError):return False
    finally:
        if temp is not None:
            try:temp.unlink(missing_ok=True)
            except OSError:pass

def search_projection_loop(app):
    source=app.ROOT/"complete-index"/"grimdawn-index.sqlite"
    while True:
        build_search_projection(source)
        time.sleep(60)

def projected_search_rows(source,query,enemy_only,deadline):
    import sqlite3
    from contextlib import closing
    stamp=search_source_stamp(source)
    dest=search_projection_path(source)
    if stamp is None or not dest.is_file():return None
    try:
        with closing(sqlite3.connect(dest.resolve().as_uri()+"?mode=ro",uri=True,timeout=.2)) as db:
            db.execute("PRAGMA query_only=ON")
            db.execute("PRAGMA trusted_schema=OFF")
            db.set_progress_handler(lambda:int(time.monotonic()>deadline),1000)
            if db.execute("SELECT stamp FROM metadata").fetchone()!=(stamp,):return None
            sql="""SELECT key,layer,substr(name,1,512),class FROM records
                WHERE (instr(lower(coalesce(name,'')),?)>0 OR instr(key,?)>0)"""
            if enemy_only:sql+=" AND class='Monster' AND key LIKE 'records/creatures/enemies/%'"
            rows=db.execute(sql+" ORDER BY key,layer LIMIT 51",(query.replace("_"," "),query.replace(" ","_"))).fetchall()
        if search_source_stamp(source)!=stamp:return None
        return rows
    except sqlite3.Error as exc:
        if getattr(exc,"sqlite_errorcode",None)==sqlite3.SQLITE_INTERRUPT or str(exc).lower()=="interrupted":raise
        # A missing/corrupt derived cache never becomes a successful empty result.
        return None
    except OSError:return None

def complete_search_sql(enemy_only=False):
    # Materialize the small literal candidate set before joining the effective
    # projection; avoid one identity query per returned candidate. Counts cover
    # all layers for effective identity and all source rows for the exact layer.
    sql="""WITH candidates AS MATERIALIZED (
        SELECT key,layer,substr(name,1,512) AS name,class FROM source
        WHERE layer IN ('base','gdx1','gdx2','gdx3')
        AND (instr(lower(coalesce(name,'')),?)>0 OR instr(key,?)>0)"""
    if enemy_only:sql+=" AND class='Monster' AND key LIKE 'records/creatures/enemies/%'"
    return sql+"""), candidate_keys AS MATERIALIZED (SELECT DISTINCT key FROM candidates),
        effective_unique AS (
          SELECT e.key,min(e.layer) AS layer FROM effective e JOIN candidate_keys k ON k.key=e.key
          GROUP BY e.key HAVING count(*)=1
        ), source_unique AS (
          SELECT s.key,s.layer FROM candidate_keys k CROSS JOIN source s ON s.key=k.key
          GROUP BY s.key,s.layer HAVING count(*)=1
        )
        SELECT c.key,c.layer,c.name,c.class FROM candidates c
        JOIN effective_unique e ON e.key=c.key AND e.layer=c.layer
        JOIN source_unique s ON s.key=c.key AND s.layer=c.layer
        ORDER BY c.key,c.layer LIMIT 51"""

def complete_search_failure(status,note):
    return {"available":False,"matches":[],"truncated":False,"verified":False,"status":status,"note":note}

def complete_index_search(app,query,enemy_only=False):
    """Bounded literal search of the effective campaign projection; never write the index."""
    import sqlite3
    from contextlib import closing
    if not isinstance(query,str) or not re.fullmatch(r"[a-zA-Z0-9_ -]{3,48}",query) or len(query.strip())<3:
        raise ValueError("Enter a 3–48 character search fragment.")
    query=query.strip().lower()
    path=app.ROOT/"complete-index"/"grimdawn-index.sqlite"
    if not path.is_file():return complete_search_failure("missing","Optional campaign index is not installed.")
    try:
        deadline=time.monotonic()+2
        rows=projected_search_rows(path,query,enemy_only,deadline)
        if rows is not None:
            matches=[dict(zip(("key","layer","name","class"),row)) for row in rows[:50] if pet_record_key(row[0])==row[0]]
            return {"available":True,"matches":matches,"truncated":len(rows)>50,"verified":False,"status":"ok","searchProjection":"derived","note":"Literal name/path candidates in effective campaign projection; no drop, entitlement or effective-stat claims."}
        with closing(sqlite3.connect(path.resolve().as_uri()+"?mode=ro",uri=True,timeout=2)) as db:
            db.execute("PRAGMA query_only=ON")
            db.execute("PRAGMA trusted_schema=OFF")
            db.set_progress_handler(lambda:int(time.monotonic()>deadline),1000)
            cols={row[1] for row in db.execute("PRAGMA table_info(effective)")}
            source_cols={row[1] for row in db.execute("PRAGMA table_info(source)")}
            if not {"key","layer"}<=cols or not {"key","layer","name","class"}<=source_cols:
                return complete_search_failure("schema","Unsupported campaign projection schema.")
            if sqlite3.sqlite_version_info<(3,35,0):
                return complete_search_failure("schema","Search requires SQLite 3.35 or newer.")
            rows=db.execute(complete_search_sql(enemy_only),(query.replace("_"," "),query.replace(" ","_"))).fetchall()
            matches=[dict(zip(("key","layer","name","class"),row)) for row in rows[:50] if pet_record_key(row[0])==row[0]]
            return {"available":True,"matches":matches,"truncated":len(rows)>50,"verified":False,"status":"ok","searchProjection":"source","note":"Literal name/path candidates in effective campaign projection; no drop, entitlement or effective-stat claims."}
    except sqlite3.Error as exc:
        code=getattr(exc,"sqlite_errorcode",None)
        if code==sqlite3.SQLITE_INTERRUPT or str(exc).lower()=="interrupted":
            return complete_search_failure("timeout","Search exceeded its two-second SQL budget. Retry or narrow the search; no absence conclusion.")
        if code is not None and code&255 in (sqlite3.SQLITE_BUSY,sqlite3.SQLITE_LOCKED):
            return complete_search_failure("busy","Local database is busy. Retry after indexing completes.")
        return complete_search_failure("unreadable","Local campaign index unreadable or incompatible.")
    except OSError:return complete_search_failure("unreadable","Local campaign index unreadable.")

def complete_index_query(app,key):
    """Optional local campaign projection. Never create or mutate the supplied database."""
    import sqlite3
    if not isinstance(key,str) or not pet_record_key(key):raise ValueError("Invalid exact record path.")
    key=pet_record_key(key)
    path=app.ROOT/"complete-index"/"grimdawn-index.sqlite"
    if not path.is_file():return {"available":False,"record":key,"note":"Optional complete index not installed; existing JSON caches remain available."}
    from contextlib import closing
    try:
        with closing(sqlite3.connect(path.resolve().as_uri()+"?mode=ro",uri=True,timeout=2)) as db:
            db.execute("PRAGMA query_only=ON")
            db.execute("PRAGMA trusted_schema=OFF")
            deadline=time.monotonic()+2
            db.set_progress_handler(lambda:int(time.monotonic()>deadline),1000)
            # Discover projection columns rather than assuming a particular effective view layout.
            cols={r[1] for r in db.execute("PRAGMA table_info(effective)")}
            if not {"key","layer"}<=cols:return {"available":False,"record":key,"note":"Unsupported effective projection schema; existing caches retained."}
            rows=db.execute("SELECT s.key,s.layer,s.name,s.class FROM effective e JOIN source s ON s.key=e.key AND s.layer=e.layer WHERE e.key=? AND s.layer IN ('base','gdx1','gdx2','gdx3') LIMIT 2",(key,)).fetchall()
            if len(rows)!=1:return {"available":True,"record":key,"match":None,"ambiguous":len(rows)>1,"verified":False}
            row=rows[0]
            links=db.execute("SELECT source,field,ordinal,kind FROM edges WHERE target=? ORDER BY source,field,ordinal LIMIT 101",(key,)).fetchall()
            return {"available":True,"record":key,"match":dict(zip(("key","layer","name","class"),row)),"references":[dict(zip(("source","field","ordinal","kind"),r)) for r in links[:100]],"truncated":len(links)>100,"verified":False,"note":"Campaign projection and raw reference evidence only, not drop rates or effective combat values."}
    except (sqlite3.Error,OSError):
        return {"available":False,"record":key,"note":"Optional complete index unreadable or incompatible; existing caches retained."}

def acquisition_edge_role(source,cls,field):
    """Conservative classification of raw reference edges, not drop eligibility."""
    if re.fullmatch(r"lootName\d+",field,re.I) and re.search(r"loot",cls,re.I):return "loot-entry"
    if cls=="Monster" and re.search(r"loot",field,re.I):return "enemy-loot-reference"
    if re.search(r"vendor|merchant",cls,re.I):return "vendor-reference"
    if re.search(r"recipe|formula|blueprint",cls,re.I):return "recipe-reference"
    return "other-reference"

def complete_acquisition(app,key):
    import sqlite3
    from contextlib import closing
    if not isinstance(key,str) or len(key)>512 or not pet_record_key(key):raise ValueError("Invalid record")
    key=pet_record_key(key)
    unavailable={"available":False,"record":key,"chains":[],"limited":True,"verified":False}
    path=app.ROOT/"complete-index"/"grimdawn-index.sqlite"
    if not path.is_file():return unavailable
    try:
        with closing(sqlite3.connect(path.resolve().as_uri()+"?mode=ro",uri=True,timeout=2)) as db:
            db.execute("PRAGMA query_only=ON")
            db.execute("PRAGMA trusted_schema=OFF")
            deadline=time.monotonic()+2
            db.set_progress_handler(lambda:int(time.monotonic()>deadline),1000)
            def exact(k):
                rows=db.execute("""SELECT s.key,s.layer,substr(s.name,1,512),s.class FROM effective e
                   JOIN source s ON s.key=e.key AND s.layer=e.layer WHERE e.key=? LIMIT 2""",(k,)).fetchall()
                return rows[0] if len(rows)==1 and rows[0][1] in ("base","gdx1","gdx2","gdx3") else None
            if not exact(key):return {**unavailable,"available":True,"missingOrAmbiguous":True}
            chains=[];queue=[(key,[])];limited=False;adjacency={};identities={};expanded_paths=0;seen_chains=set()
            while queue and len(chains)<120 and expanded_paths<80:
                target,chain=queue.pop(0)
                expanded_paths+=1
                if target not in adjacency:
                    if len(adjacency)>=40:
                        limited=True
                        continue
                    rows=db.execute("SELECT DISTINCT source,field,ordinal,kind FROM edges WHERE target=? ORDER BY source,field,ordinal LIMIT 41",(target,)).fetchall()
                    if len(rows)>40:limited=True
                    adjacency[target]=rows[:40]
                rows=adjacency[target]
                for source,field,ordinal,kind in rows[:40]:
                    if len(chains)>=120:limited=True;break
                    if not isinstance(source,str) or pet_record_key(source)!=source or source==key or source in [x["source"] for x in chain]:continue
                    if source not in identities:identities[source]=exact(source)
                    identity=identities[source]
                    if not identity or not isinstance(field,str) or not isinstance(identity[3],str):continue
                    role=acquisition_edge_role(source,identity[3],field)
                    edge={"source":source,"target":target,"layer":identity[1],"name":identity[2],"class":identity[3],"field":field,"ordinal":ordinal,"kind":kind,"role":role}
                    next_chain=chain+[edge]
                    signature=tuple((e['source'],e['target'],e['field'],e['ordinal'],e['kind']) for e in next_chain)
                    if signature in seen_chains:continue
                    seen_chains.add(signature)
                    chains.append(next_chain)
                    if role=="loot-entry":
                        if len(next_chain)<4:queue.append((source,next_chain))
                        else:limited=True
            return {"available":True,"record":key,"chains":chains,"limited":limited or bool(queue),"verified":False,"note":"Raw reverse references only. Edge layer provenance is not established by this projection; enemy access, active tier, difficulty and drop probability are unverified."}
    except (sqlite3.Error,OSError,TypeError):return unavailable

def boss_alias_records(fragment):
    # Exact campaign identities established by local index evidence; no inferred expansion aliases.
    root="records/creatures/enemies/boss&quest/"
    aliases={"salazar":[root+"cultistdungeon_sectleader.dbr"],
             "warden":[root+"warden01.dbr",root+"warden02.dbr"],
             "warden_krieg":[root+"warden01.dbr",root+"warden02.dbr"]}
    return aliases.get(fragment,[])

def boss_record_query(app,c,query):
    # Restrict query input to simple literal name fragments; no arbitrary gd-edit commands.
    if not isinstance(query,str) or not re.fullmatch(r"[a-zA-Z0-9_ -]{3,48}",query):raise ValueError("Enter a 3–48 character record-name fragment.")
    fragment=query.strip().lower().replace(" ","_")
    if len(fragment)<3:raise ValueError("Search fragment too short.")
    paths=boss_alias_records(fragment)
    if not paths:
        indexed=complete_index_search(app,query,enemy_only=True)
        paths=[row['key'] for row in indexed['matches']]
    if not paths:
        raw=skill_batch_command(app,c,'q recordname~"'+fragment+'"\n'+"qn\n"*20,360)
        paths=boss_candidate_paths(raw)
    keys=paths[:20]
    parsed=parse_batch_records(skill_batch_command(app,c,"\n".join("db "+key for key in keys),360),keys) if keys else {}
    models=[row for k in keys if (row:=boss_record_evidence(k,parsed.get(k,{}))) is not None]
    return {"schema":1,"query":fragment,"candidates":len(paths),"checked":len(keys),"models":models,"limited":True,"note":"Exact known campaign aliases, indexed display-name candidates or bounded record-name search, not a comprehensive boss catalogue. Monster records are candidates, not verified bosses. Effective level and difficulty statistics are not calculated."}

def pet_combat_models(data):
    """Exact root -> creature -> attack evidence; never assume array index or frequency."""
    records=data.get("records",{})
    models=[]
    for key,entry in sorted(records.items()):
        f=entry.get("fields",{})
        if f.get("Class") not in ("Skill_SpawnPet","Skill_TargetedSpawnPet"):continue
        if not (key.startswith(("records/skills/playerclass03/","records/skills/playerclass08/")) or "summonrevenantognapesh" in key):continue
        groups=pet_spawn_groups(f)
        variants=[]
        for path in dict.fromkeys(p for g in groups for p in g["records"]):
            if not path:continue
            creature=records.get(path,{}).get("fields",{})
            if creature.get("Class") not in ("Pet","PetPlayerScaling"):
                variants.append({"record":path,"resolved":False});continue
            attacks={}
            for slot,value in creature.items():
                if not re.fullmatch(r"(?:attackSkillName|specialAttack\d*SkillName|dyingSkillName|buffSelfSkillName|buffOtherSkillName|healSkillName)",slot,re.I):continue
                target=pet_record_key(value)
                if not target:continue
                attack=records.get(target,{}).get("fields",{})
                row=attacks.setdefault(target,{"record":target,"slots":[],"resolved":bool(attack),"class":attack.get("Class"),"fields":{k:v for k,v in attack.items() if re.match(r"^(offensive|skillCooldown|skillRecharge|skillActiveDuration|skillWeaponDamage|weaponDamagePct|conversion)",k)},"rankExpressions":[]})
                row["slots"].append(slot)
                prefix=slot[:-len("SkillName")]
                row.setdefault("slotEvidence",{})[slot]={k:creature[k] for k in (prefix+"Chance",prefix+"Delay",prefix+"Range",prefix+"Timeout") if k in creature}
            for slot,value in creature.items():
                m=re.fullmatch(r"skillName(\d+)",slot)
                if m and pet_record_key(value) in attacks:
                    attacks[pet_record_key(value)]["rankExpressions"].append({"slot":m[1],"expression":creature.get("skillLevel"+m[1])})
            skillEvidence=[{"slot":slot,"record":pet_record_key(value),"rankExpression":creature.get("skillLevel"+slot[9:]),"class":records.get(pet_record_key(value),{}).get("fields",{}).get("Class")} for slot,value in creature.items() if re.fullmatch(r"skillName\d+",slot) and pet_record_key(value)]
            variants.append({"effectEvidence":pet_effect_evidence(records,creature),"skillEvidence":skillEvidence,"record":path,"resolved":True,"name":creature.get("description"),"scalingClass":creature.get("Class"),"attackSpeedRaw":creature.get("characterAttackSpeed"),"animationRecord":creature.get("charAnimationTableName"),"attacks":list(attacks.values()),"basicAttackTimingKnown":False})
        models.append({"spawnGroups":groups,"rankPreviews":[{"entry":i,"variants":pet_rank_preview(groups,i)} for i in range(1,max((len(g["records"]) for g in groups),default=0)+1)],"record":key,"name":f.get("skillDisplayName") or f.get("skillNameTag") or key,"petLimitRaw":f.get("petLimit"),"variants":variants})
    return {"schema":1,"models":models,"note":"Exact explicit attack slots only. Variant selection, basic weapon attacks, rank expressions, effective damage and timing remain unresolved."}

def pet_root_candidates(paths):
    """Only mastery-root candidates, not creature variants or enemy summons."""
    return sorted({k for raw in paths if (k:=pet_record_key(raw)) and re.fullmatch(r"records/skills/playerclass(?:03|08)/[^/]+\.dbr",k)})

def pet_direct_root_paths(raw):
    # Match standalone database record headers, not embedded field references.
    paths=set()
    for match in re.finditer(r"(?im)^[ \t]*(records[\\/]skills[\\/]playerclass(?:03|08)[\\/][a-z0-9_./@%\\-]+\.dbr)[ \t]*$",raw):
        key=pet_record_key(match.group(1))
        if key and "/pets/" not in key and "/skillmodifiers/" not in key:
            paths.add(key)
    return sorted(paths)

def pet_root_discovery(app,c):
    path=app.ROOT/"pet-combat-index.json"
    data=read_json_file(path,{})
    if not isinstance(data,dict) or data.get("schema")!=1:
        raise RuntimeError("Complete initial pet extraction first.")
    records=data["records"]; failures=data["failures"]
    # Use existing discovered paths, including previously unresolved skill entries.
    if data.get("rootDirectSchema")!=1:
        # Fresh narrowly scoped discovery: the previous global index missed roots.
        found=set()
        for mastery in ("03","08"):
            raw=skill_batch_command(app,c,'q recordname~"records/skills/playerclass'+mastery+'/"\n'+"qn\n"*100,360)
            paths=pet_direct_root_paths(raw)
            matching={k for k in paths if k.startswith("records/skills/playerclass"+mastery+"/")}
            if not matching:raise RuntimeError("Direct mastery query returned no candidate headers for class "+mastery+". Existing checkpoint retained.")
            found.update(matching)
        data["rootDirectCandidates"]=sorted(found)
        data["rootDirectSchema"]=1
        # Recheck formerly ambiguous paths once, with the newly discovered set.
        data["rootChecked"]=[]
        data["rootUnresolved"]={}
        save_json_file(path,data)
    candidates=sorted(set(pet_root_candidates(skill_paths(app)))|set(data["rootDirectCandidates"]))
    if not candidates:raise RuntimeError("No mastery root candidates discovered.")
    checked=set(data.get("rootChecked",[]))
    keys=[k for k in candidates if k not in checked][:40]
    if not keys:return {**pet_combat_status(app),"rootCandidates":len(candidates),"rootRemaining":0,"rootChecked":len(set(candidates)&checked)}
    raw=skill_batch_command(app,c,"\n".join("db "+k for k in keys),360)
    parsed=parse_batch_records(raw,keys)
    classified=classify_skill_responses(raw,keys)
    ambiguous=[k for k in keys if classified.get(k)=="ambiguous"]
    if ambiguous:
        try:parsed.update(recover_skill_records(app,c,ambiguous))
        except Exception:pass
    pending=set(data["pending"]);seeds=set(data["seeds"])
    before=len(checked)
    for key in keys:
        fields=parsed.get(key)
        if not pet_valid_fields(fields):
            if classified.get(key) in ("ambiguous","not found"):
                checked.add(key)
                data.setdefault("rootUnresolved",{})[key]=classified[key]
            continue
        checked.add(key)
        if fields.get("Class") not in ("Skill_SpawnPet","Skill_TargetedSpawnPet"):continue
        fields={k:v for k,v in fields.items() if isinstance(v,str) and len(v)<=16000}
        links=pet_record_links(fields)
        records[key]={"record":key,"fields":fields,"links":links}
        failures.pop(key,None)
        seeds.add(key)
        pending.update(x["record"] for x in links)
    if len(checked)==before:raise RuntimeError("No mastery root queries resolved; checkpoint retained. See skill-diagnostic.txt.")
    data.update(seeds=sorted(seeds),pending=sorted(pending-set(records)-set(failures)),rootChecked=sorted(checked))
    save_json_file(path,data)
    return {**pet_combat_status(app),"rootCandidates":len(candidates),"rootRemaining":len(set(candidates)-checked),"rootChecked":len(set(candidates)&checked)}

def pet_combat_status(app):
    data=read_json_file(app.ROOT/"pet-combat-index.json",{})
    if not isinstance(data,dict):data={}
    records=data.get("records",{})
    seeds=data.get("seeds",[])
    failures=data.get("failures",{})
    pending=data.get("pending",[])
    return {"schema":1,"seeds":len(seeds),"resolved":len(records),"remaining":len(pending),"failed":len(failures),"examples":[{"record":k,"class":(v.get("fields",{}).get("Class") or v.get("fields",{}).get("templateName","")),"links":len(v.get("links",[]))} for k,v in sorted(records.items())[:12]],"note":"Raw record evidence only. Attack identity, rank arrays, animation duration and effective DPS are not established."}

def pet_combat_batch(app,c):
    path=app.ROOT/"pet-combat-index.json"
    previous=read_json_file(path,{})
    if not isinstance(previous,dict) or previous.get("schema")!=1:previous={}
    records=previous.get("records",{})
    failures=previous.get("failures",{})
    seeds=set(previous.get("seeds",[]))|pet_seed_records(skill_index(app))
    if not seeds:raise RuntimeError("No summon seed records found. Build the local skill index first.")
    pending=set(previous.get("pending",[]))|seeds
    # Resume a bounded traversal. Keep unresolved exact paths visible, including
    # references to creature and skill records outside records/skills/.
    pending={k for k in pending if pet_record_key(k)==k and k not in records and k not in failures}
    keys=sorted(pending,key=lambda k:pet_pending_priority(k,seeds))[:40]
    if not keys:return pet_combat_status(app)
    raw=skill_batch_command(app,c,"\n".join("db "+k for k in keys),360)
    parsed=parse_batch_records(raw,keys)
    classified=classify_skill_responses(raw,keys)
    ambiguous=[k for k in keys if classified.get(k)=="ambiguous"]
    if ambiguous:
        try:parsed.update(recover_skill_records(app,c,ambiguous))
        except Exception:pass
    progressed=0
    for key in keys:
        fields=parsed.get(key)
        if pet_valid_fields(fields):
            # Keep raw arrays and asset references unchanged. No rank guessing.
            fields={k:v for k,v in fields.items() if isinstance(v,str) and len(v)<=16000}
            links=pet_record_links(fields)
            records[key]={"record":key,"fields":fields,"links":links}
            pending.update(x["record"] for x in links)
            progressed+=1
        elif classified.get(key) in ("ambiguous","not found"):
            failures[key]=classified[key]
            progressed+=1
    pending={k for k in pending if k not in records and k not in failures}
    if not progressed:raise RuntimeError("No exact pet records resolved; existing checkpoint retained. See skill-diagnostic.txt.")
    save_json_file(path,{**previous,"schema":1,"seeds":sorted(seeds),"records":records,"failures":failures,"pending":sorted(pending)})
    return pet_combat_status(app)

def database_health(app):
    items=read_item_index(app)
    linked=0;resolved=0
    for item in items.values():
        for l in item.get("linkedEffects",[]):
            linked+=1
            if l.get("stats") and not l.get("error"):resolved+=1
    return {"items":len(items),"skills":len(skill_index(app)),"linked":linked,"resolvedLinks":resolved,"itemStatus":bulk_status(app),"skillStatus":skill_status(app)}

def client_disconnected(exc):
    # Restrict suppression to connection termination, not arbitrary I/O errors.
    return isinstance(exc,(BrokenPipeError,ConnectionResetError,ConnectionAbortedError)) or (
        isinstance(exc,OSError) and getattr(exc,"winerror",None) in (10053,10054))

def live_update_handler(app, updater=None):
    import threading
    if updater is None:
        import update_ui as updater
    from urllib.parse import urlparse
    update_lock = threading.Lock()
    sheet_lock = threading.Lock()
    art_lock = threading.Lock()
    config = {}
    original_export = app.run_export
    def remember_config(c):
        config.update({"tool":c["tool"],"save":c["save"]})
        return original_export(c)
    app.run_export = remember_config
    class LiveHandler(app.Handler):
        def send(self,*args,**kwargs):
            try:
                return super().send(*args,**kwargs)
            except OSError as exc:
                if not client_disconnected(exc):raise
                self.close_connection=True
                return None
        def do_GET(self):
            from urllib.parse import unquote
            path=urlparse(self.path).path
            if path== '/api/artwork-index':return self.send(artwork_index(app))
            if path== '/api/item-index':return self.send(read_item_index(app))
            if path== '/api/discovered-records':return self.send(discovered_records(app))
            if path== '/api/bulk-status':return self.send(bulk_status(app))
            if path== '/api/pet-combat-models':return self.send(pet_combat_models(read_json_file(app.ROOT/"pet-combat-index.json",{})))
            if path== '/api/pet-combat-status':return self.send({**pet_combat_status(app),"backendVersion":VERSION})
            if path== '/api/backend-identity':return self.send({"backendVersion":VERSION,"petCombat":True,"desktop":True})
            if path== '/api/skill-status':return self.send(skill_status(app))
            if path== '/api/skill-index':return self.send(skill_index(app))
            if path== '/api/mastery-discovery':return self.send(mastery_discovery(app))
            if path== '/api/mastery-skill-curves':
                from urllib.parse import parse_qs
                return self.send(mastery_skill_curves(app,parse_qs(urlparse(self.path).query).get('record',[''])[0]))
            if path== '/api/database-health':return self.send(database_health(app))
            if path== '/api/auxiliary-item-index':return self.send(read_json_file(app.ROOT/'auxiliary-item-index.json',{}))
            if path== '/api/blueprint-status':return self.send(blueprint_status(app))
            if path== '/api/complete-acquisition':
                from urllib.parse import parse_qs
                key=parse_qs(urlparse(self.path).query).get("record",[""])[0]
                try:return self.send(complete_acquisition(app,key))
                except ValueError:return self.send({"available":False,"chains":[],"note":"Invalid exact record."})
            if path== '/api/complete-index-search':
                from urllib.parse import parse_qs
                query=parse_qs(urlparse(self.path).query).get("q",[""])[0]
                try:result=complete_index_search(app,query)
                except ValueError:return self.send(complete_search_failure("invalid","Invalid search fragment."))
                return self.send(result)
            if path== '/api/complete-index-record':
                from urllib.parse import parse_qs
                key=parse_qs(urlparse(self.path).query).get("record",[""])[0]
                if len(key)>512 or not pet_record_key(key):return self.send({"available":False,"note":"Invalid exact record path."})
                return self.send(complete_index_query(app,key))
            if path== '/api/blueprint-evidence':return self.send(blueprint_evidence(app))
            if path== '/api/blueprint-index':return self.send(complete_blueprint_index(app))
            if path== '/api/storage-status':return self.send(storage_status(app))
            if path== '/api/skill-art-index':return self.send(skill_art_index(app))
            if path.startswith('/api/artwork/'):
                root=(app.ROOT/'artwork-cache').resolve();p=(root/unquote(path[len('/api/artwork/'):])).resolve()
                if not p.is_relative_to(root) or p.suffix.lower()!='.png' or not p.is_file():return self.send_error(404)
                content=p.read_bytes();self.send_response(200);self.send_header('Content-Type','image/png');self.send_header('Content-Length',str(len(content)));self.end_headers();self.wfile.write(content);return
            return super().do_GET()
        def do_POST(self):
            if urlparse(self.path).path not in ("/api/update-ui","/api/character-sheet","/api/weapon-diagnostic","/api/texture-diagnostic","/api/extract-artwork","/api/db-record","/api/discover-items","/api/bulk-resolve","/api/bulk-retry","/api/skill-discover","/api/skill-resolve","/api/skill-retry","/api/skill-art-extract","/api/blueprint-resolve","/api/blueprint-retry","/api/pet-combat-resolve","/api/pet-root-discover","/api/boss-record-search"):
                return super().do_POST()
            if (self.headers.get("Host") not in ("127.0.0.1:8765","localhost:8765")
                or self.headers.get("Origin") not in ("http://127.0.0.1:8765","http://localhost:8765")
                or self.headers.get("Content-Type") != "application/json"):
                return self.send_error(403)
            path=urlparse(self.path).path
            if path in ("/api/boss-record-search","/api/db-record"):
                import json
                try:
                    length=int(self.headers.get("Content-Length","0"))
                    valid=0<length<=(1024 if path=="/api/boss-record-search" else 2048)
                    payload=json.loads(self.rfile.read(length)) if valid else None
                except (ValueError,TypeError):
                    payload=None
                if not isinstance(payload,dict):return self.send_error(400)
                if path=="/api/db-record" and not isinstance(payload.get("record",""),str):return self.send_error(400)
                def query():
                    if not config:raise RuntimeError("Sync your character first.")
                    if path=="/api/boss-record-search":return boss_record_query(app,dict(config),payload.get("query"))
                    return {"item":lookup_game_record(app,dict(config),payload.get("record",""))}
                return self.run_json_operation(query,sheet_lock,busy="Database busy; retry after active processing.")
            if self.headers.get("Content-Length") != "2" or self.rfile.read(2) != b"{}":
                return self.send_error(400)
            def require_config():
                if not config:raise RuntimeError("Sync your character first.")
                return dict(config)
            def retry_file(filename,status):
                require_config()
                save_json_file(app.ROOT/filename,{})
                return status(app)
            operations={
                "/api/pet-combat-resolve":(lambda:pet_combat_batch(app,require_config()),sheet_lock,None),
                "/api/pet-root-discover":(lambda:pet_root_discovery(app,require_config()),sheet_lock,None),
                "/api/skill-discover":(lambda:discover_skills(app,require_config()),sheet_lock,120),
                "/api/skill-resolve":(lambda:resolve_skill_batch(app,require_config()),sheet_lock,120),
                "/api/skill-retry":(lambda:retry_file("skill-failures.json",skill_status),sheet_lock,120),
                "/api/blueprint-resolve":(lambda:resolve_blueprints(app,require_config()),sheet_lock,None),
                "/api/blueprint-retry":(lambda:retry_file("blueprint-failures.json",blueprint_status),sheet_lock,None),
                "/api/bulk-resolve":(lambda:bulk_resolve(app,require_config()),sheet_lock,120),
                "/api/bulk-retry":(lambda:retry_file("bulk-item-failures.json",bulk_status),sheet_lock,120),
                "/api/discover-items":(lambda:discover_items(app,require_config()),sheet_lock,120),
                "/api/skill-art-extract":(lambda:extract_skill_artwork(app),art_lock,None),
                "/api/extract-artwork":(lambda:extract_artwork(app),art_lock,None),
                "/api/texture-diagnostic":(lambda:texture_diagnostic(app),None,None),
                "/api/weapon-diagnostic":(lambda:weapon_diagnostic(app,require_config()),sheet_lock,None),
                "/api/character-sheet":(lambda:character_sheet(app,require_config(),None),sheet_lock,None),
            }
            if path in operations:
                operation,lock,timeout=operations[path]
                return self.run_json_operation(operation,lock,timeout)
            def update():
                target=app.ROOT/"index.html"
                before=target.read_bytes()
                updater.update()
                changed=before!=target.read_bytes()
                return {"changed":changed,"message":"Interface updated." if changed else "Interface is already up to date."}
            return self.run_json_operation(update,update_lock,busy="An update is already running.",failure="Update failed. Check your connection and try again.")
        def run_json_operation(self,operation,lock=None,timeout=None,busy="Another operation is running; retry.",failure=None):
            # Build exactly one response; transport errors are not operation errors.
            acquired=lock is None or (lock.acquire(blocking=False) if timeout is None else lock.acquire(timeout=timeout))
            if not acquired:return self.send({"ok":False,"message":busy})
            try:
                payload={"ok":True,**operation()}
            except Exception as exc:
                payload={"ok":False,"message":failure or str(exc)}
            finally:
                if lock is not None:lock.release()
            return self.send(payload)
    return LiveHandler


def mobile_handler():
    from http.server import BaseHTTPRequestHandler
    from urllib.request import urlopen
    from urllib.parse import urlsplit
    import json
    allowed={"/","/index.html","/api/state","/api/item-index","/api/artwork-index","/api/discovered-records","/api/bulk-status","/api/skill-status","/api/skill-index","/api/skill-art-index","/api/database-health"}
    class MobileHandler(BaseHTTPRequestHandler):
        def do_GET(self):
            path=urlsplit(self.path).path
            if path not in allowed and not path.startswith("/api/artwork/"):
                return self.send_error(404)
            try:
                with urlopen("http://127.0.0.1:8765"+path,timeout=60) as r:
                    content=r.read()
                    mime=r.headers.get("Content-Type","application/octet-stream")
                if path=="/api/state":
                    data=json.loads(content)
                    data["raw"]=""
                    data["error"]=""
                    data["config"]={"save":str(data.get("data",{}).get("character",{}).get("name","character")),"tool":"","interval":20}
                    data["mobileReadOnly"]=True
                    content=json.dumps(data,ensure_ascii=False).encode("utf-8")
            except Exception:
                return self.send_error(502,"Local DawnDesk unavailable")
            try:
                self.send_response(200)
                self.send_header("Content-Type",mime)
                self.send_header("Content-Length",str(len(content)))
                self.send_header("Cache-Control","no-store")
                self.send_header("X-Content-Type-Options","nosniff")
                self.end_headers()
                self.wfile.write(content)
            except OSError as exc:
                if not client_disconnected(exc):raise
                self.close_connection=True
        def do_POST(self):
            self.send_error(403,"Phone access is read-only; use the desktop for maintenance.")
    return MobileHandler

def main():
    import app
    configure_workspace(app)
    install(app)
    server=app.ThreadingHTTPServer(("127.0.0.1",8765),live_update_handler(app))
    monitor=attach_quest_monitor(app)
    app.threading.Thread(target=monitor.loop,args=(request_local_refresh,),daemon=True).start()
    app.threading.Thread(target=search_projection_loop,args=(app,),daemon=True).start()
    app.threading.Thread(target=app.worker,daemon=True).start()
    app.webbrowser.open("http://127.0.0.1:8765")
    try:
        mobile=app.ThreadingHTTPServer(("127.0.0.1",8766),mobile_handler())
        app.threading.Thread(target=mobile.serve_forever,daemon=True).start()
        print("Read-only phone gateway available on localhost:8766. Optional Tailscale Serve setup in Guide.")
    except OSError:
        print("Phone gateway unavailable: port 8766 is busy.")
    print("DawnDesk backend "+VERSION+" running on 127.0.0.1:8765. Ctrl+C to stop.",flush=True)
    print("Pet combat API: http://127.0.0.1:8765/api/pet-combat-status",flush=True)
    server.serve_forever()

if __name__=="__main__":
    if "--self-test" in sys.argv:
        sample="inventory-sacks/0/inventory-items/3\nTest Ring\n  +10% Damage\nCharacter: Haai\n"
        assert ("Inventory bag 1",3) in parse_details(sample)
        assert requests([{"fields":{"basename":"records/items/gearaccessories/rings/a.dbr"},"location":"Inventory bag 1","index":3}])==["show inventory-sacks/0/inventory-items/3"]
        assert pet_record_key("records\\creatures\\pets\\test.dbr")=="records/creatures/pets/test.dbr"
        assert pet_record_key("records/../test.dbr") is None
        assert pet_record_links({"spawnObjects":"records/creatures/pets/test.dbr","skillName1":"records/skills/pets/hit.dbr","description":"records/skills/no.dbr"})==[{"field":"skillName1","record":"records/skills/pets/hit.dbr"},{"field":"spawnObjects","record":"records/creatures/pets/test.dbr"}]
        assert pet_seed_records({"records/skills/test.dbr":{"name":"Raise Skeletons","fields":{}},"records/skills/other.dbr":{"name":"Other","fields":{}}})=={"records/skills/test.dbr"}
        assert pet_valid_fields({"templateName":"database/templates/characterattributeequations.tpl","characterLife":"charLevel*9"})
        assert pet_valid_fields({"templateName":"database/templates/petbonus.tpl","offensiveTotalDamageModifier":"18.0"})
        assert pet_valid_fields({"templateName":"database/templates/charanimationtable.tpl","dHandedAttackAnimSpeed1":"1.0"})
        assert not pet_valid_fields({"templateName":"database/templates/petbonus.tpl"})
        assert not pet_valid_fields({"description":"unverified"})
        assert pet_pending_priority("records/skills/playerclass03/pets/bio_hellhound_01.dbr",set()) < pet_pending_priority("records/creatures/enemies/bios/bio_other.dbr",set())
        fixture={"records":{"records/skills/playerclass03/summon.dbr":{"fields":{"Class":"Skill_SpawnPet","spawnObjects":"records/pet.dbr"}},"records/pet.dbr":{"fields":{"Class":"Pet","specialAttackSkillName":"records/hit.dbr","dyingSkillName":"records/hit.dbr","skillName1":"records/hit.dbr","skillLevel1":"1"}},"records/hit.dbr":{"fields":{"Class":"Skill_AttackWeapon","offensiveFireMin":"10"}}}}
        model=pet_combat_models(fixture)["models"][0]["variants"][0]
        assert len(model["attacks"])==1 and len(model["attacks"][0]["slots"])==2
        assert model["attacks"][0]["fields"]["offensiveFireMin"]=="10"
        assert model["attacks"][0]["rankExpressions"][0]["expression"]=="1"
        assert not model["basicAttackTimingKnown"]
        groups=pet_spawn_groups({"spawnObjects":"[\"records/a.dbr\" \"records/b.dbr\"]","spawnObjects2":"[\"records/c.dbr\" \"records/d.dbr\"]","spawnObjectWeights":"[85 80]","spawnObjectWeights2":"[15 20]"})
        assert len(groups)==2 and pet_rank_preview(groups,2)[1]["record"]=="records/d.dbr"
        assert pet_rank_preview(groups,1)[0]["probability"]==0.85
        assert pet_rank_preview(groups,3) is None
        assert pet_numeric_array("[1 invalid]") is None
        effect_fixture={"records/p.dbr":{"fields":{"Class":"Skill_BuffRadiusToggled","buffSkillName":"records/b.dbr"}},"records/b.dbr":{"fields":{"Class":"SkillBuff_Passive","offensiveFireModifier":"[10 20]"}}}
        effect=pet_effect_evidence(effect_fixture,{"skillName1":"records/p.dbr","skillLevel1":"0"})[0]
        assert effect["rankExpression"]=="0" and effect["payloadFields"]["offensiveFireModifier"]=="[10 20]"
        assert effect["payloadResolved"]
        assert boss_candidate_paths("records/creatures/enemies/boss/test.dbr\n  description: records/creatures/enemies/other.dbr\nrecords/creatures/enemies/anm/test.dbr\n")==["records/creatures/enemies/boss/test.dbr"]
        import sqlite3,types
        from contextlib import closing
        with tempfile.TemporaryDirectory() as folder:
            app_fixture=types.SimpleNamespace(ROOT=Path(folder))
            key="records/items/test.dbr"
            assert not complete_index_query(app_fixture,key)["available"]
            target=app_fixture.ROOT/"complete-index"
            target.mkdir()
            with closing(sqlite3.connect(target/"grimdawn-index.sqlite")) as db, db:
                db.executescript("CREATE TABLE source(key,layer,name,class); CREATE TABLE effective(key,layer); CREATE TABLE edges(source,field,ordinal,target,kind);")
                db.executemany("INSERT INTO source VALUES(?,?,?,?)",[(key,"base","Old","Item"),(key,"gdx3","Current","Item")])
                db.execute("INSERT INTO effective VALUES(?,?)",(key,"gdx3"))
                db.execute("INSERT INTO edges VALUES(?,?,?,?,?)",("records/test.dbr","item",0,key,"dbr"))
            result=complete_index_query(app_fixture,key)
            assert result["match"]["name"]=="Current" and result["match"]["layer"]=="gdx3"
            assert len(result["references"])==1 and not result["verified"]
            assert complete_index_query(app_fixture,"records/items/missing.dbr")["match"] is None
            assert complete_index_search(app_fixture,"Current")["matches"][0]["layer"]=="gdx3"
            assert not complete_index_search(app_fixture,"Old")["matches"]
            assert not complete_index_search(app_fixture,"Current",True)["matches"]
            with closing(sqlite3.connect(target/"grimdawn-index.sqlite")) as db, db:
                enemy="records/creatures/enemies/boss&quest/cultistdungeon_sectleader.dbr"
                db.execute("INSERT INTO source VALUES(?,?,?,?)",(enemy,"base","Salazar Blade","Monster"))
                db.execute("INSERT INTO effective VALUES(?,?)",(enemy,"base"))
                db.execute("INSERT INTO source VALUES(?,?,?,?)",("records/items/crucible.dbr","crucible1","Salazar","Item"))
                db.execute("INSERT INTO effective VALUES(?,?)",("records/items/crucible.dbr","crucible1"))
            before=(target/"grimdawn-index.sqlite").read_bytes()
            assert [x["key"] for x in complete_index_search(app_fixture,"Salazar",True)["matches"]]==[enemy]
            assert len(complete_index_search(app_fixture,"Salazar")["matches"])==1
            assert complete_index_query(app_fixture,"records/items/crucible.dbr")["match"] is None
            assert before==(target/"grimdawn-index.sqlite").read_bytes()
            try:complete_index_search(app_fixture,"abc';DROP TABLE source")
            except ValueError:pass
            else:raise AssertionError("Unsafe query accepted")
            with closing(sqlite3.connect(target/"grimdawn-index.sqlite")) as db, db:
                db.execute("INSERT INTO effective VALUES(?,?)",(enemy,"base"))
            assert complete_index_search(app_fixture,"Salazar",True)["matches"]==[]
            assert complete_index_query(app_fixture,enemy)["ambiguous"]
            assert complete_index_search(types.SimpleNamespace(ROOT=Path(folder)/"missing"),"Salazar")["status"]=="missing"
            assert complete_index_search(app_fixture,"nonexistent")["status"]=="ok"
            with closing(sqlite3.connect(target/"grimdawn-index.sqlite")) as db, db:
                db.execute("INSERT INTO source VALUES(?,?,?,?)",(key,"gdx3","Current duplicate","Item"))
            assert not complete_index_search(app_fixture,"Current")["matches"]
            with closing(sqlite3.connect(target/"grimdawn-index.sqlite")) as db, db:
                db.execute("DELETE FROM source WHERE name='Current duplicate'")
            assert complete_index_search(app_fixture,"Current")["matches"][0]["key"]==key
            assert complete_search_failure("timeout","fixture")["status"]=="timeout"
            source=target/"grimdawn-index.sqlite"
            import hashlib
            original_digest=hashlib.sha256(source.read_bytes()).hexdigest()
            expected={q:complete_index_search(app_fixture,q)["matches"] for q in ("Current","Salazar","nonexistent")}
            assert build_search_projection(source)
            assert hashlib.sha256(source.read_bytes()).hexdigest()==original_digest
            for q,matches in expected.items():
                result=complete_index_search(app_fixture,q)
                assert result["searchProjection"]=="derived" and result["matches"]==matches
            # The earlier fixture intentionally duplicated this enemy effective identity.
            assert complete_index_search(app_fixture,"Salazar",True)["matches"]==[]
            with closing(sqlite3.connect(source)) as db, db:
                db.execute("UPDATE source SET name='Changed record' WHERE name='Current'")
            assert complete_index_search(app_fixture,"Current")["searchProjection"]=="source"
            assert build_search_projection(source)
            assert complete_index_search(app_fixture,"Current")["searchProjection"]=="derived"
            with closing(sqlite3.connect(search_projection_path(source))) as db, db:
                db.execute("DROP TABLE records")
            assert not projection_valid(search_projection_path(source),search_source_stamp(source))
            assert build_search_projection(source)
            with closing(sqlite3.connect(target/"grimdawn-index.sqlite")) as db, db:
                table="records/items/loot/test.dbr"
                db.execute("DELETE FROM effective WHERE key=?",(enemy,))
                db.execute("INSERT INTO effective VALUES(?,?)",(enemy,"base"))
                db.execute("INSERT INTO source VALUES(?,?,?,?)",(table,"base","Test table","LootItemTable"))
                db.execute("INSERT INTO effective VALUES(?,?)",(table,"base"))
                db.executemany("INSERT INTO edges VALUES(?,?,?,?,?)",[(table,"lootName1",0,key,"dbr"),(enemy,"lootTable1",0,table,"dbr")])
            before=(target/"grimdawn-index.sqlite").read_bytes()
            acq=complete_acquisition(app_fixture,key)
            assert acq["available"] and not acq["verified"]
            assert any(len(c)==2 and c[-1]["role"]=="enemy-loot-reference" for c in acq["chains"])
            assert before==(target/"grimdawn-index.sqlite").read_bytes()
            assert not complete_acquisition(types.SimpleNamespace(ROOT=Path(folder)/"missing"),key)["available"]
            with closing(sqlite3.connect(target/"grimdawn-index.sqlite")) as db, db:
                left="records/items/loot/left.dbr"
                right="records/items/loot/right.dbr"
                for p in (left,right):
                    db.execute("INSERT INTO source VALUES(?,?,?,?)",(p,"base",p,"LootItemTable"))
                    db.execute("INSERT INTO effective VALUES(?,?)",(p,"base"))
                    db.executemany("INSERT INTO edges VALUES(?,?,?,?,?)",[(p,"lootName1",0,key,"dbr"),(table,"lootName1",0,p,"dbr")])
                db.execute("INSERT INTO edges VALUES(?,?,?,?,?)",(left,"lootName2",0,table,"dbr"))
            acq=complete_acquisition(app_fixture,key)
            paths=[tuple(e["source"] for e in chain) for chain in acq["chains"]]
            assert (left,table,enemy) in paths and (right,table,enemy) in paths
            assert all(len(p)==len(set(p)) for p in paths)
        assert boss_alias_records("salazar")==["records/creatures/enemies/boss&quest/cultistdungeon_sectleader.dbr"]
        assert len(boss_alias_records("warden_krieg"))==2
        assert boss_alias_records("unknown")==[]
        for key in boss_alias_records("warden"):
            assert pet_record_key(key)==key
            assert boss_candidate_paths(key)==[key]
            assert parse_batch_records(key+"\n  Class: Monster\n",[key])[key]["Class"]=="Monster"
        assert pet_record_key("records/../evil.dbr") is None
        assert pet_record_key("records/foo;exit.dbr") is None
        assert pet_record_key("records/foo\nexit.dbr") is None
        assert boss_record_evidence("records/test.dbr",{"Class":"Pet"}) is None
        assert boss_record_evidence("records/test.dbr",{"Class":"Monster","characterLife":"charLevel*100","defensiveFire":"50"})["effectiveStatsVerified"] is False
        assert pet_direct_root_paths("records/skills/playerclass03/summon.dbr\n  spawnObjects: records/skills/playerclass08/not_a_header.dbr\nrecords/skills/playerclass08/sub/root.dbr\nrecords/skills/playerclass03/pets/creature.dbr\n")==["records/skills/playerclass03/summon.dbr","records/skills/playerclass08/sub/root.dbr"]
        assert pet_root_candidates(["records/skills/playerclass03/a.dbr","records/skills/playerclass08/pets/a.dbr","records/skills/playerclass08/b.dbr","records/skills/playerclass06/a.dbr"])==["records/skills/playerclass03/a.dbr","records/skills/playerclass08/b.dbr"]
        assert raw_difficulty_evidence("  last-difficulty : 16\n")["rawLastDifficulty"]==16
        assert raw_difficulty_evidence("last-difficulty: 16\nlast-difficulty: 0\n")["ambiguous"]
        assert raw_difficulty_evidence("difficulty: 16")["rawLastDifficulty"] is None
        assert not raw_difficulty_evidence("last-difficulty: 16")["sessionVerified"]
        sample="show teleporter-points/0\nteleporter-points/0\n0: Hidden Laboratory\n1: byte array[16] (00 01)\n\nshow teleporter-points/1\nteleporter-points/1\nEmpty\n\nshow tokens-per-difficulty/0\ntokens-per-difficulty/0\n0: FIXTURE_TOKEN\n\n"
        campaign=saved_campaign_evidence(sample)
        assert campaign["difficulties"]["Normal"]["gates"]["values"]==["Hidden Laboratory"]
        assert campaign["difficulties"]["Normal"]["gates"]["unresolved"]==1
        assert campaign["difficulties"]["Elite"]["gates"]["available"]
        assert campaign["difficulties"]["Elite"]["gates"]["count"]==0
        assert not campaign["difficulties"]["Ultimate"]["gates"]["available"]
        assert campaign["difficulties"]["Normal"]["tokens"]["values"]==["FIXTURE_TOKEN"]
        assert not campaign_saved_list("teleporter-points/0\n1: Hidden Laboratory","teleporter-points/0","gate")["available"]
        assert not campaign_saved_list("teleporter-points/0\n0: Hidden Laboratory\nteleporter-points/0\n0: Other","teleporter-points/0","gate")["available"]
        assert not campaign_saved_list("show teleporter-points/0\nNo matches found","teleporter-points/0","gate")["available"]
        assert not campaign["questCompletionVerified"]
        with tempfile.TemporaryDirectory() as art_root:
            root=Path(art_root)/"artwork-cache"
            for layer in ("base","gdx2"):
                p=root/layer/"items"/"gear weapons"/"test.png";p.parent.mkdir(parents=True);p.write_bytes(b"fixture")
            index=artwork_index(types.SimpleNamespace(ROOT=Path(art_root)))
            assert index["items/gear weapons/test.tex"]=="/api/artwork/gdx2/items/gear%20weapons/test.png"
        wire="DDG1\tNormal\tBEGIN\t1\t1\nDDG1\tNormal\tTOKEN\tV0FSREVOX1NMQUlO\nDDG1\tNormal\tQ\t-701378048\t1\nDDG1\tNormal\tT\t-1982819840\t3\t1\t1\nDDG1\tNormal\tEND"
        quest=parse_quest_wire(wire,"Normal")
        assert quest["status"]=="Read" and quest["questCount"]==1 and quest["tokenCount"]==1
        assert quest["curated"][0]["tasks"][0]["title"]=="Kill the Warden"
        assert quest["curated"][0]["tasks"][0]["rawState"]==3
        assert quest["tokens"]==["WARDEN_SLAIN"]
        assert parse_quest_wire(wire,"Elite")["status"]!="Read"
        assert parse_quest_wire(wire.replace("\t1\t1\n","\t2\t1\n",1),"Normal")["status"]!="Read"
        assert parse_quest_wire(wire.replace("DDG1\tNormal\tEND",""),"Normal")["status"]!="Read"
        assert parse_quest_wire(wire.replace("-1982819840","12345"),"Normal")["curated"][0]["unmappedTaskCount"]==1
        assert parse_quest_wire("DDG1\tElite\tBEGIN\t0\t0\nDDG1\tElite\tEND","Elite")["questCount"]==0
        assert parse_quest_wire("DDG1\tElite\tERROR","Elite")["status"]=="Decoder unsupported or failed"
        assert quest_paths(Path("save/player.gdc"))["Ultimate"]==Path("save/levels_world001.map/Ultimate/quests.gdd")
        with tempfile.TemporaryDirectory() as root:
            fixture_app=types.SimpleNamespace(ROOT=Path(root))
            assert not mastery_discovery(fixture_app)["available"]
            target=Path(root)/"complete-index";target.mkdir()
            (target/"mastery-discovery.json").write_text("{}")
            assert not mastery_discovery(fixture_app)["available"]
            assert not mastery_skill_curves(fixture_app,"records/skills/playerclass08/summon_skeleton2.dbr")["available"]
        import zlib,json,sqlite3
        from contextlib import closing
        curve_rows=[["petLimit",1,[1,1,2]],["skillCooldownTime",2,[-2.0,-3.0,-3.7]],["skillManaCost",2,0],["characterLife",2,[1,2]],["characterLife",2,[3,4]],["spawnObjectWeights",1,[0,15,25]],["petBad",1,[True]],["petEmpty",1,[]]]
        blob=zlib.compress(json.dumps(curve_rows).encode())
        fields=skill_curve_fields(blob)
        assert fields["duplicateFields"]==["characterLife"]
        assert {f["field"]:f["values"] for f in fields["fields"]}=={"petLimit":[1,1,2],"skillCooldownTime":[-2.0,-3.0,-3.7],"skillManaCost":[0],"spawnObjectWeights":[0,15,25]}
        assert next(f for f in fields["fields"] if f["field"]=="skillManaCost")["shape"]=="scalar"
        for bad_blob in (b"bad",zlib.compress(b"{}"),zlib.compress(b"x"*(2*1024*1024+1)),blob+b"trailing"):
            try:skill_curve_fields(bad_blob)
            except Exception:pass
            else:raise AssertionError("Malformed curve payload accepted")
        with closing(sqlite3.connect(":memory:")) as db:
            db.executescript("CREATE TABLE effective(key,layer);CREATE TABLE source(key,layer,rawHash,rawFieldsZ);")
            key="records/skills/playerclass08/summon_skeleton2.dbr";h="a"*64
            db.execute("INSERT INTO effective VALUES(?,?)",(key,"gdx1"))
            db.execute("INSERT INTO source VALUES(?,?,?,?)",(key,"gdx1",h,blob))
            identity={"id":key,"layer":"gdx1","rawRecordHash":h}
            assert skill_curve_read(db,identity)["status"]=="Read"
            assert skill_curve_read(db,{**identity,"rawRecordHash":"b"*64})["status"]=="Audit identity changed"
            assert skill_curve_read(db,{**identity,"layer":"base"})["status"]=="Audit identity changed"
            db.execute("INSERT INTO effective VALUES(?,?)",(key,"gdx1"))
            assert skill_curve_read(db,identity)["status"]=="Ambiguous identity"
        with tempfile.TemporaryDirectory() as root:
            save=Path(root)/"player.gdc"
            monitor=QuestSyncMonitor();calls=[]
            def refresh_fixture():calls.append(1);return True
            monitor.begin(save);monitor.finish()
            assert not monitor.poll(refresh_fixture,0)
            q=quest_paths(save)["Normal"];q.parent.mkdir(parents=True);q.write_bytes(b"fixture")
            assert monitor.poll(refresh_fixture,1)
            assert not monitor.poll(refresh_fixture,2)
            assert monitor.poll(refresh_fixture,16)
            monitor.begin(save)
            q.write_bytes(b"changed length")
            assert not monitor.poll(refresh_fixture,20)
            monitor.finish()
            assert monitor.poll(refresh_fixture,21)
            monitor.begin(save);monitor.finish()
            assert not monitor.poll(refresh_fixture,40)
            q.unlink()
            assert monitor.poll(refresh_fixture,41)
            monitor.begin(Path(root)/"other"/"player.gdc");monitor.finish()
            assert not monitor.poll(refresh_fixture,60)
        try:
            from PIL import Image
            assert not usable_art(Image.new("RGBA",(16,16),(120,30,40,255)))
            image=Image.new("RGBA",(16,16),(120,30,40,255));image.putpixel((1,1),(0,0,0,255))
            assert usable_art(image)
            image=Image.new("RGBA",(16,16),(0,0,0,0));image.putpixel((1,1),(120,30,40,255))
            assert usable_art(image)
        except ImportError:pass
        assert client_disconnected(BrokenPipeError())
        assert client_disconnected(ConnectionAbortedError())
        assert client_disconnected(ConnectionResetError())
        assert not client_disconnected(PermissionError())
        assert not client_disconnected(OSError("disk failure"))
        import json, threading, types
        from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
        from urllib.request import build_opener, ProxyHandler
        class TestHandler(BaseHTTPRequestHandler):
            def send(self,data):
                self.send_response(200)
                self.send_header("Content-Type","application/json")
                self.end_headers()
                self.wfile.write(json.dumps(data).encode())
            def do_GET(self):self.send_error(404)
            def log_message(self,*args):pass
        with tempfile.TemporaryDirectory() as root:
            test_app=types.SimpleNamespace(ROOT=Path(root),Handler=TestHandler,run_export=lambda c:None)
            def unexpected_update():
                raise AssertionError("Routing fixture must not execute the real updater")
            handler=live_update_handler(test_app,updater=types.SimpleNamespace(update=unexpected_update))
            # Exercise transport failure independently from report generation.
            from unittest.mock import patch
            lock=threading.Lock()
            request=object.__new__(handler)
            attempts=[]
            def fail_write(self,payload):
                attempts.append(payload)
                raise OSError("injected unrelated write error")
            with patch.object(TestHandler,"send",fail_write):
                try:
                    request.run_json_operation(lambda:{"html":"fixture"},lock)
                except OSError as exc:
                    assert str(exc)=="injected unrelated write error"
                else:
                    raise AssertionError("Unrelated transport error was suppressed")
            assert attempts==[{"ok":True,"html":"fixture"}]
            assert lock.acquire(blocking=False)
            lock.release()
            attempts.clear()
            def capture(self,payload):
                attempts.append(payload)
            def failed_operation():
                raise ValueError("report failure")
            with patch.object(TestHandler,"send",capture):
                request.run_json_operation(failed_operation,lock)
            assert attempts==[{"ok":False,"message":"report failure"}]
            attempts.clear()
            def disconnect(self,payload):
                attempts.append(payload)
                raise BrokenPipeError()
            with patch.object(TestHandler,"send",disconnect):
                request.run_json_operation(lambda:{"html":"fixture"},lock)
            assert attempts==[{"ok":True,"html":"fixture"}] and request.close_connection
            assert lock.acquire(blocking=False)
            lock.release()
            server=ThreadingHTTPServer(("127.0.0.1",0),handler)
            worker=threading.Thread(target=server.serve_forever,daemon=True)
            worker.start()
            try:
                opener=build_opener(ProxyHandler({}))
                for path in ("/api/pet-combat-status","/api/pet-combat-status?test=1","/api/backend-identity"):
                    with opener.open("http://127.0.0.1:"+str(server.server_port)+path,timeout=5) as response:
                        assert response.status==200
                        assert json.loads(response.read())["backendVersion"]==VERSION
            finally:
                server.shutdown()
                server.server_close()
                worker.join(timeout=5)
        print("Backend self-test passed (including HTTP routing)")
    else:main()

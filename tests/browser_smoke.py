"""Real browser acceptance: local assets, no physical webcam or licensed SDK."""
import sys, subprocess, pathlib, re, io, os
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT=pathlib.Path(__file__).resolve().parents[1]
PORT=18766
proc=subprocess.Popen(["node","studio-server.cjs","--port",str(PORT)],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
try:
    line=proc.stdout.readline()
    match=re.search(r"http://127\.0\.0\.1:\d+/#([a-f0-9]{48})",line)
    assert match,line
    token=match.group(1)
    base=f"http://127.0.0.1:{PORT}"
    kind=sys.argv[1] if len(sys.argv)>1 else "chromium"
    with sync_playwright() as p:
        opts={}
        if kind=="chromium" and os.getenv("CHROMIUM_PATH"):
            opts={"executable_path":os.environ["CHROMIUM_PATH"],"args":["--no-sandbox"]}
        browser=getattr(p,kind).launch(**opts)
        ctl=browser.new_context(viewport={"width":390,"height":844},device_scale_factor=2)
        obs=browser.new_context(viewport={"width":640,"height":720},device_scale_factor=1)
        errors=[]
        for context in (ctl,obs):
            context.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base+"/") or r.request.url.startswith("data:") else r.abort())
        a,b=ctl.new_page(),obs.new_page()
        for page in (a,b):
            page.on("pageerror",lambda e:errors.append(str(e)))
        a.goto(base+"/#"+token,wait_until="domcontentloaded")
        b.goto(base+"/output.html#"+token,wait_until="domcontentloaded")
        a.wait_for_function("window.YunhengRig?.ready===true",timeout=30000)
        b.wait_for_function("window.YunhengRig?.ready===true",timeout=30000)
        a.locator("#livePreview").uncheck()
        a.locator("#livePerformance").select_option("low")
        a.locator("#physicsOn").uncheck()
        a.locator("#demo").click()
        a.locator("#rigView").select_option("full")
        b.wait_for_function("window.YunhengRig.view==='full'",timeout=20000)
        b.wait_for_function("""() => {const c=document.querySelector('#avatar'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>200)n++;return n>1000}""",timeout=20000)
        im=Image.open(io.BytesIO(b.screenshot(omit_background=True))).convert("RGBA")
        assert im.getpixel((0,0))[3]==0,"opaque OBS corner"
        assert im.getchannel("A").getextrema()==(0,255),"transparent and opaque pixels"
        assert not b.locator("video,button").count()
        a.locator("[data-fx=tech]").click()
        b.wait_for_function("window.YunhengFX.mode==='tech'",timeout=20000)
        b.wait_for_function("""() => {const c=document.querySelector('#fxBack'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return d.some((v,i)=>i%4===3&&v>0)}""",timeout=20000)
        a.locator("[data-fx=battle]").click()
        b.wait_for_function("window.YunhengFX.mode==='battle'",timeout=20000)
        a.locator("#fxBurst").click()
        a.locator("h1").click()
        a.keyboard.press("Digit1")
        b.wait_for_function("window.YunhengFX.mode==='daily'",timeout=20000)
        assert a.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),"mobile horizontal overflow"
        a.locator("#livePreview").check()
        a.locator("#rigView").select_option("portrait")
        a.wait_for_function("window.YunhengRig.view==='portrait'")
        a.wait_for_function("""() => {const c=document.querySelector('#avatar');return c.width>0&&c.getContext('2d').getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data[3]>0}""",timeout=20000)
        # Exercise real Web Audio with a generated, local MediaStream instead of hardware.
        # The stream is not connected to speakers and only numerical state is relayed.
        a.evaluate("""() => {
          const Original=window.AudioContext||window.webkitAudioContext;
          window.__syntheticTracks=[];window.__audioContexts=[];
          const Wrapped=function(){const c=new Original();window.__audioContexts.push(c);return c;};
          window.AudioContext=Wrapped;
          navigator.mediaDevices.getUserMedia=async opts=>{
            if(!opts.audio||opts.video!==false)throw Error('unexpected media request');
            const c=window.__audioContexts.at(-1),d=c.createMediaStreamDestination();
            for(const freq of [800,1350]){const osc=c.createOscillator(),gain=c.createGain();osc.frequency.value=freq;gain.gain.value=.21;osc.connect(gain);gain.connect(d);osc.start();}
            window.__syntheticTracks=d.stream.getTracks();return d.stream;
          };
        }""")
        a.locator("#demo").click()
        a.locator("#microMotion").uncheck()
        a.locator("#naturalBlink").uncheck()
        a.locator("#livePreview").uncheck()
        a.locator("#voiceStart").click()
        a.wait_for_function("YunhengMicrophone.active",timeout=20000)
        a.wait_for_function("YunhengMicrophone.read(performance.now(),.005).level>.1",timeout=20000)
        a.locator("#voiceMode").select_option("voice")
        a.wait_for_function("""async token=>{const r=await fetch('/api/state',{headers:{'X-Studio-Token':token}});const p=(await r.json()).packet;return p&&p.snapshot.state.jaw>.15}""",arg=token,timeout=20000)
        a.locator("#voiceStop").click()
        a.wait_for_function("!YunhengMicrophone.active && window.__syntheticTracks.every(t=>t.readyState==='ended')")
        a.locator("#voicePreview").select_option("U")
        a.wait_for_function("""async token=>{const r=await fetch('/api/state',{headers:{'X-Studio-Token':token}});const p=(await r.json()).packet;return p&&p.snapshot.state.round>.7}""",arg=token,timeout=20000)
        a.locator("#voicePreview").select_option("")
        a.close()
        print("PASS phase 13: Web Audio synthetic stream, mic stop, vowel control and OBS numerical relay")
        assert not errors,errors
        browser.close()
        print(f"PASS {kind}: actual Canvas, alpha PNG, mobile layout, relay, modes and shortcuts")
finally:
    proc.terminate()
    try: proc.wait(timeout=5)
    except subprocess.TimeoutExpired: proc.kill()

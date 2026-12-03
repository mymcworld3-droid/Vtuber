"""Production 46-bone path, zoomed weight edit, authenticated cross-context OBS sync."""
import sys,subprocess,pathlib,re,io
from playwright.sync_api import sync_playwright
from PIL import Image,ImageChops
ROOT=pathlib.Path(__file__).resolve().parents[1]
kind=sys.argv[1];OUT=ROOT/"visual-results"/kind;OUT.mkdir(parents=True,exist_ok=True)
proc=subprocess.Popen(["node","studio-server.cjs","--port","18769"],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
try:
    line=proc.stdout.readline();token=re.search(r"/#([a-f0-9]{48})",line).group(1)
    base="http://127.0.0.1:18769"
    with sync_playwright() as p:
        browser=getattr(p,kind).launch()
        ctl=browser.new_context(viewport={"width":1280,"height":900})
        obs=browser.new_context(viewport={"width":680,"height":655})
        for ctx in (ctl,obs):ctx.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base+"/") else r.abort())
        a,b,e=ctl.new_page(),obs.new_page(),ctl.new_page()
        errors=[]
        for page in (a,b,e):page.on("pageerror",lambda x:errors.append(str(x)))
        a.goto(base+"/#"+token);b.goto(base+"/output.html#"+token)
        a.wait_for_function("YunhengRig.ready&&YunhengRig.getUpperGrid()",timeout=30000)
        b.wait_for_function("YunhengRig.ready&&YunhengRig.getUpperGrid()",timeout=30000)
        assert a.evaluate("YunhengRig.getUpperConfig().bones.length")==46
        a.locator("#physicsOn").uncheck()
        a.locator("#microMotion").uncheck()
        a.locator("#naturalBlink").uncheck()
        a.locator("#manualPose").check()
        a.locator("#manualYaw").fill("0.65")
        a.locator("#voicePreview").select_option("A")
        b.wait_for_function("""()=>{const g=YunhengRig.getUpperGrid();return g&&g.joints.head[0]>YunhengRig.getUpperConfig().bones.find(x=>x.id==='head').x+5}""",timeout=20000)
        im=Image.open(io.BytesIO(b.screenshot(omit_background=True))).convert("RGBA")
        assert im.getchannel("A").getextrema()==(0,255)
        im.save(OUT/"upper-live-A.png")
        a.locator("#voicePreview").select_option("U")
        b.wait_for_timeout(800)
        im2=Image.open(io.BytesIO(b.screenshot(omit_background=True))).convert("RGBA")
        assert ImageChops.difference(im.convert("RGB"),im2.convert("RGB")).getbbox()
        im2.save(OUT/"upper-live-U.png")
        e.goto(base+"/rig-editor.html")
        e.wait_for_function("YunhengEditor.ready&&YunhengEditor.getGrid()",timeout=30000)
        e.locator("#zoom").select_option("mouth");e.locator("#bones").select_option("lipUpper");e.locator("[data-mode=weight]").click()
        box=e.locator("#canvas").bounding_box()
        e.mouse.click(box["x"]+50/120*box["width"],box["y"]+45/115.58824*box["height"])
        e.locator("#pointWeight").fill("0.83");e.locator("#setWeight").click()
        assert e.evaluate("Object.values(YunhengEditor.getConfig().weights).some(w=>Math.abs(w.lipUpper-.83)<.001)")
        e.locator("#publishRig").click()
        a.wait_for_function("Object.keys(YunhengRig.getUpperConfig().weights).length>0",timeout=20000)
        b.wait_for_function("Object.values(YunhengRig.getUpperConfig().weights).some(w=>Math.abs(w.lipUpper-.83)<.001)",timeout=20000)
        e.screenshot(path=str(OUT/"upper-face-zoom.png"),full_page=True)
        a.locator("#upperReset").click()
        b.wait_for_function("Object.keys(YunhengRig.getUpperConfig().weights).length===0",timeout=20000)
        assert not errors,errors
        browser.close()
        print("PASS upper live: 46 bones, voice shapes, zoom weight publish, independent OBS context, reset, alpha")
finally:
    proc.terminate()
    try:proc.wait(timeout=5)
    except subprocess.TimeoutExpired:proc.kill()

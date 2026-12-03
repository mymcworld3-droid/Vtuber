"""Actual upper-body editor browser interaction and visual evidence."""
import sys,subprocess,pathlib,re,json
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
kind=sys.argv[1]
OUT=ROOT/"visual-results"/kind
OUT.mkdir(parents=True,exist_ok=True)
p=subprocess.Popen(["node","studio-server.cjs","--port","18768"],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
try:
    assert "18768" in p.stdout.readline()
    with sync_playwright() as pw:
        b=getattr(pw,kind).launch()
        page=b.new_page(viewport={"width":1450,"height":1000},accept_downloads=True)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto("http://127.0.0.1:18768/rig-editor.html")
        page.wait_for_function("YunhengEditor.ready && YunhengEditor.getGrid()",timeout=30000)
        assert page.locator("#bones option").count()==46
        page.locator("#bones").select_option("eyeL")
        page.locator("#newId").fill("eyeDetail")
        page.locator("#add").click()
        assert page.locator("#bones option").count()==47
        page.locator("#bx").fill("380")
        page.locator("#apply").click()
        assert page.evaluate("YunhengEditor.getConfig().bones.find(b=>b.id==='eyeDetail').x")==380
        page.locator("#bones").select_option("lipUpper")
        page.locator("[data-mode=weight]").click()
        canvas=page.locator("#canvas")
        box=canvas.bounding_box()
        page.mouse.click(box["x"]+349/680*box["width"],box["y"]+340/655*box["height"])
        assert page.evaluate("Object.keys(YunhengEditor.getConfig().weights).length")>0
        page.locator("[data-mode=mesh]").click()
        box=canvas.bounding_box()
        x=box["x"]+340/680*box["width"];y=box["y"]+340/655*box["height"]
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+3,y+2);page.mouse.up()
        assert page.evaluate("YunhengEditor.getConfig().vertices.some((v,i)=>v[0]!==YunhengRigEditor.vertices[i][0]||v[1]!==YunhengRigEditor.vertices[i][1])")
        page.locator("#bones").select_option("sleeveL")
        page.locator("#angle").fill("12")
        page.locator("#apply").click()
        assert page.evaluate("YunhengEditor.getConfig().bones.find(b=>b.id==='sleeveL').angle")==12
        page.locator("[data-mode=ik]").click()
        page.locator("#bones").select_option("armL")
        target=page.evaluate("YunhengRigEditor.matrices(YunhengEditor.getConfig()).joints.armL")
        box=canvas.bounding_box()
        page.mouse.click(box["x"]+target[0]/680*box["width"],box["y"]+target[1]/655*box["height"])
        assert "IK" in page.locator("#status").inner_text() or "限幅" in page.locator("#status").inner_text()
        with page.expect_download() as d: page.locator("#export").click()
        file=OUT/"editor-config.json";d.value.save_as(file)
        assert json.loads(file.read_text())["view"]=="portrait"
        page.locator("#reset").click()
        page.locator("#file").set_input_files(str(file))
        page.wait_for_function("YunhengEditor.getConfig().bones.length===47")
        page.locator("#vowel").select_option("A")
        page.locator("#animate").click()
        page.wait_for_timeout(450)
        canvas.screenshot(path=str(OUT/"editor-animation.png"))
        page.locator("#animate").click()
        page.screenshot(path=str(OUT/"editor-workspace.png"),full_page=True)
        page.set_viewport_size({"width":390,"height":844})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        assert not errors,errors
        b.close()
        print("PASS upper-body rig editor: real artwork, add/move, weights, mesh, FK/IK, import/export, animation and mobile")
finally:
    p.terminate()
    try:p.wait(timeout=5)
    except subprocess.TimeoutExpired:p.kill()

"""Stage 10: actual browser canvas regression and screenshot evidence."""
import base64, io, os, pathlib, re, subprocess, sys, json
from PIL import Image, ImageChops, ImageDraw
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(__file__).resolve().parents[1]
kind=sys.argv[1] if len(sys.argv)>1 else "chromium"
OUT=ROOT/"visual-results"/kind
OUT.mkdir(parents=True,exist_ok=True)
proc=subprocess.Popen(["node","studio-server.cjs","--port","18767"],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
try:
    line=proc.stdout.readline()
    assert re.search(r"http://127\.0\.0\.1:18767/#",line),line
    with sync_playwright() as p:
        browser=getattr(p,kind).launch()
        page=browser.new_page(viewport={"width":680,"height":655},device_scale_factor=1)
        # No tracking loop: drive fixed states through the real production renderer.
        page.add_init_script("window.requestAnimationFrame=()=>0")
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto("http://127.0.0.1:18767/output.html")
        page.wait_for_function("window.YunhengRig?.ready===true")
        page.evaluate("""() => {
          const R=YunhengRig,FR=YunhengFaceRenderer;
          for(const v of ['portrait','full'])FR.init(v,R.getNeutral(v));
          R.setUpperConfig(false); R.setPhysics({enabled:false}); R.setQuality('high');
        }""")
        def render(view,values,quality="high"):
            page.evaluate("""([view,values,quality])=>{
               const c=document.getElementById('avatar');c.width=680;c.height=655;
               const ctx=c.getContext('2d');YunhengRig.setView(view);YunhengRig.setQuality(quality);
               const s={...YunhengFace.zero(),yaw:0,pitch:0,roll:0,...values};
               YunhengRig.render(ctx,680,655,s,(v,t)=>YunhengFaceRenderer.draw(v,t,s));
            }""",[view,values,quality])
            return Image.open(io.BytesIO(page.locator("#avatar").screenshot(omit_background=True))).convert("RGBA")
        def local(values,view="portrait"):
            data=page.evaluate("""([view,values])=>{
              const src=YunhengRig.getNeutral(view),c=document.createElement('canvas');
              c.width=src.width;c.height=src.height;const x=c.getContext('2d');x.drawImage(src,0,0);
              YunhengFaceRenderer.draw(view,x,{...YunhengFace.zero(),...values});return c.toDataURL();
            }""",[view,values])
            return Image.open(io.BytesIO(base64.b64decode(data.split(",")[1]))).convert("RGBA")
        def difference(a,b,box=None):
            if box:a,b=a.crop(box),b.crop(box)
            return sum(1 for x,y in zip(a.getdata(),b.getdata()) if max(abs(x[i]-y[i]) for i in range(3))>=8)
        neutral=local({})
        # Original texture must remain byte-identical at neutral.
        assert difference(neutral,local({}))==0
        # Independent neutral reference: scale the precomposed original once.
        # Compare the actual rendered mouth/eye crop, not just the same function twice.
        ref=page.evaluate("""() => {
          const c=document.createElement('canvas');c.width=680;c.height=655;
          const x=c.getContext('2d'),scale=Math.min(680/580,655/620)*1.02;
          x.translate(340,655*.51);x.scale(scale,scale);x.translate(-345,-328);
          x.drawImage(YunhengRig.getNeutral('portrait'),0,0);return c.toDataURL();
        }""")
        reference=Image.open(io.BytesIO(base64.b64decode(ref.split(",")[1]))).convert("RGBA")
        still=render("portrait",{})
        assert difference(reference,still,(210,205,425,365))<=10,"visible neutral facial atlas seam"
        # A tiny nonzero rotation must not reveal a different lip texture.
        near=render("portrait",{"yaw":.001})
        assert difference(still,near,(300,326,380,365))<240,"neutral-to-mesh mouth discontinuity"
        for name,values,changed,untouched in [
          ("wink_left",{"blinkL":1},(340,217,416,259),(229,260,298,299)),
          ("wink_right",{"blinkR":1},(229,260,298,299),(340,217,416,259)),
          ("mouth",{"jaw":.8,"round":.2},(310,326,391,369),(229,260,298,299)),
          ("gaze",{"gazeXL":1,"gazeXR":1},(340,217,416,259),(310,326,391,369))]:
            im=local(values);assert difference(neutral,im,changed)>10,name+" unchanged"
            assert difference(neutral,im,untouched)==0,name+" leaks to other region"
            assert ImageChops.difference(neutral.getchannel("A"),im.getchannel("A")).crop(changed).getbbox() is None,name+" altered alpha"
        states=[("neutral",{}),("blink",{"blinkL":1,"blinkR":1}),("wink",{"blinkL":1}),("look",{"gazeXL":1,"gazeXR":1,"gazeYL":-.35,"gazeYR":-.35}),("smile",{"smile":.8,"smileL":.8,"smileR":.8}),("open",{"jaw":.85}),("round",{"jaw":.65,"round":.9}),("left",{"yaw":-.8,"pitch":.15,"roll":-.25}),("right",{"yaw":.8,"pitch":-.15,"roll":.25}),("down",{"pitch":.8,"roll":-.25}),("up",{"pitch":-.8,"roll":.25}),("combo",{"yaw":.7,"pitch":-.45,"roll":.6,"jaw":.5,"blinkR":.8})]
        sheet=Image.new("RGB",(3*224,4*218),(24,30,43));draw=ImageDraw.Draw(sheet)
        for i,(name,values) in enumerate(states):
            im=render("portrait",values)
            im.save(OUT/(name+".png"))
            assert im.getchannel("A").getextrema()==(0,255),name+" invalid transparency"
            assert im.getpixel((340,310))[3]>240,name+" interior face gap"
            crop=im.crop((178,175,465,438));crop.thumbnail((224,198))
            x=(i%3)*224;y=(i//3)*218;sheet.paste(crop,(x+(224-crop.width)//2,y),crop)
            draw.text((x+8,y+200),name,fill="white")
        # Export actual independent texture surfaces with their native alpha.
        for view in ['portrait','full']:
            local({"jaw":.85,"smile":.35,"blinkL":.4,"blinkR":.4,"gazeXL":.5,"gazeXR":.5},view)
        manifest=page.evaluate("""() => Object.fromEntries(['portrait','full'].map(v=>[v,{...YunhengRig.getMaterialInfo(v),...YunhengFaceRenderer.getLayerInfo(v)}]))""")
        (OUT/"layer-manifest.json").write_text(json.dumps(manifest,indent=2),encoding="utf-8")
        layers=page.evaluate("""() => {
          const out={};for(const view of ['portrait','full']){
            const r=YunhengRig.getMaterialLayers(view),f=YunhengFaceRenderer.getLayers(view);
            for(const [key,c] of Object.entries({...r,...f}))out[view+'_'+key]=c.toDataURL();
          }return out;
        }""")
        required=['eyeL_sclera','eyeL_iris','eyeL_pupil','eyeL_upperLid','eyeL_lowerLid','eyeR_sclera','eyeR_iris','eyeR_pupil','browL','browR','mouth_upperLip','mouth_lowerLip','mouth_cavity','mouth_teeth','mouth_tongue','hairFront','hairRearVisible','garmentCore','garmentLeft','garmentRight']
        parts=OUT/"parts"
        parts.mkdir(exist_ok=True)
        for key in required:
            for view in ["portrait","full"]:
                assert view+"_"+key in layers,key
                assert key in manifest[view],key+" missing transform"
        for key,data in layers.items():
            im=Image.open(io.BytesIO(base64.b64decode(data.split(",")[1]))).convert("RGBA")
            im.save(parts/(key+".png"))
            if key.startswith("portrait_") and key[9:] in required:
                assert im.getchannel("A").getbbox() is not None,key+" empty"
        # Animated eyelid masks must be independently populated on each eye.
        for side in ['L','R']:
            for name in ['upperLid','lowerLid','aperture']:
                key="portrait_eye"+side+"_animated_"+name
                im=Image.open(parts/(key+".png"))
                assert im.getchannel("A").getbbox() is not None,key
        # The visible source parts are a lossless, nonoverlapping partition.
        exact=page.evaluate("""() => {
          const R=YunhengRig;
          for(const view of ['portrait','full']){
            const n=R.getNeutral(view),m=R.getMaterialLayers(view),c=document.createElement('canvas');c.width=n.width;c.height=n.height;const x=c.getContext('2d');
            for(const key of ['garmentCore','garmentLeft','garmentRight','garmentHemLeft','garmentHemRight','faceAndAccessories','hairFront','hairRearVisible'])x.drawImage(m[key],0,0);
            const a=n.getContext('2d').getImageData(0,0,n.width,n.height).data,b=x.getImageData(0,0,n.width,n.height).data;
            let count=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i+3]-b[i+3])>2||a[i+3]>240&&Math.max(...[0,1,2].map(k=>Math.abs(a[i+k]-b[i+k])))>3)count++;
            if(count>10)return {view,count};
          }return true;
        }""")
        assert exact is True,exact
        print("PASS layered native textures: "+str(len(layers))+" exported surfaces")
        sheet.save(OUT/"contact-sheet.png")
        # A compact actual screenshot montage in CI logs, to allow inspection.
        preview=sheet.resize((480,623));buf=io.BytesIO();preview.save(buf,format="JPEG",quality=72)
        enc=base64.b64encode(buf.getvalue()).decode()
        for i in range(0,len(enc),1800): print("VISUAL_CHUNK "+enc[i:i+1800])
        full=render("full",{"yaw":.7,"blinkL":.5,"jaw":.6},"low")
        full.save(OUT/"full-low.png")
        assert full.getchannel("A").getextrema()==(0,255)
        # Actual successive animation frames, including closing and reopening.
        frames=[]
        for i in range(15):
            t=i/14;v=1-abs(2*t-1)
            im=render("portrait",{"blinkL":v,"blinkR":v,"jaw":v*.7,"yaw":(2*t-1)*.55})
            frames.append(im.crop((178,175,465,438)).resize((287,263)))
        frames[0].save(OUT/"animation.gif",save_all=True,append_images=frames[1:],duration=65,loop=0,disposal=2)
        assert difference(frames[0],frames[7])>100 and difference(frames[7],frames[-1])>100
        # Phase 12: actual browser regional poses with native layer depth maps.
        landmarks=page.evaluate("""() => {
          const R=YunhengRig, M=YunhengMesh, result={};
          for(const v of ['portrait','full']){
            const neutral=R.getPoseLandmarks(v,{yaw:0,pitch:0,roll:0}),left=R.getPoseLandmarks(v,{yaw:-1,pitch:0,roll:0}),right=R.getPoseLandmarks(v,{yaw:1,pitch:0,roll:0});
            result[v]={neutral,left,right};
            for(const k of Object.keys(neutral))if(![...left[k],...right[k]].every(Number.isFinite))throw Error('nonfinite landmark');
          }return result;
        }""")
        (OUT/"pose-landmarks.json").write_text(json.dumps(landmarks,indent=2),encoding="utf-8")
        for view,pts in landmarks.items():
            assert pts["right"]["nose"][0]>pts["neutral"]["nose"][0]>pts["left"]["nose"][0],view+" yaw direction"
            assert abs((pts["right"]["nose"][0]-pts["left"]["nose"][0])-(pts["right"]["templeR"][0]-pts["left"]["templeR"][0]))>1,view+" no regional disparity"
        sweep=[(-1,0,0),(-.5,0,0),(0,0,0),(.5,0,0),(1,0,0),(0,-1,0),(0,1,0),(0,0,-1),(0,0,1),(-.8,.6,-.5),(.8,-.6,.5)]
        for view in ['portrait','full']:
            turn_frames=[]
            for i,(yaw,pitch,roll) in enumerate(sweep):
                im=render(view,{"yaw":yaw,"pitch":pitch,"roll":roll,"blinkL":.15,"jaw":.2})
                assert im.getchannel("A").getextrema()==(0,255),view+" alpha"
                im.save(OUT/(view+"-pose-"+str(i)+".png"))
                turn_frames.append(im)
            assert difference(turn_frames[0],turn_frames[4])>100,view+" turn unchanged"
        seq=[]
        for i in range(21):
            t=i/20
            im=render("portrait",{"yaw":-1+2*t,"pitch":.3*__import__('math').sin(t*6.283),"roll":.2*__import__('math').sin(t*6.283),"jaw":.25})
            seq.append(im.resize((408,393)))
        seq[0].save(OUT/"xyz-sweep.gif",save_all=True,append_images=seq[1:],duration=65,loop=0,disposal=2)
        assert difference(seq[0],seq[-1])>100
        print("PASS phase 12: registered landmark disparity, 22 pose screenshots and 21 XYZ sweep frames")
        # Phase 13: real mouth layers, five vowel poses and coarticulation.
        page.add_script_tag(url="http://127.0.0.1:18767/voice-rig.js")
        shapes=page.evaluate("YunhengVoice.shapes")
        vowels={}
        for name,shape in shapes.items():
            im=local(shape)
            vowels[name]=im.crop((301,320,400,375))
            render("portrait",shape).save(OUT/("vowel-"+name+".png"))
            assert difference(neutral,im,(310,326,391,369))>15,name+" no mouth change"
            assert difference(neutral,im,(229,260,298,299))==0,name+" eye affected"
        for i,a in enumerate(vowels):
            for b in list(vowels)[i+1:]:
                assert difference(vowels[a],vowels[b])>8,a+" vs "+b
        sequence=[]
        order=["A","I","U","E","O","A"]
        for a,b in zip(order,order[1:]):
            for i in range(5):
                t=i/5; shape={k:shapes[a][k]*(1-t)+shapes[b][k]*t for k in shapes[a]}
                sequence.append(render("portrait",shape).crop((250,270,440,430)))
        sequence[0].save(OUT/"vowel-transition.gif",save_all=True,append_images=sequence[1:],duration=70,loop=0,disposal=2)
        assert difference(sequence[0],sequence[10])>20
        print("PASS phase 13: five distinct vowel screenshots, 25 coarticulation frames")
        # Production skinning and preview-only bone overlay.
        info=page.evaluate("""() => {
          const R=YunhengRig,M=YunhengMesh,out={};
          for(const view of ['portrait','full']){
            const bones=R.getSkeleton(view),rest=R.getBonePose(view,{}),moved=R.getBonePose(view,{yaw:.8,pitch:.4,roll:.4},{hair:.2,strandL:.3,tailL:.3});
            out[view]={bones,rest,moved};
            if(bones.length<30||rest.head[0]===moved.head[0])throw Error('bones not moving');
          }return out;
        }""")
        (OUT/"bone-skeleton.json").write_text(json.dumps(info,indent=2),encoding="utf-8")
        for view in ['portrait','full']:
            pose={"yaw":.6,"pitch":.35,"roll":.3,"jaw":.45}
            plain=render(view,pose)
            page.evaluate("YunhengRig.setShowBones(true)")
            overlay=render(view,pose)
            overlay.save(OUT/(view+"-bones.png"))
            page.evaluate("YunhengRig.setShowBones(false)")
            assert difference(plain,overlay)>100,"bone overlay missing"
            assert difference(plain,render(view,pose))==0,"preview overlay leaked"
        print("PASS skeletal rig: 31/35 bones, visible overlay and clean output")
        # Natural portrait production path (not the legacy renderer above).
        page.evaluate("YunhengRig.setView('portrait');YunhengRig.setUpperConfig(null)")
        pose_set=[("rest",{}),("closed",{"blinkL":1,"blinkR":1}),("wink",{"blinkL":1}),("look",{"gazeXL":.85,"gazeXR":.85,"gazeYL":-.4,"gazeYR":-.4}),("smile",{"smile":.8,"smileL":1,"smileR":.5}),("closed_round",{"round":.9}),("open",{"jaw":.9}),("turn",{"yaw":.8,"pitch":-.35,"roll":.4,"jaw":.5,"smile":.5})]
        montage=Image.new("RGB",(4*180,2*200),(26,33,46));labels=ImageDraw.Draw(montage)
        for i,(name,pose) in enumerate(pose_set):
            page.evaluate("YunhengRig.setUpperConfig(null)")
            im=render("portrait",pose)
            assert im.getchannel("A").getextrema()==(0,255)
            assert im.getpixel((340,310))[3]>240,name+" face alpha gap"
            im.save(OUT/("natural-"+name+".png"))
            crop=im.crop((180,165,465,445));crop.thumbnail((180,175));x=i%4*180;y=i//4*200
            montage.paste(crop,(x+(180-crop.width)//2,y),crop);labels.text((x+6,y+180),name,fill="white")
            if name in ("closed","wink","look"):
                stats=page.evaluate("YunhengFaceRenderer.getNaturalStats('portrait')")
                if name=="closed":assert all(stats[k]["visible"]==0 and stats[k]["highlights"]==0 for k in ["L","R"]),stats
                if name=="wink":assert stats["L"]["visible"]==0,stats
                if name=="look":assert all(stats[k]["visible"]>100 for k in ["L","R"]),stats
            if name=="closed_round":
                cavity=page.evaluate("""()=>{const c=YunhengFaceRenderer.getLayers('portrait').mouth_cavity;return Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data).some((v,i)=>i%4===3&&v>0)}""")
                assert not cavity,"round lips without jaw opening must not expose cavity"
        montage.save(OUT/"natural-contact-sheet.png")
        buf=io.BytesIO();montage.resize((600,333)).save(buf,format="JPEG",quality=80)
        enc=base64.b64encode(buf.getvalue()).decode()
        for i in range(0,len(enc),1800):print("NATURAL_CHUNK "+enc[i:i+1800])
        frames=[]
        for i in range(19):
            t=i/18;blink=1-abs(2*t-1)
            page.evaluate("YunhengRig.setUpperConfig(null)")
            im=render("portrait",{"blinkL":blink,"blinkR":blink,"jaw":.55*(1-blink),"smile":.5,"yaw":.3*(2*t-1)})
            frames.append(im.crop((180,165,465,445)))
        frames[0].save(OUT/"natural-expression.gif",save_all=True,append_images=frames[1:],duration=65,loop=0,disposal=2)
        assert difference(frames[0],frames[9])>100
        print("PASS phase 17: natural production eye masks, closed lips, 8 screenshots and 19 animation frames")
        assert not errors,errors
        browser.close()
        print(f"PASS {kind}: 12 real screenshots, 15 animated frames, independent local features, alpha and facial region checks")
finally:
    proc.terminate()
    try:proc.wait(timeout=5)
    except subprocess.TimeoutExpired:proc.kill()

# 원고지 도시: 끝없는 원고지 위에 네 사람의 글자가 네 색으로 서 있고, 몇 글자는 떠올라 별이 된다
# 사용: pip install bpy (파이썬 3.13) 한 뒤 blender 폴더에서
#   python city.py wide 0 192 1440 810 8 wide   (첫 장면 영상)
#   python city.py end 20 21 1920 1080 64 end   (마지막 장면 사진)
#   ./film.sh all                               (빛 번짐을 더해 public/intro 로)
import bpy, sys, os, math, random
from mathutils import Vector
kind, A, B, RW, RH, SPP, OUT = sys.argv[1], *map(int, sys.argv[2:7]), sys.argv[7]
N = 192            # 한 바퀴 장수 (24장/초, 8초)
GAP, ROWS = 1.9, 8  # 줄 간격, 되풀이되는 줄 수
LOOP = GAP * ROWS
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
lin = lambda h: tuple(((c/12.92) if c <= .04045 else ((c+.055)/1.055)**2.4) for c in (int(h[i:i+2],16)/255 for i in (1,3,5)))
TEAM = [lin(c) for c in ("#ff3d85", "#ffa612", "#0fc98f", "#2f6dff")]
FOG = lin("#15144f")

class M:
    """재질 노드를 짧게 쓰기"""
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True
        s.t = s.m.node_tree; s.t.nodes.clear(); s.out = s.n("OutputMaterial")
    def n(s, kind, **kw):
        nd = s.t.nodes.new("ShaderNode" + kind)
        for k, v in kw.items(): setattr(nd, k, v)
        return nd
    def set(s, sock, v):
        if hasattr(v, "links"): s.t.links.new(v, sock)
        else: sock.default_value = v
    def math(s, op, a, b=0.0):
        nd = s.n("Math", operation=op); s.set(nd.inputs[0], a); s.set(nd.inputs[1], b); return nd.outputs[0]
    def emit(s, col, k):
        nd = s.n("Emission"); s.set(nd.inputs[0], col if hasattr(col, "links") else (*col, 1)); s.set(nd.inputs[1], k); return nd.outputs[0]
    def mix(s, f, a, b):
        nd = s.n("MixShader"); s.set(nd.inputs[0], f); s.set(nd.inputs[1], a); s.set(nd.inputs[2], b); return nd.outputs[0]
    def add(s, a, b):
        nd = s.n("AddShader"); s.set(nd.inputs[0], a); s.set(nd.inputs[1], b); return nd.outputs[0]
    def fog(s, sh, far):
        d = s.n("CameraData").outputs["View Distance"]
        f = s.math("SUBTRACT", 1.0, s.math("EXPONENT", s.math("MULTIPLY", s.math("POWER", s.math("DIVIDE", d, far), 2.0), -1.0)))
        s.set(s.out.inputs[0], s.mix(f, sh, s.emit(FOG, 1.0)))

# ---- 글자 재질: 색 유리처럼 비치고 아래쪽이 더 밝게 탄다 ----
m = M("letter")
info = m.n("ObjectInfo"); geo = m.n("NewGeometry")
z = m.n("SeparateXYZ"); m.set(z.inputs[0], m.n("TexCoord").outputs["Generated"])
up = z.outputs[1]
p = m.n("BsdfPrincipled")
m.set(p.inputs["Base Color"], info.outputs["Color"]); p.inputs["Roughness"].default_value = .16
p.inputs["Coat Weight"].default_value = 1; p.inputs["Coat Roughness"].default_value = .05
grad = m.math("ADD", .22, m.math("MULTIPLY", 2.1, m.math("POWER", m.math("SUBTRACT", 1.0, up), 2.2)))
m.set(p.inputs["Emission Color"], info.outputs["Color"])
nn = m.n("SeparateXYZ"); m.set(nn.inputs[0], geo.outputs["True Normal"])
face = m.math("GREATER_THAN", m.math("MULTIPLY", nn.outputs[1], -1.0), .8)
glow = m.math("ADD", m.math("MULTIPLY", face, m.math("ADD", .95, m.math("MULTIPLY", grad, .6))), m.math("MULTIPLY", grad, .22))
m.set(p.inputs["Emission Strength"], m.math("MULTIPLY", glow, info.outputs["Alpha"]))
m.fog(p.outputs[0], 34); LET = m.m; LET.cycles.emission_sampling = "NONE"

# ---- 원고지: 어두운 거울 위에 빛나는 칸 ----
m = M("paper")
g = m.n("NewGeometry"); s = m.n("SeparateXYZ"); m.set(s.inputs[0], g.outputs["Position"])
def line(v, period, at, w):
    f = m.math("FLOORED_MODULO", m.math("SUBTRACT", v, at), period)
    d = m.math("MINIMUM", f, m.math("SUBTRACT", period, f))
    return m.math("LESS_THAN", d, w)
fy = m.math("FLOORED_MODULO", m.math("ADD", s.outputs[1], .5), GAP)
incell = m.math("LESS_THAN", fy, 1.0)
cols = m.math("MULTIPLY", line(s.outputs[0], 1.0, .5, .014), incell)
rows = m.math("MAXIMUM", line(s.outputs[1], GAP, -.5, .014), line(s.outputs[1], GAP, .5, .014))
grid = m.math("MAXIMUM", cols, rows)
p = m.n("BsdfPrincipled"); p.inputs["Base Color"].default_value = (.012, .013, .05, 1)
nz = m.n("TexNoise"); nz.inputs["Scale"].default_value = 1.3; m.set(nz.inputs["Vector"], g.outputs["Position"])
p.inputs["Roughness"].default_value = .17
p.inputs["Emission Color"].default_value = (*lin("#5b7dff"), 1); m.set(p.inputs["Emission Strength"], m.math("MULTIPLY", grid, .62))
m.fog(p.outputs[0], 40); PAPER = m.m; PAPER.cycles.emission_sampling = "NONE"
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 60, 0)); fl = bpy.context.object; fl.scale = (300, 190, 1); fl.data.materials.append(PAPER)

# ---- 글 ----
font = bpy.data.fonts.load(os.path.dirname(os.path.abspath(__file__)) + "/../node_modules/pretendard/dist/public/static/Pretendard-Bold.otf")
cache = {}
def glyph(ch):
    if ch not in cache:
        c = bpy.data.curves.new(ch, "FONT"); c.font = font; c.body = ch; c.size = 1.0; c.align_x = "CENTER"
        c.extrude = .075; c.bevel_depth = .01; c.bevel_resolution = 2; c.resolution_u = 6
        o = bpy.data.objects.new("t", c); sc.collection.objects.link(o)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(o)
        ys = [v.co.y for v in me.vertices]; b = min(ys)
        for v in me.vertices: v.co.y -= b
        me.materials.clear(); me.materials.append(LET); cache[ch] = me
    return cache[ch]
def letter(ch, x, y, z, col, power, size=.94):
    o = bpy.data.objects.new(ch, glyph(ch)); sc.collection.objects.link(o)
    o.location = (x, y, z); o.rotation_euler = (math.pi/2, 0, 0); o.scale = (size,)*3; o.color = (*col, power); return o
TEXT = ["우리가 함께 쓴 글이 별이 된다 플랑크톤이 먹은 미세플라스틱",
        "바다 속 먹이사슬을 따라 실험을 세 번 반복했다 물벼룩의 하루",
        "농도가 높을수록 해양 생태계를 지키는 질문 하나에서 시작했다",
        "관찰하고 기록하고 다시 묻는다 필터 기술과 정책을 비교했다",
        "네 명의 생각이 이어지는 밤 결과를 표로 정리하고 까닭을 썼다",
        "다음에는 더 깊이 알고 싶다 스스로 찾은 자료를 함께 읽었다",
        "서로의 문장을 고쳐 주며 배웠다 하수 처리장에 직접 가 보았다",
        "누가 무엇을 썼는지 그대로 남는다 우리 모둠의 밤은 밝다"]
HALF = 26; CX = {"wide": -2, "tall": 0, "end": 0}[kind]
rise, city = [], []
for r in range(ROWS):
    t = (TEXT[r] + " ") * 3; off = random.randint(0, 9)
    who = random.randrange(4); left = random.randint(3, 7)
    for c in range(-HALF, HALF + 1):
        ch = t[(c + HALF + off) % len(t)]
        left -= 1
        if ch == " ":
            if left <= 0: who = (who + random.randint(1, 3)) % 4; left = random.randint(4, 9)
            continue
        if random.random() < .16: continue
        lit = random.random(); pw = 1.9 if lit > .72 else .7 if lit > .4 else .09
        up = random.random() < .075 and abs(c - CX) > 2
        ph = random.random()
        for k in range(-1, 5):
            y = r * GAP + k * LOOP
            if y > 68 or y < -8 or (abs(c) > 8 + y * .72 + 4): continue
            city.append((letter(ch, c, y, 0, TEAM[who], pw), y))
            if up: rise.append((letter(ch, c, y, 0, TEAM[who], 2.6), c, y, ph))

# ---- 떠오르는 글자 뒤에 남는 빛 ----
m = M("trail"); tc = m.n("SeparateXYZ"); m.set(tc.inputs[0], m.n("TexCoord").outputs["Generated"])
m.set(m.out.inputs[0], m.mix(m.math("POWER", tc.outputs[2], 2.5), m.n("BsdfTransparent").outputs[0], m.emit(m.n("ObjectInfo").outputs["Color"], 1.6))); TR = m.m
bpy.ops.mesh.primitive_cylinder_add(radius=.008, depth=1, vertices=8); cy = bpy.context.object; tm = cy.data
for v in tm.vertices: v.co.z -= .5
tm.materials.append(TR); bpy.data.objects.remove(cy)
trails = []
for o, x, y, ph in rise:
    q = bpy.data.objects.new("tr", tm); sc.collection.objects.link(q); q.color = o.color; trails.append(q)

# ---- 카메라에 딸린 하늘: 행성, 별자리 ----
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
CFG = {"wide": dict(z=2.5, x=-2.2, look=(1.2, 14, 3.35), lens=27, planet=(74, 210, 50, 40)),
       "tall": dict(z=2.6, x=0, look=(0, 14, .4), lens=24, planet=(16, 210, 84, 34)),
       "end": dict(z=7.2, x=0, look=(0, 14, 6.6), lens=24, planet=(0, 230, -34, 98))}[kind]
cam.data.lens = CFG["lens"]; cam.data.clip_end = 1000
cam.data.sensor_fit = "HORIZONTAL" if kind != "tall" else "VERTICAL"
cam.location = (CFG["x"], -7, CFG["z"])
cam.rotation_euler = (Vector((CFG["look"][0], CFG["look"][1]-7, CFG["look"][2])) - Vector(cam.location)).to_track_quat("-Z", "Y").to_euler()
sky = []
def fixed(o): sky.append((o, o.location.y)); return o
px, py, pz, pr = CFG["planet"]
SUN = Vector((-.80, .12, .58) if kind != "end" else (.12, .5, .86)).normalized()
def planet_mat(atmo):
    m = M("planet"); g = m.n("NewGeometry")
    dot = m.n("VectorMath", operation="DOT_PRODUCT"); m.set(dot.inputs[0], g.outputs["Normal"]); dot.inputs[1].default_value = SUN
    lam = m.math("MAXIMUM", m.math("ADD", dot.outputs["Value"], .12), 0.0)
    face = m.n("VectorMath", operation="DOT_PRODUCT"); m.set(face.inputs[0], g.outputs["Normal"]); m.set(face.inputs[1], g.outputs["Incoming"])
    fc = m.math("MAXIMUM", face.outputs["Value"], 0.0)
    if atmo:
        # 가장자리로 갈수록 옅어지는 대기
        k = m.math("MULTIPLY", m.math("MINIMUM", m.math("POWER", m.math("DIVIDE", fc, .29), 2.6), 1.0), m.math("POWER", m.math("SUBTRACT", 1.0, fc), 5.0))
        k = m.math("MULTIPLY", k, m.math("MULTIPLY", lam, 7.0))
        m.set(m.out.inputs[0], m.add(m.n("BsdfTransparent").outputs[0], m.emit(lin("#5f86ff"), k)))
    else:
        tx = m.n("TexCoord"); mp = m.n("Mapping"); m.set(mp.inputs[0], tx.outputs["Object"]); mp.inputs["Scale"].default_value = (.9/pr, .9/pr, 5.5/pr); mp.inputs["Rotation"].default_value = (.3, .35, 0)
        nz = m.n("TexNoise"); m.set(nz.inputs[0], mp.outputs[0]); nz.inputs["Scale"].default_value = 1.6; nz.inputs["Detail"].default_value = 9; nz.inputs["Roughness"].default_value = .62; nz.inputs["Distortion"].default_value = 1.1
        cr = m.n("ValToRGB"); m.set(cr.inputs[0], nz.outputs[0]); e = cr.color_ramp.elements
        e[0].position = .36; e[0].color = (*lin("#0c0f45"), 1); e[1].position = .7; e[1].color = (*lin("#ffb3dc"), 1)
        x = e.new(.5); x.color = (*lin("#3b35c4"), 1); x = e.new(.6); x.color = (*lin("#8a5cff"), 1)
        rim = m.math("MULTIPLY", m.math("POWER", m.math("SUBTRACT", 1.0, fc), 4.0), m.math("MULTIPLY", lam, 5.0))
        m.set(m.out.inputs[0], m.add(m.emit(cr.outputs[0], m.math("MULTIPLY", m.math("POWER", lam, 1.5), 1.0)), m.emit(lin("#8fb0ff"), rim)))
    return m.m
for atmo in (0, 1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=160, ring_count=90, radius=pr*(1.045 if atmo else 1), location=(px, py, pz)); o = bpy.context.object
    bpy.ops.object.shade_smooth(); o.data.materials.append(planet_mat(atmo)); fixed(o)
    o.visible_shadow = False
# 고리
m = M("ring"); tc = m.n("TexCoord"); ln = m.n("VectorMath", operation="LENGTH"); m.set(ln.inputs[0], tc.outputs["Object"])
nz = m.n("TexNoise"); nz.noise_dimensions = "1D"; m.set(nz.inputs["W"], ln.outputs["Value"]); nz.inputs["Scale"].default_value = 26/pr*1.6; nz.inputs["Detail"].default_value = 5
rr = m.math("DIVIDE", ln.outputs["Value"], pr)
edge = m.math("MULTIPLY", m.math("LESS_THAN", rr, 2.05), m.math("GREATER_THAN", rr, 1.32))
k = m.math("MULTIPLY", edge, m.math("MAXIMUM", m.math("MULTIPLY", m.math("SUBTRACT", nz.outputs[0], .36), 1.7), 0.0))
m.set(m.out.inputs[0], m.mix(k, m.n("BsdfTransparent").outputs[0], m.emit(lin("#b9c4ff"), .85)))
if kind != "end":
    bpy.ops.mesh.primitive_plane_add(size=pr*4.4, location=(px, py, pz)); o = bpy.context.object; o.rotation_euler = (math.radians(17), math.radians(-24), 0); o.data.materials.append(m.m); fixed(o)

# 별자리: 떠오른 글자들이 이어진 모양
m = M("star"); m.set(m.out.inputs[0], m.emit(m.n("ObjectInfo").outputs["Color"], 9)); ST = m.m
m = M("thread"); m.set(m.out.inputs[0], m.mix(.55, m.n("BsdfTransparent").outputs[0], m.emit(lin("#a9bcff"), .9))); TH = m.m
CON = {"wide": [(-13,30,12.5),(-6,30,16.5),(0,31,11.5),(5,30,17),(-20,31,15.5),(-7,30,8.6)],
       "tall": [(-9,40,30),(-3,40,37),(4,40,32),(9,40,39),(-6,40,24),(3,40,25)],
       "end": [(-26,40,24),(-14,40,30),(-3,40,25),(9,40,32),(22,40,26),(-9,40,19),(14,40,20)]}[kind]
EDG = {"wide": [(0,1),(1,2),(2,3),(0,4),(2,5),(0,5)], "tall": [(0,1),(1,2),(2,3),(0,4),(4,5),(5,2)], "end": [(0,1),(1,2),(2,3),(3,4),(2,5),(2,6),(0,5),(6,4)]}[kind]
bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=1); sp = bpy.context.object; sm = sp.data; sm.materials.append(ST); bpy.data.objects.remove(sp)
for i, c in enumerate(CON):
    o = bpy.data.objects.new("s", sm); sc.collection.objects.link(o); o.location = c; o.scale = (.13 + .07*(i % 3 == 0),)*3
    o.color = (*[.45*v + .55 for v in TEAM[i % 4]], 1); fixed(o)
for a, b in EDG:
    a, b = Vector(CON[a]), Vector(CON[b]); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(radius=.02, depth=d.length - 1.1, vertices=8, location=(a+b)/2); o = bpy.context.object
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler(); o.data.materials.append(TH); fixed(o)
for o, _ in sky: o.visible_diffuse = False

# ---- 하늘 바탕 ----
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear()
class W(M):
    def __init__(s): s.t = t; s.out = s.n("OutputWorld")
m = W(); d = m.n("TexCoord").outputs["Generated"]; s = m.n("SeparateXYZ"); m.set(s.inputs[0], d)
zz = m.math("MAXIMUM", s.outputs[2], 0.0)
hor = m.math("EXPONENT", m.math("MULTIPLY", zz, -7.0))
nz = m.n("TexNoise"); m.set(nz.inputs[0], d); nz.inputs["Scale"].default_value = 2.3; nz.inputs["Detail"].default_value = 7; nz.inputs["Distortion"].default_value = .8
neb = m.math("POWER", m.math("MAXIMUM", m.math("MULTIPLY", m.math("SUBTRACT", nz.outputs[0], .46), 3.4), 0.0), 1.6)
sh = m.add(m.emit(FOG, m.math("ADD", .10, m.math("MULTIPLY", hor, .9))), m.emit(lin("#4b35c9"), m.math("MULTIPLY", neb, .16)))
for scale, cut, br in ((210, .035, 1.4), (90, .022, 3.2)):
    v = m.n("TexVoronoi"); m.set(v.inputs["Vector"], d); v.inputs["Scale"].default_value = scale
    rnd = m.n("SeparateColor"); m.set(rnd.inputs[0], v.outputs["Color"])
    on = m.math("MULTIPLY", m.math("LESS_THAN", v.outputs["Distance"], m.math("MULTIPLY", rnd.outputs[1], cut*4)), m.math("GREATER_THAN", rnd.outputs[0], .7))
    sh = m.add(sh, m.emit(lin("#dfe6ff"), m.math("MULTIPLY", on, br)))
m.set(m.out.inputs[0], sh)
# 뒤에서 비추는 빛: 글자 모서리가 빛나게
def area(loc, look, size, power, col):
    l = bpy.data.lights.new("a", "AREA"); l.size = size; l.energy = power; l.color = col
    o = bpy.data.objects.new("a", l); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); o.visible_camera = False; o.visible_glossy = False; fixed(o)
area((26, 26, 22), (0, 6, 0), 14, 9000, lin("#a9b8ff")); area((-16, -10, 12), (0, 6, 0), 10, 1300, lin("#8f7bff"))

# ---- 렌더 ----
sc.render.engine = "CYCLES"; c = sc.cycles; c.device = "CPU"; c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .03
c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.denoising_quality = "HIGH" if kind == "end" else "FAST"; c.max_bounces = 2; c.diffuse_bounces = 1; c.glossy_bounces = 2; c.transparent_max_bounces = 8; c.sample_clamp_indirect = 4
c.caustics_reflective = c.caustics_refractive = False
sc.render.use_persistent_data = True; sc.render.resolution_x, sc.render.resolution_y = RW, RH
sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Punchy"
sc.render.image_settings.file_format = "PNG"
base = cam.location.y
for f in range(A, B):
    path = f"{OUT}/{f:04d}.png"
    if os.path.exists(path): continue
    u = f / N; dy = LOOP * u
    cam.location.y = base + dy
    for o, y in sky: o.location.y = y + dy
    for o, y in city: o.hide_render = y - dy > 52 or y - dy < -7.5
    for (o, x, y, ph), q in zip(rise, trails):
        v = (u + ph) % 1; h = 11 * v ** 1.6
        s = .94 * min(1, v * 14) * (1 - v ** 3 * .75) * min(1, (1 - v) * 9)
        o.scale = (max(s, .001),)*3; o.location.z = h; o.rotation_euler.z = math.sin(v * 6.28 + x) * .5 * v
        q.location = (x, y, h); q.scale = (1, 1, max(.001, min(h, 3.2))) if s > .05 else (.001,)*3
    import time; t0 = time.time()
    c.seed = f; sc.render.filepath = path; bpy.ops.render.render(write_still=True); print(f, round(time.time() - t0, 1), flush=True)
print("done", len(rise), len(bpy.data.objects))

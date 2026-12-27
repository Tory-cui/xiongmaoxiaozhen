"""3D 器物定制子系统 - 接口端到端自动化测试。

运行：
    cd subsystem-3d-craft
    pytest -q tests/test_api.py

测试使用临时 SQLite 数据库与 mock 打印机，不污染真实数据、不依赖物理硬件。
"""

from __future__ import annotations

import json
import os
import re
import struct
import tempfile
from pathlib import Path
from urllib.parse import unquote

# 必须在导入 backend.main 之前设置，避免测试写业务库
_TEST_DB = Path(tempfile.mkdtemp(prefix="craft3d_test_")) / "test.db"
os.environ["DATABASE_PATH"] = str(_TEST_DB)
os.environ["PRINTER_TYPE"] = "mock"
os.environ["PRINTER_API_KEY"] = ""

import pytest
from fastapi.testclient import TestClient

from backend import database, main
from backend.printer_api import PrinterAPI, PrinterSettings

SESSION_ID = "8f14e45f-ceea-467a-9c4e-1234567890ab"


@pytest.fixture()
def client():
    """每个用例重置数据库与 mock 打印机状态。"""
    with database.get_connection() as conn:
        conn.execute("DELETE FROM event_log")
        conn.execute("DELETE FROM print_job")
        conn.execute("DELETE FROM session")
    main.printer_api = PrinterAPI(PrinterSettings.from_env())
    with TestClient(main.app) as c:
        yield c


def test_frontend_assets_reachable(client):
    """前端相对路径资源在根路径 / 下必须可直接命中，且禁强缓存，避免空白页或旧版缓存。"""
    root = client.get("/")
    assert root.status_code == 200
    assert "no-store" in root.headers.get("cache-control", "")
    assert "part-tabs" in root.text
    for path in (
        "/style.css",
        "/script.js",
        "/three/three.module.js",
        "/three/addons/controls/OrbitControls.js",
        "/three/addons/loaders/GLTFLoader.js",
        "/static/style.css",
    ):
        assert client.get(path).status_code == 200, path
    assert "no-store" in client.get("/script.js").headers.get("cache-control", "")


def test_two_step_guofeng_layout(client):
    """两步单器物国风页面：先择器、再敷彩，一次只渲染一个 3D 画布，含山地国风装饰元素。"""
    html = client.get("/").text
    assert 'id="stage-select"' in html
    assert 'id="stage-customize"' in html
    assert 'class="stage hidden"' in html
    assert 'id="model-cards"' in html
    assert 'id="viewport"' in html
    assert 'id="btn-back"' in html
    assert 'id="btn-clay"' in html
    assert 'class="scene-ink"' in html
    for motif in ("远山", "竹枝", "古树", "火焰", "熊猫剪影", "老虎剪影"):
        assert motif in html
    css = client.get("/style.css").text
    assert "--paper:" in css
    assert "--cinnabar:" in css
    assert ".scene-ink" in css
    js = client.get("/script.js").text
    assert "showStage('select')" in js
    assert "showStage('customize')" in js
    assert "activePreview.dispose()" in js
    # 内嵌预览禁止 createWritable 时，一键导出必须降级为普通下载，而不是误报失败。
    assert "downloadStlBlob" in js
    assert "window.self !== window.top" in js
    assert "已导出到浏览器下载目录" in js


def test_game_assets_reachable(client):
    """金碧正街 3D 剧情游戏静态资源可达且禁强缓存，复用本地 Three.js 与 3D 子系统。"""
    game = client.get("/game/")
    assert game.status_code == 200
    assert "no-store" in game.headers.get("cache-control", "")
    assert "金碧正街" in game.text
    for path in (
        "/game/style.css",
        "/game/main.js",
        "/game/scene.js",
        "/game/story.js",
        "/game/xiangqi.js",
        "/game/sheep.js",
        "/three/three.module.js",
    ):
        res = client.get(path)
        assert res.status_code == 200, path
    assert "no-store" in client.get("/game/main.js").headers.get("cache-control", "")
    scene = client.get("/game/scene.js").text
    assert "createStiltHouse" in scene
    assert "NPC_DEFS" in scene
    assert "createSoftPerson" in scene
    # 古朴程序化材质、花草树木填充与人物细节增强
    for keyword in (
        "stoneTexture", "wallTexture", "woodTexture", "tileTexture", "bankTexture",
        "createHuanggeTree", "createBambooClump", "createFlowerBed", "createGrassClump",
        "createShrub", "createVine",
        # 果冻体（陆小果式圆球）角色体系：共享几何缓存、卡通墨线、球面贴花与弹性步态
        "createPandaCharacter", "cachedGeo", "inkMesh", "posePerson",
        "applyPandaMotion", "updateFace", "registerFade", "updateCrowdFade",
        "jellyBodyGeometry", "spherePatch", "leafGeometry", "faceZ",
    ):
        assert keyword in scene, keyword
    # 贴地翻滚：球心只降不升（不腾空），水平位移积分等于球周长（纯滚动不滑步）
    assert "PANDA_PIVOT - settle * (PANDA_PIVOT - (JELLY_R + 0.025))" in scene
    assert "2 * Math.PI * 0.60 / controls.rollDuration" in scene
    assert "panda_sfx.js" in client.get("/game/main.js").text or "createPandaSfx" in scene


def test_draw_guess_stall_integration(client):
    """画师对话后接入联机小游戏「热梗你画我猜」：静态页、入口与 postMessage 联动齐备。"""
    page = client.get("/game/draw-guess/")
    assert page.status_code == 200
    assert "热梗你画我猜" in page.text
    assert "WorkBuddyCloud" in page.text
    assert "postToParent" in page.text
    assert "dg:round_end" in page.text
    assert client.get("/game/draw-guess/stall-demo.html").status_code == 200

    story = client.get("/game/story.js").text
    assert "来一局热梗你画我猜" in story
    assert "onOpenMinigame?.('drawGuess')" in story

    main_js = client.get("/game/main.js").text
    for keyword in (
        "mountDrawGuess", "closeDrawGuess", "meme-draw-guess",
        "./draw-guess/?embed=1", "dg:ready", "dg:joined", "dg:round_end",
    ):
        assert keyword in main_js, keyword
    assert ".drawguess-frame" in client.get("/game/style.css").text


def test_sheep_two_levels_and_story_clue(client):
    """羊了个羊双关卡独立重开、第二关保证有解，通关后写入独立线索。"""
    sheep = client.get("/game/sheep.js").text
    assert "第一关 · 入门" in sheep
    assert "第二关 · 进阶" in sheep
    assert "undoLimit: 3" in sheep
    assert "shuffleLimit: 2" in sheep
    assert "assignSolvableTypes" in sheep  # 反向构造合法消除序列，保证有解
    assert "levelStates[currentLevel] = createLevelState(currentLevel)" in sheep
    story = client.get("/game/story.js").text
    assert "sheepLevel2Won" in story
    assert "线索二 · 叠层之巧" in story


def test_openapi_and_models(client):
    """OpenAPI 文档可用，器物与色板来自配置表。"""
    spec = client.get("/openapi.json").json()
    assert spec["info"]["title"] == "3D 器物定制子系统 API"
    for path in (
        "/api/models",
        "/api/models/{model_id}/glb",
        "/api/models/{model_id}/stl",
        "/api/printer/connect",
        "/api/printer/status",
        "/api/printer/print",
        "/api/printer/stop",
        "/api/events",
        "/api/print/jobs",
    ):
        assert path in spec["paths"]

    res = client.get("/api/models")
    assert res.status_code == 200
    data = res.json()
    assert data["schema_version"] == "1.1"
    assert [m["id"] for m in data["models"]] == ["chuanyu_bracelet", "jingchu_pendant"]
    assert [m["name"] for m in data["models"]] == ["川渝熊猫手环", "荆楚神龙项链"]
    assert all(m.get("tripo_prompt") for m in data["models"])
    assert all(len(m.get("parts", [])) == 4 for m in data["models"])
    assert [p["slot"] for p in data["models"][0]["parts"]] == [0, 1, 2, 3]
    assert len(data["palette"]) == 9
    assert data["models"][0]["preview_url"] == "/api/models/chuanyu_bracelet/glb"
    assert data["models"][0]["stl_url"] == "/api/models/chuanyu_bracelet/stl"


def test_glb_and_stl_assets(client):
    """GLB 为合法 glTF 2.0，STL 为合法二进制且文件名含器物名+时间戳。"""
    glb = client.get("/api/models/chuanyu_bracelet/glb")
    assert glb.status_code == 200
    assert glb.content[:4] == b"glTF"
    assert struct.unpack_from("<I", glb.content, 4)[0] == 2
    # 模型资产 4 个部位槽均为固定白色，分部位配色完全由前端实时控制
    # glTF 2.0 规范中 baseColorFactor 缺省即为 [1,1,1,1]，Blender 5.x 导出会省略默认值
    json_len = struct.unpack_from("<I", glb.content, 12)[0]
    gltf_doc = json.loads(glb.content[20 : 20 + json_len])
    assert [m["name"] for m in gltf_doc["materials"]] == [
        "Part_0_Body", "Part_1_Outer", "Part_2_Core", "Part_3_Accent"
    ]
    for mat in gltf_doc["materials"]:
        pbr = mat["pbrMetallicRoughness"]
        assert pbr.get("baseColorFactor", [1.0, 1.0, 1.0, 1.0]) == [1.0, 1.0, 1.0, 1.0]
    assert len(gltf_doc["meshes"][0]["primitives"]) == 4
    assert not gltf_doc.get("textures")
    assert not gltf_doc.get("images")

    stl = client.get("/api/models/jingchu_pendant/stl")
    assert stl.status_code == 200
    disposition = unquote(stl.headers.get("content-disposition", ""))
    assert "荆楚神龙项链_" in disposition
    assert re.search(r"\d{8}_\d{6}\.stl", disposition)
    tris = struct.unpack_from("<I", stl.content, 80)[0]
    assert len(stl.content) == 84 + 50 * tris

    assert client.get("/api/models/unknown/glb").status_code == 404
    assert client.get("/api/models/unknown/stl").status_code == 404


def test_print_requires_confirm_and_connection(client):
    """未二次确认返回 400；未连接返回 409。"""
    no_confirm = client.post(
        "/api/printer/print",
        json={"model_id": "chuanyu_bracelet", "session_id": SESSION_ID, "confirm": False},
    )
    assert no_confirm.status_code == 400

    assert client.get("/api/printer/status").json()["connected"] is False
    not_connected = client.post(
        "/api/printer/print",
        json={"model_id": "chuanyu_bracelet", "session_id": SESSION_ID, "confirm": True},
    )
    assert not_connected.status_code == 409


def test_full_print_flow_and_events(client):
    """完整流程：连接 -> 下发 -> 状态/进度/温度 -> 急停 -> 任务查询 -> 事件入库。"""
    connect = client.post(
        "/api/printer/connect",
        json={"session_id": SESSION_ID, "printer_type": "mock"},
    )
    assert connect.status_code == 200
    assert connect.json()["connected"] is True
    assert connect.json()["mode"] == "mock"

    submit = client.post(
        "/api/printer/print",
        json={
            "model_id": "chuanyu_bracelet",
            "session_id": SESSION_ID,
            "color_id": "zhusha",
            "confirm": True,
        },
    )
    assert submit.status_code == 200
    job = submit.json()
    assert job["accepted"] is True
    assert job["filename"] == "pre_sliced.gcode"
    job_id = job["job_id"]

    status = client.get("/api/printer/status").json()
    assert status["connected"] is True
    assert status["progress"] > 0
    assert status["temperature_nozzle"] == 205.0
    assert status["temperature_bed"] == 60.0
    assert status["active_job"]["job_id"] == job_id

    stop = client.post(
        "/api/printer/stop", json={"session_id": SESSION_ID, "reason": "自动化测试"}
    )
    assert stop.status_code == 200
    assert stop.json()["stopped"] is True
    assert stop.json()["job_id"] == job_id

    jobs = client.get("/api/print/jobs", params={"session_id": SESSION_ID}).json()
    assert jobs["count"] == 1
    assert jobs["jobs"][0]["status"] == "stopped"

    events = database.get_events(session_id=SESSION_ID)
    types = {e["event_type"] for e in events}
    assert {"printer_connect", "print_submit", "stop"}.issubset(types)
    assert all("consent" in e and "timestamp" in e for e in events)
    assert all("ip" not in e and "device_id" not in e for e in events)


def test_event_reporting_and_validation(client):
    """埋点入库与非法事件拒绝；consent 布尔保留。"""
    for event_type in ("select", "color_change", "export", "error"):
        res = client.post(
            "/api/events",
            json={
                "session_id": SESSION_ID,
                "event_type": event_type,
                "model_id": "jingchu_pendant",
                "color_id": "shilv",
                "status": "ok",
                "consent": False,
            },
        )
        assert res.status_code == 200
        assert res.json()["ok"] is True
        assert isinstance(res.json()["event_id"], int)

    bad = client.post(
        "/api/events",
        json={"session_id": SESSION_ID, "event_type": "unknown_type"},
    )
    assert bad.status_code == 422

    stored = database.get_events(session_id=SESSION_ID)
    assert {e["event_type"] for e in stored} == {"select", "color_change", "export", "error"}


def test_region_passthrough_for_regional_analysis(client):
    """地区标识由主体验前端显式传入并随埋点入库，可按地区过滤，不含 IP/设备字段。"""
    res = client.post(
        "/api/events",
        json={
            "session_id": SESSION_ID,
            "event_type": "color_change",
            "model_id": "chuanyu_bracelet",
            "color_id": "shilv",
            "region": "CN-SW",
            "consent": False,
        },
    )
    assert res.status_code == 200
    rows = database.get_events(region="CN-SW")
    assert len(rows) == 1
    assert rows[0]["region"] == "CN-SW"
    assert rows[0]["color_id"] == "shilv"
    assert database.get_events(region="OVERSEAS") == []
    assert all("ip" not in r and "device_id" not in r for r in rows)

    # 打印接口同样透传 region
    assert client.post(
        "/api/printer/connect",
        json={"session_id": SESSION_ID, "printer_type": "mock", "region": "CN-SW"},
    ).status_code == 200
    assert client.post(
        "/api/printer/print",
        json={
            "model_id": "jingchu_pendant",
            "session_id": SESSION_ID,
            "color_id": "yuebai",
            "confirm": True,
            "region": "CN-SW",
        },
    ).status_code == 200
    assert len(database.get_events(region="CN-SW")) == 3

"""FastAPI 入口：独立 3D 器物定制子系统 REST 接口。

本模块是【跨地域传统器物审美采集与文化传播系统】的制造交互模块（非游戏），
面向不同地区用户展示两款中国传统文创器物、采集匿名审美选择并支持实物 3D 打印验证。

启动方式（项目根目录执行）：
    python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

接口文档：
    http://127.0.0.1:8000/docs （Swagger UI）
    http://127.0.0.1:8000/openapi.json

模块职责：
    - main.py          路由、参数校验、白名单与二次确认、静态前端托管
    - database.py      SQLite 表与 CRUD
    - event_service.py 事件埋点
    - printer_api.py   打印机适配器（接力修改点）
    - model_config.json 器物配置表（新增器物只改这里）

安全约束：
    - 导出只使用配置表内的预置 STL，禁止前端上传模型。
    - 打印只下发配置表内的预置 G-code，且下发前必须 confirm=true。
    - 打印机密钥与超时只从 .env 读取，不通过接口传递、不入库。

// TODO: 接力扩展点 - 后续对接主文化体验前端与游戏主流程（OpenDev 负责文化介绍、用户地区选择、体验流程、解锁入口与游戏通关入口；可 iframe 嵌入本页并透传 region；当前阶段不开发游戏逻辑）
// TODO: 接力扩展点 - 后续接入隐私同意开关（前端先取 consent，再随 /api/events 与打印接口上报）
// TODO: 接力扩展点 - 后续接入统计分析后台（LongCat 读取 SQLite event_log，按 region 生成地区偏好报表与市场策略分析）
// TODO: 接力扩展点 - 后续接入大模型引导 Agent（AIPing 讲解文化、操作指引、回答用户疑问并调用本接口）
// TODO: 接力扩展点 - 后续多语言（前端文案抽离 i18n 字典；接口 ID 与枚举保持稳定）
// TODO: 接力扩展点 - 后续增加更多器物（仅在 model_config.json 追加记录并放入 assets/models/<id>/）
"""

from __future__ import annotations

import json
import logging
import os
import sys
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Literal, Optional

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from dotenv import load_dotenv

load_dotenv(BACKEND_DIR / ".env", override=False)

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field as _PydanticField, field_validator


def Field(*args: Any, **kwargs: Any) -> Any:
    """Pydantic Field 兼容封装：把 example 转为 json_schema_extra（适配 Pydantic v2 规范）。"""
    example = kwargs.pop("example", None)
    if example is not None:
        kwargs["json_schema_extra"] = {"example": example}
    return _PydanticField(*args, **kwargs)

from backend import database, event_service
from backend.printer_api import PrinterAPI, PrinterError, PrinterSettings

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)")
logger = logging.getLogger("craft3d")

FRONTEND_DIR = PROJECT_ROOT / "frontend"
GAME_DIR = PROJECT_ROOT / "game"  # 金碧正街 3D 剧情游戏（复用本子系统 API，后续由 OpenDev 接入主流程）
CONFIG_PATH = BACKEND_DIR / "model_config.json"


# =============================================================================
# 器物配置加载（新增器物只需编辑 model_config.json）
# =============================================================================


def load_model_config() -> dict[str, Any]:
    """加载并校验器物配置表。

    Returns:
        dict: 包含 schema_version / palette / models 的配置字典

    Raises:
        RuntimeError: 配置文件缺失或格式错误
    """
    with CONFIG_PATH.open("r", encoding="utf-8") as fh:
        config = json.load(fh)
    if not isinstance(config.get("models"), list) or not isinstance(config.get("palette"), list):
        raise RuntimeError("model_config.json 必须包含 models 与 palette 数组")
    return config


MODEL_CONFIG = load_model_config()
MODEL_BY_ID: dict[str, dict[str, Any]] = {
    item["id"]: item for item in MODEL_CONFIG["models"]
}
ALLOWED_COLOR_IDS: frozenset[str] = frozenset(
    color["id"] for color in MODEL_CONFIG["palette"]
)
ALLOWED_GCODE_PATHS: frozenset[Path] = frozenset(
    (PROJECT_ROOT / item["assets"]["gcode"]).resolve()
    for item in MODEL_CONFIG["models"]
)


def resolve_asset(relative_path: str) -> Path:
    """把配置表中的相对路径解析为项目根目录内的安全绝对路径。

    Args:
        relative_path: 如 'assets/models/chuanyu_bracelet/preview.glb'

    Returns:
        Path: 解析后的绝对路径

    Raises:
        HTTPException: 路径越界或文件不存在时 404
    """
    target = (PROJECT_ROOT / relative_path).resolve()
    if PROJECT_ROOT not in target.parents and target != PROJECT_ROOT:
        raise HTTPException(status_code=404, detail="资产路径越界")
    if not target.is_file():
        raise HTTPException(status_code=404, detail=f"资产文件不存在: {relative_path}")
    return target


def export_filename(model_name: str, suffix: str = ".stl") -> str:
    """生成带器物名与时间戳的导出文件名（清洗文件系统非法字符）。

    Args:
        model_name: 器物中文名
        suffix: 文件扩展名

    Returns:
        str: 例如 '川渝手环_20261224_214000.stl'
    """
    safe_name = "".join(
        ch for ch in model_name if ch not in '\\/:*?"<>|' and ord(ch) > 31
    ).strip() or "craft"
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    return f"{safe_name}_{stamp}{suffix}"


# =============================================================================
# 请求 / 响应模型（OpenAPI 文档示例均在此定义）
# =============================================================================


class PaletteColor(BaseModel):
    """固定色板颜色，仅影响前端预览视觉，不修改 STL / G-code。"""

    id: str = Field(..., description="颜色 ID，如 bronze", example="bronze")
    name: str = Field(..., description="颜色名称", example="古铜金")
    hex: str = Field(..., description="十六进制颜色值", example="#B87333")


class ModelInfo(BaseModel):
    """器物列表条目。"""

    id: str = Field(..., description="器物唯一 ID", example="chuanyu_bracelet")
    name: str = Field(..., description="器物展示名称", example="川渝手环")
    description: str = Field(..., description="器物简短说明", example="外圈熊猫吉祥物与火焰元素，川渝传统纹路")
    tripo_prompt: Optional[str] = Field(
        default=None,
        description="后台 Tripo 建模描述提示词，供 AIPing 后续文化讲解复用",
        example="川渝熊猫手环：外圈带有浓郁的川渝风格传统悬浮纹路...",
    )
    parts: list[dict[str, Any]] = Field(
        default_factory=list,
        description="可分部位配色的部位列表（id / name / slot），与 GLB 材质槽一一对应",
        example=[{"id": "body", "name": "主体环身", "slot": 0}],
    )
    print_info: dict[str, Any] = Field(
        default_factory=dict,
        description="预置打印参数（材料、层高、预计分钟）",
        example={"material": "PLA", "layer_height_mm": 0.2, "estimated_minutes": 42},
    )
    camera: dict[str, Any] = Field(
        default_factory=dict,
        description="Three.js 推荐相机位置与焦点",
        example={"position": [0.0, 0.35, 2.6], "target": [0.0, 0.0, 0.0]},
    )
    preview_url: str = Field(
        ..., description="预览 GLB 接口地址", example="/api/models/chuanyu_bracelet/glb"
    )
    stl_url: str = Field(
        ..., description="导出 STL 接口地址", example="/api/models/chuanyu_bracelet/stl"
    )


class ModelsResponse(BaseModel):
    """GET /api/models 响应。"""

    schema_version: str = Field(..., description="配置表版本", example="1.0")
    palette: list[PaletteColor] = Field(..., description="固定色板")
    models: list[ModelInfo] = Field(..., description="器物列表")


REGION_DESCRIPTION = (
    "由主文化体验前端（OpenDev）显式传入的地区标识（如 CN-SW / overseas），"
    "供 LongCat 做地区偏好分析；本模块不通过 IP 推断地区，可为空"
)


class PrinterConnectRequest(BaseModel):
    """POST /api/printer/connect 请求。"""

    region: Optional[str] = Field(
        default=None, max_length=64, description=REGION_DESCRIPTION, example="CN-SW"
    )
    address: Optional[str] = Field(
        default=None,
        description="扫描/填写的打印机地址；留空则使用 .env 中 PRINTER_BASE_URL",
        example="http://127.0.0.1:5000",
    )
    printer_type: Optional[Literal["octoprint", "moonraker", "mock"]] = Field(
        default=None,
        description="打印机固件类型；留空则使用 .env 中 PRINTER_TYPE",
        example="octoprint",
    )
    session_id: Optional[str] = Field(
        default=None,
        description="随机会话 ID，用于 printer_connect 埋点",
        example="8f14e45f-ceea-467a-9c4e-1234567890ab",
    )

    @field_validator("address")
    @classmethod
    def validate_address(cls, value: Optional[str]) -> Optional[str]:
        """校验地址协议，仅允许 http/https。"""
        if value is None or not value.strip():
            return None
        value = value.strip().rstrip("/")
        if not (value.startswith("http://") or value.startswith("https://")):
            raise ValueError("打印机地址必须以 http:// 或 https:// 开头")
        return value


class PrinterConnectResponse(BaseModel):
    """POST /api/printer/connect 响应。"""

    connected: bool = Field(..., description="是否连接成功", example=True)
    printer_type: str = Field(..., description="固件类型", example="octoprint")
    address: str = Field(..., description="本次连接的地址", example="http://127.0.0.1:5000")
    mode: str = Field(..., description="real 或 mock", example="mock")
    version: Optional[str] = Field(default=None, description="打印机服务版本", example="1.9.0")
    message: str = Field(..., description="连接结果说明", example="演示打印机已就绪")


class PrinterStatusResponse(BaseModel):
    """GET /api/printer/status 响应。"""

    connected: bool = Field(..., description="打印机是否就绪", example=True)
    printer_type: str = Field(..., description="固件类型", example="mock")
    mode: str = Field(..., description="real 或 mock", example="mock")
    state: str = Field(..., description="打印机状态", example="printing")
    progress: float = Field(..., description="打印进度百分比 0-100", example=45.0)
    temperature_nozzle: Optional[float] = Field(
        default=None, description="喷嘴温度（℃）", example=205.0
    )
    temperature_bed: Optional[float] = Field(
        default=None, description="热床温度（℃）", example=60.0
    )
    job_name: Optional[str] = Field(
        default=None, description="当前打印文件名", example="pre_sliced.gcode"
    )
    message: str = Field(..., description="状态描述", example="模拟状态: printing")
    active_job: Optional[dict[str, Any]] = Field(
        default=None, description="关联的本地打印任务记录"
    )


class PrintSubmitRequest(BaseModel):
    """POST /api/printer/print 请求（必须二次确认）。"""

    model_id: str = Field(..., description="器物 ID", example="chuanyu_bracelet")
    session_id: str = Field(
        ..., description="随机会话 ID", example="8f14e45f-ceea-467a-9c4e-1234567890ab"
    )
    color_id: Optional[str] = Field(
        default=None,
        description="当前预览颜色 ID，仅用于埋点记录，不影响 G-code",
        example="bronze",
    )
    confirm: bool = Field(
        default=False,
        description="二次确认标志，必须为 true 才允许下发",
        example=True,
    )
    region: Optional[str] = Field(
        default=None, max_length=64, description=REGION_DESCRIPTION, example="CN-SW"
    )


class PrintSubmitResponse(BaseModel):
    """POST /api/printer/print 响应。"""

    job_id: str = Field(..., description="打印任务 UUID", example="b2c4...")
    model_id: str = Field(..., description="器物 ID", example="chuanyu_bracelet")
    status: str = Field(..., description="任务状态", example="printing")
    accepted: bool = Field(..., description="打印机是否接收", example=True)
    filename: str = Field(..., description="下发的预置 G-code 文件名", example="pre_sliced.gcode")
    message: str = Field(..., description="下发结果说明", example="演示打印机已接收预置 G-code")


class StopRequest(BaseModel):
    """POST /api/printer/stop 请求。"""

    session_id: Optional[str] = Field(
        default=None,
        description="随机会话 ID，用于 stop 埋点",
        example="8f14e45f-ceea-467a-9c4e-1234567890ab",
    )
    reason: Optional[str] = Field(
        default=None, description="急停原因（可选，非 PII）", example="用户手动急停"
    )
    region: Optional[str] = Field(
        default=None, max_length=64, description=REGION_DESCRIPTION, example="CN-SW"
    )


class StopResponse(BaseModel):
    """POST /api/printer/stop 响应。"""

    stopped: bool = Field(..., description="指令是否下发成功", example=True)
    message: str = Field(..., description="停止结果说明", example="演示打印机已停止")
    job_id: Optional[str] = Field(default=None, description="被中止的任务 ID")


class EventRequest(BaseModel):
    """POST /api/events 埋点上报请求。"""

    session_id: str = Field(
        ..., min_length=1, max_length=128, description="随机会话 ID（UUID）",
        example="8f14e45f-ceea-467a-9c4e-1234567890ab",
    )
    event_type: str = Field(
        ...,
        description="操作类型: select / color_change / export / printer_connect / print_submit / stop / error",
        example="select",
    )
    model_id: Optional[str] = Field(default=None, description="器物 ID", example="chuanyu_bracelet")
    color_id: Optional[str] = Field(default=None, description="选中颜色 ID", example="bronze")
    job_id: Optional[str] = Field(default=None, description="任务 ID")
    status: str = Field(default="ok", description="结果状态", example="ok")
    consent: bool = Field(
        default=False, description="隐私同意开关（布尔预留）", example=False
    )
    timestamp: Optional[str] = Field(
        default=None, description="可选 ISO 8601 时间；留空由服务端生成"
    )
    detail: Optional[dict[str, Any]] = Field(
        default=None, description="可选附加信息（禁止写设备标识 / IP）"
    )
    region: Optional[str] = Field(
        default=None, max_length=64, description=REGION_DESCRIPTION, example="CN-SW"
    )


class EventResponse(BaseModel):
    """POST /api/events 响应。"""

    ok: bool = Field(..., description="是否入库成功", example=True)
    event_id: Optional[int] = Field(default=None, description="event_log 自增主键", example=12)
    event_type: str = Field(..., description="规范化后的事件类型", example="select")
    consent: bool = Field(..., description="本次事件的 consent 值", example=False)


class PrintJobResponse(BaseModel):
    """GET /api/print/jobs 响应。"""

    jobs: list[dict[str, Any]] = Field(..., description="打印任务列表")
    count: int = Field(..., description="返回条数", example=1)


# =============================================================================
# FastAPI 应用初始化
# =============================================================================

app = FastAPI(
    title="3D 器物定制子系统 API",
    version="1.0.0",
    description=(
        "独立运行的 3D 器物定制子系统：川渝熊猫手环 / 荆楚神龙项链白色模型预览、"
        "9 款中国传统色 DIY 配色、预置 STL 一键导出、OctoPrint / Moonraker 打印下发与急停、事件埋点。\n\n"
        "**接力约定**：本接口清单与入参出参格式保持稳定，"
        "OpenDev / LongCat / AIPing 直接依赖以下路径对接。"
    ),
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "*").split(",")
    if origin.strip()
] or ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

database.init_db()
printer_api = PrinterAPI(PrinterSettings.from_env())

if FRONTEND_DIR.is_dir():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


def _fallback_session(request: Request) -> str:
    """从请求体或查询参数尽力提取 session_id 用于错误埋点。"""
    session_id = request.query_params.get("session_id")
    if session_id:
        return session_id
    return "system"


@app.exception_handler(PrinterError)
async def printer_error_handler(request: Request, exc: PrinterError) -> JSONResponse:
    """打印机异常统一转 502，并写入一条 error 事件。"""
    logger.warning("打印机操作失败: %s", exc)
    event_service.record_event(
        session_id=_fallback_session(request),
        event_type="error",
        status="error",
        detail={"scope": "printer", "message": str(exc)[:200]},
    )
    return JSONResponse(status_code=502, content={"detail": str(exc)})


@app.get("/", include_in_schema=False, summary="前端页面入口")
def index() -> FileResponse:
    """返回独立演示前端页面。"""
    return FileResponse(str(FRONTEND_DIR / "index.html"))


# =============================================================================
# 器物与资产接口
# =============================================================================


@app.get(
    "/api/models",
    response_model=ModelsResponse,
    summary="获取全部器物列表",
    description="返回 model_config.json 中的两款器物（含后台 Tripo 建模提示词）、9 款传统色板与推荐相机参数。新增器物只需改配置。",
    responses={200: {"description": "器物列表与色板", "model": ModelsResponse}},
)
def get_models() -> ModelsResponse:
    """获取全部器物列表与固定色板。

    Returns:
        ModelsResponse: 器物列表与色板
    """
    models = [
        ModelInfo(
            id=item["id"],
            name=item["name"],
            description=item["description"],
            tripo_prompt=item.get("tripo_prompt"),
            parts=item.get("parts", []),
            print_info=item.get("print_info", {}),
            camera=item.get("camera", {}),
            preview_url=f"/api/models/{item['id']}/glb",
            stl_url=f"/api/models/{item['id']}/stl",
        )
        for item in MODEL_CONFIG["models"]
    ]
    palette = [PaletteColor(**color) for color in MODEL_CONFIG["palette"]]
    return ModelsResponse(
        schema_version=MODEL_CONFIG.get("schema_version", "1.0"),
        palette=palette,
        models=models,
    )


@app.get(
    "/api/models/{model_id}/glb",
    summary="获取预览 GLB 模型",
    description="返回指定器物的 Three.js 预览模型（model/gltf-binary）。只可读取配置白名单内资产。",
    responses={
        200: {"description": "GLB 二进制流", "content": {"model/gltf-binary": {}}},
        404: {"description": "器物 ID 或资产不存在"},
    },
)
def get_model_glb(model_id: str) -> FileResponse:
    """获取器物预览 GLB。

    Args:
        model_id: 器物 ID

    Returns:
        FileResponse: GLB 文件
    """
    item = MODEL_BY_ID.get(model_id)
    if not item:
        raise HTTPException(status_code=404, detail=f"未知器物 ID: {model_id}")
    path = resolve_asset(item["assets"]["preview"])
    return FileResponse(
        str(path),
        media_type="model/gltf-binary",
        filename=f"{model_id}.glb",
        content_disposition_type="inline",
    )


@app.get(
    "/api/models/{model_id}/stl",
    summary="获取导出用预置 STL",
    description=(
        "返回指定器物的预置 STL（二进制）。导出文件名自动包含器物名与时间戳；"
        "颜色不影响该文件。禁止上传自定义模型。"
    ),
    responses={
        200: {"description": "STL 二进制流", "content": {"model/stl": {}}},
        404: {"description": "器物 ID 或资产不存在"},
    },
)
def get_model_stl(model_id: str) -> FileResponse:
    """获取器物导出用预置 STL。

    Args:
        model_id: 器物 ID

    Returns:
        FileResponse: STL 文件，Content-Disposition 带中文名与时间戳
    """
    item = MODEL_BY_ID.get(model_id)
    if not item:
        raise HTTPException(status_code=404, detail=f"未知器物 ID: {model_id}")
    path = resolve_asset(item["assets"]["export"])
    filename = export_filename(item["name"], ".stl")
    return FileResponse(
        str(path),
        media_type="model/stl",
        filename=filename,
        content_disposition_type="attachment",
    )


# =============================================================================
# 打印机接口
# =============================================================================


@app.post(
    "/api/printer/connect",
    response_model=PrinterConnectResponse,
    summary="连接测试",
    description=(
        "使用扫描/填写的地址（或 .env 默认值）测试 OctoPrint / Moonraker 可达性；"
        "密钥只从 .env 读取。结果会写入 printer_connect 埋点。"
    ),
    responses={
        200: {"description": "连接成功", "model": PrinterConnectResponse},
        400: {"description": "地址或类型非法"},
        502: {"description": "打印机不可达或鉴权失败"},
    },
)
def printer_connect(payload: PrinterConnectRequest) -> PrinterConnectResponse:
    """测试打印机连接。

    Args:
        payload: 可选 address / printer_type / session_id

    Returns:
        PrinterConnectResponse: 连接结果
    """
    try:
        result = printer_api.connect(
            address=payload.address, printer_type=payload.printer_type
        )
    except PrinterError as exc:
        event_service.record_event(
            session_id=payload.session_id or "system",
            event_type="printer_connect",
            status="error",
            detail={"message": str(exc)[:200]},
            region=payload.region,
        )
        raise

    event_service.record_event(
        session_id=payload.session_id or "system",
        event_type="printer_connect",
        status="ok",
        detail={"printer_type": result["printer_type"], "mode": result["mode"]},
        region=payload.region,
    )
    return PrinterConnectResponse(**result)


@app.get(
    "/api/printer/status",
    response_model=PrinterStatusResponse,
    summary="获取打印机状态",
    description="返回打印机连接状态、打印进度、喷嘴/热床温度，并同步更新本地 print_job 记录。",
    responses={200: {"description": "打印机状态", "model": PrinterStatusResponse}},
)
def printer_status() -> PrinterStatusResponse:
    """查询打印机状态并回写任务进度。

    Returns:
        PrinterStatusResponse: 状态与活跃任务信息
    """
    status = printer_api.status()
    active = database.get_latest_active_job()
    if active:
        state = str(status.get("state", "")).lower()
        job_update: dict[str, Any] = {
            "progress": status.get("progress", active["progress"]),
            "temperature_nozzle": status.get("temperature_nozzle"),
            "temperature_bed": status.get("temperature_bed"),
            "printer_message": status.get("message"),
        }
        if "complet" in state:
            job_update["status"] = "completed"
            job_update["progress"] = 100.0
        elif "stop" in state or "cancel" in state or "abort" in state:
            job_update["status"] = "stopped"
        elif "error" in state:
            job_update["status"] = "failed"
        elif "print" in state:
            job_update["status"] = "printing"
        active = database.update_print_job(active["job_id"], **job_update) or active
    return PrinterStatusResponse(**status, active_job=active)


@app.post(
    "/api/printer/print",
    response_model=PrintSubmitResponse,
    summary="下发打印任务",
    description=(
        "仅下发 model_config.json 中的预置 G-code；必须 confirm=true 完成二次确认；"
        "连接成功后才允许调用。color_id 仅用于埋点，不影响打印文件。\n\n"
        "**AIPing 对接提示**：Agent 负责讲解文化与操作指引；调用时请先 GET /api/models 取 model_id，"
        "POST /api/printer/connect 确认 connected=true，再带 confirm=true 调用本接口。"
    ),
    responses={
        200: {"description": "任务已下发", "model": PrintSubmitResponse},
        400: {"description": "未二次确认或非法参数"},
        409: {"description": "打印机尚未连接"},
        502: {"description": "下发失败"},
    },
)
def printer_print(payload: PrintSubmitRequest) -> PrintSubmitResponse:
    """校验二次确认与白名单后下发预置 G-code。

    Args:
        payload: model_id / session_id / color_id / confirm

    Returns:
        PrintSubmitResponse: 任务信息
    """
    if not payload.confirm:
        raise HTTPException(status_code=400, detail="打印下发前需要二次确认（confirm=true）")
    item = MODEL_BY_ID.get(payload.model_id)
    if not item:
        raise HTTPException(status_code=404, detail=f"未知器物 ID: {payload.model_id}")
    if payload.color_id and payload.color_id not in ALLOWED_COLOR_IDS:
        raise HTTPException(status_code=400, detail=f"未知颜色 ID: {payload.color_id}")

    gcode_path = (PROJECT_ROOT / item["assets"]["gcode"]).resolve()
    if gcode_path not in ALLOWED_GCODE_PATHS or not gcode_path.is_file():
        raise HTTPException(status_code=404, detail="预置 G-code 不在白名单内或文件不存在")

    status = printer_api.status()
    if not status.get("connected"):
        event_service.record_event(
            session_id=payload.session_id,
            event_type="print_submit",
            model_id=payload.model_id,
            color_id=payload.color_id,
            status="error",
            detail={"reason": "printer_not_connected"},
            region=payload.region,
        )
        raise HTTPException(status_code=409, detail="打印机尚未连接，请先执行连接测试")

    job_id = str(uuid.uuid4())
    database.create_print_job(
        job_id=job_id,
        session_id=payload.session_id,
        model_id=payload.model_id,
        gcode_path=item["assets"]["gcode"],
        status="sending",
    )
    try:
        result = printer_api.start_print(gcode_path, job_id)
    except PrinterError as exc:
        database.update_print_job(
            job_id, status="failed", printer_message=str(exc)[:200]
        )
        event_service.record_event(
            session_id=payload.session_id,
            event_type="error",
            model_id=payload.model_id,
            color_id=payload.color_id,
            job_id=job_id,
            status="error",
            detail={"scope": "print_submit", "message": str(exc)[:200]},
            region=payload.region,
        )
        raise

    final_status = "printing" if result["accepted"] else "failed"
    database.update_print_job(
        job_id,
        status=final_status,
        progress=0.0,
        printer_message=result["message"],
    )
    event_service.record_event(
        session_id=payload.session_id,
        event_type="print_submit",
        model_id=payload.model_id,
        color_id=payload.color_id,
        job_id=job_id,
        status=final_status,
        region=payload.region,
    )
    return PrintSubmitResponse(
        job_id=job_id,
        model_id=payload.model_id,
        status=final_status,
        accepted=result["accepted"],
        filename=result["filename"],
        message=result["message"],
    )


@app.post(
    "/api/printer/stop",
    response_model=StopResponse,
    summary="紧急停止",
    description="独立急停接口，随时可调用；会中止本地活跃任务并写入 stop 埋点。",
    responses={
        200: {"description": "停止指令已下发", "model": StopResponse},
        502: {"description": "停止指令下发失败"},
    },
)
def printer_stop(payload: StopRequest) -> StopResponse:
    """下发急停指令。

    Args:
        payload: 可选 session_id / reason

    Returns:
        StopResponse: 停止结果与被中止的任务 ID
    """
    result = printer_api.stop()
    active = database.get_latest_active_job()
    job_id = active["job_id"] if active else None
    if active:
        database.update_print_job(
            active["job_id"], status="stopped", printer_message=result["message"]
        )
    event_service.record_event(
        session_id=payload.session_id or "system",
        event_type="stop",
        job_id=job_id,
        status="ok",
        detail={"reason": payload.reason or "用户手动急停"},
        region=payload.region,
    )
    return StopResponse(
        stopped=result["stopped"], message=result["message"], job_id=job_id
    )


# =============================================================================
# 埋点与任务查询接口
# =============================================================================


@app.post(
    "/api/events",
    response_model=EventResponse,
    summary="上报用户行为事件",
    description=(
        "埋点入库，不做分析。事件类型限定 select / color_change / export / "
        "printer_connect / print_submit / stop / error；不采集设备标识与 IP，"
        "不通过 IP 推断地区；可选 region 由主文化体验前端显式传入，供 LongCat 做地区偏好分析。\n\n"
        "// TODO: 接力扩展点 - 后续接入隐私同意开关（校验 consent）"
    ),
    responses={
        200: {"description": "入库成功", "model": EventResponse},
        422: {"description": "事件类型非法或参数缺失"},
    },
)
def post_event(payload: EventRequest) -> EventResponse:
    """写入一条用户行为事件。

    Args:
        payload: 事件字段

    Returns:
        EventResponse: 入库结果
    """
    event_type = event_service.normalize_event_type(payload.event_type)
    if not event_type:
        raise HTTPException(
            status_code=422,
            detail=f"非法事件类型: {payload.event_type}，允许值: {sorted(event_service.ALLOWED_EVENT_TYPES)}",
        )
    event_id = event_service.record_event(
        session_id=payload.session_id,
        event_type=event_type,
        model_id=payload.model_id,
        color_id=payload.color_id,
        job_id=payload.job_id,
        status=payload.status,
        detail=payload.detail,
        consent=payload.consent,
        timestamp=payload.timestamp,
        region=payload.region,
    )
    if event_id is None:
        raise HTTPException(status_code=500, detail="事件入库失败")
    return EventResponse(
        ok=True, event_id=event_id, event_type=event_type, consent=payload.consent
    )


@app.get(
    "/api/print/jobs",
    response_model=PrintJobResponse,
    summary="查询打印任务",
    description="按时间与可选过滤条件查询 print_job 表。OpenDev 可据此判断打印完成状态并触发体验流程/游戏通关入口。",
    responses={200: {"description": "打印任务列表", "model": PrintJobResponse}},
)
def get_print_jobs(
    session_id: Optional[str] = Query(default=None, description="按会话 ID 过滤"),
    model_id: Optional[str] = Query(default=None, description="按器物 ID 过滤"),
    limit: int = Query(default=50, ge=1, le=200, description="返回条数上限"),
) -> PrintJobResponse:
    """查询打印任务列表。

    Args:
        session_id: 可选会话过滤
        model_id: 可选器物过滤
        limit: 返回上限（1-200）

    Returns:
        PrintJobResponse: 任务列表与数量
    """
    jobs = database.get_print_jobs(session_id=session_id, model_id=model_id, limit=limit)
    return PrintJobResponse(jobs=jobs, count=len(jobs))


@app.middleware("http")
async def no_cache_frontend(request: Request, call_next):
    """前端页面与业务脚本禁用浏览器强缓存，改版刷新即生效；Three.js 库仍可缓存。"""
    response = await call_next(request)
    path = request.url.path
    is_game_asset = path.startswith("/game/") and path.rsplit(".", 1)[-1] in {"html", "js", "css"}
    if path in {"/", "/index.html", "/script.js", "/style.css", "/game", "/game/"} or is_game_asset:
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    return response


# 前端使用相对路径 ./style.css、./script.js、./three/...，从根路径 / 打开时须能直接命中。
# 必须放在所有 API 路由之后注册，避免根挂载拦截 /api/* 与 /docs。
# 游戏静态目录 /game 须在根挂载之前注册，否则会被根挂载吞掉。
if GAME_DIR.is_dir():
    app.mount("/game", StaticFiles(directory=str(GAME_DIR), html=True), name="game_static")
if FRONTEND_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend_root")

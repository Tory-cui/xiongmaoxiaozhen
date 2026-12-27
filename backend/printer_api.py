"""打印机适配器（接力修改点）：统一封装 OctoPrint / Moonraker / Mock 协议。

接力说明：
    - LongCat / AIPing 后续修改打印机逻辑时，只需修改本文件，不要改动 main.py 或前端。
    - 所有打印机地址、密钥、超时参数均从环境变量读取（见 .env.example），禁止硬编码。
    - 本模块只处理“如何把预置 G-code 发给打印机”，不负责器物配置与权限校验；
      白名单校验由 main.py 基于 model_config.json 完成，防止下发任意文件。

统一返回结构：
    connect()      -> {"connected", "printer_type", "address", "mode", "message", "version"}
    status()       -> {"connected", "printer_type", "mode", "state", "progress",
                       "temperature_nozzle", "temperature_bed", "job_name", "message"}
    start_print()  -> {"accepted", "job_id", "filename", "message"}
    stop()         -> {"stopped", "message"}

// TODO: 接力扩展点 - 后续接入更多打印机固件（新增 Adapter 子类并在 create_adapter 注册即可）
// TODO: 接力扩展点 - 后续对接主项目通关入口 / 游戏主流程（打印完成后回调主流程状态；当前阶段不开发游戏逻辑）
"""

from __future__ import annotations

import logging
import os
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any, Optional

import httpx

from dotenv import load_dotenv

logger = logging.getLogger(__name__)

BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env", override=False)

SUPPORTED_PRINTER_TYPES = ("octoprint", "moonraker", "mock")


class PrinterError(Exception):
    """打印机通信或执行失败时抛出的业务异常，由接口层转换为 502 响应。"""


@dataclass(frozen=True)
class PrinterSettings:
    """从环境变量加载的打印机配置。

    Attributes:
        printer_type: octoprint | moonraker | mock
        base_url: 打印机 HTTP 根地址
        api_key: OctoPrint API Key（仅从环境变量读取）
        connect_timeout: 建立连接超时（秒）
        request_timeout: 读取响应超时（秒）
        mock_progress_step: mock 模式每次状态轮询推进的进度百分比
        emergency_m112: 急停时是否额外下发 M112
    """

    printer_type: str = "mock"
    base_url: str = "http://127.0.0.1:5000"
    api_key: str = ""
    connect_timeout: float = 3.0
    request_timeout: float = 10.0
    mock_progress_step: float = 15.0
    emergency_m112: bool = False

    @classmethod
    def from_env(cls) -> "PrinterSettings":
        """从进程环境变量构造配置（.env 已由 dotenv 载入）。

        Returns:
            PrinterSettings: 环境变量配置实例
        """
        printer_type = os.getenv("PRINTER_TYPE", "mock").strip().lower()
        if printer_type not in SUPPORTED_PRINTER_TYPES:
            logger.warning("未知 PRINTER_TYPE=%s，降级为 mock", printer_type)
            printer_type = "mock"
        return cls(
            printer_type=printer_type,
            base_url=os.getenv("PRINTER_BASE_URL", "http://127.0.0.1:5000").strip().rstrip("/"),
            api_key=os.getenv("PRINTER_API_KEY", "").strip(),
            connect_timeout=float(os.getenv("PRINTER_CONNECT_TIMEOUT", "3.0")),
            request_timeout=float(os.getenv("PRINTER_REQUEST_TIMEOUT", "10.0")),
            mock_progress_step=float(os.getenv("PRINTER_MOCK_PROGRESS_STEP", "15")),
            emergency_m112=os.getenv("PRINTER_EMERGENCY_M112", "false").strip().lower()
            in ("1", "true", "yes", "on"),
        )


class PrinterAdapter:
    """打印机适配器抽象基类：定义所有固件必须实现的四个动作。"""

    mode: str = "real"

    def __init__(self, settings: PrinterSettings) -> None:
        self.settings = settings

    def connect(self) -> dict[str, Any]:
        """连接测试。"""
        raise NotImplementedError

    def status(self) -> dict[str, Any]:
        """获取打印机状态、进度与温度。"""
        raise NotImplementedError

    def start_print(self, gcode_path: Path, job_id: str) -> dict[str, Any]:
        """下发预置 G-code 并开始打印。"""
        raise NotImplementedError

    def stop(self) -> dict[str, Any]:
        """下发紧急停止指令。"""
        raise NotImplementedError

    # ---------- 通用 HTTP 工具 ----------

    def _request(
        self,
        method: str,
        path: str,
        *,
        headers: Optional[dict[str, str]] = None,
        json_body: Optional[dict[str, Any]] = None,
        files: Optional[dict[str, Any]] = None,
        data: Optional[dict[str, Any]] = None,
        allow_statuses: tuple[int, ...] = (),
    ) -> httpx.Response:
        """发送一次 HTTP 请求并统一处理网络异常。

        Args:
            method: HTTP 方法
            path: 相对路径（以 / 开头）
            headers: 附加请求头
            json_body: JSON 请求体
            files: multipart 文件
            data: form 数据
            allow_statuses: 允许的额外状态码（如 409 / 202）

        Returns:
            httpx.Response: 响应对象

        Raises:
            PrinterError: 网络错误、超时或非预期状态码
        """
        url = f"{self.settings.base_url}{path}"
        timeout = httpx.Timeout(
            self.settings.connect_timeout, read=self.settings.request_timeout
        )
        try:
            with httpx.Client(timeout=timeout, follow_redirects=True) as client:
                response = client.request(
                    method,
                    url,
                    headers=headers,
                    json=json_body,
                    files=files,
                    data=data,
                )
            if response.status_code >= 400 and response.status_code not in allow_statuses:
                raise PrinterError(
                    f"打印机返回 HTTP {response.status_code}: {response.text[:200]}"
                )
            return response
        except httpx.HTTPError as exc:
            raise PrinterError(f"无法连接打印机 {url}: {exc}") from exc

    @staticmethod
    def _status_dict(
        settings: PrinterSettings,
        mode: str,
        state: str,
        progress: float = 0.0,
        nozzle: Optional[float] = None,
        bed: Optional[float] = None,
        job_name: Optional[str] = None,
        message: str = "",
        connected: bool = True,
    ) -> dict[str, Any]:
        """构造统一的状态响应字典。"""
        return {
            "connected": connected,
            "printer_type": settings.printer_type,
            "mode": mode,
            "state": state,
            "progress": round(float(progress), 1),
            "temperature_nozzle": nozzle,
            "temperature_bed": bed,
            "job_name": job_name,
            "message": message,
        }


class OctoPrintAdapter(PrinterAdapter):
    """OctoPrint REST API 适配器（/api/version、/api/printer、/api/job、/api/files/local）。"""

    def _headers(self) -> dict[str, str]:
        if not self.settings.api_key:
            raise PrinterError("OctoPrint 模式需要在 .env 中配置 PRINTER_API_KEY")
        return {"X-Api-Key": self.settings.api_key}

    def connect(self) -> dict[str, Any]:
        """调用 /api/version 验证地址与 API Key。"""
        response = self._request("GET", "/api/version", headers=self._headers())
        data = response.json() if response.content else {}
        version = data.get("server", "unknown")
        return {
            "connected": True,
            "printer_type": "octoprint",
            "address": self.settings.base_url,
            "mode": self.mode,
            "version": str(version),
            "message": f"OctoPrint 连接成功（server {version}）",
        }

    def status(self) -> dict[str, Any]:
        """读取 /api/printer 与 /api/job 并合并为统一状态。"""
        headers = self._headers()
        printer_res = self._request("GET", "/api/printer", headers=headers, allow_statuses=(409,))
        job_res = self._request("GET", "/api/job", headers=headers)
        printer_data = printer_res.json() if printer_res.content else {}
        job_data = job_res.json() if job_res.content else {}

        state_text = printer_data.get("state", {}).get("text", "Unknown")
        temps = printer_data.get("temperature", {})
        nozzle = temps.get("tool0", {}).get("actual")
        bed = temps.get("bed", {}).get("actual")
        progress = job_data.get("progress", {}).get("completion") or 0.0
        job_name = job_data.get("job", {}).get("file", {}).get("name")
        if printer_res.status_code == 409:
            state_text = "Printer not connected to firmware"
        return self._status_dict(
            self.settings,
            self.mode,
            state_text,
            progress=float(progress or 0.0),
            nozzle=float(nozzle) if nozzle is not None else None,
            bed=float(bed) if bed is not None else None,
            job_name=job_name,
            message=state_text,
        )

    def start_print(self, gcode_path: Path, job_id: str) -> dict[str, Any]:
        """上传预置 G-code 到 OctoPrint 并触发打印（print=true）。"""
        with gcode_path.open("rb") as fh:
            response = self._request(
                "POST",
                "/api/files/local",
                headers=self._headers(),
                files={"file": (gcode_path.name, fh, "application/octet-stream")},
                data={"print": "true"},
                allow_statuses=(201, 202),
            )
        accepted = response.status_code == 201
        message = (
            "OctoPrint 已接收并开始打印"
            if accepted
            else "OctoPrint 已上传文件，但打印机当前未就绪，未自动开始打印"
        )
        return {
            "accepted": accepted,
            "job_id": job_id,
            "filename": gcode_path.name,
            "message": message,
        }

    def stop(self) -> dict[str, Any]:
        """下发 cancel 指令；可选追加 M112 急停。"""
        headers = self._headers()
        self._request(
            "POST",
            "/api/printer/command",
            headers=headers,
            json_body={"command": "cancel"},
        )
        if self.settings.emergency_m112:
            self._request(
                "POST",
                "/api/printer/command",
                headers=headers,
                json_body={"command": "command", "commands": ["M112"]},
            )
        return {"stopped": True, "message": "OctoPrint 已下发停止指令"}


class MoonrakerAdapter(PrinterAdapter):
    """Moonraker (Klipper) API 适配器。"""

    def connect(self) -> dict[str, Any]:
        """调用 /server/info 验证 Moonraker 服务可达。"""
        response = self._request("GET", "/server/info")
        data = response.json().get("result", {})
        klippy = data.get("klippy_connected", True)
        state = data.get("klippy_state", "ready")
        return {
            "connected": True,
            "printer_type": "moonraker",
            "address": self.settings.base_url,
            "mode": self.mode,
            "version": str(data.get("version", "unknown")),
            "message": f"Moonraker 连接成功（Klipper: {state}）" if klippy else "Moonraker 可达但 Klipper 未连接",
        }

    def status(self) -> dict[str, Any]:
        """查询 print_stats / virtual_sdcard / extruder / heater_bed 对象。"""
        query = "print_stats&virtual_sdcard&extruder&heater_bed"
        response = self._request("GET", f"/printer/objects/query?{query}")
        status = response.json().get("result", {}).get("status", {})
        print_stats = status.get("print_stats", {})
        sd = status.get("virtual_sdcard", {})
        extruder = status.get("extruder", {})
        bed = status.get("heater_bed", {})
        state = str(print_stats.get("state", "standby"))
        return self._status_dict(
            self.settings,
            self.mode,
            state,
            progress=float(sd.get("progress", 0.0) or 0.0) * 100.0,
            nozzle=float(extruder["temperature"]) if "temperature" in extruder else None,
            bed=float(bed["temperature"]) if "temperature" in bed else None,
            job_name=print_stats.get("filename"),
            message=state,
        )

    def start_print(self, gcode_path: Path, job_id: str) -> dict[str, Any]:
        """上传预置 G-code 到 gcodes 目录后调用 /printer/print/start。"""
        with gcode_path.open("rb") as fh:
            self._request(
                "POST",
                "/server/files/upload",
                files={"file": (gcode_path.name, fh, "application/octet-stream")},
                data={"root": "gcodes"},
            )
        self._request(
            "POST",
            "/printer/print/start",
            json_body={"filename": gcode_path.name},
        )
        return {
            "accepted": True,
            "job_id": job_id,
            "filename": gcode_path.name,
            "message": "Moonraker 已接收并开始打印",
        }

    def stop(self) -> dict[str, Any]:
        """优先调用紧急停止 /printer/print/stop，兼容旧版 /printer/print/cancel。"""
        response = self._request(
            "POST", "/printer/print/stop", allow_statuses=(404,)
        )
        if response.status_code == 404:
            self._request("POST", "/printer/print/cancel")
        return {"stopped": True, "message": "Moonraker 已下发紧急停止指令"}


class MockPrinterAdapter(PrinterAdapter):
    """本地演示适配器：无真实硬件时完整模拟连接/进度/温度/急停。

    注意：返回中明确标记 mode='mock'，前端与日志可区分演示与真实打印。
    """

    mode = "mock"

    def __init__(self, settings: PrinterSettings) -> None:
        super().__init__(settings)
        self._connected = False
        self._state = "idle"
        self._progress = 0.0
        self._nozzle: Optional[float] = None
        self._bed: Optional[float] = None
        self._job_name: Optional[str] = None

    def connect(self) -> dict[str, Any]:
        """模拟连接成功。"""
        self._connected = True
        if self._state in ("idle", "completed", "stopped"):
            self._state = "operational"
        return {
            "connected": True,
            "printer_type": "mock",
            "address": "mock://local",
            "mode": self.mode,
            "version": "demo-1.0",
            "message": "演示打印机已就绪（mock 模式，未连接真实硬件）",
        }

    def status(self) -> dict[str, Any]:
        """模拟进度推进与温度回传；每次轮询推进 mock_progress_step。"""
        if not self._connected:
            return self._status_dict(
                self.settings,
                self.mode,
                "disconnected",
                message="尚未连接打印机",
                connected=False,
            )
        if self._state == "printing":
            self._progress = min(
                100.0, self._progress + max(1.0, self.settings.mock_progress_step)
            )
            if self._progress >= 100.0:
                self._state = "completed"
                self._nozzle = 28.0
                self._bed = 26.0
            else:
                self._nozzle = 205.0
                self._bed = 60.0
        return self._status_dict(
            self.settings,
            self.mode,
            self._state,
            progress=self._progress,
            nozzle=self._nozzle,
            bed=self._bed,
            job_name=self._job_name,
            message=f"模拟状态: {self._state}",
        )

    def start_print(self, gcode_path: Path, job_id: str) -> dict[str, Any]:
        """模拟下发预置 G-code 并开始打印。"""
        if not self._connected:
            raise PrinterError("打印机尚未连接，请先执行连接测试")
        self._state = "printing"
        self._progress = 0.0
        self._nozzle = 205.0
        self._bed = 60.0
        self._job_name = gcode_path.name
        return {
            "accepted": True,
            "job_id": job_id,
            "filename": gcode_path.name,
            "message": "演示打印机已接收预置 G-code（mock 模式）",
        }

    def stop(self) -> dict[str, Any]:
        """模拟紧急停止。"""
        self._state = "stopped"
        self._nozzle = 35.0
        self._bed = 30.0
        return {"stopped": True, "message": "演示打印机已停止（mock 模式）"}


def create_adapter(settings: PrinterSettings) -> PrinterAdapter:
    """根据配置创建具体打印机适配器。

    Args:
        settings: PrinterSettings 实例

    Returns:
        PrinterAdapter: 对应固件适配器实例
    """
    mapping: dict[str, type[PrinterAdapter]] = {
        "octoprint": OctoPrintAdapter,
        "moonraker": MoonrakerAdapter,
        "mock": MockPrinterAdapter,
    }
    return mapping[settings.printer_type](settings)


class PrinterAPI:
    """打印机接口门面：供 main.py 调用，屏蔽具体适配器切换细节。

    前端可在连接测试时临时传入扫描/填写的地址与固件类型；
    密钥与超时始终来自 .env，不接受请求体传入。
    """

    def __init__(self, settings: Optional[PrinterSettings] = None) -> None:
        self.settings = settings or PrinterSettings.from_env()
        self.adapter = create_adapter(self.settings)

    def _reconfigure(self, address: Optional[str], printer_type: Optional[str]) -> None:
        """按本次连接测试参数重建适配器（不改变环境变量中的密钥/超时）。"""
        new_type = (printer_type or self.settings.printer_type).strip().lower()
        if new_type not in SUPPORTED_PRINTER_TYPES:
            raise PrinterError(f"不支持的打印机类型: {new_type}")
        new_url = (address or self.settings.base_url).strip().rstrip("/")
        if new_url and not (new_url.startswith("http://") or new_url.startswith("https://")):
            raise PrinterError("打印机地址必须以 http:// 或 https:// 开头")
        if new_type != self.settings.printer_type or new_url != self.settings.base_url:
            self.settings = replace(
                self.settings, printer_type=new_type, base_url=new_url
            )
            self.adapter = create_adapter(self.settings)

    def connect(
        self,
        address: Optional[str] = None,
        printer_type: Optional[str] = None,
    ) -> dict[str, Any]:
        """执行连接测试，成功后切换当前适配器。

        Args:
            address: 可选，扫描/填写的打印机地址；为空使用 .env 默认值
            printer_type: 可选，octoprint/moonraker/mock；为空使用 .env 默认值

        Returns:
            dict: 统一连接结果
        """
        self._reconfigure(address, printer_type)
        return self.adapter.connect()

    def status(self) -> dict[str, Any]:
        """获取当前打印机状态。"""
        return self.adapter.status()

    def start_print(self, gcode_path: Path, job_id: str) -> dict[str, Any]:
        """下发预置 G-code 打印任务。

        Args:
            gcode_path: 已通过白名单校验的预置 G-code 绝对路径
            job_id: 打印任务 UUID

        Returns:
            dict: 统一下发结果
        """
        if not gcode_path.is_file():
            raise PrinterError(f"预置 G-code 文件不存在: {gcode_path}")
        return self.adapter.start_print(gcode_path, job_id)

    def stop(self) -> dict[str, Any]:
        """下发紧急停止。"""
        return self.adapter.stop()

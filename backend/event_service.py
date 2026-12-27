"""事件埋点服务：统一校验并写入 event_log，不做统计分析。

验收字段（与任务书严格一致，region 为可选接力扩展字段）：
    session_id, timestamp, model_id, color_id, event_type, job_id, status, consent, region

隐私约束：
    - 不采集设备唯一标识、MAC、IP，不用 IP 判定国籍或地区。
    - region 仅由主文化体验前端（OpenDev）显式传入，用于 LongCat 地区偏好分析。
    - consent 为布尔预留字段；当前默认 False，后续接隐私弹窗后由前端上报。
    - 埋点失败不得影响主业务流程，仅记录警告日志。

// TODO: 接力扩展点 - 后续接入隐私同意开关（在 record_event 前校验 consent，拒绝未授权采集）
// TODO: 接力扩展点 - 后续接入统计分析后台（LongCat 可通过 get_events 或直接只读 event_log）
// TODO: 接力扩展点 - 后续对接主项目通关入口 / 游戏主流程（可在此追加关卡或通关事件类型，当前阶段不开发）
"""

from __future__ import annotations

import json
import logging
from typing import Any, Optional

from . import database

logger = logging.getLogger(__name__)

# 允许的事件类型白名单（与接口文档一致）
ALLOWED_EVENT_TYPES: frozenset[str] = frozenset(
    {
        "select",
        "color_change",
        "export",
        "printer_connect",
        "print_submit",
        "stop",
        "error",
    }
)


def normalize_event_type(event_type: str) -> Optional[str]:
    """校验并规范化事件类型。

    Args:
        event_type: 前端上报的事件类型字符串

    Returns:
        Optional[str]: 合法返回原字符串，非法返回 None
    """
    value = (event_type or "").strip().lower()
    return value if value in ALLOWED_EVENT_TYPES else None


def record_event(
    session_id: str,
    event_type: str,
    model_id: Optional[str] = None,
    color_id: Optional[str] = None,
    job_id: Optional[str] = None,
    status: str = "ok",
    detail: Optional[dict[str, Any]] = None,
    consent: bool = False,
    timestamp: Optional[str] = None,
    region: Optional[str] = None,
) -> Optional[int]:
    """写入一条用户行为事件（埋点失败仅告警，不抛出业务异常）。

    Args:
        session_id: 随机会话 ID（UUID）
        event_type: select / color_change / export / printer_connect /
                    print_submit / stop / error
        model_id: 器物 ID，可为空
        color_id: 色板 ID，可为空
        job_id: 打印任务 ID，可为空
        status: 事件结果状态，如 ok / error / printing
        detail: 可选附加信息字典（必须为可 JSON 序列化且不含 PII）
        consent: 隐私同意布尔位，预留
        timestamp: 可选 ISO 8601 时间；为空则服务端生成 UTC 时间
        region: 可选，由主体验前端传入的地区标识；本模块不通过 IP 推断

    Returns:
        Optional[int]: 写入成功返回 event_log.id，失败返回 None
    """
    normalized = normalize_event_type(event_type)
    if not normalized:
        logger.warning("拒绝非法事件类型: %r", event_type)
        return None
    if not session_id:
        logger.warning("拒绝空 session_id 的事件: %s", normalized)
        return None

    detail_json: Optional[str] = None
    if detail is not None:
        try:
            detail_json = json.dumps(detail, ensure_ascii=False, default=str)
        except (TypeError, ValueError):
            detail_json = None

    payload = {
        "session_id": session_id.strip(),
        "timestamp": timestamp,
        "model_id": model_id,
        "color_id": color_id,
        "event_type": normalized,
        "job_id": job_id,
        "status": status or "ok",
        "detail": detail_json,
        "consent": bool(consent),
        "region": (region or "").strip()[:64] or None,
    }
    try:
        return database.insert_event(payload)
    except Exception as exc:  # noqa: BLE001 - 埋点不允许阻断主流程
        logger.warning("事件入库失败（已忽略）: %s", exc)
        return None


def query_events(
    session_id: Optional[str] = None,
    event_type: Optional[str] = None,
    region: Optional[str] = None,
    limit: int = 200,
) -> list[dict[str, Any]]:
    """读取埋点记录（接力地区偏好分析入口，当前不做任何统计）。

    Args:
        session_id: 可选会话过滤
        event_type: 可选事件类型过滤
        region: 可选地区标识过滤（由 OpenDev 主体验前端传入）
        limit: 返回上限

    Returns:
        list[dict]: event_log 原始记录列表
    """
    return database.get_events(
        session_id=session_id, event_type=event_type, region=region, limit=limit
    )

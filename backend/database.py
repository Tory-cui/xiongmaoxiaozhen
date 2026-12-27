"""SQLite 数据层：表定义、连接管理与基础 CRUD。

表结构（固定，供后续接力方直接读取）：
    session    - 随机会话记录，不含设备唯一标识 / IP
    event_log  - 用户行为埋点（LongCat 后续做地区偏好报表与市场策略分析）
    print_job  - 打印任务状态与回传进度/温度

设计原则：
    - 只依赖标准库 sqlite3，便于独立部署与数据迁移。
    - 每次数据库操作使用独立连接（WAL 模式），避免多线程共享连接冲突。
    - 不记录设备指纹、IP、MAC 等可识别个人身份的字段，不用 IP 推断地区。
    - region 字段仅接收主文化体验前端（OpenDev）显式传入的地区标识，供地区偏好分析。

// TODO: 接力扩展点 - 后续接入统计分析后台（LongCat 可直接只读连接本库或导出 event_log）
// TODO: 接力扩展点 - 后续接入隐私同意开关（session.consent / event_log.consent 字段已预留）
// TODO: 接力扩展点 - 后续对接主项目通关入口 / 游戏主流程（当前阶段不开发游戏逻辑，仅预留事件与任务状态查询）
"""

from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator, Optional

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent

# 允许直接导入本模块时也能读取 .env；不覆盖已存在的进程环境变量
load_dotenv(BACKEND_DIR / ".env", override=False)


def utc_now_iso() -> str:
    """返回当前 UTC 时间的 ISO 8601 字符串（带 Z 后缀）。

    Returns:
        str: 例如 '2026-12-24T13:37:06Z'
    """
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def get_db_path() -> Path:
    """解析数据库文件路径，支持环境变量覆盖。

    DATABASE_PATH 相对路径以项目根目录为基准。

    Returns:
        Path: SQLite 数据库文件的绝对路径
    """
    raw = os.getenv("DATABASE_PATH", "backend/data/craft.db").strip()
    path = Path(raw)
    if not path.is_absolute():
        path = PROJECT_ROOT / path
    return path


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    """获取一个开启外键与 WAL 的 SQLite 连接，自动提交或回滚并关闭。

    Yields:
        sqlite3.Connection: row_factory 设为 sqlite3.Row 的连接

    Raises:
        sqlite3.Error: 数据库打开或执行失败时向上抛出
    """
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=10.0)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("PRAGMA journal_mode = WAL")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    """初始化数据库表与索引（幂等，可重复调用）。

    表字段说明：
        session:
            session_id   TEXT   随机会话 ID（UUID，主键）
            created_at   TEXT   首次出现时间 ISO 8601
            last_seen_at TEXT   最近活跃时间 ISO 8601
            consent      INT    隐私同意布尔位（0/1），预留开关
            region       TEXT   由主文化体验前端传入的地区标识（非 IP 推断），可为空
        event_log:
            id           INT    自增主键
            session_id   TEXT   关联 session.session_id
            timestamp    TEXT   事件发生时间 ISO 8601
            model_id     TEXT   器物 ID，可为空（如打印机配置）
            color_id     TEXT   选中色板 ID，可为空
            event_type   TEXT   select/color_change/export/printer_connect/print_submit/stop/error
            job_id       TEXT   打印任务 ID，可为空
            status       TEXT   事件结果状态，如 ok/error/printing
            detail       TEXT   可选的 JSON 附加信息（禁止写入 PII）
            consent      INT    该事件上报时的隐私同意布尔位
            region       TEXT   地区标识快照，供 LongCat 做地区偏好分析，可为空
        print_job:
            job_id             TEXT   打印任务 ID（UUID，主键）
            session_id         TEXT   发起会话 ID
            model_id           TEXT   器物 ID
            gcode_path         TEXT   预置 G-code 相对路径（白名单内）
            status             TEXT   queued/sending/printing/completed/failed/stopped
            progress           REAL   0-100 百分比
            temperature_nozzle REAL   喷嘴温度（摄氏度）
            temperature_bed    REAL   热床温度（摄氏度）
            printer_message    TEXT   打印机回传原文
            created_at         TEXT   创建时间
            updated_at         TEXT   最近更新时间

    Returns:
        None
    """
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS session (
                session_id   TEXT PRIMARY KEY,
                created_at   TEXT NOT NULL,
                last_seen_at TEXT NOT NULL,
                consent      INTEGER NOT NULL DEFAULT 0,
                region       TEXT
            );

            CREATE TABLE IF NOT EXISTS event_log (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                timestamp  TEXT NOT NULL,
                model_id   TEXT,
                color_id   TEXT,
                event_type TEXT NOT NULL,
                job_id     TEXT,
                status     TEXT NOT NULL,
                detail     TEXT,
                consent    INTEGER NOT NULL DEFAULT 0,
                region     TEXT,
                FOREIGN KEY (session_id) REFERENCES session(session_id)
            );

            CREATE INDEX IF NOT EXISTS idx_event_log_session_time
                ON event_log(session_id, timestamp);
            CREATE INDEX IF NOT EXISTS idx_event_log_type
                ON event_log(event_type);

            CREATE TABLE IF NOT EXISTS print_job (
                job_id             TEXT PRIMARY KEY,
                session_id         TEXT,
                model_id           TEXT NOT NULL,
                gcode_path         TEXT NOT NULL,
                status             TEXT NOT NULL,
                progress           REAL NOT NULL DEFAULT 0,
                temperature_nozzle REAL,
                temperature_bed    REAL,
                printer_message    TEXT,
                created_at         TEXT NOT NULL,
                updated_at         TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_print_job_created
                ON print_job(created_at DESC);
            """
        )
        # 兼容早期版本数据库：缺列时幂等补齐（不删除已有数据）
        _ensure_column(conn, "session", "region", "TEXT")
        _ensure_column(conn, "event_log", "region", "TEXT")
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_event_log_region ON event_log(region)"
        )


def _ensure_column(conn: sqlite3.Connection, table: str, column: str, ddl: str) -> None:
    """幂等补齐表字段，保证旧版 SQLite 数据库可直接升级。

    Args:
        conn: 已打开的连接
        table: 表名（仅允许本模块内部固定表名）
        column: 列名
        ddl: 列类型定义，如 'TEXT'

    Returns:
        None
    """
    columns = {
        row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()
    }
    if column not in columns:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")


def upsert_session(
    session_id: str, consent: bool = False, region: Optional[str] = None
) -> None:
    """创建或更新随机会话记录。

    Args:
        session_id: 前端生成的随机 UUID 会话 ID
        consent: 隐私同意状态，先期固定 False，后续接隐私弹窗
        region: 由主文化体验前端显式传入的地区标识，可为空；本模块不通过 IP 推断

    Returns:
        None
    """
    now = utc_now_iso()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO session (session_id, created_at, last_seen_at, consent, region)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(session_id) DO UPDATE SET
                last_seen_at = excluded.last_seen_at,
                consent = excluded.consent,
                region = COALESCE(excluded.region, session.region)
            """,
            (session_id, now, now, int(bool(consent)), region),
        )


def insert_event(event: dict[str, Any]) -> int:
    """向 event_log 写入一条埋点记录，并保证关联 session 存在。

    Args:
        event: 包含 session_id/timestamp/model_id/color_id/event_type/
               job_id/status/detail/consent/region 的字典

    Returns:
        int: 新插入记录的自增主键 id
    """
    region = event.get("region")
    upsert_session(event["session_id"], bool(event.get("consent", False)), region)
    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO event_log
                (session_id, timestamp, model_id, color_id, event_type,
                 job_id, status, detail, consent, region)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event["session_id"],
                event.get("timestamp") or utc_now_iso(),
                event.get("model_id"),
                event.get("color_id"),
                event["event_type"],
                event.get("job_id"),
                event.get("status", "ok"),
                event.get("detail"),
                int(bool(event.get("consent", False))),
                region,
            ),
        )
        return int(cursor.lastrowid)


def create_print_job(
    job_id: str,
    session_id: Optional[str],
    model_id: str,
    gcode_path: str,
    status: str = "queued",
) -> None:
    """创建一条打印任务记录。

    Args:
        job_id: 打印任务 UUID
        session_id: 发起会话 ID，可为空（例如外部系统调用）
        model_id: 器物 ID
        gcode_path: 白名单内的预置 G-code 相对路径
        status: 初始状态，默认 queued

    Returns:
        None
    """
    now = utc_now_iso()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO print_job
                (job_id, session_id, model_id, gcode_path, status,
                 progress, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 0, ?, ?)
            """,
            (job_id, session_id, model_id, gcode_path, status, now, now),
        )


def update_print_job(job_id: str, **fields: Any) -> Optional[dict[str, Any]]:
    """更新打印任务字段（自动刷新 updated_at）。

    仅允许更新白名单字段，防止误写入任意列。

    Args:
        job_id: 打印任务 ID
        **fields: status / progress / temperature_nozzle / temperature_bed /
                  printer_message 等可更新字段

    Returns:
        Optional[dict]: 更新后的任务字典；任务不存在返回 None
    """
    allowed = {
        "status",
        "progress",
        "temperature_nozzle",
        "temperature_bed",
        "printer_message",
    }
    updates = {k: v for k, v in fields.items() if k in allowed}
    if not updates:
        return get_print_job(job_id)
    updates["updated_at"] = utc_now_iso()
    set_clause = ", ".join(f"{key} = ?" for key in updates)
    with get_connection() as conn:
        conn.execute(
            f"UPDATE print_job SET {set_clause} WHERE job_id = ?",
            (*updates.values(), job_id),
        )
        row = conn.execute(
            "SELECT * FROM print_job WHERE job_id = ?", (job_id,)
        ).fetchone()
        return dict(row) if row else None


def get_print_job(job_id: str) -> Optional[dict[str, Any]]:
    """按 job_id 获取单条打印任务。

    Args:
        job_id: 打印任务 ID

    Returns:
        Optional[dict]: 任务字典或 None
    """
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM print_job WHERE job_id = ?", (job_id,)
        ).fetchone()
        return dict(row) if row else None


def get_latest_active_job() -> Optional[dict[str, Any]]:
    """获取最近一条未完成（可活跃）的打印任务。

    Returns:
        Optional[dict]: 最近任务字典或 None
    """
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT * FROM print_job
            WHERE status IN ('queued', 'sending', 'printing')
            ORDER BY created_at DESC LIMIT 1
            """
        ).fetchone()
        return dict(row) if row else None


def get_print_jobs(
    session_id: Optional[str] = None,
    model_id: Optional[str] = None,
    limit: int = 50,
) -> list[dict[str, Any]]:
    """按时间倒序查询打印任务列表。

    Args:
        session_id: 可选，按会话过滤
        model_id: 可选，按器物过滤
        limit: 返回条数上限，范围 1-200

    Returns:
        list[dict]: 打印任务列表
    """
    clauses: list[str] = []
    params: list[Any] = []
    if session_id:
        clauses.append("session_id = ?")
        params.append(session_id)
    if model_id:
        clauses.append("model_id = ?")
        params.append(model_id)
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    params.append(max(1, min(200, limit)))
    with get_connection() as conn:
        rows = conn.execute(
            f"SELECT * FROM print_job {where} ORDER BY created_at DESC LIMIT ?",
            params,
        ).fetchall()
        return [dict(row) for row in rows]


def get_events(
    session_id: Optional[str] = None,
    event_type: Optional[str] = None,
    region: Optional[str] = None,
    limit: int = 200,
) -> list[dict[str, Any]]:
    """查询埋点事件（供 LongCat 地区偏好分析与本地排查直接调用）。

    注意：本函数返回原始字典，不返回任何设备标识或 IP 字段。

    Args:
        session_id: 可选，按会话过滤
        event_type: 可选，按事件类型过滤
        region: 可选，按主体验前端传入的地区标识过滤
        limit: 返回条数上限，范围 1-1000

    Returns:
        list[dict]: 事件记录列表
    """
    clauses: list[str] = []
    params: list[Any] = []
    if session_id:
        clauses.append("session_id = ?")
        params.append(session_id)
    if event_type:
        clauses.append("event_type = ?")
        params.append(event_type)
    if region:
        clauses.append("region = ?")
        params.append(region)
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    params.append(max(1, min(1000, limit)))
    with get_connection() as conn:
        rows = conn.execute(
            f"SELECT * FROM event_log {where} ORDER BY id DESC LIMIT ?",
            params,
        ).fetchall()
        return [dict(row) for row in rows]

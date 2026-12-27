"""Tripo 官方 v3 后台建模脚本：把 model_config.json 中的提示词变成真实 GLB。

设计原则：
- 只负责调用 Tripo API 与下载原始 GLB，不碰前端、不碰后端业务代码；
- 下载文件默认落在 D:/五棵松/tripo_raw（可通过 TRIPO_DOWNLOAD_DIR 覆盖），
  与安装包、临时过程文件统一存放，不污染项目 Git 仓库；
- 下载完成后自动调用 Blender 后台管线生成 preview.glb / export.stl / pre_sliced.gcode。

用法（在项目根目录执行）：
    python assets/models/tripo_generate.py --check                 # 仅校验 API Key 与余额
    python assets/models/tripo_generate.py --dry-run --all         # 只打印将提交的提示词，不扣费
    python assets/models/tripo_generate.py --all                   # 生成两款器物并跑 Blender
    python assets/models/tripo_generate.py --model jingchu_pendant # 只生成荆楚神龙项链

环境变量来自 backend/.env（禁止提交到 Git）：
    TRIPO_API_KEY        必填，Tripo 控制台生成的 API Key
    TRIPO_BASE_URL       可选，默认 https://openapi.tripo3d.ai/v3（中国区可用官网提供的镜像地址）
    TRIPO_MODEL          可选，默认 v3.5-20261108（H3.5）
    TRIPO_TEXTURE        可选，默认 false（Blender 会统一替换为固定白色材质，无需付费贴图）
    TRIPO_FACE_LIMIT     可选，默认 60000（Web 预览 + 3D 打印友好面数）
    TRIPO_DOWNLOAD_DIR   可选，默认 D:/五棵松/tripo_raw
    BLENDER_EXE          可选，默认 D:/五棵松/Blender/blender.exe

// TODO: 接力扩展点 - 后续可加入 Webhook 回调、失败重试队列与任务记录入库
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

import httpx

PROJECT_ROOT = Path(__file__).resolve().parents[2]
ENV_FILE = PROJECT_ROOT / "backend" / ".env"
CONFIG_FILE = PROJECT_ROOT / "backend" / "model_config.json"
PIPELINE_SCRIPT = Path(__file__).resolve().parent / "tripo_blender_pipeline.py"

DEFAULT_BASE_URL = "https://openapi.tripo3d.com/v3"
DEFAULT_MODEL = "v3.5-20261108"
DEFAULT_DOWNLOAD_DIR = Path("D:/五棵松/tripo_raw")
DEFAULT_BLENDER_EXE = Path("D:/五棵松/Blender/blender.exe")


def load_env_file(path: Path) -> None:
    """加载 backend/.env 到进程环境；不覆盖已存在的系统环境变量。

    Args:
        path: .env 文件路径，不存在时静默跳过。
    """
    if not path.is_file():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def load_config() -> dict[str, Any]:
    """读取器物与色板唯一配置源。"""
    return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))


def api_headers(api_key: str) -> dict[str, str]:
    """构造 Tripo v3 鉴权请求头。"""
    return {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }


def unwrap(response: httpx.Response) -> dict[str, Any]:
    """校验 Tripo 统一响应格式：code=0 为成功，其余抛出带诊断信息的异常。"""
    try:
        payload = response.json()
    except ValueError as exc:
        raise RuntimeError(f"Tripo 返回非 JSON: HTTP {response.status_code} {response.text[:300]}") from exc
    code = payload.get("code", -1)
    if response.status_code >= 400 or code != 0:
        raise RuntimeError(
            f"Tripo API 失败: HTTP {response.status_code}, code={code}, "
            f"message={payload.get('message')}, suggestion={payload.get('suggestion')}, "
            f"request_id={payload.get('request_id')}"
        )
    return payload.get("data") or {}


def check_account(client: httpx.Client, base_url: str, api_key: str) -> None:
    """账号连通性与余额校验，不产生生成费用。"""
    data = unwrap(client.get(f"{base_url}/account/balance", headers=api_headers(api_key), timeout=20.0))
    print(f"[tripo] 鉴权通过，账户信息: {json.dumps(data, ensure_ascii=False)}")


def submit_task(
    client: httpx.Client,
    base_url: str,
    api_key: str,
    prompt: str,
    model_version: str,
    texture: bool,
    face_limit: int | None,
) -> str:
    """提交 text_to_model 异步任务，返回 task_id。"""
    payload: dict[str, Any] = {
        "prompt": prompt,
        "model": model_version,
        "texture": texture,
        "pbr": texture,
        "texture_quality": "standard",
        "geometry_quality": "standard",
    }
    if face_limit is not None:
        payload["face_limit"] = face_limit
    data = unwrap(
        client.post(
            f"{base_url}/generation/text-to-model",
            headers=api_headers(api_key),
            json=payload,
            timeout=30.0,
        )
    )
    task_id = data.get("task_id")
    if not task_id:
        raise RuntimeError(f"Tripo 未返回 task_id: {data}")
    print(f"[tripo] 任务已提交: {task_id}")
    return task_id


def wait_for_task(
    client: httpx.Client,
    base_url: str,
    api_key: str,
    task_id: str,
    poll_interval: float,
    max_wait: float,
) -> dict[str, Any]:
    """轮询任务直到 success / failed / cancelled 或超时。"""
    started = time.monotonic()
    last_progress = -1
    while time.monotonic() - started < max_wait:
        data = unwrap(client.get(f"{base_url}/tasks/{task_id}", headers=api_headers(api_key), timeout=20.0))
        status = data.get("status", "unknown")
        progress = data.get("progress", 0)
        if progress != last_progress:
            print(f"[tripo] 任务 {task_id} 状态: {status} ({progress}%)")
            last_progress = progress
        if status == "success":
            if data.get("files_expired") or not (data.get("output") or {}).get("model_url"):
                raise RuntimeError(f"Tripo 任务成功但模型文件已过期或缺失: {data}")
            return data
        if status in {"failed", "cancelled", "banned", "expired"}:
            raise RuntimeError(
                f"Tripo 任务终止: status={status}, error_code={data.get('error_code')}, "
                f"error_message={data.get('error_message')}"
            )
        time.sleep(poll_interval)
    raise TimeoutError(f"等待 Tripo 任务 {task_id} 超过 {max_wait} 秒")


def download_model(client: httpx.Client, model_url: str, target: Path, api_key: str) -> None:
    """下载 Tripo GLB；先按签名 URL 直接下载，失败时补 Bearer 鉴权重试。"""
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(".glb.part")
    last_error: Exception | None = None
    for headers in ({}, api_headers(api_key)):
        try:
            with client.stream("GET", model_url, headers=headers, timeout=120.0) as resp:
                resp.raise_for_status()
                with tmp.open("wb") as fh:
                    for chunk in resp.iter_bytes(chunk_size=1024 * 256):
                        fh.write(chunk)
            tmp.replace(target)
            print(f"[tripo] 原始 GLB 已下载: {target} ({target.stat().st_size / 1024 / 1024:.2f} MB)")
            return
        except Exception as exc:  # noqa: BLE001 - 需要尝试第二种鉴权方式
            last_error = exc
            tmp.unlink(missing_ok=True)
    raise RuntimeError(f"下载 Tripo 模型失败: {last_error}")


def run_blender(model_id: str, raw_glb: Path, blender_exe: Path) -> None:
    """调用 Blender 后台管线覆盖三件标准资产。"""
    if not blender_exe.is_file():
        raise FileNotFoundError(f"未找到 Blender 可执行文件: {blender_exe}（可设置 BLENDER_EXE）")
    cmd = [
        str(blender_exe),
        "-b",
        "--factory-startup",
        "-P",
        str(PIPELINE_SCRIPT),
        "--",
        model_id,
        str(raw_glb),
    ]
    print(f"[blender] 执行: {' '.join(cmd)}")
    result = subprocess.run(cmd, cwd=str(PROJECT_ROOT), check=False)
    if result.returncode != 0:
        raise RuntimeError(f"Blender 转换失败，退出码 {result.returncode}")


def parse_args() -> argparse.Namespace:
    """解析命令行参数。"""
    parser = argparse.ArgumentParser(description="Tripo 官方 v3 后台建模 + Blender 资产转换")
    parser.add_argument("--all", action="store_true", help="生成 model_config.json 中的全部器物")
    parser.add_argument("--model", help="只生成指定器物 ID，如 chuanyu_bracelet / jingchu_pendant")
    parser.add_argument("--check", action="store_true", help="仅校验 API Key 与账户余额，不扣费")
    parser.add_argument("--dry-run", action="store_true", help="只打印将提交的请求体，不调用生成接口")
    parser.add_argument("--no-blender", action="store_true", help="下载原始 GLB 后不执行 Blender 转换")
    parser.add_argument("--poll-interval", type=float, default=5.0, help="任务轮询间隔（秒）")
    parser.add_argument("--max-wait", type=float, default=600.0, help="单任务最长等待（秒）")
    return parser.parse_args()


def main() -> int:
    """入口：校验环境 -> 提交 Tripo 任务 -> 下载 GLB -> 调用 Blender。"""
    load_env_file(ENV_FILE)
    args = parse_args()
    config = load_config()
    models = {item["id"]: item for item in config["models"]}

    api_key = os.getenv("TRIPO_API_KEY", "").strip()
    base_url = os.getenv("TRIPO_BASE_URL", DEFAULT_BASE_URL).rstrip("/")
    model_version = os.getenv("TRIPO_MODEL", DEFAULT_MODEL).strip()
    texture = os.getenv("TRIPO_TEXTURE", "false").strip().lower() in {"1", "true", "yes"}
    face_limit_raw = os.getenv("TRIPO_FACE_LIMIT", "60000").strip()
    face_limit = int(face_limit_raw) if face_limit_raw else None
    download_dir = Path(os.getenv("TRIPO_DOWNLOAD_DIR", str(DEFAULT_DOWNLOAD_DIR)))
    blender_exe = Path(os.getenv("BLENDER_EXE", str(DEFAULT_BLENDER_EXE)))

    if not api_key and not args.dry_run:
        print("[tripo] 缺少 TRIPO_API_KEY，请在 backend/.env 中配置（参见 .env.example）", file=sys.stderr)
        return 2

    with httpx.Client(follow_redirects=True) as client:
        if args.check:
            check_account(client, base_url, api_key)
            return 0

        if args.all:
            selected = list(models.values())
        elif args.model:
            if args.model not in models:
                print(f"[tripo] 未知器物 ID: {args.model}，可选: {', '.join(models)}", file=sys.stderr)
                return 2
            selected = [models[args.model]]
        else:
            print("[tripo] 请指定 --all 或 --model <id>，或使用 --check 校验环境", file=sys.stderr)
            return 2

        for item in selected:
            model_id = item["id"]
            prompt = item["tripo_prompt"]
            if args.dry_run:
                print(f"[dry-run] {model_id}: {prompt}")
                continue
            print(f"[tripo] 开始建模 {model_id}: {prompt}")
            task_id = submit_task(client, base_url, api_key, prompt, model_version, texture, face_limit)
            task_data = wait_for_task(client, base_url, api_key, task_id, args.poll_interval, args.max_wait)
            raw_glb = download_dir / f"{model_id}.glb"
            download_model(client, task_data["output"]["model_url"], raw_glb, api_key)
            (download_dir / f"{model_id}.task.json").write_text(
                json.dumps(task_data, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            if not args.no_blender:
                run_blender(model_id, raw_glb, blender_exe)
            print(f"[tripo] 完成 {model_id}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

from __future__ import annotations

import logging
import os
import secrets
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("virtucraft.trellis")

OUTPUT_DIR = Path(os.getenv("TRELLIS_OUTPUT_DIR", "outputs")).resolve()
PUBLIC_BASE_URL = os.getenv("TRELLIS_PUBLIC_BASE_URL", "http://localhost:8090").rstrip("/")
MODEL_ID = os.getenv("TRELLIS_MODEL_ID", "microsoft/TRELLIS-text-base")
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="VIRTUCRAFT TRELLIS Worker", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="trellis-generation")
pipeline: Any | None = None
pipeline_lock = threading.Lock()
jobs: dict[str, dict[str, Any]] = {}
jobs_lock = threading.Lock()


class GenerationRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=800)

    @field_validator("prompt")
    @classmethod
    def prompt_must_contain_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Prompt cannot be blank")
        return value


def require_worker_token(token: str | None) -> None:
    expected = os.getenv("TRELLIS_WORKER_TOKEN", "")
    if not expected:
        raise HTTPException(status_code=503, detail="TRELLIS_WORKER_TOKEN is not configured")
    if token is None or not secrets.compare_digest(token, expected):
        raise HTTPException(status_code=401, detail="Invalid worker credentials")


def get_pipeline() -> Any:
    global pipeline
    if pipeline is not None:
        return pipeline

    with pipeline_lock:
        if pipeline is not None:
            return pipeline

        import torch

        if not torch.cuda.is_available():
            raise RuntimeError("TRELLIS requires an NVIDIA CUDA GPU; no CUDA device is available")
        device_memory = torch.cuda.get_device_properties(0).total_memory
        if device_memory < 16 * 1024**3:
            raise RuntimeError("TRELLIS requires a GPU with at least 16GB of VRAM")

        from trellis.pipelines import TrellisTextTo3DPipeline

        logger.info("Loading TRELLIS text model %s", MODEL_ID)
        pipeline = TrellisTextTo3DPipeline.from_pretrained(MODEL_ID)
        pipeline.cuda()
        logger.info("TRELLIS model is ready on %s", torch.cuda.get_device_name(0))
        return pipeline


def task_response(job: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": job["id"],
        "status": job["status"],
        "progress": job["progress"],
        "created_at": job["created_at"],
        "model_url": job["model_url"],
        "thumbnail_url": None,
        "error_message": job["error_message"],
    }


def run_generation(job_id: str, prompt: str) -> None:
    with jobs_lock:
        jobs[job_id]["status"] = "IN_PROGRESS"

    try:
        import torch
        from trellis.utils import postprocessing_utils

        model = get_pipeline()
        output = model.run(prompt, seed=secrets.randbelow(2**31 - 1), formats=["gaussian", "mesh"])
        glb = postprocessing_utils.to_glb(
            output["gaussian"][0],
            output["mesh"][0],
            simplify=0.95,
            texture_size=1024,
            verbose=False,
        )
        target = OUTPUT_DIR / f"{job_id}.glb"
        temporary = OUTPUT_DIR / f"{job_id}.partial.glb"
        glb.export(str(temporary))
        temporary.replace(target)

        with jobs_lock:
            jobs[job_id].update(
                status="SUCCEEDED",
                progress=100,
                model_url=f"{PUBLIC_BASE_URL}/v1/generations/{job_id}/model.glb",
            )
    except Exception:
        logger.exception("TRELLIS generation failed for task %s", job_id)
        with jobs_lock:
            jobs[job_id].update(
                status="FAILED",
                error_message="TRELLIS generation failed; inspect the worker log for details.",
            )
    finally:
        try:
            import torch

            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except Exception:
            logger.debug("Could not clear the CUDA cache", exc_info=True)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "model": MODEL_ID, "loaded": str(pipeline is not None).lower()}


@app.post("/v1/generations", status_code=202)
def create_generation(
    request: GenerationRequest,
    x_worker_token: str | None = Header(default=None),
) -> dict[str, Any]:
    require_worker_token(x_worker_token)
    job_id = str(uuid.uuid4())
    job = {
        "id": job_id,
        "prompt": request.prompt,
        "status": "PENDING",
        "progress": 0,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "model_url": None,
        "error_message": None,
    }
    with jobs_lock:
        jobs[job_id] = job
    executor.submit(run_generation, job_id, request.prompt)
    return task_response(job)


@app.get("/v1/generations/{job_id}")
def get_generation(
    job_id: str,
    x_worker_token: str | None = Header(default=None),
) -> dict[str, Any]:
    require_worker_token(x_worker_token)
    with jobs_lock:
        job = jobs.get(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="Generation task not found")
        return task_response(job)


@app.get("/v1/generations/{job_id}/model.glb")
def download_model(job_id: str) -> FileResponse:
    model_path = OUTPUT_DIR / f"{job_id}.glb"
    if not model_path.is_file():
        raise HTTPException(status_code=404, detail="Generated model not found")
    return FileResponse(model_path, media_type="model/gltf-binary", filename=f"{job_id}.glb")


@app.delete("/v1/generations/{job_id}")
def delete_generation(
    job_id: str,
    x_worker_token: str | None = Header(default=None),
) -> dict[str, bool]:
    require_worker_token(x_worker_token)
    with jobs_lock:
        job = jobs.get(job_id)
        if job is None:
            return {"deleted": False}
        if job["status"] not in {"SUCCEEDED", "FAILED", "CANCELED"}:
            raise HTTPException(status_code=409, detail="Wait for generation to finish before deleting it")
        jobs.pop(job_id)

    model_path = OUTPUT_DIR / f"{job_id}.glb"
    model_path.unlink(missing_ok=True)
    return {"deleted": True}

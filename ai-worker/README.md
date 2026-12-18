# TRELLIS Text-to-3D Worker

This worker runs Microsoft's open-source TRELLIS text-conditioned model. It does not call Meshy or another hosted model API. It exposes a private task API for the Spring backend and serves completed GLB files by opaque task ID.

## Hardware and software

- Linux host recommended; upstream TRELLIS currently documents Linux as tested.
- NVIDIA GPU with at least 16GB VRAM and a compatible CUDA toolkit.
- Conda and Python 3.8+; use the Python/CUDA versions supported by the upstream TRELLIS setup script.
- Model weights are downloaded from the public Hugging Face model repository on first generation.

This repository's current Windows workstation has Intel UHD graphics and cannot run TRELLIS inference locally. The worker must run on a separate GPU host for actual model generation.

## Install on the GPU host

1. Clone the official model repository and install its dependencies using the upstream instructions:

   ```bash
   git clone --recurse-submodules https://github.com/microsoft/TRELLIS.git
   cd TRELLIS
   . ./setup.sh --new-env --basic --xformers --flash-attn --diffoctreerast --spconv --mipgaussian --kaolin --nvdiffrast
   conda activate trellis
   ```

2. Install this worker's web dependencies in the same environment and make the TRELLIS repository importable:

   ```bash
   python -m pip install -r /path/to/virtucraft/ai-worker/requirements.txt
   export PYTHONPATH="$PWD:/path/to/virtucraft/ai-worker"
   ```

3. Set a shared worker token and the reachable public model-file base URL. Use the same token in Spring's `TRELLIS_WORKER_TOKEN` setting; keep both values private.

4. Start the worker:

   ```bash
   export TRELLIS_WORKER_TOKEN="a-long-random-secret"
   export TRELLIS_PUBLIC_BASE_URL="https://your-private-gpu-host"
   uvicorn server:app --host 0.0.0.0 --port 8090
   ```

5. Configure the Spring backend with `TRELLIS_BASE_URL` and `TRELLIS_WORKER_TOKEN`. The worker reports `IN_PROGRESS` with provider-reported progress `0` while TRELLIS runs, then `SUCCEEDED` at `100`; it does not invent intermediate percentages. Failed inference details stay in the worker log.

Protect port 8090 with a private network/firewall or HTTPS reverse proxy. The GLB download route uses an unguessable UUID task ID as a temporary capability URL; use authenticated object storage with expiring signed URLs for a public production deployment.

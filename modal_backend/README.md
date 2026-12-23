# DiamondIQ Cloud GPU Biomechanics Backend (Modal.com — Path B)

This serverless Python GPU endpoint runs **YOLO11x-seg** (multi-person locking + pixel-exact athlete silhouette cutout) + **ViTPose-Large** (Vision Transformer sports joint tracker) + **Savitzky-Golay biomechanical filtering** on an NVIDIA L4 GPU.

- **Cost:** Modal Starter gives **\$30/month free compute credits** (\$0/month base fee, scales to zero when idle). Each 3–5s swing/pitch clip costs ~\$0.005–\$0.02 (~1,500–3,000 free clips/month).

## Deploy in 2 Minutes

1. Create a free account at [modal.com](https://modal.com)
2. Install & authenticate the Modal CLI:
   ```bash
   pip install modal
   modal setup
   ```
3. Deploy the GPU analyzer:
   ```bash
   modal deploy modal_backend/analyze_video.py
   ```
4. Copy the printed HTTPS endpoint URL (e.g. `https://<your-handle>--diamond-iq-gpu-biomechanicsgpuanalyzer-analyze.modal.run`) and paste it into DiamondIQ's **Cloud GPU Endpoint** setting in the **Video** tab (or set `VITE_CLOUD_POSE_API_URL` in `.env`).

Once set, every **Run Deep Analysis** click automatically routes real videos through your NVIDIA L4 GPU and falls back seamlessly to browser `PoseLandmarker Heavy` if offline.

# COPD X-Ray Detection Model Handover

## 1. Model Overview
- **Architecture:** Faster R-CNN with ResNet50-FPN v2 (`torchvision.models.detection.fasterrcnn_resnet50_fpn_v2` + `FastRCNNPredictor`)
- **Weights File:** `copd_fasterrcnn_best.pth`
- **Checkpoint Keys:**
  - `model_state_dict`: Trained model weights
  - `classes`: Index-to-label dictionary (`{1: 'Xray-result', 2: 'Bronchitis', 3: 'Normal', 4: 'emphysema'}`)

## 2. Input & Output Format
- **Input:** RGB chest X-ray image converted to a float tensor (`[0.0, 1.0]`) via `torchvision.transforms.functional.to_tensor(image)`.
- **Output (per image):** Dictionary containing:
  - `boxes`: Bounding boxes in `[x1, y1, x2, y2]` pixel coordinates
  - `labels`: Predicted class IDs (`1` to `4`; `0` is background)
  - `scores`: Confidence scores (`0.0` to `1.0`)

## 3. Recommended Inference Settings
- Default confidence threshold: `0.5` (adjust between `0.3` and `0.6` depending on precision/recall needs in the demo).
- Always run with `model.eval()` and `torch.no_grad()`.
- Use `device="cuda"` if a GPU is available, otherwise `device="cpu"`.

## 4. Quick Test
Run `inference_test.py` in the same folder as `copd_fasterrcnn_best.pth` to verify loading and prediction output before wiring into the backend API.

## 5. Exhibition / Clinical Note
- The dataset categories represent `Bronchitis`, `emphysema` (COPD-related conditions), `Normal`, and `Xray-result`.
- Keep this model as an assistive screening/detection prototype for the exhibition rather than a standalone medical diagnosis.
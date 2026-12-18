# xray_model.py  --  Faster R-CNN (ResNet50-FPN v2) chest X-ray detector
import gc
import io
import os
import threading

import torch
from PIL import Image
from torchvision.models.detection import fasterrcnn_resnet50_fpn_v2
from torchvision.models.detection.faster_rcnn import FastRCNNPredictor
import torchvision.transforms.functional as TF

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(BASE_DIR, "copd_fasterrcnn_best.pth")

_model = None
_classes = None
_lock = threading.Lock()

torch.set_num_threads(1)  # Render par CPU/RAM bachane ke liye


def _build_model(num_classes):
    m = fasterrcnn_resnet50_fpn_v2(weights=None, weights_backbone=None)
    in_f = m.roi_heads.box_predictor.cls_score.in_features
    m.roi_heads.box_predictor = FastRCNNPredictor(in_f, num_classes)
    return m


def _is_lfs_pointer(path):
    """Agar Git LFS pull nahi hua toh .pth ek chhota text pointer file hoti hai."""
    try:
        return os.path.getsize(path) < 1024 * 1024
    except OSError:
        return True


def xray_model_available():
    return os.path.exists(MODEL_PATH) and not _is_lfs_pointer(MODEL_PATH)


def get_xray_model():
    """Lazy load: pehli X-ray request par hi model RAM mein aata hai."""
    global _model, _classes
    with _lock:
        if _model is None:
            try:
                # mmap se load karne par peak RAM kam lagti hai (torch >= 2.1)
                ckpt = torch.load(MODEL_PATH, map_location="cpu", mmap=True, weights_only=True)
            except Exception:
                ckpt = torch.load(MODEL_PATH, map_location="cpu")
            classes = ckpt["classes"]
            m = _build_model(len(classes) + 1)
            m.load_state_dict(ckpt["model_state_dict"])
            m.eval()
            del ckpt
            gc.collect()
            _model, _classes = m, classes
            print("✅ X-ray model loaded:", _classes)
    return _model, _classes


def predict_xray_bytes(raw_bytes, score_thresh=0.3, max_side=1024):
    model, classes = get_xray_model()
    img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    orig_w, orig_h = img.size

    # Bahut badi image se RAM/time zyada lagta hai, isliye resize (boxes wapas scale hote hain)
    scale = 1.0
    if max(orig_w, orig_h) > max_side:
        scale = max_side / max(orig_w, orig_h)
        img = img.resize((int(orig_w * scale), int(orig_h * scale)))

    tensor = TF.to_tensor(img)
    with torch.inference_mode():
        out = model([tensor])[0]

    detections = []
    for box, label, score in zip(out["boxes"], out["labels"], out["scores"]):
        s = float(score)
        name = classes.get(int(label), str(int(label)))
        # "Xray-result" dataset ka general label hai, medical class nahi
        if s >= score_thresh and name != "Xray-result":
            detections.append({
                "label": name,
                "score": round(s, 4),
                "box": [round(float(x) / scale, 1) for x in box],
            })

    detections.sort(key=lambda d: d["score"], reverse=True)
    top = detections[0] if detections else None
    return {
        "finding": top["label"] if top else "No finding",
        "confidence": round(top["score"] * 100, 2) if top else 0.0,
        "detections": detections,
        "image_size": [orig_w, orig_h],
    }
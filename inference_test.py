from pathlib import Path
from PIL import Image
import torch
from torchvision.models.detection import fasterrcnn_resnet50_fpn_v2
from torchvision.models.detection.faster_rcnn import FastRCNNPredictor
import torchvision.transforms.functional as TF


def build_model(num_classes: int):
    # weights=None because trained weights are loaded from the checkpoint file
    model = fasterrcnn_resnet50_fpn_v2(weights=None)
    in_features = model.roi_heads.box_predictor.cls_score.in_features
    model.roi_heads.box_predictor = FastRCNNPredictor(in_features, num_classes)
    return model


def load_copd_model(pth_path: str, device: str = "cpu"):
    ckpt = torch.load(pth_path, map_location=device)
    classes = ckpt["classes"]  # e.g. {1: 'Xray-result', 2: 'Bronchitis', 3: 'Normal', 4: 'emphysema'}
    model = build_model(num_classes=len(classes) + 1).to(device)
    model.load_state_dict(ckpt["model_state_dict"])
    model.eval()
    return model, classes


def predict_xray(model, classes, image_path: str, score_thresh: float = 0.5, device: str = "cpu"):
    img = Image.open(image_path).convert("RGB")
    tensor_img = TF.to_tensor(img).to(device)

    with torch.no_grad():
        out = model([tensor_img])[0]

    results = []
    for box, label, score in zip(out["boxes"], out["labels"], out["scores"]):
        s = float(score.item())
        if s >= score_thresh:
            lbl_id = int(label.item())
            results.append({
                "class_id": lbl_id,
                "class_name": classes.get(lbl_id, str(lbl_id)),
                "score": round(s, 4),
                "box_xyxy": [round(float(x), 2) for x in box.tolist()],
            })
    return results


if __name__ == "__main__":
    model_file = Path(__file__).with_name("copd_fasterrcnn_best.pth")
    model, classes = load_copd_model(str(model_file), device="cpu")
    print("Loaded classes:", classes)
    # Example usage:
    print(predict_xray(model, classes, r"C:\Users\suwal\Downloads\X_ray data\X_ray data\Detecting COPD Using x-ray.v9i.coco\test\Normal-806-_jpg.rf.b203fd9eb0a6f0174185545da246134d.jpg", score_thresh=0.5, device="cpu"))
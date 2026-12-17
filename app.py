from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import joblib
import numpy as np
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(__name__, static_folder=None)
CORS(app)

# ==================== MODEL LOADING ====================
model = None
try:
    model_path = os.path.join(BASE_DIR, 'copd_risk_model.pkl')
    if os.path.exists(model_path):
        model_data = joblib.load(model_path)

        if isinstance(model_data, dict) and 'model' in model_data:
            model = model_data['model']
            print("✅ Model loaded from Dictionary!")
        else:
            model = model_data
            print("✅ Model loaded directly!")
    else:
        print("⚠️ Model file not found!")

except Exception as e:
    print(f"❌ Error loading model: {e}")


# ==================== HELPERS ====================
def parse_float(data, key, default=None):
    """Safely parse numeric input with optional default fallback."""
    val = data.get(key)
    if val is None or str(val).strip() == '':
        return default
    return float(val)


def is_valid_image_bytes(raw_bytes):
    """Check JPEG, PNG, or WebP magic bytes strictly in memory."""
    if not raw_bytes or len(raw_bytes) > 10 * 1024 * 1024:
        return False
    return (
        raw_bytes.startswith(b'\xff\xd8\xff') or
        raw_bytes.startswith(b'\x89PNG\r\n\x1a\n') or
        (raw_bytes[:4] == b'RIFF' and raw_bytes[8:12] == b'WEBP')
    )


# ==================== ROUTES ====================
@app.route('/')
def home():
    return send_from_directory(BASE_DIR, 'index.html')


@app.route('/health')
def health():
    return jsonify({'status': 'ok', 'model_loaded': model is not None}), 200


@app.route('/<path:page>')
def render_page(page):
    """Serve only frontend files, never app.py, .git or the model"""
    if page == 'index.html':
        return send_from_directory(BASE_DIR, page)
    folder, _, name = page.rpartition('/')
    if folder in ('pages', 'css', 'js', 'assets/images') and not name.endswith('.docx'):
        return send_from_directory(os.path.join(BASE_DIR, folder), name)
    if not folder:
        name = name if name.endswith('.html') else f'{name}.html'
        return send_from_directory(os.path.join(BASE_DIR, 'pages'), name)
    return jsonify({'error': 'Page not found'}), 404


# ==================== PREDICTION API ====================
@app.route('/predict', methods=['POST'])
def predict():
    try:
        # Support both multipart/form-data (with optional X-ray) and JSON
        if request.content_type and 'multipart/form-data' in request.content_type:
            data = request.form
        else:
            data = request.get_json(silent=True) or {}

        # Optional chest X-ray check strictly in memory (never written to disk)
        xray_checked = False
        xray_file = request.files.get('xray')
        if xray_file and xray_file.filename:
            raw_bytes = xray_file.read()
            if not is_valid_image_bytes(raw_bytes):
                return jsonify({'error': 'Invalid X-ray image. Please upload JPG, PNG, or WebP under 10 MB.'}), 400
            xray_checked = True
            del raw_bytes

        # Required basic clinical fields
        age = parse_float(data, 'age')
        bmi = parse_float(data, 'bmi')
        mmrc = parse_float(data, 'mmrc')

        if age is None or bmi is None or mmrc is None:
            return jsonify({'error': 'Age, BMI (height & weight), and Breathlessness are required.'}), 400

        # Optional fields with normal baseline defaults matching model.feature_names_in_
        pack_years = parse_float(data, 'packYears', 0.0)
        exacerbations = parse_float(data, 'exacerbations', 0.0)
        occ_exposure = parse_float(data, 'occupationalExposure', 0.0)
        oxygen = parse_float(data, 'oxygen', 96.0)

        fev1_fvc_raw = parse_float(data, 'fev1Fvc')
        fev1_raw = parse_float(data, 'fev1')
        spirometry_provided = (fev1_fvc_raw is not None) or (fev1_raw is not None)

        fev1_fvc = fev1_fvc_raw if fev1_fvc_raw is not None else 0.75
        fev1 = fev1_raw if fev1_raw is not None else 85.0
        eosinophil = parse_float(data, 'eosinophil', 150.0)
        dlco = parse_float(data, 'dlco', 80.0)
        aat = parse_float(data, 'aat', 140.0)

        # Order MUST match model.feature_names_in_
        features = [
            age, bmi, pack_years, fev1_fvc, fev1, oxygen,
            mmrc, exacerbations, occ_exposure,
            eosinophil, dlco, aat
        ]

        if model is None:
            return jsonify({'error': 'Model not loaded'}), 503

        final_features = [np.array(features, dtype=float)]
        prediction = int(model.predict(final_features)[0])

        try:
            risk_probability = model.predict_proba(final_features)[0][1] * 100
            risk_score = round(float(risk_probability), 2)
        except Exception:
            risk_score = 72.5 if prediction == 1 else 27.5

        result = "High Risk (COPD Detected)" if prediction == 1 else "Low Risk (Healthy)"

        return jsonify({
            'prediction': str(prediction),
            'risk_score': risk_score,
            'result': result,
            'xray_checked': xray_checked,
            'spirometry_provided': spirometry_provided
        })

    except Exception as e:
        print("❌ Prediction Error:", e)
        return jsonify({'error': str(e)}), 500


if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    debug = os.environ.get('FLASK_DEBUG', 'false').lower() == 'true'
    app.run(debug=debug, host='0.0.0.0', port=port)
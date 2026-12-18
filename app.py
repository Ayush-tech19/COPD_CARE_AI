from flask import Flask, Response, request, jsonify, send_from_directory
from flask_cors import CORS
import joblib
import numpy as np
import os
import warnings

warnings.filterwarnings('ignore', message='X does not have valid feature names')

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(__name__, static_folder=None)
app.config['SEND_FILE_MAX_AGE_DEFAULT'] = 0
app.config['MAX_CONTENT_LENGTH'] = 12 * 1024 * 1024  # upload size limit
CORS(app)


# ==================== DISABLE BROWSER CACHE ====================
@app.after_request
def disable_cache(response):
    """Stop Chrome from serving stale CSS/JS/HTML from disk cache."""
    response.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
    response.headers['Pragma'] = 'no-cache'
    response.headers['Expires'] = '0'
    return response


# ==================== MODEL LOADING (numeric .pkl) ====================
# IMPORTANT: .pkl ke andar model ke saath 'imputer' aur 'scaler' bhi hain.
# Model scaled data par train hua hai, isliye prediction se pehle imputer -> scaler lagana zaroori hai.
model = None
scaler = None
imputer = None
try:
    model_path = os.path.join(BASE_DIR, 'copd_risk_model.pkl')
    if os.path.exists(model_path):
        model_data = joblib.load(model_path)

        if isinstance(model_data, dict) and 'model' in model_data:
            model = model_data['model']
            scaler = model_data.get('scaler')
            imputer = model_data.get('imputer')
            print("✅ Model loaded from Dictionary! scaler:", scaler is not None, "imputer:", imputer is not None)
        else:
            model = model_data
            print("✅ Model loaded directly!")
    else:
        print("⚠️ Model file not found!")

except Exception as e:
    print(f"❌ Error loading model: {e}")


def preprocess(features):
    """Training jaisa hi preprocessing: median imputer -> RobustScaler."""
    x = np.array([features], dtype=float)
    if imputer is not None:
        x = imputer.transform(x)
    if scaler is not None:
        x = scaler.transform(x)
    return x


def risk_level_from_score(score):
    if score >= 61:
        return 'High'
    if score >= 31:
        return 'Moderate'
    return 'Low'


# ==================== X-RAY MODEL (Faster R-CNN) ====================
try:
    from xray_model import predict_xray_bytes, xray_model_available
    XRAY_READY = xray_model_available()
    print("✅ X-ray model file found" if XRAY_READY else "⚠️ X-ray .pth not found")
except Exception as e:
    predict_xray_bytes = None
    XRAY_READY = False
    print(f"❌ X-ray module error: {e}")


# ==================== HELPERS ====================
def get_file_version(rel_path):
    """Return file modified timestamp for automatic cache-busting."""
    full_path = os.path.join(BASE_DIR, rel_path)
    try:
        return str(int(os.path.getmtime(full_path)))
    except OSError:
        return '1'


def serve_html_file(directory, filename):
    """Serve HTML with versioned CSS/JS URLs so Chrome always loads latest theme."""
    safe_dir = os.path.realpath(directory)
    target_path = os.path.realpath(os.path.join(safe_dir, filename))

    if not target_path.startswith(safe_dir) or not os.path.isfile(target_path):
        return jsonify({'error': 'Page not found'}), 404

    with open(target_path, 'r', encoding='utf-8') as f:
        html = f.read()

    css_ver = get_file_version(os.path.join('css', 'responsive.css'))
    js_ver = get_file_version(os.path.join('js', 'responsive.js'))

    html = html.replace('responsive.css"', f'responsive.css?v={css_ver}"')
    html = html.replace('responsive.js"', f'responsive.js?v={js_ver}"')

    return Response(html, mimetype='text/html; charset=utf-8')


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
    return serve_html_file(BASE_DIR, 'index.html')


@app.route('/health')
def health():
    return jsonify({
        'status': 'ok',
        'model_loaded': model is not None,
        'xray_model_available': XRAY_READY
    }), 200


@app.route('/<path:page>')
def render_page(page):
    """Serve only frontend files, never app.py, .git or the model."""
    if page == 'index.html':
        return serve_html_file(BASE_DIR, 'index.html')

    folder, _, name = page.rpartition('/')

    if folder == 'pages' and name.endswith('.html'):
        return serve_html_file(os.path.join(BASE_DIR, 'pages'), name)

    if folder in ('pages', 'css', 'js', 'assets/images') and not name.endswith('.docx'):
        return send_from_directory(
            os.path.join(BASE_DIR, folder),
            name,
            max_age=0,
            conditional=False
        )

    if not folder:
        name = name if name.endswith('.html') else f'{name}.html'
        return serve_html_file(os.path.join(BASE_DIR, 'pages'), name)

    return jsonify({'error': 'Page not found'}), 404


# ==================== PREDICTION API ====================
@app.route('/predict', methods=['POST'])
def predict():
    try:
        if request.content_type and 'multipart/form-data' in request.content_type:
            data = request.form
        else:
            data = request.get_json(silent=True) or {}

        # Optional chest X-ray analysis strictly in memory (never saved to disk)
        xray_checked = False
        xray_result = None
        xray_error = None
        xray_file = request.files.get('xray')
        if xray_file and xray_file.filename:
            raw_bytes = xray_file.read()
            if not is_valid_image_bytes(raw_bytes):
                return jsonify({'error': 'Invalid X-ray image. Please upload JPG, PNG, or WebP under 10 MB.'}), 400
            xray_checked = True
            if XRAY_READY and predict_xray_bytes is not None:
                try:
                    xray_result = predict_xray_bytes(raw_bytes, score_thresh=0.3)
                except Exception as xe:
                    print("❌ X-ray inference error:", xe)
                    xray_error = 'X-ray analysis failed. Numeric prediction is still shown.'
            else:
                xray_error = 'X-ray model not available on server.'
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

        final_features = preprocess(features)
        prediction = int(model.predict(final_features)[0])

        try:
            risk_probability = model.predict_proba(final_features)[0][1] * 100
            risk_score = round(float(risk_probability), 2)
        except Exception:
            risk_score = 72.5 if prediction == 1 else 27.5

        result = "High Risk (COPD Detected)" if prediction == 1 else "Low Risk (Healthy)"
        risk_level = risk_level_from_score(risk_score)

        return jsonify({
            'prediction': str(prediction),
            'risk_score': risk_score,
            'risk_level': risk_level,
            'result': result,
            'xray_checked': xray_checked,
            'xray': xray_result,
            'xray_error': xray_error,
            'spirometry_provided': spirometry_provided
        })

    except ValueError:
        return jsonify({'error': 'Please enter valid numbers in the form.'}), 400
    except Exception as e:
        print("❌ Prediction Error:", e)
        return jsonify({'error': str(e)}), 500


if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    debug = os.environ.get('FLASK_DEBUG', 'false').lower() == 'true'
    app.run(debug=debug, host='0.0.0.0', port=port)
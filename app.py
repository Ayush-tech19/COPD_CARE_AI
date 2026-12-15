from flask import Flask, render_template, request, jsonify, send_from_directory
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
        print("⚠️ Model file not found! Using dummy model for testing.")
        
except Exception as e:
    print(f"❌ Error loading model: {e}")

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
        data = request.json
        print("📩 Data Received:", data)

        # Validation
        required_fields = ['age', 'bmi', 'mmrc', 'packYears', 'exacerbations', 
                          'occupationalExposure', 'fev1Fvc', 'fev1', 'oxygen', 
                          'eosinophil', 'dlco', 'aat']
        
        for field in required_fields:
            if field not in data:
                return jsonify({'error': f'Missing field: {field}'}), 400

        # Order MUST match model.feature_names_in_
        features = [float(data[k]) for k in (
            'age', 'bmi', 'packYears', 'fev1Fvc', 'fev1', 'oxygen',
            'mmrc', 'exacerbations', 'occupationalExposure',
            'eosinophil', 'dlco', 'aat')]

        if model is None:
            return jsonify({'error': 'Model not loaded'}), 503

        # Actual model prediction
        final_features = [np.array(features)]
        prediction = model.predict(final_features)[0]
        
        try:
            risk_probability = model.predict_proba(final_features)[0][1] * 100
            risk_score = round(risk_probability, 2)
        except:
            risk_score = 72.5 if prediction == 1 else 27.5

        result = "High Risk (COPD Detected)" if prediction == 1 else "Low Risk (Healthy)"
        
        return jsonify({
            'prediction': str(prediction),
            'risk_score': risk_score,
            'result': result
        })

    except Exception as e:
        print("❌ Prediction Error:", e)
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    debug = os.environ.get('FLASK_DEBUG', 'false').lower() == 'true'
    app.run(debug=debug, host='0.0.0.0', port=port)
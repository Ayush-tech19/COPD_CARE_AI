from flask import Flask, render_template, request, jsonify, send_from_directory
from flask_cors import CORS
import joblib
import numpy as np
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

app = Flask(__name__,
            static_folder=BASE_DIR,
            static_url_path='')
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

@app.route('/<page>')
def render_page(page):
    """Serve root-level HTML files or pages/<page>.html"""
    if os.path.exists(os.path.join(BASE_DIR, page)):
        return send_from_directory(BASE_DIR, page)
    page_html = page if page.endswith('.html') else f'{page}.html'
    pages_dir = os.path.join(BASE_DIR, 'pages')
    if os.path.exists(os.path.join(pages_dir, page_html)):
        return send_from_directory(pages_dir, page_html)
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

        # Features array
        features = [
            float(data['age']),
            float(data['bmi']),
            float(data['mmrc']),
            float(data['packYears']),
            float(data['exacerbations']),
            float(data['occupationalExposure']),
            float(data['fev1Fvc']),
            float(data['fev1']),
            float(data['oxygen']),
            float(data['eosinophil']),
            float(data['dlco']),
            float(data['aat'])
        ]

        # Dummy prediction if model not loaded
        if model is None:
            risk_score = calculate_dummy_risk(features)
            prediction = 1 if risk_score > 50 else 0
            result = "High Risk (COPD Detected)" if prediction == 1 else "Low Risk (Healthy)"
            
            return jsonify({
                'prediction': str(prediction),
                'risk_score': risk_score,
                'result': result,
                'mode': 'demo'
            })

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

def calculate_dummy_risk(features):
    """Dummy risk calculation for testing"""
    risk_score = 0
    if features[6] < 0.7: risk_score += 30  # fev1Fvc
    if features[7] < 80: risk_score += 20    # fev1
    if features[0] > 60: risk_score += 15    # age
    if features[3] > 20: risk_score += 25    # packYears
    if features[4] > 2: risk_score += 10     # exacerbations
    return min(risk_score, 98)

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    debug = os.environ.get('FLASK_DEBUG', 'false').lower() == 'true'
    app.run(debug=debug, host='0.0.0.0', port=port)
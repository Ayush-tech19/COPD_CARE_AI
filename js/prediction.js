/*
 * prediction.js
 * COPD Care AI - prediction page logic
 * - Flask backend ke /predict endpoint ko call karta hai (numeric model + X-ray model)
 * - Result card dikhata hai (risk score + X-ray finding + bounding boxes)
 * - Result ko dashboard ke liye localStorage mein save karta hai
 *
 * Form field ids/names jo app.py expect karta hai:
 *   age, height, weight (ya bmi), mmrc, packYears, exacerbations, occupationalExposure,
 *   oxygen, fev1Fvc, fev1, eosinophil, dlco, aat, aur X-ray ke liye <input type="file">
 * Ye file id ya name se field dhundti hai (case / - / _ ignore karke).
 */
window.predictCOPD = async function (file) {
    const { Client } = await import('https://esm.sh/@gradio/client');
    const client = await Client.connect('Ayush-being-19/copd-care-api-cpu');

    // Pehle positional array [file] try karo; agar fn_index alag ho to 0 -> 1 / 2 check karna
    const res = await client.predict(0, [file]);
    return res.data;
};
(function () {
    'use strict';

    const API_BASE = (location.hostname === '127.0.0.1' || location.hostname === 'localhost' || !location.protocol.startsWith('http'))
    ? 'https://copd-care-ai-1.onrender.com'
    : '';
    const REQUEST_TIMEOUT_MS = 170000; // pehli X-ray request par model load hota hai, isliye lamba timeout

    // ---------- field lookup ----------
    const ALIASES = {
        age: ['age'],
        height: ['height', 'heightcm'],
        weight: ['weight', 'weightkg'],
        bmi: ['bmi'],
        mmrc: ['mmrc', 'mmrcscale', 'breathlessness'],
        packYears: ['packyears', 'smokingpackyears', 'packyear'],
        exacerbations: ['exacerbations', 'exacerbationshistory'],
        occupationalExposure: ['occupationalexposure', 'occupational', 'occexposure'],
        oxygen: ['oxygen', 'spo2', 'oxygensaturation'],
        fev1Fvc: ['fev1fvc', 'fev1fvcratio'],
        fev1: ['fev1', 'fev1percent', 'fev1predicted', 'fev1percentpredicted'],
        eosinophil: ['eosinophil', 'eosinophilcount'],
        dlco: ['dlco', 'dlcolevel'],
        aat: ['aat', 'aatlevel']
    };

    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    function findField(key) {
        const wanted = ALIASES[key] || [norm(key)];
        const els = document.querySelectorAll('input, select, textarea');
        for (const el of els) {
            if (el.type === 'file') continue;
            if (wanted.includes(norm(el.id)) || wanted.includes(norm(el.name))) return el;
        }
        return null;
    }

    function readField(key) {
        const el = findField(key);
        if (!el) return '';
        if (el.type === 'checkbox') return el.checked ? '1' : '0';
        if (el.type === 'radio') {
            const group = document.querySelectorAll(`input[type="radio"][name="${el.name}"]`);
            for (const r of group) if (r.checked) return mapYesNo(r.value);
            return '';
        }
        return mapYesNo(el.value);
    }

    function mapYesNo(v) {
        const s = String(v == null ? '' : v).trim().toLowerCase();
        if (['yes', 'true', 'y'].includes(s)) return '1';
        if (['no', 'false', 'n', 'none'].includes(s)) return '0';
        return String(v == null ? '' : v).trim();
    }

    function findXrayInput() {
        const files = Array.from(document.querySelectorAll('input[type="file"]'));
        return files.find((f) => /xray|x-ray|chest/i.test(f.id + ' ' + f.name)) || files[0] || null;
    }

    // ---------- helpers ----------
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
        '&': '&',
        '<': '<',
        '>': '>',
        '"': '"',
       "'": '&#39;'
    }[c]));

    function fallbackRecommendations(level) {
        const r = {
            Low: ['Maintain a healthy lifestyle with regular exercise', 'Avoid smoking and secondhand smoke', 'Get annual check-ups'],
            Moderate: ['Consult a pulmonologist for a check-up', 'Monitor your symptoms daily', 'Avoid smoke, dust and pollutants'],
            High: ['Consult a pulmonologist as soon as possible', 'Follow your prescribed treatment plan', 'Monitor oxygen levels and keep emergency contacts handy']
        };
        return r[level] || r.Low;
    }

    function getRecs(level) {
        try {
            if (typeof getRecommendations === 'function') return getRecommendations(level); // main.js
        } catch (e) { /* ignore */ }
        return fallbackRecommendations(level);
    }

    function showBusy(on, btn) {
        try {
            if (on && typeof showLoading === 'function') showLoading('Analyzing your health data...');
            if (!on && typeof hideLoading === 'function') hideLoading();
        } catch (e) { /* ignore */ }
        if (btn) {
            btn.disabled = on;
            if (on) {
                btn.dataset.label = btn.textContent;
                btn.textContent = 'Analyzing...';
            } else if (btn.dataset.label) {
                btn.textContent = btn.dataset.label;
            }
        }
    }

    function toast(msg, type) {
        if (typeof showToast === 'function') showToast(msg, type || 'info');
        else alert(msg);
    }

    // ---------- result container ----------
    function getResultBox(anchor) {
        let box = document.getElementById('predictionResult') ||
                  document.getElementById('xrayResult') ||
                  document.getElementById('results') ||
                  document.getElementById('result');
        if (!box) {
            box = document.createElement('div');
            box.id = 'predictionResult';
            const parent = (anchor && anchor.parentNode) || document.querySelector('main') || document.body;
            if (anchor && anchor.nextSibling) parent.insertBefore(box, anchor.nextSibling);
            else parent.appendChild(box);
        }
        box.style.display = 'block';
        return box;
    }

    const LEVEL_COLORS = { Low: '#16a34a', Moderate: '#d97706', High: '#dc2626' };
    const XRAY_COLORS = { Normal: '#16a34a', Bronchitis: '#d97706', emphysema: '#dc2626' };

    function renderResult(box, data, xrayFile) {
        const score = Number.isFinite(Number(data.risk_score)) ? Number(data.risk_score) : 0;
        const level = data.risk_level || (score >= 61 ? 'High' : score >= 31 ? 'Moderate' : 'Low');
        const color = LEVEL_COLORS[level] || '#2563eb';
        const recs = getRecs(level);

        let xrayHtml = '';
        if (data.xray) {
            const x = data.xray;
            const c = XRAY_COLORS[x.finding] || '#2563eb';
            xrayHtml = `
                <div style="margin-top:20px;padding-top:16px;border-top:1px solid #e5e7eb;">
                    <h4 style="margin:0 0 8px;font-size:16px;font-weight:700;">Chest X-ray Analysis</h4>
                    <p style="margin:4px 0;">Finding: <b style="color:${c}">${esc(x.finding)}</b>
                       ${x.confidence ? `<span style="color:#6b7280">(${esc(x.confidence)}% confidence)</span>` : ''}</p>
                    <canvas id="xrayCanvas" style="max-width:100%;border-radius:8px;margin-top:8px;display:${xrayFile ? 'block' : 'none'}"></canvas>
                    ${x.detections && x.detections.length > 1
                        ? `<p style="margin:8px 0 0;font-size:13px;color:#6b7280">All detections: ${x.detections.map((d) => `${esc(d.label)} ${(d.score * 100).toFixed(0)}%`).join(', ')}</p>` : ''}
                </div>`;
        } else if (data.xray_error) {
            xrayHtml = `<p style="margin-top:16px;color:#b45309;font-size:14px;">${esc(data.xray_error)}</p>`;
        }

        box.innerHTML = `
            <div style="background:#fff;border:1px solid #e5e7eb;border-radius:16px;padding:24px;margin-top:24px;box-shadow:0 4px 14px rgba(0,0,0,.06);">
                <div style="display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px;">
                    <h3 style="margin:0;font-size:20px;font-weight:700;">Your COPD Risk Result</h3>
                    <span style="font-weight:700;color:${color};font-size:18px;">${esc(level)} Risk</span>
                </div>
                <div style="margin-top:14px;height:12px;background:#f3f4f6;border-radius:999px;overflow:hidden;">
                    <div style="height:100%;width:${Math.max(2, Math.min(100, score))}%;background:${color};"></div>
                </div>
                <p style="margin:8px 0 0;color:#374151;">Risk score: <b>${esc(score)}%</b> · ${esc(data.result || '')}</p>
                <ul style="margin:14px 0 0;padding-left:20px;color:#374151;line-height:1.6;">
                    ${recs.map((r) => `<li>${esc(r)}</li>`).join('')}
                </ul>
                ${xrayHtml}
                <p style="margin:18px 0 0;font-size:12px;color:#6b7280;">
                    This is an assistive screening prototype, not a medical diagnosis. Please consult a qualified doctor.
                </p>
            </div>`;

        if (data.xray && xrayFile) drawBoxes(data.xray, xrayFile);
        box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function drawBoxes(xray, file) {
        const canvas = document.getElementById('xrayCanvas');
        if (!canvas) return;
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const [w0, h0] = xray.image_size && xray.image_size[0] ? xray.image_size : [img.naturalWidth, img.naturalHeight];
            const maxW = 520;
            const k = Math.min(1, maxW / w0);
            canvas.width = Math.round(w0 * k);
            canvas.height = Math.round(h0 * k);
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            ctx.lineWidth = 3;
            ctx.font = 'bold 14px sans-serif';
            (xray.detections || []).forEach((d) => {
                if (!Array.isArray(d.box) || d.box.length < 4) return;
                const [x1, y1, x2, y2] = d.box.map((v) => v * k);
                const c = XRAY_COLORS[d.label] || '#2563eb';
                ctx.strokeStyle = c;
                ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
                const text = `${d.label} ${((d.score || 0) * 100).toFixed(0)}%`;
                const tw = ctx.measureText(text).width + 8;
                ctx.fillStyle = c;
                ctx.fillRect(x1, Math.max(0, y1 - 20), tw, 20);
                ctx.fillStyle = '#fff';
                ctx.fillText(text, x1 + 4, Math.max(14, y1 - 5));
            });
            URL.revokeObjectURL(url);
        };
        img.src = url;
    }

    // ---------- persistence (dashboard.js yehi keys padhta hai) ----------
    function savePrediction(data) {
        const score = Number.isFinite(Number(data.risk_score)) ? Number(data.risk_score) : 0;
        const level = data.risk_level || (score >= 61 ? 'High' : score >= 31 ? 'Moderate' : 'Low');
        const record = {
            success: true,
            riskScore: score,
            riskLevel: level,
            recommendations: getRecs(level),
            xrayFinding: data.xray ? data.xray.finding : null,
            timestamp: new Date().toISOString()
        };
        try {
            let user = null;
            if (typeof getCurrentUser === 'function') user = getCurrentUser();
            const key = user && user.uid ? `lastPrediction_${user.uid}` : 'lastPrediction';
            localStorage.setItem(key, JSON.stringify(record));
            if (typeof savePredictionHistory === 'function') savePredictionHistory(record);
        } catch (e) {
            console.warn('Could not save prediction locally:', e);
        }
    }

    function normalizeHfPayload(hfRaw) {
        const hf = Array.isArray(hfRaw) ? hfRaw[0] : hfRaw;
        if (!hf || typeof hf !== 'object') {
            return { finding: 'No finding', confidence: 0, detections: [], image_size: null };
        }
        return {
            finding: hf.finding ?? 'No finding',
            confidence: hf.confidence ?? 0,
            detections: Array.isArray(hf.detections) ? hf.detections : [],
            image_size: hf.image_size ?? null
        };
    }

    // ---------- submit ----------
    async function submitPrediction(evt, form, btn) {
        if (evt && evt.preventDefault) evt.preventDefault();

        const fd = new FormData();
        const keys = ['age', 'mmrc', 'packYears', 'exacerbations', 'occupationalExposure', 'oxygen',
                      'fev1Fvc', 'fev1', 'eosinophil', 'dlco', 'aat'];
        keys.forEach((k) => fd.append(k, readField(k)));

        // BMI: seedha field ya height (cm) + weight (kg) se
        let bmi = readField('bmi');
        if (!bmi) {
            const h = parseFloat(readField('height'));
            const w = parseFloat(readField('weight'));
            if (h > 0 && w > 0) bmi = (w / Math.pow(h / 100, 2)).toFixed(1);
        }
        fd.append('bmi', bmi);

        if (!fd.get('age') || !fd.get('bmi') || !fd.get('mmrc')) {
            toast('Please fill Age, Height/Weight (BMI) and Breathlessness (mMRC).', 'error');
            return;
        }

        const fileInput = findXrayInput();
        const xrayFile = fileInput && fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
        if (xrayFile) {
            if (xrayFile.size > 10 * 1024 * 1024) {
                toast('X-ray image must be under 10 MB.', 'error');
                return;
            }
            fd.append('xray', xrayFile);
        }

        const box = getResultBox(form);
        if (xrayFile) {
            box.innerHTML = '<p style="margin-top:20px;color:#6b7280;">Analyzing X-ray... pehli baar 1 minute tak lag sakta hai.</p>';
        }

        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
        showBusy(true, btn);

        try {
            let data;

            if (xrayFile && typeof window.predictCOPD === 'function') {
                const hfRaw = await window.predictCOPD(xrayFile);
                const xray = normalizeHfPayload(hfRaw);

                // Optional: backend se tabular risk score le lo (na mile to fallback)
                let backendData = {};
                try {
                    const res = await fetch(`${API_BASE}/predict`, {
                        method: 'POST',
                        body: fd,
                        signal: ctrl.signal
                    });
                    if (res.ok) backendData = await res.json().catch(() => ({}));
                } catch (_) {
                    // backend offline ho to bhi X-ray result dikhao
                }

                const fallbackScore = xray.finding && xray.finding !== 'Normal' && xray.finding !== 'No finding'
                    ? Number(xray.confidence) || 65
                    : 15;

                data = {
                    ...backendData,
                    risk_score: Number.isFinite(Number(backendData.risk_score)) ? Number(backendData.risk_score) : fallbackScore,
                    risk_level: backendData.risk_level || (fallbackScore >= 61 ? 'High' : fallbackScore >= 31 ? 'Moderate' : 'Low'),
                    result: backendData.result || `X-ray finding: ${xray.finding}`,
                    xray
                };
            } else {
                const res = await fetch(`${API_BASE}/predict`, {
                    method: 'POST',
                    body: fd,
                    signal: ctrl.signal
                });
                data = await res.json().catch(() => ({}));
                if (!res.ok || data.error) throw new Error(data.error || 'Server error');
            }

            savePrediction(data);
            renderResult(box, data, xrayFile);
        } catch (err) {
            box.innerHTML = '';
            toast(err.name === 'AbortError' ? 'Request timed out. Please try again.' : (err.message || 'Prediction failed'), 'error');
            console.error('Prediction error:', err);
        } finally {
            clearTimeout(timer);
            showBusy(false, btn);
        }
    }

    // ---------- init ----------
    document.addEventListener('DOMContentLoaded', () => {
        const ageEl = findField('age');
        const form = (ageEl && ageEl.closest('form')) || document.querySelector('form');

        if (form) {
            const btn = form.querySelector('button[type="submit"], input[type="submit"], button:not([type])');
            form.addEventListener('submit', (e) => submitPrediction(e, form, btn));
            return;
        }

        // form tag na ho toh predict/analyze button par bind karo
        const btn = Array.from(document.querySelectorAll('button')).find((b) =>
            /predict|analy[sz]e|check|submit/i.test(b.id + ' ' + b.textContent));
        if (btn) btn.addEventListener('click', (e) => submitPrediction(e, btn.parentNode, btn));
        else console.warn('prediction.js: koi form ya predict button nahi mila.');
    });

    window.submitPrediction = submitPrediction;
})();
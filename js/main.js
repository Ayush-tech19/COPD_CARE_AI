/**
 * COPD Care AI - Main JavaScript File
 * Technovation 2026 Project
 * Contains all core functionality, utilities, and global functions
 */

// ==================== GLOBAL CONFIGURATION ====================

const CONFIG = {
    APP_NAME: 'COPD Care AI',
    VERSION: '2.0.0',
    API_BASE_URL: 'https://api.copdcareai.com/v1',
    WHATSAPP_NUMBER: '+14155238886', // Twilio Sandbox number
    EMERGENCY_NUMBER: '108',
    DEFAULT_LOCATION: {
        city: 'Kota',
        state: 'Rajasthan',
        lat: 25.1765,
        lng: 75.8451
    },
    RISK_LEVELS: {
        LOW: { min: 0, max: 30, color: '#10b981', label: 'Low Risk' },
        MEDIUM: { min: 31, max: 60, color: '#f59e0b', label: 'Moderate Risk' },
        HIGH: { min: 61, max: 100, color: '#ef4444', label: 'High Risk' }
    },
    SYMPTOMS: [
        'Chronic Cough',
        'Excessive Phlegm',
        'Wheezing',
        'Shortness of Breath',
        'Chest Tightness',
        'Fatigue',
        'Frequent Respiratory Infections',
        'Bluish Lips or Fingernails'
    ]
};

// ==================== UTILITY FUNCTIONS ====================

function formatDate(date = new Date(), format = 'full') {
    const options = {
        full: { year: 'numeric', month: 'long', day: 'numeric' },
        short: { year: 'numeric', month: 'short', day: 'numeric' },
        time: { hour: '2-digit', minute: '2-digit' },
        datetime: { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }
    };

    return date.toLocaleDateString('en-US', options[format] || options.full);
}

function showToast(message, type = 'info', duration = 3000) {
    const existingToast = document.querySelector('.toast-notification');
    if (existingToast) {
        existingToast.remove();
    }

    const toast = document.createElement('div');
    toast.className = `toast-notification fixed bottom-4 right-4 px-6 py-4 rounded-lg shadow-xl text-white z-50 animate-slide-in ${getToastColor(type)}`;
    toast.innerHTML = `
        <div class="flex items-center space-x-3">
            <i class="fas ${getToastIcon(type)} text-xl"></i>
            <span>${message}</span>
        </div>
    `;

    document.body.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('animate-fade-out');
        setTimeout(() => toast.remove(), 300);
    }, duration);
}

function getToastColor(type) {
    const colors = {
        success: 'bg-green-600',
        error: 'bg-red-600',
        warning: 'bg-yellow-600',
        info: 'bg-blue-600'
    };
    return colors[type] || colors.info;
}

function getToastIcon(type) {
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        warning: 'fa-exclamation-triangle',
        info: 'fa-info-circle'
    };
    return icons[type] || icons.info;
}

function showLoading(message = 'Loading...') {
    const loader = document.createElement('div');
    loader.className = 'loading-overlay fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50';
    loader.id = 'globalLoader';
    loader.innerHTML = `
        <div class="bg-white rounded-xl p-8 text-center">
            <div class="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p class="text-gray-700">${message}</p>
        </div>
    `;
    document.body.appendChild(loader);
}

function hideLoading() {
    const loader = document.getElementById('globalLoader');
    if (loader) {
        loader.remove();
    }
}

function debounce(func, wait = 300) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

function validateEmail(email) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
}

function validatePhone(phone) {
    const re = /^[6-9]\d{9}$/;
    return re.test(phone.replace(/[^0-9]/g, ''));
}

function formatPhone(phone) {
    const cleaned = phone.replace(/[^0-9]/g, '');
    if (cleaned.length === 10) {
        return `+91 ${cleaned.slice(0, 5)} ${cleaned.slice(5)}`;
    }
    return phone;
}

function calculateBMI(weight, height) {
    const heightInMeters = height / 100;
    return (weight / (heightInMeters * heightInMeters)).toFixed(1);
}

function getBMICategory(bmi) {
    if (bmi < 18.5) return 'Underweight';
    if (bmi < 25) return 'Normal weight';
    if (bmi < 30) return 'Overweight';
    return 'Obese';
}

// ==================== LOCAL STORAGE MANAGEMENT ====================

function saveToStorage(key, data) {
    try {
        localStorage.setItem(key, JSON.stringify(data));
        return true;
    } catch (error) {
        console.error('Error saving to localStorage:', error);
        return false;
    }
}

function getFromStorage(key) {
    try {
        const data = localStorage.getItem(key);
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.error('Error reading from localStorage:', error);
        return null;
    }
}

function removeFromStorage(key) {
    try {
        localStorage.removeItem(key);
        return true;
    } catch (error) {
        console.error('Error removing from localStorage:', error);
        return false;
    }
}

function clearAppData() {
    const keysToKeep = ['user', 'firebaseLoggedIn'];
    const allKeys = Object.keys(localStorage);

    allKeys.forEach(key => {
        if (!keysToKeep.includes(key)) {
            localStorage.removeItem(key);
        }
    });

    showToast('App data cleared successfully', 'success');
}

// ==================== USER MANAGEMENT ====================

function getCurrentUser() {
    return getFromStorage('user');
}

function isLoggedIn() {
    const user = getCurrentUser();
    return Boolean((user && user.isLoggedIn) || localStorage.getItem('firebaseLoggedIn') === 'true');
}

function requireAuth() {
    if (localStorage.getItem('firebaseLoggedIn') === 'true') {
        return true;
    }
    if (!isLoggedIn()) {
        window.location.href = '/pages/login.html';
        return false;
    }
    return true;
}

function logout() {
    localStorage.removeItem('user');
    localStorage.removeItem('firebaseLoggedIn');
    localStorage.removeItem('pendingProfile');
    showToast('Logged out successfully', 'success');
    setTimeout(() => {
        window.location.href = '/index.html';
    }, 1000);
}

function updateUserProfile(userData) {
    const currentUser = getCurrentUser();
    if (currentUser) {
        const updatedUser = { ...currentUser, ...userData };
        saveToStorage('user', updatedUser);
        showToast('Profile updated successfully', 'success');
        return true;
    }
    return false;
}

// ==================== API SIMULATION / MOCK DATA ====================

async function predictCOPD(formData) {
    showLoading('Analyzing your health data...');

    return new Promise((resolve) => {
        setTimeout(() => {
            hideLoading();

            let riskScore = 0;

            if (formData.age > 60) riskScore += 25;
            else if (formData.age > 50) riskScore += 20;
            else if (formData.age > 40) riskScore += 15;

            if (formData.smokingStatus === 'current') riskScore += 30;
            else if (formData.smokingStatus === 'former') riskScore += 15;

            if (formData.symptoms) {
                riskScore += formData.symptoms.length * 5;
            }

            if (formData.oxygen < 90) riskScore += 25;
            else if (formData.oxygen < 95) riskScore += 15;

            riskScore = Math.min(riskScore, 100);

            let riskLevel = 'Low';
            if (riskScore > 60) riskLevel = 'High';
            else if (riskScore > 30) riskLevel = 'Moderate';

            const result = {
                success: true,
                riskScore,
                riskLevel,
                recommendations: getRecommendations(riskLevel),
                timestamp: new Date().toISOString()
            };

            savePredictionHistory(result);
            resolve(result);
        }, 2000);
    });
}

function getRecommendations(riskLevel) {
    const recommendations = {
        Low: [
            'Maintain a healthy lifestyle with regular exercise',
            'Maintain good indoor air quality and stay hydrated',
            'Avoid smoking and secondhand smoke',
            'Get annual check-ups',
            'Practice breathing exercises daily'
        ],
        Moderate: [
            'Consult a pulmonologist for a check-up',
            'Monitor your symptoms daily',
            'Avoid exposure to smoke, dust, and pollutants',
            'Take prescribed medications regularly',
            'Practice pursed-lip breathing'
        ],
        High: [
            'IMMEDIATE CONSULTATION WITH PULMONOLOGIST REQUIRED',
            'Follow prescribed treatment plan strictly',
            'Use oxygen therapy if prescribed',
            'Avoid all respiratory irritants',
            'Keep emergency contact handy',
            'Monitor oxygen levels regularly',
            'Consider pulmonary rehabilitation'
        ]
    };

    return recommendations[riskLevel] || recommendations.Low;
}

function savePredictionHistory(prediction) {
    const user = getCurrentUser();
    if (user) {
        const key = user.uid ? `predictions_${user.uid}` : `predictions_${user.email}`;
        const history = getFromStorage(key) || [];
        history.unshift(prediction);
        saveToStorage(key, history.slice(0, 10));
    }
}

function getPredictionHistory() {
    const user = getCurrentUser();
    if (user) {
        const key = user.uid ? `predictions_${user.uid}` : `predictions_${user.email}`;
        return getFromStorage(key) || [];
    }
    return [];
}

// ==================== WHATSAPP INTEGRATION ====================

function openWhatsApp(message = 'Hello, I need help with COPD management') {
    const phoneNumber = CONFIG.WHATSAPP_NUMBER;
    const encodedMessage = encodeURIComponent(message);
    const url = `https://wa.me/${phoneNumber}?text=${encodedMessage}`;
    window.open(url, '_blank');
}

function shareHealthReport(report) {
    const message = `*My COPD Health Report*\n\n` +
        `*Risk Level:* ${report.riskLevel} (${report.riskScore}%)\n` +
        `*Date:* ${formatDate(new Date(report.timestamp), 'full')}\n` +
        `*Recommendations:*\n${report.recommendations.map(r => `• ${r}`).join('\n')}\n\n` +
        `Sent from COPD Care AI`;

    openWhatsApp(message);
}

// ==================== DOCTOR SEARCH ====================

async function searchDoctors(location, radius = 10) {
    showLoading('Searching for doctors...');

    return new Promise((resolve) => {
        setTimeout(() => {
            hideLoading();

            const doctors = [
                {
                    id: 1,
                    name: 'Dr. Rakesh Gupta',
                    rating: 4.8,
                    reviews: 150,
                    qualification: 'MD, FCCP',
                    specialty: 'Senior Pulmonologist',
                    hospital: 'Apex Lung Centre',
                    area: 'Talwandi, Kota',
                    experience: 18,
                    timing: 'Mon-Sat, 10:00 AM - 7:00 PM',
                    fee: 800,
                    available: true,
                    distance: '1.2 km'
                },
                {
                    id: 2,
                    name: 'Dr. Suman Verma',
                    rating: 4.7,
                    reviews: 88,
                    qualification: 'DNB',
                    specialty: 'Chest Physician',
                    hospital: 'Maitri Hospital',
                    area: 'Vigan Nagar, Kota',
                    experience: 10,
                    timing: 'Mon-Sat, 11:00 AM - 5:00 PM',
                    fee: 600,
                    available: true,
                    distance: '2.5 km'
                },
                {
                    id: 3,
                    name: 'Dr. Amit Jain',
                    rating: 4.5,
                    reviews: 65,
                    qualification: 'MD',
                    specialty: 'Pulmonologist',
                    hospital: 'Kota Heart & Lung Institute',
                    area: 'Civil Lines, Kota',
                    experience: 8,
                    timing: 'Mon-Fri, 8:00 AM - 2:00 PM',
                    fee: 500,
                    available: false,
                    distance: '3.1 km'
                },
                {
                    id: 4,
                    name: 'Dr. Priya Sharma',
                    rating: 4.9,
                    reviews: 200,
                    qualification: 'MD, FCCP',
                    specialty: 'Respiratory Specialist',
                    hospital: 'Shree Hospital',
                    area: 'Kunadi, Kota',
                    experience: 15,
                    timing: 'Mon-Sat, 9:00 AM - 6:00 PM',
                    fee: 900,
                    available: true,
                    distance: '4.0 km'
                },
                {
                    id: 5,
                    name: 'Dr. Vikas Mehta',
                    rating: 4.6,
                    reviews: 120,
                    qualification: 'DM',
                    specialty: 'Critical Care',
                    hospital: 'MBS Hospital',
                    area: 'Nayapura, Kota',
                    experience: 12,
                    timing: 'Mon-Sat, 10:00 AM - 8:00 PM',
                    fee: 700,
                    available: true,
                    distance: '2.8 km'
                }
            ];

            resolve({
                success: true,
                count: doctors.length,
                doctors: doctors.filter(d => parseFloat(d.distance) <= radius)
            });
        }, 1500);
    });
}

function bookAppointment(doctorId, appointmentData) {
    showLoading('Booking appointment...');

    return new Promise((resolve) => {
        setTimeout(() => {
            hideLoading();

            const success = Math.random() > 0.2;

            if (success) {
                const bookingId = 'APT' + Date.now();
                showToast('Appointment booked successfully!', 'success');

                const user = getCurrentUser();
                if (user) {
                    const key = user.uid ? `appointments_${user.uid}` : `appointments_${user.email}`;
                    const appointments = getFromStorage(key) || [];
                    appointments.unshift({
                        id: bookingId,
                        doctorId,
                        ...appointmentData,
                        timestamp: new Date().toISOString()
                    });
                    saveToStorage(key, appointments.slice(0, 20));
                }

                resolve({
                    success: true,
                    bookingId,
                    message: 'Appointment confirmed'
                });
            } else {
                showToast('Booking failed. Please try again.', 'error');
                resolve({
                    success: false,
                    message: 'Booking failed'
                });
            }
        }, 2000);
    });
}

// ==================== WEATHER & LOCATION ====================

function getCurrentLocation() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error('Geolocation not supported'));
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {
                resolve({
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                });
            },
            (error) => {
                reject(error);
            },
            {
                enableHighAccuracy: true,
                timeout: 5000,
                maximumAge: 0
            }
        );
    });
}

async function getWeatherData(lat, lng) {
    const weatherConditions = ['Sunny', 'Cloudy', 'Partly Cloudy', 'Clear', 'Rainy'];
    const randomCondition = weatherConditions[Math.floor(Math.random() * weatherConditions.length)];
    const randomTemp = Math.floor(Math.random() * (35 - 20) + 20);

    return {
        temp: randomTemp,
        condition: randomCondition,
        humidity: Math.floor(Math.random() * (80 - 40) + 40),
        airQuality: Math.floor(Math.random() * (150 - 50) + 50),
        icon: getWeatherIcon(randomCondition)
    };
}

function getWeatherIcon(condition) {
    const icons = {
        'Sunny': 'fa-sun text-yellow-500',
        'Cloudy': 'fa-cloud text-gray-500',
        'Partly Cloudy': 'fa-cloud-sun text-gray-500',
        'Clear': 'fa-moon text-indigo-500',
        'Rainy': 'fa-cloud-rain text-blue-500'
    };
    return icons[condition] || 'fa-cloud-sun';
}

// ==================== BREATHING EXERCISES ====================

const breathingExercises = [
    {
        id: 1,
        name: 'Pursed Lip Breathing',
        duration: '5 minutes',
        description: 'Breathe in slowly through your nose, then breathe out slowly through pursed lips.',
        benefits: 'Helps slow breathing pace, keeps airways open longer',
        steps: [
            'Relax your neck and shoulder muscles',
            'Breathe in slowly through your nose for 2 counts',
            'Purse your lips as if whistling',
            'Breathe out slowly through pursed lips for 4 counts',
            'Repeat for 5-10 minutes'
        ],
        videoUrl: '/assets/videos/pursed-lip.mp4',
        icon: 'fa-lungs'
    },
    {
        id: 2,
        name: 'Diaphragmatic Breathing',
        duration: '5-10 minutes',
        description: 'Breathe deeply using your diaphragm to strengthen this muscle.',
        benefits: 'Strengthens diaphragm, decreases breathing effort',
        steps: [
            'Lie on your back with knees bent',
            'Place one hand on your chest, one on your belly',
            'Breathe in slowly through your nose, feeling belly rise',
            'Tighten stomach muscles, let them fall inward as you exhale',
            'Practice for 5-10 minutes, 3-4 times daily'
        ],
        videoUrl: '/assets/videos/diaphragmatic.mp4',
        icon: 'fa-lungs'
    },
    {
        id: 3,
        name: 'Deep Breathing',
        duration: '5 minutes',
        description: 'Simple deep breathing to increase oxygen flow.',
        benefits: 'Increases oxygen levels, reduces stress',
        steps: [
            'Sit comfortably with straight back',
            'Breathe in deeply through your nose for 4 seconds',
            'Hold breath for 2 seconds',
            'Exhale slowly through your mouth for 6 seconds',
            'Repeat 10 times'
        ],
        videoUrl: '/assets/videos/deep-breathing.mp4',
        icon: 'fa-lungs'
    },
    {
        id: 4,
        name: 'Coordinated Breathing',
        duration: '5 minutes',
        description: 'Coordinate breathing with activities that require effort.',
        benefits: 'Prevents breathlessness during activities',
        steps: [
            'Breathe in before starting an activity',
            'Breathe out during the hardest part of activity',
            'Practice during walking or climbing stairs',
            'Use pursed lips when exhaling'
        ],
        videoUrl: '/assets/videos/coordinated.mp4',
        icon: 'fa-person-walking'
    }
];

function getBreathingExercises() {
    return breathingExercises;
}

function getExerciseById(id) {
    return breathingExercises.find(ex => ex.id === id);
}

// ==================== ANALYTICS & TRACKING ====================

function trackActivity(action, data = {}) {
    const user = getCurrentUser();
    if (user) {
        const key = user.uid ? `activities_${user.uid}` : `activities_${user.email}`;
        const activities = getFromStorage(key) || [];
        activities.unshift({
            action,
            data,
            timestamp: new Date().toISOString()
        });
        saveToStorage(key, activities.slice(0, 50));
    }
}

function getActivityHistory() {
    const user = getCurrentUser();
    if (user) {
        const key = user.uid ? `activities_${user.uid}` : `activities_${user.email}`;
        return getFromStorage(key) || [];
    }
    return [];
}

function calculateHealthScore(healthData) {
    let score = 70;

    if (healthData.riskLevel === 'Low') score += 20;
    else if (healthData.riskLevel === 'Moderate') score -= 10;
    else if (healthData.riskLevel === 'High') score -= 30;

    if (healthData.exerciseFrequency === 'daily') score += 10;
    else if (healthData.exerciseFrequency === 'weekly') score += 5;

    return Math.max(0, Math.min(100, score));
}

// ==================== INITIALIZATION ====================

document.addEventListener('DOMContentLoaded', function() {
    addGlobalStyles();

    const protectedPages = [
        'dashboard.html',
        'prediction.html',
        'doctor-search.html',
        'whatsapp-agent.html',
        'settings.html'
    ];

    const currentPage = window.location.pathname.split('/').pop();
    if (protectedPages.includes(currentPage)) {
        requireAuth();
    }

    updateSidebarUser();

    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function(e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                target.scrollIntoView({ behavior: 'smooth' });
            }
        });
    });

    highlightCurrentNav();
});

function addGlobalStyles() {
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideIn {
            from { transform: translateX(100%); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
        }
        @keyframes fadeOut {
            from { opacity: 1; }
            to { opacity: 0; }
        }
        .animate-slide-in { animation: slideIn 0.3s ease-out; }
        .animate-fade-out { animation: fadeOut 0.3s ease-out; }
        .toast-notification { z-index: 9999; min-width: 300px; box-shadow: 0 10px 30px rgba(0,0,0,0.2); }
        .loading-overlay { z-index: 10000; }
        .gradient-text {
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }
        .hover-scale { transition: transform 0.3s ease; }
        .hover-scale:hover { transform: scale(1.05); }
        .card-hover { transition: all 0.3s ease; }
        .card-hover:hover { transform: translateY(-5px); box-shadow: 0 10px 30px rgba(0,0,0,0.15); }
    `;
    document.head.appendChild(style);
}

function updateSidebarUser() {
    const user = getCurrentUser();
    if (!user) return;

    const first = (user.firstName || user.name || (user.email ? user.email.split('@')[0] : 'User')).trim();
    const last = (user.lastName || '').trim();
    const fullName = `${first} ${last}`.trim();
    const initials = (first.charAt(0) + (last ? last.charAt(0) : '')).toUpperCase() || 'U';

    document.querySelectorAll('#userName, .user-name').forEach(el => {
        el.textContent = fullName;
    });
    document.querySelectorAll('#userInitials, .user-initials').forEach(el => {
        el.textContent = initials;
    });
}

function highlightCurrentNav() {
    const currentPage = window.location.pathname.split('/').pop();
    const navLinks = document.querySelectorAll('.sidebar-item, nav a');

    navLinks.forEach(link => {
        const href = link.getAttribute('href');
        if (href && href.includes(currentPage)) {
            link.classList.add('active');
        }
    });
}

// ==================== EXPORT FUNCTIONS ====================

window.COPDApp = {
    formatDate,
    showToast,
    showLoading,
    hideLoading,
    debounce,
    getCurrentUser,
    isLoggedIn,
    requireAuth,
    logout,
    updateUserProfile,
    saveToStorage,
    getFromStorage,
    removeFromStorage,
    clearAppData,
    predictCOPD,
    getPredictionHistory,
    openWhatsApp,
    shareHealthReport,
    searchDoctors,
    bookAppointment,
    getCurrentLocation,
    getWeatherData,
    getBreathingExercises,
    getExerciseById,
    trackActivity,
    getActivityHistory,
    calculateHealthScore,
    validateEmail,
    validatePhone,
    formatPhone,
    calculateBMI,
    getBMICategory,
    CONFIG
};

window.formatDate = formatDate;
window.showToast = showToast;
window.showLoading = showLoading;
window.hideLoading = hideLoading;
window.isLoggedIn = isLoggedIn;
window.logout = logout;
window.openWhatsApp = openWhatsApp;
window.getCurrentLocation = getCurrentLocation;
window.validateEmail = validateEmail;
window.calculateBMI = calculateBMI;
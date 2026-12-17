/**
 * COPD Care AI - Dashboard JavaScript File
 * Technovation 2026 Project
 * Handles all dashboard-specific functionality (Diet-free, Per-User Data)
 */

// ==================== DASHBOARD CONFIGURATION ====================

const DASHBOARD_CONFIG = {
    REFRESH_INTERVAL: 300000, // 5 minutes
    MAX_RECENT_ACTIVITIES: 10,
    CHART_COLORS: {
        primary: '#3b82f6',
        success: '#10b981',
        warning: '#f59e0b',
        danger: '#ef4444',
        info: '#8b5cf6'
    },
    HEALTH_TIPS: [
        "Stay hydrated! Proper hydration helps thin mucus and makes breathing easier. Aim for 8-10 glasses of water daily.",
        "Practice pursed-lip breathing when you feel short of breath. Inhale through nose, exhale slowly through pursed lips.",
        "Avoid smoking and secondhand smoke. It's the most important step to prevent COPD progression.",
        "Keep windows closed on high-AQI days and wear a mask in dusty or smoky environments.",
        "Get your annual flu shot and pneumonia vaccine to prevent respiratory infections.",
        "Exercise regularly but listen to your body. Start slow and gradually increase intensity.",
        "Keep your home clean and dust-free. Use air purifiers if needed.",
        "Monitor your oxygen levels if prescribed. Contact a doctor if SpO2 drops below 92%.",
        "Join a pulmonary rehabilitation program for supervised exercise and education.",
        "Take medications and inhalers exactly as prescribed. Don't skip doses even if you feel well.",
        "Use a humidifier in dry environments to keep airways moist.",
        "Practice deep breathing exercises daily to strengthen your lungs.",
        "Avoid extreme temperatures and air pollution when possible.",
        "Keep emergency numbers handy and inform family members about your condition.",
        "Track your symptoms daily to identify triggers and patterns."
    ],
    BREATHING_EXERCISES: {
        1: {
            id: 1,
            name: 'Pursed Lip Breathing',
            duration: 300,
            description: 'This exercise helps slow your breathing pace and keeps airways open longer.',
            steps: [
                'Relax your neck and shoulder muscles',
                'Breathe in slowly through your nose for 2 counts',
                'Purse your lips as if whistling',
                'Breathe out slowly through pursed lips for 4 counts',
                'Repeat for 5-10 minutes'
            ],
            benefits: ['Slows breathing pace', 'Keeps airways open longer', 'Reduces shortness of breath'],
            icon: 'fa-lungs',
            color: 'blue'
        },
        2: {
            id: 2,
            name: 'Diaphragmatic Breathing',
            duration: 300,
            description: 'This exercise strengthens your diaphragm and decreases breathing effort.',
            steps: [
                'Lie on your back with knees bent',
                'Place one hand on your chest, one on your belly',
                'Breathe in slowly through your nose, feeling belly rise',
                'Tighten stomach muscles as you exhale',
                'Practice for 5-10 minutes, 3-4 times daily'
            ],
            benefits: ['Strengthens diaphragm', 'Decreases breathing effort', 'Improves oxygen flow'],
            icon: 'fa-lungs',
            color: 'green'
        },
        3: {
            id: 3,
            name: 'Deep Breathing',
            duration: 300,
            description: 'Simple deep breathing to increase oxygen flow and reduce stress.',
            steps: [
                'Sit comfortably with straight back',
                'Breathe in deeply through your nose for 4 seconds',
                'Hold breath for 2 seconds',
                'Exhale slowly through your mouth for 6 seconds',
                'Repeat 10 times'
            ],
            benefits: ['Increases oxygen levels', 'Reduces stress', 'Calms nervous system'],
            icon: 'fa-lungs',
            color: 'purple'
        },
        4: {
            id: 4,
            name: 'Coordinated Breathing',
            duration: 300,
            description: 'Coordinate breathing with activities that require effort.',
            steps: [
                'Breathe in before starting an activity',
                'Breathe out during the hardest part of activity',
                'Practice during walking or climbing stairs',
                'Use pursed lips when exhaling'
            ],
            benefits: ['Prevents breathlessness during activities', 'Improves exercise tolerance'],
            icon: 'fa-person-walking',
            color: 'orange'
        }
    }
};

// ==================== STATE MANAGEMENT ====================

let dashboardState = {
    user: null,
    currentRisk: null,
    waterIntake: 0,
    waterTarget: 8,
    healthTipIndex: 0,
    notifications: [],
    recentActivities: [],
    weather: {
        location: 'Kota, Rajasthan',
        temp: 25,
        condition: 'Sunny',
        humidity: 60,
        airQuality: 85
    },
    charts: {},
    timers: {}
};

// ==================== INITIALIZATION ====================

async function initDashboard() {
    if (!window.COPDApp || !window.COPDApp.isLoggedIn()) {
        window.location.href = 'login.html';
        return;
    }

    dashboardState.user = window.COPDApp.getCurrentUser();
    updateUserInfo();
    updateCurrentDate();
    await loadDashboardData();
    await loadWeatherData();
    loadLocalDoctors();
    loadNotifications();
    loadRecentActivities();
    initCharts();
    setupAutoRefresh();

    if (window.COPDApp && window.COPDApp.trackActivity) {
        window.COPDApp.trackActivity('dashboard_view', { timestamp: new Date().toISOString() });
    }
}

// ==================== USER INFO FUNCTIONS ====================

function updateUserInfo() {
    if (!dashboardState.user) return;
    const user = dashboardState.user;

    const safeFirst = (user.firstName || (user.email ? user.email.split('@')[0] : 'User')).trim();
    const safeLast = (user.lastName || '').trim();
    const fullName = `${safeFirst} ${safeLast}`.trim();
    const initials = (safeFirst.charAt(0) + (safeLast ? safeLast.charAt(0) : '')).toUpperCase() || 'U';

    document.querySelectorAll('#userName, .user-name-display').forEach(el => {
        if (el) el.textContent = fullName;
    });

    document.querySelectorAll('#welcomeName').forEach(el => {
        if (el) el.textContent = safeFirst;
    });

    document.querySelectorAll('#userInitials, .user-initials').forEach(el => {
        if (el) el.textContent = initials;
    });

    if (user.city || user.state) {
        dashboardState.weather.location = [user.city, user.state].filter(Boolean).join(', ');
    }
}

function updateCurrentDate() {
    const dateElement = document.getElementById('currentDate');
    if (dateElement) {
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        dateElement.textContent = new Date().toLocaleDateString('en-US', options);
    }
}

// ==================== DASHBOARD DATA LOADING ====================

async function loadDashboardData() {
    loadPredictionData();
    loadHealthTip();
}

function loadPredictionData() {
    const user = dashboardState.user;
    const key = user && user.uid ? `lastPrediction_${user.uid}` : 'lastPrediction';
    const savedPrediction = localStorage.getItem(key);

    if (savedPrediction) {
        try {
            const prediction = JSON.parse(savedPrediction);
            updateRiskDisplay(prediction);

            if (prediction.riskLevel) {
                const riskLower = prediction.riskLevel.toLowerCase();
                if (riskLower.includes('low')) dashboardState.currentRisk = 'low';
                else if (riskLower.includes('moderate') || riskLower.includes('medium')) dashboardState.currentRisk = 'medium';
                else if (riskLower.includes('high')) dashboardState.currentRisk = 'high';
            }
            return prediction;
        } catch (error) {
            console.error('Error parsing prediction data:', error);
        }
    }

    updateRiskDisplay({
        riskLevel: 'No Check Yet',
        riskScore: null,
        recommendations: ['Complete a COPD risk assessment to see your personalized status here.'],
        timestamp: null
    });

    return null;
}

function updateRiskDisplay(prediction) {
    const hasScore = prediction.riskScore !== null && prediction.riskScore !== undefined;

    const recentRiskEl = document.getElementById('recentRisk');
    if (recentRiskEl) {
        recentRiskEl.textContent = hasScore ? `${prediction.riskLevel} (${prediction.riskScore}%)` : 'Not Assessed Yet';
    }

    const riskLevelEl = document.getElementById('riskLevel');
    if (riskLevelEl) {
        riskLevelEl.textContent = prediction.riskLevel;
    }

    const riskPercentageEl = document.getElementById('riskPercentage');
    if (riskPercentageEl) {
        riskPercentageEl.textContent = hasScore ? `${prediction.riskScore}% Risk Level` : 'Take your first risk check';
    }

    const recommendationEl = document.getElementById('recommendation');
    if (recommendationEl && prediction.recommendations && prediction.recommendations.length > 0) {
        recommendationEl.innerHTML = `
            <i class="fas fa-info-circle text-blue-600 mr-2"></i>
            ${prediction.recommendations[0]}
        `;
    }

    const predictionDateEl = document.getElementById('predictionDate');
    if (predictionDateEl) {
        predictionDateEl.textContent = prediction.timestamp
            ? new Date(prediction.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
            : 'No entry yet';
    }

    const lastUpdateEl = document.getElementById('lastUpdate');
    if (lastUpdateEl) {
        lastUpdateEl.textContent = prediction.timestamp
            ? `Last updated ${new Date(prediction.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
            : 'Not checked yet';
    }
}

// ==================== WATER TRACKING ====================

function addWater() {
    if (dashboardState.waterIntake < dashboardState.waterTarget) {
        dashboardState.waterIntake++;
        updateWaterDisplay();

        if (window.COPDApp && window.COPDApp.trackActivity) {
            window.COPDApp.trackActivity('water_added', {
                current: dashboardState.waterIntake,
                target: dashboardState.waterTarget
            });
        }
    } else if (window.COPDApp) {
        window.COPDApp.showToast('Daily water target reached! Great job!', 'success');
    }
}

function resetWater() {
    dashboardState.waterIntake = 0;
    updateWaterDisplay();
    if (window.COPDApp) {
        window.COPDApp.trackActivity('water_reset', {});
    }
}

function updateWaterDisplay() {
    const waterIntakeEl = document.getElementById('waterIntake');
    const waterProgressEl = document.getElementById('waterProgress');
    const currentWaterEl = document.getElementById('currentWater');
    const waterTargetEl = document.getElementById('waterTarget');

    if (waterIntakeEl) waterIntakeEl.textContent = dashboardState.waterIntake;
    if (currentWaterEl) currentWaterEl.textContent = dashboardState.waterIntake;
    if (waterTargetEl) waterTargetEl.textContent = dashboardState.waterTarget;

    if (waterProgressEl) {
        const percentage = (dashboardState.waterIntake / dashboardState.waterTarget) * 100;
        waterProgressEl.style.width = percentage + '%';
    }
}

// ==================== HEALTH TIPS ====================

function loadHealthTip() {
    const healthTipEl = document.getElementById('healthTip');
    if (healthTipEl) {
        healthTipEl.textContent = DASHBOARD_CONFIG.HEALTH_TIPS[dashboardState.healthTipIndex];
    }
}

function nextTip() {
    dashboardState.healthTipIndex = (dashboardState.healthTipIndex + 1) % DASHBOARD_CONFIG.HEALTH_TIPS.length;
    loadHealthTip();
    if (window.COPDApp) {
        window.COPDApp.trackActivity('health_tip_viewed', { tipIndex: dashboardState.healthTipIndex });
    }
}

// ==================== WEATHER FUNCTIONS ====================

async function loadWeatherData() {
    try {
        updateWeatherDisplay(dashboardState.weather);
    } catch (error) {
        console.error('Error loading weather:', error);
    }
}

function updateWeatherDisplay(weather) {
    const weatherWidget = document.getElementById('weatherWidget');
    const weatherLocation = document.getElementById('weatherLocation');
    const weatherInfo = document.getElementById('weatherInfo');

    if (weatherWidget) {
        weatherWidget.innerHTML = `
            <i class="fas ${getWeatherIcon(weather.condition)} text-2xl"></i>
            <div>
                <div class="text-sm">${weather.location}</div>
                <div class="font-semibold">${weather.temp}°C ${weather.condition}</div>
            </div>
        `;
    }

    if (weatherLocation) weatherLocation.textContent = weather.location;
    if (weatherInfo) {
        weatherInfo.innerHTML = `
            <i class="fas ${getWeatherIcon(weather.condition)} mr-1"></i>
            ${weather.temp}°C ${weather.condition}
        `;
    }
}

function getWeatherIcon(condition) {
    const icons = {
        'Sunny': 'fa-sun',
        'Clear': 'fa-moon',
        'Cloudy': 'fa-cloud',
        'Partly Cloudy': 'fa-cloud-sun',
        'Rainy': 'fa-cloud-rain',
        'Stormy': 'fa-cloud-bolt',
        'Snowy': 'fa-snowflake',
        'Windy': 'fa-wind'
    };
    return icons[condition] || 'fa-cloud-sun';
}

// ==================== DOCTORS FUNCTIONS ====================

function loadLocalDoctors() {
    const doctors = [
        { name: 'Dr. Rakesh Gupta', specialty: 'Senior Pulmonologist', hospital: 'Apex Lung Centre', area: 'Talwandi', available: true, rating: 4.8, distance: '1.2 km' },
        { name: 'Dr. Suman Verma', specialty: 'Chest Physician', hospital: 'Maitri Hospital', area: 'Vigan Nagar', available: true, rating: 4.7, distance: '2.5 km' },
        { name: 'Dr. Amit Jain', specialty: 'Pulmonologist', hospital: 'Kota Heart & Lung', area: 'Civil Lines', available: false, rating: 4.5, distance: '3.1 km' },
        { name: 'Dr. Priya Sharma', specialty: 'Respiratory Specialist', hospital: 'Shree Hospital', area: 'Kunadi', available: true, rating: 4.9, distance: '4.0 km' }
    ];

    const container = document.getElementById('doctorsList');
    if (!container) return;

    container.innerHTML = '';
    doctors.forEach(doctor => {
        container.appendChild(createDoctorElement(doctor));
    });

    const doctorCountEl = document.getElementById('doctorCount');
    if (doctorCountEl) doctorCountEl.textContent = doctors.length + ' doctors';

    const nearestDoctorEl = document.getElementById('nearestDoctor');
    if (nearestDoctorEl) nearestDoctorEl.textContent = 'Nearest: ' + doctors[0].name;
}

function createDoctorElement(doctor) {
    const div = document.createElement('div');
    div.className = 'flex items-center justify-between p-3 hover:bg-gray-50 rounded-lg cursor-pointer transition';
    div.onclick = () => window.location.href = 'doctor-search.html';

    div.innerHTML = `
        <div class="flex items-center space-x-3">
            <div class="w-10 h-10 bg-gradient-to-r from-blue-600 to-purple-600 rounded-full flex items-center justify-center text-white font-bold">
                <i class="fas fa-user-md"></i>
            </div>
            <div>
                <div class="font-semibold text-sm">${doctor.name}</div>
                <div class="text-xs text-gray-500">${doctor.specialty} • ${doctor.hospital}</div>
                <div class="flex items-center mt-1">
                    <span class="text-xs text-yellow-500 mr-2"><i class="fas fa-star"></i> ${doctor.rating}</span>
                    <span class="text-xs text-gray-400">${doctor.distance}</span>
                </div>
            </div>
        </div>
        ${doctor.available
            ? '<span class="bg-green-100 text-green-800 text-xs px-2 py-1 rounded-full">Available</span>'
            : '<span class="bg-gray-100 text-gray-600 text-xs px-2 py-1 rounded-full">Busy</span>'}
    `;

    return div;
}

// ==================== NOTIFICATIONS ====================

function loadNotifications() {
    dashboardState.notifications = [
        { id: 1, title: 'Medicine Reminder', message: 'Time to take your inhaler', time: '5 min ago', icon: 'fa-clock', color: 'blue', read: false },
        { id: 2, title: 'Appointment Reminder', message: 'Check your upcoming specialist consultation', time: '2 hours ago', icon: 'fa-calendar', color: 'purple', read: false },
        { id: 3, title: 'Breathing Exercise', message: "Don't forget your daily breathing exercises", time: '3 hours ago', icon: 'fa-lungs', color: 'blue', read: true },
        { id: 4, title: 'Health Tip', message: 'Stay hydrated! Drink 8 glasses of water today', time: '5 hours ago', icon: 'fa-droplet', color: 'blue', read: true }
    ];

    updateNotificationBadge();
}

function updateNotificationBadge() {
    const unreadCount = dashboardState.notifications.filter(n => !n.read).length;
    const badge = document.getElementById('notificationBadge');
    if (badge) {
        badge.textContent = unreadCount;
        badge.style.display = unreadCount > 0 ? 'flex' : 'none';
    }
}

function showNotifications() {
    const modal = document.getElementById('notificationModal');
    if (!modal) return;

    const notificationsList = document.getElementById('notificationsList');
    if (notificationsList) {
        notificationsList.innerHTML = '';
        dashboardState.notifications.forEach(notif => {
            notificationsList.appendChild(createNotificationElement(notif));
        });
    }

    modal.classList.remove('hidden');
}

function createNotificationElement(notification) {
    const div = document.createElement('div');
    div.className = `p-3 ${notification.read ? 'bg-gray-50' : 'bg-blue-50'} rounded-lg hover:bg-gray-100 transition cursor-pointer`;
    div.onclick = () => markNotificationRead(notification.id);

    div.innerHTML = `
        <div class="flex items-start space-x-3">
            <div class="w-8 h-8 bg-${notification.color}-100 rounded-full flex items-center justify-center flex-shrink-0">
                <i class="fas ${notification.icon} text-${notification.color}-600"></i>
            </div>
            <div class="flex-1">
                <div class="flex justify-between items-start">
                    <h4 class="font-semibold text-sm">${notification.title}</h4>
                    ${!notification.read ? '<span class="w-2 h-2 bg-blue-600 rounded-full"></span>' : ''}
                </div>
                <p class="text-xs text-gray-600 mt-1">${notification.message}</p>
                <p class="text-xs text-gray-400 mt-1">${notification.time}</p>
            </div>
        </div>
    `;

    return div;
}

function markNotificationRead(notificationId) {
    const notification = dashboardState.notifications.find(n => n.id === notificationId);
    if (notification) {
        notification.read = true;
        updateNotificationBadge();
        showNotifications();
    }
}

function markAllNotificationsRead() {
    dashboardState.notifications.forEach(n => n.read = true);
    updateNotificationBadge();
    showNotifications();
    if (window.COPDApp) {
        window.COPDApp.showToast('All notifications marked as read', 'success');
    }
}

function closeNotifications() {
    const modal = document.getElementById('notificationModal');
    if (modal) modal.classList.add('hidden');
}

// ==================== RECENT ACTIVITIES ====================

function loadRecentActivities() {
    const user = dashboardState.user;
    if (user && window.COPDApp && window.COPDApp.getFromStorage) {
        const key = user.uid ? `activities_${user.uid}` : `activities_${user.email}`;
        const activities = window.COPDApp.getFromStorage(key);
        if (activities && activities.length > 0) {
            dashboardState.recentActivities = activities.slice(0, DASHBOARD_CONFIG.MAX_RECENT_ACTIVITIES);
        } else {
            dashboardState.recentActivities = [
                { action: 'Logged in', timestamp: new Date(Date.now() - 5 * 60000).toISOString() },
                { action: 'Viewed prediction', timestamp: new Date(Date.now() - 30 * 60000).toISOString() },
                { action: 'Checked nearby doctors', timestamp: new Date(Date.now() - 2 * 60 * 60000).toISOString() }
            ];
        }
    }

    const activitiesContainer = document.getElementById('recentActivities');
    if (activitiesContainer) {
        displayRecentActivities();
    }
}

function displayRecentActivities() {
    const container = document.getElementById('recentActivities');
    if (!container) return;

    container.innerHTML = '';
    dashboardState.recentActivities.forEach(activity => {
        const date = new Date(activity.timestamp);
        const timeStr = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

        const div = document.createElement('div');
        div.className = 'flex items-center justify-between p-2 hover:bg-gray-50 rounded-lg';
        div.innerHTML = `
            <span class="text-sm text-gray-700">${activity.action}</span>
            <span class="text-xs text-gray-400">${timeStr}</span>
        `;
        container.appendChild(div);
    });
}

// ==================== CHARTS ====================

function initCharts() {
    if (typeof Chart === 'undefined') return;

    const riskCtx = document.getElementById('riskTrendChart');
    if (riskCtx) {
        dashboardState.charts.riskTrend = new Chart(riskCtx, {
            type: 'line',
            data: {
                labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
                datasets: [{
                    label: 'Risk Score',
                    data: [65, 68, 72, 70],
                    borderColor: DASHBOARD_CONFIG.CHART_COLORS.primary,
                    backgroundColor: DASHBOARD_CONFIG.CHART_COLORS.primary + '20',
                    tension: 0.4,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: true, max: 100 } }
            }
        });
    }

    const symptomCtx = document.getElementById('symptomChart');
    if (symptomCtx) {
        dashboardState.charts.symptom = new Chart(symptomCtx, {
            type: 'radar',
            data: {
                labels: ['Cough', 'Breathlessness', 'Wheezing', 'Fatigue', 'Chest Tightness'],
                datasets: [{
                    label: 'Symptom Severity',
                    data: [4, 3, 2, 4, 2],
                    backgroundColor: DASHBOARD_CONFIG.CHART_COLORS.warning + '40',
                    borderColor: DASHBOARD_CONFIG.CHART_COLORS.warning,
                    pointBackgroundColor: DASHBOARD_CONFIG.CHART_COLORS.warning
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: { r: { beginAtZero: true, max: 5 } }
            }
        });
    }
}

// ==================== AUTO-REFRESH ====================

function setupAutoRefresh() {
    if (dashboardState.timers.refresh) {
        clearInterval(dashboardState.timers.refresh);
    }
    dashboardState.timers.refresh = setInterval(() => {
        refreshDashboardData();
    }, DASHBOARD_CONFIG.REFRESH_INTERVAL);
}

async function refreshDashboardData() {
    await loadWeatherData();
    loadNotifications();
    if (window.COPDApp) {
        window.COPDApp.showToast('Dashboard updated', 'info');
    }
}

// ==================== EXERCISE FUNCTIONS ====================

function startExercise(exerciseId) {
    const exercise = DASHBOARD_CONFIG.BREATHING_EXERCISES[exerciseId];
    if (!exercise) return;

    const modal = document.getElementById('exerciseModal');
    if (!modal) return;

    const titleEl = document.getElementById('exerciseTitle');
    if (titleEl) titleEl.textContent = exercise.name;

    const contentEl = document.getElementById('exerciseContent');
    if (contentEl) {
        contentEl.innerHTML = `
            <p class="text-gray-700 mb-4">${exercise.description}</p>
            <h4 class="font-semibold mb-2 text-sm">Steps:</h4>
            <ol class="list-decimal list-inside space-y-2 text-sm text-gray-600 mb-4">
                ${exercise.steps.map(step => `<li>${step}</li>`).join('')}
            </ol>
            <h4 class="font-semibold mb-2 text-sm">Benefits:</h4>
            <ul class="list-disc list-inside space-y-1 text-sm text-gray-600">
                ${exercise.benefits.map(benefit => `<li>${benefit}</li>`).join('')}
            </ul>
        `;
    }

    modal.dataset.exerciseId = exerciseId;
    modal.dataset.duration = exercise.duration;
    modal.classList.remove('hidden');

    if (window.COPDApp && window.COPDApp.trackActivity) {
        window.COPDApp.trackActivity('exercise_started', { exerciseId, exerciseName: exercise.name });
    }
}

function closeExercise() {
    const modal = document.getElementById('exerciseModal');
    if (modal) {
        modal.classList.add('hidden');
        resetTimer();
    }
}

function startTimer(event) {
    const modal = document.getElementById('exerciseModal');
    if (!modal) return;

    const duration = parseInt(modal.dataset.duration) || 300;
    const timerDisplay = document.getElementById('timerDisplay');
    const startBtn = event ? event.target : null;

    if (!timerDisplay) return;

    timerDisplay.classList.remove('hidden');
    if (startBtn) {
        startBtn.disabled = true;
        startBtn.classList.add('opacity-50', 'cursor-not-allowed');
    }

    let seconds = duration;
    updateTimerDisplay(seconds);

    dashboardState.timers.exercise = setInterval(() => {
        seconds--;
        updateTimerDisplay(seconds);

        if (seconds <= 0) {
            clearInterval(dashboardState.timers.exercise);
            timerDisplay.textContent = "00:00";

            if (window.COPDApp) {
                window.COPDApp.showToast('Exercise completed! Great job!', 'success');
                window.COPDApp.trackActivity('exercise_completed', {
                    exerciseId: modal.dataset.exerciseId,
                    duration
                });
            }

            setTimeout(() => closeExercise(), 2000);
        }
    }, 1000);
}

function updateTimerDisplay(seconds) {
    const timerDisplay = document.getElementById('timerDisplay');
    if (!timerDisplay) return;

    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    timerDisplay.textContent = `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
}

function resetTimer() {
    if (dashboardState.timers.exercise) {
        clearInterval(dashboardState.timers.exercise);
        dashboardState.timers.exercise = null;
    }

    const timerDisplay = document.getElementById('timerDisplay');
    if (timerDisplay) {
        timerDisplay.classList.add('hidden');
        timerDisplay.textContent = '05:00';
    }

    const startBtn = document.querySelector('#exerciseModal button.bg-blue-600');
    if (startBtn) {
        startBtn.disabled = false;
        startBtn.classList.remove('opacity-50', 'cursor-not-allowed');
    }
}

// ==================== AI CHAT FUNCTIONS ====================

function sendQuickMessage() {
    const input = document.getElementById('quickMessage');
    if (!input || !input.value.trim()) return;

    const message = input.value.trim();
    const chatPreview = document.getElementById('chatPreview');
    if (!chatPreview) return;

    const userMsg = document.createElement('div');
    userMsg.className = 'mb-2 text-right';
    userMsg.innerHTML = `
        <div class="bg-blue-600 text-white p-2 rounded-lg inline-block max-w-[80%] text-sm">${message}</div>
        <div class="text-xs text-gray-500 mt-1">You • Just now</div>
    `;
    chatPreview.appendChild(userMsg);
    input.value = '';
    chatPreview.scrollTop = chatPreview.scrollHeight;

    setTimeout(() => {
        const aiResponse = getAIResponse(message);
        const aiMsg = document.createElement('div');
        aiMsg.className = 'mb-2';
        aiMsg.innerHTML = `
            <div class="bg-gray-100 text-gray-800 p-2 rounded-lg inline-block max-w-[80%] text-sm">${aiResponse}</div>
            <div class="text-xs text-gray-500 mt-1">AI Assistant • Just now</div>
        `;
        chatPreview.appendChild(aiMsg);
        chatPreview.scrollTop = chatPreview.scrollHeight;

        if (window.COPDApp && window.COPDApp.trackActivity) {
            window.COPDApp.trackActivity('ai_chat', { message: message.substring(0, 50) });
        }
    }, 800);
}

function quickQuestion(question) {
    const input = document.getElementById('quickMessage');
    if (input) {
        input.value = question;
        sendQuickMessage();
    }
}

function getAIResponse(message) {
    const lowerMsg = message.toLowerCase();

    if (lowerMsg.includes('risk') || lowerMsg.includes('level')) {
        return `Your current risk level is ${document.getElementById('riskLevel')?.textContent || 'not checked yet'}. Would you like to do a new assessment?`;
    }
    else if (lowerMsg.includes('doctor') || lowerMsg.includes('specialist')) {
        return "I found several pulmonologists near you. Visit the Doctor Search page to view and book appointments.";
    }
    else if (lowerMsg.includes('hello') || lowerMsg.includes('hi')) {
        return "Hello! How can I help you with your COPD management today?";
    }
    else if (lowerMsg.includes('exercise') || lowerMsg.includes('breathe')) {
        return "Try pursed-lip breathing or diaphragmatic breathing. Click on the Breathing Exercises section to start a guided session.";
    }
    else if (lowerMsg.includes('medicine') || lowerMsg.includes('medication')) {
        return "Don't forget to take your medications as prescribed. Set reminders in the WhatsApp Agent for medicine alerts.";
    }
    else {
        return "I'll help you with that! For detailed assistance, please visit the WhatsApp Agent page or ask me something specific about your COPD management.";
    }
}

// ==================== REPORT FUNCTIONS ====================

function exportHealthReport() {
    const report = {
        user: dashboardState.user,
        riskLevel: document.getElementById('riskLevel')?.textContent || 'Not Checked',
        riskPercentage: document.getElementById('riskPercentage')?.textContent || 'N/A',
        waterIntake: dashboardState.waterIntake,
        waterTarget: dashboardState.waterTarget,
        recentActivities: dashboardState.recentActivities,
        timestamp: new Date().toISOString()
    };

    const dataStr = JSON.stringify(report, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);

    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', `health-report-${new Date().toISOString().split('T')[0]}.json`);
    linkElement.click();

    if (window.COPDApp) {
        window.COPDApp.showToast('Health report downloaded!', 'success');
        window.COPDApp.trackActivity('report_exported', {});
    }
}

function shareHealthReport() {
    const phoneNumber = "+14155238886";
    const riskLevel = document.getElementById('riskLevel')?.textContent || 'Not Checked';

    const message = encodeURIComponent(
        `*My Health Report - COPD Care AI*\n\n` +
        `📊 *Risk Level:* ${riskLevel}\n` +
        `💧 *Water Intake:* ${dashboardState.waterIntake}/${dashboardState.waterTarget} cups\n\n` +
        `Sent from COPD Care AI`
    );

    window.open(`https://wa.me/${phoneNumber}?text=${message}`, '_blank');

    if (window.COPDApp) {
        window.COPDApp.trackActivity('report_shared', {});
    }
}

// ==================== CLEANUP & EVENTS ====================

function cleanupDashboard() {
    Object.values(dashboardState.timers).forEach(timer => {
        if (timer) clearInterval(timer);
    });
    Object.values(dashboardState.charts).forEach(chart => {
        if (chart) chart.destroy();
    });
}

document.addEventListener('DOMContentLoaded', initDashboard);
window.addEventListener('beforeunload', cleanupDashboard);

// ==================== EXPORT FUNCTIONS ====================

window.initDashboard = initDashboard;
window.addWater = addWater;
window.resetWater = resetWater;
window.nextTip = nextTip;
window.showNotifications = showNotifications;
window.closeNotifications = closeNotifications;
window.markAllNotificationsRead = markAllNotificationsRead;
window.startExercise = startExercise;
window.closeExercise = closeExercise;
window.startTimer = startTimer;
window.sendQuickMessage = sendQuickMessage;
window.quickQuestion = quickQuestion;
window.exportHealthReport = exportHealthReport;
window.shareHealthReport = shareHealthReport;
window.logout = function() {
    if (window.COPDApp && window.COPDApp.logout) {
        window.COPDApp.logout();
    } else {
        localStorage.removeItem('user');
        localStorage.removeItem('firebaseLoggedIn');
        window.location.href = 'login.html';
    }
};

const emergencyNumber = "102";
function confirmEmergencyCall() {
    if (confirm(`Are you sure you want to call emergency services (${emergencyNumber})?`)) {
        window.location.href = `tel:${emergencyNumber}`;
    }
}
window.confirmEmergencyCall = confirmEmergencyCall;

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        initDashboard,
        addWater,
        resetWater,
        nextTip,
        DASHBOARD_CONFIG
    };
}
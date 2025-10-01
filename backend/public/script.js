// API Base URL
const API_BASE = 'http://localhost:3000/api';

// Current user state
let currentUser = null;
let selectedDoubt = null;

// DOM Elements
const loginSection = document.getElementById('loginSection');
const studentSection = document.getElementById('studentSection');
const teacherSection = document.getElementById('teacherSection');
const doubtModal = document.getElementById('doubtModal');

// Initialize the app
document.addEventListener('DOMContentLoaded', function() {
    setupEventListeners();
    checkStoredUser();
});

function setupEventListeners() {
    // Role buttons
    document.getElementById('studentBtn').addEventListener('click', () => switchView('student'));
    document.getElementById('teacherBtn').addEventListener('click', () => switchView('teacher'));

    // Forms
    document.getElementById('userForm').addEventListener('submit', handleUserRegistration);
    document.getElementById('doubtForm').addEventListener('submit', handleDoubtSubmission);

    // Logout buttons
    document.getElementById('logoutBtn').addEventListener('click', logout);
    document.getElementById('teacherLogoutBtn').addEventListener('click', logout);

    // Modal
    document.getElementById('closeModal').addEventListener('click', closeModal);
    document.getElementById('submitAnswer').addEventListener('click', submitAnswer);

    // Click outside modal to close
    doubtModal.addEventListener('click', function(e) {
        if (e.target === doubtModal) {
            closeModal();
        }
    });
}

function switchView(role) {
    // Update button states
    document.querySelectorAll('.role-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(role + 'Btn').classList.add('active');

    // Update role selection dropdown if visible
    if (!loginSection.classList.contains('hidden')) {
        document.getElementById('userRole').value = role;
    }
}

function checkStoredUser() {
    const storedUser = localStorage.getItem('currentUser');
    if (storedUser) {
        currentUser = JSON.parse(storedUser);
        showDashboard();
    }
}

async function handleUserRegistration(e) {
    e.preventDefault();
    
    const name = document.getElementById('userName').value;
    const email = document.getElementById('userEmail').value;
    const role = document.getElementById('userRole').value;

    try {
        // First, try to find existing user
        const users = await fetchAPI('/users');
        const existingUser = users.find(user => user.email === email);

        if (existingUser) {
            if (existingUser.role !== role) {
                alert('Email already registered with different role!');
                return;
            }
            currentUser = existingUser;
        } else {
            // Create new user
            currentUser = await fetchAPI('/users', {
                method: 'POST',
                body: JSON.stringify({ name, email, role })
            });
        }

        // Store user in localStorage
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        
        showDashboard();
        showNotification(`Welcome, ${currentUser.name}!`, 'success');
    } catch (error) {
        console.error('Registration error:', error);
        alert('Registration failed. Please try again.');
    }
}

function showDashboard() {
    loginSection.classList.add('hidden');
    
    if (currentUser.role === 'student') {
        studentSection.classList.remove('hidden');
        teacherSection.classList.add('hidden');
        document.getElementById('studentInfo').textContent = `Welcome, ${currentUser.name} (Student)`;
        loadStudentDoubts();
        switchView('student');
    } else {
        teacherSection.classList.remove('hidden');
        studentSection.classList.add('hidden');
        document.getElementById('teacherInfo').textContent = `Welcome, ${currentUser.name} (Teacher)`;
        loadAllDoubts();
        switchView('teacher');
    }
}

function logout() {
    currentUser = null;
    localStorage.removeItem('currentUser');
    
    // Hide all sections
    studentSection.classList.add('hidden');
    teacherSection.classList.add('hidden');
    loginSection.classList.remove('hidden');
    
    // Reset form
    document.getElementById('userForm').reset();
    
    showNotification('Logged out successfully', 'info');
}

async function handleDoubtSubmission(e) {
    e.preventDefault();
    
    const title = document.getElementById('doubtTitle').value;
    const description = document.getElementById('doubtDescription').value;
    const subject = document.getElementById('doubtSubject').value;

    try {
        await fetchAPI('/doubts', {
            method: 'POST',
            body: JSON.stringify({
                title,
                description,
                subject,
                student_id: currentUser.id
            })
        });

        // Reset form
        document.getElementById('doubtForm').reset();
        
        // Reload doubts
        loadStudentDoubts();
        
        showNotification('Doubt submitted successfully!', 'success');
    } catch (error) {
        console.error('Doubt submission error:', error);
        alert('Failed to submit doubt. Please try again.');
    }
}

async function loadStudentDoubts() {
    try {
        const doubts = await fetchAPI('/doubts');
        const studentDoubts = doubts.filter(doubt => doubt.student_id === currentUser.id);
        displayDoubts(studentDoubts, 'studentDoubts', false);
    } catch (error) {
        console.error('Error loading student doubts:', error);
    }
}

async function loadAllDoubts() {
    try {
        const doubts = await fetchAPI('/doubts');
        displayDoubts(doubts, 'allDoubts', true);
    } catch (error) {
        console.error('Error loading all doubts:', error);
    }
}

function displayDoubts(doubts, containerId, showAnswerButton) {
    const container = document.getElementById(containerId);
    
    if (doubts.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: #6c757d; font-style: italic;">No doubts found.</p>';
        return;
    }

    container.innerHTML = doubts.map(doubt => {
        const date = new Date(doubt.created_at).toLocaleDateString();
        const time = new Date(doubt.created_at).toLocaleTimeString();
        
        return `
            <div class="doubt-item" onclick="showDoubtDetails(${doubt.id})">
                <div class="doubt-status status-${doubt.status}">${doubt.status}</div>
                <div class="doubt-title">${doubt.title}</div>
                <div class="doubt-meta">
                    <span><strong>Subject:</strong> ${doubt.subject}</span>
                    <span><strong>By:</strong> ${doubt.student_name}</span>
                </div>
                <div class="doubt-meta">
                    <span>${date} at ${time}</span>
                </div>
                <div class="doubt-description">${truncateText(doubt.description, 150)}</div>
            </div>
        `;
    }).join('');
}

async function showDoubtDetails(doubtId) {
    try {
        selectedDoubt = await fetchAPI(`/doubts/${doubtId}`);
        
        const date = new Date(selectedDoubt.created_at).toLocaleDateString();
        const time = new Date(selectedDoubt.created_at).toLocaleTimeString();
        
        let answersHtml = '';
        if (selectedDoubt.answers && selectedDoubt.answers.length > 0) {
            answersHtml = `
                <h4>Answers (${selectedDoubt.answers.length})</h4>
                ${selectedDoubt.answers.map(answer => {
                    const answerDate = new Date(answer.created_at).toLocaleDateString();
                    const answerTime = new Date(answer.created_at).toLocaleTimeString();
                    return `
                        <div class="answer-item">
                            <div class="answer-meta">
                                <strong>${answer.teacher_name}</strong> • ${answerDate} at ${answerTime}
                            </div>
                            <div class="answer-text">${answer.answer}</div>
                        </div>
                    `;
                }).join('')}
            `;
        } else {
            answersHtml = '<p style="color: #6c757d; font-style: italic;">No answers yet.</p>';
        }

        document.getElementById('doubtDetails').innerHTML = `
            <h3>${selectedDoubt.title}</h3>
            <div class="doubt-meta" style="margin-bottom: 15px;">
                <span><strong>Subject:</strong> ${selectedDoubt.subject}</span>
                <span><strong>Status:</strong> <span class="doubt-status status-${selectedDoubt.status}">${selectedDoubt.status}</span></span>
            </div>
            <div class="doubt-meta" style="margin-bottom: 15px;">
                <span><strong>Asked by:</strong> ${selectedDoubt.student_name}</span>
                <span>${date} at ${time}</span>
            </div>
            <div style="margin-bottom: 20px;">
                <h4>Question</h4>
                <p style="line-height: 1.6;">${selectedDoubt.description}</p>
            </div>
            ${answersHtml}
        `;

        // Show answer section only for teachers
        const answerSection = document.getElementById('answerSection');
        if (currentUser && currentUser.role === 'teacher') {
            answerSection.classList.remove('hidden');
            document.getElementById('answerText').value = '';
        } else {
            answerSection.classList.add('hidden');
        }

        doubtModal.classList.remove('hidden');
    } catch (error) {
        console.error('Error loading doubt details:', error);
        alert('Failed to load doubt details.');
    }
}

async function submitAnswer() {
    const answerText = document.getElementById('answerText').value.trim();
    
    if (!answerText) {
        alert('Please enter an answer.');
        return;
    }

    try {
        await fetchAPI(`/doubts/${selectedDoubt.id}/answers`, {
            method: 'POST',
            body: JSON.stringify({
                teacher_id: currentUser.id,
                answer: answerText
            })
        });

        closeModal();
        loadAllDoubts(); // Refresh the doubts list
        showNotification('Answer submitted successfully!', 'success');
    } catch (error) {
        console.error('Error submitting answer:', error);
        alert('Failed to submit answer. Please try again.');
    }
}

function closeModal() {
    doubtModal.classList.add('hidden');
    selectedDoubt = null;
}

function truncateText(text, maxLength) {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
}

async function fetchAPI(endpoint, options = {}) {
    const url = API_BASE + endpoint;
    const config = {
        headers: {
            'Content-Type': 'application/json',
        },
        ...options
    };

    const response = await fetch(url, config);
    
    if (!response.ok) {
        throw new Error(`API request failed: ${response.status}`);
    }

    return await response.json();
}

function showNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: ${type === 'success' ? '#d4edda' : type === 'error' ? '#f8d7da' : '#d1ecf1'};
        color: ${type === 'success' ? '#155724' : type === 'error' ? '#721c24' : '#0c5460'};
        padding: 15px 20px;
        border-radius: 8px;
        border: 1px solid ${type === 'success' ? '#c3e6cb' : type === 'error' ? '#f5c6cb' : '#bee5eb'};
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        z-index: 10000;
        font-weight: 600;
        max-width: 300px;
        animation: slideIn 0.3s ease;
    `;
    
    notification.textContent = message;
    document.body.appendChild(notification);
    
    // Add CSS for animation
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideIn {
            from {
                transform: translateX(100%);
                opacity: 0;
            }
            to {
                transform: translateX(0);
                opacity: 1;
            }
        }
        @keyframes slideOut {
            from {
                transform: translateX(0);
                opacity: 1;
            }
            to {
                transform: translateX(100%);
                opacity: 0;
            }
        }
    `;
    document.head.appendChild(style);
    
    // Remove notification after 3 seconds
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 3000);
}
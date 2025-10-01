const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Database setup
const dbPath = path.join(__dirname, 'doubt_app.db');
let db;

// Initialize database connection
function initDatabase() {
    return new Promise((resolve, reject) => {
        db = new sqlite3.Database(dbPath, (err) => {
            if (err) {
                console.error('Error opening database:', err.message);
                reject(err);
                return;
            }
            console.log('Connected to SQLite database.');
            
            // Initialize database tables
            db.serialize(() => {
                // Users table
                db.run(`CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    role TEXT CHECK(role IN ('student', 'teacher')) NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )`);

                // Doubts table
                db.run(`CREATE TABLE IF NOT EXISTS doubts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    title TEXT NOT NULL,
                    description TEXT NOT NULL,
                    subject TEXT NOT NULL,
                    student_id INTEGER NOT NULL,
                    status TEXT DEFAULT 'open' CHECK(status IN ('open', 'answered', 'closed')),
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (student_id) REFERENCES users (id)
                )`);

                // Answers table
                db.run(`CREATE TABLE IF NOT EXISTS answers (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    doubt_id INTEGER NOT NULL,
                    teacher_id INTEGER NOT NULL,
                    answer TEXT NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (doubt_id) REFERENCES doubts (id),
                    FOREIGN KEY (teacher_id) REFERENCES users (id)
                )`, (err) => {
                    if (err) {
                        console.error('Error creating tables:', err.message);
                        reject(err);
                        return;
                    }
                    console.log('Database tables initialized.');
                    resolve();
                });
            });
        });
    });
}

// Routes

// Get all users
app.get('/api/users', (req, res) => {
    db.all('SELECT id, name, email, role, created_at FROM users', (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

// Create a new user
app.post('/api/users', (req, res) => {
    const { name, email, role } = req.body;
    
    if (!name || !email || !role) {
        return res.status(400).json({ error: 'Name, email, and role are required' });
    }

    if (role !== 'student' && role !== 'teacher') {
        return res.status(400).json({ error: 'Role must be either student or teacher' });
    }

    db.run('INSERT INTO users (name, email, role) VALUES (?, ?, ?)', 
           [name, email, role], 
           function(err) {
               if (err) {
                   res.status(500).json({ error: err.message });
                   return;
               }
               res.json({
                   id: this.lastID,
                   name,
                   email,
                   role
               });
           });
});

// Get all doubts
app.get('/api/doubts', (req, res) => {
    const query = `
        SELECT d.*, u.name as student_name
        FROM doubts d
        JOIN users u ON d.student_id = u.id
        ORDER BY d.created_at DESC
    `;
    
    db.all(query, (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

// Get a specific doubt with answers
app.get('/api/doubts/:id', (req, res) => {
    const doubtId = req.params.id;
    
    const doubtQuery = `
        SELECT d.*, u.name as student_name
        FROM doubts d
        JOIN users u ON d.student_id = u.id
        WHERE d.id = ?
    `;
    
    const answersQuery = `
        SELECT a.*, u.name as teacher_name
        FROM answers a
        JOIN users u ON a.teacher_id = u.id
        WHERE a.doubt_id = ?
        ORDER BY a.created_at ASC
    `;
    
    db.get(doubtQuery, [doubtId], (err, doubt) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        
        if (!doubt) {
            res.status(404).json({ error: 'Doubt not found' });
            return;
        }
        
        db.all(answersQuery, [doubtId], (err, answers) => {
            if (err) {
                res.status(500).json({ error: err.message });
                return;
            }
            
            res.json({
                ...doubt,
                answers: answers || []
            });
        });
    });
});

// Create a new doubt
app.post('/api/doubts', (req, res) => {
    const { title, description, subject, student_id } = req.body;
    
    if (!title || !description || !subject || !student_id) {
        return res.status(400).json({ error: 'Title, description, subject, and student_id are required' });
    }

    db.run('INSERT INTO doubts (title, description, subject, student_id) VALUES (?, ?, ?, ?)', 
           [title, description, subject, student_id], 
           function(err) {
               if (err) {
                   res.status(500).json({ error: err.message });
                   return;
               }
               res.json({
                   id: this.lastID,
                   title,
                   description,
                   subject,
                   student_id,
                   status: 'open'
               });
           });
});

// Add an answer to a doubt
app.post('/api/doubts/:id/answers', (req, res) => {
    const doubtId = req.params.id;
    const { teacher_id, answer } = req.body;
    
    if (!teacher_id || !answer) {
        return res.status(400).json({ error: 'Teacher_id and answer are required' });
    }

    db.run('INSERT INTO answers (doubt_id, teacher_id, answer) VALUES (?, ?, ?)', 
           [doubtId, teacher_id, answer], 
           function(err) {
               if (err) {
                   res.status(500).json({ error: err.message });
                   return;
               }
               
               // Update doubt status to answered
               db.run('UPDATE doubts SET status = ? WHERE id = ?', ['answered', doubtId]);
               
               res.json({
                   id: this.lastID,
                   doubt_id: doubtId,
                   teacher_id,
                   answer
               });
           });
});

// Start server after database initialization
async function startServer() {
    try {
        await initDatabase();
        app.listen(PORT, () => {
            console.log(`Server is running on http://localhost:${PORT}`);
            console.log('You can now open your browser and go to http://localhost:3000');
        });
    } catch (error) {
        console.error('Failed to start server:', error.message);
        process.exit(1);
    }
}

// Gracefully close database connection
process.on('SIGINT', () => {
    console.log('\nReceived SIGINT. Gracefully shutting down...');
    if (db) {
        db.close((err) => {
            if (err) {
                console.error('Error closing database:', err.message);
            } else {
                console.log('Database connection closed.');
            }
            process.exit(0);
        });
    } else {
        process.exit(0);
    }
});

// Start the server
startServer();

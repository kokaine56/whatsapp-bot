/**
 * WHATSAPP 24/7 BOT CORE - SQLITE EDITION
 * Dependencies: npm install whatsapp-web.js qrcode-terminal node-cron better-sqlite3 firebase-admin
 */

const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const cron = require('node-cron');
const Database = require('better-sqlite3');
const os = require('os');

// --- DATABASE INITIALIZATION ---
const db = new Database('bot.db');

// Create tables if they don't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    remote_id TEXT UNIQUE,
    name TEXT,
    groupId TEXT,
    message TEXT,
    time TEXT,
    frequency TEXT,
    active INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    type TEXT,
    message TEXT
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`);

// --- WHATSAPP CLIENT SETUP ---
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

let activeJobs = new Map();

// --- CORE FUNCTIONS ---

/**
 * Log to both SQLite and Console
 */
function logEvent(type, message) {
    const stmt = db.prepare('INSERT INTO logs (type, message) VALUES (?, ?)');
    stmt.run(type, message);
    console.log(`[${type.toUpperCase()}] ${message}`);
}

/**
 * Sync SQLite Reminders with the Scheduler
 */
function refreshScheduler() {
    // Clear existing cron jobs
    activeJobs.forEach(job => job.stop());
    activeJobs.clear();

    const reminders = db.prepare('SELECT * FROM reminders WHERE active = 1').all();
    
    reminders.forEach(reminder => {
        // Convert '09:00' to cron format '0 9 * * *'
        const [hour, minute] = reminder.time.split(':');
        let cronTime = `${minute} ${hour} * * *`;
        
        if (reminder.frequency === 'weekdays') cronTime = `${minute} ${hour} * * 1-5`;
        if (reminder.frequency === 'weekends') cronTime = `${minute} ${hour} * * 6,0`;

        const job = cron.schedule(cronTime, async () => {
            try {
                const chat = await client.getChatById(reminder.groupId);
                await chat.sendMessage(reminder.message);
                logEvent('success', `Sent scheduled message: ${reminder.name}`);
            } catch (err) {
                logEvent('error', `Failed to send ${reminder.name}: ${err.message}`);
            }
        });

        activeJobs.set(reminder.id, job);
    });
    
    logEvent('system', `Scheduler synchronized. ${activeJobs.size} tasks active.`);
}

/**
 * Update System Health (Heartbeat)
 */
function updateHeartbeat() {
    const stats = {
        cpu: (os.loadavg()[0]).toFixed(2) + '%',
        memory: (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2) + 'MB',
        uptime: Math.floor(process.uptime()),
        state: client.info ? 'online' : 'connecting'
    };
    
    // You would push this to Firestore here to update the React Dashboard
    // updateDoc(statusDoc, stats);
}

// --- CLIENT EVENTS ---

client.on('qr', (qr) => {
    logEvent('auth', 'New QR Code generated');
    qrcode.generate(qr, { small: true });
    // Update SQLite & Firestore with QR string
});

client.on('ready', () => {
    logEvent('system', 'WhatsApp Client is READY');
    refreshScheduler();
    setInterval(updateHeartbeat, 30000);
});

client.on('auth_failure', () => {
    logEvent('error', 'Authentication failed. Please restart and scan again.');
});

client.on('disconnected', () => {
    logEvent('warning', 'Client disconnected. Attempting auto-reconnect...');
});

// Start
logEvent('system', 'Initializing Bot Engine...');
client.initialize();

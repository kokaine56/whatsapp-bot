const express = require('express');
const cors = require('cors');
const qrcode = require('qrcode');
const { Client, LocalAuth } = require('whatsapp-web.js');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

let currentStatus = 'DISCONNECTED';
let qrCodeData = null;

// Initialize WhatsApp Client with local session saving
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: { 
        headless: true,
        args: [
            '--no-sandbox', 
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--single-process',
            '--disable-gpu'
        ]
    }
});

client.on('qr', async (qr) => {
    currentStatus = 'PAIRING';
    qrCodeData = await qrcode.toDataURL(qr);
    console.log('[NODE] QR Code generated. Waiting for React dashboard to scan...');
});

client.on('ready', () => {
    currentStatus = 'CONNECTED';
    qrCodeData = null;
    console.log('[NODE] WhatsApp Client is connected and ready!');
});

client.on('disconnected', (reason) => {
    currentStatus = 'DISCONNECTED';
    console.log('[NODE] Client disconnected:', reason);
});

client.initialize();

// ==========================================
// API ROUTES
// ==========================================
app.get('/api/status', (req, res) => {
    res.json({ status: currentStatus, qr: qrCodeData });
});

app.post('/api/send', async (req, res) => {
    if (currentStatus !== 'CONNECTED') {
        return res.status(400).json({ error: 'WhatsApp is not connected.' });
    }
    
    const { queue } = req.body;
    if (!queue || !Array.isArray(queue)) {
        return res.status(400).json({ error: 'Invalid queue data.' });
    }

    res.json({ message: 'Bulk transmission started.' });

    for (const item of queue) {
        try {
            const chatId = `${item.number}@c.us`;
            await client.sendMessage(chatId, item.message);
            console.log(`[NODE] Successfully sent to ${item.number}`);
            
            // Wait 3 to 5 seconds between messages
            await new Promise(resolve => setTimeout(resolve, 3500 + Math.random() * 2000));
        } catch (err) {
            console.error(`[NODE] Failed to send to ${item.number}`, err);
        }
    }
    console.log('[NODE] Bulk transmission sequence finished.');
});

app.post('/api/logout', async (req, res) => {
    await client.logout();
    currentStatus = 'DISCONNECTED';
    client.initialize(); 
    res.json({ message: 'Logged out successfully.' });
});

// ==========================================
// STATIC FRONTEND SERVING (For Docker/Railway)
// ==========================================
// Serve the static files from the React app (built into the 'public' folder)
app.use(express.static(path.join(__dirname, 'public')));

// Catch-all route to serve the React index.html for any other requests
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
    console.log(`=================================`);
    console.log(`WhatsApp Node Engine Running!`);
    console.log(`Listening on port ${PORT}`);
    console.log(`=================================`);
});

const express = require('express');
const cors = require('cors');
const qrcode = require('qrcode');
const { Client, LocalAuth } = require('whatsapp-web.js');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

let currentStatus = 'DISCONNECTED';
let qrCodeData = null;

// Background Campaign State
let campaignState = {
    isRunning: false,
    queue: [],
    sentCount: 0,
    totalCount: 0,
    delayInterval: 30
};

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
    console.log('[NODE] QR Code generated. Waiting for scan or phone pairing...');
});

client.on('ready', () => {
    currentStatus = 'CONNECTED';
    qrCodeData = null;
    console.log('[NODE] WhatsApp Client is connected and ready!');
});

client.on('disconnected', (reason) => {
    currentStatus = 'DISCONNECTED';
    campaignState.isRunning = false; // Halt campaign on disconnect
    console.log('[NODE] Client disconnected:', reason);
});

client.initialize();

// ==========================================
// API ROUTES
// ==========================================
app.get('/api/status', (req, res) => {
    res.json({ status: currentStatus, qr: qrCodeData });
});

app.get('/api/campaign', (req, res) => {
    res.json(campaignState);
});

// Phone Number Pairing with Smart Retry Logic
app.post('/api/pair-phone', async (req, res) => {
    if (currentStatus === 'CONNECTED') {
        return res.status(400).json({ error: 'Already connected.' });
    }

    const { phoneNumber } = req.body;
    if (!phoneNumber) {
        return res.status(400).json({ error: 'Phone number is required.' });
    }

    try {
        // Clean the phone number
        let cleanNumber = phoneNumber.replace(/\D/g, '');
        
        // Smart Formatting: Auto-append '91' for 10-digit Indian numbers
        if (cleanNumber.length === 10) {
            cleanNumber = '91' + cleanNumber;
        }

        console.log(`[NODE] Requesting pairing code for: ${cleanNumber}`);
        
        let code;
        let retries = 4; // Try up to 4 times
        
        while (retries > 0) {
            try {
                // Request pairing code from WhatsApp
                code = await client.requestPairingCode(cleanNumber);
                break; // Break loop if successful
            } catch (e) {
                retries--;
                if (retries === 0) throw e; // Throw error on final failure
                
                console.log(`[NODE] WhatsApp DOM not ready. Retrying pairing code... (${retries} attempts left)`);
                // Wait 2.5 seconds before retrying to allow WhatsApp Web to load the JS functions
                await new Promise(resolve => setTimeout(resolve, 2500));
            }
        }

        console.log(`[NODE] Pairing code generated successfully: ${code}`);
        res.json({ code: code });

    } catch (err) {
        console.error('[NODE] Pairing code error:', err.message || err);
        res.status(500).json({ 
            error: err.message ? `WhatsApp Error: ${err.message}` : 'Failed to generate code. Ensure the number is registered on WhatsApp.' 
        });
    }
});

app.post('/api/send', async (req, res) => {
    if (currentStatus !== 'CONNECTED') {
        return res.status(400).json({ error: 'WhatsApp is not connected.' });
    }
    if (campaignState.isRunning) {
        return res.status(400).json({ error: 'A campaign is already running in the background.' });
    }
    
    const { queue, delayInterval } = req.body;
    if (!queue || !Array.isArray(queue)) {
        return res.status(400).json({ error: 'Invalid queue data.' });
    }

    // Initialize background campaign
    campaignState = {
        isRunning: true,
        queue: queue,
        sentCount: 0,
        totalCount: queue.length,
        delayInterval: delayInterval || 30
    };

    res.json({ message: 'Campaign handed over to Background Server successfully.' });

    // Execute background loop asynchronously
    (async () => {
        for (let i = 0; i < campaignState.queue.length; i++) {
            if (!campaignState.isRunning || currentStatus !== 'CONNECTED') {
                console.log('[NODE] Campaign halted.');
                break;
            }

            const item = campaignState.queue[i];
            
            try {
                const chatId = `${item.number}@c.us`;
                await client.sendMessage(chatId, item.message);
                console.log(`[NODE] Successfully sent to ${item.number}`);
                
                campaignState.queue[i].status = 'sent';
                campaignState.sentCount++;
            } catch (err) {
                console.error(`[NODE] Failed to send to ${item.number}`, err);
                campaignState.queue[i].status = 'failed';
            }

            // Apply randomized human-like delay between messages (±30% variance)
            if (i < campaignState.queue.length - 1) {
                const baseMs = campaignState.delayInterval * 1000;
                const minMs = baseMs * 0.7;
                const maxMs = baseMs * 1.3;
                const randomizedDelay = Math.floor(Math.random() * (maxMs - minMs + 1) + minMs);
                
                console.log(`[NODE] Resting for ${randomizedDelay}ms...`);
                await new Promise(resolve => setTimeout(resolve, randomizedDelay));
            }
        }
        
        console.log('[NODE] Background campaign sequence finished.');
        campaignState.isRunning = false;
    })();
});

app.post('/api/logout', async (req, res) => {
    await client.logout();
    currentStatus = 'DISCONNECTED';
    campaignState.isRunning = false;
    client.initialize(); 
    res.json({ message: 'Logged out successfully.' });
});

// ==========================================
// STATIC FRONTEND SERVING
// ==========================================
app.use(express.static(path.join(__dirname, 'public')));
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

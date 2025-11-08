const NodeRSA = require('node-rsa');
const express = require('express');
const crypto = require("crypto");
const axios = require('axios');
const cors = require('cors');
const https = require('https');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(express.json());
app.use(cors());
app.use(express.static('public'));

// Credentials
const appId = "c4182ef8-9249-458a-985e-06d191f4d505";
const appSecret = "fad0f06383c6297f545876694b974599";
const merchantCode = "101011";
const publicKey = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAzSVfsyn6ZGzL0aMhl3DS5i2BS0LP73eNERLOoHet6eQtQYkya9zC3asz0COPUheHshC7//kktgM7CqIJXpOgh07zTidb6R0/8vHaVYsZ1zMXuoeMiK1V99ClitJkkwNyWlif3pWgk03Ys0x8JgKAqcGmbQcQQTFgmJVhxAZiiqG6ryWxZ7+Wn3QeZeQXFxIkl2N59lIkKa5o+9pcHUq4jV+NGly9HQPDJBPIqtWRdNy5Ki9uowx1/K2s/Gerpk9NPEADKlbd8vGBbep5dYOeAWb1+x9RhjbSYN6qlNyhyhCnckx12fYKhCLo+X0jtJGoNeFl8haHr0wo7P343ertPwIDAQAB';

// Utility functions (keep the same)
function jsonSort(jsonObj) {
    let arr = [];
    for (var key in jsonObj) {
        arr.push(key);
    }
    arr.sort();
    let str = '';
    for (var i in arr) {
        str += arr[i] + "=" + jsonObj[arr[i]] + "&";
    }
    return str.substr(0, str.length - 1);
}

function sha256(data) {
    return crypto.createHash('sha256').update(data).digest('hex');
}

function insertStr(str, insertStr, sn) {
    var newstr = '';
    for (var i = 0; i < str.length; i += sn) {
        var tmp = str.substring(i, i + sn);
        newstr += tmp + insertStr;
    }
    return newstr;
}

const getPublicKey = function (key) {
    const result = insertStr(key, '\n', 64);
    return '-----BEGIN PUBLIC KEY-----\n' + result + '-----END PUBLIC KEY-----';
};

const rsa_encrypt = (data) => {
    let key = new NodeRSA(getPublicKey(publicKey));
    key.setOptions({encryptionScheme: 'pkcs1'});
    return key.encrypt(data, 'base64');
};

const httpsAgent = new https.Agent({
    rejectUnauthorized: false
});

// Routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Payment endpoint with better error handling
app.post("/telebirr/", async (req, res) => {
    try {
        const { subject, totalAmount, receiveName } = req.body;
        const nonce = Math.floor(Date.now()/1000);
        const outTradeNo = "ORDER" + Date.now();

        // Use Render URL for webhooks
        const baseUrl = process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`;
        
        console.log('🔄 Creating payment for:', subject);
        console.log('🌐 Using base URL:', baseUrl);

        // Create signature
        let signObj = {
            "appId": appId,
            "nonce": nonce,
            "notifyUrl": `${baseUrl}/webhook`,
            "outTradeNo": outTradeNo,
            "receiveName": receiveName,
            "returnUrl": `${baseUrl}/success`,
            "shortCode": merchantCode,
            "subject": subject,
            "timeoutExpress": "30",
            "timestamp": nonce,
            "totalAmount": totalAmount.toString(),
            "appSecret": appSecret
        };

        let StringA = jsonSort(signObj);
        let sign = sha256(StringA).toUpperCase();

        // Data for encryption
        let jsonObj = { ...signObj };
        delete jsonObj.appSecret;
        
        let ussdjson = JSON.stringify(jsonObj);
        let ussd = rsa_encrypt(ussdjson);
        
        let requestMessage = {
            appid: appId, 
            sign: sign, 
            ussd: ussd
        };

        console.log('🌐 Sending request to Telebirr API...');

        // API call with comprehensive error handling
        const apiUrl = 'https://developerportal.ethiotelebirr.et:38443/apiaccess/payment/gateway/toTradeWebPay';
        
        const response = await axios.post(apiUrl, requestMessage, {
            timeout: 10000,
            httpsAgent: httpsAgent,
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'Mozilla/5.0'
            }
        });

        console.log('📨 API Response:', response.data);

        if (response.data && response.data.code === 200) {
            res.json({
                success: true,
                merchOrderId: outTradeNo,
                amount: totalAmount,
                paymentUrl: response.data.data.toPayUrl
            });
        } else {
            res.json({
                success: false,
                error: "Payment creation failed",
                details: response.data?.message || 'Unknown API error',
                code: response.data?.code
            });
        }

    } catch (error) {
        console.error('💥 Request failed:', error.message);
        
        // Handle different types of errors
        if (error.response) {
            // API responded with error status
            res.json({
                success: false,
                error: "API Error",
                details: `Status: ${error.response.status} - ${error.response.data?.message || 'No details'}`,
                code: error.response.data?.code
            });
        } else if (error.request) {
            // Request was made but no response received
            res.json({
                success: false,
                error: "Network Error",
                details: "Cannot connect to Telebirr servers. This usually happens because the server is outside Ethiopia. You need to run this on an Ethiopian server or use Ethiopian VPN.",
                solution: "Deploy this application on an Ethiopian VPS or use a proxy server located in Ethiopia."
            });
        } else {
            // Other errors
            res.json({
                success: false,
                error: "Application Error",
                details: error.message
            });
        }
    }
});

// Webhook and success routes
app.post('/webhook', (req, res) => {
    console.log('💰 Payment notification:', req.body);
    res.json({ status: 'success' });
});

app.get('/success', (req, res) => {
    res.send(`
        <div style="text-align: center; padding: 50px; font-family: Arial;">
            <h1 style="color: green;">✅ Payment Successful!</h1>
            <p>Thank you for your payment.</p>
            <a href="/" style="color: blue;">Make Another Payment</a>
        </div>
    `);
});

// Health check endpoint for Render
app.get('/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`🔑 Using App ID: ${appId}`);
    console.log(`🏪 Merchant Code: ${merchantCode}`);
    console.log(`⚠️  Note: Telebirr API requires Ethiopian IP address`);
});
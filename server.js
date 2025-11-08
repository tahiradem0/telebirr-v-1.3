const NodeRSA = require('node-rsa');
const express = require('express');
const crypto = require("crypto");
const axios = require('axios');
const cors = require('cors');
const https = require('https');
const path = require('path');

const app = express();
const PORT = 5000;

// Middleware
app.use(express.json());
app.use(cors());
app.use(express.static('public')); // Serve static files

// Credentials
const appId = "c4182ef8-9249-458a-985e-06d191f4d505";
const appSecret = "fad0f06383c6297f545876694b974599";
const merchantCode = "101011";
const publicKey = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAzSVfsyn6ZGzL0aMhl3DS5i2BS0LP73eNERLOoHet6eQtQYkya9zC3asz0COPUheHshC7//kktgM7CqIJXpOgh07zTidb6R0/8vHaVYsZ1zMXuoeMiK1V99ClitJkkwNyWlif3pWgk03Ys0x8JgKAqcGmbQcQQTFgmJVhxAZiiqG6ryWxZ7+Wn3QeZeQXFxIkl2N59lIkKa5o+9pcHUq4jV+NGly9HQPDJBPIqtWRdNy5Ki9uowx1/K2s/Gerpk9NPEADKlbd8vGBbep5dYOeAWb1+x9RhjbSYN6qlNyhyhCnckx12fYKhCLo+X0jtJGoNeFl8haHr0wo7P343ertPwIDAQAB';

// Utility functions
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

// Create HTTPS agent
const httpsAgent = new https.Agent({
    rejectUnauthorized: false
});

// Routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Payment endpoint
app.post("/telebirr/", async (req, res) => {
    try {
        const { subject, totalAmount, receiveName } = req.body;
        const nonce = Math.floor(Date.now()/1000);
        const outTradeNo = "ORDER" + Date.now();

        // Create signature
        let signObj = {
            "appId": appId,
            "nonce": nonce,
            "notifyUrl": "http://localhost:5000/webhook",
            "outTradeNo": outTradeNo,
            "receiveName": receiveName,
            "returnUrl": "http://localhost:5000/success",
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

        // API call
        const apiUrl = 'https://developerportal.ethiotelebirr.et:38443/apiaccess/payment/gateway/toTradeWebPay';
        
        const response = await axios.post(apiUrl, requestMessage, {
            timeout: 15000,
            httpsAgent: httpsAgent
        });

        if (response.data.code === 200) {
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
                details: response.data.message
            });
        }

    } catch (error) {
        console.error('Error:', error.message);
        res.json({
            success: false,
            error: "Connection Failed",
            details: error.message
        });
    }
});

// Webhook and success routes
app.post('/webhook', (req, res) => {
    console.log('💰 Payment notification:', req.body);
    res.json({ status: 'success' });
});

app.get('/success', (req, res) => {
    res.send('<h1>✅ Payment Successful!</h1><a href="/">Back</a>');
});

app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
});
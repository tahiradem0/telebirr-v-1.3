class PaymentApp {
    constructor() {
        this.form = document.getElementById('paymentForm');
        this.resultDiv = document.getElementById('result');
        this.submitBtn = document.getElementById('submitBtn');
        this.btnText = document.querySelector('.btn-text');
        this.btnLoading = document.querySelector('.btn-loading');
        
        this.init();
    }
    
    init() {
        this.form.addEventListener('submit', (e) => this.handleSubmit(e));
    }
    
    async handleSubmit(e) {
        e.preventDefault();
        
        const formData = new FormData(this.form);
        const data = Object.fromEntries(formData);
        
        this.showLoading();
        this.clearResult();
        
        try {
            const response = await fetch('/telebirr/', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json' 
                },
                body: JSON.stringify(data)
            });
            
            const result = await response.json();
            
            if (result.success) {
                this.showSuccess(result);
            } else {
                this.showError(result);
            }
        } catch (error) {
            this.showError({
                error: "Network Error",
                details: "Cannot connect to server. Please try again."
            });
        } finally {
            this.hideLoading();
        }
    }
    
    showLoading() {
        this.submitBtn.disabled = true;
        this.btnText.style.display = 'none';
        this.btnLoading.style.display = 'inline';
    }
    
    hideLoading() {
        this.submitBtn.disabled = false;
        this.btnText.style.display = 'inline';
        this.btnLoading.style.display = 'none';
    }
    
    clearResult() {
        this.resultDiv.innerHTML = '';
        this.resultDiv.className = 'result-container';
    }
    
    showSuccess(result) {
        this.resultDiv.className = 'result-container success';
        this.resultDiv.innerHTML = `
            <div class="result-content">
                <h3>✅ Payment Ready!</h3>
                <p><strong>Order ID:</strong> ${result.merchOrderId}</p>
                <p><strong>Amount:</strong> ${result.amount} ETB</p>
                <p><strong>Status:</strong> Ready for payment</p>
                
                <div class="payment-url">
                    ${result.paymentUrl}
                </div>
                
                <div class="button-group">
                    <button class="pay-now-btn" onclick="window.open('${result.paymentUrl}', '_blank')">
                        Pay Now
                    </button>
                    <button class="copy-btn" onclick="copyToClipboard('${result.paymentUrl}')">
                        Copy URL
                    </button>
                </div>
            </div>
        `;
    }
    
    showError(result) {
        this.resultDiv.className = 'result-container error';
        this.resultDiv.innerHTML = `
            <div class="result-content">
                <h3>❌ Payment Failed</h3>
                <p><strong>Error:</strong> ${result.error}</p>
                <p>${result.details || ''}</p>
                <p style="margin-top: 15px; font-size: 14px; color: #666;">
                    Please check your internet connection and try again. If the problem persists, contact support.
                </p>
            </div>
        `;
    }
}

// Utility function to copy to clipboard
function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        alert('Payment URL copied to clipboard!');
    }).catch(err => {
        console.error('Failed to copy: ', err);
    });
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new PaymentApp();
});
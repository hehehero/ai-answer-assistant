// 侧边栏脚本 - 实现核心功能交互
class SidebarApp {
    constructor() {
        this.init();
    }

    init() {
        this.bindEvents();
        this.setupMessageListeners();
        this.notifyReady();
        console.log('✅ [Sidebar] AI助手侧边栏已初始化');
    }

    bindEvents() {
        // 截图按钮
        const captureBtn = document.getElementById('captureBtn');
        if (captureBtn) {
            captureBtn.addEventListener('click', () => this.startCapture());
        }

        // 清空按钮
        const clearBtn = document.getElementById('clearBtn');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => this.clearContent());
        }
    }

    setupMessageListeners() {
        // 监听来自 background.js 的消息
        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            console.log('📥 [Sidebar] 收到消息:', request.action);

            if (request.action === 'updateStatus') {
                this.updateStatus(request.status, request.text);
                sendResponse({ status: 'received' });
            } else if (request.action === 'displayResponse') {
                this.displayResponse(request.data);
                sendResponse({ status: 'received' });
            } else if (request.action === 'displayError') {
                this.displayError(request.data.message);
                sendResponse({ status: 'received' });
            }

            return true;
        });
    }

    notifyReady() {
        // 通知 background.js 侧边栏已准备好
        chrome.runtime.sendMessage({
            action: 'sidebarReady'
        }, (response) => {
            if (response && response.status === 'acknowledged') {
                console.log('✅ [Sidebar] 已通知 background.js 侧边栏就绪');
            }
        });
    }

    async startCapture() {
        console.log('📷 [Sidebar] 开始截图流程');
        
        const captureBtn = document.getElementById('captureBtn');
        
        // 禁用按钮防止重复点击
        if (captureBtn) {
            captureBtn.disabled = true;
            const originalHTML = captureBtn.innerHTML;
            captureBtn.innerHTML = `
                <span class="btn-icon"><span class="loading-spinner"></span></span>
                <span class="btn-text">截图中...</span>
            `;
        }

        try {
            // 更新状态
            this.updateStatus('thinking', '⚡ 正在截取精彩瞬间...');

            // 获取当前活动标签页
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            
            if (!tab) {
                throw new Error('无法获取当前标签页');
            }

            // 发送消息给 content.js 开始截图
            chrome.tabs.sendMessage(tab.id, {
                action: 'startCapture'
            }, (response) => {
                if (response && response.status === 'success') {
                    console.log('✅ [Sidebar] 截图命令已发送');
                } else {
                    console.log('⚠️ [Sidebar] 尝试注入脚本...');
                    // 如果 content script 没有响应，尝试注入脚本
                    this.injectAndStartCapture(tab.id);
                }
            });

            // 恢复按钮状态（如果10秒内没有响应）
            setTimeout(() => {
                this.restoreCaptureButton();
            }, 10000);

        } catch (error) {
            console.error('❌ [Sidebar] 开始截图失败:', error);
            this.updateStatus('error', '❌ 截图失败，请重试');
            this.restoreCaptureButton();
        }
    }

    async injectAndStartCapture(tabId) {
        try {
            // 注入 content script
            await chrome.scripting.executeScript({
                target: { tabId: tabId },
                files: ['src/scripts/content.js']
            });

            // 注入样式
            await chrome.scripting.insertCSS({
                target: { tabId: tabId },
                files: ['src/styles/content.css']
            });

            // 等待一小段时间让脚本初始化
            await new Promise(resolve => setTimeout(resolve, 500));

            // 再次发送开始截图消息
            chrome.tabs.sendMessage(tabId, {
                action: 'startCapture'
            });

        } catch (error) {
            console.error('❌ [Sidebar] 注入脚本失败:', error);
            this.updateStatus('error', '❌ 无法注入脚本，请刷新页面后重试');
            this.restoreCaptureButton();
        }
    }

    restoreCaptureButton() {
        const captureBtn = document.getElementById('captureBtn');
        if (captureBtn) {
            captureBtn.disabled = false;
            captureBtn.innerHTML = `
                <span class="btn-icon">📷</span>
                <span class="btn-text">截图提问</span>
            `;
        }
    }

    clearContent() {
        console.log('🗑️ [Sidebar] 清空内容');

        // 清空结果显示区
        const resultContent = document.getElementById('resultContent');
        const resultTime = document.getElementById('resultTime');

        if (resultContent) {
            resultContent.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">💭</div>
                    <div class="empty-text">点击"截图提问"按钮<br>开始使用 AI 助手</div>
                </div>
            `;
        }

        if (resultTime) {
            resultTime.textContent = '';
        }

        // 重置状态
        this.updateStatus('success', '准备就绪');

        // 发送清空消息给 content.js
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {
                    action: 'clearContent'
                });
            }
        });
    }

    updateStatus(status, text) {
        const statusDot = document.getElementById('statusDot');
        const statusText = document.getElementById('statusText');

        if (statusDot) {
            // 移除所有状态类
            statusDot.className = 'status-dot';
            // 添加新状态类
            if (status === 'thinking') {
                statusDot.classList.add('thinking');
            } else if (status === 'error') {
                statusDot.classList.add('error');
            } else if (status === 'success') {
                statusDot.classList.add('success');
            }
        }

        if (statusText) {
            statusText.textContent = text;
        }

        console.log(`📊 [Sidebar] 状态更新: ${status} - ${text}`);
    }

    displayResponse(data) {
        console.log('📝 [Sidebar] 显示 AI 回复:', data);

        // 更新状态
        this.updateStatus('success', 'AI 已回复');

        // 更新时间
        const resultTime = document.getElementById('resultTime');
        if (resultTime && data.time) {
            resultTime.textContent = data.time;
        }

        // 显示回复内容
        const resultContent = document.getElementById('resultContent');
        if (resultContent) {
            // 格式化文本内容
            const formattedText = this.formatText(data.text || 'AI 脑子里一片空白，啥也没写');

            resultContent.innerHTML = `
                <div class="ai-response">
                    <div class="response-text">${formattedText}</div>
                </div>
            `;
        }

        // 恢复按钮状态
        this.restoreCaptureButton();
    }

    displayError(message) {
        console.error('❌ [Sidebar] 显示错误:', message);

        // 更新状态
        this.updateStatus('error', '❌ 发生错误');

        // 显示错误信息
        const resultContent = document.getElementById('resultContent');
        if (resultContent) {
            resultContent.innerHTML = `
                <div class="error-message">
                    <strong>❌ 操作失败</strong><br>
                    ${message || '未知错误，请稍后重试'}
                </div>
            `;
        }

        // 恢复按钮状态
        this.restoreCaptureButton();
    }

    formatText(text) {
        if (!text) return '';

        // 转义 HTML 特殊字符
        let formatted = text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');

        // 处理代码块 ```code```
        formatted = formatted.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');

        // 处理行内代码 `code`
        formatted = formatted.replace(/`([^`]+)`/g, '<code>$1</code>');

        // 处理粗体 **text**
        formatted = formatted.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

        // 处理斜体 *text*
        formatted = formatted.replace(/\*([^*]+)\*/g, '<em>$1</em>');

        // 处理引用 > text
        formatted = formatted.replace(/^> (.*)$/gm, '<blockquote>$1</blockquote>');

        // 处理换行
        formatted = formatted.replace(/\n/g, '<br>');

        // 处理多个连续的 <br>
        formatted = formatted.replace(/(<br>\s*){3,}/g, '<br><br>');

        return formatted;
    }
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
    window.sidebarApp = new SidebarApp();
});

// 监听来自 content.js 的消息转发
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    // 转发状态更新
    if (request.action === 'updateStatusFromContent') {
        window.sidebarApp?.updateStatus(request.status, request.text);
        sendResponse({ status: 'received' });
        return true;
    }

    // 转发显示回复
    if (request.action === 'displayResponseFromContent') {
        window.sidebarApp?.displayResponse(request.data);
        sendResponse({ status: 'received' });
        return true;
    }

    return false;
});
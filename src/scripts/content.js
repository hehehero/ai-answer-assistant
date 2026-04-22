// ==================== 浏览器检测 ====================
function getBrowserType() {
    const userAgent = navigator.userAgent;
    if (userAgent.includes('Edg/')) {
        return 'edge';
    } else if (userAgent.includes('Chrome/')) {
        return 'chrome';
    }
    return 'unknown';
}

const browserType = getBrowserType();
console.log(`🌐 [Content] 当前浏览器: ${browserType}`);

// ==================== 全局状态管理 ====================
let selector = null;
let isInitialized = false;

// ==================== ElementSelector 类 ====================
class ElementSelector {
    constructor() {
        this.isSelecting = false;
        this.currentElement = null;
        this.highlightClass = 'screenshot-highlight';
        this.mode = 'capture';
        this.isPasting = false;
        this.init();
    }

    init() {
        console.log('✅ [Content] ElementSelector 初始化');
        
        // 鼠标移动事件
        document.addEventListener('mousemove', (e) => {
            if (!this.isSelecting) return;
            
            const element = document.elementFromPoint(e.clientX, e.clientY);
            if (element === this.currentElement) return;
            
            this.updateHighlight(element);
        });

        // 点击事件
        document.addEventListener('click', async (e) => {
            if (!this.isSelecting) return;
            
            e.preventDefault();
            e.stopPropagation();
            
            const element = this.currentElement;
            this.stopSelection();
            
            if (this.mode === 'capture') {
                await this.captureElement(element);
            } else if (this.mode === 'paste') {
                await this.pasteToElement(element);
            }
        });

        // ESC 键取消选择
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (this.isSelecting) {
                    this.stopSelection();
                }
                
                // 同时关闭任何打开的面板
                const popup = document.querySelector('.ai-assistant-popup');
                if (popup) {
                    popup.remove();
                }
                
                const overlay = document.querySelector('.ai-assistant-overlay');
                if (overlay) {
                    overlay.remove();
                }
            }
        });
    }

    startSelection() {
        this.isSelecting = true;
        console.log('✅ [Content] 开始选择模式');
        document.body.classList.add('selecting');
        document.body.style.cursor = 'crosshair';
        
        // 阻止面板的点击事件冒泡
        const panel = document.querySelector('.floating-panel');
        if (panel) {
            panel.style.pointerEvents = 'none';
        }

        // 显示用户提示
        this.showUserMessage('请点击想要截图的元素，按 ESC 取消');
    }

    stopSelection() {
        console.log('✅ [Content] 停止选择模式');
        this.isSelecting = false;
        document.body.classList.remove('selecting');
        document.body.style.cursor = 'default';
        
        if (this.currentElement) {
            this.currentElement.classList.remove(this.highlightClass);
            this.currentElement = null;
        }
        
        // 恢复面板的点击事件
        const panel = document.querySelector('.floating-panel');
        if (panel) {
            panel.style.pointerEvents = 'auto';
        }
    }

    updateHighlight(element) {
        if (this.currentElement) {
            this.currentElement.classList.remove(this.highlightClass);
        }
        this.currentElement = element;
        if (element) {
            element.classList.add(this.highlightClass);
        }
    }

    async captureElement(element) {
        if (!element) {
            this.showUserMessage('请选择一个有效的元素', 'error');
            return;
        }

        try {
            console.log('✅ [Content] 开始截图流程');
            
            // 更新状态
            this.updateStatus('⚡ 正在截取精彩瞬间...');
            
            const rect = element.getBoundingClientRect();
            
            // 发送截图请求到 background.js
            const response = await this.sendMessageToBackground({
                action: 'captureVisibleTab',
                data: {
                    rect: {
                        x: rect.x,
                        y: rect.y,
                        width: rect.width,
                        height: rect.height
                    },
                    devicePixelRatio: window.devicePixelRatio
                }
            });

            if (response && response.status === 'success') {
                console.log('✅ [Content] 截图成功，继续流程');
                
                // 等待一小段时间确保剪贴板操作完成
                await new Promise(resolve => setTimeout(resolve, 500));
                
                // 更新状态并继续
                this.updateStatus('🎯 截图完成，正在把图片发给 AI...');
                
                await new Promise(resolve => setTimeout(resolve, 300));
                
                this.updateStatus('⏳ AI 正在绞尽脑汁思考中...');
                
                // 调用 directPaste 打开豆包
                await this.directPaste();
            } else {
                this.updateStatus('❌ 截图失败，请重试');
                this.showUserMessage('截图失败，请重试', 'error');
            }

        } catch (error) {
            console.error('❌ [Content] 截图过程失败:', error);
            this.updateStatus('❌ 截图过程出错');
            this.showUserMessage('截图出错: ' + error.message, 'error');
        }
    }

    async pasteToElement(element) {
        console.log('✅ [Content] 开始粘贴流程');
        
        try {
            // 1. 找到并处理输入框
            const textArea = element.matches('textarea') ? 
                           element : 
                           element.querySelector('textarea[data-testid="chat_input_input"]');
            
            if (!textArea) {
                throw new Error('未找到输入框');
            }

            console.log('✅ [Content] 找到输入框');

            // 2. 粘贴图片
            textArea.focus();
            await this.tryAllPasteMethods(textArea);
            console.log('✅ [Content] 图片粘贴完成');

            // 3. 等待图片上传
            await new Promise(resolve => setTimeout(resolve, 1500));

            // 4. 处理发送按钮
            const sendButton = document.querySelector('button[data-testid="chat_input_send_button"]');
            if (!sendButton) {
                throw new Error('未找到发送按钮');
            }

            // 5. 等待按钮可用并发送
            await this.waitForButtonActive(sendButton);
            await this.triggerSendButton(sendButton);
            
            console.log('✅ [Content] 整个流程执行完成');
            this.showTooltip(element, '图片已成功发送');

        } catch (error) {
            console.error('❌ [Content] 操作失败:', error);
            this.showTooltip(element, '操作失败: ' + error.message);
        }
    }

    async triggerSendButton(button) {
        // 移除所有禁用状态
        button.removeAttribute('disabled');
        button.setAttribute('aria-disabled', 'false');
        button.style.pointerEvents = 'auto';
        button.classList.remove('semi-button-disabled');
        button.classList.remove('semi-button-primary-disabled');

        // 等待DOM更新
        await new Promise(resolve => setTimeout(resolve, 100));

        // 触发点击事件
        const events = ['mousedown', 'mouseup', 'click'];
        for (const eventType of events) {
            const event = new MouseEvent(eventType, {
                view: window,
                bubbles: true,
                cancelable: true,
                buttons: 1
            });
            button.dispatchEvent(event);
        }

        console.log('✅ [Content] 发送按钮已触发');
    }

    async waitForButtonActive(button, timeout = 10000) {
        return new Promise((resolve, reject) => {
            const checkInterval = 100;
            let elapsed = 0;

            const check = () => {
                const isActive = !button.disabled && 
                               button.getAttribute('aria-disabled') === 'false' &&
                               !button.classList.contains('semi-button-disabled');

                if (isActive) {
                    console.log('✅ [Content] 发送按钮已激活');
                    resolve();
                } else if (elapsed >= timeout) {
                    reject(new Error('等待按钮激活超时'));
                } else {
                    elapsed += checkInterval;
                    setTimeout(check, checkInterval);
                }
            };

            check();
        });
    }

    async tryAllPasteMethods(element) {
        try {
            console.log('✅ [Content] 开始尝试粘贴方法...');
            
            // 获取剪贴板内容（在豆包页面中应该有焦点）
            const clipboardItems = await navigator.clipboard.read();
            console.log('✅ [Content] 获取剪贴板内容:', {
                itemCount: clipboardItems.length,
                types: clipboardItems.map(item => item.types)
            });
            
            const imageItem = clipboardItems.find(item => 
                item.types.includes('image/png') || item.types.includes('image/jpeg')
            );
            
            if (!imageItem) {
                throw new Error('剪贴板中没有图片');
            }

            const blobType = imageItem.types.includes('image/png') ? 'image/png' : 'image/jpeg';
            const blob = await imageItem.getType(blobType);
            console.log('✅ [Content] 获取到图片blob:', {
                size: blob.size,
                type: blob.type
            });

            // 使用 DataTransfer 方法
            try {
                console.log('✅ [Content] 尝试方法: DataTransfer with File');
                const dataTransfer = new DataTransfer();
                const file = new File([blob], 'image.png', { type: blob.type });
                dataTransfer.items.add(file);
                
                const pasteEvent = new ClipboardEvent('paste', {
                    bubbles: true,
                    cancelable: true,
                    clipboardData: dataTransfer
                });

                const result = element.dispatchEvent(pasteEvent);
                console.log('✅ [Content] 粘贴事件结果:', result);
                
                if (await this.checkPasteSuccess(element)) {
                    console.log('✅ [Content] 粘贴成功');
                    return;
                }
            } catch (error) {
                console.log('⚠️ [Content] DataTransfer 方法失败:', error);
            }

            throw new Error('所有粘贴方法都失败');
            
        } catch (error) {
            console.error('❌ [Content] 粘贴过程失败:', error);
            throw error;
        }
    }

    checkPasteSuccess(element) {
        return new Promise(resolve => {
            setTimeout(() => {
                const hasContent = element.value !== '' || 
                                 element.innerHTML !== '' || 
                                 element.querySelector('img') !== null;
                resolve(hasContent);
            }, 200);
        });
    }

    showTooltip(element, message) {
        const tooltip = document.createElement('div');
        tooltip.textContent = message;
        tooltip.style.cssText = `
            position: fixed;
            background: rgba(0, 0, 0, 0.85);
            color: white;
            padding: 10px 16px;
            border-radius: 6px;
            font-size: 14px;
            z-index: 999999;
            pointer-events: none;
            max-width: 300px;
            word-wrap: break-word;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        `;

        const rect = element.getBoundingClientRect();
        tooltip.style.left = `${rect.left}px`;
        tooltip.style.top = `${rect.bottom + 8}px`;

        document.body.appendChild(tooltip);

        setTimeout(() => {
            tooltip.style.transition = 'opacity 0.3s';
            tooltip.style.opacity = '0';
            setTimeout(() => {
                if (tooltip.parentNode) {
                    document.body.removeChild(tooltip);
                }
            }, 300);
        }, 3000);
    }

    showUserMessage(message, type = 'info') {
        // 检查是否已存在消息
        let messageDiv = document.getElementById('ai-assistant-message');
        
        if (!messageDiv) {
            messageDiv = document.createElement('div');
            messageDiv.id = 'ai-assistant-message';
            messageDiv.style.cssText = `
                position: fixed;
                top: 20px;
                left: 50%;
                transform: translateX(-50%);
                padding: 12px 24px;
                border-radius: 8px;
                font-size: 14px;
                z-index: 999999;
                transition: all 0.3s ease;
                box-shadow: 0 4px 12px rgba(0,0,0,0.15);
            `;
            document.body.appendChild(messageDiv);
        }

        // 设置样式
        if (type === 'error') {
            messageDiv.style.background = '#fff2f0';
            messageDiv.style.color = '#ff4d4f';
            messageDiv.style.border = '1px solid #ffccc7';
        } else if (type === 'success') {
            messageDiv.style.background = '#f6ffed';
            messageDiv.style.color = '#52c41a';
            messageDiv.style.border = '1px solid #b7eb8f';
        } else {
            messageDiv.style.background = '#e6f7ff';
            messageDiv.style.color = '#1890ff';
            messageDiv.style.border = '1px solid #91d5ff';
        }

        messageDiv.textContent = message;
        messageDiv.style.opacity = '1';

        // 3秒后自动消失
        setTimeout(() => {
            messageDiv.style.opacity = '0';
            setTimeout(() => {
                if (messageDiv.parentNode) {
                    document.body.removeChild(messageDiv);
                }
            }, 300);
        }, 3000);
    }

    async directPaste() {
        try {
            console.log('✅ [Content] 开始粘贴操作，发送 openChatTab 消息');
            
            // 发送消息给 background.js 来创建新标签页
            const response = await this.sendMessageToBackground({
                action: 'openChatTab'
            });

            console.log('✅ [Content] openChatTab 响应:', response);
            
        } catch (error) {
            console.error('❌ [Content] 操作失败:', error);
            this.showUserMessage('操作失败: ' + error.message, 'error');
        }
    }

    // 发送消息到 background.js 的辅助方法
    sendMessageToBackground(message) {
        return new Promise((resolve, reject) => {
            console.log('📤 [Content] 发送消息到 background:', message.action);
            
            chrome.runtime.sendMessage(message, (response) => {
                if (chrome.runtime.lastError) {
                    console.error('❌ [Content] 消息发送失败:', chrome.runtime.lastError);
                    reject(chrome.runtime.lastError);
                } else {
                    console.log('📥 [Content] 收到响应:', response);
                    resolve(response);
                }
            });
        });
    }

    // 添加更新状态的辅助方法
    updateStatus(message) {
        console.log(`📊 [Content] 更新状态: ${message}`);
        
        // 更新浮动面板的状态
        const statusTitle = document.querySelector('.response-container h3');
        if (statusTitle) {
            statusTitle.textContent = message;
            
            // 根据消息类型设置不同的状态样式
            if (message.includes('❌')) {
                statusTitle.className = 'status-error';
            } else if (message.includes('正在把图片发给 AI')) {
                statusTitle.className = 'status-sending';
            } else if (message.includes('正在')) {
                statusTitle.className = 'status-thinking';
            } else if (message.includes('截图完成')) {
                statusTitle.className = 'status-captured';
            } else if (message.includes('完成')) {
                statusTitle.className = 'status-replied';
            } else {
                statusTitle.className = 'status-waiting';
            }
        }
        
        // 同时发送状态更新到 background.js，由它转发到侧边栏
        this.sendMessageToBackground({
            action: 'updateStatus',
            status: this.getStatusType(message),
            text: message
        }).catch(err => {
            // 忽略错误，可能侧边栏未打开
        });
    }

    // 根据消息获取状态类型
    getStatusType(message) {
        if (message.includes('❌')) {
            return 'error';
        } else if (message.includes('正在')) {
            return 'thinking';
        } else if (message.includes('完成') || message.includes('成功')) {
            return 'success';
        }
        return 'waiting';
    }
}

// ==================== 浮动面板创建 ====================
function createFloatingPanel() {
    const panel = document.createElement('div');
    panel.className = 'floating-panel';
    panel.innerHTML = `
        <div class="panel-header">
            <span class="title">AI助手 吾爱ID:hehehero</span>
            <div class="panel-controls">
                <span class="minimize-btn">－</span>
                <span class="close-btn">×</span>
            </div>
        </div>
        <div class="panel-content">
            <div class="panel-controls">
                <button class="panel-button" id="captureBtn">
                    <span>📷</span>截图
                </button>
                <button class="panel-button" id="clearBtn">
                    <span>🗑️</span>清空
                </button>
            </div>
            <div class="response-container">
                <h3 class="status-waiting">🚀 AI 已打满鸡血，等待您的操作...</h3>
                <div id="responseContent"></div>
            </div>
        </div>
    `;

    // 添加清空按钮事件处理
    const clearBtn = panel.querySelector('#clearBtn');
    clearBtn.addEventListener('click', () => {
        // 清空返回内容
        const responseContent = panel.querySelector('#responseContent');
        const statusTitle = panel.querySelector('.response-container h3');
        
        if (responseContent) {
            responseContent.innerHTML = '';
        }
        
        if (statusTitle) {
            statusTitle.textContent = '🚀 AI 已打满鸡血，等待您操作...';
            statusTitle.className = 'status-waiting';
        }
        
        console.log('✅ [Content] 已清空返回内容');
    });

    // 验证按钮是否创建成功
    const captureBtn = panel.querySelector('#captureBtn');
    console.log('✅ [Content] 按钮创建状态:', {
        captureBtn: !!captureBtn,
        clearBtn: !!clearBtn
    });

    // 添加拖动功能
    let isDragging = false;
    let initialX;
    let initialY;

    const header = panel.querySelector('.panel-header');
    
    header.addEventListener('mousedown', e => {
        isDragging = true;
        panel.classList.add('dragging');
        
        const rect = panel.getBoundingClientRect();
        initialX = e.clientX - rect.left;
        initialY = e.clientY - rect.top;
    });

    document.addEventListener('mousemove', e => {
        if (!isDragging) return;
        
        e.preventDefault();
        requestAnimationFrame(() => {
            const x = e.clientX - initialX;
            const y = e.clientY - initialY;
            
            panel.style.left = `${x}px`;
            panel.style.top = `${y}px`;
            panel.style.right = 'auto';
        });
    });

    document.addEventListener('mouseup', () => {
        if (!isDragging) return;
        isDragging = false;
        panel.classList.remove('dragging');
    });

    // 修改按钮事件处理
    panel.querySelector('#captureBtn').addEventListener('click', (e) => {
        e.stopPropagation();
        console.log('✅ [Content] 点击截图按钮');
        
        if (!selector) {
            selector = new ElementSelector();
        }
        
        if (selector.isSelecting) {
            selector.stopSelection();
        }
        selector.mode = 'capture';
        selector.startSelection();
    });

    // 添加最小化/恢复功能
    const minimizeBtn = panel.querySelector('.minimize-btn');
    let isMinimized = false;
    
    minimizeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        isMinimized = !isMinimized;
        panel.classList.toggle('minimized');
        minimizeBtn.textContent = isMinimized ? '＋' : '－';
        
        if (isMinimized && selector && selector.isSelecting) {
            selector.stopSelection();
        }
    });

    // 添加关闭按钮事件处理
    const closeBtn = panel.querySelector('.close-btn');
    closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        panel.remove(); // 移除整个面板
        
        // 如果正在选择，停止选择状态
        if (selector && selector.isSelecting) {
            selector.stopSelection();
        }
    });

    return panel;
}

// ==================== 显示返回内容的函数 ====================
function displayResponse(messageData) {
    console.log('📥 [Content] 显示返回内容:', messageData);
    
    const responseContent = document.querySelector('#responseContent');
    const titleElement = document.querySelector('.response-container h3');
    
    if (titleElement) {
        if (messageData.status === 'thinking') {
            titleElement.textContent = 'AI 正在绞尽脑汁思考中....';
            titleElement.className = 'status-thinking';
        } else if (messageData.status === 'replied') {
            titleElement.textContent = 'AI 给了你一个敷衍的回复！';
            titleElement.className = 'status-replied';
        }
    }
    
    if (responseContent && messageData.text) {
        // 格式化显示内容
        const formattedContent = `
            <div class="response-time">
                <span class="time-label">时间：</span>
                <span class="time-value">${messageData.time || new Date().toLocaleString()}</span>
            </div>
            <div class="response-text">
                <h4>返回内容：</h4>
                <pre>${messageData.text}</pre>
                <button class="expand-btn">展开全部</button>
            </div>
        `;
        
        responseContent.innerHTML = formattedContent;

        // 添加展开/收起功能
        const container = document.querySelector('.response-container');
        const expandBtn = responseContent.querySelector('.expand-btn');
        
        if (expandBtn) {
            expandBtn.addEventListener('click', () => {
                const isExpanded = container.classList.toggle('expanded');
                expandBtn.textContent = isExpanded ? '收起内容' : '展开全部';
            });

            // 检查内容高度，决定是否显示展开按钮
            const content = responseContent.querySelector('.response-text');
            if (content && content.scrollHeight <= (container.clientHeight - 40)) {
                expandBtn.style.display = 'none';
            }
        }
    }
}

// ==================== 统一消息监听器 ====================
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('📥 [Content] 收到消息:', request.action);

    // 显示浮动面板
    if (request.action === 'showPopup') {
        const existingPanel = document.querySelector('.floating-panel');
        if (existingPanel) {
            existingPanel.style.opacity = '1';
            existingPanel.style.visibility = 'visible';
            if (existingPanel.classList.contains('minimized')) {
                existingPanel.classList.remove('minimized');
                const minimizeBtn = existingPanel.querySelector('.minimize-btn');
                if (minimizeBtn) {
                    minimizeBtn.textContent = '－';
                }
            }
            sendResponse({ status: 'success' });
            return true;
        }
        
        console.log('✅ [Content] 创建浮动面板');
        const panel = createFloatingPanel();
        document.body.appendChild(panel);
        sendResponse({ status: 'success' });
        return true;
    }

    // 开始截图
    if (request.action === 'startCapture') {
        console.log('✅ [Content] 收到开始截图消息');
        
        if (!selector) {
            selector = new ElementSelector();
        }
        
        selector.mode = 'capture';
        selector.startSelection();
        sendResponse({ status: 'success' });
        return true;
    }

    // 开始粘贴
    if (request.action === 'startPaste') {
        console.log('✅ [Content] 收到开始粘贴消息');
        
        if (!selector) {
            selector = new ElementSelector();
        }
        
        if (!selector.isPasting) {
            selector.directPaste();
        }
        sendResponse({ status: 'success' });
        return true;
    }

    // 显示 AI 回复
    if (request.action === 'displayResponse') {
        console.log('✅ [Content] 收到答复内容:', request.data);
        displayResponse(request.data);
        sendResponse({ status: 'success' });
        return true;
    }

    // 清空内容
    if (request.action === 'clearContent') {
        const responseContent = document.querySelector('#responseContent');
        const statusTitle = document.querySelector('.response-container h3');
        
        if (responseContent) {
            responseContent.innerHTML = '';
        }
        
        if (statusTitle) {
            statusTitle.textContent = '🚀 AI 已打满鸡血，等待您操作...';
            statusTitle.className = 'status-waiting';
        }
        
        console.log('✅ [Content] 已清空浮动面板内容');
        sendResponse({ status: 'success' });
        return true;
    }

    // 获取提示文本
    if (request.action === 'getPromptText') {
        const promptInput = document.querySelector('#promptInput');
        sendResponse(promptInput ? promptInput.value : null);
        return true;
    }

    return false;
});

// ==================== 初始化 ====================
// 确保只初始化一次
if (!isInitialized) {
    isInitialized = true;
    console.log('✅ [Content] AI助手 content script 已加载');
    
    // 延迟初始化选择器，确保 DOM 已加载
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            selector = new ElementSelector();
        });
    } else {
        selector = new ElementSelector();
    }
}
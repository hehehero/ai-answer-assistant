// ============================================================
// AI 详细日志工具函数
// ============================================================
const Logger = {
    // 日志前缀
    prefix: '📋 [Content]',
    
    // 信息日志
    info: function(message, data = null) {
        if (data) {
            console.log(`${this.prefix} ℹ️  ${message}`, data);
        } else {
            console.log(`${this.prefix} ℹ️  ${message}`);
        }
    },
    
    // 成功日志
    success: function(message, data = null) {
        if (data) {
            console.log(`${this.prefix} ✅ ${message}`, data);
        } else {
            console.log(`${this.prefix} ✅ ${message}`);
        }
    },
    
    // 警告日志
    warn: function(message, data = null) {
        if (data) {
            console.warn(`${this.prefix} ⚠️  ${message}`, data);
        } else {
            console.warn(`${this.prefix} ⚠️  ${message}`);
        }
    },
    
    // 错误日志
    error: function(message, error = null) {
        console.error(`${this.prefix} ❌ ${message}`);
        if (error) {
            console.error(`${this.prefix}    错误类型:`, error.constructor.name);
            console.error(`${this.prefix}    错误消息:`, error.message);
            console.error(`${this.prefix}    错误堆栈:`, error.stack);
            if (error.name) console.error(`${this.prefix}    错误名称:`, error.name);
            if (error.code) console.error(`${this.prefix}    错误代码:`, error.code);
        }
    },
    
    // 开始标记
    start: function(stepName) {
        console.log(`\n${this.prefix} ========================================`);
        console.log(`${this.prefix} 🚀 开始: ${stepName}`);
        console.log(`${this.prefix} ========================================`);
    },
    
    // 结束标记
    end: function(stepName, success = true) {
        const status = success ? '✅ 成功' : '❌ 失败';
        console.log(`\n${this.prefix} ========================================`);
        console.log(`${this.prefix} 🏁 结束: ${stepName} [${status}]`);
        console.log(`${this.prefix} ========================================\n`);
    },
    
    // 步骤标记
    step: function(stepNumber, description) {
        console.log(`${this.prefix} 🔹 步骤 ${stepNumber}: ${description}`);
    }
};

// ============================================================
// 浏览器检测
// ============================================================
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
Logger.info(`当前浏览器: ${browserType}`);
Logger.info(`用户代理: ${navigator.userAgent}`);

// ============================================================
// 全局状态管理
// ============================================================
let selector = null;
let isInitialized = false;

// ============================================================
// ElementSelector 类
// ============================================================
class ElementSelector {
    constructor() {
        Logger.start('ElementSelector 构造函数');
        
        this.isSelecting = false;
        this.currentElement = null;
        this.highlightClass = 'screenshot-highlight';
        this.mode = 'capture';
        this.isPasting = false;
        
        try {
            this.init();
            Logger.success('ElementSelector 初始化完成');
        } catch (error) {
            Logger.error('ElementSelector 初始化失败', error);
        }
        
        Logger.end('ElementSelector 构造函数', true);
    }

    init() {
        Logger.step('1', '绑定事件监听器');
        
        try {
            // 鼠标移动事件
            document.addEventListener('mousemove', (e) => {
                if (!this.isSelecting) return;
                
                const element = document.elementFromPoint(e.clientX, e.clientY);
                if (element === this.currentElement) return;
                
                this.updateHighlight(element);
            });
            Logger.success('鼠标移动事件绑定完成');

            // 点击事件
            document.addEventListener('click', async (e) => {
                if (!this.isSelecting) return;
                
                Logger.start('元素点击事件');
                
                e.preventDefault();
                e.stopPropagation();
                
                const element = this.currentElement;
                this.stopSelection();
                
                if (this.mode === 'capture') {
                    Logger.step('1', '处理截图模式');
                    await this.captureElement(element);
                } else if (this.mode === 'paste') {
                    Logger.step('1', '处理粘贴模式');
                    await this.pasteToElement(element);
                }
                
                Logger.end('元素点击事件', true);
            });
            Logger.success('点击事件绑定完成');

            // ESC 键取消选择
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    Logger.info('用户按下 ESC 键');
                    
                    if (this.isSelecting) {
                        this.stopSelection();
                        Logger.success('已停止选择模式');
                    }
                    
                    // 同时关闭任何打开的面板
                    const popup = document.querySelector('.ai-assistant-popup');
                    if (popup) {
                        popup.remove();
                        Logger.success('已关闭弹窗');
                    }
                    
                    const overlay = document.querySelector('.ai-assistant-overlay');
                    if (overlay) {
                        overlay.remove();
                        Logger.success('已关闭遮罩层');
                    }
                }
            });
            Logger.success('键盘事件绑定完成');
            
        } catch (error) {
            Logger.error('事件监听器绑定失败', error);
            throw error;
        }
    }

    startSelection() {
        Logger.start('startSelection');
        
        try {
            this.isSelecting = true;
            Logger.info('开始选择模式');
            Logger.info('当前模式:', this.mode);
            
            document.body.classList.add('selecting');
            document.body.style.cursor = 'crosshair';
            
            // 阻止面板的点击事件冒泡
            const panel = document.querySelector('.floating-panel');
            if (panel) {
                panel.style.pointerEvents = 'none';
                Logger.success('已禁用浮动面板的点击事件');
            }

            // 显示用户提示
            this.showUserMessage('请点击想要截图的元素，按 ESC 取消');
            
            Logger.end('startSelection', true);
        } catch (error) {
            Logger.error('开始选择模式失败', error);
            Logger.end('startSelection', false);
        }
    }

    stopSelection() {
        Logger.start('stopSelection');
        
        try {
            Logger.info('停止选择模式');
            this.isSelecting = false;
            
            document.body.classList.remove('selecting');
            document.body.style.cursor = 'default';
            
            if (this.currentElement) {
                this.currentElement.classList.remove(this.highlightClass);
                Logger.success('已移除元素高亮');
                this.currentElement = null;
            }
            
            // 恢复面板的点击事件
            const panel = document.querySelector('.floating-panel');
            if (panel) {
                panel.style.pointerEvents = 'auto';
                Logger.success('已恢复浮动面板的点击事件');
            }
            
            Logger.end('stopSelection', true);
        } catch (error) {
            Logger.error('停止选择模式失败', error);
            Logger.end('stopSelection', false);
        }
    }

    updateHighlight(element) {
        try {
            if (this.currentElement) {
                this.currentElement.classList.remove(this.highlightClass);
            }
            this.currentElement = element;
            if (element) {
                element.classList.add(this.highlightClass);
                Logger.info(`高亮元素: ${element.tagName} (${element.className || '无类名'}`);
            }
        } catch (error) {
            Logger.error('更新高亮失败', error);
        }
    }

    async captureElement(element) {
        Logger.start('captureElement - 截图元素');
        
        if (!element) {
            Logger.error('元素为空');
            this.showUserMessage('请选择一个有效的元素', 'error');
            Logger.end('captureElement', false);
            return;
        }

        try {
            Logger.step('1', '获取元素信息');
            const rect = element.getBoundingClientRect();
            Logger.info('元素边界信息:', {
                x: rect.x,
                y: rect.y,
                width: rect.width,
                height: rect.height
            });
            Logger.info('设备像素比:', window.devicePixelRatio);
            Logger.info('元素标签:', element.tagName);
            Logger.info('元素类名:', element.className);

            // 更新状态
            this.updateStatus('⚡ 正在截取精彩瞬间...');

            Logger.step('2', '发送截图请求到 background.js');
            const message = {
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
            };
            Logger.info('发送的消息:', JSON.stringify(message, null, 2));

            // 发送截图请求到 background.js
            Logger.step('3', '等待 background.js 响应');
            const response = await this.sendMessageToBackground(message);
            Logger.success('收到 background.js 响应:', response);

            if (response && response.status === 'success') {
                Logger.step('4', '截图成功，继续流程');
                this.updateStatus('🎯 截图完成，正在把图片发给 AI...');
                
                // 等待一小段时间确保剪贴板操作完成
                Logger.step('5', '等待 500ms 确保剪贴板操作完成');
                await new Promise(resolve => setTimeout(resolve, 500));
                
                this.updateStatus('⏳ AI 正在绞尽脑汁思考中...');
                
                // 调用 directPaste 打开豆包
                Logger.step('6', '调用 directPaste 打开豆包');
                await this.directPaste();
                
                Logger.end('captureElement', true);
            } else {
                Logger.step('4', '截图失败');
                Logger.error('background.js 返回失败:', response);
                this.updateStatus('❌ 截图失败，请重试');
                this.showUserMessage('截图失败，请重试', 'error');
                
                if (response && response.error) {
                    this.showUserMessage('错误详情: ' + response.error, 'error');
                }
                
                Logger.end('captureElement', false);
            }

        } catch (error) {
            Logger.error('截图过程异常', error);
            this.updateStatus('❌ 截图过程出错');
            this.showUserMessage('截图出错: ' + error.message, 'error');
            Logger.end('captureElement', false);
        }
    }

    async pasteToElement(element) {
        Logger.start('pasteToElement - 粘贴到元素');
        
        try {
            Logger.step('1', '查找输入框');
            
            // 1. 找到并处理输入框
            const textArea = element.matches('textarea') ? 
                           element : 
                           element.querySelector('textarea[data-testid="chat_input_input"]');
            
            if (!textArea) {
                Logger.error('未找到输入框');
                throw new Error('未找到输入框');
            }

            Logger.success('找到输入框:', textArea);

            // 2. 粘贴图片
            Logger.step('2', '粘贴图片');
            textArea.focus();
            await this.tryAllPasteMethods(textArea);
            Logger.success('图片粘贴完成');

            // 3. 等待图片上传
            Logger.step('3', '等待 1500ms 让图片上传');
            await new Promise(resolve => setTimeout(resolve, 1500));

            // 4. 处理发送按钮
            Logger.step('4', '查找发送按钮');
            const sendButton = document.querySelector('button[data-testid="chat_input_send_button"]');
            if (!sendButton) {
                Logger.error('未找到发送按钮');
                throw new Error('未找到发送按钮');
            }
            Logger.success('找到发送按钮:', sendButton);

            // 5. 等待按钮可用并发送
            Logger.step('5', '等待按钮可用并发送');
            await this.waitForButtonActive(sendButton);
            await this.triggerSendButton(sendButton);
            
            Logger.success('整个流程执行完成');
            this.showTooltip(element, '图片已成功发送');
            
            Logger.end('pasteToElement', true);

        } catch (error) {
            Logger.error('粘贴操作失败', error);
            this.showTooltip(element, '操作失败: ' + error.message);
            Logger.end('pasteToElement', false);
        }
    }

    async triggerSendButton(button) {
        Logger.start('triggerSendButton - 触发发送按钮');
        
        try {
            Logger.step('1', '移除按钮禁用状态');
            
            // 移除所有禁用状态
            button.removeAttribute('disabled');
            button.setAttribute('aria-disabled', 'false');
            button.style.pointerEvents = 'auto';
            button.classList.remove('semi-button-disabled');
            button.classList.remove('semi-button-primary-disabled');

            Logger.step('2', '等待 100ms 让 DOM 更新');
            await new Promise(resolve => setTimeout(resolve, 100));

            // 触发点击事件
            Logger.step('3', '触发点击事件');
            const events = ['mousedown', 'mouseup', 'click'];
            for (const eventType of events) {
                const event = new MouseEvent(eventType, {
                    view: window,
                    bubbles: true,
                    cancelable: true,
                    buttons: 1
                });
                button.dispatchEvent(event);
                Logger.info(`已触发事件: ${eventType}`);
            }

            Logger.success('发送按钮已触发');
            Logger.end('triggerSendButton', true);
            
        } catch (error) {
            Logger.error('触发发送按钮失败', error);
            Logger.end('triggerSendButton', false);
            throw error;
        }
    }

    async waitForButtonActive(button, timeout = 10000) {
        Logger.start('waitForButtonActive - 等待按钮激活');
        Logger.info(`超时时间: ${timeout}ms`);
        
        return new Promise((resolve, reject) => {
            const checkInterval = 100;
            let elapsed = 0;
            let checkCount = 0;

            const check = () => {
                checkCount++;
                const isActive = !button.disabled && 
                               button.getAttribute('aria-disabled') === 'false' &&
                               !button.classList.contains('semi-button-disabled');

                Logger.step(checkCount, `检查按钮状态: disabled=${button.disabled}, aria-disabled=${button.getAttribute('aria-disabled')}, has-class=${button.classList.contains('semi-button-disabled')}`);

                if (isActive) {
                    Logger.success('发送按钮已激活');
                    Logger.end('waitForButtonActive', true);
                    resolve();
                } else if (elapsed >= timeout) {
                    Logger.error('等待按钮激活超时');
                    Logger.end('waitForButtonActive', false);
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
        Logger.start('tryAllPasteMethods - 尝试所有粘贴方法');
        
        try {
            Logger.step('1', '获取剪贴板内容');
            
            // 获取剪贴板内容（在豆包页面中应该有焦点）
            const clipboardItems = await navigator.clipboard.read();
            Logger.info(`剪贴板项目数量: ${clipboardItems.length}`);
            clipboardItems.forEach((item, index) => {
                Logger.info(`项目 ${index} 类型:`, item.types);
            });
            
            const imageItem = clipboardItems.find(item => 
                item.types.includes('image/png') || item.types.includes('image/jpeg')
            );
            
            if (!imageItem) {
                Logger.error('剪贴板中没有图片');
                throw new Error('剪贴板中没有图片');
            }

            const blobType = imageItem.types.includes('image/png') ? 'image/png' : 'image/jpeg';
            const blob = await imageItem.getType(blobType);
            Logger.info('获取到图片blob:', {
                size: blob.size,
                type: blob.type
            });

            // 使用 DataTransfer 方法
            Logger.step('2', '尝试 DataTransfer 方法');
            try {
                Logger.info('创建 DataTransfer 对象');
                const dataTransfer = new DataTransfer();
                const file = new File([blob], 'image.png', { type: blob.type });
                dataTransfer.items.add(file);
                
                const pasteEvent = new ClipboardEvent('paste', {
                    bubbles: true,
                    cancelable: true,
                    clipboardData: dataTransfer
                });

                const result = element.dispatchEvent(pasteEvent);
                Logger.info(`粘贴事件分发结果: ${result}`);
                
                if (await this.checkPasteSuccess(element)) {
                    Logger.success('粘贴成功');
                    Logger.end('tryAllPasteMethods', true);
                    return;
                } else {
                    Logger.warn('粘贴事件分发后检查失败');
                }
            } catch (error) {
                Logger.warn('DataTransfer 方法失败', error);
            }

            Logger.error('所有粘贴方法都失败');
            Logger.end('tryAllPasteMethods', false);
            throw new Error('所有粘贴方法都失败');
            
        } catch (error) {
            Logger.error('粘贴过程失败', error);
            Logger.end('tryAllPasteMethods', false);
            throw error;
        }
    }

    checkPasteSuccess(element) {
        Logger.start('checkPasteSuccess - 检查粘贴是否成功');
        
        return new Promise(resolve => {
            setTimeout(() => {
                const hasContent = element.value !== '' || 
                                 element.innerHTML !== '' || 
                                 element.querySelector('img') !== null;
                
                Logger.info(`检查结果: value=${!!element.value}, innerHTML=${element.innerHTML ? '有内容' : '空'}, img=${!!element.querySelector('img')}`);
                
                if (hasContent) {
                    Logger.success('粘贴成功');
                    Logger.end('checkPasteSuccess', true);
                } else {
                    Logger.warn('粘贴失败，元素为空');
                    Logger.end('checkPasteSuccess', false);
                }
                
                resolve(hasContent);
            }, 200);
        });
    }

    showTooltip(element, message) {
        Logger.info(`显示提示: ${message}`);
        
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
        Logger.info(`显示用户消息 [${type}]: ${message}`);
        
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
        Logger.start('directPaste - 直接粘贴');
        
        try {
            Logger.step('1', '发送 openChatTab 消息到 background.js');
            
            // 发送消息给 background.js 来创建新标签页
            const message = { action: 'openChatTab' };
            Logger.info('发送的消息:', message);
            
            const response = await this.sendMessageToBackground(message);
            
            Logger.success('收到响应:', response);
            Logger.end('directPaste', true);
            
        } catch (error) {
            Logger.error('操作失败', error);
            this.showUserMessage('操作失败: ' + error.message, 'error');
            Logger.end('directPaste', false);
        }
    }

    // 发送消息到 background.js 的辅助方法
    sendMessageToBackground(message) {
        Logger.start('sendMessageToBackground');
        Logger.info('发送消息:', JSON.stringify(message, null, 2));
        
        return new Promise((resolve, reject) => {
            const startTime = Date.now();
            
            // 设置超时
            const timeoutId = setTimeout(() => {
                const error = new Error(`消息发送超时 (3000ms)');
                Logger.error('消息发送超时', error);
                reject(error);
            }, 3000);
            
            chrome.runtime.sendMessage(message, (response) => {
                const elapsedTime = Date.now() - startTime;
                clearTimeout(timeoutId);
                
                if (chrome.runtime.lastError) {
                    Logger.error('消息发送失败', chrome.runtime.lastError);
                    Logger.info(`耗时: ${elapsedTime}ms`);
                    reject(chrome.runtime.lastError);
                } else {
                    Logger.success('消息发送成功');
                    Logger.info(`耗时: ${elapsedTime}ms`);
                    Logger.info('响应:', response);
                    resolve(response);
                }
            });
        });
    }

    // 添加更新状态的辅助方法
    updateStatus(message) {
        Logger.step('状态更新', message);
        
        // 更新浮动面板的状态
        const statusTitle = document.querySelector('.response-container h3');
        if (statusTitle) {
            statusTitle.textContent = message;
            Logger.info(`已更新浮动面板状态标题`);
            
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
        Logger.step('发送状态更新到 background.js');
        this.sendMessageToBackground({
            action: 'updateStatus',
            status: this.getStatusType(message),
            text: message
        }).catch(err => {
            Logger.warn('发送状态更新失败（可能侧边栏未打开）', err);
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

// ============================================================
// 浮动面板创建
// ============================================================
function createFloatingPanel() {
    Logger.start('createFloatingPanel - 创建浮动面板');
    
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
        Logger.info('用户点击清空按钮');
        
        // 清空返回内容
        const responseContent = panel.querySelector('#responseContent');
        const statusTitle = panel.querySelector('.response-container h3');
        
        if (responseContent) {
            responseContent.innerHTML = '';
            Logger.success('已清空响应内容');
        }
        
        if (statusTitle) {
            statusTitle.textContent = '🚀 AI 已打满鸡血，等待您操作...';
            statusTitle.className = 'status-waiting';
        }
        
        Logger.success('已清空返回内容');
    });

    // 验证按钮是否创建成功
    const captureBtn = panel.querySelector('#captureBtn');
    Logger.info('按钮创建状态:', {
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
        Logger.info('用户点击截图按钮');
        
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
        Logger.info('用户点击最小化按钮');
        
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
        Logger.info('用户点击关闭按钮');
        
        panel.remove(); // 移除整个面板
        
        // 如果正在选择，停止选择状态
        if (selector && selector.isSelecting) {
            selector.stopSelection();
        }
    });

    Logger.success('浮动面板创建完成');
    Logger.end('createFloatingPanel', true);
    
    return panel;
}

// ============================================================
// 显示返回内容的函数
// ============================================================
function displayResponse(messageData) {
    Logger.start('displayResponse - 显示响应');
    Logger.info('消息数据:', messageData);
    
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
        Logger.step('1', '格式化显示内容');
        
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
    
    Logger.success('响应显示完成');
    Logger.end('displayResponse', true);
}

// ============================================================
// 统一消息监听器
// ============================================================
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    Logger.start('收到消息');
    Logger.info('消息内容:', JSON.stringify(request, null, 2));
    Logger.info('发送者:', sender);

    // 显示浮动面板
    if (request.action === 'showPopup') {
        Logger.step('1', '处理 showPopup');
        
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
            Logger.success('已显示现有的浮动面板');
            sendResponse({ status: 'success' });
            Logger.end('收到消息', true);
            return true;
        }
        
        Logger.success('创建新的浮动面板');
        const panel = createFloatingPanel();
        document.body.appendChild(panel);
        sendResponse({ status: 'success' });
        Logger.end('收到消息', true);
        return true;
    }

    // 开始截图
    if (request.action === 'startCapture') {
        Logger.step('1', '处理 startCapture');
        
        if (!selector) {
            selector = new ElementSelector();
        }
        
        selector.mode = 'capture';
        selector.startSelection();
        sendResponse({ status: 'success' });
        Logger.end('收到消息', true);
        return true;
    }

    // 开始粘贴
    if (request.action === 'startPaste') {
        Logger.step('1', '处理 startPaste');
        
        if (!selector) {
            selector = new ElementSelector();
        }
        
        if (!selector.isPasting) {
            selector.directPaste();
        }
        sendResponse({ status: 'success' });
        Logger.end('收到消息', true);
        return true;
    }

    // 显示 AI 回复
    if (request.action === 'displayResponse') {
        Logger.step('1', '处理 displayResponse');
        displayResponse(request.data);
        sendResponse({ status: 'success' });
        Logger.end('收到消息', true);
        return true;
    }

    // 清空内容
    if (request.action === 'clearContent') {
        Logger.step('1', '处理 clearContent');
        
        const responseContent = document.querySelector('#responseContent');
        const statusTitle = document.querySelector('.response-container h3');
        
        if (responseContent) {
            responseContent.innerHTML = '';
        }
        
        if (statusTitle) {
            statusTitle.textContent = '🚀 AI 已打满鸡血，等待您操作...';
            statusTitle.className = 'status-waiting';
        }
        
        Logger.success('已清空浮动面板内容');
        sendResponse({ status: 'success' });
        Logger.end('收到消息', true);
        return true;
    }

    // 获取提示文本
    if (request.action === 'getPromptText') {
        Logger.step('1', '处理 getPromptText');
        
        const promptInput = document.querySelector('#promptInput');
        sendResponse(promptInput ? promptInput.value : null);
        Logger.end('收到消息', true);
        return true;
    }

    Logger.warn('未处理的消息类型:', request.action);
    Logger.end('收到消息', false);
    return false;
});

// ============================================================
// 初始化
// ============================================================
Logger.start('Content Script 初始化');

// 确保只初始化一次
if (!isInitialized) {
    isInitialized = true;
    Logger.success('AI助手 content script 已加载');
    
    // 延迟初始化选择器，确保 DOM 已加载
    if (document.readyState === 'loading') {
        Logger.info('DOM 正在加载，等待 DOMContentLoaded 事件');
        document.addEventListener('DOMContentLoaded', () => {
            selector = new ElementSelector();
        });
    } else {
        Logger.info('DOM 已加载，直接初始化选择器');
        selector = new ElementSelector();
    }
} else {
    Logger.warn('Content Script 已经初始化过了，跳过重复初始化');
}

Logger.end('Content Script 初始化', true);
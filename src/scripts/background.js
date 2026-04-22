// ============================================================
// AI 详细日志工具函数
// ============================================================
const Logger = {
    prefix: '🔧 [Background]',
    
    info: function(message, data = null) {
        if (data) {
            console.log(`${this.prefix} ℹ️  ${message}`, data);
        } else {
            console.log(`${this.prefix} ℹ️  ${message}`);
        }
    },
    
    success: function(message, data = null) {
        if (data) {
            console.log(`${this.prefix} ✅ ${message}`, data);
        } else {
            console.log(`${this.prefix} ✅ ${message}`);
        }
    },
    
    warn: function(message, data = null) {
        if (data) {
            console.warn(`${this.prefix} ⚠️  ${message}`, data);
        } else {
            console.warn(`${this.prefix} ⚠️  ${message}`);
        }
    },
    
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
    
    start: function(stepName) {
        console.log(`\n${this.prefix} ========================================`);
        console.log(`${this.prefix} 🚀 开始: ${stepName}`);
        console.log(`${this.prefix} ========================================`);
    },
    
    end: function(stepName, success = true) {
        const status = success ? '✅ 成功' : '❌ 失败';
        console.log(`\n${this.prefix} ========================================`);
        console.log(`${this.prefix} 🏁 结束: ${stepName} [${status}]`);
        console.log(`${this.prefix} ========================================\n`);
    },
    
    step: function(stepNumber, description) {
        console.log(`${this.prefix} 🔹 步骤 ${stepNumber}: ${description}`);
    }
};

// ============================================================
// 全局状态管理
// ============================================================
let screenshotData = null;
let chatTabId = null;
let sidebarReady = false;
let extensionWindowId = null;

const CONFIG = {
    MESSAGE_TIMEOUT: 40000,
    MAX_RETRIES: 3,
    RETRY_DELAY: 2000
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
// 侧边栏通信函数
// ============================================================
function sendToSidebar(message) {
    Logger.start('sendToSidebar');
    Logger.info('发送消息:', JSON.stringify(message, null, 2));
    
    chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
            Logger.warn('侧边栏可能未打开:', chrome.runtime.lastError.message);
        } else {
            Logger.success('消息已送达侧边栏');
        }
        Logger.end('sendToSidebar', !chrome.runtime.lastError);
    });
}

function updateSidebarStatus(status, text) {
    Logger.step('状态更新', `${status} - ${text}`);
    sendToSidebar({
        action: 'updateStatus',
        status: status,
        text: text
    });
}

function displayResponseInSidebar(data) {
    Logger.start('displayResponseInSidebar');
    Logger.info('回复数据:', data);
    sendToSidebar({
        action: 'displayResponse',
        data: data
    });
    Logger.end('displayResponseInSidebar', true);
}

function displayErrorInSidebar(message) {
    Logger.start('displayErrorInSidebar');
    Logger.error('错误消息:', message);
    sendToSidebar({
        action: 'displayError',
        data: { message: message }
    });
    Logger.end('displayErrorInSidebar', false);
}

// ============================================================
// 核心功能函数
// ============================================================
function isValidResponse(data) {
    Logger.start('isValidResponse');
    Logger.info('检查数据:', data);
    
    const result = data && 
           data.text && 
           data.text.trim().length > 0 && 
           !data.text.includes('请求太快') && 
           !data.text.includes('服务器错误') &&
           !data.text.includes('正在思考') &&
           !data.text.includes('正在输入') &&
           data.text.trim().length > 10 &&
           (data.text.endsWith('.') || 
            data.text.endsWith('。') || 
            data.text.endsWith('!') || 
            data.text.endsWith('！') ||
            data.text.endsWith('?') || 
            data.text.endsWith('？'));
    
    Logger.info('验证结果:', result);
    Logger.end('isValidResponse', result);
    return result;
}

async function captureAndCrop(data) {
    Logger.start('captureAndCrop - 截图和裁剪');
    
    try {
        Logger.step('1', '更新状态：正在截取精彩瞬间...');
        updateSidebarStatus('thinking', '⚡ 正在截取精彩瞬间...');

        Logger.step('2', '调用 chrome.tabs.captureVisibleTab');
        Logger.info('截图参数:', data);
        
        const screenshot = await chrome.tabs.captureVisibleTab(null, {
            format: 'png'
        });
        
        Logger.success('截图成功');
        Logger.info('截图数据长度:', screenshot ? screenshot.length : 0);

        Logger.step('3', '在 background.js 中处理图片');
        await processImageInBackground(screenshot, data);
        
        Logger.success('截图和裁剪完成');
        Logger.end('captureAndCrop', true);
        
    } catch (error) {
        Logger.error('截图失败', error);
        updateSidebarStatus('error', '❌ 截图失败，请重试');
        Logger.end('captureAndCrop', false);
        throw error;
    }
}

async function processImageInBackground(screenshot, data) {
    Logger.start('processImageInBackground - 后台处理图片');
    
    return new Promise(async (resolve, reject) => {
        try {
            Logger.step('1', '创建 Image 对象');
            const img = new Image();
            
            img.onload = async () => {
                try {
                    Logger.success('图片加载完成');
                    Logger.info('图片尺寸:', { width: img.width, height: img.height });

                    Logger.step('2', '创建 Canvas 并裁剪图片');
                    const canvas = document.createElement('canvas');
                    canvas.width = data.rect.width * data.devicePixelRatio;
                    canvas.height = data.rect.height * data.devicePixelRatio;
                    const ctx = canvas.getContext('2d');

                    Logger.info('裁剪参数:', {
                        sourceX: data.rect.x * data.devicePixelRatio,
                        sourceY: data.rect.y * data.devicePixelRatio,
                        sourceWidth: data.rect.width * data.devicePixelRatio,
                        sourceHeight: data.rect.height * data.devicePixelRatio,
                        destWidth: data.rect.width * data.devicePixelRatio,
                        destHeight: data.rect.height * data.devicePixelRatio
                    });

                    // 裁剪指定区域
                    ctx.drawImage(img,
                        data.rect.x * data.devicePixelRatio,
                        data.rect.y * data.devicePixelRatio,
                        data.rect.width * data.devicePixelRatio,
                        data.rect.height * data.devicePixelRatio,
                        0, 0,
                        data.rect.width * data.devicePixelRatio,
                        data.rect.height * data.devicePixelRatio
                    );

                    Logger.success('图片裁剪完成');
                    Logger.info('Canvas 尺寸:', { width: canvas.width, height: canvas.height });

                    Logger.step('3', '转换为 Blob');
                    canvas.toBlob(async (blob) => {
                        try {
                            if (!blob) {
                                throw new Error('Canvas 转换为 Blob 失败');
                            }
                            
                            Logger.success('Blob 创建成功');
                            Logger.info('Blob 信息:', { size: blob.size, type: blob.type });

                            Logger.step('4', '写入剪贴板');
                            Logger.info('检查 navigator.clipboard 是否可用:', !!navigator.clipboard);
                            Logger.info('检查 navigator.clipboard.write 是否可用:', !!(navigator.clipboard && navigator.clipboard.write));
                            
                            try {
                                // 写入剪贴板（在 background.js 中执行，有正确的权限）
                                const clipboardItem = new ClipboardItem({
                                    [blob.type]: blob
                                });
                                
                                Logger.info('ClipboardItem 创建成功');
                                Logger.info('ClipboardItem 类型:', clipboardItem.types);
                                
                                await navigator.clipboard.write([clipboardItem]);
                                Logger.success('已成功写入剪贴板');
                                
                            } catch (clipboardErr) {
                                Logger.error('写入剪贴板失败', clipboardErr);
                                Logger.warn('继续执行流程，不中断');
                                // 不抛出错误，继续执行
                            }

                            Logger.step('5', '更新状态并通知 content.js');
                            updateSidebarStatus('thinking', '🎯 截图完成，正在把图片发给 AI...');

                            // 通知 content.js 截图已保存
                            Logger.step('6', '获取当前活动标签页');
                            const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
                            
                            if (tabs[0]) {
                                Logger.info('找到活动标签页:', { id: tabs[0].id, url: tabs[0].url });
                                
                                Logger.step('7', '发送 screenshotSaved 消息到 content.js');
                                try {
                                    const response = await chrome.tabs.sendMessage(tabs[0].id, { 
                                        action: 'screenshotSaved',
                                        success: true 
                                    });
                                    Logger.success('消息发送成功，响应:', response);
                                } catch (msgErr) {
                                    Logger.warn('发送消息到 content.js 失败（可能 content script 未注入）', msgErr);
                                    // 不抛出错误
                                }
                            } else {
                                Logger.warn('未找到活动标签页');
                            }

                            Logger.success('图片处理完成');
                            Logger.end('processImageInBackground', true);
                            resolve();
                            
                        } catch (err) {
                            Logger.error('处理 Blob 失败', err);
                            updateSidebarStatus('error', '❌ 处理图片失败');
                            
                            // 尝试通知 content.js
                            try {
                                const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
                                if (tabs[0]) {
                                    await chrome.tabs.sendMessage(tabs[0].id, { 
                                        action: 'screenshotSaved',
                                        success: false,
                                        error: err.message
                                    });
                                }
                            } catch (msgErr) {
                                // 忽略
                            }
                            
                            Logger.end('processImageInBackground', false);
                            reject(err);
                        }
                    }, 'image/png');
                    
                } catch (error) {
                    Logger.error('图片处理过程失败', error);
                    Logger.end('processImageInBackground', false);
                    reject(error);
                }
            };
            
            img.onerror = (error) => {
                Logger.error('图片加载失败', error);
                Logger.end('processImageInBackground', false);
                reject(new Error('图片加载失败'));
            };
            
            Logger.step('1.1', '设置图片源');
            img.src = screenshot;
            
        } catch (error) {
            Logger.error('processImageInBackground 失败', error);
            Logger.end('processImageInBackground', false);
            reject(error);
        }
    });
}

function createNewChatTab(retryCount = 0) {
    Logger.start('createNewChatTab - 创建新聊天标签页');
    Logger.info('重试次数:', retryCount);
    
    try {
        updateSidebarStatus('thinking', '⏳ AI 正在绞尽脑汁思考中...');

        Logger.step('1', '检查并关闭已存在的标签页');
        if (chatTabId) {
            Logger.info('已存在的标签页 ID:', chatTabId);
            try {
                chrome.tabs.remove(chatTabId);
                Logger.success('已关闭旧标签页');
            } catch (error) {
                Logger.warn('关闭已存在标签页失败', error);
            }
        }

        Logger.step('2', '创建新窗口');
        Logger.info('窗口配置:', {
            url: 'https://www.doubao.com/chat',
            type: 'panel',
            focused: false,
            width: 800,
            height: 600,
            top: 0,
            left: 0
        });

        chrome.windows.create({
            url: 'https://www.doubao.com/chat',
            type: 'panel',
            focused: false,
            width: 800,
            height: 600,
            top: 0,
            left: 0
        }, (window) => {
            try {
                if (chrome.runtime.lastError) {
                    throw chrome.runtime.lastError;
                }
                
                const tab = window.tabs[0];
                chatTabId = tab.id;
                Logger.success('创建新标签页:', { id: chatTabId, url: tab.url, windowId: window.id });

                Logger.step('3', '移动窗口到屏幕外');
                // 等待一小段时间后移动窗口
                setTimeout(() => {
                    chrome.windows.update(window.id, {
                        left: -2000,
                        focused: false
                    }, () => {
                        if (chrome.runtime.lastError) {
                            Logger.warn('移动窗口失败', chrome.runtime.lastError);
                        } else {
                            Logger.success('窗口已移动到屏幕外');
                        }
                    });
                }, 100);
                
                Logger.step('4', '监听标签页加载完成');
                // 监听标签页加载完成
                chrome.tabs.onUpdated.addListener(function listener(tabId, info) {
                    if (tabId === chatTabId && info.status === 'complete') {
                        chrome.tabs.onUpdated.removeListener(listener);
                        Logger.success('标签页加载完成');
                        
                        Logger.step('5', '执行粘贴脚本');
                        executePasteScript(chatTabId);
                    }
                });

                Logger.step('6', '设置超时检查');
                // 设置超时检查
                setTimeout(() => {
                    chrome.tabs.get(chatTabId, (tab) => {
                        if (chrome.runtime.lastError || !tab) {
                            Logger.error('标签页创建失败或已关闭');
                            chatTabId = null;
                            updateSidebarStatus('error', '❌ AI 响应超时，请重试');
                            handleFailedResponse(chatTabId, retryCount);
                        } else {
                            Logger.info('标签页仍然存在:', { id: tab.id, status: tab.status });
                        }
                    });
                }, CONFIG.MESSAGE_TIMEOUT);

                Logger.end('createNewChatTab', true);
                
            } catch (error) {
                Logger.error('创建窗口失败', error);
                handleFailedResponse(null, retryCount);
                Logger.end('createNewChatTab', false);
            }
        });
        
    } catch (error) {
        Logger.error('createNewChatTab 失败', error);
        Logger.end('createNewChatTab', false);
    }
}

function handleFailedResponse(tabId, retryCount) {
    Logger.start('handleFailedResponse - 处理失败响应');
    Logger.error('AI回复无效或出错');
    
    try {
        updateSidebarStatus('error', '❌ AI 回复失败，请稍后重试');
        
        Logger.step('1', '关闭失败的标签页');
        if (tabId) {
            try {
                chrome.tabs.remove(tabId);
                Logger.success('已关闭失败的标签页');
            } catch (error) {
                Logger.warn('关闭失败标签页失败', error);
            }
        }
        chatTabId = null;
        
        Logger.step('2', '检查是否需要重试');
        retryIfNeeded(retryCount);
        
        Logger.end('handleFailedResponse', true);
        
    } catch (error) {
        Logger.error('handleFailedResponse 失败', error);
        Logger.end('handleFailedResponse', false);
    }
}

function retryIfNeeded(retryCount) {
    Logger.start('retryIfNeeded - 检查是否需要重试');
    Logger.info('当前重试次数:', retryCount);
    Logger.info('最大重试次数:', CONFIG.MAX_RETRIES);
    
    if (retryCount < CONFIG.MAX_RETRIES) {
        Logger.success('需要重试，等待', CONFIG.RETRY_DELAY, 'ms 后重试');
        setTimeout(() => {
            Logger.step('1', '开始重试');
            createNewChatTab(retryCount + 1);
        }, CONFIG.RETRY_DELAY);
    } else {
        Logger.error('达到最大重试次数，不再重试');
        
        Logger.step('1', '通知 content.js 和侧边栏');
        // 通知 content.js
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]) {
                Logger.info('通知标签页:', tabs[0].id);
                chrome.tabs.sendMessage(tabs[0].id, {
                    action: 'displayError',
                    data: { message: '发送图片失败，请稍后重试' }
                }).catch(err => {
                    Logger.warn('通知 content.js 失败', err);
                });
            }
        });
        
        // 通知侧边栏
        displayErrorInSidebar('发送图片失败，请稍后重试');
    }
    
    Logger.end('retryIfNeeded', retryCount < CONFIG.MAX_RETRIES);
}

function executePasteScript(tabId) {
    Logger.start('executePasteScript - 执行粘贴脚本');
    Logger.info('目标标签页 ID:', tabId);
    
    try {
        Logger.step('1', '执行脚本');
        
        chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: () => {
                console.log('🎯 [Page] 脚本开始执行');
                
                let messageComplete = false;
                let lastMessageContent = '';
                let noChangeCount = 0;
                const STABLE_THRESHOLD = 3;
                
                const getAllAIMessages = () => {
                    const messages = [];
                    const xpath = '//*[@id="root"]/div[1]/div/div[2]/div[1]/div[1]/div/div/div[2]/div/div[1]/div/div/div[2]/div/div/div/div/div/div/div[1]/div';
                    const result = document.evaluate(xpath, document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
                    
                    for (let i = 0; i < result.snapshotLength; i++) {
                        const node = result.snapshotItem(i);
                        const text = node.textContent;
                        if (!text.includes('正在思考') && !text.includes('正在输入')) {
                            messages.push(text);
                        }
                    }
                    return messages;
                };

                const observer = new MutationObserver((mutations) => {
                    const xpath = '//*[@id="root"]/div[1]/div/div[2]/div[1]/div[1]/div/div/div[2]/div/div[1]/div/div/div[2]/div[last()]/div/div/div/div/div/div[1]/div';
                    const result = document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null);
                    const messageContainer = result.singleNodeValue;

                    if (messageContainer && !messageComplete) {
                        const currentContent = messageContainer.textContent;
                        
                        if (!currentContent.includes('正在思考') && !currentContent.includes('正在输入')) {
                            if (currentContent === lastMessageContent) {
                                noChangeCount++;
                                if (noChangeCount >= STABLE_THRESHOLD && !messageComplete) {
                                    if (isValidMessage(currentContent)) {
                                        messageComplete = true;
                                        const allMessages = getAllAIMessages();
                                        const fullMessage = allMessages.join('\n');
                                        console.log('📝 [Page] 收集到的消息:', fullMessage);

                                        const messageData = {
                                            rawHTML: messageContainer.outerHTML,
                                            text: fullMessage
                                        };

                                        chrome.runtime.sendMessage({
                                            action: 'newMessage',
                                            data: messageData
                                        });
                                        observer.disconnect();
                                    }
                                }
                            } else {
                                noChangeCount = 0;
                                lastMessageContent = currentContent;
                            }
                        }
                    }
                });

                function isValidMessage(content) {
                    if (!content || content.length < 10) return false;
                    if (content.includes('正在思考') || content.includes('正在输入')) return false;
                    if (content.includes('请求太快') || content.includes('服务器错误')) return false;
                    const endsWithPunctuation = /[.。!！?？]$/.test(content.trim());
                    return endsWithPunctuation;
                }

                const observerConfig = {
                    childList: true,
                    subtree: true,
                    characterData: true,
                    characterDataOldValue: true
                };

                const chatContainer = document.querySelector('#root');
                if (chatContainer) {
                    console.log('🔍 [Page] 开始监听消息区域');
                    observer.observe(chatContainer, observerConfig);
                } else {
                    console.error('❌ [Page] 未找到消息容器');
                }

                const waitForElement = (selector, maxAttempts = 10) => {
                    return new Promise((resolve, reject) => {
                        let attempts = 0;
                        const check = () => {
                            attempts++;
                            const element = document.querySelector(selector);
                            if (element) {
                                resolve(element);
                            } else if (attempts >= maxAttempts) {
                                reject(new Error(`Element ${selector} not found after ${maxAttempts} attempts`));
                            } else {
                                setTimeout(check, 1000);
                            }
                        };
                        check();
                    });
                };

                const executeActions = async () => {
                    try {
                        const textArea = await waitForElement('textarea[data-testid="chat_input_input"]');
                        console.log('✅ [Page] 找到输入框');
                        
                        textArea.focus();
                        document.execCommand('paste');
                        console.log('✅ [Page] 粘贴完成');

                        await new Promise(resolve => setTimeout(resolve, 2000));

                        const checkAndClickSend = async (attempts = 0) => {
                            const sendButton = document.querySelector('button[data-testid="chat_input_send_button"]');
                            if (sendButton && !sendButton.disabled) {
                                sendButton.click();
                                console.log('✅ [Page] 发送按钮已点击');
                                return true;
                            } else if (attempts < 5) {
                                console.log(`⏳ [Page] 等待发送按钮可用 (${attempts + 1}/5)`);
                                await new Promise(resolve => setTimeout(resolve, 1000));
                                return checkAndClickSend(attempts + 1);
                            } else {
                                throw new Error('发送按钮未能变为可用状态');
                            }
                        };

                        await checkAndClickSend();
                    } catch (error) {
                        console.error('❌ [Page] 执行操作失败:', error);
                        chrome.runtime.sendMessage({
                            action: 'executionError',
                            error: error.message
                        });
                    }
                };

                executeActions();
            }
        }, (results) => {
            if (chrome.runtime.lastError) {
                Logger.error('执行脚本失败', chrome.runtime.lastError);
            } else {
                Logger.success('脚本执行成功:', results);
            }
        });
        
        Logger.end('executePasteScript', true);
        
    } catch (error) {
        Logger.error('executePasteScript 失败', error);
        Logger.end('executePasteScript', false);
    }
}

// ============================================================
// 统一消息监听器
// ============================================================
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    Logger.start('收到消息');
    Logger.info('消息内容:', JSON.stringify(request, null, 2));
    Logger.info('发送者:', sender);

    // 截图请求
    if (request.action === 'captureVisibleTab') {
        Logger.step('1', '处理 captureVisibleTab');
        
        captureAndCrop(request.data)
            .then(() => {
                Logger.success('截图成功，发送响应');
                sendResponse({ status: 'success' });
            })
            .catch(error => {
                Logger.error('截图失败', error);
                sendResponse({ status: 'error', error: error.message });
            });
        
        Logger.end('收到消息', true);
        return true;
    }

    // 开始截图/粘贴（从侧边栏或popup）
    if (request.action === 'startCapture' || request.action === 'startPaste') {
        Logger.step('1', `处理 ${request.action}`);
        
        if (sender.tab && sender.tab.id) {
            Logger.info('转发到标签页:', sender.tab.id);
            chrome.tabs.sendMessage(sender.tab.id, request);
        }
        
        sendResponse({ status: 'success' });
        Logger.end('收到消息', true);
        return true;
    }

    // 打开聊天标签页
    if (request.action === 'openChatTab') {
        Logger.step('1', '处理 openChatTab');
        
        if (chatTabId) {
            Logger.info('检查已存在的标签页:', chatTabId);
            chrome.tabs.get(chatTabId, async (tab) => {
                if (chrome.runtime.lastError) {
                    Logger.warn('标签页不存在，创建新标签页');
                    createNewChatTab();
                } else {
                    Logger.success('标签页存在，激活并执行粘贴');
                    chrome.tabs.update(chatTabId, { active: true }, () => {
                        executePasteScript(chatTabId);
                    });
                }
            });
        } else {
            Logger.info('创建新标签页');
            createNewChatTab();
        }
        
        sendResponse({ status: 'success' });
        Logger.end('收到消息', true);
        return true;
    }

    // 收到新消息（从豆包页面）
    if (request.action === 'newMessage') {
        Logger.step('1', '处理 newMessage');
        Logger.info('消息数据:', request.data);
        
        if (request.data && request.data.text) {
            Logger.step('2', '准备响应数据');
            const responseData = {
                time: new Date().toLocaleString(),
                text: request.data.text,
                status: 'replied',
                html: request.data.rawHTML
            };
            Logger.info('响应数据:', responseData);

            Logger.step('3', '发送到所有标签页（除了豆包标签页）');
            // 发送到所有标签页
            chrome.tabs.query({}, (tabs) => {
                tabs.forEach(tab => {
                    if (tab.id !== chatTabId) {
                        Logger.info('发送到标签页:', tab.id, tab.url);
                        chrome.tabs.sendMessage(tab.id, {
                            action: 'displayResponse',
                            data: responseData
                        }).catch(err => {
                            Logger.warn(`发送到标签页 ${tab.id} 失败`, err);
                        });
                    } else {
                        Logger.info('跳过豆包标签页:', tab.id);
                    }
                });
            });

            Logger.step('4', '发送到侧边栏');
            displayResponseInSidebar(responseData);
            updateSidebarStatus('success', 'AI 已回复');

            Logger.step('5', '延迟关闭窗口');
            // 延迟关闭窗口
            setTimeout(() => {
                if (chatTabId) {
                    chrome.tabs.get(chatTabId, (tab) => {
                        if (tab && tab.windowId) {
                            chrome.windows.remove(tab.windowId, () => {
                                Logger.success('豆包对话窗口已关闭');
                                chatTabId = null;
                            });
                        }
                    });
                }
            }, 500);
        }
        
        sendResponse({ status: 'success' });
        Logger.end('收到消息', true);
        return true;
    }

    // 侧边栏就绪
    if (request.action === 'sidebarReady') {
        Logger.step('1', '处理 sidebarReady');
        Logger.success('侧边栏已就绪');
        sidebarReady = true;
        sendResponse({ status: 'acknowledged' });
        Logger.end('收到消息', true);
        return true;
    }

    // 状态更新（来自 content.js，需要转发到侧边栏）
    if (request.action === 'updateStatus') {
        Logger.step('1', '处理 updateStatus');
        Logger.info('状态:', request.status, '- 文本:', request.text);
        
        // 转发到侧边栏
        updateSidebarStatus(request.status, request.text);
        sendResponse({ status: 'success' });
        Logger.end('收到消息', true);
        return true;
    }

    // 执行错误
    if (request.action === 'executionError') {
        Logger.step('1', '处理 executionError');
        Logger.error('执行错误:', request.error);
        handleFailedResponse(sender.tab ? sender.tab.id : null, 0);
        sendResponse({ status: 'received' });
        Logger.end('收到消息', true);
        return true;
    }

    Logger.warn('未处理的消息类型:', request.action);
    Logger.end('收到消息', false);
    return false;
});

// ============================================================
// 事件监听器
// ============================================================
chrome.action.onClicked.addListener(async (tab) => {
    Logger.start('点击扩展图标');
    Logger.info('当前标签页:', { id: tab.id, url: tab.url });
    
    // Edge 浏览器优先尝试打开侧边栏
    if (browserType === 'edge' && chrome.sidePanel) {
        Logger.step('1', '尝试打开 Edge 侧边栏');
        try {
            if (chrome.sidePanel.open) {
                Logger.step('1.1', '调用 chrome.sidePanel.open');
                await chrome.sidePanel.open({ tabId: tab.id });
                Logger.success('已打开 Edge 侧边栏');
                Logger.end('点击扩展图标', true);
                return;
            }
        } catch (error) {
            Logger.warn('打开侧边栏失败，使用 popup 方式', error);
        }
    }

    // 降级方案：使用原来的 popup 方式
    // 注意：content.js 已经作为 content script 自动注入，包含 createFloatingPanel 函数
    Logger.step('1', '使用 popup 方式（通过 content.js）');
    try {
        Logger.step('1.1', '发送 showPopup 消息到 content.js');
        // 直接发送消息，content.js 已经注入并监听 showPopup 消息
        chrome.tabs.sendMessage(tab.id, { action: 'showPopup' }, (response) => {
            if (chrome.runtime.lastError) {
                Logger.warn('content.js 可能未响应，尝试手动处理');
                // 如果 content.js 没有响应，尝试注入脚本
                handlePopupManually(tab.id);
            } else {
                Logger.success('Popup 已显示（通过 content.js）');
            }
        });
        
    } catch (error) {
        Logger.error('处理 Popup 失败', error);
    }
}

// 手动处理 popup 的辅助函数
async function handlePopupManually(tabId) {
    Logger.start('handlePopupManually - 手动处理 Popup');
    
    try {
        Logger.step('1', '检查 content.js 是否已初始化');
        const [{ result }] = await chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: () => typeof selector !== 'undefined'
        });

        if (!result) {
            Logger.step('1.1', 'content.js 未初始化，尝试注入');
            // 注入 content.js（如果还没有注入）
            try {
                await chrome.scripting.executeScript({
                    target: { tabId: tabId },
                    files: ['src/scripts/content.js']
                });
                Logger.success('已注入 content.js');
            } catch (injectErr) {
                Logger.warn('注入 content.js 失败，可能已经注入', injectErr);
            }
        } else {
            Logger.success('content.js 已初始化');
        }

        Logger.step('2', '发送 showPopup 消息');
        chrome.tabs.sendMessage(tabId, { action: 'showPopup' }, (response) => {
            if (chrome.runtime.lastError) {
                Logger.error('发送 showPopup 消息失败', chrome.runtime.lastError);
            } else {
                Logger.success('Popup 已显示');
            }
        });
        
        Logger.end('handlePopupManually', true);
        
    } catch (error) {
        Logger.error('handlePopupManually 失败', error);
        Logger.end('handlePopupManually', false);
    }
    
    Logger.end('点击扩展图标', true);
});

chrome.windows.onRemoved.addListener((windowId) => {
    Logger.start('窗口关闭');
    Logger.info('窗口 ID:', windowId);
    
    if (windowId === extensionWindowId) {
        Logger.info('扩展窗口已关闭');
        extensionWindowId = null;
    }

    chrome.tabs.query({ windowId }, (tabs) => {
        if (tabs && tabs[0] && tabs[0].id === chatTabId) {
            Logger.success('豆包对话窗口已关闭');
            chatTabId = null;
        }
    });
    
    Logger.end('窗口关闭', true);
});

chrome.tabs.onRemoved.addListener((tabId) => {
    Logger.start('标签页关闭');
    Logger.info('标签页 ID:', tabId);
    
    if (tabId === chatTabId) {
        Logger.success('豆包标签页已关闭');
        chatTabId = null;
    }
    
    Logger.end('标签页关闭', true);
});

chrome.windows.onFocusChanged.addListener((windowId) => {
    if (windowId === extensionWindowId) {
        Logger.info('扩展窗口获得焦点');
    }
});

// ============================================================
// 初始化日志
// ============================================================
console.log('\n');
Logger.start('AI助手 Background Script 初始化');
Logger.info(`浏览器类型: ${browserType}`);
Logger.info(`配置信息: ${JSON.stringify(CONFIG, null, 2)}`);
Logger.info(`检查 clipboard API: ${!!navigator.clipboard}`);
Logger.info(`检查 clipboard.write: ${!!(navigator.clipboard && navigator.clipboard.write)}`);
Logger.info(`检查 sidePanel API: ${!!chrome.sidePanel}`);
if (chrome.sidePanel) {
    Logger.info(`检查 sidePanel.open: ${!!chrome.sidePanel.open}`);
}
Logger.end('AI助手 Background Script 初始化', true);
console.log('\n');
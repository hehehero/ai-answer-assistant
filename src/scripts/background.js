let screenshotData = null;
let chatTabId = null;
let sidebarReady = false;
let extensionWindowId = null;

const CONFIG = {
    MESSAGE_TIMEOUT: 40000,
    MAX_RETRIES: 3,
    RETRY_DELAY: 2000
};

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
console.log(`🌐 [Background] 当前浏览器: ${browserType}`);

// ==================== 侧边栏通信函数 ====================
function sendToSidebar(message) {
    console.log('📤 [Background] 向侧边栏发送消息:', message.action);
    chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
            console.log('⚠️ [Background] 侧边栏可能未打开:', chrome.runtime.lastError.message);
        } else {
            console.log('✅ [Background] 消息已送达侧边栏');
        }
    });
}

function updateSidebarStatus(status, text) {
    console.log(`📊 [Background] 更新侧边栏状态: ${status} - ${text}`);
    sendToSidebar({
        action: 'updateStatus',
        status: status,
        text: text
    });
}

function displayResponseInSidebar(data) {
    console.log('📝 [Background] 向侧边栏发送回复');
    sendToSidebar({
        action: 'displayResponse',
        data: data
    });
}

function displayErrorInSidebar(message) {
    console.log('❌ [Background] 向侧边栏发送错误:', message);
    sendToSidebar({
        action: 'displayError',
        data: { message: message }
    });
}

// ==================== 核心功能函数 ====================
function isValidResponse(data) {
    return data && 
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
}

async function captureAndCrop(data) {
    try {
        updateSidebarStatus('thinking', '⚡ 正在截取精彩瞬间...');
        
        const screenshot = await chrome.tabs.captureVisibleTab(null, {
            format: 'png'
        });

        console.log('✅ [Background] 截图成功，开始处理图片');
        
        // 在 background.js 中处理图片和剪贴板操作
        await processImageInBackground(screenshot, data);
        
    } catch (error) {
        console.error('❌ [Background] 截图失败:', error);
        updateSidebarStatus('error', '❌ 截图失败，请重试');
        throw error;
    }
}

async function processImageInBackground(screenshot, data) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = async () => {
            try {
                const canvas = document.createElement('canvas');
                canvas.width = data.rect.width * data.devicePixelRatio;
                canvas.height = data.rect.height * data.devicePixelRatio;
                const ctx = canvas.getContext('2d');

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

                // 转换为 blob
                canvas.toBlob(async (blob) => {
                    try {
                        console.log('✅ [Background] 图片裁剪完成，准备写入剪贴板');
                        
                        // 写入剪贴板（在 background.js 中执行，有正确的权限）
                        try {
                            const clipboardItem = new ClipboardItem({
                                [blob.type]: blob
                            });
                            await navigator.clipboard.write([clipboardItem]);
                            console.log('✅ [Background] 已保存到剪贴板');
                        } catch (clipboardErr) {
                            console.error('❌ [Background] 写入剪贴板失败:', clipboardErr);
                            // 继续执行，让流程继续
                        }

                        // 更新状态
                        updateSidebarStatus('thinking', '🎯 截图完成，正在把图片发给 AI...');

                        // 通知 content.js 截图已保存
                        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                            if (tabs[0]) {
                                chrome.tabs.sendMessage(tabs[0].id, { 
                                    action: 'screenshotSaved',
                                    success: true 
                                }).catch(err => {
                                    console.log('⚠️ [Background] 通知 content.js 失败:', err);
                                });
                            }
                        });

                        resolve();
                    } catch (err) {
                        console.error('❌ [Background] 处理图片失败:', err);
                        updateSidebarStatus('error', '❌ 处理图片失败');
                        
                        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                            if (tabs[0]) {
                                chrome.tabs.sendMessage(tabs[0].id, { 
                                    action: 'screenshotSaved',
                                    success: false,
                                    error: err.message
                                });
                            }
                        });
                        
                        reject(err);
                    }
                }, 'image/png');
            } catch (error) {
                reject(error);
            }
        };
        
        img.onerror = (error) => {
            console.error('❌ [Background] 图片加载失败:', error);
            reject(error);
        };
        
        img.src = screenshot;
    });
}

function createNewChatTab(retryCount = 0) {
    updateSidebarStatus('thinking', '⏳ AI 正在绞尽脑汁思考中...');
    
    if (chatTabId) {
        try {
            chrome.tabs.remove(chatTabId);
        } catch (error) {
            console.log('关闭已存在标签页失败:', error);
        }
    }

    chrome.windows.create({
        url: 'https://www.doubao.com/chat',
        type: 'panel',
        focused: false,
        width: 800,
        height: 600,
        top: 0,
        left: 0
    }, (window) => {
        const tab = window.tabs[0];
        chatTabId = tab.id;
        console.log('✅ [Background] 创建新标签页:', chatTabId);

        setTimeout(() => {
            chrome.windows.update(window.id, {
                left: -2000,
                focused: false
            });
        }, 100);
        
        chrome.tabs.onUpdated.addListener(function listener(tabId, info) {
            if (tabId === chatTabId && info.status === 'complete') {
                chrome.tabs.onUpdated.removeListener(listener);
                console.log('✅ [Background] 标签页加载完成');
                executePasteScript(chatTabId);
            }
        });

        setTimeout(() => {
            chrome.tabs.get(chatTabId, (tab) => {
                if (chrome.runtime.lastError || !tab) {
                    console.log('❌ [Background] 标签页创建失败或已关闭');
                    chatTabId = null;
                    updateSidebarStatus('error', '❌ AI 响应超时，请重试');
                    handleFailedResponse(chatTabId, retryCount);
                }
            });
        }, CONFIG.MESSAGE_TIMEOUT);
    });
}

function handleFailedResponse(tabId, retryCount) {
    console.log('❌ [Background] AI回复无效或出错');
    updateSidebarStatus('error', '❌ AI 回复失败，请稍后重试');
    
    try {
        if (tabId) {
            chrome.tabs.remove(tabId);
        }
        chatTabId = null;
        retryIfNeeded(retryCount);
    } catch (error) {
        console.log('关闭失败标签页失败:', error);
    }
}

function retryIfNeeded(retryCount) {
    if (retryCount < CONFIG.MAX_RETRIES) {
        console.log(`🔄 [Background] 尝试重试 (${retryCount + 1}/${CONFIG.MAX_RETRIES})`);
        setTimeout(() => {
            createNewChatTab(retryCount + 1);
        }, CONFIG.RETRY_DELAY);
    } else {
        console.log('❌ [Background] 达到最大重试次数');
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {
                    action: 'displayError',
                    data: { message: '发送图片失败，请稍后重试' }
                });
            }
        });
        displayErrorInSidebar('发送图片失败，请稍后重试');
    }
}

function executePasteScript(tabId) {
    console.log('🚀 [Background] 开始执行粘贴脚本在标签页:', tabId);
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
            console.error('❌ [Background] 执行脚本失败:', chrome.runtime.lastError);
        } else {
            console.log('✅ [Background] 脚本执行成功:', results);
        }
    });
}

// ==================== 统一消息监听器 ====================
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('📥 [Background] 收到消息:', request.action);

    // 截图请求
    if (request.action === 'captureVisibleTab') {
        captureAndCrop(request.data)
            .then(() => sendResponse({ status: 'success' }))
            .catch(error => {
                console.error('截图失败:', error);
                sendResponse({ status: 'error', error: error.message });
            });
        return true;
    }

    // 开始截图/粘贴（从侧边栏或popup）
    if (request.action === 'startCapture' || request.action === 'startPaste') {
        if (sender.tab && sender.tab.id) {
            chrome.tabs.sendMessage(sender.tab.id, request);
            sendResponse({ status: 'success' });
        }
        return true;
    }

    // 打开聊天标签页
    if (request.action === 'openChatTab') {
        if (chatTabId) {
            chrome.tabs.get(chatTabId, async (tab) => {
                if (chrome.runtime.lastError) {
                    createNewChatTab();
                } else {
                    chrome.tabs.update(chatTabId, { active: true }, () => {
                        executePasteScript(chatTabId);
                    });
                }
            });
        } else {
            createNewChatTab();
        }
        sendResponse({ status: 'success' });
        return true;
    }

    // 收到新消息（从豆包页面）
    if (request.action === 'newMessage') {
        console.log('📥 [Background] 收到AI回复:', request.data);
        
        if (request.data && request.data.text) {
            const responseData = {
                time: new Date().toLocaleString(),
                text: request.data.text,
                status: 'replied',
                html: request.data.rawHTML
            };

            // 发送到所有标签页（除了豆包标签页）
            chrome.tabs.query({}, (tabs) => {
                tabs.forEach(tab => {
                    if (tab.id !== chatTabId) {
                        chrome.tabs.sendMessage(tab.id, {
                            action: 'displayResponse',
                            data: responseData
                        }).catch(err => {
                            // 忽略错误，可能标签页已关闭
                        });
                    }
                });
            });

            // 发送到侧边栏
            displayResponseInSidebar(responseData);
            updateSidebarStatus('success', 'AI 已回复');

            // 延迟关闭窗口
            setTimeout(() => {
                if (chatTabId) {
                    chrome.tabs.get(chatTabId, (tab) => {
                        if (tab && tab.windowId) {
                            chrome.windows.remove(tab.windowId, () => {
                                console.log('✅ [Background] 豆包对话窗口已关闭');
                                chatTabId = null;
                            });
                        }
                    });
                }
            }, 500);
        }
        sendResponse({ status: 'success' });
        return true;
    }

    // 侧边栏就绪
    if (request.action === 'sidebarReady') {
        console.log('✅ [Background] 侧边栏已就绪');
        sidebarReady = true;
        sendResponse({ status: 'acknowledged' });
        return true;
    }

    // 页面就绪
    if (request.action === 'pageReady') {
        console.log('📝 [Background] 页面已准备好');
        sendResponse({ status: 'acknowledged' });
        return true;
    }

    // 状态更新（来自 content.js，需要转发到侧边栏）
    if (request.action === 'updateStatus') {
        console.log('📊 [Background] 收到状态更新:', request.status, '-', request.text);
        // 转发到侧边栏
        updateSidebarStatus(request.status, request.text);
        sendResponse({ status: 'success' });
        return true;
    }

    // 执行错误
    if (request.action === 'executionError') {
        console.error('❌ [Background] 执行错误:', request.error);
        handleFailedResponse(sender.tab ? sender.tab.id : null, 0);
        sendResponse({ status: 'received' });
        return true;
    }

    return false;
});

// ==================== 事件监听器 ====================
chrome.action.onClicked.addListener(async (tab) => {
    console.log('🔘 [Background] 点击了扩展图标');
    
    // Edge 浏览器优先尝试打开侧边栏
    if (browserType === 'edge' && chrome.sidePanel) {
        try {
            if (chrome.sidePanel.open) {
                await chrome.sidePanel.open({ tabId: tab.id });
                console.log('✅ [Background] 已打开 Edge 侧边栏');
                return;
            }
        } catch (error) {
            console.log('⚠️ [Background] 打开侧边栏失败，使用popup方式:', error);
        }
    }

    // 降级方案：使用原来的 popup 方式
    try {
        const [{ result }] = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () => window.popup !== undefined
        });

        if (!result) {
            await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                files: ['src/components/Popup.js']
            });
        }
        
        chrome.tabs.sendMessage(tab.id, { action: 'showPopup' });
    } catch (error) {
        console.error('处理Popup失败:', error);
    }
});

chrome.windows.onRemoved.addListener((windowId) => {
    if (windowId === extensionWindowId) {
        console.log('扩展窗口已关闭');
        extensionWindowId = null;
    }

    chrome.tabs.query({ windowId }, (tabs) => {
        if (tabs && tabs[0] && tabs[0].id === chatTabId) {
            chatTabId = null;
            console.log('🔄 [Background] 豆包对话窗口已关闭');
        }
    });
});

chrome.tabs.onRemoved.addListener((tabId) => {
    if (tabId === chatTabId) {
        chatTabId = null;
    }
});

chrome.windows.onFocusChanged.addListener((windowId) => {
    if (windowId === extensionWindowId) {
        console.log('扩展窗口获得焦点');
    }
});

console.log('✅ [Background] AI助手背景脚本已加载完成');
console.log(`🌐 [Background] 浏览器类型: ${browserType}`);
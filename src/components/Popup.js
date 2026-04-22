// ============================================================
// Popup.js - 浮动面板组件
// ============================================================

// 使用 window 对象来避免重复声明问题
if (typeof window.aiAssistantPopupInitialized === 'undefined') {
    window.aiAssistantPopupInitialized = true;
    window.aiAssistantPopupInstance = null;
    
    console.log('🎯 [Popup] 首次加载 Popup.js');
    
    function showPopup() {
        console.log('🎯 [Popup] showPopup 被调用');
        
        if (window.aiAssistantPopupInstance) {
            console.log('🎯 [Popup] 已存在实例，显示它');
            // 如果已存在实例，就显示它
            window.aiAssistantPopupInstance.style.opacity = '1';
            window.aiAssistantPopupInstance.style.visibility = 'visible';
            window.aiAssistantPopupInstance.style.display = 'block';
            
            // 如果是最小化状态，恢复它
            if (window.aiAssistantPopupInstance.classList.contains('minimized')) {
                window.aiAssistantPopupInstance.classList.remove('minimized');
                const minimizeBtn = window.aiAssistantPopupInstance.querySelector('.minimize-btn');
                if (minimizeBtn) {
                    minimizeBtn.textContent = '－';
                }
            }
            return;
        }

        console.log('🎯 [Popup] 创建新实例（应该不会执行，因为 content.js 已经有 createFloatingPanel）');
    }

    // 监听消息
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        console.log('🎯 [Popup] 收到消息:', request.action);
        
        if (request.action === 'showPopup') {
            showPopup();
            sendResponse({ status: 'success' });
            return true;
        }
        
        return false;
    });
} else {
    console.log('🎯 [Popup] Popup.js 已加载，跳过重复初始化');
} 
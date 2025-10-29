document.addEventListener('DOMContentLoaded', function () {
    // DOM Elements
    const chatBubble = document.querySelector('.n8n-chat-bubble');
    const chatWindow = document.querySelector('.n8n-chat-window');
    const closeBtn = document.querySelector('.n8n-close-btn');
    const chatMessages = document.querySelector('.n8n-chat-messages');
    const chatInput = document.querySelector('.n8n-chat-input');
    const sendBtn = document.querySelector('.n8n-send-btn');
    const typingIndicator = document.querySelector('.n8n-typing-indicator');

    // --- Utility: Generate UUID ---
    function generateUUID() {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
            const r = Math.random() * 16 | 0;
            const v = c === 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
        });
    }

    // --- SESSION MANAGEMENT (24h) ---
    function getOrCreateSession() {
        const SESSION_KEY = 'n8n_user_session';
        const savedSession = JSON.parse(localStorage.getItem(SESSION_KEY));
        const now = Date.now();
        const DAY_MS = 24 * 60 * 60 * 1000;

        if (savedSession && (now - savedSession.createdAt < DAY_MS)) {
            return savedSession.session_id;
        }

        const newSession = {
            session_id: generateUUID(),
            createdAt: now
        };
        localStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
        return newSession.session_id;
    }

    const SESSION_ID = getOrCreateSession();

    // --- State ---
    let isChatOpen = false;

    // --- Chat Toggle ---
    function toggleChat() {
        isChatOpen = !isChatOpen;
        chatWindow.classList.toggle('n8n-active', isChatOpen);
        if (isChatOpen) chatInput.focus();
    }

    function closeChat() {
        isChatOpen = false;
        chatWindow.classList.remove('n8n-active');
    }

    // --- Add message ---
    function addMessage(text, isUser = false, recordId = null, date = null) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `n8n-message ${isUser ? 'n8n-user-message' : 'n8n-bot-message'}`;

        const avatarSvg = isUser
            ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 12C14.21 12 16 10.21 16 8C16 5.79 14.21 4 12 4C9.79 4 8 5.79 8 8C8 10.21 9.79 12 12 12ZM12 14C9.33 14 4 15.34 4 18V20H20V18C20 15.34 14.67 14 12 14Z" fill="currentColor"/></svg>'
            : '<img src="./logo.svg" alt="">';

        if (!date) {
            date = new Date().toLocaleString('en-US', {
                weekday: 'short', month: 'short', day: 'numeric',
                hour: '2-digit', minute: '2-digit'
            });
        }

        // ✅ Convert markdown safely
        const formattedText = marked.parse(text);

        // ✅ Ensure feedback buttons render outside markdown flow
        let feedbackHtml = '';
        if (!isUser && recordId) {
            feedbackHtml = `
            <div class="n8n-message-feedback">
                <button class="n8n-feedback-btn n8n-thumbs-up" data-message-id="${recordId}">👍</button>
                <button class="n8n-feedback-btn n8n-thumbs-down" data-message-id="${recordId}">👎</button>
            </div>
        `;
        }

        // ✅ Wrap text + feedback properly
        messageDiv.innerHTML = `
        <div class="n8n-message-avatar">${avatarSvg}</div>
        <div class="n8n-message-content">
            <div class="n8n-message-text markdown-body">${formattedText}</div>
            <div class="n8n-message-date">${date}</div>
            ${feedbackHtml}
        </div>
    `;

        chatMessages.appendChild(messageDiv);
        scrollToBottom();

        // ✅ Attach feedback listeners safely
        if (!isUser && recordId) {
            const feedbackButtons = messageDiv.querySelectorAll('.n8n-feedback-btn');
            feedbackButtons.forEach(button => {
                button.addEventListener('click', handleFeedback);
            });
        }
    }

    // --- Helpers ---
    function scrollToBottom() {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function showTypingIndicator() {
        typingIndicator.classList.add('n8n-active');
        scrollToBottom();
    }

    function hideTypingIndicator() {
        typingIndicator.classList.remove('n8n-active');
    }

    function adjustTextareaHeight() {
        chatInput.style.height = 'auto';
        chatInput.style.height = Math.min(chatInput.scrollHeight, 100) + 'px';
    }

    function handleKeyDown(e) {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    }

    // --- Send Message ---
    async function sendMessage() {
        const message = chatInput.value.trim();
        if (!message) return;

        addMessage(message, true);
        chatInput.value = '';
        adjustTextareaHeight();
        sendBtn.disabled = true;
        showTypingIndicator();

        try {
            const res = await fetch("https://boycewatkins.app.n8n.cloud/webhook/n8n-bot", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    user_query: message,
                    session_id: SESSION_ID
                })
            });

            const data = await res.json();
            hideTypingIndicator();

            if (Array.isArray(data) && data[0]?.ai_response) {
                // ✅ Pass record_id from backend
                addMessage(data[0].ai_response, false, data[0].record_id);
            } else {
                addMessage("Sorry, I couldn’t process your request right now.");
            }

        } catch (error) {
            console.error("Error sending message:", error);
            hideTypingIndicator();
            addMessage("⚠️ Network error. Please try again.");
        } finally {
            sendBtn.disabled = false;
        }
    }

    function showFeedbackMessage() {
        const feedbackNotice = document.createElement('div');
        feedbackNotice.className = 'n8n-feedback-notice';
        feedbackNotice.textContent = 'Thanks for your feedback!';
        chatMessages.appendChild(feedbackNotice);
        scrollToBottom();

        // Fade out after 2 seconds
        setTimeout(() => {
            feedbackNotice.classList.add('fade-out');
            setTimeout(() => feedbackNotice.remove(), 500); // remove after fade
        }, 2000);
    }


    // --- Handle Feedback ---
    async function handleFeedback(e) {
        const button = e.currentTarget;
        const messageId = button.getAttribute('data-message-id');
        const isThumbsUp = button.classList.contains('n8n-thumbs-up');
        const messageContainer = button.closest('.n8n-bot-message');
        const feedbackButtons = messageContainer.querySelectorAll('.n8n-feedback-btn');
        feedbackButtons.forEach(btn => btn.classList.remove('n8n-active'));
        button.classList.add('n8n-active');

        const feedbackType = isThumbsUp ? 'positive' : 'negative';
        console.log(`Feedback sent for record_id ${messageId}: ${feedbackType}`);

        try {
            const res = await fetch("https://boycewatkins.app.n8n.cloud/webhook/feedback", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    message_id: messageId, // ✅ now actual record_id
                    feedback: feedbackType,
                    session_id: SESSION_ID
                })
            });

            showFeedbackMessage();
        } catch (error) {
            console.error("Feedback API error:", error);
        }
    }

    // --- Event Listeners ---
    chatBubble.addEventListener('click', toggleChat);
    closeBtn.addEventListener('click', closeChat);
    sendBtn.addEventListener('click', sendMessage);
    chatInput.addEventListener('keydown', handleKeyDown);
    chatInput.addEventListener('input', adjustTextareaHeight);
    document.addEventListener('click', e => {
        if (isChatOpen && !chatWindow.contains(e.target) && !chatBubble.contains(e.target)) closeChat();
    });

    adjustTextareaHeight();
});

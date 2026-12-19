const CODE_SHARE_ALERT_CONFIG = {
    WORKER_URL: "https://codeshare-alert.sarangsalunkhe885.workers.dev",
    ADMIN_EMAIL: "admin@site.com",

    PROTECTED_PAGES: [
        "welcome.html",
        "files.html",
        "account.html",
        "admin.html"
    ],

    ADMIN_ONLY_PAGES: [
        "admin.html"
    ],

    ALERT_COOLDOWN: 30000,
    REGISTRATION_COOLDOWN: 86400000,
    DEVTOOLS_COOLDOWN: 300000,
    NETWORK_COOLDOWN: 60000,
    VISIBILITY_COOLDOWN: 60000,
    DOM_COOLDOWN: 60000,
    STORAGE_COOLDOWN: 60000,
    SCRIPT_COOLDOWN: 60000,
    PAGE_COOLDOWN: 60000
};

let firebaseApp = null;
let auth = null;
let currentUser = null;
let authReady = false;

const sentAlerts = new Map();

function getPageName() {
    const path = window.location.pathname;
    const name = path.split("/").pop();

    return name || "index.html";
}

function getCurrentURL() {
    return window.location.href;
}

function isAdmin(user = currentUser) {
    if (!user || !user.email) {
        return false;
    }

    return (
        user.email.toLowerCase() ===
        CODE_SHARE_ALERT_CONFIG.ADMIN_EMAIL.toLowerCase()
    );
}

function isLoggedIn() {
    return !!currentUser;
}

function getDeviceInfo() {
    return {
        userAgent: navigator.userAgent || "Unknown",
        platform: navigator.platform || "Unknown",
        language: navigator.language || "Unknown",
        screen:
            `${window.screen?.width || 0}x${window.screen?.height || 0}`,
        online: navigator.onLine
    };
}

function getAlertKey(type, reason) {
    return `${type}:${reason}`;
}

function canSendAlert(type, reason, cooldown) {
    const key = getAlertKey(type, reason);
    const now = Date.now();
    const previous = sentAlerts.get(key);

    if (previous && now - previous < cooldown) {
        return false;
    }

    sentAlerts.set(key, now);

    return true;
}

async function getFirebaseToken() {
    if (!currentUser) {
        return null;
    }

    try {
        return await currentUser.getIdToken(false);
    } catch {
        return null;
    }
}

async function sendAlert(
    type,
    reason,
    extra = {},
    options = {}
) {
    const cooldown =
        options.cooldown ??
        CODE_SHARE_ALERT_CONFIG.ALERT_COOLDOWN;

    if (
        !canSendAlert(
            type,
            reason,
            cooldown
        )
    ) {
        return {
            success: false,
            skipped: true,
            reason: "COOLDOWN"
        };
    }

    const user = currentUser;

    const payload = {
        type: type,
        reason: reason,

        page: getPageName(),
        url: getCurrentURL(),

        timestamp:
            new Date().toISOString(),

        user: {
            uid: user?.uid || "",
            email: user?.email || "",
            name:
                user?.displayName ||
                ""
        },

        device: getDeviceInfo(),

        extra: extra
    };

    const headers = {
        "Content-Type":
            "application/json"
    };

    if (user) {
        const token =
            await getFirebaseToken();

        if (token) {
            headers.Authorization =
                `Bearer ${token}`;
        }
    }

    try {
        const response =
            await fetch(
                `${CODE_SHARE_ALERT_CONFIG.WORKER_URL}/alert`,
                {
                    method: "POST",
                    headers: headers,
                    body:
                        JSON.stringify(
                            payload
                        ),
                    keepalive: true
                }
            );

        let data = null;

        try {
            data =
                await response.json();
        } catch {
            data = null;
        }

        if (!response.ok) {
            return {
                success: false,
                status:
                    response.status,
                data: data
            };
        }

        return {
            success: true,
            status:
                response.status,
            data: data
        };

    } catch (error) {
        return {
            success: false,
            error:
                error?.message ||
                "NETWORK_ERROR"
        };
    }
}

function initializeFirebase() {
    try {
        if (
            !window.firebase ||
            !window.firebase.initializeApp
        ) {
            return false;
        }

        if (
            window.firebase.apps &&
            window.firebase.apps.length
        ) {
            firebaseApp =
                window.firebase.apps[0];
        } else {
            return false;
        }

        if (window.firebase.auth) {
            auth =
                window.firebase.auth();
        }

        return !!auth;

    } catch {
        return false;
    }
}

async function initializeFirebaseModular() {
    try {
        const firebaseModule =
            await import(
                "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js"
            );

        const authModule =
            await import(
                "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js"
            );

        const existingApps =
            firebaseModule.getApps();

        if (existingApps.length) {
            firebaseApp =
                firebaseModule.getApp();
        } else {
            firebaseApp =
                firebaseModule.initializeApp({
                    apiKey:
                        "AIzaSyCq0_Tj1KeK_YpA-290dEmgLU4nZVwKs3Q",
                    authDomain:
                        "files-de36d.firebaseapp.com",
                    databaseURL:
                        "https://files-de36d-default-rtdb.firebaseio.com",
                    projectId:
                        "files-de36d",
                    storageBucket:
                        "files-de36d.firebasestorage.app",
                    messagingSenderId:
                        "118963654426",
                    appId:
                        "1:118963654426:web:9e9cd87928f4f07a50a6a3"
                });
        }

        auth =
            authModule.getAuth(
                firebaseApp
            );

        authModule.onAuthStateChanged(
            auth,
            async user => {
                const previousUser =
                    currentUser;

                currentUser = user;
                authReady = true;

                if (
                    user &&
                    !previousUser
                ) {
                    await checkNewRegistration(
                        user
                    );
                }

                if (!user) {
                    checkUnauthorizedPage();
                }

                createTestButton();
            }
        );

        return true;

    } catch (error) {
        console.error(
            "CodeShare security Firebase error:",
            error
        );

        return false;
    }
}

function checkUnauthorizedPage() {
    const page =
        getPageName();

    const protectedPage =
        CODE_SHARE_ALERT_CONFIG
            .PROTECTED_PAGES
            .includes(page);

    if (!protectedPage) {
        return;
    }

    if (currentUser) {
        if (
            CODE_SHARE_ALERT_CONFIG
                .ADMIN_ONLY_PAGES
                .includes(page) &&
            !isAdmin()
        ) {
            sendAlert(
                "UNAUTHORIZED_PAGE_ACCESS",
                "Non-admin user attempted to access admin page",
                {
                    attemptedPage:
                        page
                },
                {
                    cooldown: 60000
                }
            );
        }

        return;
    }

    sendAlert(
        "UNAUTHORIZED_PAGE_ACCESS",
        "User attempted to open a protected page without login",
        {
            attemptedPage:
                page
        },
        {
            cooldown: 60000
        }
    );
}

async function checkNewRegistration(user) {
    if (!user) {
        return;
    }

    const creationTime =
        user.metadata?.creationTime;

    if (!creationTime) {
        return;
    }

    const created =
        new Date(
            creationTime
        ).getTime();

    const age =
        Date.now() - created;

    if (
        age < 0 ||
        age > 10 * 60 * 1000
    ) {
        return;
    }

    const key =
        `registration:${user.uid}`;

    const previous =
        localStorage.getItem(key);

    if (previous) {
        return;
    }

    localStorage.setItem(
        key,
        String(Date.now())
    );

    await sendAlert(
        "NEW_REGISTRATION",
        "A new user has registered on CodeShare",
        {
            registrationEmail:
                user.email ||
                "Unknown"
        },
        {
            cooldown:
                CODE_SHARE_ALERT_CONFIG
                    .REGISTRATION_COOLDOWN
        }
    );
}

function monitorDevTools() {
    let detected = false;

    setInterval(() => {
        const widthDifference =
            window.outerWidth -
            window.innerWidth;

        const heightDifference =
            window.outerHeight -
            window.innerHeight;

        const isOpen =
            widthDifference > 160 ||
            heightDifference > 160;

        if (isOpen && !detected) {
            detected = true;

            sendAlert(
                "DEVTOOLS_DETECTED",
                "Possible browser Developer Tools detected",
                {
                    outerWidth:
                        window.outerWidth,
                    innerWidth:
                        window.innerWidth,
                    outerHeight:
                        window.outerHeight,
                    innerHeight:
                        window.innerHeight
                },
                {
                    cooldown:
                        CODE_SHARE_ALERT_CONFIG
                            .DEVTOOLS_COOLDOWN
                }
            );
        }

        if (!isOpen) {
            detected = false;
        }
    }, 2000);
}

function monitorKeyboardShortcuts() {
    document.addEventListener(
        "keydown",
        event => {
            let shortcut = null;

            if (
                event.key === "F12"
            ) {
                shortcut = "F12";
            }

            if (
                event.ctrlKey &&
                event.key.toLowerCase() ===
                    "u"
            ) {
                shortcut =
                    "CTRL + U";
            }

            if (
                event.ctrlKey &&
                event.shiftKey &&
                ["i", "j", "c"]
                    .includes(
                        event.key.toLowerCase()
                    )
            ) {
                shortcut =
                    `CTRL + SHIFT + ${event.key.toUpperCase()}`;
            }

            if (!shortcut) {
                return;
            }

            sendAlert(
                "SUSPICIOUS_KEYBOARD",
                "Suspicious browser security shortcut detected",
                {
                    shortcut:
                        shortcut
                },
                {
                    cooldown:
                        CODE_SHARE_ALERT_CONFIG
                            .ALERT_COOLDOWN
                }
            );
        },
        true
    );
}

function monitorDOMTampering() {
    let mutationCount = 0;
    let lastAlert = 0;

    const observer =
        new MutationObserver(
            mutations => {
                mutationCount +=
                    mutations.length;

                const now =
                    Date.now();

                if (
                    mutationCount > 100 &&
                    now - lastAlert >
                        CODE_SHARE_ALERT_CONFIG
                            .DOM_COOLDOWN
                ) {
                    lastAlert = now;

                    sendAlert(
                        "DOM_TAMPERING",
                        "Unusually large number of DOM mutations detected",
                        {
                            mutations:
                                mutationCount
                        },
                        {
                            cooldown:
                                CODE_SHARE_ALERT_CONFIG
                                    .DOM_COOLDOWN
                        }
                    );

                    mutationCount = 0;
                }
            }
        );

    if (document.documentElement) {
        observer.observe(
            document.documentElement,
            {
                childList: true,
                subtree: true,
                attributes: true
            }
        );
    }
}

function monitorStorageTampering() {
    window.addEventListener(
        "storage",
        event => {
            sendAlert(
                "STORAGE_TAMPERING",
                "Browser storage was changed by another document",
                {
                    key:
                        event.key ||
                        "Unknown",
                    oldValue:
                        event.oldValue ||
                        "",
                    newValue:
                        event.newValue ||
                        ""
                },
                {
                    cooldown:
                        CODE_SHARE_ALERT_CONFIG
                            .STORAGE_COOLDOWN
                }
            );
        }
    );
}

function monitorNetwork() {
    let lastStatus =
        navigator.onLine
            ? "ONLINE"
            : "OFFLINE";

    function handleChange(status) {
        if (
            status === lastStatus
        ) {
            return;
        }

        lastStatus =
            status;

        sendAlert(
            "NETWORK_CHANGE",
            "Network connectivity changed",
            {
                status:
                    status
            },
            {
                cooldown:
                    CODE_SHARE_ALERT_CONFIG
                        .NETWORK_COOLDOWN
            }
        );
    }

    window.addEventListener(
        "online",
        () => {
            handleChange(
                "ONLINE"
            );
        }
    );

    window.addEventListener(
        "offline",
        () => {
            handleChange(
                "OFFLINE"
            );
        }
    );
}

function monitorScriptErrors() {
    window.addEventListener(
        "error",
        event => {
            const target =
                event.target;

            if (
                target &&
                target.tagName ===
                    "SCRIPT"
            ) {
                sendAlert(
                    "SCRIPT_TAMPERING",
                    "A JavaScript file failed to load",
                    {
                        script:
                            target.src ||
                            target.getAttribute(
                                "src"
                            ) ||
                            "Inline script"
                    },
                    {
                        cooldown:
                            CODE_SHARE_ALERT_CONFIG
                                .SCRIPT_COOLDOWN
                    }
                );
            }
        },
        true
    );
}

function monitorPageTampering() {
    const originalTitle =
        document.title;

    const titleObserver =
        new MutationObserver(
            () => {
                if (
                    document.title !==
                    originalTitle
                ) {
                    sendAlert(
                        "PAGE_TAMPERING",
                        "Document title was changed after page load",
                        {
                            originalTitle:
                                originalTitle,
                            currentTitle:
                                document.title
                        },
                        {
                            cooldown:
                                CODE_SHARE_ALERT_CONFIG
                                    .PAGE_COOLDOWN
                        }
                    );
                }
            }
        );

    const titleElement =
        document.querySelector(
            "title"
        );

    if (titleElement) {
        titleObserver.observe(
            titleElement,
            {
                childList: true,
                characterData: true,
                subtree: true
            }
        );
    }
}

function monitorVisibility() {
    let lastState =
        document.visibilityState;

    document.addEventListener(
        "visibilitychange",
        () => {
            const state =
                document.visibilityState;

            if (
                state === lastState
            ) {
                return;
            }

            lastState =
                state;

            sendAlert(
                "PAGE_TAMPERING",
                "Page visibility state changed",
                {
                    status:
                        state
                },
                {
                    cooldown:
                        CODE_SHARE_ALERT_CONFIG
                            .VISIBILITY_COOLDOWN
                }
            );
        }
    );
}

function monitorContextMenu() {
    document.addEventListener(
        "contextmenu",
        () => {
            if (
                !isLoggedIn()
            ) {
                return;
            }

            sendAlert(
                "SUSPICIOUS_KEYBOARD",
                "Context menu interaction detected",
                {},
                {
                    cooldown:
                        120000
                }
            );
        },
        true
    );
}

function createTestButton() {
    if (!currentUser) {
        return;
    }

    if (
        document.getElementById(
            "codeshare-security-test"
        )
    ) {
        return;
    }

    const button =
        document.createElement(
            "button"
        );

    button.id =
        "codeshare-security-test";

    button.type =
        "button";

    button.textContent =
        "🧪 TEST ALERT";

    button.style.position =
        "fixed";

    button.style.right =
        "12px";

    button.style.bottom =
        "12px";

    button.style.zIndex =
        "2147483647";

    button.style.padding =
        "10px 14px";

    button.style.border =
        "0";

    button.style.borderRadius =
        "8px";

    button.style.cursor =
        "pointer";

    button.style.fontSize =
        "13px";

    button.style.fontWeight =
        "700";

    button.style.background =
        "#111";

    button.style.color =
        "#fff";

    button.addEventListener(
        "click",
        async () => {
            button.disabled =
                true;

            button.textContent =
                "⏳ Sending...";

            const result =
                await sendAlert(
                    "SECURITY_TEST",
                    "Manual security test initiated",
                    {
                        test:
                            "Mobile/Browser TEST ALERT"
                    },
                    {
                        cooldown:
                            5000
                    }
                );

            if (
                result.success
            ) {
                button.textContent =
                    "✅ SENT";
            } else if (
                result.skipped
            ) {
                button.textContent =
                    "⏳ WAIT";
            } else {
                button.textContent =
                    "❌ FAILED";
            }

            setTimeout(() => {
                button.disabled =
                    false;

               button.textContent =
                    "🧪 TEST ALERT";
            }, 3000);
        }
    );

    document.body.appendChild(
        button
    );
}

async function securityTest() {
    return await sendAlert(
        "SECURITY_TEST",
        "Security alert system manual test",
        {
            test:
                "JavaScript security test"
        },
        {
            cooldown:
                5000
        }
    );
}

async function mobileSecurityTest() {
    return await securityTest();
}

function startSecurityMonitoring() {
    monitorDevTools();
    monitorKeyboardShortcuts();
    monitorDOMTampering();
    monitorStorageTampering();
    monitorNetwork();
    monitorScriptErrors();
    monitorPageTampering();
    monitorVisibility();
    monitorContextMenu();
}

window.CodeShareSecurityAlerts = {
    send: sendAlert,
    test: securityTest,
    mobileTest:
        mobileSecurityTest,

    getCurrentUser: () =>
        currentUser,

    getCurrentPage:
        getPageName,

    getCurrentURL,

    isLoggedIn,
    isAdmin
};

document.addEventListener(
    "DOMContentLoaded",
    () => {
        checkUnauthorizedPage();
        startSecurityMonitoring();

        setTimeout(() => {
            initializeFirebaseModular();
        }, 100);
    }
);

window.addEventListener(
    "load",
    () => {
        checkUnauthorizedPage();

        setTimeout(() => {
            createTestButton();
        }, 1000);
    }
);
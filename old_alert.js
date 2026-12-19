// ============================================================
// CodeShare - Security Alert System
// Mobile Testing + Security Monitoring
// Version: 4.0
// ============================================================

import {
    initializeApp,
    getApps,
    getApp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";

import {
    getAuth,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";


// ============================================================
// FIREBASE CONFIG
// ============================================================

const firebaseConfig = {
    apiKey: "AIzaSyCq0_Tj1KeK_YpA-290dEmgLU4nZVwKs3Q",
    authDomain: "files-de36d.firebaseapp.com",
    databaseURL: "https://files-de36d-default-rtdb.firebaseio.com",
    projectId: "files-de36d",
    storageBucket: "files-de36d.firebasestorage.app",
    messagingSenderId: "118963654426",
    appId: "1:118963654426:web:9e9cd87928f4f07a50a6a3"
};


// ============================================================
// CLOUDFLARE WORKER
// ============================================================

const WORKER_URL =
    "https://codeshare-alert.sarangsalunkhe885.workers.dev";

const ALERT_URL = `${WORKER_URL}/alert`;

const ADMIN_EMAIL = "admin@site.com";


// ============================================================
// FIREBASE INITIALIZATION
// ============================================================

let app;
let auth;

try {

    if (getApps().length > 0) {
        app = getApp();
    } else {
        app = initializeApp(firebaseConfig);
    }

    auth = getAuth(app);

} catch (error) {

    console.error(
        "[CodeShare Security] Firebase initialization error:",
        error
    );
}


// ============================================================
// PAGE INFORMATION
// ============================================================

function getCurrentPage() {

    const path = window.location.pathname.toLowerCase();

    if (
        path === "/" ||
        path.endsWith("/index.html") ||
        path.endsWith("/index")
    ) {
        return "index.html";
    }

    if (path.includes("welcome")) {
        return "welcome.html";
    }

    if (path.includes("files")) {
        return "files.html";
    }

    if (path.includes("admin")) {
        return "admin.html";
    }

    if (path.includes("account")) {
        return "account.html";
    }

    if (path.includes("contact")) {
        return "contact.html";
    }

    return path.split("/").pop() || "unknown";
}


function getCurrentURL() {
    return window.location.href;
}


// ============================================================
// USER INFORMATION
// ============================================================

function getCurrentUser() {

    if (!auth) {
        return null;
    }

    return auth.currentUser || null;
}


function getUserInfo() {

    const user = getCurrentUser();

    if (!user) {

        return {
            loggedIn: false,
            email: "Not logged in",
            uid: "N/A",
            name: "Unknown",
            admin: false
        };
    }

    return {

        loggedIn: true,

        email: user.email || "Unknown",

        uid: user.uid || "Unknown",

        name:
            user.displayName ||
            (user.email ? user.email.split("@")[0] : "User"),

        admin:
            user.email &&
            user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
    };
}


// ============================================================
// FIREBASE TOKEN
// ============================================================

async function getFirebaseToken() {

    const user = getCurrentUser();

    if (!user) {
        return null;
    }

    try {

        return await user.getIdToken(true);

    } catch (error) {

        console.error(
            "[CodeShare Security] Token error:",
            error
        );

        return null;
    }
}


// ============================================================
// DUPLICATE ALERT PROTECTION
// ============================================================

function canSendAlert(key, cooldown = 10000) {

    try {

        const storageKey =
            `codeshare_alert_${key}`;

        const last =
            Number(sessionStorage.getItem(storageKey) || 0);

        const now = Date.now();

        if (now - last < cooldown) {
            return false;
        }

        sessionStorage.setItem(
            storageKey,
            String(now)
        );

        return true;

    } catch {

        return true;
    }
}


// ============================================================
// UI STATUS
// ============================================================

function showStatus(message, success = true) {

    let box =
        document.getElementById(
            "codeshare-security-status"
        );

    if (!box) {

        box = document.createElement("div");

        box.id =
            "codeshare-security-status";

        box.style.position = "fixed";
        box.style.left = "15px";
        box.style.right = "15px";
        box.style.bottom = "20px";
        box.style.padding = "14px";
        box.style.borderRadius = "12px";
        box.style.background =
            success ? "#123d24" : "#4a1515";
        box.style.color = "#fff";
        box.style.fontSize = "14px";
        box.style.fontFamily =
            "Arial, sans-serif";
        box.style.zIndex = "999999";
        box.style.boxShadow =
            "0 4px 20px rgba(0,0,0,.35)";

        document.body.appendChild(box);
    }

    box.textContent = message;

    setTimeout(() => {

        if (box) {
            box.remove();
        }

    }, 6000);
}


// ============================================================
// SEND ALERT
// ============================================================

async function sendAlert(
    type,
    reason,
    extra = {}
) {

    try {

        const userInfo = getUserInfo();

        const token =
            await getFirebaseToken();

        const payload = {

            type: type || "UNKNOWN",

            reason:
                reason ||
                "No reason provided",

            page:
                getCurrentPage(),

            url:
                getCurrentURL(),

            timestamp:
                new Date().toISOString(),

            user: {

                loggedIn:
                    userInfo.loggedIn,

                email:
                    userInfo.email,

                uid:
                    userInfo.uid,

                name:
                    userInfo.name,

                admin:
                    userInfo.admin
            },

            device: {

                userAgent:
                    navigator.userAgent,

                language:
                    navigator.language,

                platform:
                    navigator.platform || "Unknown",

                screen:
                    `${screen.width}x${screen.height}`,

                online:
                    navigator.onLine,

                mobile:
                    /Android|iPhone|iPad|iPod/i.test(
                        navigator.userAgent
                    )
            },

            extra: extra || {}
        };


        const headers = {

            "Content-Type":
                "application/json"
        };


        if (token) {

            headers["Authorization"] =
                `Bearer ${token}`;
        }


        console.log(
            "[CodeShare Security] Sending alert:",
            payload
        );


        const response =
            await fetch(
                ALERT_URL,
                {
                    method: "POST",
                    headers: headers,
                    body: JSON.stringify(payload),
                    keepalive: true
                }
            );


        const text =
            await response.text();


        let result;

        try {

            result =
                JSON.parse(text);

        } catch {

            result = {
                raw: text
            };
        }


        console.log(
            "[CodeShare Security] Worker response:",
            response.status,
            result
        );


        if (!response.ok) {

            throw new Error(
                `Worker HTTP ${response.status}: ${
                    result?.error ||
                    result?.message ||
                    text
                }`
            );
        }


        return {

            success: true,

            status:
                response.status,

            result:
                result
        };


    } catch (error) {

        console.error(
            "[CodeShare Security] Alert failed:",
            error
        );


        return {

            success: false,

            error:
                error.message
        };
    }
}


// ============================================================
// MOBILE TEST ALERT
// ============================================================

async function mobileSecurityTest() {

    showStatus(
        "🔄 Security alert test भेजा जा रहा है...",
        true
    );


    const result =
        await sendAlert(

            "SECURITY_TEST",

            "Mobile security alert system test",

            {

                test:
                    true,

                source:
                    "Mobile TEST ALERT button",

                testTime:
                    new Date().toISOString()
            }
        );


    if (result.success) {

        showStatus(
            "✅ Alert successfully sent! Telegram check करें.",
            true
        );

    } else {

        showStatus(
            `❌ Alert failed: ${result.error}`,
            false
        );
    }


    return result;
}


// ============================================================
// TEST BUTTON
// ============================================================

function createMobileTestButton() {

    if (
        document.getElementById(
            "codeshare-security-test-button"
        )
    ) {
        return;
    }


    const page =
        getCurrentPage();


    // Test button केवल protected pages पर
    if (
        page === "index.html" ||
        page === "contact.html" ||
        page === "unknown"
    ) {
        return;
    }


    const button =
        document.createElement("button");


    button.id =
        "codeshare-security-test-button";


    button.innerHTML =
        "🔔 TEST ALERT";


    button.type =
        "button";


    button.style.position =
        "fixed";

    button.style.right =
        "15px";

    button.style.bottom =
        "80px";

    button.style.padding =
        "12px 16px";

    button.style.border =
        "none";

    button.style.borderRadius =
        "25px";

    button.style.background =
        "#111";

    button.style.color =
        "#fff";

    button.style.fontWeight =
        "bold";

    button.style.fontSize =
        "13px";

    button.style.zIndex =
        "999998";

    button.style.boxShadow =
        "0 4px 15px rgba(0,0,0,.35)";


    button.addEventListener(
        "click",
        mobileSecurityTest
    );


    document.body.appendChild(button);
}


// ============================================================
// UNAUTHORIZED PAGE ACCESS
// ============================================================

async function monitorUnauthorizedAccess() {

    const protectedPages = [

        "welcome.html",
        "files.html",
        "account.html",
        "admin.html"
    ];


    const page =
        getCurrentPage();


    if (
        !protectedPages.includes(page)
    ) {
        return;
    }


    const user =
        getCurrentUser();


    if (!user) {

        if (
            !canSendAlert(
                "unauthorized_" + page,
                15000
            )
        ) {
            return;
        }


        await sendAlert(

            "UNAUTHORIZED_PAGE_ACCESS",

            "User attempted to open a protected page without login",

            {

                attemptedPage:
                    page,

                attemptedURL:
                    getCurrentURL()
            }
        );
    }
}


// ============================================================
// NEW REGISTRATION MONITOR
// ============================================================

async function monitorNewRegistration(user) {

    if (!user) {
        return;
    }


    if (!user.metadata) {
        return;
    }


    const creationTime =
        user.metadata.creationTime;


    if (!creationTime) {
        return;
    }


    const created =
        new Date(creationTime).getTime();


    const age =
        Date.now() - created;


    // New account = last 5 minutes
    if (
        age >= 0 &&
        age <= 5 * 60 * 1000
    ) {

        const key =
            `new_registration_${user.uid}`;


        if (
            !canSendAlert(
                key,
                24 * 60 * 60 * 1000
            )
        ) {
            return;
        }


        await sendAlert(

            "NEW_REGISTRATION",

            "A new CodeShare user account was created",

            {

                registrationTime:
                    creationTime,

                registrationAge:
                    `${Math.floor(age / 1000)} seconds`,

                registrationEmail:
                    user.email || "Unknown"
            }
        );
    }
}


// ============================================================
// DEVTOOLS / INSPECT DETECTION
// ============================================================

let devtoolsAlertSent = false;


function monitorDevTools() {

    let detected = false;


    const threshold = 160;


    const widthDifference =
        window.outerWidth -
        window.innerWidth;


    const heightDifference =
        window.outerHeight -
        window.innerHeight;


    if (
        widthDifference > threshold ||
        heightDifference > threshold
    ) {

        detected = true;
    }


    if (
        detected &&
        !devtoolsAlertSent
    ) {

        devtoolsAlertSent = true;


        sendAlert(

            "DEVTOOLS_DETECTED",

            "Possible browser developer tools / inspect panel detected",

            {

                outerWidth:
                    window.outerWidth,

                innerWidth:
                    window.innerWidth,

                outerHeight:
                    window.outerHeight,

                innerHeight:
                    window.innerHeight
            }
        );
    }
}


// ============================================================
// SUSPICIOUS KEYBOARD SHORTCUTS
// ============================================================

document.addEventListener(
    "keydown",
    function(event) {

        let shortcut = null;


        if (event.key === "F12") {

            shortcut = "F12";
        }


        if (
            event.ctrlKey &&
            event.key.toLowerCase() === "u"
        ) {

            shortcut = "CTRL+U";
        }


        if (
            event.ctrlKey &&
            event.shiftKey &&
            ["i", "j", "c"].includes(
                event.key.toLowerCase()
            )
        ) {

            shortcut =
                `CTRL+SHIFT+${event.key.toUpperCase()}`;
        }


        if (!shortcut) {
            return;
        }


        event.preventDefault();


        if (
            !canSendAlert(
                "shortcut_" + shortcut,
                10000
            )
        ) {
            return;
        }


        sendAlert(

            "SUSPICIOUS_KEYBOARD",

            "Suspicious browser/developer shortcut detected",

            {

                shortcut:
                    shortcut
            }
        );
    }
);


// ============================================================
// DOM TAMPERING MONITOR
// ============================================================

let domMutationCount = 0;

let domMutationStart =
    Date.now();


const domObserver =
    new MutationObserver(
        function(mutations) {

            domMutationCount +=
                mutations.length;


            const now =
                Date.now();


            const elapsed =
                now -
                domMutationStart;


            if (elapsed >= 1000) {

                if (
                    domMutationCount > 150
                ) {

                    if (
                        canSendAlert(
                            "dom_tampering",
                            30000
                        )
                    ) {

                        sendAlert(

                            "DOM_TAMPERING",

                            "Abnormally high DOM modification activity detected",

                            {

                                mutations:
                                    domMutationCount,

                                interval:
                                    elapsed + " ms"
                            }
                        );
                    }
                }


                domMutationCount = 0;

                domMutationStart =
                    now;
            }
        }
    );


function startDOMMonitoring() {

    try {

        domObserver.observe(
            document.documentElement,
            {
                childList: true,
                subtree: true,
                attributes: true
            }
        );

    } catch (error) {

        console.error(
            "[CodeShare Security] DOM observer error:",
            error
        );
    }
}


// ============================================================
// STORAGE TAMPERING
// ============================================================

window.addEventListener(
    "storage",
    function(event) {

        if (
            !canSendAlert(
                "storage_change",
                15000
            )
        ) {
            return;
        }


        sendAlert(

            "STORAGE_TAMPERING",

            "Browser storage was modified from another context",

            {

                key:
                    event.key,

                oldValue:
                    event.oldValue,

                newValue:
                    event.newValue
            }
        );
    }
);


// ============================================================
// NETWORK CHANGE
// ============================================================

window.addEventListener(
    "offline",
    function() {

        if (
            !canSendAlert(
                "offline",
                30000
            )
        ) {
            return;
        }


        sendAlert(

            "NETWORK_CHANGE",

            "Device went offline",

            {
                status:
                    "offline"
            }
        );
    }
);


window.addEventListener(
    "online",
    function() {

        if (
            !canSendAlert(
                "online",
                30000
            )
        ) {
            return;
        }


        sendAlert(

            "NETWORK_CHANGE",

            "Device came back online",

            {
                status:
                    "online"
            }
        );
    }
);


// ============================================================
// SCRIPT ERROR MONITOR
// ============================================================

window.addEventListener(
    "error",
    function(event) {

        const target =
            event.target;


        if (
            target &&
            target.tagName === "SCRIPT"
        ) {

            if (
                !canSendAlert(
                    "script_error_" +
                    (target.src || "unknown"),
                    30000
                )
            ) {
                return;
            }


            sendAlert(

                "SCRIPT_TAMPERING",

                "A script failed to load or was modified",

                {

                    script:
                        target.src ||
                        "Unknown script"
                }
            );
        }
    },
    true
);


// ============================================================
// PAGE TITLE TAMPERING
// ============================================================

let originalTitle =
    document.title;


const titleObserver =
    new MutationObserver(
        function() {

            if (
                document.title !==
                originalTitle
            ) {

                if (
                    !canSendAlert(
                        "title_tampering",
                        30000
                    )
                ) {
                    return;
                }


                sendAlert(

                    "PAGE_TAMPERING",

                    "Page title was unexpectedly modified",

                    {

                        originalTitle:
                            originalTitle,

                        currentTitle:
                            document.title
                    }
                );


                originalTitle =
                    document.title;
            }
        }
    );


function startTitleMonitoring() {

    try {

        const title =
            document.querySelector("title");


        if (title) {

            titleObserver.observe(
                title,
                {
                    childList: true,
                    subtree: true
                }
            );
        }

    } catch {}
}


// ============================================================
// PAGE VISIBILITY
// ============================================================

document.addEventListener(
    "visibilitychange",
    function() {

        if (
            document.hidden
        ) {

            return;
        }


        console.log(
            "[CodeShare Security] Page visible"
        );
    }
);


// ============================================================
// AUTH STATE MONITOR
// ============================================================

if (auth) {

    onAuthStateChanged(
        auth,
        async function(user) {

            console.log(
                "[CodeShare Security] Auth state:",
                user ?
                    user.email :
                    "Logged out"
            );


            if (user) {

                await monitorNewRegistration(
                    user
                );


                setTimeout(
                    createMobileTestButton,
                    1000
                );

            } else {

                await monitorUnauthorizedAccess();
            }
        }
    );
}


// ============================================================
// SECURITY TEST FUNCTION
// ============================================================

async function securityTest() {

    return await mobileSecurityTest();
}


// ============================================================
// PUBLIC API
// ============================================================

window.CodeShareSecurityAlerts = {

    send:
        sendAlert,

    test:
        securityTest,

    mobileTest:
        mobileSecurityTest,

    getCurrentUser:
        getCurrentUser,

    getCurrentPage:
        getCurrentPage,

    getCurrentURL:
        getCurrentURL,

    isLoggedIn:
        function() {
            return !!getCurrentUser();
        },

    isAdmin:
        function() {

            const user =
                getCurrentUser();

            return !!(
                user &&
                user.email &&
                user.email.toLowerCase() ===
                ADMIN_EMAIL.toLowerCase()
            );
        }
};


// ============================================================
// START MONITORS
// ============================================================

startDOMMonitoring();

startTitleMonitoring();


// DevTools monitoring
setInterval(
    monitorDevTools,
    2000
);


console.log(
    "%cCodeShare Security Alerts v4.0 loaded",
    "font-weight:bold;font-size:14px;"
);

console.log(
    "[CodeShare Security] Worker:",
    WORKER_URL
);

console.log(
    "[CodeShare Security] Current page:",
    getCurrentPage()
);
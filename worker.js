
const ADMIN_EMAIL = "admin@site.com";

const DEFAULT_CHAT_ID =
    "8914065442";

const CORS_HEADERS = {

    "Access-Control-Allow-Origin": "*",

    "Access-Control-Allow-Methods":
        "GET, POST, OPTIONS",

    "Access-Control-Allow-Headers":
        "Content-Type, Authorization, X-Alert-Key",

    "Content-Type":
        "application/json; charset=UTF-8"
};

function json(
    data,
    status = 200
) {

    return new Response(
        JSON.stringify(
            data,
            null,
            2
        ),
        {
            status,
            headers:
                CORS_HEADERS
        }
    );
}

function handleOptions() {

    return new Response(
        null,
        {
            status: 204,
            headers:
                CORS_HEADERS
        }
    );
}

function getBearerToken(request) {

    const authorization =
        request.headers.get(
            "Authorization"
        );


    if (!authorization) {
        return null;
    }


    if (
        !authorization.startsWith(
            "Bearer "
        )
    ) {
        return null;
    }


    return authorization
        .substring(7)
        .trim();
}

async function verifyFirebaseToken(
    idToken,
    env
) {

    if (!idToken) {

        return {
            valid: false,
            reason:
                "NO_ID_TOKEN"
        };
    }


    if (!env.FIREBASE_API_KEY) {

        return {
            valid: false,
            reason:
                "FIREBASE_API_KEY_NOT_CONFIGURED"
        };
    }


    try {

        const response =
            await fetch(

                "https://identitytoolkit.googleapis.com/v1/accounts:lookup" +
                "?key=" +
                encodeURIComponent(
                    env.FIREBASE_API_KEY
                ),

                {
                    method:
                        "POST",

                    headers: {
                        "Content-Type":
                            "application/json"
                    },

                    body:
                        JSON.stringify({
                            idToken:
                                idToken
                        })
                }
            );


        const data =
            await response.json();


        if (
            !response.ok ||
            !data.users ||
            !data.users.length
        ) {

            return {
                valid: false,

                reason:
                    "INVALID_FIREBASE_TOKEN",

                firebaseStatus:
                    response.status,

                firebase:
                    data
            };
        }


        const user =
            data.users[0];


        return {

            valid:
                true,

            uid:
                user.localId || "",

            email:
                (
                    user.email || ""
                ).toLowerCase(),

            emailVerified:
                user.emailVerified === true,

            displayName:
                user.displayName || "",

            createdAt:
                user.createdAt || "",

            lastLoginAt:
                user.lastLoginAt || ""
        };


    } catch (error) {

        return {

            valid:
                false,

            reason:
                "FIREBASE_VERIFY_EXCEPTION",

            error:
                String(error)
        };
    }
}

async function sendTelegramMessage(
    message,
    env
) {

    if (
        !env.TELEGRAM_BOT_TOKEN
    ) {

        return {

            success:
                false,

            error:
                "TELEGRAM_BOT_TOKEN_NOT_CONFIGURED"
        };
    }


    const chatId =
        env.TELEGRAM_CHAT_ID ||
        DEFAULT_CHAT_ID;


    if (!chatId) {

        return {

            success:
                false,

            error:
                "TELEGRAM_CHAT_ID_NOT_CONFIGURED"
        };
    }
    
    const safeMessage =
        String(message)
            .slice(0, 4000);


    const telegramURL =
        "https://api.telegram.org/bot" +
        env.TELEGRAM_BOT_TOKEN +
        "/sendMessage";


    try {

        const response =
            await fetch(
                telegramURL,
                {
                    method:
                        "POST",

                    headers: {
                        "Content-Type":
                            "application/json"
                    },

                    body:
                        JSON.stringify({

                            chat_id:
                                chatId,

                            text:
                                safeMessage,

                            disable_web_page_preview:
                                true
                        })
                }
            );


        const data =
            await response.json();


        if (
            !response.ok ||
            data.ok !== true
        ) {

            console.log(
                "Telegram API error:",
                {
                    telegramStatus:
                        response.status,

                    telegram:
                        data
                }
            );


            return {

                success:
                    false,

                telegramStatus:
                    response.status,

                telegram:
                    data
            };
        }


        return {

            success:
                true,

            telegramStatus:
                response.status,

            telegram:
                data
        };


    } catch (error) {

        console.log(
            "Telegram exception:",
            String(error)
        );


        return {

            success:
                false,

            error:
                String(error)
        };
    }
}

function formatDateTime(
    timestamp
) {

    try {

        const date =
            new Date(timestamp);


        return date.toLocaleString(
            "en-IN",
            {
                timeZone:
                    "Asia/Kolkata",

                year:
                    "numeric",

                month:
                    "2-digit",

                day:
                    "2-digit",

                hour:
                    "2-digit",

                minute:
                    "2-digit",

                second:
                    "2-digit",

                hour12:
                    true
            }
        ) + " IST";

    } catch {

        return String(
            timestamp || "Unknown"
        );
    }
}

function getAlertTitle(
    type
) {

    switch (type) {

        case "UNAUTHORIZED_PAGE_ACCESS":
            return "🚫 UNAUTHORIZED PAGE ACCESS";

        case "NEW_REGISTRATION":
            return "👤 NEW USER REGISTRATION";

        case "DEVTOOLS_DETECTED":
            return "🛠️ DEVELOPER TOOLS DETECTED";

        case "SUSPICIOUS_KEYBOARD":
            return "⌨️ SUSPICIOUS KEYBOARD ACTIVITY";

        case "DOM_TAMPERING":
            return "⚠️ POSSIBLE DOM TAMPERING";

        case "STORAGE_TAMPERING":
            return "💾 STORAGE TAMPERING";

        case "NETWORK_CHANGE":
            return "🌐 NETWORK STATUS CHANGE";

        case "SCRIPT_TAMPERING":
            return "📜 SCRIPT TAMPERING / SCRIPT ERROR";

        case "PAGE_TAMPERING":
            return "⚠️ PAGE TAMPERING";

        case "SECURITY_TEST":
            return "🧪 SECURITY SYSTEM TEST";

        default:
            return "🚨 CODESHARE SECURITY ALERT";
    }
}

function formatSecurityAlert(
    event,
    user,
    request
) {

    const type =
        String(
            event.type ||
            "UNKNOWN_EVENT"
        );


    const title =
        getAlertTitle(
            type
        );


    const reason =
        String(
            event.reason ||
            event.message ||
            "No reason provided"
        );


    const page =
        String(
            event.page ||
            "Unknown"
        );


    const url =
        String(
            event.url ||
            "Unknown"
        );


    const timestamp =
        event.timestamp ||
        new Date().toISOString();


    const email =
        user?.email ||
        event.email ||
        "Not logged in";


    const uid =
        user?.uid ||
        event.uid ||
        "N/A";


    const displayName =
        user?.displayName ||
        event.displayName ||
        "N/A";


    const emailVerified =
        user
            ? (
                user.emailVerified
                    ? "Yes"
                    : "No"
            )
            : (
                event.emailVerified
                    ? "Yes"
                    : "No"
            );


    const ip =
        request.headers.get(
            "CF-Connecting-IP"
        ) ||
        "Unknown";


    const country =
        request.headers.get(
            "CF-IPCountry"
        ) ||
        "Unknown";


    const userAgent =
        request.headers.get(
            "User-Agent"
        ) ||
        "Unknown";


    const extraLines = [];


    if (
        event.shortcut
    ) {

        extraLines.push(
            `⌨️ Shortcut: ${event.shortcut}`
        );
    }


    if (
        event.mutationCount
    ) {

        extraLines.push(
            `📊 DOM Mutations: ${event.mutationCount}`
        );
    }


    if (
        event.scriptURL
    ) {

        extraLines.push(
            `📜 Script: ${event.scriptURL}`
        );
    }


    if (
        event.originalTitle
    ) {

        extraLines.push(
            `🔤 Old Title: ${event.originalTitle}`
        );
    }


    if (
        event.newTitle
    ) {

        extraLines.push(
            `🔤 New Title: ${event.newTitle}`
        );
    }


    if (
        event.networkStatus
    ) {

        extraLines.push(
            `🌐 Network: ${event.networkStatus}`
        );
    }


    if (
        event.attemptedPage
    ) {

        extraLines.push(
            `🎯 Attempted Page: ${event.attemptedPage}`
        );
    }


    if (
        event.registrationTime
    ) {

        extraLines.push(
            `📝 Registration: ${formatDateTime(event.registrationTime)}`
        );
    }


    const extra =
        extraLines.length
            ? "\n" +
              extraLines.join("\n")
            : "";


    return `
🚨 CODESHARE SECURITY ALERT
        ----
🔴 ALERT TYPE
${title}
        ----

📝 REASON
${reason}

👤 USER INFORMATION
Email: ${email}
Name: ${displayName}
UID: ${uid}
Email Verified: ${emailVerified}

📄 PAGE INFORMATION
Page: ${page}
URL: ${url}

🕐 TIME
${formatDateTime(timestamp)}

🌐 NETWORK
IP: ${ip}
Country: ${country}

📱 DEVICE / BROWSER
${userAgent}
${extra}

         ----
🛡️ CodeShare Security System
         ----
`.trim();
}

async function handleTest(
    env
) {

    const message = `
🧪 CODESHARE TELEGRAM TEST
    ---- ---- ----

Telegram connection is working.

Worker:
codeshare-alert

Chat ID:
${env.TELEGRAM_CHAT_ID || DEFAULT_CHAT_ID}

Time:
${formatDateTime(
    new Date().toISOString()
)}

Status:
✅ Worker → Telegram

    ---- ---- ----
`.trim();


    const result =
        await sendTelegramMessage(
            message,
            env
        );


    return json(
        {
            ok:
                result.success,

            test:
                true,

            result:
                result
        },

        result.success
            ? 200
            : 500
    );
}

export default {

    async fetch(
        request,
        env,
        ctx
    ) {

        const url =
            new URL(
                request.url
            );


        const path =
            url.pathname;


        const method =
            request.method.toUpperCase();
        
        if (
            method ===
            "OPTIONS"
        ) {

            return handleOptions();
        }
        
        if (
            path === "/" &&
            method === "GET"
        ) {

            return json({

                ok:
                    true,

                service:
                    "CodeShare Security Alert Worker",

                status:
                    "online",

                version:
                    "3.0",

                endpoints: [
                    "GET /",
                    "GET /test",
                    "POST /alert"
                ]
            });
        }
        
        if (
            path === "/test" &&
            method === "GET"
        ) {

            return await handleTest(
                env
            );
        }
        
        if (
            path !== "/alert"
        ) {

            return json(
                {
                    ok:
                        false,

                    error:
                        "NOT_FOUND"
                },
                404
            );
        }


        if (
            method !== "POST"
        ) {

            return json(
                {
                    ok:
                        false,

                    error:
                        "METHOD_NOT_ALLOWED",

                    allowed:
                        "POST"
                },
                405
            );
        }
        
        let body;


        try {

            body =
                await request.json();

        } catch {

            return json(
                {
                    ok:
                        false,

                    error:
                        "INVALID_JSON"
                },
                400
            );
        }
        
        const eventType =
            String(
                body.type ||
                ""
            ).trim();


        if (!eventType) {

            return json(
                {
                    ok:
                        false,

                    error:
                        "EVENT_TYPE_REQUIRED"
                },
                400
            );
        }
        
        const token =
            getBearerToken(
                request
            );


        let user =
            null;
        
        if (
            eventType ===
            "UNAUTHORIZED_PAGE_ACCESS"
        ) {

            if (token) {

                const verification =
                    await verifyFirebaseToken(
                        token,
                        env
                    );


                if (
                    verification.valid
                ) {

                    user =
                        verification;
                }
            }

        } else {
            
            if (!token) {

                return json(
                    {
                        ok:
                            false,

                        error:
                            "AUTHENTICATION_REQUIRED",

                        eventType:
                            eventType
                    },
                    401
                );
            }


            const verification =
                await verifyFirebaseToken(
                    token,
                    env
                );


            if (
                !verification.valid
            ) {

                return json(
                    {
                        ok:
                            false,

                        error:
                            "INVALID_AUTHENTICATION",

                        reason:
                            verification.reason
                    },
                    401
                );
            }


            user =
                verification;
        }
        
        const telegramMessage =
            formatSecurityAlert(
                body,
                user,
                request
            );
        
        const telegramResult =
            await sendTelegramMessage(
                telegramMessage,
                env
            );

        if (
            !telegramResult.success
        ) {

            return json(
                {
                    ok:
                        false,

                    error:
                        "TELEGRAM_SEND_FAILED",

                    eventType:
                        eventType,

                    telegram:
                        telegramResult
                },
                502
            );
        }

        return json({

            ok:
                true,

            message:
                "Security alert sent successfully.",

            eventType:
                eventType,

            telegram:
                {
                    ok:
                        true,

                    status:
                        telegramResult
                            .telegramStatus
                }
        });
    }
};

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
    getAuth,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
    getDatabase,
    ref,
    set,
    get,
    update,
    remove,
    onValue
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

// =====================================
// FIREBASE CONFIGURATION
// =====================================

const firebaseConfig = {
    apiKey: "AIzaSyDte4GUHOoAlE3FERAl8NJr3P7NmA2d6g4",
    authDomain: "ev-project-ea9f8.firebaseapp.com",
    databaseURL: "https://ev-project-ea9f8-default-rtdb.firebaseio.com",
    projectId: "ev-project-ea9f8",
    storageBucket: "ev-project-ea9f8.firebasestorage.app",
    messagingSenderId: "517461663848",
    appId: "1:517461663848:web:66164b089470255d1b5bdd",
    measurementId: "G-3PL9Y6V91L"
};

// अपना Firebase Admin UID यहाँ डालना।
const ADMIN_UID = "9947St7aITUFejzM8OTE9dTrzCT2";

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

// =====================================
// GLOBAL VARIABLES
// =====================================

const $ = id => document.getElementById(id);

let allKeys = {};
let unsubscribe = null;

// =====================================
// MESSAGE
// =====================================

function showMessage(id, text, success = false) {
    const element = $(id);
    element.textContent = text;
    element.style.color = success ? "#7af0bf" : "#ffaaa9";
}

// =====================================
// LICENSE KEY GENERATOR
// =====================================

function generateLicenseKey() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const random = new Uint8Array(16);

    crypto.getRandomValues(random);

    const result = Array.from(random)
        .map(number => chars[number % chars.length]);

    return "CK1-" +
        result.slice(0, 4).join("") + "-" +
        result.slice(4, 8).join("") + "-" +
        result.slice(8, 12).join("") + "-" +
        result.slice(12, 16).join("");
}

// =====================================
// EXPIRY SYSTEM
// =====================================

function getExpiry() {
    const value = $("expiry").value;

    if (value === "0") return 0;

    if (value === "custom") {
        const date = $("customExpiry").value;

        if (!date) {
            throw new Error("Custom expiry date select karo.");
        }

        const timestamp = new Date(date).getTime();

        if (!Number.isFinite(timestamp) || timestamp <= Date.now()) {
            throw new Error("Future expiry date select karo.");
        }

        return timestamp;
    }

    return Date.now() + Number(value) * 86400000;
}

function formatDate(timestamp) {
    if (!timestamp || timestamp === 0) {
        return "Never";
    }

    return new Date(timestamp).toLocaleString();
}

function getStatus(data) {
    if (data.status === "banned") return "banned";

    if (data.expiresAt && Date.now() > data.expiresAt) {
        return "expired";
    }

    return "active";
}

// =====================================
// ADMIN LOGIN
// =====================================

$("loginForm").addEventListener("submit", async event => {
    event.preventDefault();

    showMessage("loginMessage", "Logging in...");

    try {
        await signInWithEmailAndPassword(
            auth,
            $("adminEmail").value.trim(),
            $("adminPassword").value
        );
    } catch (error) {
        showMessage("loginMessage", error.message);
    }
});

// =====================================
// REMOTE UPDATE CONTROL
// Firebase path: appConfig/updateDialog
// { enabled:boolean, message:string, buttonTitle:string, url:string, updatedAt:number }
// The app (DEX) reads this same path, so this page is the single source of truth.
// =====================================

const UPDATE_PATH = "appConfig/updateDialog";

function isValidUpdateUrl(value) {
    try {
        const u = new URL(value);
        return u.protocol === "https:" || u.protocol === "http:";
    } catch (e) {
        return false;
    }
}

function buildUpdatePayload(enabled, message, buttonTitle, url) {
    message = (message || "").trim();
    buttonTitle = (buttonTitle || "").trim();
    url = (url || "").trim();

    if (message.length > 500) {
        return { error: "Message is too long (max 500 characters)." };
    }
    if (buttonTitle.length > 40) {
        return { error: "Button title is too long (max 40 characters)." };
    }
    if (url.length > 500) {
        return { error: "URL is too long (max 500 characters)." };
    }
    if (url && !isValidUpdateUrl(url)) {
        return { error: "Enter a valid URL starting with https:// or http://" };
    }
    if (enabled) {
        if (!message) {
            return { error: "Write the update message before turning the dialog ON." };
        }
        if (!buttonTitle) {
            return { error: "Write the button title before turning the dialog ON." };
        }
        if (!url) {
            return { error: "Enter the update download URL before turning the dialog ON." };
        }
    }

    return {
        data: {
            enabled: !!enabled,
            message: message,
            buttonTitle: buttonTitle,
            url: url,
            updatedAt: Date.now()
        }
    };
}

function renderUpdateState(enabled) {
    $("updateEnabled").checked = !!enabled;
    const badge = $("updateBadge");
    badge.textContent = enabled ? "ON" : "OFF";
    badge.className = "update-badge " + (enabled ? "on" : "off");
    $("updateStateText").textContent = enabled
        ? "Currently ON - users see only the update message and button."
        : "Currently OFF - the normal login dialog is shown.";
}

async function loadUpdateSettings() {
    showMessage("updateSaveMessage", "Loading update settings...", true);
    try {
        const snap = await get(ref(db, UPDATE_PATH));
        const d = snap.exists() ? snap.val() : {};
        $("updateMessage").value = d.message || "";
        $("updateButtonTitle").value = d.buttonTitle || "";
        $("updateUrl").value = d.url || "";
        renderUpdateState(d.enabled === true);
        $("updateMeta").textContent = d.updatedAt
            ? "Last saved: " + new Date(d.updatedAt).toLocaleString()
            : "No update settings saved yet.";
        showMessage("updateSaveMessage", "", true);
    } catch (error) {
        showMessage(
            "updateSaveMessage",
            "Could not load update settings: " + error.message
        );
    }
}

$("updateEnabled").addEventListener("change", () => {
    renderUpdateState($("updateEnabled").checked);
});

$("saveUpdateBtn").addEventListener("click", async () => {
    const result = buildUpdatePayload(
        $("updateEnabled").checked,
        $("updateMessage").value,
        $("updateButtonTitle").value,
        $("updateUrl").value
    );

    if (result.error) {
        showMessage("updateSaveMessage", result.error);
        return;
    }

    const btn = $("saveUpdateBtn");
    btn.disabled = true;
    btn.textContent = "SAVING...";
    showMessage("updateSaveMessage", "Saving...", true);

    try {
        await set(ref(db, UPDATE_PATH), result.data);

        $("updateMessage").value = result.data.message;
        $("updateButtonTitle").value = result.data.buttonTitle;
        $("updateUrl").value = result.data.url;
        renderUpdateState(result.data.enabled);
        $("updateMeta").textContent =
            "Last saved: " + new Date(result.data.updatedAt).toLocaleString();

        showMessage(
            "updateSaveMessage",
            result.data.enabled
                ? "Saved. Update dialog is ON - the app will follow within a few seconds."
                : "Saved. Update dialog is OFF - the app will show the normal dialog.",
            true
        );
    } catch (error) {
        const denied = /permission/i.test(error.message || "");
        showMessage(
            "updateSaveMessage",
            denied
                ? "Save failed: permission denied. Publish the updated Firebase rules (appConfig/updateDialog) and make sure you are signed in as the admin."
                : "Save failed: " + error.message
        );
    } finally {
        btn.disabled = false;
        btn.textContent = "SAVE SETTINGS";
    }
});


// =====================================
// ADMIN AUTHORIZATION
// =====================================

onAuthStateChanged(auth, user => {
    if (user && user.uid === ADMIN_UID) {

        $("loginSection").classList.add("hidden");
        $("dashboard").classList.remove("hidden");
        $("logoutBtn").classList.remove("hidden");

        startDatabaseListener();
        loadUpdateSettings();

    } else {

        if (unsubscribe) {
            unsubscribe();
            unsubscribe = null;
        }

        $("dashboard").classList.add("hidden");
        $("logoutBtn").classList.add("hidden");
        $("loginSection").classList.remove("hidden");

        if (user) {
            signOut(auth);

            showMessage(
                "loginMessage",
                "Unauthorized Admin Account."
            );
        }
    }
});

// =====================================
// LOGOUT
// =====================================

$("logoutBtn").addEventListener("click", async () => {
    await signOut(auth);
});

// =====================================
// CUSTOM EXPIRY
// =====================================

$("expiry").addEventListener("change", () => {
    $("customDateBox").classList.toggle(
        "hidden",
        $("expiry").value !== "custom"
    );
});

// =====================================
// CREATE LICENSE
// =====================================

$("createKeyForm").addEventListener("submit", async event => {
    event.preventDefault();

    try {
        const key = generateLicenseKey();
        const expiresAt = getExpiry();
        const deviceLimit = Number($("deviceLimit").value);

        const keyData = {
            name: $("customerName").value.trim(),
            status: "active",
            createdAt: Date.now(),
            expiresAt: expiresAt,
            deviceLimit: deviceLimit,
            devices: {}
        };

        await set(
            ref(db, "licenseKeys/" + key),
            keyData
        );

        $("generatedKey").textContent = key;
        $("generatedBox").classList.remove("hidden");

        $("customerName").value = "";

        showMessage(
            "createMessage",
            "License key created successfully.",
            true
        );

    } catch (error) {
        showMessage("createMessage", error.message);
    }
});

// =====================================
// DATABASE LISTENER
// =====================================

function startDatabaseListener() {

    if (unsubscribe) {
        unsubscribe();
    }

    unsubscribe = onValue(
        ref(db, "licenseKeys"),

        snapshot => {
            allKeys = snapshot.val() || {};
            renderKeys();
        },

        error => {
            showMessage("createMessage", error.message);
        }
    );
}

// =====================================
// ESCAPE HTML
// =====================================

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

// =====================================
// RENDER LICENSE LIST
// =====================================

function renderKeys() {

    const search = $("searchKey").value.toLowerCase();

    const entries = Object.entries(allKeys).filter(([key, data]) => {
        return key.toLowerCase().includes(search) ||
            String(data.name || "").toLowerCase().includes(search);
    });

    const values = Object.values(allKeys);

    $("totalKeys").textContent = values.length;

    $("activeKeys").textContent =
        values.filter(item => getStatus(item) === "active").length;

    $("bannedKeys").textContent =
        values.filter(item => item.status === "banned").length;

    const body = $("keyList");

    if (!entries.length) {
        body.innerHTML =
            '<tr><td colspan="5">No license keys found.</td></tr>';
        return;
    }

    body.innerHTML = entries.map(([key, data]) => {

        const status = getStatus(data);
        const deviceCount = Object.keys(data.devices || {}).length;

        const limit = Number(data.deviceLimit) === -1
            ? "Unlimited"
            : (data.deviceLimit || 1);

        const safeKey = escapeHTML(key);
        const safeName = escapeHTML(data.name || "No name");

        return `
        <tr>
            <td>
                <div class="key-text">${safeKey}</div>
                <small>${safeName}</small>
            </td>

            <td>
                <span class="status ${status}">
                    ${status.toUpperCase()}
                </span>
            </td>

            <td>${formatDate(data.expiresAt)}</td>

            <td>${deviceCount} / ${limit}</td>

            <td>
                <div class="action-buttons">

                    <button class="btn"
                        data-action="toggle"
                        data-key="${safeKey}">
                        ${data.status === "banned" ? "UNBAN" : "BAN"}
                    </button>

                    <button class="btn"
                        data-action="copy"
                        data-key="${safeKey}">
                        COPY
                    </button>

                    <button class="btn danger"
                        data-action="delete"
                        data-key="${safeKey}">
                        DELETE
                    </button>

                </div>
            </td>
        </tr>`;

    }).join("");
}

// =====================================
// LICENSE ACTIONS
// =====================================

$("keyList").addEventListener("click", async event => {

    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const key = button.dataset.key;
    const action = button.dataset.action;

    try {

        if (action === "copy") {

            await navigator.clipboard.writeText(key);

            showMessage(
                "createMessage",
                "Key copied successfully.",
                true
            );
        }

        if (action === "toggle") {

            const data = allKeys[key];

            const newStatus = data.status === "banned"
                ? "active"
                : "banned";

            await update(
                ref(db, "licenseKeys/" + key),
                { status: newStatus }
            );
        }

        if (action === "delete") {

            if (confirm("Delete this license key permanently?")) {

                await remove(
                    ref(db, "licenseKeys/" + key)
                );
            }
        }

    } catch (error) {

        showMessage("createMessage", error.message);
    }
});

// =====================================
// COPY GENERATED KEY
// =====================================

$("copyKeyBtn").addEventListener("click", async () => {

    try {

        await navigator.clipboard.writeText(
            $("generatedKey").textContent
        );

        showMessage(
            "createMessage",
            "Key copied successfully.",
            true
        );

    } catch (error) {

        showMessage(
            "createMessage",
            "Copy failed. Manually copy the key."
        );
    }
});

// =====================================
// SEARCH
// =====================================

$("searchKey").addEventListener("input", renderKeys);

// =====================================
// REFRESH
// =====================================

$("refreshBtn").addEventListener("click", async () => {

    try {

        const snapshot = await get(ref(db, "licenseKeys"));

        allKeys = snapshot.val() || {};

        renderKeys();

    } catch (error) {

        showMessage("createMessage", error.message);
    }
});

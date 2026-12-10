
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
// ADMIN AUTHORIZATION
// =====================================

onAuthStateChanged(auth, user => {
    if (user && user.uid === ADMIN_UID) {

        $("loginSection").classList.add("hidden");
        $("dashboard").classList.remove("hidden");
        $("logoutBtn").classList.remove("hidden");

        startDatabaseListener();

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

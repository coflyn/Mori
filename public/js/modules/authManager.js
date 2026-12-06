import { translations } from "../i18n/index.js";
import { showToast } from "../utils/index.js";
import { pinLockRemainingMs, recordPinFailure, clearPinFailures } from "../utils/pinLockout.js";
import {
  isHistoryUnlocked,
  isSettingsUnlocked,
  isGalleryUnlocked,
  setHistoryUnlocked,
  setSettingsUnlocked,
  setGalleryUnlocked,
} from "./core.js";

export async function hashPin(pin) {
  if (window.crypto?.subtle) {
    const buf = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode("mori:" + pin),
    );
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let h = 0x811c9dc5;
  const s = "mori:" + pin;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return "fnv_" + h.toString(16);
}

// null = no biometric and no phone lock available
export async function verifyBiometric(
  reasonLabel = "label-biometric-reason",
  currentLang = "en",
) {
  const { NativeBiometric } = window.Capacitor?.Plugins || {};
  let available = false;
  try {
    available =
      !!NativeBiometric &&
      (await NativeBiometric.isAvailable({ useFallback: true })).isAvailable;
  } catch (err) {
    console.error("Biometric availability check failed:", err);
  }
  if (!available) return null;

  try {
    await NativeBiometric.verifyIdentity({
      reason:
        translations[currentLang]?.[reasonLabel] || "Authentication required",
      title: "Mori Privacy Lock",
      subtitle: "",
      description: "",
      useFallback: true,
    });
    return true;
  } catch (err) {
    console.error("Biometric verification failed:", err);
    return false;
  }
}

// Hide Recents thumbnail while locked (Android 13+)
export function syncRecentsPrivacy() {
  const isLockOn =
    localStorage.getItem("mori_privacy_lock") === "true" &&
    (localStorage.getItem("mori_lock_type") || "none") !== "none";
  try {
    window.MoriMainBridge?.setRecentsHidden?.(isLockOn);
  } catch (err) {
    console.error("setRecentsHidden failed:", err);
  }
}

export function showPinModal(mode = "verify", currentLang = "en") {
  return new Promise((resolve) => {
    const pinOverlay = document.getElementById("pinModalOverlay");
    const pinTitle = document.getElementById("pinModalTitle");
    const pinDots = document.getElementById("pinDots");
    const pinCancelBtn = document.getElementById("pinCancelBtn");
    const pinBackspaceBtn = document.getElementById("pinBackspaceBtn");
    const keypad = pinOverlay?.querySelector(".pin-keypad");

    if (!pinOverlay || !pinDots || !keypad) {
      resolve(false);
      return;
    }

    // Close a stale modal so its listeners cannot save a PIN
    pinOverlay._close?.();

    const dots = pinDots.querySelectorAll(".pin-dot");
    let closed = false;
    let currentInput = "";
    let firstPin = "";
    let step = mode === "setup" ? "first" : "verify";

    const updateTitle = () => {
      const langDict = translations[currentLang] || translations["en"];
      if (step === "verify") {
        pinTitle.textContent =
          langDict["pin-enter-title"] || "Enter 4-Digit PIN";
      } else if (step === "first") {
        pinTitle.textContent =
          langDict["pin-set-title"] || "Set New 4-Digit PIN";
      } else if (step === "confirm") {
        pinTitle.textContent =
          langDict["pin-confirm-title"] || "Confirm 4-Digit PIN";
      }
    };

    const updateDots = () => {
      dots.forEach((dot, idx) => {
        dot.classList.toggle("filled", idx < currentInput.length);
      });
    };

    const cleanup = () => {
      keypad.removeEventListener("click", handleKeyClick);
      pinBackspaceBtn?.removeEventListener("click", handleBackspace);
      pinCancelBtn?.removeEventListener("click", handleCancel);
      window.removeEventListener("keydown", handleKeyDown);
    };

    const closePinModal = (result) => {
      if (closed) return;
      closed = true;
      cleanup();
      pinOverlay._close = null;
      pinOverlay.classList.add("hidden");
      pinOverlay.style.display = "none";
      resolve(result);
    };

    const showLockedToast = (waitMs) => {
      const langDict = translations[currentLang] || translations["en"];
      const template =
        langDict["toast-pin-locked"] ||
        "Too many wrong PINs. Try again in ${seconds}s";
      showToast(template.replace("${seconds}", Math.ceil(waitMs / 1000)));
    };

    const processPin = async () => {
      if (closed) return;
      const savedPin = localStorage.getItem("mori_pin");
      const langDict = translations[currentLang] || translations["en"];

      if (step === "verify") {
        const waitMs = pinLockRemainingMs();
        if (waitMs > 0) {
          showLockedToast(waitMs);
          currentInput = "";
          updateDots();
          return;
        }
        const hashedInput = await hashPin(currentInput);
        if (closed) return;
        if (currentInput === savedPin || hashedInput === savedPin) {
          if (savedPin === currentInput) {
            localStorage.setItem("mori_pin", hashedInput);
          }
          clearPinFailures();
          closePinModal(true);
        } else {
          const lockMs = recordPinFailure();
          if (lockMs > 0) showLockedToast(lockMs);
          else showToast(langDict["toast-pin-incorrect"] || "Incorrect PIN!");
          currentInput = "";
          updateDots();
        }
      } else if (step === "first") {
        firstPin = currentInput;
        currentInput = "";
        step = "confirm";
        updateTitle();
        updateDots();
      } else if (step === "confirm") {
        if (currentInput === firstPin) {
          const hashed = await hashPin(currentInput);
          if (closed) return;
          localStorage.setItem("mori_pin", hashed);
          localStorage.setItem("mori_privacy_lock", "true");
          localStorage.setItem("mori_lock_type", "pin");
          showToast(langDict["toast-pin-saved"] || "PIN saved successfully");
          closePinModal(true);
        } else {
          showToast(langDict["toast-pin-mismatch"] || "PINs do not match!");
          currentInput = "";
          firstPin = "";
          step = "first";
          updateTitle();
          updateDots();
        }
      }
    };

    const handleKeyClick = (e) => {
      const btn = e.target.closest(".pin-key");
      if (!btn) return;

      const key = btn.getAttribute("data-key");
      if (key !== null && key !== undefined) {
        if (currentInput.length < 4) {
          currentInput += key;
          updateDots();
          if (currentInput.length === 4) {
            setTimeout(processPin, 150);
          }
        }
      }
    };

    const handleBackspace = () => {
      if (currentInput.length > 0) {
        currentInput = currentInput.slice(0, -1);
        updateDots();
      }
    };

    const handleCancel = () => {
      closePinModal(false);
    };

    const handleKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        if (currentInput.length < 4) {
          currentInput += e.key;
          updateDots();
          if (currentInput.length === 4) {
            setTimeout(processPin, 150);
          }
        }
      } else if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === "Escape") {
        e.preventDefault();
        handleCancel();
      }
    };

    keypad.addEventListener("click", handleKeyClick);
    pinBackspaceBtn?.addEventListener("click", handleBackspace);
    pinCancelBtn?.addEventListener("click", handleCancel);
    window.addEventListener("keydown", handleKeyDown);

    pinOverlay._close = () => closePinModal(false);

    updateTitle();
    updateDots();
    pinOverlay.classList.remove("hidden");
    pinOverlay.style.display = "flex";
    if (step === "verify" && pinLockRemainingMs() > 0) {
      showLockedToast(pinLockRemainingMs());
    }
  });
}

export async function verifyLock(
  reasonLabel = "label-biometric-reason",
  currentLang = "en",
) {
  const lockType = localStorage.getItem("mori_lock_type") || "none";
  if (lockType === "pin") {
    const hasPin = !!localStorage.getItem("mori_pin");
    if (!hasPin) {
      return await showPinModal("setup", currentLang);
    }
    return await showPinModal("verify", currentLang);
  } else if (lockType === "biometric") {
    const result = await verifyBiometric(reasonLabel, currentLang);
    if (result !== null) return result;
    // No biometric: use Mori PIN, else let the owner in instead of locking forever
    if (localStorage.getItem("mori_pin")) {
      return await showPinModal("verify", currentLang);
    }
    const langDict = translations[currentLang] || translations["en"];
    showToast(
      langDict["toast-biometric-unavailable"] ||
        "Biometric unavailable. Set a PIN to keep the lock.",
    );
    return true;
  }
  return true;
}

export function initAuthListeners(currentLang = "en") {
  const privacyLockToggle = document.getElementById("privacyLockToggle");
  const lockTypeSelect = document.getElementById("lockTypeSelect");
  const lockTypeMenu = document.getElementById("lockTypeMenu");
  const lockTypeText = document.getElementById("lockTypeText");

  const isPrivacyOnInitial =
    localStorage.getItem("mori_privacy_lock") === "true";
  const initialLockType = localStorage.getItem("mori_lock_type") || "none";

  if (isPrivacyOnInitial && initialLockType !== "none") {
    setGalleryUnlocked(false);
    setHistoryUnlocked(false);
    setSettingsUnlocked(false);
  } else {
    setGalleryUnlocked(true);
    setHistoryUnlocked(true);
    setSettingsUnlocked(true);
  }

  if (privacyLockToggle) {
    privacyLockToggle.checked = isPrivacyOnInitial;
    privacyLockToggle.addEventListener("change", async (e) => {
      const isChecked = e.target.checked;
      const currentLockType = localStorage.getItem("mori_lock_type") || "none";

      if (!isChecked && currentLockType !== "none") {
        const verified = await verifyLock(
          "label-biometric-reason",
          currentLang,
        );
        if (!verified) {
          privacyLockToggle.checked = true;
          return;
        }
      }

      localStorage.setItem("mori_privacy_lock", isChecked ? "true" : "false");
      if (isChecked) {
        setGalleryUnlocked(false);
        setHistoryUnlocked(false);
        setSettingsUnlocked(false);
        if (currentLockType === "none") {
          const hasPin = !!localStorage.getItem("mori_pin");
          const defaultType = hasPin ? "pin" : "biometric";
          localStorage.setItem("mori_lock_type", defaultType);
          if (lockTypeText) {
            lockTypeText.textContent =
              translations[currentLang][`lock-type-${defaultType}`] ||
              defaultType;
          }
        }
      } else {
        setGalleryUnlocked(true);
        setHistoryUnlocked(true);
        setSettingsUnlocked(true);
      }

      syncRecentsPrivacy();
      const lang = translations[currentLang];
      showToast(
        isChecked ? lang["toast-privacy-on"] : lang["toast-privacy-off"],
      );
    });
  }

  const setPinBtn = document.getElementById("setPinBtn");
  if (setPinBtn) {
    setPinBtn.addEventListener("click", async () => {
      const hasPin = !!localStorage.getItem("mori_pin");
      if (hasPin) {
        const verified = await showPinModal("verify", currentLang);
        if (!verified) return;
      }
      await showPinModal("setup", currentLang);
    });
  }

  if (lockTypeSelect) {
    const isNative = window.Capacitor?.isNativePlatform?.();
    if (!isNative && lockTypeMenu) {
      const bioItem = lockTypeMenu.querySelector('[data-value="biometric"]');
      if (bioItem) bioItem.style.display = "none";
      if (localStorage.getItem("mori_lock_type") === "biometric") {
        const hasPin = !!localStorage.getItem("mori_pin");
        localStorage.setItem("mori_lock_type", hasPin ? "pin" : "none");
      }
    }

    const currentLock = localStorage.getItem("mori_lock_type") || "none";
    if (lockTypeText) {
      lockTypeText.textContent =
        translations[currentLang][`lock-type-${currentLock}`] || currentLock;
    }

    lockTypeSelect.addEventListener("click", (e) => {
      e.stopPropagation();
      lockTypeMenu?.classList.toggle("hidden");
    });

    document.addEventListener("click", () => {
      lockTypeMenu?.classList.add("hidden");
    });

    lockTypeMenu?.querySelectorAll(".dropdown-item").forEach((item) => {
      item.addEventListener("click", async () => {
        const type = item.getAttribute("data-value");
        const currentType = localStorage.getItem("mori_lock_type") || "none";

        if (type === currentType) return;

        if (currentType !== "none" && type === "none") {
          const verified = await verifyLock(
            "label-biometric-reason",
            currentLang,
          );
          if (!verified) return;
        }

        if (type === "pin") {
          const hasPin = !!localStorage.getItem("mori_pin");
          if (!hasPin) {
            const setupSuccess = await showPinModal("setup", currentLang);
            if (!setupSuccess) return;
          }
        }

        localStorage.setItem("mori_lock_type", type);
        if (lockTypeText) lockTypeText.textContent = item.textContent;

        if (type !== "none") {
          localStorage.setItem("mori_privacy_lock", "true");
          if (privacyLockToggle) privacyLockToggle.checked = true;
          setHistoryUnlocked(false);
          setSettingsUnlocked(false);
        } else {
          localStorage.setItem("mori_privacy_lock", "false");
          if (privacyLockToggle) privacyLockToggle.checked = false;
          setHistoryUnlocked(true);
          setSettingsUnlocked(true);
        }

        syncRecentsPrivacy();
        const lang = translations[currentLang];
        showToast(
          type === "none"
            ? lang["toast-privacy-off"]
            : lang["toast-privacy-on"],
        );
      });
    });
  }

  syncRecentsPrivacy();

  const handleAutoLock = () => {
    if (localStorage.getItem("mori_privacy_lock") === "true") {
      setGalleryUnlocked(false);
      setHistoryUnlocked(false);
      setSettingsUnlocked(false);
      window.dispatchEvent(new CustomEvent("mori_auto_locked"));
    }
  };

  // Auto-lock on Mobile app pause
  if (window.Capacitor?.Plugins?.App) {
    window.Capacitor.Plugins.App.addListener(
      "appStateChange",
      ({ isActive }) => {
        if (!isActive) handleAutoLock();
      },
    );
  }
}

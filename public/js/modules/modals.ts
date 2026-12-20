// modals.js — custom confirm & info modals
import { stopAllMedia } from "../utils/index.ts";
import { t } from "../i18n/index.ts";
// DOM refs (queried locally, same pattern as authManager)
const confirmOverlay = document.getElementById(
  "confirmOverlay",
) as HTMLElement & {
  _onDismissOutside?: (() => void) | null;
};
const confirmTitle = document.getElementById("confirmTitle")!;
const confirmMessage = document.getElementById("confirmMessage")!;
const okConfirmBtn = document.getElementById("okConfirmBtn")!;
const cancelConfirmBtn = document.getElementById("cancelConfirmBtn")!;
const infoOverlay = document.getElementById("infoOverlay");
const infoTitle = document.getElementById("infoTitle")!;
const infoMessage = document.getElementById("infoMessage")!;
const closeInfoModal = document.getElementById("closeInfoModal")!;
const infoDontShowAgain = document.getElementById("infoDontShowAgain");
const infoDontShowCheckbox = document.getElementById(
  "infoDontShowCheckbox",
) as HTMLInputElement;
const infoDontShowLabel = document.getElementById("infoDontShowLabel");

export const hideConfirm = () => {
  if (confirmOverlay) {
    confirmOverlay.classList.add("hidden");
    confirmOverlay.style.display = "none";
    // Reset to prevent stale closures from previous server prompts
    confirmOverlay._onDismissOutside = null;
  }
  if (cancelConfirmBtn) {
    cancelConfirmBtn.textContent = t("btn-cancel");
    cancelConfirmBtn.style.color = "";
    cancelConfirmBtn.classList.remove("neutral-btn");
  }
  if (okConfirmBtn) {
    okConfirmBtn.textContent = t("btn-confirm");
    okConfirmBtn.style.color = "";
    okConfirmBtn.classList.remove("neutral-btn");
  }
};

export function showConfirm(
  title: string,
  message: string,
  onConfirm: () => void,
  onCancel: (() => void) | null = null,
) {
  try {
    window.getSelection()?.removeAllRanges();
  } catch (_) {}
  confirmTitle.innerHTML = title;
  confirmMessage.innerHTML = message;
  confirmOverlay.classList.remove("hidden");
  confirmOverlay.style.display = "flex";

  okConfirmBtn.onclick = () => {
    onConfirm();
    hideConfirm();
  };

  cancelConfirmBtn.onclick = () => {
    if (onCancel) onCancel();
    hideConfirm();
  };

  cancelConfirmBtn.classList.remove("hidden");
  cancelConfirmBtn.textContent = t("btn-cancel");
  cancelConfirmBtn.style.color = "";
  cancelConfirmBtn.classList.remove("neutral-btn");
  okConfirmBtn.textContent = t("btn-confirm");
  okConfirmBtn.style.color = "";
  okConfirmBtn.classList.remove("neutral-btn");
}

export function showInfoModal(
  title: string,
  message: string,
  options: {
    showDontShow?: boolean;
    dontShowLabel?: string;
    dontShowKey?: string;
  } = {},
) {
  if (!infoOverlay) return;
  infoTitle.textContent = title;
  infoMessage.innerHTML = message;

  if (options.showDontShow) {
    infoDontShowAgain?.classList.remove("hidden");
    infoDontShowCheckbox.checked = false;
    if (infoDontShowLabel) {
      infoDontShowLabel.textContent =
        options.dontShowLabel || t("label-dont-show-again");
    }
    const origClose = () => infoOverlay.classList.add("hidden");
    const closeWithCheck = () => {
      if (infoDontShowCheckbox.checked && options.dontShowKey) {
        localStorage.setItem(options.dontShowKey, "true");
      }
      origClose();
    };
    closeInfoModal.onclick = closeWithCheck;
  } else {
    infoDontShowAgain?.classList.add("hidden");
    closeInfoModal.onclick = () => infoOverlay.classList.add("hidden");
  }

  infoOverlay.classList.remove("hidden");
}

infoOverlay?.addEventListener("click", (e) => {
  if (e.target === infoOverlay) infoOverlay.classList.add("hidden");
});

// Modal close handling (delegated to this module)
export const hideModal = () => {
  window._moriIsModalOpen = false;
  const fsPlayer = document.querySelector<
    HTMLElement & { _exitFullscreen?: () => void }
  >(".mori-player-container.mori-fullscreen");
  if (fsPlayer && typeof fsPlayer._exitFullscreen === "function") {
    fsPlayer._exitFullscreen();
  }
  const slidesWrapper = document.getElementById("modalSlidesWrapper");
  if (slidesWrapper) {
    stopAllMedia(slidesWrapper);
    slidesWrapper.innerHTML = "";
  }
  const modalOverlay = document.getElementById("modalOverlay");
  if (modalOverlay) {
    modalOverlay.classList.add("hidden");
    modalOverlay.style.display = "none";
  }
};

document.getElementById("closeModal")?.addEventListener("click", hideModal);
document.getElementById("modalOverlay")?.addEventListener("click", (e) => {
  if (e.target === document.getElementById("modalOverlay")) hideModal();
});
confirmOverlay?.addEventListener("click", (e) => {
  if (e.target === confirmOverlay) {
    if (typeof confirmOverlay._onDismissOutside === "function") {
      confirmOverlay._onDismissOutside();
    } else {
      hideConfirm();
    }
  }
});

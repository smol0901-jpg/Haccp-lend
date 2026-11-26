/* ==========================================================================
   ZHUR — установка PWA и регистрация service worker
   ========================================================================== */
(() => {
  "use strict";

  const buttons = [document.getElementById("installBtn"), document.getElementById("footerInstall")].filter(Boolean);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  let deferredPrompt = null;

  const notify = (message) => {
    if (typeof window.siteToast === "function") window.siteToast(message);
    else console.info("[ZHUR]", message);
  };

  const setButtons = (visible) => {
    buttons.forEach((button) => { button.hidden = !visible || standalone; });
  };

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    setButtons(true);
  });

  buttons.forEach((button) => {
    button.addEventListener("click", async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        try {
          const choice = await deferredPrompt.userChoice;
          notify(choice.outcome === "accepted" ? "Спасибо! ZHUR установлен." : "Установку можно выполнить позже из меню браузера.");
        } catch (_) {
          notify("Не удалось открыть установку. Попробуйте меню браузера → «Установить приложение».");
        }
        deferredPrompt = null;
        setButtons(false);
        return;
      }

      const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
      if (isIOS) {
        notify("В Safari: кнопка «Поделиться» → «На экран Домой».");
      } else {
        notify("Установка недоступна в этом браузере. Откройте сайт в Chrome или Edge по HTTPS.");
      }
    });
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    setButtons(false);
    notify("ZHUR установлен. Теперь сайт открывается как приложение.");
  });

  if (standalone) setButtons(false);

  if ("serviceWorker" in navigator && /^https?:$/.test(window.location.protocol)) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {
        /* офлайн-режим недоступен — сайт продолжает работать онлайн */
      });
    });
  }
})();
